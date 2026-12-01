import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ActorContext } from '../../access-control/actor-context';
import { AccessControlService } from '../../access-control/access-control.service';
import {
  extractProductLegacyData,
  normalizeTrimmedText,
  parseStrictDateOnly,
} from '../../common/legacy-input';
import {
  ExtendedRoutineProductDto,
  LeadRoutineEditDto,
} from '../../common/routine-business-edit.dto';
import {
  applyRoutineProducts,
  corruptRoutineSource,
  isRoutineSerializationConflict,
  parseRoutineProducts,
} from '../../common/routine-business-product';
import { DatabaseService } from '../../database/database.service';
import { Prisma } from '../../generated/prisma/client';
import { PLATFORM_OPTIONS } from './lead.constants';

function parseFoundAtInput(value: string): Date {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/u.test(trimmed)) {
    return parseStrictDateOnly(trimmed)!;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestException({ code: 'DATE_INVALID' });
  }
  return parsed;
}

@Injectable()
export class LeadRoutineEditService {
  constructor(
    private readonly database: DatabaseService,
    private readonly access: AccessControlService,
  ) {}

  async update(actor: ActorContext, leadId: string, input: LeadRoutineEditDto) {
    const dto = plainToInstance(LeadRoutineEditDto, input);
    if (
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input) ||
      validateSync(dto, { whitelist: true, forbidNonWhitelisted: true })
        .length > 0
    )
      throw this.invalid();
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await this.database.$transaction(
          async (tx) => {
            if (
              actor.clientCustomerId ||
              actor.notaryOfficeId ||
              actor.lawyerAccountId
            )
              throw this.forbidden();
            const account = await tx.userAccount.findUnique({
              where: { id: actor.userId },
              select: { accountType: true, active: true },
            });
            if (account?.accountType !== 'INTERNAL' || !account.active)
              throw this.forbidden();
            const scope = await this.access.buildLeadScope(
              actor,
              'lead.read',
              tx,
            );
            const locked = await tx.$queryRawUnsafe<Array<{ id: string }>>(
              'SELECT "id" FROM "leads" WHERE "id" = $1::uuid AND "department_id" = $2::uuid FOR UPDATE',
              leadId,
              actor.departmentId,
            );
            if (locked.length !== 1) throw this.notFound();
            const lead = await tx.lead.findFirst({
              where: { id: leadId, ...scope },
              select: {
                id: true,
                version: true,
                creationChannel: true,
                caseType: true,
                source: true,
                platform: true,
                responsibleUserId: true,
                shopName: true,
                shopExternalId: true,
                remark: true,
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
                    notarySelections: { select: { notaryMatterId: true } },
                    screenshots: { select: { id: true } },
                  },
                },
              },
            });
            if (!lead) throw this.notFound();
            if (lead.version !== dto.expectedRevision) throw this.conflict();
            const products = lead.products.map((p) => ({
              id: p.id,
              position: p.position,
              title: p.title,
              url: p.url,
              quantity: p.quantity,
              unitPrice: p.unitPrice.toFixed(2),
              commentCount: p.commentCount,
              estimatedAmount: p.estimatedAmount.toFixed(2),
            }));
            const shopName = dto.shopName.trim();
            if (!shopName) throw this.invalid();

            if (dto.source !== undefined || dto.platform !== undefined) {
              const effectiveSource = dto.source ?? lead.source;
              const effectivePlatform = dto.platform ?? lead.platform;
              if (
                !PLATFORM_OPTIONS[effectiveSource]?.some(
                  (option) => option.value === effectivePlatform,
                )
              )
                throw this.invalid();
            }

            let nextTeamId: string | null | undefined;
            if (
              dto.responsibleUserId !== undefined &&
              dto.responsibleUserId !== lead.responsibleUserId
            ) {
              const member = await tx.departmentMembership.findFirst({
                where: {
                  departmentId: actor.departmentId,
                  userId: dto.responsibleUserId,
                  active: true,
                  user: { accountType: 'INTERNAL', active: true },
                },
                select: { userId: true, teamId: true },
              });
              if (!member) throw this.invalid();
              nextTeamId = member.teamId;
            }

            const existingById = new Map(lead.products.map((p) => [p.id, p]));
            const incomingIds = dto.products
              .map((item) => item.id)
              .filter((id): id is string => typeof id === 'string');
            if (new Set(incomingIds).size !== incomingIds.length)
              throw this.invalid();
            if (incomingIds.some((id) => !existingById.has(id)))
              throw this.invalid();

            let nextProducts: Array<{
              id: string;
              position: number;
              title: string | null;
              url: string | null;
              quantity: number;
              unitPrice: string;
              commentCount: number;
              estimatedAmount: string;
              isNew?: boolean;
              legacyData?: Record<string, string | null>;
            }>;

            if (!dto.allowProductListEdit) {
              const applied = applyRoutineProducts(
                products,
                dto.products.map((item) => ({
                  id: item.id ?? '',
                  title: item.title,
                  url: item.url,
                  quantity: item.quantity,
                  unitPrice: item.unitPrice,
                })),
              );
              const incomingById = new Map(
                dto.products.map((item) => [item.id!, item]),
              );
              nextProducts = applied.map((item) => {
                const raw = incomingById.get(item.id)!;
                const commentCount = raw.commentCount ?? item.commentCount;
                const basis = item.quantity > 0 ? item.quantity : commentCount;
                const total = new Prisma.Decimal(item.unitPrice).mul(basis);
                if (total.gt('9999999999999999.99')) throw this.invalid();
                return {
                  ...item,
                  commentCount,
                  estimatedAmount: total.toFixed(2),
                  legacyData: extractProductLegacyData(raw),
                };
              });
            } else {
              if (
                dto.products.length === 0 &&
                lead.creationChannel !== 'HISTORICAL'
              )
                throw this.invalid();
              const incomingIdSet = new Set(incomingIds);
              for (const existing of lead.products) {
                if (
                  !incomingIdSet.has(existing.id) &&
                  ((existing.notarySelections?.length ?? 0) > 0 ||
                    (existing.screenshots?.length ?? 0) > 0)
                ) {
                  throw new ConflictException({
                    code: 'PRODUCT_IN_USE',
                    message: '已被公证批次或截图关联的商品不可删除',
                  });
                }
              }
              nextProducts = dto.products.map(
                (item: ExtendedRoutineProductDto, index) => {
                  const title =
                    item.title === null ? null : item.title.trim() || null;
                  const url =
                    item.url === null ? null : item.url.trim() || null;
                  if (title === null && url === null) throw this.invalid();
                  const commentCount =
                    item.commentCount ??
                    (item.id
                      ? (existingById.get(item.id)?.commentCount ?? 0)
                      : 0);
                  const basis =
                    item.quantity > 0 ? item.quantity : commentCount;
                  const total = new Prisma.Decimal(item.unitPrice).mul(basis);
                  if (total.gt('9999999999999999.99')) throw this.invalid();
                  return {
                    id: item.id ?? randomUUID(),
                    isNew: !item.id,
                    position: index + 1,
                    title,
                    url,
                    quantity: item.quantity,
                    unitPrice: new Prisma.Decimal(item.unitPrice).toFixed(2),
                    commentCount,
                    estimatedAmount: total.toFixed(2),
                    legacyData: extractProductLegacyData(item),
                  };
                },
              );
            }

            const remark =
              dto.remark === undefined
                ? lead.remark
                : normalizeTrimmedText(dto.remark);
            const [matters, cases] = await Promise.all([
              tx.notaryMatter.findMany({
                where: {
                  departmentId: actor.departmentId,
                  sourceLeadId: leadId,
                },
                select: {
                  id: true,
                  sourceSnapshot: true,
                  selectedProducts: { select: { leadProductId: true } },
                },
              }),
              tx.case.findMany({
                where: {
                  departmentId: actor.departmentId,
                  sourceLeadId: leadId,
                },
                select: { id: true },
              }),
            ]);
            const notaryProfiles = matters.map((matter) => {
              const snapshot = matter.sourceSnapshot;
              if (
                !snapshot ||
                typeof snapshot !== 'object' ||
                Array.isArray(snapshot)
              )
                throw corruptRoutineSource();
              const selected = parseRoutineProducts(
                snapshot.selectedProducts,
                matter.selectedProducts.map((item) => item.leadProductId),
              );
              return {
                matterId: matter.id,
                departmentId: actor.departmentId,
                shopName: lead.shopName,
                shopExternalId: lead.shopExternalId,
                products: selected as Prisma.InputJsonArray,
              };
            });
            if (notaryProfiles.length)
              await tx.notaryRoutineProfile.createMany({
                data: notaryProfiles,
                skipDuplicates: true,
              });
            if (cases.length)
              await tx.caseRoutineProfile.createMany({
                data: cases.map((item) => ({
                  caseId: item.id,
                  departmentId: actor.departmentId,
                  shopName: lead.shopName,
                  shopExternalId: lead.shopExternalId,
                  remark: lead.remark,
                  products: products as Prisma.InputJsonArray,
                })),
                skipDuplicates: true,
              });

            const leadUpdateData: Prisma.LeadUpdateManyMutationInput & {
              responsibleUserId?: string;
              teamId?: string | null;
            } = {
              shopName,
              remark,
              version: { increment: 1 },
            };
            if (dto.shopExternalId !== undefined)
              leadUpdateData.shopExternalId = normalizeTrimmedText(
                dto.shopExternalId,
              );
            if (dto.caseType !== undefined)
              leadUpdateData.caseType = dto.caseType;
            if (dto.source !== undefined) leadUpdateData.source = dto.source;
            if (dto.platform !== undefined)
              leadUpdateData.platform = dto.platform;
            if (dto.responsibleUserId !== undefined) {
              leadUpdateData.responsibleUserId = dto.responsibleUserId;
              if (nextTeamId !== undefined) leadUpdateData.teamId = nextTeamId;
            }
            if (dto.foundAt !== undefined)
              leadUpdateData.foundAt = parseFoundAtInput(dto.foundAt);
            if (dto.needDisclose !== undefined)
              leadUpdateData.needDisclose = dto.needDisclose;
            if (dto.legacyClueSource !== undefined)
              leadUpdateData.legacyClueSource = normalizeTrimmedText(
                dto.legacyClueSource,
              );
            if (dto.legacyApprovedOn !== undefined)
              leadUpdateData.legacyApprovedOn = parseStrictDateOnly(
                dto.legacyApprovedOn,
              );
            if (dto.legacyConfirmedOn !== undefined)
              leadUpdateData.legacyConfirmedOn = parseStrictDateOnly(
                dto.legacyConfirmedOn,
              );
            if (dto.legacyPurchasedOn !== undefined)
              leadUpdateData.legacyPurchasedOn = parseStrictDateOnly(
                dto.legacyPurchasedOn,
              );
            if (dto.legacyReviewOpinion !== undefined)
              leadUpdateData.legacyReviewOpinion = normalizeTrimmedText(
                dto.legacyReviewOpinion,
              );
            if (dto.legacyReviewNote !== undefined)
              leadUpdateData.legacyReviewNote = normalizeTrimmedText(
                dto.legacyReviewNote,
              );

            const changed = await tx.lead.updateMany({
              where: {
                id: leadId,
                departmentId: actor.departmentId,
                version: dto.expectedRevision,
              },
              data: leadUpdateData,
            });
            if (changed.count !== 1) throw this.conflict();

            if (dto.infringementTypes !== undefined) {
              await tx.leadInfringement.deleteMany({ where: { leadId } });
              await tx.leadInfringement.createMany({
                data: dto.infringementTypes.map((type) => ({ leadId, type })),
              });
            }

            if (dto.allowProductListEdit) {
              const keepExistingIds = nextProducts
                .filter((p) => !p.isNew)
                .map((p) => p.id);
              const removedIds = lead.products
                .filter((p) => !keepExistingIds.includes(p.id))
                .map((p) => p.id);
              if (removedIds.length > 0) {
                await tx.leadProduct.deleteMany({
                  where: { leadId, id: { in: removedIds } },
                });
              }
              const occupiedPositions = new Set(
                lead.products.map((p) => p.position),
              );
              let tempPos = nextProducts.length + 1;
              for (const existing of lead.products) {
                if (!keepExistingIds.includes(existing.id)) continue;
                while (occupiedPositions.has(tempPos)) tempPos++;
                await tx.leadProduct.update({
                  where: { id: existing.id },
                  data: { position: tempPos },
                });
                tempPos++;
              }
              for (const product of nextProducts) {
                const payload = {
                  position: product.position,
                  title: product.title,
                  url: product.url,
                  quantity: product.quantity,
                  unitPrice: product.unitPrice,
                  commentCount: product.commentCount,
                  estimatedAmount: product.estimatedAmount,
                  ...(product.legacyData ?? {}),
                };
                if (product.isNew) {
                  await tx.leadProduct.create({
                    data: { id: product.id, leadId, ...payload },
                  });
                } else {
                  await tx.leadProduct.update({
                    where: { id: product.id },
                    data: payload,
                  });
                }
              }
            } else {
              for (const product of nextProducts)
                await tx.leadProduct.update({
                  where: { id: product.id },
                  data: {
                    title: product.title,
                    url: product.url,
                    quantity: product.quantity,
                    unitPrice: product.unitPrice,
                    ...(dto.products.some(
                      (raw) =>
                        raw.id === product.id && raw.commentCount !== undefined,
                    )
                      ? { commentCount: product.commentCount }
                      : {}),
                    estimatedAmount: product.estimatedAmount,
                    ...(product.legacyData ?? {}),
                  },
                });
            }

            const before = {
              shopName: lead.shopName,
              remark: lead.remark,
              products,
            };
            const after = {
              shopName,
              remark,
              products: nextProducts.map((item) => ({
                id: item.id,
                position: item.position,
                title: item.title,
                url: item.url,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                commentCount: item.commentCount,
                estimatedAmount: item.estimatedAmount,
              })),
            };
            await tx.auditEvent.create({
              data: {
                departmentId: actor.departmentId,
                actorUserId: actor.userId,
                resourceType: 'lead',
                resourceId: leadId,
                action: 'lead.routine.updated',
                details: {
                  fromVersion: lead.version,
                  toVersion: lead.version + 1,
                  before,
                  after,
                },
              },
            });
            return { revision: lead.version + 1, ...after };
          },
          { isolationLevel: 'Serializable' },
        );
      } catch (error) {
        if (!isRoutineSerializationConflict(error)) throw error;
        if (attempt === 2) throw this.conflict();
      }
    }
    throw this.conflict();
  }
  private invalid() {
    return new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: '资料不符合要求',
    });
  }
  private forbidden() {
    return new ForbiddenException({
      code: 'ACTION_FORBIDDEN',
      message: '无权编辑资料',
    });
  }
  private notFound() {
    return new NotFoundException({
      code: 'NOT_FOUND',
      message: '记录不存在或不可访问',
    });
  }
  private conflict() {
    return new ConflictException({
      code: 'VERSION_CONFLICT',
      message: '资料已更新，请刷新后重试',
    });
  }
}
