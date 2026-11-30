import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AccessControlService } from '../../access-control/access-control.service';
import { ActorContext } from '../../access-control/actor-context';
import {
  extractProductLegacyData,
  MONEY_PATTERN,
  normalizeTrimmedText,
  type ProductLegacyFieldsInput,
} from '../../common/legacy-input';
import {
  LEGACY_FACT_FIELDS,
  legacyFactValue,
  type LegacyFactChange,
} from './case-legacy-fact-fields';
import { DatabaseService } from '../../database/database.service';
import { Prisma } from '../../generated/prisma/client';

export type CaseLegacyProductInput = ProductLegacyFieldsInput & {
  legacyTortId?: string;
  title?: string | null;
  url?: string | null;
  quantity: number;
  unitPrice: string;
  commentCount: number;
};

export type CaseLegacyFactsInput = {
  submitRegisterOn?: string | null;
  pleadingsApproveOn?: string | null;
  pleadingsConfirmOn?: string | null;
  pleadingsLawyerOn?: string | null;
  prepayOn?: string | null;
  courtFeeOn?: string | null;
  customerSettlement?: string | null;
  lawyerSettlement?: string | null;
  customerSettleNote?: string | null;
  lawyerSettleNote?: string | null;
  mediationNo?: string | null;
  hearingOn?: string | null;
  notarizationNumber?: string | null;
  notarizationType?: string | null;
  notarizationPlatform?: string | null;
  notaryOffice?: string | null;
  senderName?: string | null;
  senderPhone?: string | null;
  senderAddress?: string | null;
  senderTracking?: string | null;
  forensicsOpenOn?: string | null;
  forensicsConfirmOn?: string | null;
  forensicsApproveOn?: string | null;
  forensicsCheckOpinion?: string | null;
  forensicsCheckNote?: string | null;
  forensicsCheckResult?: string | null;
  forensicsCheckInfo?: string | null;
  clueFoundOn?: string | null;
  clueSource?: string | null;
  cluePushOn?: string | null;
  clueConfirmOn?: string | null;
  clueApproveOn?: string | null;
  cluePurchaseOn?: string | null;
  clueCheckOpinion?: string | null;
  clueCheckNote?: string | null;
  clueNotes?: string | null;
  executionNo?: string | null;
  executionOn?: string | null;
};

/** 旧库迁移带入的补充字段与历史商品维护：允许内部授权运营在案件详情里更正。 */
@Injectable()
export class CaseLegacyFactsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly access: AccessControlService,
  ) {}

  private async authorizeCaseEdit(actor: ActorContext, caseId: string) {
    // 内部账号才能更正案件补充字段；律师端、客户端、公证处端一律拒绝。
    if (
      actor.lawyerAccountId ||
      actor.clientCustomerId ||
      actor.notaryOfficeId
    )
      throw new ForbiddenException({ code: 'CASE_ACTION_FORBIDDEN' });
    const found = await this.db.case.findFirst({
      where: { id: caseId, departmentId: actor.departmentId },
      select: {
        id: true,
        departmentId: true,
        responsibleUserId: true,
        responsibleMembership: { select: { teamId: true } },
      },
    });
    if (!found) throw new NotFoundException({ code: 'CASE_NOT_FOUND' });
    await this.access.authorizeCase(actor, 'case.routine.edit', {
      departmentId: found.departmentId,
      responsibleUserId: found.responsibleUserId,
      ...(found.responsibleMembership?.teamId
        ? { teamId: found.responsibleMembership.teamId }
        : {}),
    });
    return found;
  }

  async update(
    actor: ActorContext,
    caseId: string,
    input: CaseLegacyFactsInput,
  ): Promise<{
    id: string;
    updatedCount: number;
    auditEventId: string | null;
  }> {
    await this.authorizeCaseEdit(actor, caseId);

    const data: Record<string, Date | string | null> = {};
    const submitted = input as Record<string, string | null | undefined>;
    for (const field of LEGACY_FACT_FIELDS) {
      if (submitted[field.key] !== undefined)
        data[field.column] = field.parse(submitted[field.key]);
    }
    if (Object.keys(data).length === 0)
      return { id: caseId, updatedCount: 0, auditEventId: null };

    return this.db.$transaction(async (tx) => {
      const columns = Object.keys(data);
      const before = (await tx.case.findUnique({
        where: { id: caseId },
        select: Object.fromEntries(
          columns.map((column) => [column, true]),
        ) as unknown as Prisma.CaseSelect,
      })) as unknown as Record<string, unknown> | null;
      await tx.case.update({ where: { id: caseId }, data });

      const changes: LegacyFactChange[] = [];
      for (const field of LEGACY_FACT_FIELDS) {
        if (!(field.column in data)) continue;
        const from = legacyFactValue(before?.[field.column]);
        const to = legacyFactValue(data[field.column]);
        if (from !== to)
          changes.push({
            key: field.key,
            label: field.label,
            before: from,
            after: to,
          });
      }
      if (changes.length === 0)
        return { id: caseId, updatedCount: 0, auditEventId: null };

      const audit = await tx.auditEvent.create({
        data: {
          departmentId: actor.departmentId,
          actorUserId: actor.userId,
          internalActorUserId: actor.userId,
          resourceType: 'CASE',
          resourceId: caseId,
          action: 'case.legacy_facts.edited',
          details: { section: 'legacy-facts', changes },
        },
        select: { id: true },
      });
      return {
        id: caseId,
        updatedCount: changes.length,
        auditEventId: audit.id,
      };
    });
  }

  async updateLegacyProducts(
    actor: ActorContext,
    caseId: string,
    products: CaseLegacyProductInput[],
  ): Promise<{
    id: string;
    updatedCount: number;
    auditEventId: string | null;
  }> {
    await this.authorizeCaseEdit(actor, caseId);
    const normalized = products.map((product) => {
      const title = normalizeTrimmedText(product.title);
      const url = normalizeTrimmedText(product.url);
      if (title === null && url === null) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: '商品名称与商品链接不能同时为空',
        });
      }
      if (
        !Number.isInteger(product.quantity) ||
        product.quantity < 0 ||
        !Number.isInteger(product.commentCount) ||
        product.commentCount < 0 ||
        !MONEY_PATTERN.test(product.unitPrice)
      ) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: '商品数量、评论数或单价无效',
        });
      }
      const basis =
        product.quantity > 0 ? product.quantity : product.commentCount;
      const estimatedAmount = new Prisma.Decimal(product.unitPrice)
        .mul(basis)
        .toFixed(2);
      return {
        legacyTortId:
          product.legacyTortId?.trim() || `manual:${randomUUID()}`,
        title,
        url,
        quantity: product.quantity,
        unitPrice: new Prisma.Decimal(product.unitPrice).toFixed(2),
        commentCount: product.commentCount,
        estimatedAmount,
        legacyData: extractProductLegacyData(product),
      };
    });

    return this.db.$transaction(async (tx) => {
      const existing = await tx.caseLegacyProduct.findMany({
        where: { caseId },
        select: { legacyTortId: true, title: true },
      });
      const existingSet = new Set(existing.map((e) => e.legacyTortId));
      const incomingSet = new Set(normalized.map((p) => p.legacyTortId));
      const toDelete = [...existingSet].filter((id) => !incomingSet.has(id));
      if (toDelete.length > 0) {
        await tx.caseLegacyProduct.deleteMany({
          where: { caseId, legacyTortId: { in: toDelete } },
        });
      }
      for (const product of normalized) {
        const data = {
          title: product.title,
          url: product.url,
          quantity: product.quantity,
          unitPrice: product.unitPrice,
          commentCount: product.commentCount,
          estimatedAmount: product.estimatedAmount,
          ...product.legacyData,
        };
        if (existingSet.has(product.legacyTortId)) {
          await tx.caseLegacyProduct.update({
            where: { legacyTortId: product.legacyTortId },
            data,
          });
        } else {
          await tx.caseLegacyProduct.create({
            data: {
              caseId,
              legacyTortId: product.legacyTortId,
              ...data,
            },
          });
        }
      }

      const beforeTitles = existing
        .map((entry) => entry.title?.trim() ?? '')
        .sort();
      const afterTitles = normalized.map((entry) => entry.title ?? '').sort();
      if (JSON.stringify(beforeTitles) === JSON.stringify(afterTitles))
        return { id: caseId, updatedCount: 0, auditEventId: null };

      const audit = await tx.auditEvent.create({
        data: {
          departmentId: actor.departmentId,
          actorUserId: actor.userId,
          internalActorUserId: actor.userId,
          resourceType: 'CASE',
          resourceId: caseId,
          action: 'case.legacy_products.edited',
          details: {
            section: 'legacy-products',
            before: beforeTitles,
            after: afterTitles,
          },
        },
        select: { id: true },
      });
      return {
        id: caseId,
        updatedCount: normalized.length,
        auditEventId: audit.id,
      };
    });
  }
}
