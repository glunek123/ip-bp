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
  parseStrictDateOnly,
  type ProductLegacyFieldsInput,
} from '../../common/legacy-input';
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

type LegacyFactParser = (
  value: string | null | undefined,
) => Date | string | null;

type LegacyFactField = {
  key: keyof CaseLegacyFactsInput;
  column: string;
  label: string;
  parse: LegacyFactParser;
};

/** 旧库补充字段：输入键 → cases 列 → 中文名，写入与变更留痕共用同一张表。 */
const LEGACY_FACT_FIELDS: readonly LegacyFactField[] = [
  { key: 'submitRegisterOn', column: 'legacySubmitRegisterOn', label: '立案提交日', parse: parseStrictDateOnly },
  { key: 'pleadingsApproveOn', column: 'legacyPleadingsApproveOn', label: '诉状确认日', parse: parseStrictDateOnly },
  { key: 'pleadingsConfirmOn', column: 'legacyPleadingsConfirmOn', label: '诉状提交日', parse: parseStrictDateOnly },
  { key: 'pleadingsLawyerOn', column: 'legacyPleadingsLawyerOn', label: '律师交起诉状日', parse: parseStrictDateOnly },
  { key: 'prepayOn', column: 'legacyPrepayOn', label: '预交费日期', parse: parseStrictDateOnly },
  { key: 'courtFeeOn', column: 'legacyCourtFeeOn', label: '诉讼费日期', parse: parseStrictDateOnly },
  { key: 'customerSettlement', column: 'legacyCustomerSettlement', label: '客户结算进度', parse: normalizeTrimmedText },
  { key: 'lawyerSettlement', column: 'legacyLawyerSettlement', label: '律师结算进度', parse: normalizeTrimmedText },
  { key: 'customerSettleNote', column: 'legacyCustomerSettleNote', label: '客户结算备注', parse: normalizeTrimmedText },
  { key: 'lawyerSettleNote', column: 'legacyLawyerSettleNote', label: '律师结算备注', parse: normalizeTrimmedText },
  { key: 'mediationNo', column: 'legacyMediationNo', label: '历史诉调号', parse: normalizeTrimmedText },
  { key: 'hearingOn', column: 'legacyHearingOn', label: '历史开庭日期', parse: parseStrictDateOnly },
  { key: 'notarizationNumber', column: 'legacyNotarizationNumber', label: '公证书编号', parse: normalizeTrimmedText },
  { key: 'notarizationType', column: 'legacyNotarizationType', label: '公证方式', parse: normalizeTrimmedText },
  { key: 'notarizationPlatform', column: 'legacyNotarizationPlatform', label: '公证平台', parse: normalizeTrimmedText },
  { key: 'notaryOffice', column: 'legacyNotaryOffice', label: '公证处', parse: normalizeTrimmedText },
  { key: 'senderName', column: 'legacySenderName', label: '寄件人', parse: normalizeTrimmedText },
  { key: 'senderPhone', column: 'legacySenderPhone', label: '寄件电话', parse: normalizeTrimmedText },
  { key: 'senderAddress', column: 'legacySenderAddress', label: '寄件地址', parse: normalizeTrimmedText },
  { key: 'senderTracking', column: 'legacySenderTracking', label: '快递单号', parse: normalizeTrimmedText },
  { key: 'forensicsOpenOn', column: 'legacyForensicsOpenOn', label: '取证立案日', parse: parseStrictDateOnly },
  { key: 'forensicsConfirmOn', column: 'legacyForensicsConfirmOn', label: '取证确认日', parse: parseStrictDateOnly },
  { key: 'forensicsApproveOn', column: 'legacyForensicsApproveOn', label: '取证审核日', parse: parseStrictDateOnly },
  { key: 'forensicsCheckOpinion', column: 'legacyForensicsCheckOpinion', label: '取证审核意见', parse: normalizeTrimmedText },
  { key: 'forensicsCheckNote', column: 'legacyForensicsCheckNote', label: '取证审核备注', parse: normalizeTrimmedText },
  { key: 'forensicsCheckResult', column: 'legacyForensicsCheckResult', label: '取证审核结论', parse: normalizeTrimmedText },
  { key: 'forensicsCheckInfo', column: 'legacyForensicsCheckInfo', label: '取证审核说明', parse: normalizeTrimmedText },
  { key: 'clueFoundOn', column: 'legacyClueFoundOn', label: '线索发现日', parse: parseStrictDateOnly },
  { key: 'clueSource', column: 'legacyClueSource', label: '线索来源', parse: normalizeTrimmedText },
  { key: 'cluePushOn', column: 'legacyCluePushOn', label: '线索推送日', parse: parseStrictDateOnly },
  { key: 'clueConfirmOn', column: 'legacyClueConfirmOn', label: '客户确认日', parse: parseStrictDateOnly },
  { key: 'clueApproveOn', column: 'legacyClueApproveOn', label: '线索审核日', parse: parseStrictDateOnly },
  { key: 'cluePurchaseOn', column: 'legacyCluePurchaseOn', label: '线索买样日', parse: parseStrictDateOnly },
  { key: 'clueCheckOpinion', column: 'legacyClueCheckOpinion', label: '线索审核意见', parse: normalizeTrimmedText },
  { key: 'clueCheckNote', column: 'legacyClueCheckNote', label: '线索审核备注', parse: normalizeTrimmedText },
  { key: 'clueNotes', column: 'legacyClueNotes', label: '线索备注', parse: normalizeTrimmedText },
  { key: 'executionNo', column: 'legacyExecutionNo', label: '历史执行案号', parse: normalizeTrimmedText },
  { key: 'executionOn', column: 'legacyExecutionOn', label: '历史执行日期', parse: parseStrictDateOnly },
];

type LegacyFactChange = {
  key: string;
  label: string;
  before: string | null;
  after: string | null;
};

function legacyValue(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value);
}

/** 旧库迁移带入的补充字段与历史商品维护：允许内部授权运营在案件详情里更正。 */
@Injectable()
export class CaseLegacyFactsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly access: AccessControlService,
  ) {}

  private async authorizeCaseEdit(actor: ActorContext, caseId: string) {
    if (actor.lawyerAccountId || actor.clientCustomerId)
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
    for (const field of LEGACY_FACT_FIELDS) {
      if (input[field.key] !== undefined)
        data[field.column] = field.parse(input[field.key]);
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
        const from = legacyValue(before?.[field.column]);
        const to = legacyValue(data[field.column]);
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
