import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { ActorContext } from '../../access-control/actor-context';
import { AccessControlService } from '../../access-control/access-control.service';
import { DatabaseService } from '../../database/database.service';
import { Prisma } from '../../generated/prisma/client';
import { MaterialService } from '../materials';
import { CaseCreationService } from '../cases';
import { resolveHistoricalNumber } from '../business-numbering';
import { initializeNotaryEvidence } from '../evidence';
import { parseRoutineProducts } from '../../common/routine-business-product';
import { initializeNotaryFees } from '../settlements';
import { isLegacyBackfillMatter } from './notary-display-read';

type FeeInput = { state: 'KNOWN' | 'PENDING'; amount: string | null };
export type CertificateInput = {
  expectedVersion: number;
  certificateNo: string;
  certificateDate: string;
  contentVersionIds: string[];
  needDisclose: boolean;
  sampleFeeAmount?: string;
  disclosureInfo?: string;
  disclosureContentVersionIds: string[];
  fees: { notary: FeeInput; investigation: FeeInput; disclosure: FeeInput };
};
type CertificateFile = {
  materialId: string;
  contentVersionId: string;
  originalFilename: string;
  mimeType: string;
};
export type CertificateResult = {
  id: string;
  stage: 'ARCHIVED';
  version: number;
  certificate: {
    certificateNo: string;
    certificateDate: string;
    issuedAt: string;
    files: CertificateFile[];
    needDisclose: boolean;
    sampleFeeAmount?: string;
    disclosureInfo?: string;
    disclosureFiles: CertificateFile[];
  };
  case: { id: string; businessNo: string; stage: 'PENDING_MATCH' };
};
const ACTION = 'notary.certificate.issue';
const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const AMOUNT = /^(0|[1-9]\d{0,15})(\.\d{1,2})?$/u;

@Injectable()
export class NotaryCertificateService {
  constructor(
    private readonly database: DatabaseService,
    private readonly materials: MaterialService,
    private readonly cases: CaseCreationService,
    private readonly access?: AccessControlService,
  ) {}

  async issue(
    actor: ActorContext,
    matterId: string,
    idempotencyKey: string,
    input: CertificateInput,
    proxy = false,
  ): Promise<CertificateResult> {
    const normalized = this.normalize(input);
    if (
      typeof idempotencyKey !== 'string' ||
      idempotencyKey.trim() !== idempotencyKey ||
      idempotencyKey.length < 1 ||
      idempotencyKey.length > 128
    )
      throw this.validation();
    if (
      actor.clientCustomerId !== undefined ||
      actor.lawyerAccountId !== undefined ||
      (proxy
        ? actor.notaryOfficeId !== undefined
        : actor.notaryOfficeId === undefined)
    )
      throw this.forbidden();
    const fingerprint = createHash('sha256')
      .update(JSON.stringify({ matterId, ...normalized }))
      .digest('hex');
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        return await this.database.$transaction(
          async (tx) => {
            const locked = await tx.$queryRawUnsafe<Array<{ id: string }>>(
              'SELECT "id" FROM "notary_matters" WHERE "id" = $1::uuid AND "department_id" = $2::uuid FOR UPDATE',
              matterId,
              actor.departmentId,
            );
            if (locked.length !== 1) throw this.notFound();
            const matter = await tx.notaryMatter.findFirst({
              where: { id: matterId, departmentId: actor.departmentId },
              select: {
                id: true,
                departmentId: true,
                notaryOfficeId: true,
                stage: true,
                version: true,
                sourceLeadId: true,
                customerId: true,
                rightsHolderId: true,
                responsibleUserId: true,
                sourceSnapshot: true,
                legacyForensicsOpenOn: true,
                sourceLead: {
                  select: {
                    needDisclose: true,
                    shopName: true,
                    remark: true,
                    externalSourceRef: true,
                    creationChannel: true,
                    products: {
                      orderBy: { position: 'asc' },
                      select: {
                        id: true,
                        position: true,
                        title: true,
                        url: true,
                        quantity: true,
                        unitPrice: true,
                        commentCount: true,
                        estimatedAmount: true,
                      },
                    },
                    platform: true,
                    responsibleUserId: true,
                    teamId: true,
                  },
                },
                routineProfile: true,
                selectedProducts: { select: { leadProductId: true } },
                notaryOffice: { select: { name: true, status: true } },
                evidence: {
                  select: {
                    sampleFeeState: true,
                    sampleFeeAmount: true,
                    evidenceAt: true,
                  },
                },
                opening: { select: { matterId: true } },
                openingReviewDecision: { select: { id: true } },
                issuanceDecision: { select: { id: true, decision: true } },
              },
            });
            if (matter === null) throw this.notFound();
            const account = await tx.userAccount.findUnique({
              where: { id: actor.userId },
              select: { accountType: true, active: true, displayName: true },
            });
            let bindingId: string | null;
            if (proxy) {
              if (
                account?.accountType !== 'INTERNAL' ||
                !account.active ||
                !this.access ||
                matter.notaryOffice.status !== 'ACTIVE'
              )
                throw this.forbidden();
              await this.access.authorizeLead(
                actor,
                'notary.certificate.issue.proxy',
                {
                  departmentId: matter.departmentId,
                  responsibleUserId: matter.sourceLead.responsibleUserId,
                  ...(matter.sourceLead.teamId
                    ? { teamId: matter.sourceLead.teamId }
                    : {}),
                },
                tx,
              );
              bindingId = null;
            } else {
              if (
                account?.accountType !== 'NOTARY' ||
                !account.active ||
                matter.notaryOfficeId !== actor.notaryOfficeId
              )
                throw this.forbidden();
              const binding = await tx.notaryOfficeAccountBinding.findFirst({
                where: {
                  userId: actor.userId,
                  departmentId: actor.departmentId,
                  notaryOfficeId: actor.notaryOfficeId,
                  active: true,
                  notaryOffice: { status: 'ACTIVE' },
                },
                select: { id: true },
              });
              if (binding === null) throw this.forbidden();
              bindingId = binding.id;
            }
            const prior = await tx.notaryMatterCommandReceipt.findUnique({
              where: {
                departmentId_actorUserId_action_idempotencyKey: {
                  departmentId: actor.departmentId,
                  actorUserId: actor.userId,
                  action: ACTION,
                  idempotencyKey,
                },
              },
            });
            if (prior !== null)
              return this.replay(tx, prior, matterId, fingerprint);
            const isLegacyBackfill = isLegacyBackfillMatter(matter);
            if (
              matter.stage !== 'WAITING_CERTIFICATE' ||
              (!isLegacyBackfill &&
                (matter.issuanceDecision?.decision !== 'ISSUE' ||
                  matter.evidence === null)) ||
              (isLegacyBackfill &&
                matter.issuanceDecision?.decision === 'NO_ISSUE')
            )
              throw this.invalidState();
            if (matter.version !== normalized.expectedVersion)
              throw this.versionConflict();
            const certificateFacts =
              await this.materials.assertAvailableVersions(tx, actor, {
                ownerType: 'NOTARY_MATTER',
                ownerId: matterId,
                category: 'NOTARY_CERTIFICATE',
                contentVersionIds: normalized.contentVersionIds,
                // 填写出证卡片不再强制公证书文件，允许为空。
                minCount: 0,
                maxCount: 10,
              });
            const disclosureFacts = normalized.needDisclose
              ? await this.materials.assertAvailableVersions(tx, actor, {
                  ownerType: 'NOTARY_MATTER',
                  ownerId: matterId,
                  category: 'NOTARY_DISCLOSURE',
                  contentVersionIds: normalized.disclosureContentVersionIds,
                  minCount: 1,
                  maxCount: 10,
                })
              : [];
            const metadata = await tx.contentVersion.findMany({
              where: {
                id: {
                  in: [
                    ...normalized.contentVersionIds,
                    ...normalized.disclosureContentVersionIds,
                  ],
                },
                status: 'AVAILABLE',
              },
              select: { id: true, originalFilename: true, mimeType: true },
            });
            const byId = new Map(metadata.map((item) => [item.id, item]));
            const describe = (
              facts: readonly {
                materialId: string;
                contentVersionId: string;
                mimeType: string;
              }[],
            ): CertificateFile[] =>
              facts.map((fact) => {
                const item = byId.get(fact.contentVersionId);
                if (item === undefined || item.mimeType !== fact.mimeType)
                  throw this.validation();
                return {
                  materialId: fact.materialId,
                  contentVersionId: fact.contentVersionId,
                  originalFilename: item.originalFilename,
                  mimeType: item.mimeType,
                };
              });
            const files = describe(certificateFacts);
            const disclosureFiles = describe(disclosureFacts);
            const changed = await tx.notaryMatter.updateMany({
              where: {
                id: matterId,
                departmentId: actor.departmentId,
                stage: 'WAITING_CERTIFICATE',
                version: normalized.expectedVersion,
              },
              data: {
                stage: 'ARCHIVED',
                version: normalized.expectedVersion + 1,
              },
            });
            if (changed.count !== 1) throw this.versionConflict();
            const issuedAt = new Date();
            const certificateDateValue = new Date(
              `${normalized.certificateDate}T00:00:00.000Z`,
            );
            const effectiveEvidenceAt =
              matter.evidence?.evidenceAt ??
              matter.legacyForensicsOpenOn ??
              certificateDateValue;
            if (matter.evidence === null) {
              await tx.notaryMatterEvidence.create({
                data: {
                  matterId,
                  departmentId: actor.departmentId,
                  evidenceAt: effectiveEvidenceAt,
                  sampleFeeState: 'PENDING',
                  sampleFeeAmount: null,
                  recordedByUserId: actor.userId,
                },
              });
            }
            let effectiveIssuanceDecisionId = matter.issuanceDecision?.id;
            if (!effectiveIssuanceDecisionId) {
              // 补建锚点时带上开立记录；历史回填事项可能没有开立记录，
              // 这时 openingId 留空（外键已放宽为可选），不阻断出证。
              const actorDisplayName = account.displayName.trim() || '系统用户';
              const reviewId =
                matter.openingReviewDecision?.id ??
                (
                  await tx.notaryOpeningReviewDecision.create({
                    data: {
                      matterId,
                      departmentId: actor.departmentId,
                      customerId: matter.customerId,
                      // 有开立记录就关联上；历史回填事项可能没有，留空不阻断出证。
                      openingId: matter.opening?.matterId ?? null,
                      actorUserId: actor.userId,
                      actorKind: 'INTERNAL',
                      internalActorUserId: actor.userId,
                      customerAccountBindingId: null,
                      actorDisplayNameSnapshot: actorDisplayName,
                      result: 'INFRINGEMENT',
                      reason: null,
                      archivedAt: null,
                      decidedAt: issuedAt,
                      fromVersion: normalized.expectedVersion,
                      toVersion: normalized.expectedVersion + 1,
                    },
                    select: { id: true },
                  })
                ).id;
              const anchorDecision = await tx.notaryIssuanceDecision.create({
                data: {
                  matterId,
                  departmentId: actor.departmentId,
                  openingReviewDecisionId: reviewId,
                  openingReviewResult: 'INFRINGEMENT',
                  openingRemark: '历史迁移补建前置出证决定锚点',
                  actorUserId: actor.userId,
                  actorDisplayNameSnapshot: actorDisplayName,
                  decision: 'ISSUE',
                  decidedAt: issuedAt,
                  fromVersion: normalized.expectedVersion,
                  toVersion: normalized.expectedVersion + 1,
                },
                select: { id: true },
              });
              effectiveIssuanceDecisionId = anchorDecision.id;
            }
            const certificate = await tx.notaryCertificate.create({
              data: {
                matterId,
                departmentId: actor.departmentId,
                issuanceDecisionId: effectiveIssuanceDecisionId,
                notaryOfficeAccountBindingId: bindingId,
                actorKind: proxy ? 'INTERNAL_PROXY' : 'NOTARY',
                internalActorUserId: proxy ? actor.userId : null,
                actorUserId: actor.userId,
                certificateNo: normalized.certificateNo,
                certificateDate: new Date(
                  `${normalized.certificateDate}T00:00:00.000Z`,
                ),
                needDisclose: normalized.needDisclose,
                sampleFeeAmount: normalized.sampleFeeAmount,
                disclosureInfo: normalized.disclosureInfo,
                issuedAt,
                fromVersion: normalized.expectedVersion,
                toVersion: normalized.expectedVersion + 1,
              },
            });
            await tx.notaryCertificateFee.createMany({
              data: (['notary', 'investigation', 'disclosure'] as const).map(
                (key) => ({
                  certificateId: certificate.id,
                  category: key.toUpperCase() as
                    'NOTARY' | 'INVESTIGATION' | 'DISCLOSURE',
                  state: normalized.fees[key].state,
                  amount: normalized.fees[key].amount,
                }),
              ),
            });
            const createdCase = await this.cases.createFromNotaryCertificate(
              tx,
              {
                departmentId: actor.departmentId,
                sourceLeadId: matter.sourceLeadId,
                sourceNotaryMatterId: matterId,
                certificateId: certificate.id,
                customerId: matter.customerId,
                rightsHolderId: matter.rightsHolderId,
                responsibleUserId: matter.responsibleUserId,
                issuedAt,
              },
            );
            if (matter.routineProfile) {
              const selected = parseRoutineProducts(
                matter.routineProfile.products,
                matter.selectedProducts.map((item) => item.leadProductId),
              );
              const selectedById = new Map(
                selected.map((item) => [item.id, item]),
              );
              const products = matter.sourceLead.products.map(
                (item) =>
                  selectedById.get(item.id) ?? {
                    ...item,
                    unitPrice: item.unitPrice.toFixed(2),
                    estimatedAmount: item.estimatedAmount.toFixed(2),
                  },
              );
              await tx.caseRoutineProfile.create({
                data: {
                  caseId: createdCase.id,
                  departmentId: actor.departmentId,
                  shopName: matter.routineProfile.shopName,
                  shopExternalId: matter.routineProfile.shopExternalId,
                  remark: matter.sourceLead.remark,
                  products: products as Prisma.InputJsonArray,
                },
              });
            }
            const result: CertificateResult = {
              id: matterId,
              stage: 'ARCHIVED',
              version: normalized.expectedVersion + 1,
              certificate: {
                certificateNo: normalized.certificateNo,
                certificateDate: normalized.certificateDate,
                issuedAt: issuedAt.toISOString(),
                files,
                needDisclose: normalized.needDisclose,
                ...(normalized.sampleFeeAmount !== undefined
                  ? { sampleFeeAmount: normalized.sampleFeeAmount }
                  : {}),
                ...(normalized.disclosureInfo !== undefined
                  ? { disclosureInfo: normalized.disclosureInfo }
                  : {}),
                disclosureFiles,
              },
              case: {
                id: createdCase.id,
                businessNo: createdCase.businessNo,
                stage: 'PENDING_MATCH',
              },
            };
            const audit = await tx.auditEvent.create({
              data: {
                departmentId: actor.departmentId,
                actorUserId: actor.userId,
                notaryOfficeAccountBindingId: bindingId,
                internalActorUserId: proxy ? actor.userId : null,
                resourceType: 'notary_matter',
                resourceId: matterId,
                action: 'notary.certificate_issued',
                details: {
                  certificateId: certificate.id,
                  caseId: createdCase.id,
                  certificateNo: normalized.certificateNo,
                  fromStage: 'WAITING_CERTIFICATE',
                  toStage: 'ARCHIVED',
                  fromVersion: normalized.expectedVersion,
                  toVersion: result.version,
                  contentVersionIds: normalized.contentVersionIds,
                  disclosureContentVersionIds:
                    normalized.disclosureContentVersionIds,
                  actorKind: proxy ? 'INTERNAL_PROXY' : 'NOTARY',
                },
              },
            });
            // 卡片不再强制公证书文件，无冻结材料时跳过冻结引用。
            if (certificateFacts.length + disclosureFacts.length > 0)
              await this.materials.freezeReferences(tx, {
                departmentId: actor.departmentId,
                resourceType: 'notary_matter',
                resourceId: matterId,
                facts: [...certificateFacts, ...disclosureFacts],
                actionEventId: audit.id,
              });
            await initializeNotaryEvidence(tx, {
              departmentId: actor.departmentId,
              sourceNotaryMatterId: matterId,
              caseId: createdCase.id,
              certificateId: certificate.id,
              sourceActionEventId: audit.id,
              actorUserId: actor.userId,
              notaryOfficeAccountBindingId: bindingId,
              internalActorUserId: proxy ? actor.userId : null,
              certificateNo: normalized.certificateNo,
              certificateDate: new Date(
                `${normalized.certificateDate}T00:00:00.000Z`,
              ),
              evidenceAt: effectiveEvidenceAt,
              officeName: matter.notaryOffice.name,
              shopName:
                matter.routineProfile?.shopName ?? matter.sourceLead.shopName,
              platform: matter.sourceLead.platform,
              files,
            });
            await initializeNotaryFees(tx, {
              departmentId: actor.departmentId,
              matterId,
              caseId: createdCase.id,
              certificateId: certificate.id,
              sourceActionEventId: audit.id,
            });
            await tx.notaryMatterCommandReceipt.create({
              data: {
                departmentId: actor.departmentId,
                actorUserId: actor.userId,
                notaryOfficeAccountBindingId: bindingId,
                internalActorUserId: proxy ? actor.userId : null,
                action: ACTION,
                idempotencyKey,
                requestFingerprint: fingerprint,
                resultMatterId: matterId,
                resultMatterVersion: result.version,
                resultSnapshot: result,
              },
            });
            return result;
          },
          { isolationLevel: 'Serializable' },
        );
      } catch (error) {
        if (this.isRetryable(error)) {
          if (attempt < 3) continue;
          throw this.versionConflict();
        }
        throw error;
      }
    }
    throw this.versionConflict();
  }

  private normalize(input: CertificateInput): CertificateInput {
    const certificateNo =
      typeof input?.certificateNo === 'string'
        ? input.certificateNo.trim()
        : '';
    const date =
      typeof input?.certificateDate === 'string' ? input.certificateDate : '';
    const validDate =
      /^\d{4}-\d{2}-\d{2}$/u.test(date) &&
      !Number.isNaN(Date.parse(`${date}T00:00:00.000Z`)) &&
      new Date(`${date}T00:00:00.000Z`).toISOString().slice(0, 10) === date;
    const ids = input?.contentVersionIds;
    const disclosureIds = input?.disclosureContentVersionIds;
    const validIds = (values: unknown, min: number) =>
      Array.isArray(values) &&
      values.length >= min &&
      values.length <= 10 &&
      values.every((id) => typeof id === 'string' && UUID_V4.test(id)) &&
      new Set(values).size === values.length;
    const disclosureInfo =
      typeof input?.disclosureInfo === 'string'
        ? input.disclosureInfo.trim()
        : undefined;
    const validFee = (fee: FeeInput | undefined) =>
      fee !== undefined &&
      ((fee.state === 'KNOWN' &&
        typeof fee.amount === 'string' &&
        AMOUNT.test(fee.amount)) ||
        (fee.state === 'PENDING' && fee.amount === null));
    if (
      !Number.isInteger(input?.expectedVersion) ||
      input.expectedVersion < 1 ||
      certificateNo.length < 1 ||
      certificateNo.length > 200 ||
      Array.from(certificateNo).some((character) => {
        const code = character.codePointAt(0) ?? 0;
        return code < 32 || code === 127;
      }) ||
      !validDate ||
      !validIds(ids, 0) ||
      typeof input.needDisclose !== 'boolean' ||
      (input.sampleFeeAmount !== undefined &&
        (typeof input.sampleFeeAmount !== 'string' ||
          !AMOUNT.test(input.sampleFeeAmount) ||
          input.fees?.notary?.state !== 'KNOWN')) ||
      (input.disclosureInfo !== undefined &&
        (disclosureInfo === undefined ||
          disclosureInfo.length > 2000 ||
          (!input.needDisclose && disclosureInfo.length > 0))) ||
      !validIds(disclosureIds, input.needDisclose ? 1 : 0) ||
      (!input.needDisclose && disclosureIds.length !== 0) ||
      !validFee(input.fees?.notary) ||
      !validFee(input.fees?.investigation) ||
      !validFee(input.fees?.disclosure)
    )
      throw this.validation();
    return {
      expectedVersion: input.expectedVersion,
      certificateNo,
      certificateDate: date,
      contentVersionIds: [...ids],
      needDisclose: input.needDisclose,
      ...(input.sampleFeeAmount === undefined
        ? {}
        : { sampleFeeAmount: input.sampleFeeAmount }),
      ...(disclosureInfo ? { disclosureInfo } : {}),
      disclosureContentVersionIds: [...disclosureIds],
      fees: {
        notary: { ...input.fees.notary },
        investigation: { ...input.fees.investigation },
        disclosure: { ...input.fees.disclosure },
      },
    };
  }

  private async replay(
    tx: Prisma.TransactionClient,
    receipt: {
      requestFingerprint: string;
      resultMatterId: string;
      resultMatterVersion: number;
      resultSnapshot: Prisma.JsonValue;
    },
    matterId: string,
    fingerprint: string,
  ): Promise<CertificateResult> {
    if (
      receipt.requestFingerprint !== fingerprint ||
      receipt.resultMatterId !== matterId
    )
      throw new ConflictException({
        code: 'IDEMPOTENCY_CONFLICT',
        message: '该 Idempotency-Key 已用于不同请求',
      });
    const snapshot = receipt.resultSnapshot;
    if (
      snapshot === null ||
      typeof snapshot !== 'object' ||
      Array.isArray(snapshot)
    )
      throw this.corruptReceipt();
    const result = snapshot as Record<string, unknown>;
    const createdCase = result.case;
    if (
      result.id !== matterId ||
      result.stage !== 'ARCHIVED' ||
      result.version !== receipt.resultMatterVersion ||
      createdCase === null ||
      typeof createdCase !== 'object' ||
      Array.isArray(createdCase)
    )
      throw this.corruptReceipt();
    const caseValue = createdCase as Record<string, unknown>;
    const certificate = result.certificate;
    if (
      typeof caseValue.id !== 'string' ||
      typeof caseValue.businessNo !== 'string' ||
      caseValue.stage !== 'PENDING_MATCH'
    )
      throw this.corruptReceipt();
    if (
      certificate === null ||
      typeof certificate !== 'object' ||
      Array.isArray(certificate)
    )
      throw this.corruptReceipt();
    const certificateValue = certificate as Record<string, unknown>;
    if (
      typeof certificateValue.certificateNo !== 'string' ||
      typeof certificateValue.certificateDate !== 'string' ||
      typeof certificateValue.issuedAt !== 'string' ||
      typeof certificateValue.needDisclose !== 'boolean' ||
      !Array.isArray(certificateValue.files) ||
      certificateValue.files.length < 1 ||
      !Array.isArray(certificateValue.disclosureFiles)
    )
      throw this.corruptReceipt();
    const stored = await this.cases.readReceiptIdentity(
      tx,
      caseValue.id,
      matterId,
    );
    if (
      stored === null ||
      stored.certificate === null ||
      stored.certificate.toVersion !== result.version ||
      stored.certificate.certificateNo !== certificateValue.certificateNo ||
      stored.certificate.certificateDate.toISOString().slice(0, 10) !==
        certificateValue.certificateDate ||
      stored.certificate.issuedAt.toISOString() !== certificateValue.issuedAt ||
      stored.certificate.needDisclose !== certificateValue.needDisclose ||
      stored.certificate.sampleFeeAmount?.toFixed(2) !==
        certificateValue.sampleFeeAmount ||
      (stored.certificate.disclosureInfo ?? undefined) !==
        certificateValue.disclosureInfo
    )
      throw this.corruptReceipt();
    if (
      !(await resolveHistoricalNumber(tx, {
        entityType: 'CASE',
        entityId: caseValue.id,
        receiptNumber: caseValue.businessNo,
        currentNumber: stored.businessNo,
      }))
    )
      throw this.corruptReceipt();
    return {
      ...(snapshot as CertificateResult),
      case: {
        ...(snapshot as CertificateResult).case,
        businessNo: stored.businessNo,
      },
    };
  }
  private isRetryable(error: unknown): boolean {
    if (error === null || typeof error !== 'object') return false;
    const record = error as {
      code?: unknown;
      cause?: unknown;
      meta?: {
        driverAdapterError?: {
          cause?: { originalCode?: unknown; sqlState?: unknown };
        };
      };
    };
    return (
      record.code === 'P2034' ||
      record.code === 'P2002' ||
      record.code === '40001' ||
      record.meta?.driverAdapterError?.cause?.originalCode === '40001' ||
      record.meta?.driverAdapterError?.cause?.sqlState === '40001' ||
      this.isRetryable(record.cause)
    );
  }
  private validation() {
    return new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: '出证信息无效',
    });
  }
  private forbidden() {
    return new ForbiddenException({
      code: 'ACTION_FORBIDDEN',
      message: '无权办理出证',
    });
  }
  private notFound() {
    return new NotFoundException({
      code: 'RESOURCE_NOT_FOUND',
      message: '公证事项不存在或不可访问',
    });
  }
  private invalidState() {
    return new ConflictException({
      code: 'INVALID_STATE',
      message: '该公证事项当前不能出证',
    });
  }
  private versionConflict() {
    return new ConflictException({
      code: 'VERSION_CONFLICT',
      message: '公证事项状态或版本已变化',
    });
  }
  private corruptReceipt() {
    return new InternalServerErrorException({
      code: 'RECEIPT_CORRUPT',
      message: '出证回执不可用',
    });
  }
}
