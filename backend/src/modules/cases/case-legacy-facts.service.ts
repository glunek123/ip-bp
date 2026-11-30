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
  ): Promise<{ id: string }> {
    await this.authorizeCaseEdit(actor, caseId);

    const data: Record<string, Date | string | null> = {};
    if (input.submitRegisterOn !== undefined)
      data.legacySubmitRegisterOn = parseStrictDateOnly(input.submitRegisterOn);
    if (input.pleadingsApproveOn !== undefined)
      data.legacyPleadingsApproveOn = parseStrictDateOnly(
        input.pleadingsApproveOn,
      );
    if (input.pleadingsConfirmOn !== undefined)
      data.legacyPleadingsConfirmOn = parseStrictDateOnly(
        input.pleadingsConfirmOn,
      );
    if (input.pleadingsLawyerOn !== undefined)
      data.legacyPleadingsLawyerOn = parseStrictDateOnly(
        input.pleadingsLawyerOn,
      );
    if (input.prepayOn !== undefined)
      data.legacyPrepayOn = parseStrictDateOnly(input.prepayOn);
    if (input.courtFeeOn !== undefined)
      data.legacyCourtFeeOn = parseStrictDateOnly(input.courtFeeOn);
    if (input.customerSettlement !== undefined)
      data.legacyCustomerSettlement = normalizeTrimmedText(
        input.customerSettlement,
      );
    if (input.lawyerSettlement !== undefined)
      data.legacyLawyerSettlement = normalizeTrimmedText(
        input.lawyerSettlement,
      );
    if (input.customerSettleNote !== undefined)
      data.legacyCustomerSettleNote = normalizeTrimmedText(
        input.customerSettleNote,
      );
    if (input.lawyerSettleNote !== undefined)
      data.legacyLawyerSettleNote = normalizeTrimmedText(
        input.lawyerSettleNote,
      );
    if (input.mediationNo !== undefined)
      data.legacyMediationNo = normalizeTrimmedText(input.mediationNo);
    if (input.hearingOn !== undefined)
      data.legacyHearingOn = parseStrictDateOnly(input.hearingOn);
    if (input.notarizationNumber !== undefined)
      data.legacyNotarizationNumber = normalizeTrimmedText(
        input.notarizationNumber,
      );
    if (input.notarizationType !== undefined)
      data.legacyNotarizationType = normalizeTrimmedText(
        input.notarizationType,
      );
    if (input.notarizationPlatform !== undefined)
      data.legacyNotarizationPlatform = normalizeTrimmedText(
        input.notarizationPlatform,
      );
    if (input.notaryOffice !== undefined)
      data.legacyNotaryOffice = normalizeTrimmedText(input.notaryOffice);
    if (input.senderName !== undefined)
      data.legacySenderName = normalizeTrimmedText(input.senderName);
    if (input.senderPhone !== undefined)
      data.legacySenderPhone = normalizeTrimmedText(input.senderPhone);
    if (input.senderAddress !== undefined)
      data.legacySenderAddress = normalizeTrimmedText(input.senderAddress);
    if (input.senderTracking !== undefined)
      data.legacySenderTracking = normalizeTrimmedText(input.senderTracking);
    if (input.forensicsOpenOn !== undefined)
      data.legacyForensicsOpenOn = parseStrictDateOnly(input.forensicsOpenOn);
    if (input.forensicsConfirmOn !== undefined)
      data.legacyForensicsConfirmOn = parseStrictDateOnly(
        input.forensicsConfirmOn,
      );
    if (input.forensicsApproveOn !== undefined)
      data.legacyForensicsApproveOn = parseStrictDateOnly(
        input.forensicsApproveOn,
      );
    if (input.forensicsCheckOpinion !== undefined)
      data.legacyForensicsCheckOpinion = normalizeTrimmedText(
        input.forensicsCheckOpinion,
      );
    if (input.forensicsCheckNote !== undefined)
      data.legacyForensicsCheckNote = normalizeTrimmedText(
        input.forensicsCheckNote,
      );
    if (input.forensicsCheckResult !== undefined)
      data.legacyForensicsCheckResult = normalizeTrimmedText(
        input.forensicsCheckResult,
      );
    if (input.forensicsCheckInfo !== undefined)
      data.legacyForensicsCheckInfo = normalizeTrimmedText(
        input.forensicsCheckInfo,
      );
    if (input.clueFoundOn !== undefined)
      data.legacyClueFoundOn = parseStrictDateOnly(input.clueFoundOn);
    if (input.clueSource !== undefined)
      data.legacyClueSource = normalizeTrimmedText(input.clueSource);
    if (input.cluePushOn !== undefined)
      data.legacyCluePushOn = parseStrictDateOnly(input.cluePushOn);
    if (input.clueConfirmOn !== undefined)
      data.legacyClueConfirmOn = parseStrictDateOnly(input.clueConfirmOn);
    if (input.clueApproveOn !== undefined)
      data.legacyClueApproveOn = parseStrictDateOnly(input.clueApproveOn);
    if (input.cluePurchaseOn !== undefined)
      data.legacyCluePurchaseOn = parseStrictDateOnly(input.cluePurchaseOn);
    if (input.clueCheckOpinion !== undefined)
      data.legacyClueCheckOpinion = normalizeTrimmedText(
        input.clueCheckOpinion,
      );
    if (input.clueCheckNote !== undefined)
      data.legacyClueCheckNote = normalizeTrimmedText(input.clueCheckNote);
    if (input.clueNotes !== undefined)
      data.legacyClueNotes = normalizeTrimmedText(input.clueNotes);
    if (input.executionNo !== undefined)
      data.legacyExecutionNo = normalizeTrimmedText(input.executionNo);
    if (input.executionOn !== undefined)
      data.legacyExecutionOn = parseStrictDateOnly(input.executionOn);

    if (Object.keys(data).length > 0) {
      await this.db.case.update({
        where: { id: caseId },
        data,
      });
    }
    return { id: caseId };
  }

  async updateLegacyProducts(
    actor: ActorContext,
    caseId: string,
    products: CaseLegacyProductInput[],
  ): Promise<{ id: string }> {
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

    await this.db.$transaction(async (tx) => {
      const existing = await tx.caseLegacyProduct.findMany({
        where: { caseId },
        select: { legacyTortId: true },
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
    });
    return { id: caseId };
  }
}
