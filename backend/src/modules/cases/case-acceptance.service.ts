import { keyDetailDate } from './case-key-details';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { AccessControlService } from '../../access-control/access-control.service';
import { ActorContext } from '../../access-control/actor-context';
import { currentLawyerBindingId } from '../../access-control/lawyer-case-access';
import { DatabaseService } from '../../database/database.service';
import { Prisma } from '../../generated/prisma/client';
import { MaterialService } from '../materials';
import {
  readCaseSourceAnchor,
  isEntryStartingAt,
  type CaseSourceAnchor,
} from './case-entry-source';
import {
  RegisterCaseAcceptanceDto,
  RegisterCaseAcceptanceResponseDto,
  SaveCaseAcceptanceDraftDto,
} from './case-acceptance.dto';

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const categories = [
  ['ACCEPTANCE_NOTICE', 'acceptanceNoticeContentVersionIds'],
  ['PAYMENT_LIST', 'paymentListContentVersionIds'],
  ['SERVICE_DOCUMENT', 'serviceDocumentContentVersionIds'],
] as const;
// 法院披露复用补充材料，登记时与受理事实同事务落库。
const disclosureCategory = 'CASE_COURT_DISCLOSURE_ATTACHMENT' as const;
const disclosureReason = '正式立案登记时录入法院披露';

@Injectable()
export class CaseAcceptanceService {
  constructor(
    private readonly database: DatabaseService,
    private readonly access: AccessControlService,
    private readonly materials: MaterialService,
  ) {}

  private async authorize(
    tx: Prisma.TransactionClient,
    actor: ActorContext,
    record: {
      id: string;
      departmentId: string;
      responsibleUserId: string;
      responsibleMembership: { teamId: string | null };
    },
  ) {
    if (
      actor.clientCustomerId !== undefined ||
      actor.notaryOfficeId !== undefined
    )
      throw this.forbidden();
    const account = await tx.userAccount.findUnique({
      where: { id: actor.userId },
      select: { accountType: true, active: true },
    });
    if (!account?.active) throw this.forbidden();
    let lawyerBindingId: string | undefined;
    if (account.accountType === 'LAWYER')
      lawyerBindingId = await currentLawyerBindingId(
        tx,
        actor,
        record.id,
        true,
      );
    else if (
      account.accountType === 'INTERNAL' &&
      actor.lawyerAccountId === undefined
    )
      try {
        await this.access.authorizeCase(
          actor,
          'case.acceptance.register',
          {
            departmentId: record.departmentId,
            responsibleUserId: record.responsibleUserId,
            ...(record.responsibleMembership.teamId
              ? { teamId: record.responsibleMembership.teamId }
              : {}),
          },
          tx,
        );
      } catch (error) {
        if (error instanceof ForbiddenException) throw this.forbidden();
        throw error;
      }
    else throw this.forbidden();
    return lawyerBindingId;
  }

  async draft(
    actor: ActorContext,
    caseId: string,
    input?: SaveCaseAcceptanceDraftDto,
  ) {
    return this.database.$transaction(async (tx) => {
      if (input) {
        const rows = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id FROM cases
          WHERE id = ${caseId}::uuid AND department_id = ${actor.departmentId}::uuid
          FOR UPDATE`;
        if (rows.length !== 1) throw this.notFound();
      }
      const record = await tx.case.findFirst({
        where: { id: caseId, departmentId: actor.departmentId },
        select: {
          id: true,
          departmentId: true,
          version: true,
          stage: true,
          currentAcceptanceId: true,
          responsibleUserId: true,
          responsibleMembership: { select: { teamId: true } },
          acceptanceDraft: true,
        },
      });
      if (!record) throw this.notFound();
      await this.authorize(tx, actor, record);
      if (
        record.stage !== 'WAITING_FORMAL_ACCEPTANCE' ||
        record.currentAcceptanceId
      )
        throw this.invalidState();
      if (!input)
        return { draft: record.acceptanceDraft, version: record.version };
      if (input.expectedVersion !== record.version)
        throw this.versionConflict();
      if (input.acceptedAt) {
        const date = new Date(`${input.acceptedAt}T00:00:00.000Z`);
        if (
          Number.isNaN(date.getTime()) ||
          date.toISOString().slice(0, 10) !== input.acceptedAt ||
          input.acceptedAt >
            new Intl.DateTimeFormat('en-CA', {
              timeZone: 'Asia/Shanghai',
              year: 'numeric',
              month: '2-digit',
              day: '2-digit',
            }).format(new Date())
        )
          throw this.validation();
      }
      if (
        input.courtId &&
        !(await tx.filingCourt.count({
          where: { id: input.courtId, departmentId: actor.departmentId },
        }))
      )
        throw this.validation();
      if (input.hearingAt) {
        const hearing = new Date(`${input.hearingAt}T00:00:00.000Z`);
        if (
          Number.isNaN(hearing.getTime()) ||
          hearing.toISOString().slice(0, 10) !== input.hearingAt ||
          (!!input.acceptedAt && input.hearingAt < input.acceptedAt)
        )
          throw this.validation();
      }
      if ((input.courtDisclosureContentVersionIds ?? []).length)
        await this.materials.assertAvailableVersions(tx, actor, {
          ownerType: 'CASE',
          ownerId: caseId,
          category: disclosureCategory,
          contentVersionIds: input.courtDisclosureContentVersionIds ?? [],
          minCount: 0,
          maxCount: 10,
        });
      for (const [category, property] of categories) {
        const ids = input[property] ?? [];
        if (ids.length)
          await this.materials.assertAvailableVersions(tx, actor, {
            ownerType: 'CASE',
            ownerId: caseId,
            category,
            contentVersionIds: ids,
            minCount: 0,
            maxCount: 10,
          });
      }
      const draft = {
        acceptedAt: input.acceptedAt || null,
        ...keyDetailDate(input),
        courtCaseNo: input.courtCaseNo?.trim() || null,
        courtId: input.courtId ?? null,
        acceptanceNoticeContentVersionIds:
          input.acceptanceNoticeContentVersionIds ?? [],
        paymentListContentVersionIds: input.paymentListContentVersionIds ?? [],
        serviceDocumentContentVersionIds:
          input.serviceDocumentContentVersionIds ?? [],
        hearingAt: input.hearingAt || null,
        hearingPlace: input.hearingPlace?.trim() || null,
        judgeName: input.judgeName?.trim() || null,
        courtDisclosureText: input.courtDisclosureText?.trim() || null,
        courtDisclosureContentVersionIds:
          input.courtDisclosureContentVersionIds ?? [],
      };
      const result = await tx.case.update({
        where: { id: caseId },
        data: { acceptanceDraft: draft, version: { increment: 1 } },
        select: { version: true },
      });
      return { draft, version: result.version };
    });
  }

  async register(
    actor: ActorContext,
    caseId: string,
    input: RegisterCaseAcceptanceDto,
  ): Promise<RegisterCaseAcceptanceResponseDto> {
    const value = this.normalize(input);
    if (
      actor.clientCustomerId !== undefined ||
      actor.notaryOfficeId !== undefined
    )
      throw this.forbidden();
    // 新增的开庭／披露字段为空时不进入指纹，保证历史回执仍按原请求重放。
    const fingerprintSource: Record<string, unknown> = { caseId, ...value };
    if (value.hearingAt === null) fingerprintSource.hearingAt = undefined;
    if (value.hearingPlace === null) fingerprintSource.hearingPlace = undefined;
    if (value.judgeName === null) fingerprintSource.judgeName = undefined;
    if (value.courtDisclosureText === null)
      fingerprintSource.courtDisclosureText = undefined;
    if (value.courtDisclosureContentVersionIds.length === 0)
      fingerprintSource.courtDisclosureContentVersionIds = undefined;
    const fingerprint = createHash('sha256')
      .update(JSON.stringify(fingerprintSource))
      .digest('hex');
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.database.$transaction(
          async (tx) => {
            const locked = await tx.$queryRawUnsafe<Array<{ id: string }>>(
              'SELECT "id" FROM "cases" WHERE "id" = $1::uuid AND "department_id" = $2::uuid FOR UPDATE',
              caseId,
              actor.departmentId,
            );
            if (locked.length !== 1) throw this.notFound();
            const record = await tx.case.findFirst({
              where: { id: caseId, departmentId: actor.departmentId },
              select: {
                id: true,
                departmentId: true,
                stage: true,
                version: true,
                currentTrialRoundId: true,
                currentAcceptanceId: true,
                currentTrialRound: {
                  select: {
                    externalEntryId: true,
                    sourceResult: {
                      select: {
                        id: true,
                        result: true,
                        resultReceivedAt: true,
                        externalEntryId: true,
                        revocation: { select: { id: true } },
                      },
                    },
                  },
                },
                responsibleUserId: true,
                responsibleMembership: { select: { teamId: true } },
                filingSubmission: { select: { submittedAt: true } },
                externalEntry: { select: { known: true } },
              },
            });
            if (record === null) throw this.notFound();
            const lawyerBindingId = await this.authorize(tx, actor, record);
            const prior = await tx.caseAcceptanceReceipt.findUnique({
              where: {
                departmentId_actorUserId_idempotencyKey: {
                  departmentId: actor.departmentId,
                  actorUserId: actor.userId,
                  idempotencyKey: value.idempotencyKey,
                },
              },
            });
            if (prior !== null) {
              if (
                prior.caseId !== caseId ||
                prior.requestFingerprint !== fingerprint
              )
                throw this.idempotencyConflict();
              const snapshot = prior.resultSnapshot;
              if (
                snapshot === null ||
                typeof snapshot !== 'object' ||
                Array.isArray(snapshot) ||
                snapshot.id !== caseId ||
                snapshot.stage !== 'WAITING_HEARING' ||
                typeof snapshot.version !== 'number' ||
                !Number.isInteger(snapshot.version) ||
                typeof snapshot.acceptedAt !== 'string' ||
                typeof snapshot.courtCaseNo !== 'string' ||
                typeof snapshot.recordedAt !== 'string'
              )
                throw new InternalServerErrorException({
                  code: 'RECEIPT_CORRUPT',
                  message: '正式立案回执不可用',
                });
              return {
                id: snapshot.id,
                stage: snapshot.stage,
                version: snapshot.version,
                acceptedAt: snapshot.acceptedAt,
                courtCaseNo: snapshot.courtCaseNo,
                recordedAt: snapshot.recordedAt,
              };
            }
            const source = await readCaseSourceAnchor(
              tx,
              caseId,
              actor.departmentId,
            );
            const externalRemand =
              source.kind === 'EXTERNAL_ENTRY' &&
              record.currentTrialRound?.externalEntryId === source.entryId &&
              record.currentTrialRound.sourceResult?.result === 'REMAND' &&
              record.currentTrialRound.sourceResult.externalEntryId ===
                source.entryId &&
              record.currentTrialRound.sourceResult.revocation === null;
            if (
              record.stage !== 'WAITING_FORMAL_ACCEPTANCE' ||
              (record.filingSubmission === null &&
                !isEntryStartingAt(source, 'WAITING_FORMAL_ACCEPTANCE') &&
                !externalRemand) ||
              record.currentAcceptanceId !== null
            )
              throw this.invalidState();
            const directExternalAcceptance =
              record.filingSubmission === null &&
              (isEntryStartingAt(source, 'WAITING_FORMAL_ACCEPTANCE') ||
                externalRemand);
            if (!directExternalAcceptance && input.courtId !== undefined)
              throw this.validation();
            let resolvedCourtId: string | null = null;
            if (directExternalAcceptance) {
              if (value.courtId !== null) {
                if (
                  (await tx.filingCourt.count({
                    where: {
                      id: value.courtId,
                      departmentId: actor.departmentId,
                    },
                  })) !== 1
                )
                  throw this.validation();
                resolvedCourtId = value.courtId;
              } else {
                resolvedCourtId = await this.resolveExternalAcceptanceCourtId(
                  tx,
                  actor.departmentId,
                  source,
                  record.externalEntry?.known ?? null,
                );
              }
            }
            if (record.version !== value.expectedVersion)
              throw this.versionConflict();
            if (
              value.acceptedAt <
                (record.filingSubmission?.submittedAt
                  .toISOString()
                  .slice(0, 10) ??
                  (externalRemand
                    ? record
                        .currentTrialRound!.sourceResult!.resultReceivedAt.toISOString()
                        .slice(0, 10)
                    : source.kind === 'EXTERNAL_ENTRY'
                      ? source.stageReachedOn
                      : '9999-12-31')) ||
              (source.kind === 'EXTERNAL_ENTRY' &&
                !externalRemand &&
                source.known.acceptedOn !== null &&
                value.acceptedAt < source.known.acceptedOn)
            )
              throw this.validation();
            const versions = [];
            for (const [category, property] of categories) {
              versions.push(
                ...(await this.materials.assertAvailableVersions(tx, actor, {
                  ownerType: 'CASE',
                  ownerId: caseId,
                  category,
                  contentVersionIds: value[property],
                  minCount: 0,
                  maxCount: 10,
                })),
              );
            }
            const disclosureVersions = value.courtDisclosureContentVersionIds
              .length
              ? await this.materials.assertAvailableVersions(tx, actor, {
                  ownerType: 'CASE',
                  ownerId: caseId,
                  category: disclosureCategory,
                  contentVersionIds: value.courtDisclosureContentVersionIds,
                  minCount: 0,
                  maxCount: 10,
                })
              : [];
            const trialRoundId =
              record.currentTrialRoundId ??
              (
                await tx.caseTrialRound.create({
                  data: {
                    caseId,
                    departmentId: actor.departmentId,
                    sequence: 1,
                    ...(source.kind === 'EXTERNAL_ENTRY'
                      ? {
                          origin: 'EXTERNAL_CURRENT' as const,
                          externalEntryId: source.entryId,
                        }
                      : {}),
                  },
                  select: { id: true },
                })
              ).id;
            const parentDate = await tx.$queryRaw<Array<{ valid: boolean }>>`
              SELECT case_second_child_acceptance_date_valid(${trialRoundId}::uuid,
                ${value.acceptedAt}::date) AS valid`;
            if (parentDate[0]?.valid !== true) throw this.validation();
            const updated = await tx.case.updateMany({
              where: {
                id: caseId,
                departmentId: actor.departmentId,
                stage: 'WAITING_FORMAL_ACCEPTANCE',
                version: value.expectedVersion,
              },
              data: {
                stage: 'WAITING_HEARING',
                courtCaseNo: value.courtCaseNo,
                acceptanceDraft: Prisma.DbNull,
                currentTrialRoundId: trialRoundId,
                version: { increment: 1 },
              },
            });
            if (updated.count !== 1) throw this.versionConflict();
            const recordedAt = new Date();
            const audit = await tx.auditEvent.create({
              data: {
                departmentId: actor.departmentId,
                actorUserId: actor.userId,
                ...(lawyerBindingId === undefined
                  ? { internalActorUserId: actor.userId }
                  : { lawyerAccountBindingId: lawyerBindingId }),
                resourceType: 'CASE',
                resourceId: caseId,
                action: 'case.acceptance.registered',
                details: {
                  fromVersion: value.expectedVersion,
                  toVersion: value.expectedVersion + 1,
                  acceptedAt: value.acceptedAt,
                  paymentDueAt: value.paymentDueAt ?? null,
                  courtCaseNo: value.courtCaseNo,
                  ...(resolvedCourtId !== null
                    ? { courtId: resolvedCourtId }
                    : {}),
                  acceptanceNoticeContentVersionIds:
                    value.acceptanceNoticeContentVersionIds,
                  paymentListContentVersionIds:
                    value.paymentListContentVersionIds,
                  serviceDocumentContentVersionIds:
                    value.serviceDocumentContentVersionIds,
                },
              },
              select: { id: true },
            });
            const acceptance = await tx.caseAcceptance.create({
              data: {
                externalEntryId:
                  source.kind === 'EXTERNAL_ENTRY' ? source.entryId : null,
                departmentId: actor.departmentId,
                caseId,
                trialRoundId,
                courtId: resolvedCourtId,
                acceptedAt: new Date(`${value.acceptedAt}T00:00:00.000Z`),
                courtCaseNo: value.courtCaseNo,
                paymentDueAt:
                  value.paymentDueAt == null
                    ? null
                    : new Date(`${value.paymentDueAt}T00:00:00.000Z`),
                recordedAt,
                recordedByUserId: actor.userId,
                auditEventId: audit.id,
              },
              select: { id: true },
            });
            await tx.case.updateMany({
              where: {
                id: caseId,
                departmentId: actor.departmentId,
                currentTrialRoundId: trialRoundId,
              },
              data: {
                currentAcceptanceId: acceptance.id,
                currentSecondInstanceResultId: null,
              },
            });
            await this.materials.freezeCaseAcceptanceReferences(
              tx,
              actor,
              caseId,
              acceptance.id,
              versions,
              audit.id,
            );
            if (
              value.hearingAt !== null ||
              value.hearingPlace !== null ||
              value.judgeName !== null
            ) {
              const hearingAudit = await tx.auditEvent.create({
                data: {
                  departmentId: actor.departmentId,
                  actorUserId: actor.userId,
                  ...(lawyerBindingId === undefined
                    ? { internalActorUserId: actor.userId }
                    : { lawyerAccountBindingId: lawyerBindingId }),
                  resourceType: 'CASE',
                  resourceId: caseId,
                  action: 'case.hearing.scheduled',
                  details: {
                    hearingAt: value.hearingAt,
                    hearingPlace: value.hearingPlace,
                    judgeName: value.judgeName,
                    fromVersion: value.expectedVersion,
                    toVersion: value.expectedVersion + 1,
                    withAcceptanceRegistration: true,
                  },
                },
                select: { id: true },
              });
              const arrangement = await tx.caseHearingArrangement.create({
                data: {
                  departmentId: actor.departmentId,
                  caseId,
                  trialRoundId,
                  externalEntryId:
                    source.kind === 'EXTERNAL_ENTRY' ? source.entryId : null,
                  hearingAt:
                    value.hearingAt === null
                      ? null
                      : new Date(`${value.hearingAt}T00:00:00.000Z`),
                  hearingPlace: value.hearingPlace,
                  judgeName: value.judgeName,
                  source: 'SCHEDULE',
                  recordedAt,
                  recordedByUserId: actor.userId,
                  fromVersion: value.expectedVersion,
                  toVersion: value.expectedVersion + 1,
                  auditEventId: hearingAudit.id,
                },
                select: { id: true },
              });
              await tx.case.updateMany({
                where: {
                  id: caseId,
                  departmentId: actor.departmentId,
                  currentTrialRoundId: trialRoundId,
                },
                data: { currentHearingArrangementId: arrangement.id },
              });
            }
            // 披露附件逐条成链，文本作为链头，详情页据此读「披露数据」。
            const disclosureEntries = [
              ...disclosureVersions.map((version) => ({
                materialId: version.materialId as string | null,
                contentVersionId: version.contentVersionId as string | null,
                text: null as string | null,
              })),
              ...(value.courtDisclosureText === null
                ? []
                : [
                    {
                      materialId: null,
                      contentVersionId: null,
                      text: value.courtDisclosureText,
                    },
                  ]),
            ];
            let priorSupplementId: string | null = null;
            for (const [index, entry] of disclosureEntries.entries()) {
              const supplementId = randomUUID();
              const supplementAudit = await tx.auditEvent.create({
                data: {
                  departmentId: actor.departmentId,
                  actorKind: 'HUMAN',
                  actorUserId: actor.userId,
                  internalActorUserId: actor.userId,
                  resourceType: 'CASE_SUPPLEMENT_ENTRY',
                  resourceId: supplementId,
                  action: 'CASE_SUPPLEMENT_APPEND',
                  details: {
                    kind: 'COURT_DISCLOSURE',
                    reason: disclosureReason,
                  },
                },
                select: { id: true },
              });
              await tx.caseSupplementEntry.create({
                data: {
                  id: supplementId,
                  priorEntryId: priorSupplementId,
                  caseId,
                  departmentId: actor.departmentId,
                  kind: 'COURT_DISCLOSURE',
                  trialRoundId,
                  text: entry.text,
                  materialId: entry.materialId,
                  contentVersionId: entry.contentVersionId,
                  reason: disclosureReason,
                  recordedByUserId: actor.userId,
                  recordedAt,
                  idempotencyKey: createHash('sha256')
                    .update(`${value.idempotencyKey}:disclosure:${index}`)
                    .digest('hex'),
                  requestFingerprint: fingerprint,
                  auditEventId: supplementAudit.id,
                },
              });
              priorSupplementId = supplementId;
            }
            const result: RegisterCaseAcceptanceResponseDto = {
              id: caseId,
              stage: 'WAITING_HEARING',
              version: value.expectedVersion + 1,
              acceptedAt: value.acceptedAt,
              courtCaseNo: value.courtCaseNo,
              recordedAt: recordedAt.toISOString(),
            };
            await tx.caseAcceptanceReceipt.create({
              data: {
                departmentId: actor.departmentId,
                actorUserId: actor.userId,
                caseId,
                idempotencyKey: value.idempotencyKey,
                requestFingerprint: fingerprint,
                resultSnapshot: { ...result },
              },
            });
            return result;
          },
          { isolationLevel: 'Serializable' },
        );
      } catch (error) {
        if (this.hasCode(error, 'P2034') || this.hasCode(error, '40001')) {
          if (attempt < 2) continue;
          throw this.versionConflict();
        }
        if (this.hasCode(error, 'P2002')) throw this.idempotencyConflict();
        throw error;
      }
    }
    throw this.versionConflict();
  }

  private normalize(input: RegisterCaseAcceptanceDto) {
    const date =
      typeof input.acceptedAt === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/u.test(input.acceptedAt)
        ? new Date(`${input.acceptedAt}T00:00:00.000Z`)
        : null;
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    const arrays = categories.map(([, property]) => input[property] ?? []);
    const allIds = arrays.flat();
    const courtCaseNo =
      typeof input.courtCaseNo === 'string' ? input.courtCaseNo.trim() : null;
    const courtId = input.courtId === undefined ? null : input.courtId;
    const hearingAt = input.hearingAt ?? null;
    const hearingPlace = input.hearingPlace?.trim() || null;
    const judgeName = input.judgeName?.trim() || null;
    const courtDisclosureText = input.courtDisclosureText?.trim() || null;
    const disclosureIds = input.courtDisclosureContentVersionIds ?? [];
    if (
      !Number.isInteger(input.expectedVersion) ||
      input.expectedVersion < 1 ||
      typeof input.idempotencyKey !== 'string' ||
      input.idempotencyKey.trim() !== input.idempotencyKey ||
      input.idempotencyKey.length < 1 ||
      input.idempotencyKey.length > 128 ||
      date === null ||
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== input.acceptedAt ||
      input.acceptedAt > today ||
      courtCaseNo === null ||
      (courtId !== null &&
        (typeof courtId !== 'string' || !uuid.test(courtId))) ||
      courtCaseNo.length < 1 ||
      courtCaseNo.length > 100 ||
      arrays.some((ids) => !Array.isArray(ids) || ids.length > 10) ||
      allIds.some((id) => typeof id !== 'string' || !uuid.test(id)) ||
      new Set(allIds).size !== allIds.length ||
      (hearingAt !== null &&
        (typeof hearingAt !== 'string' ||
          !/^\d{4}-\d{2}-\d{2}$/u.test(hearingAt) ||
          new Date(`${hearingAt}T00:00:00.000Z`).toISOString().slice(0, 10) !==
            hearingAt ||
          hearingAt < input.acceptedAt)) ||
      (hearingPlace !== null && hearingPlace.length > 500) ||
      (judgeName !== null && judgeName.length > 200) ||
      (courtDisclosureText !== null && courtDisclosureText.length > 2000) ||
      !Array.isArray(disclosureIds) ||
      disclosureIds.length > 10 ||
      disclosureIds.some((id) => typeof id !== 'string' || !uuid.test(id)) ||
      new Set(disclosureIds).size !== disclosureIds.length
    )
      throw this.validation();
    return {
      ...keyDetailDate(input),
      expectedVersion: input.expectedVersion,
      idempotencyKey: input.idempotencyKey,
      acceptedAt: input.acceptedAt,
      courtCaseNo,
      courtId,
      hearingAt,
      hearingPlace,
      judgeName,
      courtDisclosureText,
      courtDisclosureContentVersionIds: disclosureIds,
      acceptanceNoticeContentVersionIds: arrays[0],
      paymentListContentVersionIds: arrays[1],
      serviceDocumentContentVersionIds: arrays[2],
    };
  }

  private async resolveExternalAcceptanceCourtId(
    tx: Prisma.TransactionClient,
    departmentId: string,
    source: CaseSourceAnchor,
    known: Prisma.JsonValue | null,
  ): Promise<string> {
    if (source.kind === 'EXTERNAL_ENTRY' && source.known.courtId) {
      const existing = await tx.filingCourt.findFirst({
        where: { id: source.known.courtId, departmentId },
        select: { id: true },
      });
      if (existing) return existing.id;
    }
    const rawCourtName =
      known !== null &&
      typeof known === 'object' &&
      !Array.isArray(known) &&
      typeof (known as Record<string, unknown>).courtName === 'string'
        ? ((known as Record<string, unknown>).courtName as string).trim()
        : '';
    if (rawCourtName) {
      const byName = await tx.filingCourt.findFirst({
        where: { departmentId, name: rawCourtName },
        select: { id: true },
      });
      if (byName) return byName.id;
      const created = await tx.filingCourt.create({
        data: { departmentId, name: rawCourtName },
        select: { id: true },
      });
      return created.id;
    }
    const fallback = await tx.filingCourt.findFirst({
      where: { departmentId },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (fallback) return fallback.id;
    const placeholder = await tx.filingCourt.create({
      data: { departmentId, name: '未登记法院' },
      select: { id: true },
    });
    return placeholder.id;
  }

  private validation() {
    return new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: '正式立案参数无效',
    });
  }
  private forbidden() {
    return new ForbiddenException({
      code: 'ACTION_FORBIDDEN',
      message: '无权登记正式立案',
    });
  }
  private notFound() {
    return new NotFoundException({
      code: 'RESOURCE_NOT_FOUND',
      message: '案件不存在或不可访问',
    });
  }
  private invalidState() {
    return new ConflictException({
      code: 'INVALID_STATE',
      message: '案件当前不能登记正式立案',
    });
  }
  private versionConflict() {
    return new ConflictException({
      code: 'VERSION_CONFLICT',
      message: '案件状态或版本已变化',
    });
  }
  private idempotencyConflict() {
    return new ConflictException({
      code: 'IDEMPOTENCY_CONFLICT',
      message: '幂等键已用于其他登记请求',
    });
  }
  private hasCode(error: unknown, code: string): boolean {
    if (error === null || typeof error !== 'object') return false;
    const value = error as {
      code?: unknown;
      cause?: unknown;
      meta?: {
        driverAdapterError?: {
          cause?: { originalCode?: unknown; sqlState?: unknown };
        };
      };
    };
    return (
      value.code === code ||
      value.meta?.driverAdapterError?.cause?.originalCode === code ||
      value.meta?.driverAdapterError?.cause?.sqlState === code ||
      this.hasCode(value.cause, code)
    );
  }
}
