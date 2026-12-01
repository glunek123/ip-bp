import { createHash, randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { AccessControlService } from '../../access-control/access-control.service';
import { ActorContext } from '../../access-control/actor-context';
import { DatabaseService } from '../../database/database.service';
import { Prisma } from '../../generated/prisma/client';
import { isFrozenOpeningPhotoVersion, MaterialService } from '../materials';
import { syncNotaryMatterCost } from '../settlements';
import {
  NOTARY_DISPLAY_CERTIFICATE_SELECT,
  NOTARY_DISPLAY_LEAD_SELECT,
  notaryDisplayCapabilities,
  readNotaryDisplay,
} from './notary-display-read';
import { openingReviewMatchesStage } from './notary-opening-review-read';
import { readNotaryDetailFacts } from './notary-detail-read';
import { readNotaryRecordEdits } from './notary-record-edit-read';
import {
  CreateNotaryOfficeDto,
  ConfirmNotaryHandoffDto,
  ConfirmNotaryHandoffBatchDto,
  RecordNotaryEvidenceDto,
  SaveNotaryEvidenceDraftDto,
  SetNotaryOfficeStatusDto,
  TransferLeadToNotaryDto,
} from './lead-notary.dto';

const MAX_SERIALIZABLE_ATTEMPTS = 3;

type TransferResult = {
  id: string;
  businessNo: string;
  leadId: string;
  leadStatus: 'TRANSFERRED_TO_NOTARY';
  leadVersion: number;
  stage: 'PENDING_EVIDENCE';
  notaryOffice: { id: string; name: string };
  selectedProductIds: string[];
  selectedContentVersionIds: string[];
  evidenceMode: 'ONLINE_PURCHASE' | null;
  batchPurpose: string | null;
  createdAt: string;
};

type EvidenceLogistics = {
  id: string;
  companyState: 'PRESENT' | 'NONE';
  companyValue: string | null;
  trackingState: 'PRESENT' | 'NONE';
  trackingValue: string | null;
};

type EvidenceResult = {
  id: string;
  stage: 'WAITING_UNBOX';
  version: number;
  evidence: {
    evidenceAt: string;
    sampleFeeState: 'KNOWN' | 'PENDING';
    sampleFeeAmount: string | null;
    recordedAt: string;
    recordedByUserId: string;
    logistics: EvidenceLogistics[];
  };
};

@Injectable()
export class LeadNotaryService {
  constructor(
    private readonly database: DatabaseService,
    private readonly access: AccessControlService,
    private readonly materials: MaterialService,
  ) {}

  async listOffices(actor: ActorContext) {
    await this.assertInternal(actor);
    const create = await this.canManageOffices(actor);
    if (!create) {
      try {
        await this.access.buildLeadScope(actor, 'lead.evidence.decide');
      } catch (error) {
        throw this.mapAuthorization(error);
      }
    }
    const offices = await this.database.notaryOffice.findMany({
      where: { departmentId: actor.departmentId, status: 'ACTIVE' },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      select: { id: true, name: true, status: true },
    });
    return { items: offices, capabilities: { create } };
  }

  async createOffice(actor: ActorContext, input: CreateNotaryOfficeDto) {
    const name = input.name?.trim();
    if (
      typeof name !== 'string' ||
      [...name].length < 1 ||
      [...name].length > 200
    )
      throw this.validation();
    try {
      return await this.database.$transaction(
        async (tx) => {
          await this.assertInternal(actor, tx);
          await this.access.authorizeDepartmentAction(
            actor,
            'notary.office.manage',
            tx,
          );
          const office = await tx.notaryOffice.create({
            data: {
              departmentId: actor.departmentId,
              name,
              createdByUserId: actor.userId,
            },
            select: { id: true, name: true, status: true },
          });
          await tx.auditEvent.create({
            data: {
              departmentId: actor.departmentId,
              actorUserId: actor.userId,
              resourceType: 'notary_office',
              resourceId: office.id,
              action: 'notary_office.created',
              details: { name },
            },
          });
          return office;
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      if (this.isUnique(error))
        throw new ConflictException({
          code: 'OFFICE_EXISTS',
          message: '该公证处已存在',
        });
      throw this.mapAuthorization(error);
    }
  }

  async deactivateOffice(
    actor: ActorContext,
    id: string,
    input: SetNotaryOfficeStatusDto,
  ) {
    if (input.status !== 'INACTIVE') throw this.validation();
    try {
      return await this.database.$transaction(
        async (tx) => {
          await this.assertInternal(actor, tx);
          await this.access.authorizeDepartmentAction(
            actor,
            'notary.office.manage',
            tx,
          );
          const changed = await tx.notaryOffice.updateMany({
            where: { id, departmentId: actor.departmentId, status: 'ACTIVE' },
            data: { status: 'INACTIVE' },
          });
          if (changed.count !== 1) throw this.notFound();
          await tx.auditEvent.create({
            data: {
              departmentId: actor.departmentId,
              actorUserId: actor.userId,
              resourceType: 'notary_office',
              resourceId: id,
              action: 'notary_office.deactivated',
            },
          });
          return { id, status: 'INACTIVE' as const };
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      throw this.mapAuthorization(error);
    }
  }

  async transfer(
    actor: ActorContext,
    leadId: string,
    idempotencyKey: string,
    input: TransferLeadToNotaryDto,
  ): Promise<TransferResult> {
    const purpose = input.batchPurpose?.trim();
    if (
      !Array.isArray(input.selectedProductIds) ||
      input.selectedProductIds.length < 1 ||
      !input.selectedProductIds.every((id) => typeof id === 'string') ||
      new Set(input.selectedProductIds).size !==
        input.selectedProductIds.length ||
      !Array.isArray(input.selectedContentVersionIds) ||
      !input.selectedContentVersionIds.every((id) => typeof id === 'string') ||
      new Set(input.selectedContentVersionIds).size !==
        input.selectedContentVersionIds.length ||
      typeof purpose !== 'string' ||
      [...purpose].length < 1 ||
      [...purpose].length > 500 ||
      input.evidenceMode !== 'ONLINE_PURCHASE' ||
      !Number.isInteger(input.expectedVersion) ||
      input.expectedVersion < 1 ||
      (input.createNewBatch !== undefined &&
        typeof input.createNewBatch !== 'boolean')
    )
      throw this.validation();
    const newBatch = input.createNewBatch === true;
    const fingerprint = this.fingerprint({
      leadId,
      selectedProductIds: [...input.selectedProductIds].sort(),
      selectedContentVersionIds: [...input.selectedContentVersionIds].sort(),
      notaryOfficeId: input.notaryOfficeId,
      evidenceMode: input.evidenceMode,
      batchPurpose: purpose,
      expectedVersion: input.expectedVersion,
      createNewBatch: newBatch,
    });

    for (let attempt = 1; attempt <= MAX_SERIALIZABLE_ATTEMPTS; attempt += 1) {
      try {
        return await this.database.$transaction(
          async (tx) => {
            const locked = await tx.$queryRawUnsafe<Array<{ id: string }>>(
              'SELECT "id" FROM "leads" WHERE "id" = $1::uuid AND "department_id" = $2::uuid FOR UPDATE',
              leadId,
              actor.departmentId,
            );
            if (locked.length !== 1) throw this.notFound();
            const lead = await tx.lead.findFirst({
              where: { id: leadId, departmentId: actor.departmentId },
              include: {
                products: { orderBy: { position: 'asc' } },
                customer: { select: { profileStatus: true } },
                reviewDecision: { select: { id: true, result: true } },
                evidenceDecision: { select: { id: true } },
              },
            });
            if (lead === null) throw this.notFound();
            await this.assertInternal(actor, tx);
            try {
              await this.access.authorizeLead(
                actor,
                'lead.evidence.decide',
                {
                  departmentId: lead.departmentId,
                  responsibleUserId: lead.responsibleUserId,
                  ...(lead.teamId === null ? {} : { teamId: lead.teamId }),
                },
                tx,
              );
            } catch (error) {
              throw this.mapAuthorization(error);
            }
            const prior = await tx.leadCommandReceipt.findUnique({
              where: {
                departmentId_actorUserId_action_idempotencyKey: {
                  departmentId: actor.departmentId,
                  actorUserId: actor.userId,
                  action: 'notary_handoff',
                  idempotencyKey,
                },
              },
            });
            if (prior !== null)
              return this.receiptResult(prior, fingerprint, leadId);
            const reviewReady =
              (lead.activeReviewDecisionId !== null &&
                lead.reviewDecision?.id === lead.activeReviewDecisionId &&
                lead.reviewDecision.result === 'INFRINGEMENT') ||
              (lead.creationChannel === 'HISTORICAL' &&
                lead.activeReviewDecisionId === null);
            if (
              !reviewReady ||
              lead.evidenceDecision !== null ||
              (newBatch
                ? lead.status !== 'TRANSFERRED_TO_NOTARY'
                : lead.status !== 'WAITING_EVIDENCE_DECISION')
            )
              throw this.invalidState();
            if (lead.version !== input.expectedVersion)
              throw this.versionConflict();
            if (lead.customer.profileStatus !== 'ADMITTED')
              throw this.customerNotAdmitted();
            if (
              newBatch &&
              (await tx.notaryMatter.count({
                where: {
                  departmentId: actor.departmentId,
                  sourceLeadId: leadId,
                },
              })) < 1
            )
              throw this.invalidState();
            const chosenProducts = lead.products.filter((product) =>
              input.selectedProductIds.includes(product.id),
            );
            if (chosenProducts.length !== input.selectedProductIds.length)
              throw this.invalidSelection();
            const office = await tx.notaryOffice.findFirst({
              where: {
                id: input.notaryOfficeId,
                departmentId: actor.departmentId,
                status: 'ACTIVE',
              },
              select: { id: true, name: true, status: true },
            });
            if (office === null) throw this.officeUnavailable();
            const lockedOffice = await tx.$queryRawUnsafe<
              Array<{ id: string }>
            >(
              'SELECT "id" FROM "notary_offices" WHERE "id" = $1::uuid AND "department_id" = $2::uuid AND "status" = \'ACTIVE\' FOR SHARE',
              office.id,
              actor.departmentId,
            );
            if (lockedOffice.length !== 1) throw this.officeUnavailable();
            const currentVersionIds =
              await this.materials.listCurrentReferenceVersionIds(
                tx,
                actor,
                {
                  resourceType: 'lead',
                  resourceId: leadId,
                  purpose: 'LEAD_SCREENSHOT',
                },
                'lead.evidence.decide',
              );
            if (
              input.selectedContentVersionIds.some(
                (id) => !currentVersionIds.includes(id),
              )
            )
              throw this.invalidSelection();
            const materialFacts =
              input.selectedContentVersionIds.length === 0
                ? []
                : await this.materials.assertAvailableVersions(tx, actor, {
                    ownerType: 'LEAD',
                    ownerId: leadId,
                    category: 'LEAD_SCREENSHOT',
                    contentVersionIds: input.selectedContentVersionIds,
                    minCount: 0,
                    maxCount: 20,
                    leadAction: 'lead.evidence.decide',
                  });
            const changed = await tx.lead.updateMany({
              where: {
                id: leadId,
                departmentId: actor.departmentId,
                status: lead.status,
                version: input.expectedVersion,
                activeReviewDecisionId: lead.activeReviewDecisionId,
              },
              data: {
                status: 'TRANSFERRED_TO_NOTARY',
                version: { increment: 1 },
              },
            });
            if (changed.count !== 1) throw this.versionConflict();
            const businessNo = await this.allocateBusinessNo(tx);
            const matterId = randomUUID();
            const createdAt = new Date();
            const selectedProductIds = chosenProducts.map(
              (product) => product.id,
            );
            const selectedContentVersionIds = [
              ...input.selectedContentVersionIds,
            ];
            const sourceSnapshot: Prisma.InputJsonObject = {
              sourceLeadId: lead.id,
              sourceLeadBusinessNo: lead.businessNo,
              activeReviewDecisionId: lead.activeReviewDecisionId,
              customerId: lead.customerId,
              rightsHolderId: lead.rightsHolderId,
              responsibleUserId: lead.responsibleUserId,
              shopName: lead.shopName,
              caseType: lead.caseType,
              source: lead.source,
              platform: lead.platform,
              foundAt: lead.foundAt.toISOString(),
              selectedProducts: chosenProducts.map((product) => ({
                id: product.id,
                position: product.position,
                title: product.title,
                url: product.url,
                quantity: product.quantity,
                unitPrice: product.unitPrice.toFixed(2),
                commentCount: product.commentCount,
                estimatedAmount: product.estimatedAmount.toFixed(2),
              })),
              selectedContentVersionIds,
            };
            await tx.notaryMatter.create({
              data: {
                id: matterId,
                businessNo,
                departmentId: actor.departmentId,
                sourceType: 'LEAD',
                sourceLeadId: leadId,
                customerId: lead.customerId,
                rightsHolderId: lead.rightsHolderId,
                responsibleUserId: lead.responsibleUserId,
                notaryOfficeId: office.id,
                stage: 'PENDING_EVIDENCE',
                version: 1,
                evidenceMode: 'ONLINE_PURCHASE',
                batchPurpose: purpose,
                sourceSnapshot,
                createdByUserId: actor.userId,
                fromLeadVersion: input.expectedVersion,
                toLeadVersion: input.expectedVersion + 1,
                createdAt,
              },
            });
            await tx.notaryMatterProduct.createMany({
              data: selectedProductIds.map((productId) => ({
                notaryMatterId: matterId,
                sourceLeadId: leadId,
                leadProductId: productId,
              })),
            });
            if (materialFacts.length > 0)
              await tx.notaryMatterMaterial.createMany({
                data: materialFacts.map((fact) => ({
                  notaryMatterId: matterId,
                  departmentId: actor.departmentId,
                  materialId: fact.materialId,
                  contentVersionId: fact.contentVersionId,
                })),
              });
            const result: TransferResult = {
              id: matterId,
              businessNo,
              leadId,
              leadStatus: 'TRANSFERRED_TO_NOTARY',
              leadVersion: input.expectedVersion + 1,
              stage: 'PENDING_EVIDENCE',
              notaryOffice: { id: office.id, name: office.name },
              selectedProductIds,
              selectedContentVersionIds,
              evidenceMode: 'ONLINE_PURCHASE',
              batchPurpose: purpose,
              createdAt: createdAt.toISOString(),
            };
            await tx.auditEvent.create({
              data: {
                departmentId: actor.departmentId,
                actorUserId: actor.userId,
                resourceType: 'lead',
                resourceId: leadId,
                action: newBatch
                  ? 'lead.evidence_batch_created'
                  : 'lead.transferred_to_notary',
                details: {
                  notaryMatterId: matterId,
                  businessNo,
                  fromVersion: input.expectedVersion,
                  toVersion: result.leadVersion,
                  selectedProductIds,
                  selectedContentVersionIds,
                  notaryOfficeId: office.id,
                  evidenceMode: 'ONLINE_PURCHASE',
                  batchPurpose: purpose,
                },
              },
            });
            await tx.leadCommandReceipt.create({
              data: {
                departmentId: actor.departmentId,
                actorUserId: actor.userId,
                action: 'notary_handoff',
                idempotencyKey,
                requestFingerprint: fingerprint,
                resultLeadId: leadId,
                resultLeadVersion: result.leadVersion,
                resultSnapshot: result,
              },
            });
            return result;
          },
          { isolationLevel: 'Serializable' },
        );
      } catch (error) {
        if (this.isSerializationConflict(error) || this.isUnique(error)) {
          if (attempt < MAX_SERIALIZABLE_ATTEMPTS) continue;
          throw this.versionConflict();
        }
        throw this.mapAuthorization(error);
      }
    }
    throw this.versionConflict();
  }

  async confirm(
    actor: ActorContext,
    leadId: string,
    key: string,
    input: ConfirmNotaryHandoffDto,
  ): Promise<TransferResult> {
    const result = await this.confirmBatch(actor, key, {
      notaryOfficeId: input.notaryOfficeId,
      items: [{ leadId, expectedVersion: input.expectedVersion }],
    });
    return result.items[0];
  }

  async confirmBatch(
    actor: ActorContext,
    key: string,
    input: ConfirmNotaryHandoffBatchDto,
  ): Promise<{ items: TransferResult[] }> {
    if (
      !Array.isArray(input.items) ||
      input.items.length < 1 ||
      input.items.length > 20 ||
      input.items.some(
        (item) =>
          !Number.isInteger(item.expectedVersion) || item.expectedVersion < 1,
      ) ||
      new Set(input.items.map((item) => item.leadId)).size !==
        input.items.length
    )
      throw this.validation();
    const items = [...input.items].sort((a, b) =>
      a.leadId.localeCompare(b.leadId),
    );
    const fingerprint = this.fingerprint({
      items,
      notaryOfficeId: input.notaryOfficeId,
    });
    for (let attempt = 1; attempt <= MAX_SERIALIZABLE_ATTEMPTS; attempt += 1) {
      try {
        return await this.database.$transaction(
          async (tx) => {
            await this.assertInternal(actor, tx);
            for (const item of items) {
              const locked = await tx.$queryRawUnsafe<Array<{ id: string }>>(
                'SELECT "id" FROM "leads" WHERE "id" = $1::uuid AND "department_id" = $2::uuid FOR UPDATE',
                item.leadId,
                actor.departmentId,
              );
              if (locked.length !== 1) throw this.notFound();
            }
            const leads = await tx.lead.findMany({
              where: {
                id: { in: items.map((item) => item.leadId) },
                departmentId: actor.departmentId,
              },
              include: {
                products: {
                  orderBy: { position: 'asc' },
                  include: { screenshots: true },
                },
                customer: { select: { profileStatus: true } },
                reviewDecision: { select: { id: true, result: true } },
                evidenceDecision: { select: { id: true } },
              },
            });
            if (leads.length !== items.length) throw this.notFound();
            const byId = new Map(leads.map((lead) => [lead.id, lead]));
            for (const item of items) {
              const lead = byId.get(item.leadId)!;
              try {
                await this.access.authorizeLead(
                  actor,
                  'lead.evidence.decide',
                  {
                    departmentId: lead.departmentId,
                    responsibleUserId: lead.responsibleUserId,
                    ...(lead.teamId === null ? {} : { teamId: lead.teamId }),
                  },
                  tx,
                );
              } catch (error) {
                throw this.mapAuthorization(error);
              }
            }
            const prior = await tx.leadCommandReceipt.findUnique({
              where: {
                departmentId_actorUserId_action_idempotencyKey: {
                  departmentId: actor.departmentId,
                  actorUserId: actor.userId,
                  action: 'notary_handoff_auto',
                  idempotencyKey: key,
                },
              },
            });
            if (prior !== null) {
              if (
                prior.requestFingerprint !== fingerprint ||
                prior.resultLeadId !== items[0].leadId
              )
                throw new ConflictException({
                  code: 'IDEMPOTENCY_CONFLICT',
                  message: '该 Idempotency-Key 已用于不同请求',
                });
              return prior.resultSnapshot as { items: TransferResult[] };
            }
            const office = await tx.notaryOffice.findFirst({
              where: {
                id: input.notaryOfficeId,
                departmentId: actor.departmentId,
                status: 'ACTIVE',
              },
              select: { id: true, name: true },
            });
            if (office === null) throw this.officeUnavailable();
            const lockedOffice = await tx.$queryRawUnsafe<
              Array<{ id: string }>
            >(
              'SELECT "id" FROM "notary_offices" WHERE "id" = $1::uuid AND "department_id" = $2::uuid AND "status" = \'ACTIVE\' FOR SHARE',
              office.id,
              actor.departmentId,
            );
            if (lockedOffice.length !== 1) throw this.officeUnavailable();
            const results: TransferResult[] = [];
            for (const item of items) {
              const lead = byId.get(item.leadId)!;
              const reviewReady =
                (lead.activeReviewDecisionId !== null &&
                  lead.reviewDecision?.id === lead.activeReviewDecisionId &&
                  lead.reviewDecision.result === 'INFRINGEMENT') ||
                (lead.creationChannel === 'HISTORICAL' &&
                  lead.activeReviewDecisionId === null);
              if (
                lead.status !== 'WAITING_EVIDENCE_DECISION' ||
                !reviewReady ||
                lead.evidenceDecision !== null
              )
                throw this.invalidState(lead.businessNo);
              if (lead.version !== item.expectedVersion)
                throw this.versionConflict(lead.businessNo);
              if (lead.customer.profileStatus !== 'ADMITTED')
                throw this.customerNotAdmitted(lead.businessNo);
              if (lead.products.length < 1)
                throw this.invalidSelection(lead.businessNo);
              const selectedProductIds = lead.products.map(
                (product) => product.id,
              );
              const selectedContentVersionIds = lead.products.flatMap(
                (product) =>
                  product.screenshots.map(
                    (screenshot) => screenshot.contentVersionId,
                  ),
              );
              const currentVersionIds =
                await this.materials.listCurrentReferenceVersionIds(
                  tx,
                  actor,
                  {
                    resourceType: 'lead',
                    resourceId: lead.id,
                    purpose: 'LEAD_SCREENSHOT',
                  },
                  'lead.evidence.decide',
                );
              if (
                selectedContentVersionIds.some(
                  (id) => !currentVersionIds.includes(id),
                )
              )
                throw this.invalidSelection(lead.businessNo);
              const materialFacts =
                selectedContentVersionIds.length === 0
                  ? []
                  : await this.materials.assertAvailableVersions(tx, actor, {
                      ownerType: 'LEAD',
                      ownerId: lead.id,
                      category: 'LEAD_SCREENSHOT',
                      contentVersionIds: selectedContentVersionIds,
                      minCount: 0,
                      maxCount: 20,
                      leadAction: 'lead.evidence.decide',
                    });
              const changed = await tx.lead.updateMany({
                where: {
                  id: lead.id,
                  departmentId: actor.departmentId,
                  status: 'WAITING_EVIDENCE_DECISION',
                  version: item.expectedVersion,
                  activeReviewDecisionId: lead.activeReviewDecisionId,
                },
                data: {
                  status: 'TRANSFERRED_TO_NOTARY',
                  version: { increment: 1 },
                },
              });
              if (changed.count !== 1)
                throw this.versionConflict(lead.businessNo);
              const businessNo = await this.allocateBusinessNo(tx);
              const matterId = randomUUID();
              const createdAt = new Date();
              const sourceSnapshot: Prisma.InputJsonObject = {
                sourceLeadId: lead.id,
                sourceLeadBusinessNo: lead.businessNo,
                activeReviewDecisionId: lead.activeReviewDecisionId,
                customerId: lead.customerId,
                rightsHolderId: lead.rightsHolderId,
                responsibleUserId: lead.responsibleUserId,
                shopName: lead.shopName,
                caseType: lead.caseType,
                source: lead.source,
                platform: lead.platform,
                foundAt: lead.foundAt.toISOString(),
                selectedProducts: lead.products.map((product) => ({
                  id: product.id,
                  position: product.position,
                  title: product.title,
                  url: product.url,
                  quantity: product.quantity,
                  unitPrice: product.unitPrice.toFixed(2),
                  commentCount: product.commentCount,
                  estimatedAmount: product.estimatedAmount.toFixed(2),
                })),
                selectedContentVersionIds,
              };
              await tx.notaryMatter.create({
                data: {
                  id: matterId,
                  businessNo,
                  departmentId: actor.departmentId,
                  sourceType: 'LEAD',
                  sourceLeadId: lead.id,
                  customerId: lead.customerId,
                  rightsHolderId: lead.rightsHolderId,
                  responsibleUserId: lead.responsibleUserId,
                  notaryOfficeId: office.id,
                  stage: 'PENDING_EVIDENCE',
                  version: 1,
                  evidenceMode: null,
                  batchPurpose: null,
                  sourceSnapshot,
                  createdByUserId: actor.userId,
                  fromLeadVersion: item.expectedVersion,
                  toLeadVersion: item.expectedVersion + 1,
                  createdAt,
                },
              });
              await tx.notaryMatterProduct.createMany({
                data: selectedProductIds.map((productId) => ({
                  notaryMatterId: matterId,
                  sourceLeadId: lead.id,
                  leadProductId: productId,
                })),
              });
              if (materialFacts.length > 0)
                await tx.notaryMatterMaterial.createMany({
                  data: materialFacts.map((fact) => ({
                    notaryMatterId: matterId,
                    departmentId: actor.departmentId,
                    materialId: fact.materialId,
                    contentVersionId: fact.contentVersionId,
                  })),
                });
              const result: TransferResult = {
                id: matterId,
                businessNo,
                leadId: lead.id,
                leadStatus: 'TRANSFERRED_TO_NOTARY',
                leadVersion: item.expectedVersion + 1,
                stage: 'PENDING_EVIDENCE',
                notaryOffice: office,
                selectedProductIds,
                selectedContentVersionIds,
                evidenceMode: null,
                batchPurpose: null,
                createdAt: createdAt.toISOString(),
              };
              results.push(result);
              await tx.auditEvent.create({
                data: {
                  departmentId: actor.departmentId,
                  actorUserId: actor.userId,
                  resourceType: 'lead',
                  resourceId: lead.id,
                  action: 'lead.transferred_to_notary',
                  details: {
                    notaryMatterId: matterId,
                    businessNo,
                    fromVersion: item.expectedVersion,
                    toVersion: result.leadVersion,
                    selectedProductIds,
                    selectedContentVersionIds,
                    notaryOfficeId: office.id,
                    evidenceMode: null,
                    batchPurpose: null,
                  },
                },
              });
            }
            const response = { items: results };
            await tx.leadCommandReceipt.create({
              data: {
                departmentId: actor.departmentId,
                actorUserId: actor.userId,
                action: 'notary_handoff_auto',
                idempotencyKey: key,
                requestFingerprint: fingerprint,
                resultLeadId: items[0].leadId,
                resultLeadVersion: results[0].leadVersion,
                resultSnapshot: response,
              },
            });
            return response;
          },
          { isolationLevel: 'Serializable' },
        );
      } catch (error) {
        if (this.isSerializationConflict(error) || this.isUnique(error)) {
          if (attempt < MAX_SERIALIZABLE_ATTEMPTS) continue;
          throw this.versionConflict();
        }
        throw this.mapAuthorization(error);
      }
    }
    throw this.versionConflict();
  }

  async saveEvidenceDraft(
    actor: ActorContext,
    matterId: string,
    input: SaveNotaryEvidenceDraftDto,
  ) {
    const evidenceDraft = {
      shopName: input.shopName?.trim() || null,
      evidenceAt: input.evidenceAt ?? null,
      sampleFeeAmount: input.sampleFeeAmount ?? null,
      logistics: this.normalizeLogistics(input.logistics),
    };
    if (evidenceDraft.evidenceAt !== null)
      this.evidenceDate(evidenceDraft.evidenceAt);
    if (evidenceDraft.sampleFeeAmount !== null)
      this.evidenceAmount(evidenceDraft.sampleFeeAmount);
    return this.database.$transaction(async (tx) => {
      await this.assertInternal(actor, tx);
      const locked = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        'SELECT "id" FROM "notary_matters" WHERE "id" = $1::uuid AND "department_id" = $2::uuid FOR UPDATE',
        matterId,
        actor.departmentId,
      );
      if (locked.length !== 1) throw this.notFound();
      const scope = await this.access.buildLeadScope(
        actor,
        'notary.evidence.record',
        tx,
      );
      const matter = await tx.notaryMatter.findFirst({
        where: {
          id: matterId,
          departmentId: actor.departmentId,
          sourceLead: scope,
        },
        select: { stage: true, version: true },
      });
      if (matter === null) throw this.notFound();
      if (
        matter.stage !== 'PENDING_EVIDENCE' ||
        matter.version !== input.expectedVersion
      )
        throw this.matterVersionConflict();
      await tx.notaryEvidenceDraft.upsert({
        where: {
          matterId_actorUserId: { matterId, actorUserId: actor.userId },
        },
        create: {
          matterId,
          departmentId: actor.departmentId,
          actorUserId: actor.userId,
          matterVersion: matter.version,
          payload: evidenceDraft,
        },
        update: { matterVersion: matter.version, payload: evidenceDraft },
      });
      return { id: matterId, version: matter.version, evidenceDraft };
    });
  }

  private async updateEvidenceShopName(
    tx: Prisma.TransactionClient,
    actor: ActorContext,
    matterId: string,
    shopName: string,
    expectedRevision: number,
  ) {
    const scope = await this.access.buildLeadScope(actor, 'lead.read', tx);
    const matter = await tx.notaryMatter.findFirst({
      where: {
        id: matterId,
        departmentId: actor.departmentId,
        sourceLead: scope,
      },
      select: {
        sourceSnapshot: true,
        sourceLead: { select: { shopName: true, shopExternalId: true } },
        routineProfile: true,
        selectedProducts: { select: { leadProductId: true } },
      },
    });
    if (matter === null) throw this.notFound();
    const profile = matter.routineProfile;
    const before = profile?.shopName ?? matter.sourceLead.shopName;
    if (before === shopName) return;
    if ((profile?.revision ?? 0) !== expectedRevision)
      throw this.matterVersionConflict();
    if (profile === null) {
      await tx.notaryRoutineProfile.create({
        data: {
          matterId,
          departmentId: actor.departmentId,
          shopName,
          shopExternalId: matter.sourceLead.shopExternalId,
          products: this.selectedProductSnapshot(
            matter.sourceSnapshot,
            matter.selectedProducts.map((item) => item.leadProductId),
          ),
        },
      });
    } else {
      await tx.notaryRoutineProfile.update({
        where: { matterId },
        data: { shopName, revision: { increment: 1 } },
      });
    }
    await tx.auditEvent.create({
      data: {
        departmentId: actor.departmentId,
        actorUserId: actor.userId,
        resourceType: 'notary_matter',
        resourceId: matterId,
        action: 'notary.routine.updated',
        details: {
          fromRevision: expectedRevision,
          toRevision: expectedRevision + 1,
          before: { shopName: before },
          after: { shopName },
        },
      },
    });
  }

  /**
   * 登记样品费退款：仅待退货阶段、只增不改、不推进流程。
   * 样品费净值由读取侧现算「取证登记金额 − 累计退款」，不改写历史取证数据。
   */
  /**
   * 设置样品费退款：一个可随时修改的值，现样品费 = 登记样品费 − 本值。
   * 不推进流程，也不改动原登记样品费。
   */
  async setSampleFeeRefund(
    actor: ActorContext,
    matterId: string,
    input: { amount: string; note?: string | null },
  ): Promise<{
    matterId: string;
    sampleFeeAmount: string | null;
    refundAmount: string;
    netSampleFee: string | null;
    recordedAt: string;
  }> {
    let amount: Prisma.Decimal;
    try {
      amount = new Prisma.Decimal(input.amount.trim());
    } catch {
      throw new BadRequestException({
        code: 'INVALID_REFUND_AMOUNT',
        message: '请输入有效的退款金额',
      });
    }
    if (amount.lessThan(0) || amount.decimalPlaces() > 2)
      throw new BadRequestException({
        code: 'INVALID_REFUND_AMOUNT',
        message: '退款金额不能为负，最多两位小数',
      });
    const note = input.note?.trim() ? input.note.trim() : null;
    if (note !== null && note.length > 500)
      throw new BadRequestException({
        code: 'INVALID_REFUND_NOTE',
        message: '备注不能超过 500 字',
      });

    for (let attempt = 1; attempt <= MAX_SERIALIZABLE_ATTEMPTS; attempt += 1) {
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
                sampleFeeRefund: true,
                evidence: {
                  select: { sampleFeeState: true, sampleFeeAmount: true },
                },
                sourceLead: {
                  select: { responsibleUserId: true, teamId: true },
                },
              },
            });
            if (matter === null) throw this.notFound();
            await this.assertInternal(actor, tx);
            try {
              await this.access.authorizeLead(
                actor,
                'notary.evidence.record',
                {
                  departmentId: matter.departmentId,
                  responsibleUserId: matter.sourceLead.responsibleUserId,
                  ...(matter.sourceLead.teamId === null
                    ? {}
                    : { teamId: matter.sourceLead.teamId }),
                },
                tx,
              );
            } catch (error) {
              throw this.mapAuthorization(error);
            }
            const registered =
              matter.evidence?.sampleFeeState === 'KNOWN'
                ? (matter.evidence?.sampleFeeAmount ?? null)
                : null;
            if (registered === null)
              throw new ConflictException({
                code: 'SAMPLE_FEE_UNKNOWN',
                message: '该事项尚未登记样品费，无法设置退款',
              });
            if (amount.greaterThan(registered))
              throw new ConflictException({
                code: 'REFUND_EXCEEDS_SAMPLE_FEE',
                message: `退款金额不能超过样品费 ${registered.toFixed(2)} 元`,
              });
            const before = matter.sampleFeeRefund;
            if (!before.equals(amount)) {
              await tx.auditEvent.create({
                data: {
                  departmentId: actor.departmentId,
                  actorUserId: actor.userId,
                  internalActorUserId: actor.userId,
                  resourceType: 'notary_matter',
                  resourceId: matterId,
                  action: 'notary.sample_fee.refund.set',
                  details: {
                    refundBefore: before.toFixed(2),
                    refundAfter: amount.toFixed(2),
                    sampleFeeAmount: registered.toFixed(2),
                    netAfter: registered.minus(amount).toFixed(2),
                    note,
                  },
                },
              });
              await tx.notaryMatter.update({
                where: {
                  id_departmentId: {
                    id: matterId,
                    departmentId: actor.departmentId,
                  },
                },
                data: { sampleFeeRefund: amount },
              });
            }
            return {
              matterId,
              sampleFeeAmount: registered.toFixed(2),
              refundAmount: amount.toFixed(2),
              netSampleFee: registered.minus(amount).toFixed(2),
              recordedAt: new Date().toISOString(),
            };
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2034' &&
          attempt < MAX_SERIALIZABLE_ATTEMPTS
        )
          continue;
        throw error;
      }
    }
    throw new ConflictException({
      code: 'CONFLICT_RETRY',
      message: '并发冲突，请重试',
    });
  }

  /** 样品费退款汇总：原样品费、当前退款值、现样品费。 */
  async sampleFeeRefundSummary(actor: ActorContext, matterId: string) {
    return this.database.$transaction(async (tx) => {
      const matter = await tx.notaryMatter.findFirst({
        where: { id: matterId, departmentId: actor.departmentId },
        select: {
          id: true,
          stage: true,
          sampleFeeRefund: true,
          evidence: {
            select: { sampleFeeState: true, sampleFeeAmount: true },
          },
        },
      });
      if (matter === null) throw this.notFound();
      const registered =
        matter.evidence?.sampleFeeState === 'KNOWN'
          ? (matter.evidence?.sampleFeeAmount ?? null)
          : null;
      const refund = matter.sampleFeeRefund;
      return {
        matterId,
        stage: matter.stage,
        sampleFeeState: matter.evidence?.sampleFeeState ?? 'PENDING',
        // 原样品费：取证登记的金额，不因退款而变化。
        sampleFeeAmount: registered === null ? null : registered.toFixed(2),
        // 退款金额：可随时修改的单值。
        refundAmount: refund.toFixed(2),
        // 现样品费：原样品费 − 退款金额。
        netSampleFee:
          registered === null ? null : registered.minus(refund).toFixed(2),
        canRefund: registered !== null,
      };
    });
  }

  async recordEvidence(
    actor: ActorContext,
    matterId: string,
    idempotencyKey: string,
    input: RecordNotaryEvidenceDto,
  ): Promise<EvidenceResult> {
    const normalized = this.normalizeEvidence(input);
    const fingerprint = this.fingerprint({
      matterId,
      ...normalized.fingerprint,
    });
    for (let attempt = 1; attempt <= MAX_SERIALIZABLE_ATTEMPTS; attempt += 1) {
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
              include: {
                sourceLead: {
                  select: { responsibleUserId: true, teamId: true },
                },
              },
            });
            if (matter === null) throw this.notFound();
            await this.assertInternal(actor, tx);
            try {
              await this.access.authorizeLead(
                actor,
                'notary.evidence.record',
                {
                  departmentId: matter.departmentId,
                  responsibleUserId: matter.sourceLead.responsibleUserId,
                  ...(matter.sourceLead.teamId === null
                    ? {}
                    : { teamId: matter.sourceLead.teamId }),
                },
                tx,
              );
            } catch (error) {
              throw this.mapAuthorization(error);
            }
            const receipt = await tx.notaryMatterCommandReceipt.findUnique({
              where: {
                departmentId_actorUserId_action_idempotencyKey: {
                  departmentId: actor.departmentId,
                  actorUserId: actor.userId,
                  action: 'evidence.record',
                  idempotencyKey,
                },
              },
            });
            if (receipt !== null)
              return this.evidenceReceiptResult(receipt, fingerprint, matterId);
            if (matter.stage !== 'PENDING_EVIDENCE')
              throw new ConflictException({
                code: 'INVALID_STATE',
                message: '该公证事项当前不能登记取证物流',
              });
            if (matter.version !== input.expectedVersion)
              throw this.matterVersionConflict();
            if (normalized.shopName !== undefined)
              await this.updateEvidenceShopName(
                tx,
                actor,
                matterId,
                normalized.shopName,
                input.expectedRoutineRevision ?? 0,
              );
            const changed = await tx.notaryMatter.updateMany({
              where: {
                id: matterId,
                departmentId: actor.departmentId,
                stage: 'PENDING_EVIDENCE',
                version: input.expectedVersion,
              },
              data: {
                stage: 'WAITING_UNBOX',
                version: input.expectedVersion + 1,
              },
            });
            if (changed.count !== 1) throw this.matterVersionConflict();
            const recordedAt = new Date();
            const logistics = normalized.logistics.map((row) => ({
              id: randomUUID(),
              ...row,
            }));
            await tx.notaryMatterEvidence.create({
              data: {
                matterId,
                departmentId: actor.departmentId,
                evidenceAt: normalized.evidenceDate,
                sampleFeeState: normalized.sampleFeeState,
                sampleFeeAmount: normalized.sampleFeeAmount,
                recordedByUserId: actor.userId,
                recordedAt,
              },
            });
            await tx.notaryMatterLogistics.createMany({
              data: logistics.map((row, index) => ({
                ...row,
                matterId,
                position: index + 1,
              })),
            });
            const result: EvidenceResult = {
              id: matterId,
              stage: 'WAITING_UNBOX',
              version: input.expectedVersion + 1,
              evidence: {
                evidenceAt: normalized.evidenceAt,
                sampleFeeState: normalized.sampleFeeState,
                sampleFeeAmount: normalized.sampleFeeAmount,
                recordedAt: recordedAt.toISOString(),
                recordedByUserId: actor.userId,
                logistics,
              },
            };
            const event = await tx.auditEvent.create({
              data: {
                departmentId: actor.departmentId,
                actorUserId: actor.userId,
                resourceType: 'notary_matter',
                resourceId: matterId,
                action: 'notary.evidence_recorded',
                details: {
                  fromStage: 'PENDING_EVIDENCE',
                  toStage: 'WAITING_UNBOX',
                  fromVersion: input.expectedVersion,
                  toVersion: result.version,
                  evidenceAt: normalized.evidenceAt,
                  sampleFeeState: normalized.sampleFeeState,
                  sampleFeeAmount: normalized.sampleFeeAmount,
                  logisticsIds: logistics.map((row) => row.id),
                },
              },
            });
            await syncNotaryMatterCost(tx, {
              departmentId: actor.departmentId,
              matterId,
              category: 'SAMPLE',
              state: normalized.sampleFeeState,
              amount: normalized.sampleFeeAmount,
              feeDate: normalized.evidenceDate,
              sourceActionEventId: event.id,
            });
            await tx.notaryEvidenceDraft.deleteMany({
              where: { matterId, actorUserId: actor.userId },
            });
            await tx.notaryMatterCommandReceipt.create({
              data: {
                departmentId: actor.departmentId,
                actorUserId: actor.userId,
                action: 'evidence.record',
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
        if (this.isSerializationConflict(error) || this.isUnique(error)) {
          if (attempt < MAX_SERIALIZABLE_ATTEMPTS) continue;
          throw this.matterVersionConflict();
        }
        throw this.mapAuthorization(error);
      }
    }
    throw this.matterVersionConflict();
  }

  async getMatter(actor: ActorContext, id: string) {
    if (
      actor.clientCustomerId !== undefined ||
      actor.notaryOfficeId !== undefined ||
      actor.lawyerAccountId !== undefined
    )
      throw this.mapAuthorization(new ForbiddenException());
    await this.assertInternal(actor);
    let scope;
    try {
      scope = await this.access.buildLeadScope(actor, 'lead.read');
    } catch (error) {
      throw this.mapAuthorization(error);
    }
    const matter = await this.database.notaryMatter.findFirst({
      where: { id, departmentId: actor.departmentId, sourceLead: scope },
      include: {
        sourceLead: {
          select: {
            ...NOTARY_DISPLAY_LEAD_SELECT,
            customerId: true,
            departmentId: true,
            pushedAt: true,
            externalSourceRef: true,
            remark: true,
            infringements: { select: { type: true }, orderBy: { type: 'asc' } },
            responsibleMembership: {
              select: { user: { select: { displayName: true } } },
            },
          },
        },
        routineProfile: true,
        evidenceDrafts: { where: { actorUserId: actor.userId }, take: 1 },
        costs: true,
        notaryOffice: { select: { id: true, name: true } },
        evidence: {
          include: { logistics: { orderBy: { position: 'asc' } } },
        },
        evidenceCorrections: {
          orderBy: { revision: 'asc' },
          include: { logistics: { orderBy: { position: 'asc' } } },
        },
        openingSenderCorrections: { orderBy: { revision: 'asc' } },
        opening: true,
        openingReviewDecision: {
          select: {
            result: true,
            reason: true,
            actorKind: true,
            actorDisplayNameSnapshot: true,
            decidedAt: true,
            archivedAt: true,
          },
        },
        issuanceDecision: {
          select: {
            decision: true,
            openingRemark: true,
            actorDisplayNameSnapshot: true,
            decidedAt: true,
          },
        },
        certificate: { select: NOTARY_DISPLAY_CERTIFICATE_SELECT },
        returnArchive: {
          select: {
            returnChoice: true,
            fromStage: true,
            archiveType: true,
            archiveDate: true,
            notaryFeeAmount: true,
            sampleFeeAmount: true,
            archiveReason: true,
            archivedAt: true,
            actorDisplayNameSnapshot: true,
            fromVersion: true,
            toVersion: true,
            amounts: {
              select: {
                kind: true,
                state: true,
                amount: true,
                partyKind: true,
                partyName: true,
                sourceEvidenceMatterId: true,
              },
            },
          },
        },
        selectedProducts: {
          include: { product: true },
          orderBy: { leadProductId: 'asc' },
        },
        selectedMaterials: {
          include: {
            contentVersion: {
              select: { originalFilename: true, mimeType: true },
            },
          },
          orderBy: { contentVersionId: 'asc' },
        },
      },
    });
    if (matter === null) throw this.notFound();
    // 历史迁移（旧库）缺少开箱/出证过程记录，放宽回执完整性校验，仅保证可读。
    const legacySnapshot = matter.sourceSnapshot as Record<
      string,
      unknown
    > | null;
    const isLegacyBackfill =
      legacySnapshot?.source === 'NOCOBASE' ||
      (typeof legacySnapshot?.legacyId === 'string' &&
        matter.sourceLead.externalSourceRef ===
          `nocobase:${legacySnapshot.legacyId}`) ||
      matter.sourceLead.creationChannel === 'HISTORICAL';
    const earlyArchive =
      matter.stage === 'ARCHIVED' &&
      matter.returnArchive?.fromStage != null &&
      matter.returnArchive.fromStage !== 'WAITING_RETURN';
    if (matter.stage === 'WAITING_UNBOX' && matter.evidence === null)
      if (!isLegacyBackfill) throw this.corruptReceipt();
    if (
      !earlyArchive &&
      matter.stage !== 'PENDING_EVIDENCE' &&
      matter.stage !== 'WAITING_UNBOX' &&
      matter.opening === null
    )
      if (!isLegacyBackfill) throw this.corruptReceipt();
    if (
      !earlyArchive &&
      !openingReviewMatchesStage(matter.stage, matter.openingReviewDecision) &&
      !(
        matter.stage === 'ARCHIVED' &&
        matter.openingReviewDecision != null &&
        matter.openingReviewDecision.archivedAt === null
      )
    )
      if (!isLegacyBackfill) throw this.corruptReceipt();
    const isOpeningArchive =
      matter.stage === 'ARCHIVED' &&
      matter.openingReviewDecision?.archivedAt != null;
    const isIssuedArchive =
      !earlyArchive &&
      matter.stage === 'ARCHIVED' &&
      matter.issuanceDecision?.decision === 'ISSUE';
    const isReturnArchive =
      matter.stage === 'ARCHIVED' &&
      matter.issuanceDecision?.decision === 'NO_ISSUE';
    if (
      (matter.stage === 'WAITING_CERTIFICATE' &&
        matter.issuanceDecision?.decision !== 'ISSUE') ||
      (matter.stage === 'WAITING_RETURN' &&
        matter.issuanceDecision?.decision !== 'NO_ISSUE') ||
      (matter.stage !== 'WAITING_CERTIFICATE' &&
        matter.stage !== 'WAITING_RETURN' &&
        matter.stage !== 'ARCHIVED' &&
        matter.issuanceDecision != null) ||
      (matter.stage === 'ARCHIVED' &&
        !isOpeningArchive &&
        !isIssuedArchive &&
        !isReturnArchive &&
        !earlyArchive) ||
      (isOpeningArchive &&
        ((matter.issuanceDecision !== null &&
          matter.issuanceDecision !== undefined) ||
          matter.certificate != null ||
          matter.returnArchive != null)) ||
      (isIssuedArchive &&
        (matter.certificate == null || matter.returnArchive != null)) ||
      (isReturnArchive &&
        (matter.certificate != null || matter.returnArchive == null)) ||
      (matter.stage !== 'ARCHIVED' && matter.returnArchive != null) ||
      (matter.stage !== 'ARCHIVED' && matter.certificate != null)
    )
      if (!isLegacyBackfill) throw this.corruptReceipt();
    const archive = matter.returnArchive;
    let refund = null;
    let freight = null;
    if (isReturnArchive && archive != null) {
      if (
        archive.returnChoice === null ||
        !archive.archiveReason.trim() ||
        archive.archiveReason.trim() !== archive.archiveReason ||
        Array.from(archive.archiveReason).length > 5000 ||
        !archive.actorDisplayNameSnapshot.trim() ||
        archive.toVersion !== matter.version ||
        archive.fromVersion !== matter.version - 1
      )
        if (!isLegacyBackfill) throw this.corruptReceipt();
      for (const row of archive.amounts) {
        if (
          !['REFUND', 'FREIGHT'].includes(row.kind) ||
          (row.kind === 'REFUND' && refund !== null) ||
          (row.kind === 'FREIGHT' && freight !== null) ||
          (row.kind === 'REFUND' && row.sourceEvidenceMatterId !== matter.id) ||
          (row.kind === 'FREIGHT' && row.sourceEvidenceMatterId !== null) ||
          !['KNOWN', 'PENDING'].includes(row.state) ||
          (row.state === 'KNOWN' && row.amount === null) ||
          (row.state === 'PENDING' && row.amount !== null) ||
          (row.amount !== null && row.amount.toNumber() < 0) ||
          (row.partyKind !== null &&
            !['CUSTOMER', 'FIRM', 'MERCHANT', 'OTHER'].includes(
              row.partyKind,
            )) ||
          (row.amount !== null &&
            row.amount.toNumber() > 0 &&
            row.partyKind === null) ||
          (row.amount === null || row.amount.toNumber() === 0
            ? row.partyKind !== null || row.partyName !== null
            : row.partyKind === 'OTHER'
              ? !row.partyName?.trim()
              : row.partyName !== null)
        )
          if (!isLegacyBackfill) throw this.corruptReceipt();
        const summary = {
          state: row.state,
          amount: row.amount?.toFixed(2) ?? null,
          partyKind: row.partyKind,
          partyName: row.partyName,
        };
        if (row.kind === 'REFUND') refund = summary;
        else freight = summary;
      }
      if (
        (archive.returnChoice === 'KEEP' &&
          (refund !== null || freight !== null)) ||
        (archive.returnChoice === 'REFUND_ONLY' &&
          (refund === null || freight !== null)) ||
        (archive.returnChoice === 'RETURN' &&
          (refund === null || freight === null))
      )
        if (!isLegacyBackfill) throw this.corruptReceipt();
    }
    const openingReferenceRows =
      matter.opening === null
        ? []
        : await this.database.materialReference.findMany({
            where: {
              departmentId: actor.departmentId,
              resourceType: 'notary_matter',
              resourceId: id,
              purpose: 'NOTARY_OPENING_PHOTO',
              actionEventId: { not: null },
              actionEvent: {
                action: 'notary.opening_recorded',
                resourceType: 'notary_matter',
                resourceId: id,
                departmentId: actor.departmentId,
              },
              material: {
                departmentId: actor.departmentId,
                ownerType: 'NOTARY_MATTER',
                ownerId: id,
                category: 'NOTARY_OPENING_PHOTO',
                status: 'ACTIVE',
              },
              contentVersion: { status: 'AVAILABLE' },
            },
            orderBy: { createdAt: 'asc' },
            select: {
              materialId: true,
              contentVersionId: true,
              contentVersion: {
                select: { originalFilename: true, mimeType: true },
              },
              actionEvent: { select: { details: true } },
            },
          });
    const openingReferences = openingReferenceRows.filter((reference) =>
      isFrozenOpeningPhotoVersion(
        reference.actionEvent?.details,
        reference.contentVersionId,
      ),
    );
    if (matter.opening !== null && openingReferences.length < 1)
      if (!isLegacyBackfill) throw this.corruptReceipt();
    const productSnapshot = this.selectedProductSnapshot(
      matter.sourceSnapshot,
      matter.selectedProducts.map((item) => item.leadProductId),
      isLegacyBackfill,
    );
    const rawCurrentProducts = matter.routineProfile
      ? this.selectedProductSnapshot(
          { selectedProducts: matter.routineProfile.products },
          matter.selectedProducts.map((item) => item.leadProductId),
          isLegacyBackfill,
        )
      : productSnapshot;
    const lpById = new Map(
      matter.selectedProducts
        .filter((item) => item.product != null)
        .map((item) => [item.leadProductId, item.product]),
    );
    const currentProducts = rawCurrentProducts.map((item) => {
      const lp = lpById.get(item.id);
      if (!lp) return item;
      return {
        ...item,
        legacyTortId: lp.legacyTortId ?? null,
        tortNotes: lp.tortNotes ?? null,
        orderSpecs: lp.orderSpecs ?? null,
        orderAmount: lp.orderAmount == null ? null : lp.orderAmount.toFixed(2),
        orderExpress: lp.orderExpress ?? null,
        orderTracking: lp.orderTracking ?? null,
        orderStatus: lp.orderStatus ?? null,
        exhibitNumber: lp.exhibitNumber ?? null,
        exhibitShelf: lp.exhibitShelf ?? null,
        exhibitOutbound: lp.exhibitOutbound ?? null,
        returnAmount:
          lp.returnAmount == null ? null : lp.returnAmount.toFixed(2),
        returnShipping:
          lp.returnShipping == null ? null : lp.returnShipping.toFixed(2),
      };
    });
    const versionSnapshot = this.selectedVersionSnapshot(
      matter.sourceSnapshot,
      matter.selectedMaterials.map((item) => item.contentVersionId),
      isLegacyBackfill,
    );
    const frozenPhotoCount = new Set(
      openingReferences.map((reference) => reference.contentVersionId),
    ).size;
    const recordEdits = await readNotaryRecordEdits(this.access, actor, matter);
    const display = await readNotaryDisplay(
      this.database,
      this.access,
      actor,
      matter,
      frozenPhotoCount,
    );
    const selectedMaterials = versionSnapshot.flatMap((id) => {
      const item = matter.selectedMaterials.find(
        (selection) => selection.contentVersionId === id,
      );
      if (item === undefined) {
        // 历史迁移缺失的材料直接跳过，不阻断详情
        if (!isLegacyBackfill) throw this.corruptReceipt();
        return [];
      }
      return [
        {
          materialId: item.materialId,
          contentVersionId: item.contentVersionId,
          originalFilename: item.contentVersion.originalFilename,
          mimeType: item.contentVersion.mimeType,
        },
      ];
    });
    const sourceSnapshot = matter.sourceSnapshot;
    const originalReviewId =
      sourceSnapshot !== null &&
      typeof sourceSnapshot === 'object' &&
      !Array.isArray(sourceSnapshot) &&
      typeof sourceSnapshot.activeReviewDecisionId === 'string'
        ? sourceSnapshot.activeReviewDecisionId
        : null;
    const originalReview =
      originalReviewId === null
        ? null
        : await this.database.leadReviewDecision.findFirst({
            where: {
              id: originalReviewId,
              leadId: matter.sourceLeadId,
              customerId: matter.customerId,
              departmentId: actor.departmentId,
            },
            select: {
              id: true,
              leadId: true,
              customerId: true,
              departmentId: true,
              result: true,
              actorKind: true,
              reviewerDisplayNameSnapshot: true,
              decidedAt: true,
              reason: true,
            },
          });
    const detailFacts = readNotaryDetailFacts({
      snapshot: sourceSnapshot,
      sourceLead: matter.sourceLead,
      matter,
      review: originalReview,
      products: currentProducts,
      routineRevision: matter.routineProfile?.revision ?? 0,
      screenshots: selectedMaterials,
      fees: display.fees,
    });
    const evidenceDraft = matter.evidenceDrafts?.[0];
    const effectiveSample = matter.costs?.find(
      (item) => item.category === 'SAMPLE',
    );
    return {
      id: matter.id,
      businessNo: matter.businessNo,
      leadId: matter.sourceLeadId,
      leadStatus: 'TRANSFERRED_TO_NOTARY' as const,
      leadVersion: matter.toLeadVersion,
      stage: matter.stage,
      version: matter.version,
      routineRevision: matter.routineProfile?.revision ?? 0,
      ...(matter.stage === 'PENDING_EVIDENCE' &&
      evidenceDraft?.matterVersion === matter.version
        ? { evidenceDraft: evidenceDraft.payload }
        : {}),
      disclosureRequired: matter.sourceLead.needDisclose,
      recordEdits,
      capabilities: await notaryDisplayCapabilities(
        this.access,
        actor,
        matter,
        frozenPhotoCount,
      ),
      ...display,
      detailFacts,
      certificateFiles:
        matter.certificate == null
          ? []
          : await this.materials.listFrozenCertificateFiles(
              actor,
              matter.id,
              matter.certificate.id,
            ),
      returnArchive:
        archive === null || archive === undefined
          ? null
          : {
              returnChoice: archive.returnChoice,
              ...(archive.archiveType != null
                ? {
                    archiveType: archive.archiveType,
                    archiveDate: archive.archiveDate
                      ?.toISOString()
                      .slice(0, 10),
                    notaryFeeAmount:
                      archive.notaryFeeAmount?.toFixed(2) ?? null,
                    sampleFeeAmount:
                      archive.sampleFeeAmount?.toFixed(2) ?? null,
                  }
                : {}),
              archiveReason: archive.archiveReason,
              archivedAt: archive.archivedAt.toISOString(),
              actorDisplayName: archive.actorDisplayNameSnapshot,
              refund,
              freight,
            },
      issuanceDecision:
        matter.issuanceDecision == null
          ? null
          : {
              decision: matter.issuanceDecision.decision,
              openingRemark: matter.issuanceDecision.openingRemark ?? null,
              actorDisplayName:
                matter.issuanceDecision.actorDisplayNameSnapshot,
              decidedAt: matter.issuanceDecision.decidedAt.toISOString(),
            },
      reviewDecision:
        matter.openingReviewDecision === null
          ? null
          : {
              result: matter.openingReviewDecision.result,
              reason: matter.openingReviewDecision.reason,
              actorKind: matter.openingReviewDecision.actorKind,
              actorDisplayName:
                matter.openingReviewDecision.actorDisplayNameSnapshot,
              decidedAt: matter.openingReviewDecision.decidedAt.toISOString(),
              archivedAt:
                matter.openingReviewDecision.archivedAt?.toISOString() ?? null,
            },
      opening:
        matter.opening === null
          ? null
          : {
              senderName:
                recordEdits.openingSender?.effective.senderName ?? null,
              senderPhone:
                recordEdits.openingSender?.effective.senderPhone ?? null,
              senderAddress:
                recordEdits.openingSender?.effective.senderAddress ?? null,
              recordedAt: matter.opening.recordedAt.toISOString(),
              recordedByUserId: matter.opening.recordedByUserId,
              photos: openingReferences.map((reference) => ({
                materialId: reference.materialId,
                contentVersionId: reference.contentVersionId,
                originalFilename: reference.contentVersion.originalFilename,
                mimeType: reference.contentVersion.mimeType,
              })),
            },
      evidence:
        matter.evidence === null
          ? null
          : {
              evidenceAt:
                recordEdits.evidence?.effective.evidenceAt ??
                matter.evidence.evidenceAt.toISOString().slice(0, 10),
              sampleFeeState:
                effectiveSample?.state ?? matter.evidence.sampleFeeState,
              sampleFeeAmount:
                (effectiveSample
                  ? effectiveSample.amount
                  : matter.evidence.sampleFeeAmount
                )?.toFixed(2) ?? null,
              recordedAt: matter.evidence.recordedAt.toISOString(),
              recordedByUserId: matter.evidence.recordedByUserId,
              logistics: recordEdits.evidence?.effective.logistics ?? [],
            },
      notaryOffice: matter.notaryOffice,
      // 旧库迁移补充信息（只读展示，与原生字段同区呈现）
      legacyNotarization: {
        type: matter.legacyNotarizationType ?? null,
        platform: matter.legacyNotarizationPlatform ?? null,
        number: matter.legacyNotarizationNumber ?? null,
        uploadOn: matter.legacyUploadOn?.toISOString().slice(0, 10) ?? null,
        openOn:
          matter.legacyForensicsOpenOn?.toISOString().slice(0, 10) ?? null,
        confirmOn:
          matter.legacyForensicsConfirmOn?.toISOString().slice(0, 10) ?? null,
        approveOn:
          matter.legacyForensicsApproveOn?.toISOString().slice(0, 10) ?? null,
        issueOn:
          matter.legacyForensicsIssueOn?.toISOString().slice(0, 10) ?? null,
        office: matter.legacyNotaryOffice ?? null,
        senderName: matter.legacySenderName ?? null,
        senderPhone: matter.legacySenderPhone ?? null,
        senderAddress: matter.legacySenderAddress ?? null,
        senderTracking: matter.legacySenderTracking ?? null,
        checkOpinion: matter.legacyForensicsCheckOpinion ?? null,
        checkNote: matter.legacyForensicsCheckNote ?? null,
        checkResult: matter.legacyForensicsCheckResult ?? null,
        checkInfo: matter.legacyForensicsCheckInfo ?? null,
      },
      selectedProductIds: productSnapshot.map((item) => item.id),
      selectedContentVersionIds: versionSnapshot,
      evidenceMode: matter.evidenceMode,
      batchPurpose: matter.batchPurpose,
      createdAt: matter.createdAt.toISOString(),
      sourceLead: {
        id: matter.sourceLead.id,
        businessNo: matter.sourceLead.businessNo,
      },
      selectedProducts: currentProducts,
      selectedMaterials,
    };
  }

  private normalizeEvidence(input: RecordNotaryEvidenceDto) {
    if (
      typeof input.evidenceAt !== 'string' ||
      !Number.isInteger(input.expectedVersion) ||
      input.expectedVersion < 1 ||
      !Array.isArray(input.logistics) ||
      input.logistics.length < 1
    )
      throw this.validation();
    const evidenceDate = this.evidenceDate(input.evidenceAt);
    if (input.sampleFeeState !== 'KNOWN' && input.sampleFeeState !== 'PENDING')
      throw this.validation();
    let sampleFeeAmount: string | null;
    if (input.sampleFeeState === 'KNOWN') {
      if (typeof input.sampleFeeAmount !== 'string') throw this.validation();
      sampleFeeAmount = this.evidenceAmount(input.sampleFeeAmount);
    } else {
      if (input.sampleFeeAmount !== null && input.sampleFeeAmount !== undefined)
        throw this.validation();
      sampleFeeAmount = null;
    }
    const logistics = this.normalizeLogistics(input.logistics);
    const shopName = input.shopName?.trim();
    if (input.shopName !== undefined && (!shopName || shopName.length > 200))
      throw this.validation();
    if (
      input.expectedRoutineRevision !== undefined &&
      (!Number.isInteger(input.expectedRoutineRevision) ||
        input.expectedRoutineRevision < 0 ||
        shopName === undefined)
    )
      throw this.validation();
    return {
      evidenceAt: input.evidenceAt,
      evidenceDate,
      sampleFeeState: input.sampleFeeState,
      sampleFeeAmount,
      logistics,
      shopName,
      fingerprint: {
        evidenceAt: input.evidenceAt,
        sampleFeeState: input.sampleFeeState,
        sampleFeeAmount,
        logistics,
        expectedVersion: input.expectedVersion,
        ...(shopName === undefined
          ? {}
          : {
              shopName,
              expectedRoutineRevision: input.expectedRoutineRevision ?? 0,
            }),
      },
    };
  }

  private evidenceDate(value: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) throw this.validation();
    const date = new Date(value + 'T00:00:00.000Z');
    if (
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    )
      throw this.validation();
    return date;
  }

  private evidenceAmount(value: string) {
    if (!/^(0|[1-9]\d{0,15})\.\d{2}$/u.test(value)) throw this.validation();
    return value;
  }

  private normalizeLogistics(rows: RecordNotaryEvidenceDto['logistics']) {
    const field = (
      state: unknown,
      value: unknown,
      maxLength: number,
    ): { state: 'PRESENT' | 'NONE'; value: string | null } => {
      if (state === 'NONE') {
        if (value !== null && value !== undefined) throw this.validation();
        return { state, value: null };
      }
      if (state !== 'PRESENT' || typeof value !== 'string')
        throw this.validation();
      const trimmed = value.trim();
      if (trimmed.length < 1 || [...trimmed].length > maxLength)
        throw this.validation();
      return { state, value: trimmed };
    };
    return rows.map((row) => {
      if (row === null || typeof row !== 'object') throw this.validation();
      const company = field(row.companyState, row.companyValue, 200);
      const tracking = field(row.trackingState, row.trackingValue, 100);
      return {
        companyState: company.state,
        companyValue: company.value,
        trackingState: tracking.state,
        trackingValue: tracking.value,
      };
    });
  }

  private evidenceReceiptResult(
    receipt: {
      requestFingerprint: string;
      resultMatterId: string;
      resultMatterVersion: number;
      resultSnapshot: unknown;
    },
    fingerprint: string,
    matterId: string,
  ): EvidenceResult {
    if (
      receipt.requestFingerprint !== fingerprint ||
      receipt.resultMatterId !== matterId
    )
      throw new ConflictException({
        code: 'IDEMPOTENCY_CONFLICT',
        message: '该 Idempotency-Key 已用于不同请求',
      });
    const value = receipt.resultSnapshot;
    if (value === null || typeof value !== 'object' || Array.isArray(value))
      throw this.corruptReceipt();
    const result = value as Record<string, unknown>;
    const evidence = result.evidence;
    if (
      result.id !== matterId ||
      result.stage !== 'WAITING_UNBOX' ||
      result.version !== receipt.resultMatterVersion ||
      evidence === null ||
      typeof evidence !== 'object' ||
      Array.isArray(evidence)
    )
      throw this.corruptReceipt();
    const record = evidence as Record<string, unknown>;
    if (
      typeof record.evidenceAt !== 'string' ||
      (record.sampleFeeState !== 'KNOWN' &&
        record.sampleFeeState !== 'PENDING') ||
      (record.sampleFeeAmount !== null &&
        typeof record.sampleFeeAmount !== 'string') ||
      typeof record.recordedAt !== 'string' ||
      typeof record.recordedByUserId !== 'string' ||
      !Array.isArray(record.logistics) ||
      record.logistics.length < 1 ||
      !record.logistics.every(
        (item) =>
          item !== null &&
          typeof item === 'object' &&
          typeof item.id === 'string' &&
          (item.companyState === 'PRESENT' || item.companyState === 'NONE') &&
          (item.companyValue === null ||
            typeof item.companyValue === 'string') &&
          (item.trackingState === 'PRESENT' || item.trackingState === 'NONE') &&
          (item.trackingValue === null ||
            typeof item.trackingValue === 'string'),
      )
    )
      throw this.corruptReceipt();
    return value as EvidenceResult;
  }

  private selectedProductSnapshot(
    snapshot: Prisma.JsonValue,
    productIds: string[],
    lenient = false,
  ) {
    if (
      snapshot === null ||
      typeof snapshot !== 'object' ||
      Array.isArray(snapshot) ||
      !Array.isArray(snapshot.selectedProducts)
    ) {
      // 历史迁移没有商品快照，返回空列表
      if (lenient) return [];
      throw this.corruptReceipt();
    }
    const products = snapshot.selectedProducts;
    if (!lenient && products.length !== productIds.length)
      throw this.corruptReceipt();
    const ids = new Set(productIds);
    return products.map((value) => {
      if (value === null || typeof value !== 'object' || Array.isArray(value))
        throw this.corruptReceipt();
      const id = value.id ?? (lenient ? value.leadProductId : undefined);
      if (
        typeof id !== 'string' ||
        !ids.delete(id) ||
        !Number.isInteger(value.position) ||
        (value.url !== null && typeof value.url !== 'string') ||
        (value.title !== null && typeof value.title !== 'string') ||
        !Number.isInteger(value.quantity) ||
        typeof value.unitPrice !== 'string' ||
        !Number.isInteger(value.commentCount) ||
        typeof value.estimatedAmount !== 'string'
      )
        throw this.corruptReceipt();
      return {
        id,
        position: value.position as number,
        url: value.url as string | null,
        title: value.title as string | null,
        quantity: value.quantity as number,
        unitPrice: value.unitPrice,
        commentCount: value.commentCount as number,
        estimatedAmount: value.estimatedAmount,
      };
    });
  }

  private selectedVersionSnapshot(
    snapshot: Prisma.JsonValue,
    versionIds: string[],
    lenient = false,
  ) {
    if (
      snapshot === null ||
      typeof snapshot !== 'object' ||
      Array.isArray(snapshot) ||
      !Array.isArray(snapshot.selectedContentVersionIds)
    ) {
      if (lenient) return [];
      throw this.corruptReceipt();
    }
    if (
      !lenient &&
      (snapshot.selectedContentVersionIds.length !== versionIds.length ||
        !snapshot.selectedContentVersionIds.every(
          (id) => typeof id === 'string' && versionIds.includes(id),
        ) ||
        new Set(snapshot.selectedContentVersionIds).size !== versionIds.length)
    )
      throw this.corruptReceipt();
    return snapshot.selectedContentVersionIds.filter(
      (id): id is string => typeof id === 'string',
    );
  }

  private async assertInternal(
    actor: ActorContext,
    tx: Pick<Prisma.TransactionClient, 'userAccount'> = this.database,
  ) {
    const account = await tx.userAccount.findUnique({
      where: { id: actor.userId },
      select: { accountType: true, active: true },
    });
    if (account?.accountType !== 'INTERNAL' || account.active === false)
      throw new ForbiddenException({
        code: 'ACTION_FORBIDDEN',
        message: '仅内部人员可执行该操作',
      });
  }

  private async canManageOffices(actor: ActorContext) {
    try {
      await this.access.authorizeDepartmentAction(
        actor,
        'notary.office.manage',
      );
      return true;
    } catch (error) {
      if (error instanceof ForbiddenException) return false;
      throw error;
    }
  }

  private async allocateBusinessNo(tx: Prisma.TransactionClient) {
    const rows = await tx.$queryRawUnsafe<
      Array<{ sequence: number; business_date: Date | string }>
    >(
      `INSERT INTO "notary_matter_number_counters" ("business_date", "last_value", "updated_at")
       VALUES ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date, 1, CURRENT_TIMESTAMP)
       ON CONFLICT ("business_date") DO UPDATE SET "last_value" = "notary_matter_number_counters"."last_value" + 1, "updated_at" = CURRENT_TIMESTAMP
       WHERE "notary_matter_number_counters"."last_value" < 999
       RETURNING "last_value" AS "sequence", "business_date"`,
    );
    const sequence = Number(rows[0]?.sequence);
    if (!Number.isInteger(sequence) || sequence < 1 || sequence > 999)
      throw new ConflictException({
        code: 'NOTARY_NUMBER_EXHAUSTED',
        message: '当日公证事项编号已用尽',
      });
    const date = rows[0]?.business_date;
    const code = (date instanceof Date ? date.toISOString() : String(date))
      .slice(0, 10)
      .replaceAll('-', '');
    if (!/^\d{8}$/u.test(code)) throw this.versionConflict();
    return `NT-${code}-${String(sequence).padStart(3, '0')}`;
  }

  private receiptResult(
    receipt: {
      requestFingerprint: string;
      resultLeadId: string;
      resultLeadVersion: number;
      resultSnapshot: unknown;
    },
    fingerprint: string,
    leadId: string,
  ): TransferResult {
    if (
      receipt.requestFingerprint !== fingerprint ||
      receipt.resultLeadId !== leadId
    )
      throw new ConflictException({
        code: 'IDEMPOTENCY_CONFLICT',
        message: '该 Idempotency-Key 已用于不同请求',
      });
    const value = receipt.resultSnapshot;
    if (value === null || typeof value !== 'object' || Array.isArray(value))
      throw this.corruptReceipt();
    const result = value as Record<string, unknown>;
    if (
      typeof result.id !== 'string' ||
      typeof result.businessNo !== 'string' ||
      result.leadId !== leadId ||
      result.leadVersion !== receipt.resultLeadVersion ||
      result.leadStatus !== 'TRANSFERRED_TO_NOTARY' ||
      result.stage !== 'PENDING_EVIDENCE' ||
      result.evidenceMode !== 'ONLINE_PURCHASE' ||
      typeof result.batchPurpose !== 'string' ||
      typeof result.createdAt !== 'string' ||
      !Array.isArray(result.selectedProductIds) ||
      !result.selectedProductIds.every((id) => typeof id === 'string') ||
      !Array.isArray(result.selectedContentVersionIds) ||
      !result.selectedContentVersionIds.every((id) => typeof id === 'string') ||
      result.notaryOffice === null ||
      typeof result.notaryOffice !== 'object' ||
      !('id' in result.notaryOffice) ||
      !('name' in result.notaryOffice) ||
      typeof result.notaryOffice.id !== 'string' ||
      typeof result.notaryOffice.name !== 'string'
    )
      throw this.corruptReceipt();
    return value as TransferResult;
  }

  private fingerprint(value: unknown) {
    return createHash('sha256').update(JSON.stringify(value)).digest('hex');
  }
  private isUnique(error: unknown): boolean {
    return (
      error !== null &&
      typeof error === 'object' &&
      ((error as { code?: unknown }).code === 'P2002' ||
        this.isUnique((error as { cause?: unknown }).cause))
    );
  }
  private isSerializationConflict(error: unknown): boolean {
    if (error === null || typeof error !== 'object') return false;
    const record = error as { code?: unknown; cause?: unknown; meta?: unknown };
    if (record.code === 'P2034' || record.code === '40001') return true;
    const meta = record.meta as
      | {
          driverAdapterError?: {
            cause?: { originalCode?: unknown; sqlState?: unknown };
          };
        }
      | undefined;
    if (
      meta?.driverAdapterError?.cause?.originalCode === '40001' ||
      meta?.driverAdapterError?.cause?.sqlState === '40001'
    )
      return true;
    return this.isSerializationConflict(record.cause);
  }
  private mapAuthorization(error: unknown) {
    if (error instanceof ForbiddenException)
      return new ForbiddenException({
        code: 'ACTION_FORBIDDEN',
        message: '无权执行该操作',
      });
    return error;
  }
  private validation() {
    return new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: '请求字段不符合接口要求',
    });
  }
  private notFound() {
    return new NotFoundException({
      code: 'RESOURCE_NOT_FOUND',
      message: '资源不存在或不可访问',
    });
  }
  private invalidState(leadBusinessNo?: string) {
    return new ConflictException({
      code: 'INVALID_STATE',
      message: `${leadBusinessNo ? `${leadBusinessNo}：` : ''}线索当前状态不允许新建取证批次`,
    });
  }
  private versionConflict(leadBusinessNo?: string) {
    return new ConflictException({
      code: 'VERSION_CONFLICT',
      message: `${leadBusinessNo ? `${leadBusinessNo}：` : ''}线索已更新，请重新加载`,
    });
  }
  private matterVersionConflict() {
    return new ConflictException({
      code: 'VERSION_CONFLICT',
      message: '公证事项已更新，请重新加载',
    });
  }
  private customerNotAdmitted(leadBusinessNo?: string) {
    return new ConflictException({
      code: 'CUSTOMER_NOT_ADMITTED',
      message: `${leadBusinessNo ? `${leadBusinessNo}：` : ''}客户已不处于准入状态`,
    });
  }
  private invalidSelection(leadBusinessNo?: string) {
    return new ConflictException({
      code: 'INVALID_SELECTION',
      message: `${leadBusinessNo ? `${leadBusinessNo}：` : ''}所选商品或材料不属于当前线索的有效内容`,
    });
  }
  private officeUnavailable() {
    return new ConflictException({
      code: 'OFFICE_UNAVAILABLE',
      message: '所选公证处不可用',
    });
  }
  private corruptReceipt() {
    return new InternalServerErrorException({
      code: 'INTERNAL_ERROR',
      message: '公证事项回执数据损坏',
    });
  }
}
