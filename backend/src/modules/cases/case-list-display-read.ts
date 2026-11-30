import { InternalServerErrorException, Logger } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';

const listDisplayLogger = new Logger('CaseListDisplay');

export const caseListDisplaySelect = {
  id: true,
  departmentId: true,
  customerId: true,
  rightsHolderId: true,
  sourceLeadId: true,
  sourceNotaryMatterId: true,
  certificateId: true,
  routineProfile: { select: { shopName: true, shopExternalId: true } },
  externalEntry: {
    select: {
      id: true,
      caseId: true,
      departmentId: true,
      initialStage: true,
      entryKind: true,
      source: true,
      known: true,
    },
  },
  customer: { select: { id: true, departmentId: true, name: true } },
  rightsHolder: { select: { id: true, departmentId: true, name: true } },
  sourceLead: {
    select: {
      id: true,
      departmentId: true,
      customerId: true,
      rightsHolderId: true,
      platform: true,
      shopName: true,
      shopExternalId: true,
    },
  },
  sourceNotaryMatter: {
    select: {
      id: true,
      departmentId: true,
      customerId: true,
      rightsHolderId: true,
      sourceLeadId: true,
    },
  },
  defendants: {
    where: { disabledAt: null },
    select: { id: true, name: true, contactRevision: true, idNo: true },
    orderBy: { id: 'asc' },
  },
  disclosure: { select: { entityName: true, legalPerson: true } },
  lawyers: {
    where: { role: 'PRIMARY', endedAt: null },
    select: { lawyer: { select: { id: true, fullName: true } } },
    orderBy: { id: 'asc' },
  },
  filingSubmission: {
    select: { id: true, courtId: true, courtName: true, claimAmount: true },
  },
  acceptance: { select: { court: { select: { id: true, name: true } } } },
  courtCaseNo: true,
  complaintSubmittedAt: true,
  complaintAmountState: true,
  complaintAmount: true,
  complaintConfirmation: {
    select: { id: true, amountState: true, amount: true },
  },
  currentTrialRoundId: true,
  currentJudgmentNextStepId: true,
  currentJudgment: {
    select: {
      id: true,
      trialRoundId: true,
      judgmentAmountState: true,
      judgmentAmount: true,
      recordCorrections: {
        orderBy: { toRevision: 'desc' },
        take: 1,
        select: { id: true, judgmentAmountState: true, judgmentAmount: true },
      },
    },
  },
  currentSecondInstanceResult: {
    select: {
      id: true,
      trialRoundId: true,
      choiceId: true,
      result: true,
      judgmentAmountState: true,
      judgmentAmount: true,
      revocation: { select: { id: true } },
    },
  },
  closure: {
    select: {
      recordCorrections: {
        orderBy: { toRevision: 'desc' },
        take: 1,
        select: {
          id: true,
          sourceClosureVersionId: true,
          closeAmountState: true,
          closeAmt: true,
        },
      },
      currentVersion: {
        select: { id: true, closeAmountState: true, closeAmt: true },
      },
    },
  },
} satisfies Prisma.CaseSelect;
export type CaseListDisplayRecord = Prisma.CaseGetPayload<{
  select: typeof caseListDisplaySelect;
}>;
export type CaseAmountSource =
  | 'COMPLAINT_CONFIRMATION'
  | 'COMPLAINT_SUBMISSION'
  | 'FILING_SUBMISSION'
  | 'FIRST_INSTANCE_JUDGMENT'
  | 'FIRST_INSTANCE_JUDGMENT_RECORD_CORRECTION'
  | 'SECOND_INSTANCE_RESULT'
  | 'CASE_CLOSURE_VERSION'
  | 'CASE_CLOSURE_RECORD_CORRECTION';
export interface CaseDisplayAmount {
  state: 'UNRECORDED' | 'PENDING' | 'KNOWN';
  amount: string | null;
  sourceType: CaseAmountSource | null;
  sourceId: string | null;
}
const unrecorded = (): CaseDisplayAmount => ({
  state: 'UNRECORDED',
  amount: null,
  sourceType: null,
  sourceId: null,
});
function amount(
  state: 'KNOWN' | 'PENDING' | null,
  value: Prisma.Decimal | null,
  sourceType: CaseAmountSource,
  sourceId: string,
): CaseDisplayAmount {
  if (state === 'PENDING' && value === null)
    return { state, amount: null, sourceType, sourceId };
  if (state === 'KNOWN' && value !== null && value.gte(0))
    return { state, amount: value.toFixed(2), sourceType, sourceId };
  listDisplayLogger.warn(
    `Unexpected case amount state (${String(state)}) on ${sourceType}:${sourceId}; falling back to UNRECORDED`,
  );
  return unrecorded();
}
export function caseKnownCourtId(record: CaseListDisplayRecord): string | null {
  const known = record.externalEntry?.known;
  return typeof known === 'object' &&
    known !== null &&
    !Array.isArray(known) &&
    typeof known.courtId === 'string'
    ? known.courtId
    : null;
}
export function caseListDisplay(
  record: CaseListDisplayRecord,
  knownCourt: { id: string; name: string } | null = null,
) {
  const {
    customer,
    rightsHolder,
    sourceLead: lead,
    sourceNotaryMatter: matter,
  } = record;
  const external = record.externalEntry;
  const isExternal =
    record.sourceLeadId === null &&
    record.sourceNotaryMatterId === null &&
    record.certificateId === null &&
    external !== null &&
    external.caseId === record.id &&
    external.departmentId === record.departmentId &&
    lead === null &&
    matter === null;
  const isNormal =
    external === null &&
    record.sourceLeadId !== null &&
    record.sourceNotaryMatterId !== null &&
    record.certificateId !== null &&
    lead !== null &&
    matter !== null &&
    lead.departmentId === record.departmentId &&
    matter.departmentId === record.departmentId &&
    lead.id === record.sourceLeadId &&
    matter.id === record.sourceNotaryMatterId &&
    matter.sourceLeadId === lead.id &&
    lead.customerId === record.customerId &&
    matter.customerId === record.customerId &&
    lead.rightsHolderId === record.rightsHolderId &&
    matter.rightsHolderId === record.rightsHolderId;
  const hasCrossScopeViolation =
    !customer ||
    !rightsHolder ||
    customer.id !== record.customerId ||
    rightsHolder.id !== record.rightsHolderId ||
    customer.departmentId !== record.departmentId ||
    rightsHolder.departmentId !== record.departmentId ||
    (lead !== null &&
      (lead.departmentId !== record.departmentId ||
        lead.id !== record.sourceLeadId ||
        lead.customerId !== record.customerId ||
        lead.rightsHolderId !== record.rightsHolderId)) ||
    (matter !== null &&
      (matter.departmentId !== record.departmentId ||
        matter.id !== record.sourceNotaryMatterId ||
        matter.sourceLeadId !== record.sourceLeadId ||
        matter.customerId !== record.customerId ||
        matter.rightsHolderId !== record.rightsHolderId)) ||
    (external !== null &&
      (external.caseId !== record.id ||
        external.departmentId !== record.departmentId ||
        record.sourceLeadId !== null ||
        record.sourceNotaryMatterId !== null ||
        record.certificateId !== null));
  if (hasCrossScopeViolation)
    throw new InternalServerErrorException({
      code: 'INVALID_CASE_DISPLAY_SOURCE',
      message: '案件摘要来源不完整',
    });
  if (!isNormal && !isExternal) {
    listDisplayLogger.warn(
      `Case ${record.id} is missing complete sourceLead/externalEntry linkage; degrading list summary safely`,
    );
  }
  const confirmation = record.complaintConfirmation;
  const claimAmount =
    record.filingSubmission?.claimAmount != null
      ? amount(
          'KNOWN',
          record.filingSubmission.claimAmount,
          'FILING_SUBMISSION',
          record.filingSubmission.id,
        )
      : confirmation
        ? amount(
            confirmation.amountState,
            confirmation.amount,
            'COMPLAINT_CONFIRMATION',
            confirmation.id,
          )
        : record.complaintSubmittedAt
          ? amount(
              record.complaintAmountState,
              record.complaintAmount,
              'COMPLAINT_SUBMISSION',
              record.id,
            )
          : unrecorded();
  const judgment = record.currentJudgment;
  const judgmentCorrection = judgment?.recordCorrections?.[0];
  const second = record.currentSecondInstanceResult;
  let judgmentAmount =
    judgment && judgment.trialRoundId === record.currentTrialRoundId
      ? amount(
          judgmentCorrection?.judgmentAmountState ??
            judgment.judgmentAmountState,
          judgmentCorrection === undefined
            ? judgment.judgmentAmount
            : judgmentCorrection.judgmentAmount,
          judgmentCorrection === undefined
            ? 'FIRST_INSTANCE_JUDGMENT'
            : 'FIRST_INSTANCE_JUDGMENT_RECORD_CORRECTION',
          judgmentCorrection?.id ?? judgment.id,
        )
      : unrecorded();
  if (
    second &&
    second.revocation === null &&
    second.choiceId === record.currentJudgmentNextStepId &&
    second.trialRoundId === record.currentTrialRoundId
  ) {
    if (
      second.result === 'CHANGE' ||
      (second.result === 'AFFIRM' &&
        judgment === null &&
        isExternal &&
        external?.initialStage === 'SECOND_INSTANCE' &&
        second.choiceId === null)
    )
      judgmentAmount = amount(
        second.judgmentAmountState,
        second.judgmentAmount,
        'SECOND_INSTANCE_RESULT',
        second.id,
      );
    else if (second.result === 'REMAND') judgmentAmount = unrecorded();
  }
  const closure = record.closure?.currentVersion;
  const closureCorrection = record.closure?.recordCorrections?.[0];
  if (
    closureCorrection !== undefined &&
    closureCorrection.sourceClosureVersionId !== closure?.id
  ) {
    throw new InternalServerErrorException({
      code: 'INVALID_RECORD_SOURCE',
      message: '结案资料更正来源不一致',
    });
  }
  const known = external?.known;
  const migrationShop =
    isExternal &&
    external?.entryKind === 'HISTORICAL_BACKFILL' &&
    external.source === '旧系统 (NocoBase) 数据迁移' &&
    !record.disclosure?.entityName?.trim() &&
    known !== null &&
    typeof known === 'object' &&
    !Array.isArray(known) &&
    typeof known.shopName === 'string'
      ? known.shopName
      : null;
  const defendants = record.defendants.filter(
    (defendant) =>
      migrationShop === null ||
      defendant.name !== migrationShop + '经营主体' ||
      defendant.contactRevision !== 0 ||
      defendant.idNo !== null,
  );
  return {
    customerName: customer.name,
    rightsHolderName: rightsHolder.name,
    source:
      lead !== null
        ? {
            platform: lead.platform,
            shopName: record.routineProfile
              ? record.routineProfile.shopName
              : lead.shopName,
            shopExternalId: record.routineProfile
              ? record.routineProfile.shopExternalId
              : lead.shopExternalId,
          }
        : {
            platform:
              typeof external?.known === 'object' &&
              external.known !== null &&
              !Array.isArray(external.known) &&
              typeof external.known.platform === 'string'
                ? external.known.platform
                : null,
            shopName: record.routineProfile
              ? record.routineProfile.shopName
              : typeof external?.known === 'object' &&
                  external.known !== null &&
                  !Array.isArray(external.known) &&
                  typeof external.known.shopName === 'string'
                ? external.known.shopName
                : null,
            shopExternalId: record.routineProfile
              ? record.routineProfile.shopExternalId
              : typeof external?.known === 'object' &&
                  external.known !== null &&
                  !Array.isArray(external.known) &&
                  typeof external.known.shopExternalId === 'string'
                ? external.known.shopExternalId
                : null,
          },
    defendants: defendants.map(({ id, name }) => ({ id, name })),
    disclosureLegalPerson: record.disclosure?.legalPerson?.trim() || null,
    lawyers: record.lawyers.map(({ lawyer }) => ({
      id: lawyer.id,
      fullName: lawyer.fullName,
    })),
    court:
      record.acceptance?.court ??
      (record.filingSubmission
        ? {
            id: record.filingSubmission.courtId,
            name: record.filingSubmission.courtName,
          }
        : isExternal && knownCourt?.id === caseKnownCourtId(record)
          ? knownCourt
          : null),
    courtCaseNo: record.courtCaseNo,
    claimAmount,
    judgmentAmount,
    closureAmount: closure
      ? amount(
          closureCorrection?.closeAmountState ?? closure.closeAmountState,
          closureCorrection === undefined
            ? closure.closeAmt
            : closureCorrection.closeAmt,
          closureCorrection === undefined
            ? 'CASE_CLOSURE_VERSION'
            : 'CASE_CLOSURE_RECORD_CORRECTION',
          closureCorrection?.id ?? closure.id,
        )
      : unrecorded(),
  };
}
