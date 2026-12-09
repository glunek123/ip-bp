import { effectScope, shallowRef, watch } from 'vue';
import {
  ApiError,
  getJson,
  postBlob,
  requestJson,
  type RequestOptions,
} from './http';
import type {
  InfringementType,
  LeadCaseType,
  LeadPlatform,
  LeadOption,
} from './leads';

export type CaseStage =
  | 'PENDING_MATCH'
  | 'WAITING_COMPLAINT'
  | 'WAITING_COMPLAINT_CONFIRMATION'
  | 'WAITING_COMPLAINT_STAMP'
  | 'WAITING_FILING'
  | 'WAITING_FORMAL_ACCEPTANCE'
  | 'WAITING_HEARING'
  | 'WAITING_JUDGMENT'
  | 'SECOND_INSTANCE'
  | 'WAITING_EXECUTION_DOCUMENTS'
  | 'WAITING_EXECUTION_CONFIRMATION'
  | 'WAITING_EXECUTION_STAMP'
  | 'WAITING_EXECUTION_FILING'
  | 'EXECUTING'
  | 'WAITING_ARCHIVE'
  | 'ARCHIVED';
export type CaseView = 'mine' | 'department';
export type CaseStageFilter = CaseStage | 'all';
export type CaseStageGroup = 'COMPLAINT_PREPARATION' | 'EXECUTION_PREPARATION';
export type ExternalEntryKind = 'EXTERNAL_TRANSFER' | 'HISTORICAL_BACKFILL';
export type ExternalEntryKnown = {
  courtId: string | null;
  courtCaseNo: string | null;
  acceptedOn: string | null;
  secondInstanceAcceptedOn: string | null;
  platform: LeadPlatform | null;
  shopName: string | null;
  shopExternalId: string | null;
  caseType: LeadCaseType | null;
  infringementTypes: InfringementType[] | null;
};
export type ExternalCaseEntryInput = {
  idempotencyKey: string;
  entryKind: ExternalEntryKind;
  initialStage: CaseStage;
  stageReachedOn: string;
  source: string;
  reason: string;
  customerId: string;
  rightsHolderId: string;
  defendants: Array<{
    kind: 'PERSON' | 'ORGANIZATION';
    name: string;
    idNo?: string;
    phone?: string;
    address?: string;
  }>;
  lawyerAccountId: string | null;
  lawyerProfileId: string | null;
  known: ExternalEntryKnown;
};
export type ExternalCaseEntryResult = {
  id: string;
  businessNo: string;
  stage: CaseStage;
  version: 1;
  entryId: string;
  recordedAt: string;
};
export type ExternalEntryOptions = {
  canCreate: boolean;
  canCreateArchived: boolean;
  currentUser: { id: string; displayName: string };
  customers: Array<{
    id: string;
    name: string;
    rightsHolders: Array<{ id: string; name: string }>;
  }>;
  lawyers: Array<{
    accountId: string;
    profileId: string;
    fullName: string;
    firm: string | null;
  }>;
  dictionaries: {
    stages: LeadOption<CaseStage>[];
    courts: Array<{ id: string; name: string }>;
    platforms: LeadOption<LeadPlatform>[];
    caseTypes: LeadOption<LeadCaseType>[];
    infringementTypes: LeadOption<InfringementType>[];
  };
};
type CaseSummaryBase = {
  id: string;
  businessNo: string;
  stage: CaseStage;
  createdAt: string;
  version: number;
  owner: { id: string; displayName: string };
  canMatch: boolean;
  canConsolidate?: boolean;
  canSubmitExecution: boolean;
  canUploadDirectExecutionMaterials?: boolean;
  canConfirmExecution: boolean;
  canMailExecution: boolean;
  canSubmitExecutionFiling: boolean;
  canFinishExecution: boolean;
  canRecordClosure: boolean;
  canCorrectClosure: boolean;
  canArchive: boolean;
  canEarlyArchive?: boolean;
  canEarlyClose?: boolean;
  canUpdateClosureSettlement?: boolean;
  canSupplementPaymentProof?: boolean;
  canReadClosurePaymentHistory?: boolean;
  canCorrectArchive: boolean;
  displaySummary: CaseDisplaySummary;
  canSubmitComplaint: boolean;
  canConfirmComplaint: boolean;
  canMailComplaint: boolean;
  canSubmitFiling: boolean;
  canRegisterAcceptance: boolean;
  canUploadAcceptanceMaterials: boolean;
  canScheduleHearing: boolean;
  canCorrectHearing: boolean;
  canRegisterJudgment: boolean;
  canCorrectJudgment: boolean;
  canChooseJudgmentNextStep: boolean;
  canRevokeJudgmentNextStep: boolean;
  canSaveSecondInstance: boolean;
  canRegisterSecondInstanceResult: boolean;
  canRevokeSecondInstanceResult: boolean;
};
export type CaseOrigin =
  | { kind: 'NOTARY' }
  | {
      kind: 'EXTERNAL_ENTRY';
      entryId: string;
      entryKind: ExternalEntryKind;
      initialStage: CaseStage;
      stageReachedOn: string;
      source: string;
      reason: string;
      recordedAt: string;
      recordedByUserId: string;
      known: ExternalEntryKnown;
    };
export type CaseSummary = CaseSummaryBase &
  (
    | {
        origin?: { kind: 'NOTARY' };
        sourceLead: { id: string; businessNo: string };
        sourceNotaryMatter: { id: string; businessNo: string };
      }
    | {
        origin: Extract<CaseOrigin, { kind: 'EXTERNAL_ENTRY' }>;
        sourceLead: null;
        sourceNotaryMatter: null;
      }
  );
export type CaseList = {
  items: CaseSummary[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<CaseStage, number>;
};
export type CaseListQuery = {
  shopName?: string;
  defendantName?: string;
  courtName?: string;
  lawyerName?: string;
  caseType?: LeadCaseType;
  q?: string;
  customerName?: string;
  rightsHolderName?: string;
  courtCaseNo?: string;
  sortBy?: 'createdAt' | 'businessNo' | 'rightsHolderName';
  sortDirection?: 'asc' | 'desc';
};
export type CaseDefendant = {
  id: string;
  kind: 'PERSON' | 'ORGANIZATION';
  name: string;
  idNo: string | null;
  phone: string | null;
  address: string | null;
  legalRepresentative: string | null;
};
export type CaseConsolidationMembership = {
  isMain: boolean;
  defendantKind: 'PERSON' | 'ORGANIZATION';
  defendantName: string;
  defendantIdNo: string;
};
export type DefendantContactEdit = {
  defendantId: string;
  contactRevision: number;
  history: Array<{
    id: string;
    fromRevision: number;
    toRevision: number;
    beforePhone: string | null;
    beforeAddress: string | null;
    phone: string | null;
    address: string | null;
    recordedAt: string;
    recordedByUserId: string;
  }>;
};
export type AcceptanceCorrectionEdit = {
  acceptanceId: string;
  trialRoundId: string;
  acceptanceRevision: number;
  originalAcceptedAt: string;
  originalCourtCaseNo: string;
  originalPaymentDueAt?: string | null;
  history: Array<{
    paymentDueAt?: string | null;
    id: string;
    priorCorrectionId: string | null;
    fromRevision: number;
    toRevision: number;
    acceptedAt: string;
    courtCaseNo: string;
    reason: string;
    recordedAt: string;
    recordedByUserId: string;
  }>;
};
export type SecondInstanceAcceptanceEdit = {
  choiceId: string | null;
  trialRoundId: string;
  acceptanceRevision: number;
  acceptedAt: string | null;
  courtCaseNo: string | null;
  canEdit: boolean;
  history: Array<{
    id: string;
    priorChangeId: string | null;
    fromRevision: number;
    toRevision: number;
    acceptedAt: string | null;
    courtCaseNo: string | null;
    reason: string | null;
    recordedAt: string;
    recordedByUserId: string;
  }>;
};
export type SecondInstanceAcceptance = {
  choiceId: string | null;
  trialRoundId: string;
  acceptedAt: string | null;
  courtCaseNo: string | null;
  recordedAt: string;
};
export type CaseRecordEdits = {
  canUpdateDefendantContact: boolean;
  canCorrectAcceptance: boolean;
  defendantContacts: DefendantContactEdit[];
  acceptanceCorrections: AcceptanceCorrectionEdit[];
  canSaveSecondInstanceAcceptance?: boolean;
  secondInstanceAcceptances?: SecondInstanceAcceptanceEdit[];
  executionMailings?: ExecutionMailingRecordEdit[];
  executionFilings?: ExecutionFilingRecordEdit[];
  executionFinishes?: ExecutionFinishRecordEdit[];
  hearings?: HearingRecordEdit[];
  judgments?: JudgmentRecordEdit[];
  closures?: ClosureRecordEdit[];
};

export type CorrectExecutionMailingRecordInput = Omit<
  MailCaseExecutionInput,
  'expectedVersion' | 'expectedConfirmationId'
> & {
  mailingId: string;
  expectedMailingRevision: number;
  reason: string;
};
export type CorrectExecutionFilingRecordInput = Omit<
  SubmitCaseExecutionFilingInput,
  'expectedVersion' | 'expectedMailingId'
> & {
  filingId: string;
  expectedFilingRevision: number;
  reason: string;
};
export type CorrectExecutionFinishRecordInput = Omit<
  FinishCaseExecutionInput,
  'expectedVersion' | 'expectedFilingId'
> & {
  finishId: string;
  expectedFinishRevision: number;
  correctionReason: string;
};
export type CorrectHearingRecordInput = Omit<
  SaveCaseHearingInput,
  'expectedVersion'
> & {
  arrangementId: string;
  trialRoundId: string;
  expectedHearingRevision: number;
  reason: string;
};
export type CorrectJudgmentRecordInput = Omit<
  RegisterCaseJudgmentInput,
  'expectedVersion'
> & {
  judgmentId: string;
  trialRoundId: string;
  expectedJudgmentRevision: number;
  reason: string;
};
export type CorrectClosureRecordInput = Omit<
  RecordCaseClosureInput,
  'expectedVersion' | 'expectedFinishId'
> & {
  closureId: string;
  expectedClosureVersionId: string;
  expectedClosureRevision: number;
  correctionReason: string;
};
type RecordCorrectionResult = {
  caseId: string;
  correctionId: string;
  recordedAt: string;
};
export type ExecutionMailingRecordCorrectionResult = RecordCorrectionResult & {
  mailingId: string;
  mailingRevision: number;
  mailedAt: string;
};
export type ExecutionFilingRecordCorrectionResult = RecordCorrectionResult & {
  filingId: string;
  filingRevision: number;
  submittedAt: string;
};
export type ExecutionFinishRecordCorrectionResult = RecordCorrectionResult & {
  finishId: string;
  finishRevision: number;
  finishedAt: string;
};
export type HearingRecordCorrectionResult = RecordCorrectionResult & {
  arrangementId: string;
  trialRoundId: string;
  hearingRevision: number;
  hearingAt: string | null;
};
export type JudgmentRecordCorrectionResult = RecordCorrectionResult & {
  judgmentId: string;
  trialRoundId: string;
  judgmentRevision: number;
  judgmentReceivedAt: string;
};
export type ClosureRecordCorrectionResult = RecordCorrectionResult & {
  closureId: string;
  closureRevision: number;
  closeAt: string | null;
};

type RecordCorrectionHistory = {
  id: string;
  priorCorrectionId: string | null;
  fromRevision: number;
  toRevision: number;
  correctionReason: string;
  recordedAt: string;
  recordedByUserId: string;
};
type RecordEdit<Values> = {
  canEdit: boolean;
  original: Values;
  effective: Values;
  history: Array<Values & RecordCorrectionHistory>;
};
export type ExecutionMailingRecordValues = Pick<
  CorrectExecutionMailingRecordInput,
  'mailedAt' | 'mailReceiptContentVersionIds'
> & { files: CaseFile[] };
export type ExecutionFilingRecordValues = Pick<
  CorrectExecutionFilingRecordInput,
  'submittedAt' | 'executionFilingProofContentVersionIds'
> & { files: CaseFile[] };
export type ExecutionFinishRecordValues = Pick<
  CorrectExecutionFinishRecordInput,
  'finishedAt' | 'reason' | 'basisNote' | 'basisContentVersionIds'
> & { files: CaseFile[] };
export type HearingRecordValues = Pick<
  CorrectHearingRecordInput,
  'hearingAt' | 'hearingPlace' | 'judgeName'
>;
export type JudgmentRecordValues = Pick<
  CorrectJudgmentRecordInput,
  | 'judgmentReceivedAt'
  | 'judgmentAmountState'
  | 'judgmentAmount'
  | 'paidLitigationFeeState'
  | 'paidLitigationFee'
  | 'judgmentContentVersionIds'
> & { files: CaseFile[] };
export type ClosureRecordValues = Pick<
  CorrectClosureRecordInput,
  | 'closeAt'
  | 'closeAmountState'
  | 'closeAmt'
  | 'note'
  | 'closeContentVersionIds'
> & { files: CaseFile[] };
export type ExecutionMailingRecordEdit =
  RecordEdit<ExecutionMailingRecordValues> & {
    mailingId: string;
    mailingRevision: number;
  };
export type ExecutionFilingRecordEdit =
  RecordEdit<ExecutionFilingRecordValues> & {
    filingId: string;
    filingRevision: number;
  };
export type ExecutionFinishRecordEdit =
  RecordEdit<ExecutionFinishRecordValues> & {
    finishId: string;
    finishRevision: number;
  };
export type HearingRecordEdit = RecordEdit<HearingRecordValues> & {
  arrangementId: string;
  trialRoundId: string;
  hearingRevision: number;
};
export type JudgmentRecordEdit = RecordEdit<JudgmentRecordValues> & {
  judgmentId: string;
  trialRoundId: string;
  judgmentRevision: number;
};
export type ClosureRecordEdit = RecordEdit<ClosureRecordValues> & {
  closureId: string;
  closureRevision: number;
};
export type CaseLawyer = {
  id: string;
  fullName: string;
  lawFirm: string | null;
  phone: string | null;
  role: 'PRIMARY';
  assignedAt: string;
};
type CaseDetailBase = Omit<CaseSummaryBase, 'displaySummary'> & {
  courtCaseNo: string | null;
  /** 承办法官（历史迁移快照，可为空）。 */
  judgeName?: string | null;
  /** 法院名称与所在地（历史迁移带过来，可为空）。 */
  courtName?: string | null;
  courtProvince?: string | null;
  /** 历史实收流水（旧库 ip_payment_case 迁移，收款方待核）。 */
  legacyPayments?: Array<{
    legacyPaymentId: string;
    amount: string;
    paidOn: string | null;
    payer: string | null;
    note: string | null;
    verified: boolean;
  }> | null;
  /** 历史外录案件商品（旧库 ip_case_tort 迁移，只读展示）。 */
  legacyProducts?: Array<{
    legacyTortId: string;
    title: string | null;
    url: string | null;
    quantity: string;
    unitPrice: string;
    commentCount: string;
    estimatedAmount: string;
    tortNotes?: string | null;
    orderSpecs?: string | null;
    orderAmount?: string | null;
    orderExpress?: string | null;
    orderTracking?: string | null;
    orderStatus?: string | null;
    exhibitNumber?: string | null;
    exhibitShelf?: string | null;
    exhibitOutbound?: string | null;
    returnAmount?: string | null;
    returnShipping?: string | null;
  }> | null;
  /** 旧库迁移快照（可维护）：费用日期、结算进度、立案与诉状日期、历史公证/取证/寄件等。 */
  legacyFacts?: {
    prepayOn: string | null;
    courtFeeOn: string | null;
    customerSettlement: string | null;
    customerSettleNote: string | null;
    lawyerSettlement: string | null;
    lawyerSettleNote: string | null;
    submitRegisterOn: string | null;
    pleadingsApproveOn: string | null;
    pleadingsConfirmOn: string | null;
    pleadingsLawyerOn?: string | null;
    mediationNo?: string | null;
    hearingOn?: string | null;
    notarizationNumber?: string | null;
    executionNo?: string | null;
    executionOn?: string | null;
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
    secondInstanceCourt?: string | null;
    secondInstanceCaseNo?: string | null;
    secondInstanceJudge?: string | null;
    secondInstanceAcceptedOn?: string | null;
    secondInstanceHearingOn?: string | null;
    secondInstanceRemark?: string | null;
    judgmentResult?: string | null;
    judgmentDate?: string | null;
    judgmentEffectiveOn?: string | null;
    judgmentAmount?: string | null;
    secondJudgmentResult?: string | null;
    secondJudgmentDate?: string | null;
    secondJudgmentEffectiveOn?: string | null;
    finalJudgmentAmount?: string | null;
    judgmentRemark?: string | null;
    closureMethod?: string | null;
    closureDate?: string | null;
    closureAmount?: string | null;
    closureRemark?: string | null;
  } | null;
  /** 旧库披露信息（可编辑）。 */
  disclosure?: {
    id: string;
    license: string | null;
    entityName: string | null;
    address: string | null;
    entityType: string | null;
    idNumber: string | null;
    legalPerson: string | null;
    phone: string | null;
    emergencyPhone: string | null;
    extraInfo: string | null;
    salesAmount: string | null;
    disclosedOn: string | null;
  } | null;
  department: { id: string; name: string };
  customer: { id: string; name: string };
  rightsHolder: { id: string; name: string };
  certificate: {
    certificateNo: string;
    certificateDate: string;
    issuedAt: string;
    needDisclose: boolean;
    files: CaseFile[];
    disclosureFiles: CaseFile[];
  };
  fees: Array<{
    category: 'NOTARY' | 'SAMPLE' | 'INVESTIGATION' | 'DISCLOSURE';
    state: 'KNOWN' | 'PENDING';
    amount: string | null;
    sourceType: 'NOTARY_CERTIFICATE_FEE' | 'NOTARY_MATTER_EVIDENCE';
    sourceId: string;
  }>;
  defendants: CaseDefendant[];
  consolidation?: CaseConsolidationMembership | null;
  lawyers: CaseLawyer[];
  matchedAt: string | null;
  matchedOn: string | null;
  complaint: ComplaintSubmission | null;
  complaintConfirmation: ComplaintConfirmation | null;
  complaintMailing: CaseComplaintMailing | null;
  filingSubmission: CaseFilingSubmission | null;
  acceptance: CaseAcceptance | null;
  acceptanceMaterials: AcceptanceMaterials;
  hearing: CaseHearing;
  judgment: CaseJudgment;
  judgmentNextStep: CaseJudgmentNextStep;
  acceptances: Array<CaseAcceptanceHistory>;
  secondInstance: CaseSecondInstance;
  executionSubmission: ExecutionSubmissionState;
  canConfirmExecution: boolean;
  executionConfirmation: ExecutionConfirmation | null;
  executionMailing: ExecutionMailing | null;
  executionFiling: ExecutionFiling | null;
  executionFilingFollowups?: ExecutionFilingFollowups | null;
  executionFinish: ExecutionFinish | null;
  earlyClosure?: {
    id: string;
    fromStage: Exclude<CaseStage, 'WAITING_ARCHIVE' | 'ARCHIVED'>;
    fromVersion: number;
    toVersion: number;
  } | null;
  closure: CaseClosure | null;
  archive: CaseArchive | null;
  earlyArchive?: CaseEarlyArchive | null;
  recordEdits?: CaseRecordEdits;
  disabledDefendants?: DisabledCaseDefendant[];
};
export type DisabledCaseDefendant = {
  id: string;
  name: string;
  disabledAt: string;
};
export type CaseDetail = Omit<CaseDetailBase, 'certificate' | 'fees'> &
  (
    | {
        origin?: { kind: 'NOTARY' };
        sourceLead: { id: string; businessNo: string };
        sourceNotaryMatter: { id: string; businessNo: string };
        certificate: NonNullable<CaseDetailBase['certificate']>;
        fees: CaseDetailBase['fees'];
      }
    | {
        origin: Extract<CaseOrigin, { kind: 'EXTERNAL_ENTRY' }>;
        sourceLead: null;
        sourceNotaryMatter: null;
        certificate: null;
        fees: [];
      }
  );
export type CaseCertificate = NonNullable<CaseDetailBase['certificate']>;
export type ExecutionSubmissionFile = CaseFile & { uploadedAt: string };
export type ExecutionSubmissionSummary = {
  id: string;
  trialRoundId: string;
  judgmentNextStepId: string | null;
  secondInstanceResultId: string | null;
  priorSubmissionId: string | null;
  changeReason: string | null;
  fromVersion: number;
  toVersion: number;
  submittedAt: string;
  files: ExecutionSubmissionFile[];
};
export type ExecutionSubmissionState = {
  current: ExecutionSubmissionSummary | null;
  submissions: ExecutionSubmissionSummary[];
  availableFiles: ExecutionSubmissionFile[];
};
export type ExecutionConfirmation = {
  id: string;
  submissionId: string | null;
  confirmedAt: string;
  confirmedByUserId: string;
  files: ExecutionSubmissionFile[];
};
export type ExecutionMailing = {
  id: string;
  confirmationId: string | null;
  mailedAt: string;
  recordedAt: string;
  remark?: string | null;
  files: CaseFile[];
};
export type ExecutionFiling = {
  id: string;
  mailingId: string | null;
  submittedAt: string;
  recordedAt: string;
  files: CaseFile[];
};
export type ExecutionFinish = {
  id: string;
  filingId: string | null;
  finishedAt: string;
  reason: string;
  basisNote: string | null;
  recordedAt: string;
  files: CaseFile[];
};
export type FinishCaseExecutionInput = {
  expectedVersion: number;
  idempotencyKey: string;
  expectedFilingId: string | null;
  finishedAt: string;
  reason: string;
  basisNote: string | null;
  basisContentVersionIds: string[];
};
export type FinishCaseExecutionResult = {
  id: string;
  finishId: string;
  filingId: string | null;
  /** 执行更新不推进阶段，保存后仍是强制执行中。 */
  stage: 'EXECUTING';
  version: number;
  finishedAt: string;
  recordedAt: string;
};
export type CaseDisplayAmount<Source extends string> = {
  state: 'UNRECORDED' | 'PENDING' | 'KNOWN';
  amount: string | null;
  sourceType: Source | null;
  sourceId: string | null;
};
export type CaseDisplaySummary = {
  customerName: string;
  rightsHolderName: string;
  source: {
    platform: LeadPlatform | null;
    shopName: string | null;
    shopExternalId: string | null;
  };
  defendants: Array<{ id: string; name: string }>;
  disclosureLegalPerson?: string | null;
  lawyers: Array<{ id: string; fullName: string }>;
  court: { id: string; name: string } | null;
  courtCaseNo: string | null;
  claimAmount: CaseDisplayAmount<
    'COMPLAINT_CONFIRMATION' | 'COMPLAINT_SUBMISSION' | 'FILING_SUBMISSION'
  >;
  judgmentAmount: CaseDisplayAmount<
    | 'FIRST_INSTANCE_JUDGMENT'
    | 'SECOND_INSTANCE_RESULT'
    | 'FIRST_INSTANCE_JUDGMENT_RECORD_CORRECTION'
  >;
  closureAmount: CaseDisplayAmount<
    'CASE_CLOSURE_VERSION' | 'CASE_CLOSURE_RECORD_CORRECTION'
  >;
};
export type RecordCaseClosureInput = {
  expectedVersion: number;
  idempotencyKey: string;
  expectedFinishId: string | null;
  closeAt: string | null;
  closeAmountState: 'KNOWN' | 'PENDING';
  closeAmt: string | null;
  note: string | null;
  closeContentVersionIds: string[];
};
export type CorrectCaseClosureInput = RecordCaseClosureInput & {
  expectedClosureVersionId: string;
  correctionReason?: string | null;
};
export type CaseClosureResult = {
  id: string;
  closureId: string;
  closureVersionId: string;
  finishId: string | null;
  stage: 'WAITING_ARCHIVE';
  version: number;
  recordedAt: string;
};
export type CaseClosureVersion = {
  id: string;
  kind: 'REGISTER' | 'CORRECT';
  priorVersionId: string | null;
  finishId: string | null;
  fromVersion: number;
  toVersion: number;
  closeAt: string | null;
  closeAmountState: 'KNOWN' | 'PENDING';
  closeAmt: string | null;
  note: string | null;
  correctionReason: string | null;
  recordedAt: string;
  recordedByUserId: string;
  files: CaseFile[];
};
export type LawyerCaseClosureVersion = Omit<
  CaseClosureVersion,
  'correctionReason' | 'recordedByUserId'
>;
export type CaseClosure = {
  id: string;
  finishId: string | null;
  current: CaseClosureVersion;
  history: CaseClosureVersion[];
};
export type LawyerCaseClosure = Omit<CaseClosure, 'current' | 'history'> & {
  current: LawyerCaseClosureVersion;
  history: LawyerCaseClosureVersion[];
};
export type CaseClosurePendingRequest =
  | { command: 'RECORD'; input: RecordCaseClosureInput }
  | { command: 'CORRECT'; input: CorrectCaseClosureInput };
export type CaseArchiveType =
  | 'VOIDED'
  | 'SETTLEMENT'
  | 'MEDIATION'
  | 'JUDGMENT_PERFORMED'
  | 'EXECUTION_COLLECTED'
  | 'EXECUTION_CLOSED';
export type ArchiveCaseInput = {
  expectedVersion: number;
  idempotencyKey: string;
  expectedClosureVersionId: string;
  archiveAt: string;
  archiveType: CaseArchiveType;
  archiveReason: string;
  archiveNote?: string | null;
};
export type CorrectCaseArchiveInput = ArchiveCaseInput & {
  expectedArchiveVersionId: string;
  correctionReason: string;
};
export type CaseArchiveResult = {
  id: string;
  archiveId: string;
  archiveVersionId: string;
  closureId: string;
  closureVersionId: string;
  stage: 'ARCHIVED';
  version: number;
  recordedAt: string;
};
export type CaseArchiveVersion = {
  id: string;
  kind: 'ARCHIVE' | 'CORRECT';
  priorVersionId: string | null;
  closureVersionId: string;
  fromVersion: number;
  toVersion: number;
  archiveAt: string;
  archiveType: CaseArchiveType;
  archiveReason: string;
  archiveNote: string | null;
  correctionReason: string | null;
  recordedAt: string;
  recordedByUserId: string;
};
export type LawyerCaseArchiveVersion = Omit<
  CaseArchiveVersion,
  'correctionReason' | 'recordedByUserId'
>;
export type CaseArchive = {
  id: string;
  closureId: string;
  closureVersionId: string;
  current: CaseArchiveVersion;
  history: CaseArchiveVersion[];
};
export type CaseEarlyArchive = {
  id: string;
  fromStage: Exclude<CaseStage, 'ARCHIVED'>;
  fromVersion: number;
  toVersion: number;
  archiveAt: string;
  reason: string;
  recordedAt: string;
  recordedByUserId: string;
};
export type LawyerCaseEarlyArchive = Omit<CaseEarlyArchive, 'recordedByUserId'>;
export type EarlyArchiveCaseInput = {
  expectedVersion: number;
  idempotencyKey: string;
  archiveAt: string;
  reason: string;
};
export type EarlyArchiveCaseResult = {
  id: string;
  earlyArchiveId: string;
  fromStage: Exclude<CaseStage, 'ARCHIVED'>;
  stage: 'ARCHIVED';
  version: number;
  recordedAt: string;
};
export type LawyerCaseArchive = Omit<CaseArchive, 'current' | 'history'> & {
  current: LawyerCaseArchiveVersion;
  history: LawyerCaseArchiveVersion[];
};
export type CaseArchivePendingRequest =
  | { command: 'ARCHIVE'; input: ArchiveCaseInput }
  | { command: 'CORRECT'; input: CorrectCaseArchiveInput };
export type CaseHearingArrangement = {
  hearingPlace?: string | null;
  judgeName?: string | null;
  id: string;
  trialRoundId: string;
  hearingAt: string | null;
  source: 'SCHEDULE' | 'CORRECTION';
  recordedAt: string;
  recordedByUserId?: string;
};
export type CaseHearingAdvance = {
  id: string;
  trialRoundId: string;
  arrangementId: string;
  dueAt: string;
  executedAt: string;
};
export type InternalCaseHearingCorrection = {
  id: string;
  priorArrangementId: string;
  priorAdvanceId: string;
  newArrangementId: string;
  resultStage: 'WAITING_HEARING' | 'WAITING_JUDGMENT';
  recordedAt: string;
  recordedByUserId?: string;
  reason?: string | null;
};
export type LawyerCaseHearingCorrection = Omit<
  InternalCaseHearingCorrection,
  'recordedByUserId' | 'reason'
>;
export type CaseHearing = {
  currentArrangement: CaseHearingArrangement | null;
  currentAdvance: CaseHearingAdvance | null;
  arrangements: CaseHearingArrangement[];
  advances: CaseHearingAdvance[];
  corrections: InternalCaseHearingCorrection[];
};
export type LawyerCaseHearing = Omit<CaseHearing, 'corrections'> & {
  corrections: LawyerCaseHearingCorrection[];
};
export type CaseJudgmentFact = {
  id: string;
  trialRoundId: string;
  kind: 'REGISTER' | 'CORRECT';
  priorFactId: string | null;
  judgmentReceivedAt: string;
  judgmentAmountState: 'KNOWN' | 'PENDING';
  judgmentAmount: string | null;
  paidLitigationFeeState: 'KNOWN' | 'PENDING';
  paidLitigationFee: string | null;
  fromVersion: number;
  toVersion: number;
  recordedAt: string;
  reason?: string | null;
  recordedByUserId?: string;
  files: CaseFile[];
  refunds?: CaseRefundRow[];
};
export type LawyerCaseJudgmentFact = Omit<
  CaseJudgmentFact,
  'reason' | 'recordedByUserId'
>;
export type CaseJudgment = {
  current: CaseJudgmentFact | null;
  history: CaseJudgmentFact[];
  availableFiles: CaseFile[];
};
export type LawyerCaseJudgment = {
  current: LawyerCaseJudgmentFact | null;
  history: LawyerCaseJudgmentFact[];
  availableFiles: CaseFile[];
};
export type CaseJudgmentNextStepChoice = {
  id: string;
  trialRoundId: string;
  judgmentId: string;
  next: 'APPEAL' | 'EXECUTION';
  plaintiffRightsHolderId: string | null;
  plaintiffName: string | null;
  defendants: Array<{ defendantId: string; nameSnapshot: string }>;
  executionReadinessConfirmed: boolean;
  fromVersion: number;
  toVersion: number;
  recordedAt: string;
  recordedByUserId?: string;
};
export type CaseJudgmentNextStepRevocation = {
  id: string;
  choiceId: string;
  fromVersion: number;
  toVersion: number;
  recordedAt: string;
  reason?: string;
  recordedByUserId?: string;
};
export type CaseJudgmentNextStep = {
  current: CaseJudgmentNextStepChoice | null;
  history: CaseJudgmentNextStepChoice[];
  revocations: CaseJudgmentNextStepRevocation[];
};
export type LawyerCaseJudgmentNextStep = {
  current: Omit<CaseJudgmentNextStepChoice, 'recordedByUserId'> | null;
  history: Array<Omit<CaseJudgmentNextStepChoice, 'recordedByUserId'>>;
  revocations: Array<
    Omit<CaseJudgmentNextStepRevocation, 'reason' | 'recordedByUserId'>
  >;
};
/** province：法院所在地，旧系统迁移保留，新录入可空。 */
export type FilingCourt = {
  id: string;
  name: string;
  province?: string | null;
};
export type CaseFilingSubmission = {
  court: FilingCourt;
  submittedAt: string;
  recordedAt: string;
  recordedByUserId: string;
  mediationNo: string | null;
  claimAmount: string | null;
  evidenceFiles: CaseFile[];
  screenshotFiles: CaseFile[];
  judgeName?: string | null;
};
export type CaseComplaintMailing = {
  mailedAt: string;
  remark: string | null;
  recordedAt: string;
  recordedByUserId: string;
  actorType: 'INTERNAL' | 'CLIENT' | 'LAWYER';
  receiptFiles: CaseFile[];
};
export type ComplaintSubmission = {
  amountState: 'KNOWN' | 'PENDING';
  amount: string | null;
  pendingReason: string | null;
  submittedAt: string;
  submittedByUserId: string;
  complaintFiles: CaseFile[];
  authorizationFiles: CaseFile[];
};
export type ComplaintConfirmation = {
  confirmedComplaintContentVersionId: string;
  amountState: 'KNOWN' | 'PENDING';
  amount: string | null;
  pendingReason: string | null;
  changeNote: string | null;
  confirmDisclose: boolean | null;
  bodyText?: string | null;
  confirmedAt: string;
  confirmedByUserId: string;
  complaintFile: CaseFile | null;
};
export type CaseFile = {
  materialId: string;
  contentVersionId: string;
  originalFilename: string;
  mimeType: string;
};
export type AcceptanceMaterialGroup = {
  available: CaseFile[];
  frozen: CaseFile[];
  later: CaseFile[];
};
export type CaseAcceptance = {
  paymentDueAt?: string | null;
  id: string;
  trialRoundId: string;
  acceptedAt: string;
  courtCaseNo: string;
  recordedAt: string;
  court: FilingCourt | null;
  recordedByUserId?: string;
  files: Array<CaseFile & { category: 'ACCEPTANCE_NOTICE' }>;
};
export type AcceptanceMaterials = {
  ACCEPTANCE_NOTICE: AcceptanceMaterialGroup;
  PAYMENT_LIST: AcceptanceMaterialGroup;
  SERVICE_DOCUMENT: AcceptanceMaterialGroup;
};
export type MatchCaseInput = {
  expectedVersion: number;
  idempotencyKey: string;
  matchedOn: string;
  defendants: Array<{
    kind: 'PERSON' | 'ORGANIZATION';
    name: string;
    idNo?: string;
    phone?: string;
    address?: string;
    legalRepresentative?: string;
  }>;
  lawyerAccountId?: string;
  lawyerProfileId?: string;
  settlementMode?: 'FULL_RISK' | 'HALF_RISK' | 'FIXED_FEE';
  baseFee?: string;
  splitPercent?: number;
};
export type PrepareCaseDefendantsInput = Pick<
  MatchCaseInput,
  'expectedVersion' | 'idempotencyKey' | 'defendants'
>;
export type CaseWorkflowItem = {
  id: string;
  stage: CaseStage;
  version: number;
  canSubmitComplaint: boolean;
  canConfirmComplaint: boolean;
  canMailComplaint: boolean;
  canMailExecution: boolean;
  canSubmitExecutionFiling: boolean;
  canFinishExecution: boolean;
  canSubmitFiling: boolean;
  canRegisterAcceptance: boolean;
  canUploadAcceptanceMaterials: boolean;
  acceptance: Omit<CaseAcceptance, 'recordedByUserId'> | null;
  acceptanceMaterials: AcceptanceMaterials;
  complaint: {
    amountState: 'KNOWN' | 'PENDING';
    amount: string | null;
    pendingReason: string | null;
    submittedAt: string;
    complaintFiles: CaseFile[];
    authorizationFiles: CaseFile[];
  } | null;
  complaintConfirmation: {
    confirmedComplaintContentVersionId: string;
    amountState: 'KNOWN' | 'PENDING';
    amount: string | null;
    pendingReason: string | null;
    changeNote: string | null;
    confirmDisclose: boolean | null;
    bodyText?: string | null;
    confirmedAt: string;
    complaintFile: CaseFile | null;
  } | null;
  complaintMailing: {
    mailedAt: string;
    remark: string | null;
    recordedAt: string;
    receiptFiles: CaseFile[];
  } | null;
  pendingReceiptFiles?: CaseFile[];
};
export type LawyerCaseSummary = {
  id: string;
  businessNo: string;
  stage: CaseStage;
  version: number;
  canMatch: false;
  canSubmitExecution: boolean;
  canUploadDirectExecutionMaterials?: boolean;
  canConfirmExecution: boolean;
  canMailExecution: boolean;
  canSubmitExecutionFiling: boolean;
  canFinishExecution: boolean;
  canRecordClosure: boolean;
  canCorrectClosure: false;
  canArchive: boolean;
  canEarlyArchive?: boolean;
  canEarlyClose?: boolean;
  canUpdateClosureSettlement?: boolean;
  canSupplementPaymentProof?: boolean;
  canReadClosurePaymentHistory?: boolean;
  canCorrectArchive: false;
  canSubmitComplaint: boolean;
  canConfirmComplaint: boolean;
  canMailComplaint: boolean;
  canSubmitFiling: boolean;
  canRegisterAcceptance: boolean;
  canUploadAcceptanceMaterials: boolean;
  canScheduleHearing: boolean;
  canCorrectHearing: false;
  canRegisterJudgment: boolean;
  canCorrectJudgment: false;
  canChooseJudgmentNextStep: boolean;
  canRevokeJudgmentNextStep: false;
  canSaveSecondInstance: boolean;
  canRegisterSecondInstanceResult: boolean;
  canRevokeSecondInstanceResult: false;
  createdAt: string;
};
export type LawyerCaseList = {
  items: LawyerCaseSummary[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<CaseStage, number>;
};
export type LawyerMatchCandidate = {
  lawyerProfileId: string;
  lawyerAccountId: string | null;
  hasAccount: boolean;
  accountStatus: 'ACTIVE' | 'INACTIVE' | null;
  username: string | null;
  displayName: string;
  phone: string | null;
  lawFirm: string | null;
  address: string | null;
  region: string | null;
  barNumber: string | null;
};
export type LawyerCaseDetail = CaseWorkflowItem &
  LawyerCaseSummary & {
    origin?: LawyerCaseOrigin;
    matchedAt: string | null;
    matchedOn: string | null;
    defendants: CaseDefendant[];
    lawyers: CaseLawyer[];
    customer: { id: string; name: string };
    rightsHolder: { id: string; name: string };
    certificate: CaseCertificate | null;
    complaint: Omit<ComplaintSubmission, 'submittedByUserId'> | null;
    complaintConfirmation: Omit<
      ComplaintConfirmation,
      'confirmedByUserId'
    > | null;
    complaintMailing: {
      mailedAt: string;
      remark: string | null;
      recordedAt: string;
      actorType: 'INTERNAL' | 'CLIENT' | 'LAWYER';
      receiptFiles: CaseFile[];
    } | null;
    filingSubmission: Omit<CaseFilingSubmission, 'recordedByUserId'> | null;
    courtCaseNo: string | null;
    acceptance: Omit<CaseAcceptance, 'recordedByUserId'> | null;
    acceptanceMaterials: AcceptanceMaterials;
    hearing: LawyerCaseHearing;
    judgment: LawyerCaseJudgment;
    judgmentNextStep: LawyerCaseJudgmentNextStep;
    acceptances: Array<LawyerCaseAcceptanceHistory>;
    secondInstance: LawyerCaseSecondInstance;
    executionSubmission: ExecutionSubmissionState;
    canConfirmExecution: boolean;
    executionConfirmation: Omit<
      ExecutionConfirmation,
      'confirmedByUserId'
    > | null;
    executionMailing: ExecutionMailing | null;
    executionFiling: ExecutionFiling | null;
    executionFilingFollowups?: LawyerExecutionFilingFollowups | null;
    executionFinish: ExecutionFinish | null;
    closure: LawyerCaseClosure | null;
    archive: LawyerCaseArchive | null;
    earlyArchive?: LawyerCaseEarlyArchive | null;
    earlyClosure?: CaseDetail['earlyClosure'];
  };
export type LawyerCaseOrigin =
  | { kind: 'NOTARY' }
  | {
      kind: 'EXTERNAL_ENTRY';
      entryKind: ExternalEntryKind;
      initialStage: CaseStage;
      stageReachedOn: string;
    };

export type SubmitExecutionInput = {
  expectedVersion: number;
  idempotencyKey: string;
  trialRoundId: string;
  judgmentNextStepId: string | null;
  secondInstanceResultId: string | null;
  expectedSubmissionId: string | null;
  executionApplicationContentVersionIds: string[];
  changeReason?: string;
};
export type SubmitExecutionResult = {
  id: string;
  submissionId: string | null;
  stage: 'WAITING_EXECUTION_CONFIRMATION';
  version: number;
  submittedAt: string;
};
export type ConfirmExecutionInput = {
  expectedVersion: number;
  idempotencyKey: string;
  expectedSubmissionId: string | null;
  executionApplicationContentVersionIds?: string[];
};
export type ConfirmExecutionResult = {
  id: string;
  confirmationId: string;
  submissionId: string | null;
  stage: 'WAITING_EXECUTION_STAMP';
  version: number;
  confirmedAt: string;
};
export type MailCaseExecutionInput = {
  expectedVersion: number;
  idempotencyKey: string;
  expectedConfirmationId: string | null;
  mailedAt: string;
  /** 邮寄凭证已改为选填的历史字段，新登记不再上传。 */
  mailReceiptContentVersionIds?: string[];
  /** 备注（选填，替代原邮寄凭证必填）。 */
  remark?: string | null;
};
export type SubmitCaseExecutionFilingInput = {
  expectedVersion: number;
  idempotencyKey: string;
  expectedMailingId: string | null;
  submittedAt: string;
  executionFilingProofContentVersionIds: string[];
};
export type MailCaseExecutionResult = {
  id: string;
  mailingId: string;
  confirmationId: string | null;
  stage: 'WAITING_EXECUTION_FILING';
  version: number;
  mailedAt: string;
  recordedAt: string;
};
export type SubmitCaseExecutionFilingResult = {
  id: string;
  filingId: string;
  mailingId: string | null;
  stage: 'EXECUTING';
  version: number;
  submittedAt: string;
  recordedAt: string;
};

export type SecondInstanceProgressInput = {
  hearingAt: string | null;
  hearingPlace: string | null;
  judgeName: string | null;
  documentContentVersionIds: string[];
  serviceContentVersionIds: string[];
};
export type SaveSecondInstanceInput = {
  expectedVersion: number;
  idempotencyKey: string;
  trialRoundId: string;
  choiceId: string | null;
  expectedProgressId: string | null;
  progress: SecondInstanceProgressInput;
};
export type RegisterSecondInstanceResultInput = Omit<
  SaveSecondInstanceInput,
  'choiceId'
> & {
  choiceId: string | null;
  result: 'REMAND' | 'CHANGE' | 'AFFIRM';
  resultReceivedAt: string;
  judgmentContentVersionIds: string[];
  paidLitigationFee: { state: 'KNOWN' | 'PENDING'; amount: string | null };
  judgmentAmount?: { state: 'KNOWN' | 'PENDING'; amount: string | null };
  refunds?: {
    party: 'COURT' | 'DEFENDANT';
    amount: string;
    status?: string;
  }[];
};
export type RevokeSecondInstanceResultInput = {
  expectedVersion: number;
  idempotencyKey: string;
  trialRoundId: string;
  resultId: string;
  reason: string;
};
export type SecondInstanceCommandResult = {
  id: string;
  stage: CaseStage;
  version: number;
  currentTrialRoundId: string | null;
  progressId: string | null;
  resultId: string | null;
  recordedAt: string;
  revocationId?: string;
};
export type CaseSecondInstanceRound = {
  id: string;
  sequence: number;
  sourceResultId: string | null;
  revokedAt: string | null;
};
type SecondInstanceProgressBase = {
  id: string;
  trialRoundId: string;
  choiceId: string | null;
  priorProgressId: string | null;
  hearingAt: string | null;
  hearingPlace: string | null;
  judgeName: string | null;
  fromVersion: number;
  toVersion: number;
  recordedAt: string;
  documentFiles: CaseFile[];
  serviceFiles: CaseFile[];
};
export type CaseSecondInstanceProgress = SecondInstanceProgressBase & {
  recordedByUserId?: string;
};
export type LawyerSecondInstanceProgress = SecondInstanceProgressBase;
export type CaseRefundRow = {
  id: string;
  party: 'COURT' | 'DEFENDANT';
  amount: string;
  status: string;
  description: string | null;
};
type SecondInstanceResultBase = {
  id: string;
  trialRoundId: string;
  choiceId: string | null;
  judgmentId: string | null;
  progressId: string | null;
  resultReceivedAt: string;
  paidLitigationFeeState: 'KNOWN' | 'PENDING';
  paidLitigationFee: string | null;
  fromVersion: number;
  toVersion: number;
  recordedAt: string;
  files: CaseFile[];
  childTrialRoundId: string | null;
  revocationId: string | null;
  refunds?: CaseRefundRow[];
} & (
  | { result: 'REMAND'; judgmentAmountState: null; judgmentAmount: null }
  | {
      result: 'CHANGE' | 'AFFIRM';
      judgmentAmountState: 'KNOWN' | 'PENDING';
      judgmentAmount: string | null;
    }
);
export type CaseSecondInstanceResult = SecondInstanceResultBase & {
  recordedByUserId?: string;
};
export type LawyerSecondInstanceResult = SecondInstanceResultBase;
export type CaseSecondInstanceRevocation = {
  id: string;
  resultId: string;
  fromVersion: number;
  toVersion: number;
  recordedAt: string;
  reason?: string;
  recordedByUserId?: string;
};
export type LawyerSecondInstanceRevocation = Omit<
  CaseSecondInstanceRevocation,
  'reason' | 'recordedByUserId'
>;
export type CaseSecondInstance = {
  currentTrialRoundId: string | null;
  currentProgress: CaseSecondInstanceProgress | null;
  currentResult: CaseSecondInstanceResult | null;
  rounds: CaseSecondInstanceRound[];
  progresses: CaseSecondInstanceProgress[];
  results: CaseSecondInstanceResult[];
  revocations: CaseSecondInstanceRevocation[];
  acceptances?: SecondInstanceAcceptance[];
};
export type LawyerCaseSecondInstance = {
  currentTrialRoundId: string | null;
  currentProgress: LawyerSecondInstanceProgress | null;
  currentResult: LawyerSecondInstanceResult | null;
  rounds: CaseSecondInstanceRound[];
  progresses: LawyerSecondInstanceProgress[];
  results: LawyerSecondInstanceResult[];
  revocations: LawyerSecondInstanceRevocation[];
  acceptances?: SecondInstanceAcceptance[];
};
export type CaseAcceptanceHistory = CaseAcceptance;
export type LawyerCaseAcceptanceHistory = Omit<
  CaseAcceptanceHistory,
  'recordedByUserId'
>;
export type SubmitComplaintInput = {
  expectedVersion: number;
  idempotencyKey: string;
  amountState: 'KNOWN' | 'PENDING';
  amount: string | null;
  pendingReason: string | null;
  complaintContentVersionIds: string[];
  authorizationContentVersionIds: string[];
  submittedOn?: string;
};
export type ConfirmCaseComplaintInput = {
  expectedVersion: number;
  idempotencyKey: string;
  confirmedComplaintContentVersionId: string;
  amountState: 'KNOWN' | 'PENDING';
  amount: string | null;
  pendingReason: string | null;
  changeNote?: string;
  confirmDisclose?: boolean | null;
  bodyText?: string | null;
};
export type MailCaseComplaintInput = {
  expectedVersion: number;
  idempotencyKey: string;
  mailedAt: string;
  remark?: string;
  mailReceiptContentVersionIds: string[];
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function exact(value: Record<string, unknown>, keys: string[]): boolean {
  return (
    Object.keys(value).length === keys.length &&
    keys.every((key) => key in value)
  );
}
function nonempty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}
function businessDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(value))
    return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}
export function todayShanghai(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const part = (type: string) =>
    parts.find((item) => item.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
function validStage(value: unknown): value is CaseStage {
  return (
    value === 'PENDING_MATCH' ||
    value === 'WAITING_COMPLAINT' ||
    value === 'WAITING_COMPLAINT_CONFIRMATION' ||
    value === 'WAITING_COMPLAINT_STAMP' ||
    value === 'WAITING_FILING' ||
    value === 'WAITING_FORMAL_ACCEPTANCE' ||
    value === 'WAITING_HEARING' ||
    value === 'WAITING_JUDGMENT' ||
    value === 'SECOND_INSTANCE' ||
    value === 'WAITING_EXECUTION_DOCUMENTS' ||
    value === 'WAITING_EXECUTION_CONFIRMATION' ||
    value === 'WAITING_EXECUTION_STAMP' ||
    value === 'WAITING_EXECUTION_FILING' ||
    value === 'EXECUTING' ||
    value === 'WAITING_ARCHIVE' ||
    value === 'ARCHIVED'
  );
}
function validEntryKind(value: unknown): value is ExternalEntryKind {
  return value === 'EXTERNAL_TRANSFER' || value === 'HISTORICAL_BACKFILL';
}
function validOrigin(value: unknown): value is CaseOrigin {
  if (!record(value)) return false;
  if (exact(value, ['kind']) && value.kind === 'NOTARY') return true;
  return (
    exact(value, [
      'kind',
      'entryId',
      'entryKind',
      'initialStage',
      'stageReachedOn',
      'source',
      'reason',
      'recordedAt',
      'recordedByUserId',
      'known',
    ]) &&
    value.kind === 'EXTERNAL_ENTRY' &&
    uuidV4(value.entryId) &&
    validEntryKind(value.entryKind) &&
    validStage(value.initialStage) &&
    businessDate(value.stageReachedOn) &&
    nonempty(value.source) &&
    nonempty(value.reason) &&
    utcTimestamp(value.recordedAt) &&
    uuidV4(value.recordedByUserId) &&
    validExternalEntryKnown(value.known)
  );
}
function validExternalEntryKnown(value: unknown): value is ExternalEntryKnown {
  return (
    record(value) &&
    exact(value, [
      'courtId',
      'courtCaseNo',
      'acceptedOn',
      'secondInstanceAcceptedOn',
      'platform',
      'shopName',
      'shopExternalId',
      'caseType',
      'infringementTypes',
    ]) &&
    (value.courtId === null || uuidV4(value.courtId)) &&
    (value.courtCaseNo === null || nonempty(value.courtCaseNo)) &&
    (value.acceptedOn === null || businessDate(value.acceptedOn)) &&
    (value.secondInstanceAcceptedOn === null ||
      businessDate(value.secondInstanceAcceptedOn)) &&
    (value.platform === null || validLeadPlatform(value.platform)) &&
    (value.shopName === null || nonempty(value.shopName)) &&
    (value.shopExternalId === null || nonempty(value.shopExternalId)) &&
    (value.caseType === null || validLeadCaseType(value.caseType)) &&
    (value.infringementTypes === null ||
      (Array.isArray(value.infringementTypes) &&
        value.infringementTypes.length > 0 &&
        value.infringementTypes.every(validInfringementType) &&
        new Set(value.infringementTypes).size ===
          value.infringementTypes.length))
  );
}
function validLeadPlatform(value: unknown): value is LeadPlatform {
  return (
    value === 'TAOBAO' ||
    value === 'TMALL' ||
    value === 'PINDUODUO' ||
    value === 'JD' ||
    value === 'DOUYIN' ||
    value === 'ALIBABA_1688' ||
    value === 'XIAOHONGSHU' ||
    value === 'KUAISHOU' ||
    value === 'XIANYU' ||
    value === 'WECHAT' ||
    value === 'MEITUAN' ||
    value === 'DIANPING' ||
    value === 'MAP' ||
    value === 'OTHER'
  );
}
function validLeadCaseType(value: unknown): value is LeadCaseType {
  return (
    value === 'CIVIL' ||
    value === 'CRIMINAL' ||
    value === 'ADMINISTRATIVE' ||
    value === 'INVESTIGATION' ||
    value === 'NOTARIZATION' ||
    value === 'HEARING_REPRESENTATION'
  );
}
function validInfringementType(value: unknown): value is InfringementType {
  return (
    value === 'TRADEMARK' ||
    value === 'SOFTWARE_COPYRIGHT' ||
    value === 'ART_COPYRIGHT' ||
    value === 'AUDIOVISUAL_COPYRIGHT' ||
    value === 'TEXT_COPYRIGHT' ||
    value === 'INVENTION_PATENT' ||
    value === 'DESIGN_PATENT' ||
    value === 'UTILITY_MODEL_PATENT' ||
    value === 'UNFAIR_COMPETITION' ||
    value === 'NETWORK_DISSEMINATION' ||
    value === 'PORTRAIT_RIGHT' ||
    value === 'OTHER'
  );
}
function source(value: unknown): value is { id: string; businessNo: string } {
  return (
    record(value) &&
    exact(value, ['id', 'businessNo']) &&
    nonempty(value.id) &&
    nonempty(value.businessNo)
  );
}
function named(value: unknown, lastKey: 'name' | 'displayName'): boolean {
  return (
    record(value) &&
    exact(value, ['id', lastKey]) &&
    nonempty(value.id) &&
    nonempty(value[lastKey])
  );
}
function summary(value: unknown): value is CaseSummary {
  if (!record(value)) return false;
  const { displaySummary: projection, ...fields } = value;
  const external =
    record(fields.origin) && fields.origin.kind === 'EXTERNAL_ENTRY';
  return summaryFields(fields) && displaySummary(projection, external);
}

function summaryFields(value: unknown): boolean {
  return (
    record(value) &&
    exactWithOptional(
      value,
      [
        'id',
        'businessNo',
        'stage',
        'createdAt',
        'version',
        'owner',
        'canMatch',
        'canSubmitExecution',
        'canConfirmExecution',
        'canMailExecution',
        'canSubmitExecutionFiling',
        'canFinishExecution',
        'canRecordClosure',
        'canCorrectClosure',
        'canArchive',
        'canCorrectArchive',
        'canSubmitComplaint',
        'canConfirmComplaint',
        'canMailComplaint',
        'canSubmitFiling',
        'canRegisterAcceptance',
        'canUploadAcceptanceMaterials',
        'canScheduleHearing',
        'canCorrectHearing',
        'canRegisterJudgment',
        'canCorrectJudgment',
        'canChooseJudgmentNextStep',
        'canRevokeJudgmentNextStep',
        'canSaveSecondInstance',
        'canRegisterSecondInstanceResult',
        'canRevokeSecondInstanceResult',
        'sourceLead',
        'sourceNotaryMatter',
      ],
      [
        'origin',
        'canUploadDirectExecutionMaterials',
        'canEarlyArchive',
        'canEarlyClose',
        'canUpdateClosureSettlement',
        'canSupplementPaymentProof',
        'canReadClosurePaymentHistory',
        'canConsolidate',
      ],
    ) &&
    nonempty(value.id) &&
    nonempty(value.businessNo) &&
    validStage(value.stage) &&
    typeof value.createdAt === 'string' &&
    !Number.isNaN(Date.parse(value.createdAt)) &&
    Number.isInteger(value.version) &&
    (value.version as number) >= 1 &&
    named(value.owner, 'displayName') &&
    typeof value.canMatch === 'boolean' &&
    (value.canConsolidate === undefined ||
      typeof value.canConsolidate === 'boolean') &&
    typeof value.canSubmitExecution === 'boolean' &&
    (value.canUploadDirectExecutionMaterials === undefined ||
      typeof value.canUploadDirectExecutionMaterials === 'boolean') &&
    (value.canUploadDirectExecutionMaterials !== true ||
      (value.stage === 'WAITING_EXECUTION_CONFIRMATION' &&
        value.canSubmitExecution === false &&
        record(value.origin) &&
        value.origin.kind === 'EXTERNAL_ENTRY' &&
        value.origin.initialStage === 'WAITING_EXECUTION_CONFIRMATION')) &&
    typeof value.canConfirmExecution === 'boolean' &&
    typeof value.canMailExecution === 'boolean' &&
    typeof value.canSubmitExecutionFiling === 'boolean' &&
    typeof value.canFinishExecution === 'boolean' &&
    typeof value.canRecordClosure === 'boolean' &&
    typeof value.canCorrectClosure === 'boolean' &&
    archiveCapabilities(value) &&
    closureCommandCapabilities(value) &&
    (value.canEarlyArchive === undefined ||
      typeof value.canEarlyArchive === 'boolean') &&
    (value.canEarlyArchive !== true || value.stage !== 'ARCHIVED') &&
    typeof value.canSubmitComplaint === 'boolean' &&
    typeof value.canConfirmComplaint === 'boolean' &&
    typeof value.canMailComplaint === 'boolean' &&
    typeof value.canSubmitFiling === 'boolean' &&
    typeof value.canRegisterAcceptance === 'boolean' &&
    typeof value.canUploadAcceptanceMaterials === 'boolean' &&
    typeof value.canScheduleHearing === 'boolean' &&
    typeof value.canCorrectHearing === 'boolean' &&
    typeof value.canRegisterJudgment === 'boolean' &&
    typeof value.canCorrectJudgment === 'boolean' &&
    typeof value.canChooseJudgmentNextStep === 'boolean' &&
    typeof value.canRevokeJudgmentNextStep === 'boolean' &&
    typeof value.canSaveSecondInstance === 'boolean' &&
    typeof value.canRegisterSecondInstanceResult === 'boolean' &&
    typeof value.canRevokeSecondInstanceResult === 'boolean' &&
    (value.origin === undefined || validOrigin(value.origin)) &&
    (value.origin?.kind === 'EXTERNAL_ENTRY'
      ? value.sourceLead === null && value.sourceNotaryMatter === null
      : source(value.sourceLead) && source(value.sourceNotaryMatter))
  );
}
function decimalAmount(value: unknown, canonical: boolean): value is string {
  return (
    typeof value === 'string' &&
    (canonical ? /^\d{1,14}\.\d{2}$/u : /^\d{1,14}(?:\.\d{1,2})?$/u).test(value)
  );
}
function displayAmount(value: unknown, sources: readonly string[]): boolean {
  if (
    !record(value) ||
    !exact(value, ['state', 'amount', 'sourceType', 'sourceId'])
  )
    return false;
  if (value.state === 'UNRECORDED')
    return (
      value.amount === null &&
      value.sourceType === null &&
      value.sourceId === null
    );
  return (
    typeof value.sourceType === 'string' &&
    sources.includes(value.sourceType) &&
    uuidV4(value.sourceId) &&
    (value.state === 'PENDING'
      ? value.amount === null
      : value.state === 'KNOWN' && decimalAmount(value.amount, true))
  );
}
function displaySummary(
  value: unknown,
  external = false,
): value is CaseDisplaySummary {
  return (
    record(value) &&
    exactWithOptional(
      value,
      [
        'customerName',
        'rightsHolderName',
        'source',
        'defendants',
        'lawyers',
        'court',
        'courtCaseNo',
        'claimAmount',
        'judgmentAmount',
        'closureAmount',
      ],
      ['disclosureLegalPerson'],
    ) &&
    nonempty(value.customerName) &&
    nonempty(value.rightsHolderName) &&
    record(value.source) &&
    exact(value.source, ['platform', 'shopName', 'shopExternalId']) &&
    (external
      ? value.source.platform === null ||
        validLeadPlatform(value.source.platform)
      : [
          'TAOBAO',
          'TMALL',
          'PINDUODUO',
          'JD',
          'DOUYIN',
          'ALIBABA_1688',
          'XIAOHONGSHU',
          'KUAISHOU',
          'XIANYU',
          'WECHAT',
          'MEITUAN',
          'DIANPING',
          'MAP',
          'OTHER',
        ].includes(String(value.source.platform))) &&
    (external
      ? value.source.shopName === null || nonempty(value.source.shopName)
      : nonempty(value.source.shopName)) &&
    (value.source.shopExternalId === null ||
      nonempty(value.source.shopExternalId)) &&
    Array.isArray(value.defendants) &&
    value.defendants.every((item) => named(item, 'name')) &&
    (value.disclosureLegalPerson === undefined ||
      value.disclosureLegalPerson === null ||
      nonempty(value.disclosureLegalPerson)) &&
    Array.isArray(value.lawyers) &&
    value.lawyers.every(
      (item) =>
        record(item) &&
        exact(item, ['id', 'fullName']) &&
        nonempty(item.id) &&
        nonempty(item.fullName),
    ) &&
    (value.court === null || named(value.court, 'name')) &&
    (value.courtCaseNo === null || nonempty(value.courtCaseNo)) &&
    displayAmount(value.claimAmount, [
      'COMPLAINT_CONFIRMATION',
      'COMPLAINT_SUBMISSION',
      'FILING_SUBMISSION',
    ]) &&
    displayAmount(value.judgmentAmount, [
      'FIRST_INSTANCE_JUDGMENT',
      'SECOND_INSTANCE_RESULT',
      'FIRST_INSTANCE_JUDGMENT_RECORD_CORRECTION',
    ]) &&
    displayAmount(value.closureAmount, [
      'CASE_CLOSURE_VERSION',
      'CASE_CLOSURE_RECORD_CORRECTION',
    ])
  );
}
function archiveType(value: unknown): value is CaseArchiveType {
  return [
    'VOIDED',
    'SETTLEMENT',
    'MEDIATION',
    'JUDGMENT_PERFORMED',
    'EXECUTION_COLLECTED',
    'EXECUTION_CLOSED',
  ].includes(String(value));
}
// Older services may omit new capabilities. Absence never grants permission.
function closureCommandCapabilities(value: Record<string, unknown>): boolean {
  return (
    (value.canEarlyClose === undefined ||
      typeof value.canEarlyClose === 'boolean') &&
    (value.canReadClosurePaymentHistory === undefined ||
      typeof value.canReadClosurePaymentHistory === 'boolean') &&
    (value.canReadClosurePaymentHistory !== true ||
      value.stage === 'WAITING_ARCHIVE' ||
      value.stage === 'ARCHIVED') &&
    (value.canSupplementPaymentProof === undefined ||
      typeof value.canSupplementPaymentProof === 'boolean') &&
    (value.canSupplementPaymentProof !== true ||
      value.stage === 'WAITING_ARCHIVE' ||
      value.stage === 'ARCHIVED') &&
    (value.canUpdateClosureSettlement === undefined ||
      typeof value.canUpdateClosureSettlement === 'boolean') &&
    (value.canEarlyClose !== true ||
      (value.stage !== 'WAITING_ARCHIVE' && value.stage !== 'ARCHIVED')) &&
    (value.canUpdateClosureSettlement !== true ||
      value.stage === 'WAITING_ARCHIVE')
  );
}
function archiveCapabilities(value: Record<string, unknown>): boolean {
  return (
    typeof value.canArchive === 'boolean' &&
    typeof value.canCorrectArchive === 'boolean' &&
    (!value.canArchive || value.stage === 'WAITING_ARCHIVE') &&
    (!value.canCorrectArchive || value.stage === 'ARCHIVED') &&
    (value.stage !== 'ARCHIVED' ||
      (value.canRecordClosure === false && value.canCorrectClosure === false))
  );
}
function archiveVersion(
  value: unknown,
  internal: boolean,
): value is CaseArchiveVersion | LawyerCaseArchiveVersion {
  return (
    record(value) &&
    exact(value, [
      'id',
      'kind',
      'priorVersionId',
      'closureVersionId',
      'fromVersion',
      'toVersion',
      'archiveAt',
      'archiveType',
      'archiveReason',
      'archiveNote',
      'recordedAt',
      ...(internal ? ['correctionReason', 'recordedByUserId'] : []),
    ]) &&
    uuidV4(value.id) &&
    uuidV4(value.closureVersionId) &&
    Number.isSafeInteger(value.fromVersion) &&
    Number(value.fromVersion) >= 1 &&
    Number.isSafeInteger(value.toVersion) &&
    value.toVersion === Number(value.fromVersion) + 1 &&
    (value.kind === 'ARCHIVE'
      ? value.priorVersionId === null &&
        (!internal || value.correctionReason === null)
      : value.kind === 'CORRECT' &&
        uuidV4(value.priorVersionId) &&
        (!internal ||
          (nonempty(value.correctionReason) &&
            value.correctionReason.length <= 500))) &&
    businessDate(value.archiveAt) &&
    archiveType(value.archiveType) &&
    finishText(value.archiveReason) &&
    (value.archiveNote === null ||
      (typeof value.archiveNote === 'string' &&
        value.archiveNote.length <= 2000)) &&
    utcTimestamp(value.recordedAt) &&
    (!internal || uuidV4(value.recordedByUserId))
  );
}
function closureTerminalVersion(value: Record<string, unknown>): unknown {
  if (
    record(value.archive) &&
    Array.isArray(value.archive.history) &&
    record(value.archive.history[0])
  )
    return value.archive.history[0].fromVersion;
  return value.version;
}
function archiveMatches(
  value: Record<string, unknown>,
  internal: boolean,
): boolean {
  const archive = value.archive;
  const early = value.earlyArchive;
  if (early !== undefined && early !== null) {
    return (
      archive === null &&
      value.stage === 'ARCHIVED' &&
      value.canArchive === false &&
      value.canCorrectArchive === false &&
      record(early) &&
      exact(early, [
        'id',
        'fromStage',
        'fromVersion',
        'toVersion',
        'archiveAt',
        'reason',
        'recordedAt',
        ...(internal ? ['recordedByUserId'] : []),
      ]) &&
      uuidV4(early.id) &&
      validStage(early.fromStage) &&
      early.fromStage !== 'ARCHIVED' &&
      Number.isSafeInteger(early.fromVersion) &&
      Number(early.fromVersion) >= 1 &&
      early.toVersion === Number(early.fromVersion) + 1 &&
      early.toVersion === value.version &&
      businessDate(early.archiveAt) &&
      nonempty(early.reason) &&
      utcTimestamp(early.recordedAt) &&
      (!internal || uuidV4(early.recordedByUserId))
    );
  }
  const directArchived =
    record(value.origin) &&
    value.origin.kind === 'EXTERNAL_ENTRY' &&
    value.origin.initialStage === 'ARCHIVED' &&
    value.version === 1;
  if (archive === null)
    return (
      (value.stage !== 'ARCHIVED' || directArchived) &&
      (!directArchived ||
        (value.closure === null &&
          value.executionFinish === null &&
          value.canArchive === false)) &&
      value.canCorrectArchive === false &&
      (!value.canArchive ||
        (record(value.closure) &&
          record(value.closure.current) &&
          value.closure.current.toVersion === value.version))
    );
  if (early !== undefined && early !== null) return false;
  if (
    value.stage !== 'ARCHIVED' ||
    value.canArchive !== false ||
    !record(archive) ||
    !exact(archive, [
      'id',
      'closureId',
      'closureVersionId',
      'current',
      'history',
    ]) ||
    !uuidV4(archive.id) ||
    !uuidV4(archive.closureId) ||
    !uuidV4(archive.closureVersionId) ||
    !record(value.closure) ||
    archive.closureId !== value.closure.id ||
    !record(value.closure.current) ||
    archive.closureVersionId !== value.closure.current.id ||
    !archiveVersion(archive.current, internal) ||
    !Array.isArray(archive.history) ||
    archive.history.length === 0 ||
    !archive.history.every((entry) => archiveVersion(entry, internal))
  )
    return false;
  const history = archive.history as Array<
    CaseArchiveVersion | LawyerCaseArchiveVersion
  >;
  const last = history[history.length - 1]!;
  const current: unknown = archive.current;
  return (
    record(current) &&
    new Set(history.map((entry) => entry.id)).size === history.length &&
    last.toVersion === value.version &&
    history[0]!.fromVersion === value.closure.current.toVersion &&
    Object.entries(last).every(([key, field]) => current[key] === field) &&
    history.every(
      (entry, index) =>
        entry.closureVersionId === archive.closureVersionId &&
        (index === 0
          ? entry.kind === 'ARCHIVE'
          : entry.kind === 'CORRECT' &&
            entry.priorVersionId === history[index - 1]!.id &&
            entry.fromVersion === history[index - 1]!.toVersion),
    )
  );
}
function closureVersion(
  value: unknown,
  internal: boolean,
  directStart = false,
): value is CaseClosureVersion | LawyerCaseClosureVersion {
  if (
    !record(value) ||
    !exact(value, [
      'id',
      'kind',
      'priorVersionId',
      'finishId',
      'fromVersion',
      'toVersion',
      'closeAt',
      'closeAmountState',
      'closeAmt',
      'note',
      'recordedAt',
      'files',
      ...(internal ? ['correctionReason', 'recordedByUserId'] : []),
    ])
  )
    return false;
  return (
    uuidV4(value.id) &&
    (uuidV4(value.finishId) || (directStart && value.finishId === null)) &&
    Number.isSafeInteger(value.fromVersion) &&
    Number(value.fromVersion) >= 1 &&
    Number.isSafeInteger(value.toVersion) &&
    value.toVersion === Number(value.fromVersion) + 1 &&
    (value.kind === 'REGISTER'
      ? value.priorVersionId === null &&
        (!internal || value.correctionReason === null)
      : value.kind === 'CORRECT' &&
        uuidV4(value.priorVersionId) &&
        (!internal ||
          value.correctionReason === null ||
          (nonempty(value.correctionReason) &&
            value.correctionReason.length <= 500))) &&
    (value.closeAt === null || businessDate(value.closeAt)) &&
    (value.closeAmountState === 'PENDING'
      ? value.closeAmt === null
      : value.closeAmountState === 'KNOWN' &&
        decimalAmount(value.closeAmt, true)) &&
    (value.note === null || finishText(value.note)) &&
    utcTimestamp(value.recordedAt) &&
    (!internal || uuidV4(value.recordedByUserId)) &&
    Array.isArray(value.files) &&
    value.files.length <= 10 &&
    value.files.every(
      (file) =>
        caseFile(file) &&
        uuidV4(file.materialId) &&
        uuidV4(file.contentVersionId),
    ) &&
    new Set(value.files.map((file) => (file as CaseFile).materialId)).size ===
      value.files.length &&
    new Set(value.files.map((file) => (file as CaseFile).contentVersionId))
      .size === value.files.length
  );
}
function sameClosureVersion(
  left: CaseClosureVersion | LawyerCaseClosureVersion,
  right: CaseClosureVersion | LawyerCaseClosureVersion,
  effectiveProjection = false,
): boolean {
  const rightValue: unknown = right;
  if (!record(rightValue)) return false;
  return Object.entries(left).every(([key, value]) =>
    effectiveProjection &&
    ['closeAt', 'closeAmountState', 'closeAmt', 'note', 'files'].includes(key)
      ? true
      : key === 'files'
        ? left.files.length === right.files.length &&
          left.files.every((file, i) => {
            const other = right.files[i];
            return (
              other !== undefined &&
              file.materialId === other.materialId &&
              file.contentVersionId === other.contentVersionId &&
              file.originalFilename === other.originalFilename &&
              file.mimeType === other.mimeType
            );
          })
        : rightValue[key] === value,
  );
}
function closureMatches(
  value: unknown,
  finish: unknown,
  stage: unknown,
  version: unknown,
  canRecord: unknown,
  canCorrect: unknown,
  internal: boolean,
  directStart = false,
  directFinish = false,
  recordEdits?: unknown,
  earlyClosure?: {
    id: string;
    fromStage: CaseStage;
    fromVersion: number;
    toVersion: number;
  } | null,
): boolean {
  if (value === null)
    return (
      !earlyClosure &&
      canCorrect === false &&
      (canRecord !== true ||
        ((stage === 'WAITING_ARCHIVE' || stage === 'EXECUTING') &&
          (executionFinish(finish, directFinish) ||
            (directStart && finish === null))))
    );
  if (
    stage !== 'WAITING_ARCHIVE' ||
    canRecord !== false ||
    !(
      executionFinish(finish, directFinish) ||
      ((directStart || !!earlyClosure) && finish === null)
    ) ||
    !record(value) ||
    !exact(value, ['id', 'finishId', 'current', 'history']) ||
    !uuidV4(value.id) ||
    value.finishId !== (record(finish) ? finish.id : null) ||
    !closureVersion(
      value.current,
      internal,
      (directStart || !!earlyClosure) && finish === null,
    ) ||
    !Array.isArray(value.history) ||
    value.history.length === 0 ||
    !value.history.every((entry) =>
      closureVersion(
        entry,
        internal,
        (directStart || !!earlyClosure) && finish === null,
      ),
    )
  )
    return false;
  const history = value.history as Array<
    CaseClosureVersion | LawyerCaseClosureVersion
  >;
  const last = history[history.length - 1]!;
  return (
    new Set(history.map((entry) => entry.id)).size === history.length &&
    (!earlyClosure ||
      (finish === null &&
        value.finishId === null &&
        history[0]!.fromVersion === earlyClosure.toVersion)) &&
    last.toVersion === version &&
    sameClosureVersion(
      value.current,
      last,
      !internal || closureHasRecordProjection(value, recordEdits),
    ) &&
    history.every(
      (entry, index) =>
        entry.finishId === (record(finish) ? finish.id : null) &&
        (index === 0
          ? entry.kind === 'REGISTER'
          : entry.kind === 'CORRECT' &&
            entry.priorVersionId === history[index - 1]!.id &&
            entry.fromVersion === history[index - 1]!.toVersion),
    )
  );
}
function caseFile(value: unknown): value is CaseFile {
  return (
    record(value) &&
    exact(value, [
      'materialId',
      'contentVersionId',
      'originalFilename',
      'mimeType',
    ]) &&
    ['materialId', 'contentVersionId', 'originalFilename', 'mimeType'].every(
      (key) => nonempty(value[key]),
    )
  );
}
function executionMailing(
  value: unknown,
  directStart = false,
): value is ExecutionMailing {
  if (!record(value)) return false;
  // 只校验必要字段：备注与凭证都是后加的选填项，不再比对键集，
  // 避免新增字段时把合法详情判为无效。
  const files = Array.isArray(value.files) ? value.files : [];
  const remarkOk =
    value.remark === undefined ||
    value.remark === null ||
    typeof value.remark === 'string';
  return (
    remarkOk &&
    uuidV4(value.id) &&
    (uuidV4(value.confirmationId) ||
      (directStart && value.confirmationId === null)) &&
    businessDate(value.mailedAt) &&
    typeof value.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.recordedAt)) &&
    Array.isArray(value.files) &&
    files.length <= 10 &&
    files.every(caseFile) &&
    new Set(files.map((file) => (file as CaseFile).contentVersionId)).size ===
      files.length
  );
}
function executionFiling(
  value: unknown,
  directStart = false,
): value is ExecutionFiling {
  return (
    record(value) &&
    exact(value, ['id', 'mailingId', 'submittedAt', 'recordedAt', 'files']) &&
    uuidV4(value.id) &&
    (uuidV4(value.mailingId) || (directStart && value.mailingId === null)) &&
    businessDate(value.submittedAt) &&
    typeof value.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.recordedAt)) &&
    Array.isArray(value.files) &&
    // 直接进入执行时补登的立案记录没有邮寄与文书，允许为空。
    (directStart ? value.files.length >= 0 : value.files.length >= 1) &&
    value.files.length <= 10 &&
    value.files.every(caseFile) &&
    new Set(value.files.map((file) => (file as CaseFile).contentVersionId))
      .size === value.files.length
  );
}
function finishText(value: unknown): value is string {
  return nonempty(value) && value.length <= 2000;
}
function utcTimestamp(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/u.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 19) === value.slice(0, 19)
  );
}
function executionFinish(
  value: unknown,
  directStart = false,
): value is ExecutionFinish {
  return (
    record(value) &&
    exact(value, [
      'id',
      'filingId',
      'finishedAt',
      'reason',
      'basisNote',
      'recordedAt',
      'files',
    ]) &&
    uuidV4(value.id) &&
    (uuidV4(value.filingId) || (directStart && value.filingId === null)) &&
    businessDate(value.finishedAt) &&
    finishText(value.reason) &&
    (value.basisNote === null || finishText(value.basisNote)) &&
    utcTimestamp(value.recordedAt) &&
    Array.isArray(value.files) &&
    value.files.length <= 10 &&
    value.files.every(
      (file) =>
        caseFile(file) &&
        uuidV4(file.materialId) &&
        uuidV4(file.contentVersionId),
    ) &&
    new Set(value.files.map((file) => (file as CaseFile).contentVersionId))
      .size === value.files.length &&
    (value.basisNote !== null || value.files.length > 0)
  );
}
function executionFinishMatches(
  finish: unknown,
  filing: unknown,
  stage: unknown,
  canFinish: unknown,
  directExecuting = false,
  directWaitingArchive = false,
  directArchived = false,
): boolean {
  if (finish === null)
    return (
      (stage !== 'WAITING_ARCHIVE' || directWaitingArchive) &&
      (stage !== 'ARCHIVED' || directArchived || directWaitingArchive) &&
      (canFinish !== true ||
        (stage === 'EXECUTING' &&
          (executionFiling(filing, directExecuting) ||
            (directExecuting && filing === null))))
    );
  return (
    executionFinish(finish, directExecuting && filing === null) &&
    (executionFiling(filing, directExecuting) ||
      (directExecuting && filing === null)) &&
    finish.filingId === (record(filing) ? filing.id : null) &&
    // 执行更新只登记字段，强制执行中允许继续覆盖更新（canFinishExecution 可为 true/false）；
    // 待归档/已归档阶段不再允许执行更新。
    (stage === 'EXECUTING'
      ? typeof canFinish === 'boolean'
      : (stage === 'WAITING_ARCHIVE' || stage === 'ARCHIVED') &&
        canFinish === false)
  );
}
function executionFactsMatch(
  mailing: unknown,
  filing: unknown,
  confirmation: unknown,
  directStamp = false,
  directFiling = false,
  directExecuting = false,
  // 历史回填案件没有邮寄/确认过程记录，允许执行立案直接挂无邮寄来源。
  historicalBackfill = false,
): boolean {
  if (
    mailing !== null &&
    (!executionMailing(mailing, directStamp && confirmation === null) ||
      mailing.confirmationId !==
        (record(confirmation) ? confirmation.id : null) ||
      (confirmation === null && !directStamp))
  ) {
    return false;
  }
  if (
    filing !== null &&
    (!executionFiling(
      filing,
      (directFiling || directExecuting || historicalBackfill) &&
        mailing === null,
    ) ||
      filing.mailingId !== (record(mailing) ? mailing.id : null) ||
      (mailing === null &&
        !directFiling &&
        !directExecuting &&
        !historicalBackfill))
  ) {
    return false;
  }
  return true;
}
function executionSubmissionFile(
  value: unknown,
): value is ExecutionSubmissionFile {
  return (
    record(value) &&
    exact(value, [
      'materialId',
      'contentVersionId',
      'originalFilename',
      'mimeType',
      'uploadedAt',
    ]) &&
    caseFile({
      materialId: value.materialId,
      contentVersionId: value.contentVersionId,
      originalFilename: value.originalFilename,
      mimeType: value.mimeType,
    }) &&
    typeof value.uploadedAt === 'string' &&
    !Number.isNaN(Date.parse(value.uploadedAt))
  );
}
function executionSubmissionSummary(
  value: unknown,
  directStart = false,
): value is ExecutionSubmissionSummary {
  return (
    record(value) &&
    exact(value, [
      'id',
      'trialRoundId',
      'judgmentNextStepId',
      'secondInstanceResultId',
      'priorSubmissionId',
      'changeReason',
      'fromVersion',
      'toVersion',
      'submittedAt',
      'files',
    ]) &&
    uuidV4(value.id) &&
    uuidV4(value.trialRoundId) &&
    (uuidV4(value.judgmentNextStepId) ||
      (directStart && value.judgmentNextStepId === null)) &&
    (value.secondInstanceResultId === null ||
      uuidV4(value.secondInstanceResultId)) &&
    (value.priorSubmissionId === null || uuidV4(value.priorSubmissionId)) &&
    (value.changeReason === null ||
      (typeof value.changeReason === 'string' &&
        value.changeReason.trim() === value.changeReason &&
        value.changeReason.length >= 1 &&
        value.changeReason.length <= 500)) &&
    Number.isInteger(value.fromVersion) &&
    Number(value.fromVersion) >= 1 &&
    Number.isInteger(value.toVersion) &&
    value.toVersion === Number(value.fromVersion) + 1 &&
    typeof value.submittedAt === 'string' &&
    !Number.isNaN(Date.parse(value.submittedAt)) &&
    Array.isArray(value.files) &&
    value.files.length >= 1 &&
    value.files.length <= 10 &&
    value.files.every(executionSubmissionFile) &&
    new Set(
      value.files.map(
        (file) => (file as ExecutionSubmissionFile).contentVersionId,
      ),
    ).size === value.files.length
  );
}
function executionSubmissionState(
  value: unknown,
  directStart = false,
): value is ExecutionSubmissionState {
  return (
    record(value) &&
    exact(value, ['current', 'submissions', 'availableFiles']) &&
    (value.current === null ||
      executionSubmissionSummary(value.current, directStart)) &&
    Array.isArray(value.submissions) &&
    value.submissions.every((item) =>
      executionSubmissionSummary(item, directStart),
    ) &&
    (value.current === null ||
      value.submissions.some(
        (submission) =>
          (submission as ExecutionSubmissionSummary).id ===
          (value.current as ExecutionSubmissionSummary).id,
      )) &&
    Array.isArray(value.availableFiles) &&
    value.availableFiles.every(executionSubmissionFile) &&
    new Set(
      value.availableFiles.map(
        (file) => (file as ExecutionSubmissionFile).contentVersionId,
      ),
    ).size === value.availableFiles.length
  );
}
function executionConfirmation(
  value: unknown,
  directStart = false,
  internal = true,
): value is
  ExecutionConfirmation | Omit<ExecutionConfirmation, 'confirmedByUserId'> {
  return (
    record(value) &&
    exact(
      value,
      internal
        ? ['id', 'submissionId', 'confirmedAt', 'confirmedByUserId', 'files']
        : ['id', 'submissionId', 'confirmedAt', 'files'],
    ) &&
    uuidV4(value.id) &&
    (uuidV4(value.submissionId) ||
      (directStart && value.submissionId === null)) &&
    typeof value.confirmedAt === 'string' &&
    !Number.isNaN(Date.parse(value.confirmedAt)) &&
    (!internal || nonempty(value.confirmedByUserId)) &&
    Array.isArray(value.files) &&
    value.files.length >= 1 &&
    value.files.length <= 10 &&
    value.files.every(executionSubmissionFile) &&
    (!directStart ||
      value.files.every(
        (file) =>
          record(file) &&
          uuidV4(file.materialId) &&
          uuidV4(file.contentVersionId),
      )) &&
    new Set(
      value.files.map(
        (file) => (file as ExecutionSubmissionFile).contentVersionId,
      ),
    ).size === value.files.length
  );
}
function executionConfirmationMatchesSubmission(
  confirmation: unknown,
  state: unknown,
  directStart = false,
  internal = true,
  // 直接进入执行（无判决下一步、无确认步骤）的案件：提交行的
  // judgmentNextStepId 合法为 null，确认后仍要能解析。
  directEntry = false,
): boolean {
  if (confirmation === null) return true;
  if (
    !executionConfirmation(confirmation, directStart, internal) ||
    !executionSubmissionState(state, directStart || directEntry)
  )
    return false;
  const current = state.current;
  if (
    confirmation.submissionId !== (current?.id ?? null) ||
    (current === null && !directStart)
  )
    return false;
  // A direct confirmation freezes the selected files. Later uploads may change
  // the available pool without changing the historical confirmation.
  if (current === null) return state.submissions.length === 0;
  const confirmedFiles = new Map<string, ExecutionSubmissionFile>(
    confirmation.files.map((file) => [file.contentVersionId, file]),
  );
  return (
    current.files.length === confirmedFiles.size &&
    current.files.every((file) => {
      const confirmedFile = confirmedFiles.get(file.contentVersionId);
      return (
        confirmedFile !== undefined &&
        confirmedFile.materialId === file.materialId &&
        confirmedFile.originalFilename === file.originalFilename &&
        confirmedFile.mimeType === file.mimeType &&
        confirmedFile.uploadedAt === file.uploadedAt
      );
    })
  );
}
function executionSourceMatches(
  value: Record<string, unknown>,
  internal: boolean,
): boolean {
  const early = value.earlyClosure;
  if (
    early !== undefined &&
    early !== null &&
    (!record(early) ||
      !exact(early, ['id', 'fromStage', 'fromVersion', 'toVersion']) ||
      !uuidV4(early.id) ||
      !validStage(early.fromStage) ||
      early.fromStage === 'WAITING_ARCHIVE' ||
      early.fromStage === 'ARCHIVED' ||
      !Number.isSafeInteger(early.fromVersion) ||
      Number(early.fromVersion) < 1 ||
      early.toVersion !== Number(early.fromVersion) + 1 ||
      value.executionFinish !== null ||
      (value.stage !== 'WAITING_ARCHIVE' && value.stage !== 'ARCHIVED'))
  )
    return false;
  const initialStage =
    record(value.origin) && value.origin.kind === 'EXTERNAL_ENTRY'
      ? value.origin.initialStage
      : null;
  const directDocument = initialStage === 'WAITING_EXECUTION_DOCUMENTS';
  const directSecond = initialStage === 'SECOND_INSTANCE';
  const directConfirmation = initialStage === 'WAITING_EXECUTION_CONFIRMATION';
  const directStamp = initialStage === 'WAITING_EXECUTION_STAMP';
  const directFiling = initialStage === 'WAITING_EXECUTION_FILING';
  const directExecuting = initialStage === 'EXECUTING';
  const directArchive = initialStage === 'WAITING_ARCHIVE';
  const directArchived =
    initialStage === 'ARCHIVED' &&
    value.stage === 'ARCHIVED' &&
    value.version === 1;
  if (
    early &&
    (directArchive || initialStage === 'ARCHIVED' || value.earlyArchive != null)
  )
    return false;
  if (
    !executionSubmissionState(
      value.executionSubmission,
      directDocument || directSecond,
    ) ||
    (value.canConfirmExecution === true &&
      value.executionSubmission.current === null &&
      !directConfirmation) ||
    (value.canMailExecution === true &&
      value.executionConfirmation === null &&
      !directStamp) ||
    (value.canSubmitExecutionFiling === true &&
      value.executionMailing === null &&
      !directFiling) ||
    !executionConfirmationMatchesSubmission(
      value.executionConfirmation,
      value.executionSubmission,
      directConfirmation,
      internal,
      directDocument || directSecond,
    ) ||
    !executionFactsMatch(
      value.executionMailing,
      value.executionFiling,
      value.executionConfirmation,
      directStamp,
      directFiling,
      directExecuting,
      record(value.origin) && value.origin.entryKind === 'HISTORICAL_BACKFILL',
    ) ||
    !executionFinishMatches(
      value.executionFinish,
      value.executionFiling,
      value.stage,
      value.canFinishExecution,
      directExecuting,
      directArchive || !!early,
      directArchived,
    ) ||
    !closureMatches(
      value.closure,
      value.executionFinish,
      value.stage === 'ARCHIVED' ? 'WAITING_ARCHIVE' : value.stage,
      closureTerminalVersion(value),
      value.canRecordClosure,
      value.canCorrectClosure,
      internal,
      directArchive && value.executionFinish === null,
      directExecuting && value.executionFiling === null,
      value.recordEdits,
      early as
        | {
            id: string;
            fromStage: CaseStage;
            fromVersion: number;
            toVersion: number;
          }
        | null
        | undefined,
    )
  )
    return false;
  const submission = value.executionSubmission;
  if (!record(submission) || !Array.isArray(submission.submissions))
    return false;
  return submission.submissions.every((item, index) => {
    if (!record(item) || item.judgmentNextStepId !== null) return true;
    if (!directDocument && !directSecond) return false;
    if (
      index === 0
        ? item.priorSubmissionId !== null
        : item.priorSubmissionId !==
          (record(submission.submissions[index - 1])
            ? submission.submissions[index - 1].id
            : null)
    )
      return false;
    const second = value.secondInstance;
    if (!record(second) || item.trialRoundId !== second.currentTrialRoundId)
      return false;
    return directDocument
      ? item.secondInstanceResultId === null &&
          record(value.judgmentNextStep) &&
          value.judgmentNextStep.current === null &&
          second.currentResult === null
      : record(second.currentResult) &&
          second.currentResult.id === item.secondInstanceResultId &&
          second.currentResult.choiceId === null;
  });
}
function validJudgmentFact(value: unknown, internal: boolean): boolean {
  if (!record(value)) return false;
  const required = [
    'id',
    'trialRoundId',
    'kind',
    'priorFactId',
    'judgmentReceivedAt',
    'judgmentAmountState',
    'judgmentAmount',
    'paidLitigationFeeState',
    'paidLitigationFee',
    'fromVersion',
    'toVersion',
    'recordedAt',
    'files',
  ];
  const optional = internal
    ? ['reason', 'recordedByUserId', 'refunds']
    : ['refunds'];
  return (
    exactWithOptional(value, required, optional) &&
    validRefundRows(value.refunds) &&
    uuidV4(value.id) &&
    uuidV4(value.trialRoundId) &&
    (value.kind === 'REGISTER' || value.kind === 'CORRECT') &&
    (value.priorFactId === null || uuidV4(value.priorFactId)) &&
    (value.kind === 'REGISTER'
      ? value.priorFactId === null
      : uuidV4(value.priorFactId)) &&
    businessDate(value.judgmentReceivedAt) &&
    (value.judgmentAmountState === 'KNOWN' ||
      value.judgmentAmountState === 'PENDING') &&
    (value.paidLitigationFeeState === 'KNOWN' ||
      value.paidLitigationFeeState === 'PENDING') &&
    (value.judgmentAmountState === 'KNOWN'
      ? typeof value.judgmentAmount === 'string' &&
        /^(0|[1-9]\d{0,13})\.\d{2}$/u.test(value.judgmentAmount)
      : value.judgmentAmount === null) &&
    (value.paidLitigationFeeState === 'KNOWN'
      ? typeof value.paidLitigationFee === 'string' &&
        /^(0|[1-9]\d{0,13})\.\d{2}$/u.test(value.paidLitigationFee)
      : value.paidLitigationFee === null) &&
    Number.isInteger(value.fromVersion) &&
    Number(value.fromVersion) >= 1 &&
    Number.isInteger(value.toVersion) &&
    Number(value.toVersion) === Number(value.fromVersion) + 1 &&
    typeof value.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.recordedAt)) &&
    (!('reason' in value) ||
      (internal &&
        (value.kind === 'REGISTER'
          ? value.reason === null
          : typeof value.reason === 'string' &&
            value.reason.trim().length > 0 &&
            value.reason.length <= 500))) &&
    (!('recordedByUserId' in value) ||
      (internal && uuidV4(value.recordedByUserId))) &&
    (value.kind !== 'CORRECT' ||
      !internal ||
      (internal &&
        typeof value.reason === 'string' &&
        value.reason.trim().length > 0 &&
        value.reason.length <= 500)) &&
    Array.isArray(value.files) &&
    value.files.length >= 1 &&
    value.files.length <= 10 &&
    value.files.every(caseFile)
  );
}
function validJudgment(value: unknown, internal: boolean): boolean {
  return (
    record(value) &&
    exact(value, ['current', 'history', 'availableFiles']) &&
    (value.current === null || validJudgmentFact(value.current, internal)) &&
    Array.isArray(value.history) &&
    value.history.every((fact) => validJudgmentFact(fact, internal)) &&
    Array.isArray(value.availableFiles) &&
    value.availableFiles.every(caseFile)
  );
}
function validNextStepChoice(value: unknown, internal: boolean): boolean {
  if (!record(value)) return false;
  const required = [
    'id',
    'trialRoundId',
    'judgmentId',
    'next',
    'plaintiffRightsHolderId',
    'plaintiffName',
    'defendants',
    'executionReadinessConfirmed',
    'fromVersion',
    'toVersion',
    'recordedAt',
  ];
  const optional = internal ? ['recordedByUserId'] : [];
  if (!exactWithOptional(value, required, optional)) return false;
  const defendants = value.defendants;
  const validDefendants =
    Array.isArray(defendants) &&
    defendants.every(
      (entry) =>
        record(entry) &&
        exact(entry, ['defendantId', 'nameSnapshot']) &&
        uuidV4(entry.defendantId) &&
        nonempty(entry.nameSnapshot) &&
        entry.nameSnapshot.trim() === entry.nameSnapshot,
    );
  if (
    !validDefendants ||
    new Set(
      (defendants as Array<{ defendantId: string }>).map(
        (entry) => entry.defendantId,
      ),
    ).size !== defendants.length
  )
    return false;
  const baseValid =
    uuidV4(value.id) &&
    uuidV4(value.trialRoundId) &&
    uuidV4(value.judgmentId) &&
    Number.isInteger(value.fromVersion) &&
    Number(value.fromVersion) >= 1 &&
    Number.isInteger(value.toVersion) &&
    Number(value.toVersion) === Number(value.fromVersion) + 1 &&
    typeof value.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.recordedAt)) &&
    (!('recordedByUserId' in value) || uuidV4(value.recordedByUserId));
  if (!baseValid) return false;
  const plaintiffValid =
    (value.plaintiffRightsHolderId === null && value.plaintiffName === null) ||
    (uuidV4(value.plaintiffRightsHolderId) &&
      nonempty(value.plaintiffName) &&
      value.plaintiffName.trim() === value.plaintiffName);
  return value.next === 'APPEAL'
    ? plaintiffValid &&
        (value.plaintiffRightsHolderId !== null || defendants.length > 0) &&
        value.executionReadinessConfirmed === false
    : value.next === 'EXECUTION' &&
        value.plaintiffRightsHolderId === null &&
        value.plaintiffName === null &&
        defendants.length === 0 &&
        value.executionReadinessConfirmed === true;
}
function validNextStepRevocation(value: unknown, internal: boolean): boolean {
  if (!record(value)) return false;
  const required = ['id', 'choiceId', 'fromVersion', 'toVersion', 'recordedAt'];
  const optional = internal ? ['reason', 'recordedByUserId'] : [];
  return (
    exactWithOptional(value, required, optional) &&
    uuidV4(value.id) &&
    uuidV4(value.choiceId) &&
    Number.isInteger(value.fromVersion) &&
    Number(value.fromVersion) >= 1 &&
    Number.isInteger(value.toVersion) &&
    Number(value.toVersion) === Number(value.fromVersion) + 1 &&
    typeof value.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.recordedAt)) &&
    (!('reason' in value) ||
      (typeof value.reason === 'string' &&
        value.reason.trim() === value.reason &&
        value.reason.length >= 1 &&
        value.reason.length <= 500)) &&
    (!('recordedByUserId' in value) || uuidV4(value.recordedByUserId))
  );
}
function validNextStep(value: unknown, internal: boolean): boolean {
  return (
    record(value) &&
    exact(value, ['current', 'history', 'revocations']) &&
    (value.current === null || validNextStepChoice(value.current, internal)) &&
    Array.isArray(value.history) &&
    value.history.every((choice) => validNextStepChoice(choice, internal)) &&
    Array.isArray(value.revocations) &&
    value.revocations.every((revocation) =>
      validNextStepRevocation(revocation, internal),
    )
  );
}
function validAcceptance(value: unknown, internal: boolean): boolean {
  if (value === null) return true;
  return (
    validAcceptanceHistory(value, internal) &&
    (!internal || (record(value) && uuidV4(value.recordedByUserId)))
  );
}
function courtCaseNoMatchesAcceptance(
  courtCaseNo: unknown,
  acceptance: unknown,
  origin?: unknown,
): boolean {
  if (acceptance === null) {
    if (record(origin) && origin.kind === 'EXTERNAL_ENTRY') {
      // 历史迁移案件的案号可落在案件级字段，而不在外录快照或受理记录
      if (record(origin.known) && origin.known.courtCaseNo != null)
        return courtCaseNo === origin.known.courtCaseNo;
      return (
        courtCaseNo === null ||
        (nonempty(courtCaseNo) &&
          courtCaseNo.trim() === courtCaseNo &&
          courtCaseNo.length <= 100)
      );
    }
    return courtCaseNo === null;
  }
  return record(acceptance) && courtCaseNo === acceptance.courtCaseNo;
}
function validAcceptanceMaterials(
  value: unknown,
): value is AcceptanceMaterials {
  if (
    !record(value) ||
    !exact(value, ['ACCEPTANCE_NOTICE', 'PAYMENT_LIST', 'SERVICE_DOCUMENT'])
  )
    return false;
  const seen = new Set<string>();
  for (const category of [
    'ACCEPTANCE_NOTICE',
    'PAYMENT_LIST',
    'SERVICE_DOCUMENT',
  ]) {
    const group = value[category];
    if (
      !record(group) ||
      !exact(group, ['available', 'frozen', 'later']) ||
      !Array.isArray(group.available) ||
      !Array.isArray(group.frozen) ||
      !Array.isArray(group.later)
    )
      return false;
    for (const files of [group.available, group.frozen, group.later]) {
      if (!files.every(caseFile)) return false;
      for (const file of files) {
        if (seen.has(file.contentVersionId)) return false;
        seen.add(file.contentVersionId);
      }
    }
  }
  return true;
}
function defendant(value: unknown): value is CaseDefendant {
  return (
    record(value) &&
    exact(value, [
      'id',
      'kind',
      'name',
      'idNo',
      'phone',
      'address',
      'legalRepresentative',
    ]) &&
    nonempty(value.id) &&
    (value.kind === 'PERSON' || value.kind === 'ORGANIZATION') &&
    nonempty(value.name) &&
    [value.idNo, value.phone, value.address, value.legalRepresentative].every(
      (field) => field === null || typeof field === 'string',
    )
  );
}
function validConsolidation(value: unknown): boolean {
  return (
    record(value) &&
    exact(value, [
      'isMain',
      'defendantKind',
      'defendantName',
      'defendantIdNo',
    ]) &&
    typeof value.isMain === 'boolean' &&
    typeof value.defendantKind === 'string' &&
    (value.defendantKind === 'PERSON' ||
      value.defendantKind === 'ORGANIZATION') &&
    nonempty(value.defendantName) &&
    typeof value.defendantIdNo === 'string'
  );
}
function lawyer(value: unknown): value is CaseLawyer {
  return (
    record(value) &&
    exact(value, [
      'id',
      'fullName',
      'lawFirm',
      'phone',
      'role',
      'assignedAt',
    ]) &&
    nonempty(value.id) &&
    nonempty(value.fullName) &&
    (value.lawFirm === null || nonempty(value.lawFirm)) &&
    (value.phone === null || typeof value.phone === 'string') &&
    value.role === 'PRIMARY' &&
    typeof value.assignedAt === 'string' &&
    !Number.isNaN(Date.parse(value.assignedAt))
  );
}
function exactWithOptional(
  value: Record<string, unknown>,
  required: string[],
  optional: string[],
): boolean {
  const keys = Object.keys(value);
  return (
    required.every((key) => key in value) &&
    keys.every((key) => required.includes(key) || optional.includes(key))
  );
}
function validHearingArrangement(value: unknown, internal: boolean): boolean {
  if (!record(value)) return false;
  const required = ['id', 'trialRoundId', 'hearingAt', 'source', 'recordedAt'];
  const optional = [
    'hearingPlace',
    'judgeName',
    ...(internal ? ['recordedByUserId'] : []),
  ];
  return (
    exactWithOptional(value, required, optional) &&
    optionalHearingDetails(value) &&
    uuidV4(value.id) &&
    uuidV4(value.trialRoundId) &&
    (value.hearingAt === null || businessDate(value.hearingAt)) &&
    (value.source === 'SCHEDULE' || value.source === 'CORRECTION') &&
    typeof value.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.recordedAt)) &&
    (!('recordedByUserId' in value) || uuidV4(value.recordedByUserId))
  );
}
function validHearingAdvance(value: unknown): boolean {
  return (
    record(value) &&
    exact(value, [
      'id',
      'trialRoundId',
      'arrangementId',
      'dueAt',
      'executedAt',
    ]) &&
    uuidV4(value.id) &&
    uuidV4(value.trialRoundId) &&
    uuidV4(value.arrangementId) &&
    typeof value.dueAt === 'string' &&
    !Number.isNaN(Date.parse(value.dueAt)) &&
    typeof value.executedAt === 'string' &&
    !Number.isNaN(Date.parse(value.executedAt))
  );
}
function validHearingCorrection(value: unknown, internal: boolean): boolean {
  if (!record(value)) return false;
  const required = [
    'id',
    'priorArrangementId',
    'priorAdvanceId',
    'newArrangementId',
    'resultStage',
    'recordedAt',
  ];
  const optional = internal ? ['recordedByUserId', 'reason'] : [];
  return (
    exactWithOptional(value, required, optional) &&
    uuidV4(value.id) &&
    uuidV4(value.priorArrangementId) &&
    uuidV4(value.priorAdvanceId) &&
    uuidV4(value.newArrangementId) &&
    (value.resultStage === 'WAITING_HEARING' ||
      value.resultStage === 'WAITING_JUDGMENT') &&
    typeof value.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.recordedAt)) &&
    (!('recordedByUserId' in value) || uuidV4(value.recordedByUserId)) &&
    (!('reason' in value) ||
      (typeof value.reason === 'string' &&
        value.reason.trim() === value.reason &&
        value.reason.length >= 1 &&
        value.reason.length <= 500))
  );
}
function validHearing(value: unknown, internal: boolean): boolean {
  return (
    record(value) &&
    exact(value, [
      'currentArrangement',
      'currentAdvance',
      'arrangements',
      'advances',
      'corrections',
    ]) &&
    (value.currentArrangement === null ||
      validHearingArrangement(value.currentArrangement, internal)) &&
    (value.currentAdvance === null ||
      validHearingAdvance(value.currentAdvance)) &&
    Array.isArray(value.arrangements) &&
    value.arrangements.every((item) =>
      validHearingArrangement(item, internal),
    ) &&
    Array.isArray(value.advances) &&
    value.advances.every(validHearingAdvance) &&
    Array.isArray(value.corrections) &&
    value.corrections.every((item) => validHearingCorrection(item, internal))
  );
}
function validLegacyCaseFacts(value: unknown): boolean {
  return (
    value == null ||
    (record(value) &&
      [
        value.mediationNo,
        value.notarizationNumber,
        value.executionNo,
        value.notarizationType,
        value.notarizationPlatform,
        value.notaryOffice,
        value.senderName,
        value.senderPhone,
        value.senderAddress,
        value.senderTracking,
        value.clueSource,
        value.clueCheckOpinion,
        value.clueCheckNote,
        value.clueNotes,
        value.forensicsCheckOpinion,
        value.forensicsCheckNote,
        value.forensicsCheckResult,
        value.forensicsCheckInfo,
        value.secondInstanceCourt,
        value.secondInstanceCaseNo,
        value.secondInstanceJudge,
        value.secondInstanceRemark,
        value.judgmentResult,
        value.secondJudgmentResult,
        value.judgmentRemark,
        value.closureMethod,
        value.closureRemark,
      ].every((text) => text == null || typeof text === 'string') &&
      [
        value.judgmentAmount,
        value.finalJudgmentAmount,
        value.closureAmount,
      ].every(
        (amount) =>
          amount == null ||
          (typeof amount === 'string' &&
            /^(0|[1-9]\d{0,15})(\.\d{1,2})?$/u.test(amount)),
      ) &&
      [
        value.hearingOn,
        value.executionOn,
        value.forensicsOpenOn,
        value.forensicsConfirmOn,
        value.forensicsApproveOn,
        value.clueFoundOn,
        value.cluePushOn,
        value.clueConfirmOn,
        value.clueApproveOn,
        value.cluePurchaseOn,
        value.pleadingsLawyerOn,
        value.secondInstanceAcceptedOn,
        value.secondInstanceHearingOn,
        value.judgmentDate,
        value.judgmentEffectiveOn,
        value.secondJudgmentDate,
        value.secondJudgmentEffectiveOn,
        value.closureDate,
      ].every((date) => date == null || businessDate(date)))
  );
}
export function validCaseDetail(
  value: unknown,
  id: string,
): value is CaseDetail {
  if (!record(value)) return false;
  // 历史回填（旧系统迁移）没有过程事实：判决版本链、记录编辑、邮寄确认都缺失，
  // 只校验字段合法性与阶段-事实一致性，不要求过程链完整。
  const historicalBackfill =
    record(value.origin) && value.origin.entryKind === 'HISTORICAL_BACKFILL';
  return (
    exactWithOptional(
      value,
      [
        'id',
        'businessNo',
        'stage',
        'createdAt',
        'version',
        'owner',
        'canMatch',
        'sourceLead',
        'sourceNotaryMatter',
        'courtCaseNo',
        'department',
        'customer',
        'rightsHolder',
        'certificate',
        'fees',
        'defendants',
        'lawyers',
        'matchedAt',
        'matchedOn',
        'canSubmitComplaint',
        'complaint',
        'canConfirmComplaint',
        'canMailComplaint',
        'canSubmitFiling',
        'canRegisterAcceptance',
        'canUploadAcceptanceMaterials',
        'canScheduleHearing',
        'canCorrectHearing',
        'canRegisterJudgment',
        'canCorrectJudgment',
        'canChooseJudgmentNextStep',
        'canRevokeJudgmentNextStep',
        'canSaveSecondInstance',
        'canRegisterSecondInstanceResult',
        'canRevokeSecondInstanceResult',
        'complaintConfirmation',
        'complaintMailing',
        'filingSubmission',
        'acceptance',
        'acceptanceMaterials',
        'hearing',
        'judgment',
        'judgmentNextStep',
        'acceptances',
        'secondInstance',
        'canSubmitExecution',
        'executionSubmission',
        'canConfirmExecution',
        'executionConfirmation',
        'canMailExecution',
        'canSubmitExecutionFiling',
        'canFinishExecution',
        'canRecordClosure',
        'canCorrectClosure',
        'canArchive',
        'canCorrectArchive',
        'executionMailing',
        'executionFiling',
        'executionFinish',
        'closure',
        'archive',
      ],
      [
        'judgeName',
        'courtName',
        'courtProvince',
        'legacyFacts',
        'legacyProducts',
        'legacyPayments',
        'disclosure',
        'canEarlyArchive',
        'canEarlyClose',
        'canUpdateClosureSettlement',
        'canSupplementPaymentProof',
        'canReadClosurePaymentHistory',
        'canConsolidate',
        'consolidation',
        'earlyArchive',
        'earlyClosure',
        'recordEdits',
        'origin',
        'canUploadDirectExecutionMaterials',
        'executionFilingFollowups',
        'disabledDefendants',
      ],
    ) &&
    validLegacyCaseFacts(value.legacyFacts) &&
    (value.legacyPayments === undefined ||
      (Array.isArray(value.legacyPayments) &&
        value.legacyPayments.every(
          (payment) =>
            record(payment) &&
            typeof payment.legacyPaymentId === 'string' &&
            typeof payment.amount === 'string' &&
            (payment.paidOn === null || typeof payment.paidOn === 'string') &&
            (payment.payer === null || typeof payment.payer === 'string') &&
            (payment.note === null || typeof payment.note === 'string') &&
            typeof payment.verified === 'boolean',
        ))) &&
    (value.legacyProducts === undefined ||
      (Array.isArray(value.legacyProducts) &&
        value.legacyProducts.every(
          (product) =>
            record(product) &&
            typeof product.legacyTortId === 'string' &&
            (product.title === null || typeof product.title === 'string') &&
            (product.url === null || typeof product.url === 'string') &&
            typeof product.quantity === 'string' &&
            typeof product.unitPrice === 'string' &&
            typeof product.commentCount === 'string' &&
            typeof product.estimatedAmount === 'string' &&
            [
              product.tortNotes,
              product.orderSpecs,
              product.orderAmount,
              product.orderExpress,
              product.orderTracking,
              product.orderStatus,
              product.exhibitNumber,
              product.exhibitShelf,
              product.exhibitOutbound,
              product.returnAmount,
              product.returnShipping,
            ].every(
              (opt) =>
                opt === undefined || opt === null || typeof opt === 'string',
            ),
        ))) &&
    (value.disabledDefendants === undefined ||
      (Array.isArray(value.disabledDefendants) &&
        value.disabledDefendants.every(
          (entry) =>
            record(entry) &&
            exact(entry, ['id', 'name', 'disabledAt']) &&
            typeof entry.id === 'string' &&
            typeof entry.name === 'string' &&
            typeof entry.disabledAt === 'string',
        ))) &&
    value.id === id &&
    summaryFields({
      id: value.id,
      businessNo: value.businessNo,
      stage: value.stage,
      createdAt: value.createdAt,
      version: value.version,
      owner: value.owner,
      canMatch: value.canMatch,
      canConsolidate: value.canConsolidate,
      canSubmitExecution: value.canSubmitExecution,
      canUploadDirectExecutionMaterials:
        value.canUploadDirectExecutionMaterials,
      canConfirmExecution: value.canConfirmExecution,
      canMailExecution: value.canMailExecution,
      canSubmitExecutionFiling: value.canSubmitExecutionFiling,
      canFinishExecution: value.canFinishExecution,
      canRecordClosure: value.canRecordClosure,
      canCorrectClosure: value.canCorrectClosure,
      canArchive: value.canArchive,
      canEarlyArchive: value.canEarlyArchive,
      canEarlyClose: value.canEarlyClose,
      canUpdateClosureSettlement: value.canUpdateClosureSettlement,
      canSupplementPaymentProof: value.canSupplementPaymentProof,
      canReadClosurePaymentHistory: value.canReadClosurePaymentHistory,
      canCorrectArchive: value.canCorrectArchive,
      canSubmitComplaint: value.canSubmitComplaint,
      canConfirmComplaint: value.canConfirmComplaint,
      canMailComplaint: value.canMailComplaint,
      canSubmitFiling: value.canSubmitFiling,
      canRegisterAcceptance: value.canRegisterAcceptance,
      canUploadAcceptanceMaterials: value.canUploadAcceptanceMaterials,
      canScheduleHearing: value.canScheduleHearing,
      canCorrectHearing: value.canCorrectHearing,
      canRegisterJudgment: value.canRegisterJudgment,
      canCorrectJudgment: value.canCorrectJudgment,
      canChooseJudgmentNextStep: value.canChooseJudgmentNextStep,
      canRevokeJudgmentNextStep: value.canRevokeJudgmentNextStep,
      canSaveSecondInstance: value.canSaveSecondInstance,
      canRegisterSecondInstanceResult: value.canRegisterSecondInstanceResult,
      canRevokeSecondInstanceResult: value.canRevokeSecondInstanceResult,
      origin: value.origin,
      sourceLead: value.sourceLead,
      sourceNotaryMatter: value.sourceNotaryMatter,
    }) &&
    courtCaseNoMatchesAcceptance(
      value.courtCaseNo,
      value.acceptance,
      value.origin,
    ) &&
    named(value.department, 'name') &&
    named(value.customer, 'name') &&
    named(value.rightsHolder, 'name') &&
    (value.origin === undefined || validOrigin(value.origin)) &&
    (value.origin?.kind === 'EXTERNAL_ENTRY'
      ? value.sourceLead === null &&
        value.sourceNotaryMatter === null &&
        value.certificate === null &&
        Array.isArray(value.fees) &&
        value.fees.length === 0
      : source(value.sourceLead) &&
        source(value.sourceNotaryMatter) &&
        record(value.certificate) &&
        exact(value.certificate, [
          'certificateNo',
          'certificateDate',
          'issuedAt',
          'needDisclose',
          'files',
          'disclosureFiles',
        ]) &&
        nonempty(value.certificate.certificateNo) &&
        typeof value.certificate.certificateDate === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/u.test(value.certificate.certificateDate) &&
        typeof value.certificate.issuedAt === 'string' &&
        !Number.isNaN(Date.parse(value.certificate.issuedAt)) &&
        typeof value.certificate.needDisclose === 'boolean' &&
        Array.isArray(value.certificate.files) &&
        value.certificate.files.every(caseFile) &&
        Array.isArray(value.certificate.disclosureFiles) &&
        value.certificate.disclosureFiles.every(caseFile)) &&
    Array.isArray(value.fees) &&
    value.fees.every(
      (fee) =>
        record(fee) &&
        exact(fee, ['category', 'state', 'amount', 'sourceType', 'sourceId']) &&
        ['NOTARY', 'SAMPLE', 'INVESTIGATION', 'DISCLOSURE'].includes(
          String(fee.category),
        ) &&
        (fee.state === 'KNOWN' || fee.state === 'PENDING') &&
        (fee.amount === null ||
          (typeof fee.amount === 'string' &&
            /^\d+\.\d{2}$/u.test(fee.amount))) &&
        (fee.state === 'KNOWN' ? fee.amount !== null : fee.amount === null) &&
        ['NOTARY_CERTIFICATE_FEE', 'NOTARY_MATTER_EVIDENCE'].includes(
          String(fee.sourceType),
        ) &&
        nonempty(fee.sourceId),
    ) &&
    Array.isArray(value.defendants) &&
    value.defendants.every(defendant) &&
    (value.consolidation === undefined ||
      value.consolidation === null ||
      validConsolidation(value.consolidation)) &&
    Array.isArray(value.lawyers) &&
    value.lawyers.every(lawyer) &&
    (value.matchedAt === null ||
      (typeof value.matchedAt === 'string' &&
        !Number.isNaN(Date.parse(value.matchedAt)))) &&
    (value.matchedOn === null || businessDate(value.matchedOn)) &&
    typeof value.canSubmitComplaint === 'boolean' &&
    typeof value.canConfirmComplaint === 'boolean' &&
    typeof value.canMailComplaint === 'boolean' &&
    typeof value.canSubmitFiling === 'boolean' &&
    typeof value.canRegisterAcceptance === 'boolean' &&
    typeof value.canUploadAcceptanceMaterials === 'boolean' &&
    typeof value.canRegisterJudgment === 'boolean' &&
    typeof value.canCorrectJudgment === 'boolean' &&
    typeof value.canChooseJudgmentNextStep === 'boolean' &&
    typeof value.canRevokeJudgmentNextStep === 'boolean' &&
    typeof value.canSaveSecondInstance === 'boolean' &&
    typeof value.canRegisterSecondInstanceResult === 'boolean' &&
    typeof value.canRevokeSecondInstanceResult === 'boolean' &&
    (value.complaint === null || validComplaint(value.complaint)) &&
    (value.complaintConfirmation === null ||
      validComplaintConfirmation(value.complaintConfirmation)) &&
    (value.complaintMailing === null ||
      validCaseComplaintMailing(value.complaintMailing)) &&
    (value.filingSubmission === null ||
      validCaseFilingSubmission(value.filingSubmission)) &&
    validAcceptance(value.acceptance, true) &&
    validAcceptanceMaterials(value.acceptanceMaterials) &&
    validHearing(value.hearing, true) &&
    (historicalBackfill || validJudgment(value.judgment, true)) &&
    validNextStep(value.judgmentNextStep, true) &&
    Array.isArray(value.acceptances) &&
    value.acceptances.every((item) => validAcceptanceHistory(item, true)) &&
    (historicalBackfill ||
      value.recordEdits === undefined ||
      validRecordEdits(
        value.recordEdits,
        value.defendants,
        value.acceptances,
        value.acceptance,
        value.secondInstance,
        value.judgmentNextStep,
        value.origin,
      )) &&
    (historicalBackfill || validSectionRecordTargets(value)) &&
    validSecondInstance(
      value.secondInstance,
      true,
      value.origin?.kind === 'EXTERNAL_ENTRY'
        ? value.origin.initialStage
        : null,
    ) &&
    typeof value.canSubmitExecution === 'boolean' &&
    (value.canUploadDirectExecutionMaterials === undefined ||
      typeof value.canUploadDirectExecutionMaterials === 'boolean') &&
    (value.canUploadDirectExecutionMaterials !== true ||
      (value.origin?.kind === 'EXTERNAL_ENTRY' &&
        value.origin.initialStage === 'WAITING_EXECUTION_CONFIRMATION' &&
        record(value.executionSubmission) &&
        value.executionSubmission.current === null &&
        value.executionConfirmation === null)) &&
    typeof value.canConfirmExecution === 'boolean' &&
    typeof value.canMailExecution === 'boolean' &&
    typeof value.canSubmitExecutionFiling === 'boolean' &&
    typeof value.canFinishExecution === 'boolean' &&
    typeof value.canRecordClosure === 'boolean' &&
    typeof value.canCorrectClosure === 'boolean' &&
    archiveCapabilities(value) &&
    closureCommandCapabilities(value) &&
    (value.canEarlyArchive === undefined ||
      typeof value.canEarlyArchive === 'boolean') &&
    (value.canEarlyArchive !== true || value.stage !== 'ARCHIVED') &&
    archiveMatches(value, true) &&
    (historicalBackfill ||
      executionSourceMatches(
        record(value.earlyArchive)
          ? {
              ...value,
              stage: value.earlyArchive.fromStage,
              version: value.earlyArchive.fromVersion,
            }
          : value,
        true,
      )) &&
    validExecutionFilingFollowups(value, true)
  );
}
function validRoundId(value: unknown): boolean {
  return value === null || uuidV4(value);
}
function validSecondInstanceRound(value: unknown): boolean {
  return (
    record(value) &&
    exact(value, ['id', 'sequence', 'sourceResultId', 'revokedAt']) &&
    uuidV4(value.id) &&
    Number.isInteger(value.sequence) &&
    Number(value.sequence) >= 1 &&
    (value.sourceResultId === null || uuidV4(value.sourceResultId)) &&
    (value.revokedAt === null ||
      (typeof value.revokedAt === 'string' &&
        !Number.isNaN(Date.parse(value.revokedAt))))
  );
}
function validSecondInstanceProgress(
  value: unknown,
  internal: boolean,
  externalRootRoundId: string | null = null,
): boolean {
  if (!record(value)) return false;
  const required = [
    'id',
    'trialRoundId',
    'choiceId',
    'priorProgressId',
    'hearingAt',
    'hearingPlace',
    'judgeName',
    'fromVersion',
    'toVersion',
    'recordedAt',
    'documentFiles',
    'serviceFiles',
  ];
  const optional = internal ? ['recordedByUserId'] : [];
  return (
    exactWithOptional(value, required, optional) &&
    uuidV4(value.id) &&
    uuidV4(value.trialRoundId) &&
    validRefundRows(value.refunds) &&
    (uuidV4(value.choiceId) ||
      (value.choiceId === null &&
        externalRootRoundId !== null &&
        value.trialRoundId === externalRootRoundId)) &&
    (value.priorProgressId === null || uuidV4(value.priorProgressId)) &&
    (value.hearingAt === null || businessDate(value.hearingAt)) &&
    (value.hearingPlace === null ||
      (typeof value.hearingPlace === 'string' &&
        value.hearingPlace === value.hearingPlace.trim() &&
        value.hearingPlace.length <= 500)) &&
    (value.judgeName === null ||
      (typeof value.judgeName === 'string' &&
        value.judgeName === value.judgeName.trim() &&
        value.judgeName.length <= 200)) &&
    Number.isInteger(value.fromVersion) &&
    Number(value.fromVersion) >= 1 &&
    Number.isInteger(value.toVersion) &&
    Number(value.toVersion) === Number(value.fromVersion) + 1 &&
    typeof value.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.recordedAt)) &&
    (!('recordedByUserId' in value) ||
      (internal && uuidV4(value.recordedByUserId))) &&
    Array.isArray(value.documentFiles) &&
    value.documentFiles.every(caseFile) &&
    Array.isArray(value.serviceFiles) &&
    value.serviceFiles.every(caseFile)
  );
}
function validRefundRows(rows: unknown): boolean {
  return (
    rows === undefined ||
    (Array.isArray(rows) &&
      rows.every(
        (row) =>
          record(row) &&
          exact(row, ['id', 'party', 'amount', 'status', 'description']) &&
          typeof row.id === 'string' &&
          (row.party === 'COURT' || row.party === 'DEFENDANT') &&
          typeof row.amount === 'string' &&
          typeof row.status === 'string' &&
          (row.description === null || typeof row.description === 'string'),
      ))
  );
}
function validSecondInstanceResult(
  value: unknown,
  internal: boolean,
  externalRootRoundId: string | null = null,
): boolean {
  if (!record(value)) return false;
  const required = [
    'id',
    'trialRoundId',
    'choiceId',
    'judgmentId',
    'progressId',
    'result',
    'resultReceivedAt',
    'judgmentAmountState',
    'judgmentAmount',
    'paidLitigationFeeState',
    'paidLitigationFee',
    'fromVersion',
    'toVersion',
    'recordedAt',
    'files',
    'childTrialRoundId',
    'revocationId',
  ];
  const optional = internal ? ['recordedByUserId', 'refunds'] : ['refunds'];
  const amountValid = (state: unknown, amount: unknown) =>
    state === 'PENDING'
      ? amount === null
      : state === 'KNOWN' &&
        typeof amount === 'string' &&
        /^(0|[1-9]\d{0,13})\.\d{2}$/u.test(amount);
  return (
    exactWithOptional(value, required, optional) &&
    uuidV4(value.id) &&
    uuidV4(value.trialRoundId) &&
    (uuidV4(value.choiceId) ||
      (value.choiceId === null &&
        externalRootRoundId !== null &&
        value.trialRoundId === externalRootRoundId)) &&
    (uuidV4(value.judgmentId) ||
      (value.judgmentId === null &&
        value.choiceId === null &&
        externalRootRoundId !== null &&
        value.trialRoundId === externalRootRoundId)) &&
    (value.progressId === null || uuidV4(value.progressId)) &&
    ['REMAND', 'CHANGE', 'AFFIRM'].includes(String(value.result)) &&
    businessDate(value.resultReceivedAt) &&
    (value.result === 'REMAND'
      ? value.judgmentAmountState === null && value.judgmentAmount === null
      : amountValid(value.judgmentAmountState, value.judgmentAmount)) &&
    amountValid(value.paidLitigationFeeState, value.paidLitigationFee) &&
    Number.isInteger(value.fromVersion) &&
    Number(value.fromVersion) >= 1 &&
    Number.isInteger(value.toVersion) &&
    Number(value.toVersion) === Number(value.fromVersion) + 1 &&
    typeof value.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.recordedAt)) &&
    (!('recordedByUserId' in value) ||
      (internal && uuidV4(value.recordedByUserId))) &&
    Array.isArray(value.files) &&
    value.files.length >= 1 &&
    value.files.every(caseFile) &&
    (value.childTrialRoundId === null || uuidV4(value.childTrialRoundId)) &&
    (value.revocationId === null || uuidV4(value.revocationId)) &&
    (value.result === 'REMAND'
      ? uuidV4(value.childTrialRoundId)
      : value.childTrialRoundId === null)
  );
}
function validSecondInstanceRevocation(
  value: unknown,
  internal: boolean,
): boolean {
  if (!record(value)) return false;
  const required = ['id', 'resultId', 'fromVersion', 'toVersion', 'recordedAt'];
  const optional = internal ? ['reason', 'recordedByUserId'] : [];
  return (
    exactWithOptional(value, required, optional) &&
    uuidV4(value.id) &&
    uuidV4(value.resultId) &&
    Number.isInteger(value.fromVersion) &&
    Number(value.fromVersion) >= 1 &&
    Number.isInteger(value.toVersion) &&
    Number(value.toVersion) === Number(value.fromVersion) + 1 &&
    typeof value.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.recordedAt)) &&
    (!('reason' in value) ||
      (internal &&
        typeof value.reason === 'string' &&
        value.reason.trim() === value.reason &&
        value.reason.length >= 1 &&
        value.reason.length <= 500)) &&
    (!('recordedByUserId' in value) ||
      (internal && uuidV4(value.recordedByUserId)))
  );
}
function validSecondInstance(
  value: unknown,
  internal: boolean,
  externalInitialStage: CaseStage | null = null,
): boolean {
  if (
    !record(value) ||
    !exactWithOptional(
      value,
      [
        'currentTrialRoundId',
        'currentProgress',
        'currentResult',
        'rounds',
        'progresses',
        'results',
        'revocations',
      ],
      ['acceptances'],
    )
  )
    return false;
  const externalRootRoundId =
    externalInitialStage === 'SECOND_INSTANCE' && Array.isArray(value.rounds)
      ? (value.rounds.find(
          (round) =>
            record(round) &&
            round.sequence === 1 &&
            round.sourceResultId === null &&
            uuidV4(round.id),
        )?.id ?? null)
      : null;
  return (
    validRoundId(value.currentTrialRoundId) &&
    (value.currentProgress === null ||
      validSecondInstanceProgress(
        value.currentProgress,
        internal,
        externalRootRoundId,
      )) &&
    (value.currentResult === null ||
      validSecondInstanceResult(
        value.currentResult,
        internal,
        externalRootRoundId,
      )) &&
    Array.isArray(value.rounds) &&
    value.rounds.every(validSecondInstanceRound) &&
    Array.isArray(value.progresses) &&
    value.progresses.every((item) =>
      validSecondInstanceProgress(item, internal, externalRootRoundId),
    ) &&
    Array.isArray(value.results) &&
    value.results.every((item) =>
      validSecondInstanceResult(item, internal, externalRootRoundId),
    ) &&
    Array.isArray(value.revocations) &&
    value.revocations.every((item) =>
      validSecondInstanceRevocation(item, internal),
    ) &&
    (!('acceptances' in value) ||
      (Array.isArray(value.acceptances) &&
        value.acceptances.every((item) =>
          validSecondInstanceAcceptanceProjection(item, externalRootRoundId),
        )))
  );
}
function validSecondInstanceAcceptanceProjection(
  value: unknown,
  externalRootRoundId: string | null = null,
): boolean {
  return (
    record(value) &&
    exact(value, [
      'choiceId',
      'trialRoundId',
      'acceptedAt',
      'courtCaseNo',
      'recordedAt',
    ]) &&
    (uuidV4(value.choiceId) ||
      (value.choiceId === null &&
        externalRootRoundId !== null &&
        value.trialRoundId === externalRootRoundId)) &&
    uuidV4(value.trialRoundId) &&
    (value.acceptedAt === null || businessDate(value.acceptedAt)) &&
    (value.courtCaseNo === null ||
      (typeof value.courtCaseNo === 'string' &&
        value.courtCaseNo.length > 0 &&
        value.courtCaseNo.trim() === value.courtCaseNo &&
        value.courtCaseNo.length <= 100)) &&
    typeof value.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.recordedAt))
  );
}
function validAcceptanceHistory(value: unknown, internal: boolean): boolean {
  if (!record(value)) return false;
  const required = [
    'id',
    'trialRoundId',
    'acceptedAt',
    'courtCaseNo',
    'court',
    'recordedAt',
    'files',
  ];
  const optional = ['paymentDueAt', ...(internal ? ['recordedByUserId'] : [])];
  return (
    exactWithOptional(value, required, optional) &&
    optionalPayment(value) &&
    uuidV4(value.id) &&
    uuidV4(value.trialRoundId) &&
    businessDate(value.acceptedAt) &&
    nonempty(value.courtCaseNo) &&
    value.courtCaseNo.trim() === value.courtCaseNo &&
    value.courtCaseNo.length <= 100 &&
    (value.court === null || validFilingCourt(value.court)) &&
    typeof value.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.recordedAt)) &&
    (!('recordedByUserId' in value) ||
      (internal && uuidV4(value.recordedByUserId))) &&
    Array.isArray(value.files) &&
    value.files.every(
      (file) =>
        record(file) &&
        exact(file, [
          'category',
          'materialId',
          'contentVersionId',
          'originalFilename',
          'mimeType',
        ]) &&
        file.category === 'ACCEPTANCE_NOTICE' &&
        caseFile({
          materialId: file.materialId,
          contentVersionId: file.contentVersionId,
          originalFilename: file.originalFilename,
          mimeType: file.mimeType,
        }),
    )
  );
}
const sectionRecordKinds = [
  'executionMailings',
  'executionFilings',
  'executionFinishes',
  'hearings',
  'judgments',
  'closures',
] as const;
type SectionRecordKind = (typeof sectionRecordKinds)[number];
const sectionRecordContracts = {
  executionMailings: {
    target: 'mailingId',
    revision: 'mailingRevision',
    date: 'mailedAt',
    route: 'execution-mailing-correction',
    fields: ['mailedAt', 'mailReceiptContentVersionIds'],
    files: 'mailReceiptContentVersionIds',
    // 凭证已改为选填备注，0 个凭证的登记也要能通过详情校验。
    minimum: 0,
    reason: 'reason',
    round: false,
  },
  executionFilings: {
    target: 'filingId',
    revision: 'filingRevision',
    date: 'submittedAt',
    route: 'execution-filing-correction',
    fields: ['submittedAt', 'executionFilingProofContentVersionIds'],
    files: 'executionFilingProofContentVersionIds',
    // 外部录入直进执行时补登的立案记录没有凭证；提交侧仍强制 1-10 份，
    // 因此这里放宽不会放过新登记。
    minimum: 0,
    reason: 'reason',
    round: false,
  },
  executionFinishes: {
    target: 'finishId',
    revision: 'finishRevision',
    date: 'finishedAt',
    route: 'execution-finish-correction',
    fields: ['finishedAt', 'reason', 'basisNote', 'basisContentVersionIds'],
    files: 'basisContentVersionIds',
    minimum: 0,
    reason: 'correctionReason',
    round: false,
  },
  hearings: {
    target: 'arrangementId',
    revision: 'hearingRevision',
    date: 'hearingAt',
    route: 'hearing-record-correction',
    fields: ['hearingAt'],
    files: null,
    minimum: 0,
    reason: 'reason',
    round: true,
  },
  judgments: {
    target: 'judgmentId',
    revision: 'judgmentRevision',
    date: 'judgmentReceivedAt',
    route: 'judgment-record-correction',
    fields: [
      'judgmentReceivedAt',
      'judgmentAmountState',
      'judgmentAmount',
      'paidLitigationFeeState',
      'paidLitigationFee',
      'judgmentContentVersionIds',
    ],
    files: 'judgmentContentVersionIds',
    minimum: 1,
    reason: 'reason',
    round: true,
  },
  closures: {
    target: 'closureId',
    revision: 'closureRevision',
    date: 'closeAt',
    route: 'closure-record-correction',
    fields: [
      'closeAt',
      'closeAmountState',
      'closeAmt',
      'note',
      'closeContentVersionIds',
    ],
    files: 'closeContentVersionIds',
    minimum: 0,
    reason: 'correctionReason',
    round: false,
  },
} as const;
function recordRevision(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}
function correctionText(value: unknown): value is string {
  return nonempty(value) && value.length <= 500;
}
function sectionAmount(
  state: unknown,
  amount: unknown,
  response: boolean,
): boolean {
  return state === 'PENDING'
    ? amount === null
    : state === 'KNOWN' &&
        typeof amount === 'string' &&
        (response
          ? /^(0|[1-9]\d{0,13})\.\d{2}$/u
          : /^(0|[1-9]\d{0,13})(\.\d{1,2})?$/u
        ).test(amount);
}
function sectionValues(
  value: Record<string, unknown>,
  kind: SectionRecordKind,
  response: boolean,
): boolean {
  const contract = sectionRecordContracts[kind];
  const date = value[contract.date];
  if (
    !((kind === 'hearings' || kind === 'closures') && date === null) &&
    !businessDate(date)
  )
    return false;
  // Hearing dates may be in the future; other command dates use Shanghai today.
  if (
    !response &&
    kind !== 'hearings' &&
    typeof date === 'string' &&
    date > todayShanghai()
  )
    return false;
  if (contract.files !== null) {
    const ids = value[contract.files];
    if (
      !Array.isArray(ids) ||
      !uniqueVersions(ids, contract.minimum, 10) ||
      new Set(ids.map((id: string) => id.toLowerCase())).size !== ids.length
    )
      return false;
    if (response) {
      const files = value.files;
      if (
        !Array.isArray(files) ||
        files.length !== ids.length ||
        !files.every(
          (file) =>
            caseFile(file) &&
            uuidV4(file.materialId) &&
            uuidV4(file.contentVersionId),
        ) ||
        new Set(
          files.map((file: CaseFile) => file.contentVersionId.toLowerCase()),
        ).size !== files.length ||
        !files.every((file: CaseFile) =>
          ids.some(
            (id: string) =>
              id.toLowerCase() === file.contentVersionId.toLowerCase(),
          ),
        )
      )
        return false;
    }
  }
  if (
    kind === 'executionFinishes' &&
    (!finishText(value.reason) ||
      (value.basisNote !== null && !finishText(value.basisNote)) ||
      (value.basisNote === null &&
        Array.isArray(value.basisContentVersionIds) &&
        value.basisContentVersionIds.length === 0))
  )
    return false;
  if (
    kind === 'judgments' &&
    (!sectionAmount(
      value.judgmentAmountState,
      value.judgmentAmount,
      response,
    ) ||
      !sectionAmount(
        value.paidLitigationFeeState,
        value.paidLitigationFee,
        response,
      ))
  )
    return false;
  if (
    kind === 'closures' &&
    (!sectionAmount(value.closeAmountState, value.closeAmt, response) ||
      (value.note !== null && !finishText(value.note)))
  )
    return false;
  if (kind === 'hearings' && !optionalHearingDetails(value)) return false;
  return true;
}
function sameSectionValue(left: unknown, right: unknown): boolean {
  if (Array.isArray(left) && Array.isArray(right))
    return (
      left.length === right.length &&
      left.every((entry, index) => sameSectionValue(entry, right[index]))
    );
  if (record(left) && record(right))
    return (
      Object.keys(left).length === Object.keys(right).length &&
      Object.keys(left).every(
        (key) => key in right && sameSectionValue(left[key], right[key]),
      )
    );
  return left === right;
}
function validSectionRecordEdits(value: Record<string, unknown>): boolean {
  if (sectionRecordKinds.every((kind) => !(kind in value))) return true;
  return sectionRecordKinds.every((kind) => {
    const entries = value[kind];
    if (!Array.isArray(entries)) return false;
    const contract = sectionRecordContracts[kind];
    const fields = [
      ...contract.fields,
      ...(contract.files === null ? [] : ['files']),
    ];
    const targets = new Set<string>();
    return entries.every((entry) => {
      if (
        !record(entry) ||
        !exact(entry, [
          contract.target,
          contract.revision,
          'canEdit',
          'original',
          'effective',
          'history',
          ...(contract.round ? ['trialRoundId'] : []),
        ])
      )
        return false;
      const detailKeys =
        kind === 'hearings' ? ['hearingPlace', 'judgeName'] : [];
      const valueKeys = (v: Record<string, unknown>) => [
        ...fields,
        ...detailKeys.filter((key) => key in v),
      ];
      const target = entry[contract.target];
      if (
        !uuidV4(target) ||
        targets.has(target.toLowerCase()) ||
        !recordRevision(entry[contract.revision]) ||
        typeof entry.canEdit !== 'boolean' ||
        (contract.round && !uuidV4(entry.trialRoundId)) ||
        !record(entry.original) ||
        !exact(entry.original, valueKeys(entry.original)) ||
        !sectionValues(entry.original, kind, true) ||
        !record(entry.effective) ||
        !exact(entry.effective, valueKeys(entry.effective)) ||
        !sectionValues(entry.effective, kind, true) ||
        !Array.isArray(entry.history)
      )
        return false;
      targets.add(target.toLowerCase());
      let prior: string | null = null;
      let revision = 0;
      let effective: Record<string, unknown> = entry.original;
      const ids = new Set<string>();
      for (const correction of entry.history) {
        if (
          !record(correction) ||
          !exact(correction, [
            ...valueKeys(correction),
            'id',
            'priorCorrectionId',
            'fromRevision',
            'toRevision',
            'correctionReason',
            'recordedAt',
            'recordedByUserId',
          ]) ||
          !uuidV4(correction.id) ||
          ids.has(correction.id.toLowerCase()) ||
          correction.priorCorrectionId !== prior ||
          correction.fromRevision !== revision ||
          correction.toRevision !== revision + 1 ||
          !recordRevision(correction.toRevision) ||
          !correctionText(correction.correctionReason) ||
          !utcTimestamp(correction.recordedAt) ||
          !uuidV4(correction.recordedByUserId) ||
          !sectionValues(correction, kind, true)
        )
          return false;
        prior = correction.id;
        ids.add(correction.id.toLowerCase());
        revision += 1;
        effective = correction;
      }
      const projected = entry.effective;
      return (
        entry[contract.revision] === revision &&
        [...fields, ...detailKeys].every((field) =>
          sameSectionValue(effective[field], projected[field]),
        )
      );
    });
  });
}

function sectionProjectionMatches(
  source: Record<string, unknown>,
  values: Record<string, unknown>,
  kind: SectionRecordKind,
): boolean {
  const contract = sectionRecordContracts[kind];
  return (
    [
      ...contract.fields,
      ...(kind === 'hearings' ? ['hearingPlace', 'judgeName'] : []),
    ]
      .filter((field) => field !== contract.files)
      .every((field) => sameSectionValue(source[field], values[field])) &&
    (contract.files === null || sameSectionValue(source.files, values.files))
  );
}
function closureHasRecordProjection(
  closure: Record<string, unknown>,
  edits: unknown,
): boolean {
  if (
    !record(edits) ||
    !validSectionRecordEdits(edits) ||
    !Array.isArray(edits.closures) ||
    !record(closure.current) ||
    !Array.isArray(closure.history)
  )
    return false;
  const last: unknown = closure.history.at(-1);
  return (
    record(last) &&
    edits.closures.some(
      (entry) =>
        record(entry) &&
        entry.closureId === closure.id &&
        record(entry.original) &&
        record(entry.effective) &&
        sectionProjectionMatches(last, entry.original, 'closures') &&
        sectionProjectionMatches(
          closure.current as Record<string, unknown>,
          entry.effective,
          'closures',
        ),
    )
  );
}
function validSectionRecordTargets(detail: Record<string, unknown>): boolean {
  const edits = detail.recordEdits;
  if (!record(edits) || !('executionMailings' in edits)) return true;
  if (!record(detail.hearing) || !record(detail.judgment)) return false;
  const roots = {
    executionMailings:
      detail.executionMailing === null ? [] : [detail.executionMailing],
    executionFilings:
      detail.executionFiling === null ? [] : [detail.executionFiling],
    executionFinishes:
      detail.executionFinish === null ? [] : [detail.executionFinish],
    hearings: detail.hearing.arrangements,
    judgments: detail.judgment.history,
    closures: detail.closure === null ? [] : [detail.closure],
  };
  return sectionRecordKinds.every((kind) => {
    const entries = edits[kind];
    const sources = roots[kind];
    if (
      !Array.isArray(entries) ||
      !Array.isArray(sources) ||
      entries.length !== sources.length
    )
      return false;
    const contract = sectionRecordContracts[kind];
    return entries.every((entry) => {
      if (!record(entry) || !record(entry.original) || !record(entry.effective))
        return false;
      const source: unknown = sources.find(
        (root) => record(root) && sameUuid(root.id, entry[contract.target]),
      );
      if (
        !record(source) ||
        (contract.round && !sameUuid(source.trialRoundId, entry.trialRoundId))
      )
        return false;
      if (kind === 'closures') return closureHasRecordProjection(source, edits);
      if (kind === 'hearings' || kind === 'judgments') {
        if (!sectionProjectionMatches(source, entry.original, kind))
          return false;
        const current = kind === 'hearings' ? detail.hearing : detail.judgment;
        if (!record(current)) return false;
        const projected =
          kind === 'hearings' ? current.currentArrangement : current.current;
        return (
          !record(projected) ||
          projected.id !== source.id ||
          sectionProjectionMatches(projected, entry.effective, kind)
        );
      }
      return sectionProjectionMatches(source, entry.effective, kind);
    });
  });
}

type SectionRecordInputs = {
  executionMailings: CorrectExecutionMailingRecordInput;
  executionFilings: CorrectExecutionFilingRecordInput;
  executionFinishes: CorrectExecutionFinishRecordInput;
  hearings: CorrectHearingRecordInput;
  judgments: CorrectJudgmentRecordInput;
  closures: CorrectClosureRecordInput;
};
type SectionRecordResults = {
  executionMailings: ExecutionMailingRecordCorrectionResult;
  executionFilings: ExecutionFilingRecordCorrectionResult;
  executionFinishes: ExecutionFinishRecordCorrectionResult;
  hearings: HearingRecordCorrectionResult;
  judgments: JudgmentRecordCorrectionResult;
  closures: ClosureRecordCorrectionResult;
};
async function submitSectionRecordCorrection<K extends SectionRecordKind>(
  id: string,
  raw: SectionRecordInputs[K],
  kind: K,
  options?: RequestOptions,
): Promise<SectionRecordResults[K]> {
  const input: unknown = raw;
  const contract = sectionRecordContracts[kind];
  const expectedRevision = `expected${contract.revision[0]!.toUpperCase()}${contract.revision.slice(1)}`;
  if (
    !uuidV4(id) ||
    !record(input) ||
    !exact(input, [
      contract.target,
      expectedRevision,
      'idempotencyKey',
      contract.reason,
      ...contract.fields,
      ...(kind === 'hearings' && record(input)
        ? ['hearingPlace', 'judgeName'].filter((key) => key in input)
        : []),
      ...(contract.round ? ['trialRoundId'] : []),
      ...(kind === 'closures' ? ['expectedClosureVersionId'] : []),
    ]) ||
    !uuidV4(input[contract.target]) ||
    !recordRevision(input[expectedRevision]) ||
    input[expectedRevision] === Number.MAX_SAFE_INTEGER ||
    !validIdempotencyKey(input.idempotencyKey) ||
    !correctionText(input[contract.reason]) ||
    (contract.round && !uuidV4(input.trialRoundId)) ||
    (kind === 'closures' && !uuidV4(input.expectedClosureVersionId)) ||
    !sectionValues(input, kind, false)
  )
    throw new ApiError('资料更正信息无效', 400, 'VALIDATION_ERROR');
  // Bind receipt checks to the exact submitted body even if the caller later edits its draft.
  const body = structuredClone(raw);
  const submitted: unknown = body;
  if (!record(submitted)) throw invalidResponse();
  const headers = new Headers(options?.headers);
  headers.set('Idempotency-Key', body.idempotencyKey);
  // Aborting transport leaves a sent command's outcome unknown; callers retain
  // the original actor/target/body/key for recovery. No session is cleared here.
  const response = await requestJson(
    `/cases/${encodeURIComponent(id)}/${contract.route}`,
    {
      ...options,
      method: 'POST',
      headers: Object.fromEntries(headers),
      body,
    },
  );
  if (
    !record(response) ||
    !exact(response, [
      'caseId',
      'correctionId',
      'recordedAt',
      contract.target,
      contract.revision,
      contract.date,
      ...(contract.round ? ['trialRoundId'] : []),
    ]) ||
    !sameUuid(response.caseId, id) ||
    !uuidV4(response.correctionId) ||
    !utcTimestamp(response.recordedAt) ||
    !sameUuid(response[contract.target], submitted[contract.target]) ||
    !recordRevision(response[contract.revision]) ||
    response[contract.revision] !== Number(submitted[expectedRevision]) + 1 ||
    response[contract.date] !== submitted[contract.date] ||
    (contract.round && !sameUuid(response.trialRoundId, submitted.trialRoundId))
  )
    throw invalidResponse();
  // The selected contract above validates every member of this exact result shape.
  return response as SectionRecordResults[K];
}
function sameUuid(left: unknown, right: unknown): boolean {
  return (
    uuidV4(left) && uuidV4(right) && left.toLowerCase() === right.toLowerCase()
  );
}
export function correctCaseExecutionMailingRecord(
  id: string,
  input: CorrectExecutionMailingRecordInput,
  options?: RequestOptions,
): Promise<ExecutionMailingRecordCorrectionResult> {
  return submitSectionRecordCorrection(id, input, 'executionMailings', options);
}
export function correctCaseExecutionFilingRecord(
  id: string,
  input: CorrectExecutionFilingRecordInput,
  options?: RequestOptions,
): Promise<ExecutionFilingRecordCorrectionResult> {
  return submitSectionRecordCorrection(id, input, 'executionFilings', options);
}
export function correctCaseExecutionFinishRecord(
  id: string,
  input: CorrectExecutionFinishRecordInput,
  options?: RequestOptions,
): Promise<ExecutionFinishRecordCorrectionResult> {
  return submitSectionRecordCorrection(id, input, 'executionFinishes', options);
}
export function correctCaseHearingRecord(
  id: string,
  input: CorrectHearingRecordInput,
  options?: RequestOptions,
): Promise<HearingRecordCorrectionResult> {
  return submitSectionRecordCorrection(id, input, 'hearings', options);
}
export function correctCaseJudgmentRecord(
  id: string,
  input: CorrectJudgmentRecordInput,
  options?: RequestOptions,
): Promise<JudgmentRecordCorrectionResult> {
  return submitSectionRecordCorrection(id, input, 'judgments', options);
}
export function correctCaseClosureRecord(
  id: string,
  input: CorrectClosureRecordInput,
  options?: RequestOptions,
): Promise<ClosureRecordCorrectionResult> {
  return submitSectionRecordCorrection(id, input, 'closures', options);
}

function validRecordEdits(
  value: unknown,
  defendants: unknown,
  acceptances: unknown,
  acceptance: unknown,
  secondInstance: unknown,
  judgmentNextStep: unknown,
  origin: unknown,
): value is CaseRecordEdits {
  if (
    !record(value) ||
    !exactWithOptional(
      value,
      [
        'canUpdateDefendantContact',
        'canCorrectAcceptance',
        'defendantContacts',
        'acceptanceCorrections',
      ],
      [
        'canSaveSecondInstanceAcceptance',
        'secondInstanceAcceptances',
        ...sectionRecordKinds,
      ],
    ) ||
    'canSaveSecondInstanceAcceptance' in value !==
      'secondInstanceAcceptances' in value ||
    typeof value.canUpdateDefendantContact !== 'boolean' ||
    typeof value.canCorrectAcceptance !== 'boolean' ||
    !Array.isArray(defendants) ||
    !Array.isArray(acceptances) ||
    !Array.isArray(value.defendantContacts) ||
    !Array.isArray(value.acceptanceCorrections) ||
    !validSectionRecordEdits(value)
  )
    return false;
  const defendantById = new Map<string, CaseDefendant>();
  for (const defendant of defendants) {
    if (!record(defendant) || !nonempty(defendant.id)) return false;
    defendantById.set(defendant.id, defendant as unknown as CaseDefendant);
  }
  if (
    value.defendantContacts.length !== defendantById.size ||
    value.acceptanceCorrections.length !== acceptances.length
  )
    return false;
  const seenDefendants = new Set<string>();
  for (const entry of value.defendantContacts) {
    if (
      !record(entry) ||
      !exact(entry, ['defendantId', 'contactRevision', 'history']) ||
      !uuidV4(entry.defendantId) ||
      !defendantById.has(entry.defendantId) ||
      seenDefendants.has(entry.defendantId) ||
      !Number.isInteger(entry.contactRevision) ||
      (entry.contactRevision as number) < 0 ||
      !Array.isArray(entry.history)
    )
      return false;
    seenDefendants.add(entry.defendantId);
    let revision = 0;
    let phone: string | null | undefined;
    let address: string | null | undefined;
    for (const edit of entry.history) {
      if (
        !record(edit) ||
        !exact(edit, [
          'id',
          'fromRevision',
          'toRevision',
          'beforePhone',
          'beforeAddress',
          'phone',
          'address',
          'recordedAt',
          'recordedByUserId',
        ]) ||
        !uuidV4(edit.id) ||
        edit.fromRevision !== revision ||
        edit.toRevision !== revision + 1 ||
        ![edit.beforePhone, edit.phone].every(
          (field) => field === null || typeof field === 'string',
        ) ||
        ![edit.beforeAddress, edit.address].every(
          (field) => field === null || typeof field === 'string',
        ) ||
        (revision > 0 &&
          (edit.beforePhone !== phone || edit.beforeAddress !== address)) ||
        typeof edit.recordedAt !== 'string' ||
        Number.isNaN(Date.parse(edit.recordedAt)) ||
        !uuidV4(edit.recordedByUserId)
      )
        return false;
      revision += 1;
      phone = edit.phone as string | null;
      address = edit.address as string | null;
    }
    const current = defendantById.get(entry.defendantId)!;
    if (
      revision !== entry.contactRevision ||
      (revision > 0 && (phone !== current.phone || address !== current.address))
    )
      return false;
  }
  const acceptanceById = new Map<string, CaseAcceptanceHistory>();
  for (const item of acceptances) {
    if (!record(item) || !nonempty(item.id) || !nonempty(item.trialRoundId))
      return false;
    acceptanceById.set(item.id, item as unknown as CaseAcceptanceHistory);
  }
  const seenAcceptances = new Set<string>();
  for (const entry of value.acceptanceCorrections) {
    if (
      !record(entry) ||
      !exact(entry, [
        'acceptanceId',
        'trialRoundId',
        'acceptanceRevision',
        'originalAcceptedAt',
        'originalCourtCaseNo',
        ...('originalPaymentDueAt' in entry ? ['originalPaymentDueAt'] : []),
        'history',
      ]) ||
      !uuidV4(entry.acceptanceId) ||
      !uuidV4(entry.trialRoundId) ||
      !acceptanceById.has(entry.acceptanceId) ||
      seenAcceptances.has(entry.acceptanceId) ||
      acceptanceById.get(entry.acceptanceId)?.trialRoundId !==
        entry.trialRoundId ||
      !Number.isInteger(entry.acceptanceRevision) ||
      (entry.acceptanceRevision as number) < 0 ||
      ('originalPaymentDueAt' in entry &&
        entry.originalPaymentDueAt !== null &&
        !businessDate(entry.originalPaymentDueAt)) ||
      !businessDate(entry.originalAcceptedAt) ||
      !nonempty(entry.originalCourtCaseNo) ||
      entry.originalCourtCaseNo.trim() !== entry.originalCourtCaseNo ||
      entry.originalCourtCaseNo.length > 100 ||
      !Array.isArray(entry.history)
    )
      return false;
    seenAcceptances.add(entry.acceptanceId);
    let revision = 0;
    let priorId: string | null = null;
    let acceptedAt = entry.originalAcceptedAt;
    let courtCaseNo = entry.originalCourtCaseNo;
    let paymentDueAt = entry.originalPaymentDueAt ?? null;
    for (const correction of entry.history) {
      if (
        !record(correction) ||
        !exact(correction, [
          'id',
          'priorCorrectionId',
          'fromRevision',
          'toRevision',
          'acceptedAt',
          ...('paymentDueAt' in correction ? ['paymentDueAt'] : []),
          'courtCaseNo',
          'reason',
          'recordedAt',
          'recordedByUserId',
        ]) ||
        !uuidV4(correction.id) ||
        correction.priorCorrectionId !== priorId ||
        correction.fromRevision !== revision ||
        correction.toRevision !== revision + 1 ||
        !optionalPayment(correction) ||
        !businessDate(correction.acceptedAt) ||
        !nonempty(correction.courtCaseNo) ||
        correction.courtCaseNo.trim() !== correction.courtCaseNo ||
        correction.courtCaseNo.length > 100 ||
        !nonempty(correction.reason) ||
        correction.reason.trim() !== correction.reason ||
        correction.reason.length > 500 ||
        typeof correction.recordedAt !== 'string' ||
        Number.isNaN(Date.parse(correction.recordedAt)) ||
        !uuidV4(correction.recordedByUserId)
      )
        return false;
      revision += 1;
      priorId = correction.id;
      acceptedAt = correction.acceptedAt;
      courtCaseNo = correction.courtCaseNo;
      paymentDueAt = correction.paymentDueAt ?? null;
    }
    const current = acceptanceById.get(entry.acceptanceId)!;
    if (
      revision !== entry.acceptanceRevision ||
      (current.paymentDueAt ?? null) !== paymentDueAt ||
      current.acceptedAt !== acceptedAt ||
      current.courtCaseNo !== courtCaseNo
    )
      return false;
  }
  const legacyValid =
    acceptance === null ||
    (record(acceptance) &&
      acceptanceById.get(String(acceptance.id))?.acceptedAt ===
        acceptance.acceptedAt &&
      acceptanceById.get(String(acceptance.id))?.courtCaseNo ===
        acceptance.courtCaseNo);
  if (!legacyValid) return false;
  if (!('canSaveSecondInstanceAcceptance' in value)) return true;
  return (
    typeof value.canSaveSecondInstanceAcceptance === 'boolean' &&
    Array.isArray(value.secondInstanceAcceptances) &&
    validSecondInstanceAcceptanceEdits(
      value.secondInstanceAcceptances,
      secondInstance,
      judgmentNextStep,
      origin,
    )
  );
}
function validSecondInstanceAcceptanceEdits(
  value: unknown,
  secondInstance: unknown,
  judgmentNextStep: unknown,
  origin: unknown,
): boolean {
  if (
    !Array.isArray(value) ||
    !record(secondInstance) ||
    !Array.isArray(secondInstance.acceptances) ||
    !record(judgmentNextStep) ||
    !Array.isArray(judgmentNextStep.history)
  )
    return false;
  const choices = [
    ...judgmentNextStep.history,
    ...(judgmentNextStep.current === null ? [] : [judgmentNextStep.current]),
  ];
  const appealChoices = new Map<string | null, string>();
  for (const choice of choices) {
    if (
      !record(choice) ||
      choice.next !== 'APPEAL' ||
      !uuidV4(choice.id) ||
      !uuidV4(choice.trialRoundId)
    )
      continue;
    appealChoices.set(choice.id, choice.trialRoundId);
  }
  if (
    record(origin) &&
    origin.kind === 'EXTERNAL_ENTRY' &&
    origin.initialStage === 'SECOND_INSTANCE' &&
    Array.isArray(secondInstance.rounds)
  ) {
    const root = secondInstance.rounds.find(
      (round) =>
        record(round) &&
        round.sequence === 1 &&
        round.sourceResultId === null &&
        uuidV4(round.id),
    );
    if (!record(root)) return false;
    appealChoices.set(null, root.id as string);
  }
  const projections = new Map<string | null, SecondInstanceAcceptance>();
  for (const entry of secondInstance.acceptances) {
    if (
      !validSecondInstanceAcceptanceProjection(
        entry,
        appealChoices.get(null) ?? null,
      )
    )
      return false;
    const item = entry as unknown as SecondInstanceAcceptance;
    if (
      appealChoices.get(item.choiceId) !== item.trialRoundId ||
      projections.has(item.choiceId)
    )
      return false;
    projections.set(item.choiceId, item);
  }
  if (value.length !== appealChoices.size) return false;
  const seen = new Set<string | null>();
  for (const entry of value) {
    if (
      !record(entry) ||
      !exact(entry, [
        'choiceId',
        'trialRoundId',
        'acceptanceRevision',
        'acceptedAt',
        'courtCaseNo',
        'canEdit',
        'history',
      ]) ||
      !(
        uuidV4(entry.choiceId) ||
        (entry.choiceId === null && appealChoices.has(null))
      ) ||
      !uuidV4(entry.trialRoundId) ||
      appealChoices.get(entry.choiceId) !== entry.trialRoundId ||
      seen.has(entry.choiceId) ||
      !Number.isInteger(entry.acceptanceRevision) ||
      (entry.acceptanceRevision as number) < 0 ||
      typeof entry.canEdit !== 'boolean' ||
      !Array.isArray(entry.history) ||
      ![entry.acceptedAt, entry.courtCaseNo].every(
        (field) => field === null || typeof field === 'string',
      ) ||
      (entry.acceptedAt !== null && !businessDate(entry.acceptedAt)) ||
      (entry.courtCaseNo !== null &&
        (typeof entry.courtCaseNo !== 'string' ||
          !entry.courtCaseNo ||
          entry.courtCaseNo.trim() !== entry.courtCaseNo ||
          entry.courtCaseNo.length > 100))
    )
      return false;
    seen.add(entry.choiceId);
    const projection = projections.get(entry.choiceId);
    if (entry.acceptanceRevision === 0) {
      if (
        projection ||
        entry.acceptedAt !== null ||
        entry.courtCaseNo !== null ||
        entry.history.length > 0
      )
        return false;
    } else if (
      !projection ||
      projection.trialRoundId !== entry.trialRoundId ||
      projection.acceptedAt !== entry.acceptedAt ||
      projection.courtCaseNo !== entry.courtCaseNo
    )
      return false;
    let revision = 0;
    let priorChangeId: string | null = null;
    let acceptedAt: string | null = null;
    let courtCaseNo: string | null = null;
    for (const change of entry.history) {
      if (
        !record(change) ||
        !exact(change, [
          'id',
          'priorChangeId',
          'fromRevision',
          'toRevision',
          'acceptedAt',
          'courtCaseNo',
          'reason',
          'recordedAt',
          'recordedByUserId',
        ]) ||
        !uuidV4(change.id) ||
        change.priorChangeId !== priorChangeId ||
        change.fromRevision !== revision ||
        change.toRevision !== revision + 1 ||
        (change.acceptedAt !== null && !businessDate(change.acceptedAt)) ||
        (change.courtCaseNo !== null &&
          (typeof change.courtCaseNo !== 'string' ||
            !change.courtCaseNo ||
            change.courtCaseNo.trim() !== change.courtCaseNo ||
            change.courtCaseNo.length > 100)) ||
        (revision === 0
          ? change.reason !== null
          : typeof change.reason !== 'string' ||
            !change.reason.trim() ||
            change.reason.trim() !== change.reason ||
            change.reason.length > 500) ||
        typeof change.recordedAt !== 'string' ||
        Number.isNaN(Date.parse(change.recordedAt)) ||
        !uuidV4(change.recordedByUserId)
      )
        return false;
      revision += 1;
      priorChangeId = change.id;
      acceptedAt = change.acceptedAt as string | null;
      courtCaseNo = change.courtCaseNo as string | null;
    }
    if (
      revision !== entry.acceptanceRevision ||
      (revision === 0 &&
        (entry.acceptedAt !== null || entry.courtCaseNo !== null)) ||
      (revision > 0 &&
        (entry.acceptedAt !== acceptedAt || entry.courtCaseNo !== courtCaseNo))
    )
      return false;
  }
  return (
    seen.size === value.length &&
    [...projections.keys()].every((choiceId) => seen.has(choiceId))
  );
}
function validFilingCourt(value: unknown): value is FilingCourt {
  const provinceOk =
    value !== null && typeof value === 'object' && !('province' in value)
      ? true
      : record(value) &&
        (value.province === null ||
          (typeof value.province === 'string' && value.province.length <= 100));
  return (
    record(value) &&
    exactWithOptional(value, ['id', 'name'], ['province']) &&
    provinceOk &&
    typeof value.id === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(
      value.id,
    ) &&
    nonempty(value.name) &&
    value.name.trim() === value.name &&
    value.name.length <= 200
  );
}
function validCaseFilingSubmission(
  value: unknown,
): value is CaseFilingSubmission {
  return (
    record(value) &&
    exact(value, [
      'court',
      'submittedAt',
      'recordedAt',
      'recordedByUserId',
      'mediationNo',
      'claimAmount',
      'evidenceFiles',
      'screenshotFiles',
    ]) &&
    validFilingCourt(value.court) &&
    businessDate(value.submittedAt) &&
    typeof value.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.recordedAt)) &&
    typeof value.recordedByUserId === 'string' &&
    value.recordedByUserId.length > 0 &&
    (value.mediationNo === null ||
      (typeof value.mediationNo === 'string' &&
        value.mediationNo.length >= 1 &&
        value.mediationNo.length <= 100)) &&
    (value.claimAmount === null ||
      (typeof value.claimAmount === 'string' &&
        /^(0|[1-9]\d{0,13})(\.\d{1,2})?$/u.test(value.claimAmount))) &&
    Array.isArray(value.evidenceFiles) &&
    value.evidenceFiles.length <= 50 &&
    value.evidenceFiles.every(caseFile) &&
    Array.isArray(value.screenshotFiles) &&
    value.screenshotFiles.length <= 10 &&
    value.screenshotFiles.every(caseFile)
  );
}
function validCaseComplaintMailing(
  value: unknown,
): value is CaseComplaintMailing {
  return (
    record(value) &&
    exact(value, [
      'mailedAt',
      'remark',
      'recordedAt',
      'recordedByUserId',
      'actorType',
      'receiptFiles',
    ]) &&
    businessDate(value.mailedAt) &&
    (value.remark === null ||
      (typeof value.remark === 'string' && value.remark.length <= 1000)) &&
    typeof value.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.recordedAt)) &&
    nonempty(value.recordedByUserId) &&
    (value.actorType === 'INTERNAL' ||
      value.actorType === 'CLIENT' ||
      value.actorType === 'LAWYER') &&
    Array.isArray(value.receiptFiles) &&
    value.receiptFiles.every(caseFile)
  );
}
function validComplaint(value: unknown): value is ComplaintSubmission {
  return (
    record(value) &&
    exactWithOptional(
      value,
      [
        'amountState',
        'amount',
        'pendingReason',
        'submittedAt',
        'submittedByUserId',
        'complaintFiles',
        'authorizationFiles',
      ],
      ['submittedOn'],
    ) &&
    (value.amountState === 'KNOWN' || value.amountState === 'PENDING') &&
    (value.amount === null ||
      (typeof value.amount === 'string' &&
        /^\d+(\.\d+)?$/u.test(value.amount))) &&
    (value.amountState === 'KNOWN'
      ? value.amount !== null && value.pendingReason === null
      : value.amount === null && nonempty(value.pendingReason)) &&
    typeof value.submittedAt === 'string' &&
    !Number.isNaN(Date.parse(value.submittedAt)) &&
    nonempty(value.submittedByUserId) &&
    Array.isArray(value.complaintFiles) &&
    value.complaintFiles.every(caseFile) &&
    Array.isArray(value.authorizationFiles) &&
    value.authorizationFiles.every(caseFile)
  );
}
function validComplaintConfirmation(
  value: unknown,
): value is ComplaintConfirmation {
  return (
    record(value) &&
    exactWithOptional(
      value,
      [
        'confirmedComplaintContentVersionId',
        'amountState',
        'amount',
        'pendingReason',
        'changeNote',
        'confirmDisclose',
        'confirmedAt',
        'confirmedByUserId',
        'complaintFile',
      ],
      ['bodyText'],
    ) &&
    nonempty(value.confirmedComplaintContentVersionId) &&
    (value.amountState === 'KNOWN' || value.amountState === 'PENDING') &&
    (value.amount === null ||
      (typeof value.amount === 'string' &&
        /^(0|[1-9]\d{0,13})(\.\d{1,2})?$/u.test(value.amount))) &&
    (value.amountState === 'KNOWN'
      ? value.amount !== null && value.pendingReason === null
      : value.amount === null && nonempty(value.pendingReason)) &&
    (value.changeNote === null ||
      (typeof value.changeNote === 'string' &&
        value.changeNote.trim().length >= 1 &&
        value.changeNote.length <= 500)) &&
    (value.confirmDisclose === null ||
      typeof value.confirmDisclose === 'boolean') &&
    typeof value.confirmedAt === 'string' &&
    !Number.isNaN(Date.parse(value.confirmedAt)) &&
    nonempty(value.confirmedByUserId) &&
    (value.complaintFile === null || caseFile(value.complaintFile))
  );
}
function invalidResponse(): ApiError {
  return new ApiError('服务返回了无效的案件数据', 200, 'INVALID_RESPONSE');
}

const caseStages: CaseStage[] = [
  'PENDING_MATCH',
  'WAITING_COMPLAINT',
  'WAITING_COMPLAINT_CONFIRMATION',
  'WAITING_COMPLAINT_STAMP',
  'WAITING_FILING',
  'WAITING_FORMAL_ACCEPTANCE',
  'WAITING_HEARING',
  'WAITING_JUDGMENT',
  'SECOND_INSTANCE',
  'WAITING_EXECUTION_DOCUMENTS',
  'WAITING_EXECUTION_CONFIRMATION',
  'WAITING_EXECUTION_STAMP',
  'WAITING_EXECUTION_FILING',
  'EXECUTING',
  'WAITING_ARCHIVE',
  'ARCHIVED',
];
function validLawyerSummary(value: unknown): value is LawyerCaseSummary {
  return (
    record(value) &&
    exactWithOptional(
      value,
      [
        'id',
        'businessNo',
        'stage',
        'version',
        'canMatch',
        'canSubmitExecution',
        'canConfirmExecution',
        'canMailExecution',
        'canSubmitExecutionFiling',
        'canFinishExecution',
        'canRecordClosure',
        'canCorrectClosure',
        'canArchive',
        'canCorrectArchive',
        'canSubmitComplaint',
        'canConfirmComplaint',
        'canMailComplaint',
        'canSubmitFiling',
        'canRegisterAcceptance',
        'canUploadAcceptanceMaterials',
        'canScheduleHearing',
        'canCorrectHearing',
        'canRegisterJudgment',
        'canCorrectJudgment',
        'canChooseJudgmentNextStep',
        'canRevokeJudgmentNextStep',
        'canSaveSecondInstance',
        'canRegisterSecondInstanceResult',
        'canRevokeSecondInstanceResult',
        'createdAt',
      ],
      [
        'canUploadDirectExecutionMaterials',
        'canEarlyArchive',
        'canEarlyClose',
        'canUpdateClosureSettlement',
        'canSupplementPaymentProof',
        'canReadClosurePaymentHistory',
        // 合并组能力位由服务端随摘要下发；漏列会让整页校验失败，
        // 表现为律师端"案件列表暂时无法加载"。
        'canConsolidate',
      ],
    ) &&
    nonempty(value.id) &&
    nonempty(value.businessNo) &&
    caseStages.includes(value.stage as CaseStage) &&
    Number.isInteger(value.version) &&
    Number(value.version) > 0 &&
    (value.canConsolidate === undefined ||
      typeof value.canConsolidate === 'boolean') &&
    value.canMatch === false &&
    typeof value.canSubmitExecution === 'boolean' &&
    (value.canUploadDirectExecutionMaterials === undefined ||
      typeof value.canUploadDirectExecutionMaterials === 'boolean') &&
    (value.canUploadDirectExecutionMaterials !== true ||
      (value.stage === 'WAITING_EXECUTION_CONFIRMATION' &&
        value.canSubmitExecution === false)) &&
    typeof value.canConfirmExecution === 'boolean' &&
    typeof value.canMailExecution === 'boolean' &&
    typeof value.canSubmitExecutionFiling === 'boolean' &&
    typeof value.canFinishExecution === 'boolean' &&
    typeof value.canRecordClosure === 'boolean' &&
    value.canCorrectClosure === false &&
    archiveCapabilities(value) &&
    closureCommandCapabilities(value) &&
    value.canCorrectArchive === false &&
    value.canEarlyClose !== true &&
    value.canUpdateClosureSettlement !== true &&
    value.canSupplementPaymentProof !== true &&
    value.canReadClosurePaymentHistory !== true &&
    (value.canEarlyArchive === undefined || value.canEarlyArchive === false) &&
    typeof value.canSubmitComplaint === 'boolean' &&
    typeof value.canConfirmComplaint === 'boolean' &&
    typeof value.canMailComplaint === 'boolean' &&
    typeof value.canSubmitFiling === 'boolean' &&
    typeof value.canRegisterAcceptance === 'boolean' &&
    typeof value.canUploadAcceptanceMaterials === 'boolean' &&
    typeof value.canScheduleHearing === 'boolean' &&
    value.canCorrectHearing === false &&
    typeof value.canRegisterJudgment === 'boolean' &&
    value.canCorrectJudgment === false &&
    typeof value.canChooseJudgmentNextStep === 'boolean' &&
    value.canRevokeJudgmentNextStep === false &&
    typeof value.canSaveSecondInstance === 'boolean' &&
    typeof value.canRegisterSecondInstanceResult === 'boolean' &&
    value.canRevokeSecondInstanceResult === false &&
    typeof value.createdAt === 'string' &&
    !Number.isNaN(Date.parse(value.createdAt))
  );
}
function lawyerCounts(value: unknown): value is Record<CaseStage, number> {
  return (
    record(value) &&
    exact(value, caseStages) &&
    caseStages.every(
      (stage) => Number.isInteger(value[stage]) && Number(value[stage]) >= 0,
    )
  );
}
function lawyerComplaint(value: unknown): boolean {
  return (
    record(value) &&
    exact(value, [
      'amountState',
      'amount',
      'pendingReason',
      'submittedAt',
      'complaintFiles',
      'authorizationFiles',
    ]) &&
    (value.amountState === 'KNOWN' || value.amountState === 'PENDING') &&
    (value.amount === null ||
      (typeof value.amount === 'string' &&
        /^\d+(\.\d+)?$/u.test(value.amount))) &&
    (value.amountState === 'KNOWN'
      ? value.amount !== null && value.pendingReason === null
      : value.amount === null && nonempty(value.pendingReason)) &&
    typeof value.submittedAt === 'string' &&
    !Number.isNaN(Date.parse(value.submittedAt)) &&
    Array.isArray(value.complaintFiles) &&
    value.complaintFiles.every(caseFile) &&
    Array.isArray(value.authorizationFiles) &&
    value.authorizationFiles.every(caseFile)
  );
}
function lawyerComplaintConfirmation(value: unknown): boolean {
  return (
    record(value) &&
    exact(value, [
      'confirmedComplaintContentVersionId',
      'amountState',
      'amount',
      'pendingReason',
      'changeNote',
      'confirmDisclose',
      'confirmedAt',
      'complaintFile',
    ]) &&
    nonempty(value.confirmedComplaintContentVersionId) &&
    (value.amountState === 'KNOWN' || value.amountState === 'PENDING') &&
    (value.amount === null ||
      (typeof value.amount === 'string' &&
        /^(0|[1-9]\d{0,13})(\.\d{1,2})?$/u.test(value.amount))) &&
    (value.amountState === 'KNOWN'
      ? value.amount !== null && value.pendingReason === null
      : value.amount === null && nonempty(value.pendingReason)) &&
    (value.changeNote === null ||
      (typeof value.changeNote === 'string' &&
        value.changeNote.trim().length > 0 &&
        value.changeNote.length <= 500)) &&
    (value.confirmDisclose === null ||
      typeof value.confirmDisclose === 'boolean') &&
    typeof value.confirmedAt === 'string' &&
    !Number.isNaN(Date.parse(value.confirmedAt)) &&
    (value.complaintFile === null || caseFile(value.complaintFile))
  );
}
function lawyerMailing(value: unknown): boolean {
  return (
    record(value) &&
    exact(value, [
      'mailedAt',
      'remark',
      'recordedAt',
      'actorType',
      'receiptFiles',
    ]) &&
    businessDate(value.mailedAt) &&
    (value.remark === null ||
      (typeof value.remark === 'string' && value.remark.length <= 1000)) &&
    typeof value.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.recordedAt)) &&
    (value.actorType === 'INTERNAL' ||
      value.actorType === 'CLIENT' ||
      value.actorType === 'LAWYER') &&
    Array.isArray(value.receiptFiles) &&
    value.receiptFiles.every(caseFile)
  );
}
function lawyerFiling(value: unknown): boolean {
  return (
    record(value) &&
    exact(value, [
      'court',
      'submittedAt',
      'recordedAt',
      'mediationNo',
      'claimAmount',
      'evidenceFiles',
      'screenshotFiles',
    ]) &&
    validFilingCourt(value.court) &&
    businessDate(value.submittedAt) &&
    typeof value.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.recordedAt)) &&
    (value.mediationNo === null ||
      (typeof value.mediationNo === 'string' &&
        value.mediationNo.length > 0 &&
        value.mediationNo.length <= 100)) &&
    (value.claimAmount === null ||
      (typeof value.claimAmount === 'string' &&
        /^(0|[1-9]\d{0,13})(\.\d{1,2})?$/u.test(value.claimAmount))) &&
    Array.isArray(value.evidenceFiles) &&
    value.evidenceFiles.every(caseFile) &&
    Array.isArray(value.screenshotFiles) &&
    value.screenshotFiles.every(caseFile)
  );
}
function lawyerCertificate(value: unknown): boolean {
  return (
    record(value) &&
    exact(value, [
      'certificateNo',
      'certificateDate',
      'issuedAt',
      'needDisclose',
      'files',
      'disclosureFiles',
    ]) &&
    nonempty(value.certificateNo) &&
    businessDate(value.certificateDate) &&
    typeof value.issuedAt === 'string' &&
    !Number.isNaN(Date.parse(value.issuedAt)) &&
    typeof value.needDisclose === 'boolean' &&
    Array.isArray(value.files) &&
    value.files.every(caseFile) &&
    Array.isArray(value.disclosureFiles) &&
    value.disclosureFiles.every(caseFile)
  );
}
function validLawyerOrigin(value: unknown): value is LawyerCaseOrigin {
  if (!record(value)) return false;
  if (exact(value, ['kind']) && value.kind === 'NOTARY') return true;
  return (
    exact(value, ['kind', 'entryKind', 'initialStage', 'stageReachedOn']) &&
    value.kind === 'EXTERNAL_ENTRY' &&
    validEntryKind(value.entryKind) &&
    validStage(value.initialStage) &&
    businessDate(value.stageReachedOn)
  );
}

export async function listLawyerCases(
  page = 1,
  pageSize = 20,
  stage?: CaseStage,
  options: RequestOptions & { stageGroup?: CaseStageGroup } = {},
): Promise<LawyerCaseList> {
  if (stage && options.stageGroup)
    throw new ApiError('案件阶段和阶段组不能同时筛选', 400, 'VALIDATION_ERROR');
  const query = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });
  if (stage) query.set('stage', stage);
  if (options.stageGroup) query.set('stageGroup', options.stageGroup);
  const result = await getJson(`/lawyer/cases?${query}`, options);
  if (
    !record(result) ||
    !exact(result, ['items', 'total', 'page', 'pageSize', 'counts']) ||
    !Array.isArray(result.items) ||
    !result.items.every(validLawyerSummary) ||
    !Number.isInteger(result.total) ||
    Number(result.total) < 0 ||
    result.page !== page ||
    result.pageSize !== pageSize ||
    !lawyerCounts(result.counts)
  )
    throw invalidResponse();
  return result as LawyerCaseList;
}

export async function getLawyerCase(
  id: string,
  options: RequestOptions = {},
): Promise<LawyerCaseDetail> {
  const result = await getJson(
    `/lawyer/cases/${encodeURIComponent(id)}`,
    options,
  );
  if (
    !record(result) ||
    !exactWithOptional(
      result,
      [
        'id',
        'businessNo',
        'stage',
        'version',
        'canMatch',
        'canSubmitComplaint',
        'canConfirmComplaint',
        'canMailComplaint',
        'canSubmitFiling',
        'canRegisterAcceptance',
        'canUploadAcceptanceMaterials',
        'canScheduleHearing',
        'canCorrectHearing',
        'canRegisterJudgment',
        'canCorrectJudgment',
        'canChooseJudgmentNextStep',
        'canRevokeJudgmentNextStep',
        'canSaveSecondInstance',
        'canRegisterSecondInstanceResult',
        'canRevokeSecondInstanceResult',
        'createdAt',
        'matchedAt',
        'matchedOn',
        'defendants',
        'lawyers',
        'customer',
        'rightsHolder',
        'certificate',
        'complaint',
        'complaintConfirmation',
        'complaintMailing',
        'filingSubmission',
        'courtCaseNo',
        'acceptance',
        'acceptanceMaterials',
        'hearing',
        'judgment',
        'judgmentNextStep',
        'acceptances',
        'secondInstance',
        'canSubmitExecution',
        'executionSubmission',
        'canConfirmExecution',
        'executionConfirmation',
        'canMailExecution',
        'canSubmitExecutionFiling',
        'canFinishExecution',
        'canRecordClosure',
        'canCorrectClosure',
        'canArchive',
        'canCorrectArchive',
        'executionMailing',
        'executionFiling',
        'executionFinish',
        'closure',
        'archive',
      ],
      [
        'origin',
        'canEarlyArchive',
        'canEarlyClose',
        'canUpdateClosureSettlement',
        'canSupplementPaymentProof',
        'canReadClosurePaymentHistory',
        'earlyArchive',
        'earlyClosure',
        'canUploadDirectExecutionMaterials',
        'executionFilingFollowups',
      ],
    ) ||
    result.id !== id ||
    !validLawyerSummary({
      id: result.id,
      businessNo: result.businessNo,
      stage: result.stage,
      version: result.version,
      canMatch: result.canMatch,
      canSubmitExecution: result.canSubmitExecution,
      canUploadDirectExecutionMaterials:
        result.canUploadDirectExecutionMaterials,
      canConfirmExecution: result.canConfirmExecution,
      canMailExecution: result.canMailExecution,
      canSubmitExecutionFiling: result.canSubmitExecutionFiling,
      canFinishExecution: result.canFinishExecution,
      canRecordClosure: result.canRecordClosure,
      canCorrectClosure: result.canCorrectClosure,
      canArchive: result.canArchive,
      canEarlyArchive: result.canEarlyArchive,
      canEarlyClose: result.canEarlyClose,
      canUpdateClosureSettlement: result.canUpdateClosureSettlement,
      canSupplementPaymentProof: result.canSupplementPaymentProof,
      canReadClosurePaymentHistory: result.canReadClosurePaymentHistory,
      canCorrectArchive: result.canCorrectArchive,
      canSubmitComplaint: result.canSubmitComplaint,
      canConfirmComplaint: result.canConfirmComplaint,
      canMailComplaint: result.canMailComplaint,
      canSubmitFiling: result.canSubmitFiling,
      canRegisterAcceptance: result.canRegisterAcceptance,
      canUploadAcceptanceMaterials: result.canUploadAcceptanceMaterials,
      canScheduleHearing: result.canScheduleHearing,
      canCorrectHearing: result.canCorrectHearing,
      canRegisterJudgment: result.canRegisterJudgment,
      canCorrectJudgment: result.canCorrectJudgment,
      canChooseJudgmentNextStep: result.canChooseJudgmentNextStep,
      canRevokeJudgmentNextStep: result.canRevokeJudgmentNextStep,
      canSaveSecondInstance: result.canSaveSecondInstance,
      canRegisterSecondInstanceResult: result.canRegisterSecondInstanceResult,
      canRevokeSecondInstanceResult: result.canRevokeSecondInstanceResult,
      createdAt: result.createdAt,
    }) ||
    (result.matchedAt !== null &&
      (typeof result.matchedAt !== 'string' ||
        Number.isNaN(Date.parse(result.matchedAt)))) ||
    (result.matchedOn !== null && !businessDate(result.matchedOn)) ||
    !Array.isArray(result.defendants) ||
    !result.defendants.every(defendant) ||
    !Array.isArray(result.lawyers) ||
    !result.lawyers.every(lawyer) ||
    !named(result.customer, 'name') ||
    !named(result.rightsHolder, 'name') ||
    (result.origin !== undefined && !validLawyerOrigin(result.origin)) ||
    (result.origin?.kind === 'EXTERNAL_ENTRY'
      ? result.certificate !== null
      : !lawyerCertificate(result.certificate)) ||
    (result.complaint !== null && !lawyerComplaint(result.complaint)) ||
    (result.complaintConfirmation !== null &&
      !lawyerComplaintConfirmation(result.complaintConfirmation)) ||
    (result.complaintMailing !== null &&
      !lawyerMailing(result.complaintMailing)) ||
    (result.filingSubmission !== null &&
      !lawyerFiling(result.filingSubmission)) ||
    !courtCaseNoMatchesAcceptance(
      result.courtCaseNo,
      result.acceptance,
      result.origin,
    ) ||
    !validAcceptance(result.acceptance, false) ||
    !validAcceptanceMaterials(result.acceptanceMaterials) ||
    !validHearing(result.hearing, false) ||
    !validJudgment(result.judgment, false) ||
    !validNextStep(result.judgmentNextStep, false) ||
    !Array.isArray(result.acceptances) ||
    !result.acceptances.every((item) => validAcceptanceHistory(item, false)) ||
    !validSecondInstance(
      result.secondInstance,
      false,
      result.origin?.kind === 'EXTERNAL_ENTRY'
        ? result.origin.initialStage
        : null,
    ) ||
    typeof result.canSubmitExecution !== 'boolean' ||
    (result.canUploadDirectExecutionMaterials !== undefined &&
      typeof result.canUploadDirectExecutionMaterials !== 'boolean') ||
    (result.canUploadDirectExecutionMaterials === true &&
      (result.origin?.kind !== 'EXTERNAL_ENTRY' ||
        result.origin.initialStage !== 'WAITING_EXECUTION_CONFIRMATION' ||
        !record(result.executionSubmission) ||
        result.executionSubmission.current !== null ||
        result.executionConfirmation !== null)) ||
    typeof result.canConfirmExecution !== 'boolean' ||
    typeof result.canMailExecution !== 'boolean' ||
    typeof result.canSubmitExecutionFiling !== 'boolean' ||
    typeof result.canFinishExecution !== 'boolean' ||
    !archiveMatches(result, false) ||
    !executionSourceMatches(
      record(result.earlyArchive)
        ? {
            ...result,
            stage: result.earlyArchive.fromStage,
            version: result.earlyArchive.fromVersion,
          }
        : result,
      false,
    ) ||
    !validExecutionFilingFollowups(result, false)
  )
    throw invalidResponse();
  return result as unknown as LawyerCaseDetail;
}

export async function listLawyerMatchCandidates(
  id: string,
  q = '',
  options: RequestOptions = {},
): Promise<LawyerMatchCandidate[]> {
  const result = await getJson(
    `/cases/${encodeURIComponent(id)}/lawyer-accounts?q=${encodeURIComponent(q.trim())}`,
    options,
  );
  if (
    !record(result) ||
    !exact(result, ['items']) ||
    !Array.isArray(result.items) ||
    result.items.length > 50 ||
    !result.items.every(
      (item) =>
        record(item) &&
        exact(item, [
          'lawyerProfileId',
          'lawyerAccountId',
          'hasAccount',
          'accountStatus',
          'username',
          'displayName',
          'phone',
          'lawFirm',
          'address',
          'region',
          'barNumber',
        ]) &&
        (item.lawyerAccountId === null || nonempty(item.lawyerAccountId)) &&
        typeof item.hasAccount === 'boolean' &&
        (item.accountStatus === null ||
          item.accountStatus === 'ACTIVE' ||
          item.accountStatus === 'INACTIVE') &&
        (item.username === null || typeof item.username === 'string') &&
        (item.phone === null || typeof item.phone === 'string') &&
        (item.lawFirm === null || typeof item.lawFirm === 'string') &&
        (item.address === null || typeof item.address === 'string') &&
        (item.region === null || typeof item.region === 'string') &&
        (item.barNumber === null || typeof item.barNumber === 'string') &&
        nonempty(item.displayName) &&
        nonempty(item.lawyerProfileId),
    )
  )
    throw invalidResponse();
  const ids = result.items.map(
    (item) => (item as LawyerMatchCandidate).lawyerProfileId,
  );
  if (new Set(ids).size !== ids.length) throw invalidResponse();
  return result.items as LawyerMatchCandidate[];
}

export async function listCases(
  page = 1,
  pageSize = 20,
  options: RequestOptions & {
    view?: CaseView;
    stage?: CaseStageFilter;
    stageGroup?: CaseStageGroup;
  } & CaseListQuery = {},
): Promise<CaseList> {
  if (options.stage && options.stage !== 'all' && options.stageGroup)
    throw new ApiError('案件阶段和阶段组不能同时筛选', 400, 'VALIDATION_ERROR');
  const query = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
    view: options.view ?? 'mine',
  });
  if (options.stage && options.stage !== 'all')
    query.set('stage', options.stage);
  if (options.stageGroup) query.set('stageGroup', options.stageGroup);
  for (const key of [
    'q',
    'customerName',
    'rightsHolderName',
    'courtCaseNo',
    'shopName',
    'defendantName',
    'courtName',
    'lawyerName',
  ] as const) {
    const value = options[key];
    if (value === undefined) continue;
    if (typeof value !== 'string')
      throw new ApiError('案件查询条件无效', 400, 'VALIDATION_ERROR');
    const normalized = value.trim();
    const normalizedLength =
      normalized.length -
      (normalized.match(/[^\uFE0F\uFE0E][\uFE0F\uFE0E]/g) ?? []).length -
      (normalized.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g) ?? []).length;
    if (normalizedLength > 200)
      throw new ApiError('案件查询条件最多200个字符', 400, 'VALIDATION_ERROR');
    if (normalized) query.set(key, normalized);
  }
  if (options.caseType !== undefined) {
    if (!validLeadCaseType(options.caseType))
      throw new ApiError('案件类型无效', 400, 'VALIDATION_ERROR');
    query.set('caseType', options.caseType);
  }
  if (options.sortBy !== undefined) {
    if (
      !['createdAt', 'businessNo', 'rightsHolderName'].includes(options.sortBy)
    )
      throw new ApiError('案件排序字段无效', 400, 'VALIDATION_ERROR');
    query.set('sortBy', options.sortBy);
  }
  if (options.sortDirection !== undefined) {
    if (options.sortDirection !== 'asc' && options.sortDirection !== 'desc')
      throw new ApiError('案件排序方向无效', 400, 'VALIDATION_ERROR');
    query.set('sortDirection', options.sortDirection);
  }
  const response = await getJson(`/cases?${query}`, options);
  if (
    !record(response) ||
    !exact(response, ['items', 'total', 'page', 'pageSize', 'counts']) ||
    !Array.isArray(response.items) ||
    !response.items.every(summary) ||
    !Number.isInteger(response.total) ||
    (response.total as number) < 0 ||
    response.page !== page ||
    response.pageSize !== pageSize ||
    !record(response.counts) ||
    !exact(response.counts, [
      'PENDING_MATCH',
      'WAITING_COMPLAINT',
      'WAITING_COMPLAINT_CONFIRMATION',
      'WAITING_COMPLAINT_STAMP',
      'WAITING_FILING',
      'WAITING_FORMAL_ACCEPTANCE',
      'WAITING_HEARING',
      'WAITING_JUDGMENT',
      'SECOND_INSTANCE',
      'WAITING_EXECUTION_DOCUMENTS',
      'WAITING_EXECUTION_CONFIRMATION',
      'WAITING_EXECUTION_STAMP',
      'WAITING_EXECUTION_FILING',
      'EXECUTING',
      'WAITING_ARCHIVE',
      'ARCHIVED',
    ]) ||
    !Number.isInteger(response.counts.PENDING_MATCH) ||
    (response.counts.PENDING_MATCH as number) < 0 ||
    !Number.isInteger(response.counts.WAITING_COMPLAINT) ||
    (response.counts.WAITING_COMPLAINT as number) < 0 ||
    !Number.isInteger(response.counts.WAITING_COMPLAINT_CONFIRMATION) ||
    (response.counts.WAITING_COMPLAINT_CONFIRMATION as number) < 0 ||
    !Number.isInteger(response.counts.WAITING_COMPLAINT_STAMP) ||
    (response.counts.WAITING_COMPLAINT_STAMP as number) < 0 ||
    !Number.isInteger(response.counts.WAITING_FILING) ||
    (response.counts.WAITING_FILING as number) < 0 ||
    !Number.isInteger(response.counts.WAITING_FORMAL_ACCEPTANCE) ||
    (response.counts.WAITING_FORMAL_ACCEPTANCE as number) < 0 ||
    !Number.isInteger(response.counts.WAITING_HEARING) ||
    (response.counts.WAITING_HEARING as number) < 0 ||
    !Number.isInteger(response.counts.WAITING_JUDGMENT) ||
    (response.counts.WAITING_JUDGMENT as number) < 0 ||
    !Number.isInteger(response.counts.SECOND_INSTANCE) ||
    (response.counts.SECOND_INSTANCE as number) < 0 ||
    !Number.isInteger(response.counts.WAITING_EXECUTION_DOCUMENTS) ||
    (response.counts.WAITING_EXECUTION_DOCUMENTS as number) < 0 ||
    !Number.isInteger(response.counts.WAITING_EXECUTION_CONFIRMATION) ||
    (response.counts.WAITING_EXECUTION_CONFIRMATION as number) < 0 ||
    !Number.isInteger(response.counts.WAITING_EXECUTION_STAMP) ||
    (response.counts.WAITING_EXECUTION_STAMP as number) < 0 ||
    !Number.isInteger(response.counts.WAITING_EXECUTION_FILING) ||
    (response.counts.WAITING_EXECUTION_FILING as number) < 0 ||
    !Number.isInteger(response.counts.ARCHIVED) ||
    Number(response.counts.ARCHIVED) < 0 ||
    !Number.isInteger(response.counts.WAITING_ARCHIVE) ||
    Number(response.counts.WAITING_ARCHIVE) < 0 ||
    !Number.isInteger(response.counts.EXECUTING) ||
    (response.counts.EXECUTING as number) < 0
  )
    throw invalidResponse();
  return response as unknown as CaseList;
}

export type SubmitCaseFilingInput = {
  expectedVersion: number;
  idempotencyKey: string;
  courtId: string;
  submittedAt: string;
  claimAmount?: string;
  filingEvidenceContentVersionIds: string[];
  filingScreenshotContentVersionIds?: string[];
  consolidationSourceContentVersionIds?: string[];
  mediationNo?: string;
};
export type SubmitCaseFilingResult = {
  id: string;
  stage: 'WAITING_FORMAL_ACCEPTANCE';
  version: number;
  submittedAt: string;
  recordedAt: string;
};
export type RegisterCaseAcceptanceInput = {
  paymentDueAt?: string | null;
  expectedVersion: number;
  idempotencyKey: string;
  acceptedAt: string;
  courtCaseNo: string;
  courtId?: string;
  acceptanceNoticeContentVersionIds?: string[];
  paymentListContentVersionIds?: string[];
  serviceDocumentContentVersionIds?: string[];
  hearingAt?: string | null;
  hearingPlace?: string | null;
  judgeName?: string | null;
  courtDisclosureText?: string | null;
  courtDisclosureContentVersionIds?: string[];
};
export type RegisterCaseAcceptanceResult = {
  id: string;
  stage: 'WAITING_HEARING';
  version: number;
  acceptedAt: string;
  courtCaseNo: string;
  recordedAt: string;
};
export type SaveCaseHearingInput = {
  hearingPlace?: string | null;
  judgeName?: string | null;
  expectedVersion: number;
  idempotencyKey: string;
  hearingAt: string | null;
};
export type CorrectCaseHearingInput = SaveCaseHearingInput & {
  reason: string;
};
export type CaseHearingCommandResult = {
  id: string;
  stage: 'WAITING_HEARING' | 'WAITING_JUDGMENT';
  version: number;
  arrangementId: string;
  hearingAt: string | null;
  recordedAt: string;
};
export type RegisterCaseJudgmentInput = {
  expectedVersion: number;
  idempotencyKey: string;
  judgmentReceivedAt: string;
  judgmentAmountState: 'KNOWN' | 'PENDING';
  judgmentAmount: string | null;
  paidLitigationFeeState: 'KNOWN' | 'PENDING';
  paidLitigationFee: string | null;
  judgmentContentVersionIds: string[];
  refunds?: {
    party: 'COURT' | 'DEFENDANT';
    amount: string;
    status?:
      'PENDING' | 'SUBMITTED' | 'RETURNED_UNSETTLED' | 'SETTLED' | 'RECEIVED';
  }[];
};
export type CorrectCaseJudgmentInput = RegisterCaseJudgmentInput & {
  reason: string;
};
export type CaseJudgmentCommandResult = {
  id: string;
  stage: 'WAITING_JUDGMENT';
  version: number;
  judgmentId: string;
  recordedAt: string;
};
type JudgmentNextStepBaseInput = {
  expectedVersion: number;
  idempotencyKey: string;
  judgmentId: string;
};
export type ChooseCaseJudgmentNextStepInput = JudgmentNextStepBaseInput &
  (
    | { next: 'EXECUTION'; executionReadinessConfirmed: true }
    | { next: 'APPEAL'; plaintiffAppeals: boolean; defendantIds: string[] }
  );
export type RevokeCaseJudgmentNextStepInput = {
  expectedVersion: number;
  idempotencyKey: string;
  choiceId: string;
  reason: string;
};
export type CaseJudgmentNextStepCommandResult = {
  id: string;
  stage: 'SECOND_INSTANCE' | 'WAITING_EXECUTION_DOCUMENTS';
  version: number;
  choiceId: string;
  judgmentId: string;
  recordedAt: string;
};
export type CaseJudgmentNextStepRevokeResult = {
  id: string;
  stage: 'WAITING_JUDGMENT';
  version: number;
  choiceId: string;
  revocationId: string;
  judgmentId: string;
  recordedAt: string;
};
function validCommandBase(value: JudgmentNextStepBaseInput): boolean {
  return (
    Number.isInteger(value.expectedVersion) &&
    value.expectedVersion >= 1 &&
    typeof value.idempotencyKey === 'string' &&
    value.idempotencyKey.trim() === value.idempotencyKey &&
    value.idempotencyKey.length >= 1 &&
    value.idempotencyKey.length <= 128 &&
    uuidV4(value.judgmentId)
  );
}
function validChoiceInput(value: ChooseCaseJudgmentNextStepInput): boolean {
  if (!validCommandBase(value)) return false;
  if (value.next === 'EXECUTION')
    return (
      exact(value, [
        'expectedVersion',
        'idempotencyKey',
        'judgmentId',
        'next',
        'executionReadinessConfirmed',
      ]) && value.executionReadinessConfirmed === true
    );
  return (
    value.next === 'APPEAL' &&
    exact(value, [
      'expectedVersion',
      'idempotencyKey',
      'judgmentId',
      'next',
      'plaintiffAppeals',
      'defendantIds',
    ]) &&
    typeof value.plaintiffAppeals === 'boolean' &&
    Array.isArray(value.defendantIds) &&
    value.defendantIds.every(uuidV4) &&
    new Set(value.defendantIds).size === value.defendantIds.length &&
    (value.plaintiffAppeals || value.defendantIds.length > 0)
  );
}
function validNextStepResult(
  value: unknown,
  id: string,
  input: ChooseCaseJudgmentNextStepInput,
): value is CaseJudgmentNextStepCommandResult {
  const stage =
    input.next === 'APPEAL' ? 'SECOND_INSTANCE' : 'WAITING_EXECUTION_DOCUMENTS';
  return (
    record(value) &&
    exact(value, [
      'id',
      'stage',
      'version',
      'choiceId',
      'judgmentId',
      'recordedAt',
    ]) &&
    value.id === id &&
    value.stage === stage &&
    Number.isInteger(value.version) &&
    Number(value.version) === input.expectedVersion + 1 &&
    uuidV4(value.choiceId) &&
    value.judgmentId === input.judgmentId &&
    typeof value.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.recordedAt))
  );
}
function validIdempotencyKey(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim() === value &&
    value.length >= 1 &&
    value.length <= 128
  );
}
async function requireDirectSource(
  id: string,
  audience: 'internal' | 'lawyer',
  initialStages: readonly CaseStage[],
): Promise<void> {
  const detail =
    audience === 'lawyer' ? await getLawyerCase(id) : await getCase(id);
  if (
    detail.id !== id ||
    detail.origin?.kind !== 'EXTERNAL_ENTRY' ||
    !initialStages.includes(detail.origin.initialStage)
  )
    throw new ApiError('当前案件来源或真实前序不匹配', 400, 'VALIDATION_ERROR');
}
function normalizeSecondInstanceProgress(
  value: SecondInstanceProgressInput,
): SecondInstanceProgressInput | null {
  const validIds = (ids: unknown) =>
    Array.isArray(ids) &&
    ids.length <= 10 &&
    ids.every(uuidV4) &&
    new Set(ids).size === ids.length;
  if (
    !record(value) ||
    !exact(value, [
      'hearingAt',
      'hearingPlace',
      'judgeName',
      'documentContentVersionIds',
      'serviceContentVersionIds',
    ]) ||
    !(value.hearingAt === null || businessDate(value.hearingAt)) ||
    !(
      value.hearingPlace === null ||
      (typeof value.hearingPlace === 'string' &&
        value.hearingPlace.trim().length <= 500)
    ) ||
    !(
      value.judgeName === null ||
      (typeof value.judgeName === 'string' &&
        value.judgeName.trim().length <= 200)
    ) ||
    !validIds(value.documentContentVersionIds) ||
    !validIds(value.serviceContentVersionIds)
  )
    return null;
  return {
    hearingAt: value.hearingAt,
    hearingPlace:
      typeof value.hearingPlace === 'string' && value.hearingPlace.trim()
        ? value.hearingPlace.trim()
        : null,
    judgeName:
      typeof value.judgeName === 'string' && value.judgeName.trim()
        ? value.judgeName.trim()
        : null,
    documentContentVersionIds: value.documentContentVersionIds,
    serviceContentVersionIds: value.serviceContentVersionIds,
  };
}
function validSecondInstanceCommandResult(
  value: unknown,
  id: string,
  expectedVersion: number,
  expectedStage: CaseStage | readonly CaseStage[],
  command:
    | { kind: 'SAVE' | 'RESULT'; expectedProgressId: string | null }
    | { kind: 'REVOKE' },
): value is SecondInstanceCommandResult {
  const stages = Array.isArray(expectedStage) ? expectedStage : [expectedStage];
  if (!record(value)) return false;
  const keys = [
    'id',
    'stage',
    'version',
    'currentTrialRoundId',
    'progressId',
    'resultId',
    'recordedAt',
  ];
  if (command.kind === 'REVOKE') keys.push('revocationId');
  const versionIncrement =
    command.kind === 'REVOKE'
      ? 1
      : value.progressId === command.expectedProgressId
        ? command.kind === 'SAVE'
          ? 0
          : 1
        : value.progressId !== null && uuidV4(value.progressId)
          ? command.kind === 'SAVE'
            ? 1
            : 2
          : null;
  return (
    exact(value, keys) &&
    value.id === id &&
    stages.includes(value.stage as CaseStage) &&
    versionIncrement !== null &&
    Number(value.version) === expectedVersion + versionIncrement &&
    validRoundId(value.currentTrialRoundId) &&
    (value.progressId === null || uuidV4(value.progressId)) &&
    (value.resultId === null || uuidV4(value.resultId)) &&
    (command.kind !== 'REVOKE' || uuidV4(value.revocationId)) &&
    typeof value.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.recordedAt))
  );
}
function validateSecondInstanceCommon(
  input: Pick<
    SaveSecondInstanceInput,
    'expectedVersion' | 'idempotencyKey' | 'trialRoundId' | 'choiceId'
  >,
  allowNullChoice = false,
): boolean {
  return (
    Number.isInteger(input.expectedVersion) &&
    input.expectedVersion >= 1 &&
    validIdempotencyKey(input.idempotencyKey) &&
    uuidV4(input.trialRoundId) &&
    (uuidV4(input.choiceId) || (allowNullChoice && input.choiceId === null))
  );
}
export async function saveSecondInstance(
  id: string,
  input: SaveSecondInstanceInput,
  audience: 'internal' | 'lawyer' = 'internal',
): Promise<SecondInstanceCommandResult> {
  const progress = normalizeSecondInstanceProgress(input.progress);
  if (
    !validateSecondInstanceCommon(input, true) ||
    (input.expectedProgressId !== null && !uuidV4(input.expectedProgressId)) ||
    !progress
  )
    throw new ApiError(
      '二审进展无效，请检查日期、文本和材料。',
      400,
      'VALIDATION_ERROR',
    );
  if (input.choiceId === null)
    await requireDirectSource(id, audience, ['SECOND_INSTANCE']);
  const body = { ...input, progress };
  const response = await requestJson(
    `/${audience === 'lawyer' ? 'lawyer/cases' : 'cases'}/${encodeURIComponent(id)}/second-instance-save`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': input.idempotencyKey },
      body,
    },
  );
  if (
    !validSecondInstanceCommandResult(
      response,
      id,
      input.expectedVersion,
      'SECOND_INSTANCE',
      { kind: 'SAVE', expectedProgressId: input.expectedProgressId },
    )
  )
    throw invalidResponse();
  return response;
}
export async function registerSecondInstanceResult(
  id: string,
  input: RegisterSecondInstanceResultInput,
  audience: 'internal' | 'lawyer' = 'internal',
): Promise<SecondInstanceCommandResult> {
  const progress = normalizeSecondInstanceProgress(input.progress);
  const amountValid = (amount: {
    state: 'KNOWN' | 'PENDING';
    amount: string | null;
  }) =>
    amount.state === 'PENDING'
      ? amount.amount === null
      : typeof amount.amount === 'string' &&
        /^(0|[1-9]\d{0,13})(\.\d{1,2})?$/u.test(amount.amount);
  const resultShape =
    input.result === 'CHANGE'
      ? input.judgmentAmount !== undefined && amountValid(input.judgmentAmount)
      : input.result === 'AFFIRM' && input.choiceId === null
        ? input.judgmentAmount !== undefined &&
          amountValid(input.judgmentAmount)
        : input.judgmentAmount === undefined;
  if (
    !validateSecondInstanceCommon(input, true) ||
    (input.expectedProgressId !== null && !uuidV4(input.expectedProgressId)) ||
    !progress ||
    !['REMAND', 'CHANGE', 'AFFIRM'].includes(input.result) ||
    !businessDate(input.resultReceivedAt) ||
    input.resultReceivedAt > todayShanghai() ||
    !Array.isArray(input.judgmentContentVersionIds) ||
    input.judgmentContentVersionIds.length < 1 ||
    input.judgmentContentVersionIds.length > 10 ||
    !input.judgmentContentVersionIds.every(uuidV4) ||
    new Set(input.judgmentContentVersionIds).size !==
      input.judgmentContentVersionIds.length ||
    !record(input.paidLitigationFee) ||
    !exact(input.paidLitigationFee, ['state', 'amount']) ||
    !amountValid(input.paidLitigationFee) ||
    !resultShape
  )
    throw new ApiError(
      '二审结果无效，请检查结果、日期、金额和材料。',
      400,
      'VALIDATION_ERROR',
    );
  if (input.choiceId === null)
    await requireDirectSource(id, audience, ['SECOND_INSTANCE']);
  const body = { ...input, progress };
  const response = await requestJson(
    `/${audience === 'lawyer' ? 'lawyer/cases' : 'cases'}/${encodeURIComponent(id)}/second-instance-result`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': input.idempotencyKey },
      body,
    },
  );
  const stage =
    input.result === 'REMAND'
      ? 'WAITING_FORMAL_ACCEPTANCE'
      : 'WAITING_EXECUTION_DOCUMENTS';
  if (
    !validSecondInstanceCommandResult(
      response,
      id,
      input.expectedVersion,
      stage,
      { kind: 'RESULT', expectedProgressId: input.expectedProgressId },
    )
  )
    throw invalidResponse();
  return response;
}
/** 批量下载所选案件的执行申请文书（服务端打包成 zip）。 */
export function archiveExecutionDocuments(
  caseIds: string[],
  options: RequestOptions = {},
): Promise<{
  blob: Blob;
  filename: string;
  fileCount: number;
  skipped: string[];
}> {
  if (!Array.isArray(caseIds) || caseIds.length < 1 || caseIds.length > 20)
    throw new ApiError('每批最多选择 20 件案件', 400, 'VALIDATION_ERROR');
  return postBlob(
    '/cases/execution-documents/archive',
    { caseIds },
    options,
  ).then((result) => ({
    blob: result.blob,
    filename: result.filename,
    fileCount: Number(
      result.responseHeaders.get('X-Archive-File-Count') ?? '0',
    ),
    skipped: (result.responseHeaders.get('X-Archive-Skipped') ?? '')
      .split(',')
      .filter((value) => value !== '')
      .map((value) => {
        try {
          return decodeURIComponent(value);
        } catch {
          return value;
        }
      }),
  }));
}

export async function revokeSecondInstanceResult(
  id: string,
  input: RevokeSecondInstanceResultInput,
): Promise<SecondInstanceCommandResult> {
  const reason = input.reason.trim();
  if (
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    !validIdempotencyKey(input.idempotencyKey) ||
    !uuidV4(input.trialRoundId) ||
    !uuidV4(input.resultId) ||
    reason.length < 1 ||
    reason.length > 500
  )
    throw new ApiError(
      '撤销二审结果无效，请填写原因。',
      400,
      'VALIDATION_ERROR',
    );
  const body = { ...input, reason };
  const response = await requestJson(
    `/cases/${encodeURIComponent(id)}/second-instance-result-revoke`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': input.idempotencyKey },
      body,
    },
  );
  if (
    !validSecondInstanceCommandResult(
      response,
      id,
      input.expectedVersion,
      'SECOND_INSTANCE',
      { kind: 'REVOKE' },
    )
  )
    throw invalidResponse();
  return response;
}
export async function chooseCaseJudgmentNextStep(
  id: string,
  input: ChooseCaseJudgmentNextStepInput,
  audience: 'internal' | 'lawyer' = 'internal',
): Promise<CaseJudgmentNextStepCommandResult> {
  if (!validChoiceInput(input))
    throw new ApiError(
      '判决后续选择无效，请检查选择分支。',
      400,
      'VALIDATION_ERROR',
    );
  const response = await requestJson(
    `/${audience === 'lawyer' ? 'lawyer/cases' : 'cases'}/${encodeURIComponent(id)}/judgment-next-step`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': input.idempotencyKey },
      body: input,
    },
  );
  if (!validNextStepResult(response, id, input)) throw invalidResponse();
  return response;
}
export async function revokeCaseJudgmentNextStep(
  id: string,
  input: RevokeCaseJudgmentNextStepInput,
): Promise<CaseJudgmentNextStepRevokeResult> {
  const reason = input.reason.trim();
  if (
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    typeof input.idempotencyKey !== 'string' ||
    input.idempotencyKey.trim() !== input.idempotencyKey ||
    input.idempotencyKey.length < 1 ||
    input.idempotencyKey.length > 128 ||
    !uuidV4(input.choiceId) ||
    reason.length < 1 ||
    reason.length > 500
  )
    throw new ApiError(
      '撤销判决后续选择无效，请填写原因。',
      400,
      'VALIDATION_ERROR',
    );
  const response = await requestJson(
    `/cases/${encodeURIComponent(id)}/judgment-next-step-revoke`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': input.idempotencyKey },
      body: { ...input, reason },
    },
  );
  if (
    !record(response) ||
    !exact(response, [
      'id',
      'stage',
      'version',
      'choiceId',
      'revocationId',
      'judgmentId',
      'recordedAt',
    ]) ||
    response.id !== id ||
    response.stage !== 'WAITING_JUDGMENT' ||
    !Number.isInteger(response.version) ||
    Number(response.version) !== input.expectedVersion + 1 ||
    response.choiceId !== input.choiceId ||
    !uuidV4(response.revocationId) ||
    !uuidV4(response.judgmentId) ||
    typeof response.recordedAt !== 'string' ||
    Number.isNaN(Date.parse(response.recordedAt))
  )
    throw invalidResponse();
  return response as CaseJudgmentNextStepRevokeResult;
}
function uuidV4(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(
      value,
    )
  );
}
function uniqueVersions(values: string[], minimum: number, maximum: number) {
  return (
    values.length >= minimum &&
    values.length <= maximum &&
    new Set(values).size === values.length &&
    values.every(uuidV4)
  );
}
function validCaseHearingInput(input: SaveCaseHearingInput): boolean {
  return (
    optionalHearingDetails({ ...input }) &&
    Number.isInteger(input.expectedVersion) &&
    input.expectedVersion >= 1 &&
    typeof input.idempotencyKey === 'string' &&
    input.idempotencyKey === input.idempotencyKey.trim() &&
    input.idempotencyKey.length >= 1 &&
    input.idempotencyKey.length <= 128 &&
    (input.hearingAt === null || businessDate(input.hearingAt))
  );
}
function validJudgmentAmount(
  state: 'KNOWN' | 'PENDING',
  amount: string | null,
): boolean {
  return state === 'KNOWN'
    ? typeof amount === 'string' &&
        /^(0|[1-9]\d{0,13})(\.\d{1,2})?$/u.test(amount)
    : amount === null;
}
function validCaseJudgmentInput(input: RegisterCaseJudgmentInput): boolean {
  return (
    Number.isInteger(input.expectedVersion) &&
    input.expectedVersion >= 1 &&
    typeof input.idempotencyKey === 'string' &&
    input.idempotencyKey === input.idempotencyKey.trim() &&
    input.idempotencyKey.length >= 1 &&
    input.idempotencyKey.length <= 128 &&
    businessDate(input.judgmentReceivedAt) &&
    input.judgmentReceivedAt <= todayShanghai() &&
    (input.judgmentAmountState === 'KNOWN' ||
      input.judgmentAmountState === 'PENDING') &&
    validJudgmentAmount(input.judgmentAmountState, input.judgmentAmount) &&
    (input.paidLitigationFeeState === 'KNOWN' ||
      input.paidLitigationFeeState === 'PENDING') &&
    validJudgmentAmount(
      input.paidLitigationFeeState,
      input.paidLitigationFee,
    ) &&
    Array.isArray(input.judgmentContentVersionIds) &&
    uniqueVersions(input.judgmentContentVersionIds, 1, 10)
  );
}
function validCaseJudgmentCommandResult(
  value: unknown,
  id: string,
  expectedVersion: number,
): value is CaseJudgmentCommandResult {
  return (
    record(value) &&
    exact(value, ['id', 'stage', 'version', 'judgmentId', 'recordedAt']) &&
    value.id === id &&
    value.stage === 'WAITING_JUDGMENT' &&
    Number.isInteger(value.version) &&
    Number(value.version) === expectedVersion + 1 &&
    uuidV4(value.judgmentId) &&
    typeof value.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.recordedAt))
  );
}
export async function registerCaseJudgment(
  id: string,
  input: RegisterCaseJudgmentInput,
  audience: 'internal' | 'lawyer' = 'internal',
): Promise<CaseJudgmentCommandResult> {
  if (!validCaseJudgmentInput(input))
    throw new ApiError(
      '判决登记信息无效，请检查日期、金额状态和判决书。',
      400,
      'VALIDATION_ERROR',
    );
  const response = await requestJson(
    `/${audience === 'lawyer' ? 'lawyer/cases' : 'cases'}/${encodeURIComponent(id)}/judgment-register`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': input.idempotencyKey },
      body: input,
    },
  );
  if (!validCaseJudgmentCommandResult(response, id, input.expectedVersion))
    throw invalidResponse();
  return response;
}
export async function correctCaseJudgment(
  id: string,
  input: CorrectCaseJudgmentInput,
): Promise<CaseJudgmentCommandResult> {
  const reason = input.reason.trim();
  if (
    !validCaseJudgmentInput(input) ||
    reason.length < 1 ||
    reason.length > 500
  )
    throw new ApiError(
      '判决更正信息无效，请检查日期、金额、判决书和更正原因。',
      400,
      'VALIDATION_ERROR',
    );
  const response = await requestJson(
    `/cases/${encodeURIComponent(id)}/judgment-correct`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': input.idempotencyKey },
      body: { ...input, reason },
    },
  );
  if (!validCaseJudgmentCommandResult(response, id, input.expectedVersion))
    throw invalidResponse();
  return response;
}
function validCaseHearingCommandResult(
  value: unknown,
  id: string,
  expectedVersion: number,
): value is CaseHearingCommandResult {
  return (
    record(value) &&
    exact(value, [
      'id',
      'stage',
      'version',
      'arrangementId',
      'hearingAt',
      'recordedAt',
    ]) &&
    value.id === id &&
    (value.stage === 'WAITING_HEARING' || value.stage === 'WAITING_JUDGMENT') &&
    Number.isInteger(value.version) &&
    Number(value.version) === expectedVersion + 1 &&
    uuidV4(value.arrangementId) &&
    (value.hearingAt === null || businessDate(value.hearingAt)) &&
    typeof value.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.recordedAt))
  );
}
export async function scheduleCaseHearing(
  id: string,
  input: SaveCaseHearingInput,
  audience: 'internal' | 'lawyer' = 'internal',
): Promise<CaseHearingCommandResult> {
  if (!validCaseHearingInput(input))
    throw new ApiError(
      '开庭安排无效，请检查日期和请求版本。',
      400,
      'VALIDATION_ERROR',
    );
  const response = await requestJson(
    `/${audience === 'lawyer' ? 'lawyer/cases' : 'cases'}/${encodeURIComponent(id)}/hearing-schedule`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': input.idempotencyKey },
      body: input,
    },
  );
  if (!validCaseHearingCommandResult(response, id, input.expectedVersion))
    throw invalidResponse();
  return response;
}
export async function correctCaseHearing(
  id: string,
  input: CorrectCaseHearingInput,
): Promise<CaseHearingCommandResult> {
  const reason = input.reason.trim();
  if (!validCaseHearingInput(input) || reason.length < 1 || reason.length > 500)
    throw new ApiError(
      '开庭纠错信息无效，请填写 1～500 个字符的原因。',
      400,
      'VALIDATION_ERROR',
    );
  const response = await requestJson(
    `/cases/${encodeURIComponent(id)}/hearing-correct`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': input.idempotencyKey },
      body: { ...input, reason },
    },
  );
  if (!validCaseHearingCommandResult(response, id, input.expectedVersion))
    throw invalidResponse();
  return response;
}
export async function advanceCaseHearingNow(
  id: string,
  expectedVersion: number,
): Promise<CaseHearingCommandResult> {
  if (!Number.isInteger(expectedVersion) || expectedVersion < 1)
    throw new ApiError('请求版本无效。', 400, 'VALIDATION_ERROR');
  const response = await requestJson(
    `/cases/${encodeURIComponent(id)}/hearing-advance`,
    {
      method: 'POST',
      body: { expectedVersion },
    },
  );
  if (!validCaseHearingCommandResult(response, id, expectedVersion))
    throw invalidResponse();
  return response;
}
export async function listFilingCourts(
  id: string,
  audience: 'internal' | 'lawyer' = 'internal',
): Promise<FilingCourt[]> {
  const response = await getJson(
    `/${audience === 'lawyer' ? 'lawyer/cases' : 'cases'}/${encodeURIComponent(id)}/filing-courts`,
  );
  if (
    !record(response) ||
    !exact(response, ['items']) ||
    !Array.isArray(response.items) ||
    !response.items.every(validFilingCourt)
  )
    throw invalidResponse();
  return response.items;
}
export async function createFilingCourt(
  id: string,
  input: { name: string; province?: string | null },
  audience: 'internal' | 'lawyer' = 'internal',
): Promise<FilingCourt> {
  const name = input.name.trim();
  if (!name || name.length > 200)
    throw new ApiError(
      '请输入真实法院名称（1～200 个字符）。',
      400,
      'VALIDATION_ERROR',
    );
  const province = input.province?.trim() || null;
  if (province !== null && province.length > 100)
    throw new ApiError('法院所在地最多 100 个字符。', 400, 'VALIDATION_ERROR');
  const response = await requestJson(
    `/${audience === 'lawyer' ? 'lawyer/cases' : 'cases'}/${encodeURIComponent(id)}/filing-courts`,
    { method: 'POST', body: province === null ? { name } : { name, province } },
  );
  if (!validFilingCourt(response) || response.name !== name)
    throw invalidResponse();
  return response;
}
export async function submitCaseFiling(
  id: string,
  input: SubmitCaseFilingInput,
  audience: 'internal' | 'lawyer' = 'internal',
): Promise<SubmitCaseFilingResult> {
  const screenshots = input.filingScreenshotContentVersionIds ?? [];
  const consolidation = input.consolidationSourceContentVersionIds ?? [];
  const mediationNo = input.mediationNo?.trim();
  if (
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    !input.idempotencyKey ||
    input.idempotencyKey !== input.idempotencyKey.trim() ||
    input.idempotencyKey.length > 128 ||
    !uuidV4(input.courtId) ||
    !businessDate(input.submittedAt) ||
    input.submittedAt > todayShanghai() ||
    !uniqueVersions(input.filingEvidenceContentVersionIds, 0, 50) ||
    !uniqueVersions(screenshots, 0, 10) ||
    !uniqueVersions(consolidation, 0, 50) ||
    new Set([
      ...input.filingEvidenceContentVersionIds,
      ...screenshots,
      ...consolidation,
    ]).size !==
      input.filingEvidenceContentVersionIds.length +
        screenshots.length +
        consolidation.length ||
    (input.mediationNo !== undefined &&
      (!mediationNo || mediationNo.length > 100)) ||
    (input.claimAmount !== undefined &&
      !/^(0|[1-9]\d{0,13})(\.\d{1,2})?$/u.test(input.claimAmount))
  )
    throw new ApiError(
      '提交立案信息无效，请检查日期、法院和材料。',
      400,
      'VALIDATION_ERROR',
    );
  const body = {
    expectedVersion: input.expectedVersion,
    idempotencyKey: input.idempotencyKey,
    courtId: input.courtId,
    submittedAt: input.submittedAt,
    ...(input.claimAmount === undefined
      ? {}
      : { claimAmount: input.claimAmount }),
    filingEvidenceContentVersionIds: input.filingEvidenceContentVersionIds,
    ...(input.filingScreenshotContentVersionIds === undefined
      ? {}
      : { filingScreenshotContentVersionIds: screenshots }),
    ...(input.consolidationSourceContentVersionIds === undefined
      ? {}
      : { consolidationSourceContentVersionIds: consolidation }),
    ...(mediationNo === undefined ? {} : { mediationNo }),
  };
  const response = await requestJson(
    `/${audience === 'lawyer' ? 'lawyer/cases' : 'cases'}/${encodeURIComponent(id)}/filing-submit`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': input.idempotencyKey },
      body,
    },
  );
  if (
    !record(response) ||
    !exact(response, ['id', 'stage', 'version', 'submittedAt', 'recordedAt']) ||
    response.id !== id ||
    response.stage !== 'WAITING_FORMAL_ACCEPTANCE' ||
    response.version !== input.expectedVersion + 1 ||
    response.submittedAt !== input.submittedAt ||
    typeof response.recordedAt !== 'string' ||
    Number.isNaN(Date.parse(response.recordedAt))
  )
    throw invalidResponse();
  return response as SubmitCaseFilingResult;
}

type CaseAcceptanceDraftInput = Omit<
  Partial<RegisterCaseAcceptanceInput>,
  'expectedVersion' | 'idempotencyKey'
> & { expectedVersion: number };

type CaseAcceptanceDraft = {
  acceptedAt: string | null;
  paymentDueAt?: string | null;
  courtCaseNo: string | null;
  courtId: string | null;
  acceptanceNoticeContentVersionIds: string[];
  paymentListContentVersionIds: string[];
  serviceDocumentContentVersionIds: string[];
  hearingAt?: string | null;
  hearingPlace?: string | null;
  judgeName?: string | null;
  courtDisclosureText?: string | null;
  courtDisclosureContentVersionIds?: string[];
};

export async function caseAcceptanceDraft(
  id: string,
  audience: 'internal' | 'lawyer',
  input?: CaseAcceptanceDraftInput,
): Promise<{ version: number; draft: CaseAcceptanceDraft | null }> {
  const path = `/${audience === 'lawyer' ? 'lawyer/cases' : 'cases'}/${encodeURIComponent(id)}/acceptance-draft`;
  const response = input
    ? await requestJson(path, { method: 'PUT', body: input })
    : await getJson(path);
  if (
    !record(response) ||
    typeof response.version !== 'number' ||
    !Number.isInteger(response.version) ||
    response.version < 1
  )
    throw invalidResponse();
  const draft = response.draft;
  if (
    draft !== null &&
    (!record(draft) ||
      (draft.acceptedAt !== null && !businessDate(draft.acceptedAt)) ||
      !optionalPayment(draft) ||
      (draft.courtCaseNo !== null && typeof draft.courtCaseNo !== 'string') ||
      (draft.courtId !== null && !uuidV4(draft.courtId)) ||
      !Array.isArray(draft.acceptanceNoticeContentVersionIds) ||
      !uniqueVersions(draft.acceptanceNoticeContentVersionIds, 0, 10) ||
      !Array.isArray(draft.paymentListContentVersionIds) ||
      !uniqueVersions(draft.paymentListContentVersionIds, 0, 10) ||
      !Array.isArray(draft.serviceDocumentContentVersionIds) ||
      !uniqueVersions(draft.serviceDocumentContentVersionIds, 0, 10) ||
      (draft.hearingAt != null && !businessDate(draft.hearingAt)) ||
      (draft.hearingPlace != null && typeof draft.hearingPlace !== 'string') ||
      (draft.judgeName != null && typeof draft.judgeName !== 'string') ||
      (draft.courtDisclosureText != null &&
        typeof draft.courtDisclosureText !== 'string') ||
      (draft.courtDisclosureContentVersionIds != null &&
        (!Array.isArray(draft.courtDisclosureContentVersionIds) ||
          !uniqueVersions(draft.courtDisclosureContentVersionIds, 0, 10))))
  )
    throw invalidResponse();
  return {
    version: response.version,
    draft: draft as CaseAcceptanceDraft | null,
  };
}

export async function registerCaseAcceptance(
  id: string,
  input: RegisterCaseAcceptanceInput,
  audience: 'internal' | 'lawyer' = 'internal',
): Promise<RegisterCaseAcceptanceResult> {
  const categoryIds = [
    input.acceptanceNoticeContentVersionIds ?? [],
    input.paymentListContentVersionIds ?? [],
    input.serviceDocumentContentVersionIds ?? [],
  ];
  const selectedIds = categoryIds.flat();
  const courtCaseNo = input.courtCaseNo.trim();
  if (
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    !input.idempotencyKey ||
    input.idempotencyKey !== input.idempotencyKey.trim() ||
    input.idempotencyKey.length > 128 ||
    !optionalPayment({ ...input }) ||
    !businessDate(input.acceptedAt) ||
    input.acceptedAt > todayShanghai() ||
    (input.courtId !== undefined && !uuidV4(input.courtId)) ||
    courtCaseNo.length < 1 ||
    courtCaseNo.length > 100 ||
    categoryIds.some((ids) => !uniqueVersions(ids, 0, 10)) ||
    new Set(selectedIds).size !== selectedIds.length ||
    (input.hearingAt != null &&
      (!businessDate(input.hearingAt) || input.hearingAt < input.acceptedAt)) ||
    (input.hearingPlace != null && input.hearingPlace.trim().length > 500) ||
    (input.judgeName != null && input.judgeName.trim().length > 200) ||
    (input.courtDisclosureText != null &&
      input.courtDisclosureText.trim().length > 2000) ||
    (input.courtDisclosureContentVersionIds != null &&
      !uniqueVersions(input.courtDisclosureContentVersionIds, 0, 10))
  ) {
    throw new ApiError(
      '正式立案信息无效，请检查日期、开庭信息、法院案号和所选材料。',
      400,
      'VALIDATION_ERROR',
    );
  }
  const body = {
    expectedVersion: input.expectedVersion,
    idempotencyKey: input.idempotencyKey,
    ...(!Object.hasOwn(input, 'paymentDueAt')
      ? {}
      : { paymentDueAt: input.paymentDueAt }),
    acceptedAt: input.acceptedAt,
    courtCaseNo,
    ...(input.courtId === undefined ? {} : { courtId: input.courtId }),
    ...(input.acceptanceNoticeContentVersionIds === undefined
      ? {}
      : { acceptanceNoticeContentVersionIds: categoryIds[0] }),
    ...(input.paymentListContentVersionIds === undefined
      ? {}
      : { paymentListContentVersionIds: categoryIds[1] }),
    ...(input.serviceDocumentContentVersionIds === undefined
      ? {}
      : { serviceDocumentContentVersionIds: categoryIds[2] }),
  };
  const response = await requestJson(
    `/${audience === 'lawyer' ? 'lawyer/cases' : 'cases'}/${encodeURIComponent(id)}/acceptance-register`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': input.idempotencyKey },
      body,
    },
  );
  if (
    !record(response) ||
    !exact(response, [
      'id',
      'stage',
      'version',
      'acceptedAt',
      'courtCaseNo',
      'recordedAt',
    ]) ||
    response.id !== id ||
    response.stage !== 'WAITING_HEARING' ||
    response.version !== input.expectedVersion + 1 ||
    response.acceptedAt !== input.acceptedAt ||
    response.courtCaseNo !== courtCaseNo ||
    typeof response.recordedAt !== 'string' ||
    Number.isNaN(Date.parse(response.recordedAt))
  )
    throw invalidResponse();
  return response as RegisterCaseAcceptanceResult;
}

export async function mailCaseComplaint(
  id: string,
  input: MailCaseComplaintInput,
  audience: 'internal' | 'client' | 'lawyer' = 'internal',
): Promise<{
  id: string;
  stage: 'WAITING_FILING';
  version: number;
  mailedAt: string;
  recordedAt: string;
}> {
  if (
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    !input.idempotencyKey.trim() ||
    input.idempotencyKey.length > 128 ||
    !businessDate(input.mailedAt) ||
    input.mailedAt > todayShanghai() ||
    input.mailReceiptContentVersionIds.length > 10 ||
    (input.remark !== undefined &&
      (input.remark.length > 1000 || input.remark.trim() !== input.remark)) ||
    new Set(input.mailReceiptContentVersionIds).size !==
      input.mailReceiptContentVersionIds.length ||
    input.mailReceiptContentVersionIds.some((versionId) => !nonempty(versionId))
  ) {
    throw new ApiError(
      '邮寄信息无效，请检查日期和凭证',
      400,
      'VALIDATION_ERROR',
    );
  }
  const path =
    audience === 'client'
      ? `/client/cases/${encodeURIComponent(id)}/complaint-mail`
      : `/${audience === 'lawyer' ? 'lawyer/cases' : 'cases'}/${encodeURIComponent(id)}/complaint-mail`;
  const response = await requestJson(path, {
    method: 'POST',
    headers: { 'Idempotency-Key': input.idempotencyKey },
    body: input,
  });
  if (
    !record(response) ||
    !exact(response, ['id', 'stage', 'version', 'mailedAt', 'recordedAt']) ||
    response.id !== id ||
    response.stage !== 'WAITING_FILING' ||
    response.version !== input.expectedVersion + 1 ||
    response.mailedAt !== input.mailedAt ||
    typeof response.recordedAt !== 'string' ||
    Number.isNaN(Date.parse(response.recordedAt))
  )
    throw invalidResponse();
  return response as {
    id: string;
    stage: 'WAITING_FILING';
    version: number;
    mailedAt: string;
    recordedAt: string;
  };
}

export async function mailCaseExecution(
  id: string,
  input: MailCaseExecutionInput,
  audience: 'internal' | 'client' | 'lawyer' = 'internal',
): Promise<MailCaseExecutionResult> {
  const versions = input.mailReceiptContentVersionIds ?? [];
  // 凭证已改为选填、备注可选，键集因此有四种合法组合。
  const base = [
    'expectedVersion',
    'idempotencyKey',
    'expectedConfirmationId',
    'mailedAt',
  ];
  const keysOk =
    exact(input, base) ||
    exact(input, [...base, 'remark']) ||
    exact(input, [...base, 'mailReceiptContentVersionIds']) ||
    exact(input, [...base, 'mailReceiptContentVersionIds', 'remark']);
  const remarkOk =
    input.remark === undefined ||
    input.remark === null ||
    (typeof input.remark === 'string' && input.remark.length <= 1000);
  if (
    !record(input) ||
    !keysOk ||
    !remarkOk ||
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    !validIdempotencyKey(input.idempotencyKey) ||
    !(
      uuidV4(input.expectedConfirmationId) ||
      (audience !== 'client' && input.expectedConfirmationId === null)
    ) ||
    !businessDate(input.mailedAt) ||
    input.mailedAt > todayShanghai() ||
    !Array.isArray(versions) ||
    versions.length > 10 ||
    !versions.every(uuidV4) ||
    new Set(versions).size !== versions.length
  )
    throw new ApiError('执行邮寄登记信息无效', 400, 'VALIDATION_ERROR');

  if (input.expectedConfirmationId === null && audience !== 'client')
    await requireDirectSource(id, audience, ['WAITING_EXECUTION_STAMP']);

  const path =
    audience === 'client'
      ? `/client/cases/${encodeURIComponent(id)}/execution-mail`
      : `/${audience === 'lawyer' ? 'lawyer/cases' : 'cases'}/${encodeURIComponent(id)}/execution-mail`;
  const response = await requestJson(path, {
    method: 'POST',
    headers: { 'Idempotency-Key': input.idempotencyKey },
    body: input,
  });
  if (
    !record(response) ||
    !exact(response, [
      'id',
      'mailingId',
      'confirmationId',
      'stage',
      'version',
      'mailedAt',
      'recordedAt',
    ]) ||
    response.id !== id ||
    !uuidV4(response.mailingId) ||
    response.confirmationId !== input.expectedConfirmationId ||
    response.stage !== 'WAITING_EXECUTION_FILING' ||
    response.version !== input.expectedVersion + 1 ||
    response.mailedAt !== input.mailedAt ||
    typeof response.recordedAt !== 'string' ||
    Number.isNaN(Date.parse(response.recordedAt))
  )
    throw invalidResponse();
  return response as MailCaseExecutionResult;
}

export async function submitCaseExecutionFiling(
  id: string,
  input: SubmitCaseExecutionFilingInput,
  audience: 'internal' | 'lawyer' = 'internal',
): Promise<SubmitCaseExecutionFilingResult> {
  const versions = input.executionFilingProofContentVersionIds;
  if (
    !record(input) ||
    !exact(input, [
      'expectedVersion',
      'idempotencyKey',
      'expectedMailingId',
      'submittedAt',
      'executionFilingProofContentVersionIds',
    ]) ||
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    !validIdempotencyKey(input.idempotencyKey) ||
    !(uuidV4(input.expectedMailingId) || input.expectedMailingId === null) ||
    !businessDate(input.submittedAt) ||
    input.submittedAt > todayShanghai() ||
    !Array.isArray(versions) ||
    versions.length < 1 ||
    versions.length > 10 ||
    !versions.every(uuidV4) ||
    new Set(versions).size !== versions.length
  )
    throw new ApiError('执行立案登记信息无效', 400, 'VALIDATION_ERROR');

  if (input.expectedMailingId === null)
    await requireDirectSource(id, audience, ['WAITING_EXECUTION_FILING']);

  const response = await requestJson(
    `/${audience === 'lawyer' ? 'lawyer/cases' : 'cases'}/${encodeURIComponent(id)}/execution-filing-submit`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': input.idempotencyKey },
      body: input,
    },
  );
  if (
    !record(response) ||
    !exact(response, [
      'id',
      'filingId',
      'mailingId',
      'stage',
      'version',
      'submittedAt',
      'recordedAt',
    ]) ||
    response.id !== id ||
    !uuidV4(response.filingId) ||
    response.mailingId !== input.expectedMailingId ||
    response.stage !== 'EXECUTING' ||
    response.version !== input.expectedVersion + 1 ||
    response.submittedAt !== input.submittedAt ||
    typeof response.recordedAt !== 'string' ||
    Number.isNaN(Date.parse(response.recordedAt))
  )
    throw invalidResponse();
  return response as SubmitCaseExecutionFilingResult;
}

export async function finishCaseExecution(
  id: string,
  input: FinishCaseExecutionInput,
  audience: 'internal' | 'lawyer' = 'internal',
): Promise<FinishCaseExecutionResult> {
  if (
    !record(input) ||
    !exact(input, [
      'expectedVersion',
      'idempotencyKey',
      'expectedFilingId',
      'finishedAt',
      'reason',
      'basisNote',
      'basisContentVersionIds',
    ]) ||
    !Number.isSafeInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    !validIdempotencyKey(input.idempotencyKey) ||
    !(uuidV4(input.expectedFilingId) || input.expectedFilingId === null) ||
    !businessDate(input.finishedAt) ||
    input.finishedAt > todayShanghai() ||
    !finishText(input.reason) ||
    (input.basisNote !== null && !finishText(input.basisNote)) ||
    !Array.isArray(input.basisContentVersionIds) ||
    input.basisContentVersionIds.length > 10 ||
    !input.basisContentVersionIds.every(uuidV4) ||
    new Set(input.basisContentVersionIds).size !==
      input.basisContentVersionIds.length ||
    (input.basisNote === null && input.basisContentVersionIds.length === 0) ||
    (audience !== 'internal' && audience !== 'lawyer')
  )
    throw new ApiError('执行结束登记信息无效', 400, 'VALIDATION_ERROR');
  if (input.expectedFilingId === null)
    await requireDirectSource(id, audience, ['EXECUTING']);
  const response = await requestJson(
    '/' +
      (audience === 'lawyer' ? 'lawyer/cases' : 'cases') +
      '/' +
      encodeURIComponent(id) +
      '/execution-finish',
    {
      method: 'POST',
      headers: { 'Idempotency-Key': input.idempotencyKey },
      body: input,
    },
  );
  if (
    !record(response) ||
    !exact(response, [
      'id',
      'finishId',
      'filingId',
      'stage',
      'version',
      'finishedAt',
      'recordedAt',
    ]) ||
    response.id !== id ||
    !uuidV4(response.finishId) ||
    response.filingId !== input.expectedFilingId ||
    // 新记录保存后仍是 EXECUTING；历史重放为 WAITING_ARCHIVE。
    !['EXECUTING', 'WAITING_ARCHIVE'].includes(response.stage as string) ||
    !Number.isSafeInteger(response.version) ||
    response.version !== input.expectedVersion + 1 ||
    response.finishedAt !== input.finishedAt ||
    !utcTimestamp(response.recordedAt)
  )
    throw invalidResponse();
  return response as FinishCaseExecutionResult;
}

// A detached session watcher also clears requests after the details have unmounted.
// No request body is persisted outside memory or inferred from a later GET.
type FinishSessionState = {
  pending: (caseId: string) => FinishCaseExecutionInput | null;
  setPending: (caseId: string, input: FinishCaseExecutionInput | null) => void;
  markChanged: (finishId: string) => boolean;
  clear: () => void;
};
const finishSessions = new WeakMap<object, FinishSessionState>();
export function executionFinishSession(
  owner: object,
  context: () => string,
): FinishSessionState {
  const existing = finishSessions.get(owner);
  if (existing) return existing;
  const requests = shallowRef(new Map<string, FinishCaseExecutionInput>());
  const notified = new Set<string>();
  const state: FinishSessionState = {
    pending: (caseId) => {
      const input = requests.value.get(caseId);
      return input
        ? {
            ...input,
            basisContentVersionIds: [...input.basisContentVersionIds],
          }
        : null;
    },
    setPending: (caseId, input) => {
      const next = new Map(requests.value);
      if (input)
        next.set(caseId, {
          ...input,
          basisContentVersionIds: [...input.basisContentVersionIds],
        });
      else next.delete(caseId);
      requests.value = next;
    },
    markChanged: (finishId) => {
      if (notified.has(finishId)) return false;
      notified.add(finishId);
      return true;
    },
    clear: () => {
      requests.value = new Map();
      notified.clear();
    },
  };
  effectScope(true).run(() => watch(context, state.clear, { flush: 'sync' }));
  finishSessions.set(owner, state);
  return state;
}

async function submitClosure(
  id: string,
  input: RecordCaseClosureInput | CorrectCaseClosureInput,
  command: 'RECORD' | 'CORRECT',
  audience: 'internal' | 'lawyer',
): Promise<CaseClosureResult> {
  if (
    !record(input) ||
    !exact(input, [
      'expectedVersion',
      'idempotencyKey',
      'expectedFinishId',
      'closeAt',
      'closeAmountState',
      'closeAmt',
      'note',
      'closeContentVersionIds',
      ...(command === 'CORRECT'
        ? [
            'expectedClosureVersionId',
            ...('correctionReason' in input ? ['correctionReason'] : []),
          ]
        : []),
    ]) ||
    !Number.isSafeInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    !validIdempotencyKey(input.idempotencyKey) ||
    !(uuidV4(input.expectedFinishId) || input.expectedFinishId === null) ||
    (input.closeAt !== null &&
      (!businessDate(input.closeAt) || input.closeAt > todayShanghai())) ||
    !(input.closeAmountState === 'PENDING'
      ? input.closeAmt === null
      : input.closeAmountState === 'KNOWN' &&
        decimalAmount(input.closeAmt, false)) ||
    (input.note !== null && !finishText(input.note)) ||
    !Array.isArray(input.closeContentVersionIds) ||
    input.closeContentVersionIds.length > 10 ||
    !input.closeContentVersionIds.every(uuidV4) ||
    new Set(input.closeContentVersionIds).size !==
      input.closeContentVersionIds.length ||
    (command === 'CORRECT' &&
      (!('expectedClosureVersionId' in input) ||
        !uuidV4(input.expectedClosureVersionId) ||
        ('correctionReason' in input &&
          input.correctionReason !== undefined &&
          input.correctionReason !== null &&
          (!nonempty(input.correctionReason) ||
            input.correctionReason.length > 500)))) ||
    (audience !== 'internal' && audience !== 'lawyer') ||
    (command === 'CORRECT' && audience !== 'internal')
  )
    throw new ApiError('结案登记信息无效', 400, 'VALIDATION_ERROR');
  if (input.expectedFinishId === null)
    await requireDirectSource(id, audience, ['WAITING_ARCHIVE']);
  const response = await requestJson(
    `/${audience === 'lawyer' ? 'lawyer/cases' : 'cases'}/${encodeURIComponent(id)}/${command === 'CORRECT' ? 'closure-correction' : 'closure'}`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': input.idempotencyKey },
      body: input,
    },
  );
  if (
    !record(response) ||
    !exact(response, [
      'id',
      'closureId',
      'closureVersionId',
      'finishId',
      'stage',
      'version',
      'recordedAt',
    ]) ||
    response.id !== id ||
    !uuidV4(response.closureId) ||
    !uuidV4(response.closureVersionId) ||
    response.finishId !== input.expectedFinishId ||
    response.stage !== 'WAITING_ARCHIVE' ||
    !Number.isSafeInteger(response.version) ||
    response.version !== input.expectedVersion + 1 ||
    !utcTimestamp(response.recordedAt)
  )
    throw invalidResponse();
  return response as CaseClosureResult;
}
export function recordCaseClosure(
  id: string,
  input: RecordCaseClosureInput,
  audience: 'internal' | 'lawyer' = 'internal',
): Promise<CaseClosureResult> {
  return submitClosure(id, input, 'RECORD', audience);
}
export function correctCaseClosure(
  id: string,
  input: CorrectCaseClosureInput,
): Promise<CaseClosureResult> {
  return submitClosure(id, input, 'CORRECT', 'internal');
}
type ClosureSessionState = {
  pending: (caseId: string) => CaseClosurePendingRequest | null;
  setPending: (
    caseId: string,
    request: CaseClosurePendingRequest | null,
  ) => void;
  markChanged: (versionId: string) => boolean;
  clear: () => void;
};
function copyClosureRequest(
  request: CaseClosurePendingRequest,
): CaseClosurePendingRequest {
  return request.command === 'RECORD'
    ? {
        command: 'RECORD',
        input: {
          ...request.input,
          closeContentVersionIds: [...request.input.closeContentVersionIds],
        },
      }
    : {
        command: 'CORRECT',
        input: {
          ...request.input,
          closeContentVersionIds: [...request.input.closeContentVersionIds],
        },
      };
}
const closureSessions = new WeakMap<object, ClosureSessionState>();
export function caseClosureSession(
  owner: object,
  context: () => string,
): ClosureSessionState {
  const existing = closureSessions.get(owner);
  if (existing) return existing;
  const requests = shallowRef(new Map<string, CaseClosurePendingRequest>());
  const notified = new Set<string>();
  const state: ClosureSessionState = {
    pending: (caseId) => {
      const request = requests.value.get(caseId);
      return request ? copyClosureRequest(request) : null;
    },
    setPending: (caseId, request) => {
      const next = new Map(requests.value);
      if (request) next.set(caseId, copyClosureRequest(request));
      else next.delete(caseId);
      requests.value = next;
    },
    markChanged: (versionId) => {
      if (notified.has(versionId)) return false;
      notified.add(versionId);
      return true;
    },
    clear: () => {
      requests.value = new Map();
      notified.clear();
    },
  };
  effectScope(true).run(() => watch(context, state.clear, { flush: 'sync' }));
  closureSessions.set(owner, state);
  return state;
}

/**
 * 仅用于纠正误创建的案子：
 * 已产生费用、付款、退费、结算，或已进入诉讼流程（确认诉状、提交立案、正式立案）时服务端会拒绝。
 * 删除原因必填，会写入删除留痕。
 */
export async function deleteCase(
  id: string,
  reason: string,
  expectedVersion?: number | null,
  options: RequestOptions = {},
): Promise<void> {
  await requestJson(`/cases/${encodeURIComponent(id)}`, {
    ...options,
    method: 'DELETE',
    body: {
      reason,
      ...(expectedVersion === undefined || expectedVersion === null
        ? {}
        : { expectedVersion }),
    },
  });
}

export async function getCase(
  id: string,
  options: RequestOptions = {},
): Promise<CaseDetail> {
  const response = await getJson(`/cases/${encodeURIComponent(id)}`, options);
  if (!validCaseDetail(response, id)) throw invalidResponse();
  return response;
}

function validEntryOption<T extends string>(
  value: unknown,
  isValue: (candidate: unknown) => candidate is T,
): value is LeadOption<T> {
  return (
    record(value) &&
    exact(value, ['value', 'label']) &&
    isValue(value.value) &&
    nonempty(value.label)
  );
}
function validEntryOptions(value: unknown): value is ExternalEntryOptions {
  if (
    !record(value) ||
    !exact(value, [
      'canCreate',
      'canCreateArchived',
      'currentUser',
      'customers',
      'lawyers',
      'dictionaries',
    ]) ||
    typeof value.canCreate !== 'boolean' ||
    typeof value.canCreateArchived !== 'boolean' ||
    !named(value.currentUser, 'displayName') ||
    !Array.isArray(value.customers) ||
    !value.customers.every(
      (customer) =>
        record(customer) &&
        exact(customer, ['id', 'name', 'rightsHolders']) &&
        uuidV4(customer.id) &&
        nonempty(customer.name) &&
        Array.isArray(customer.rightsHolders) &&
        customer.rightsHolders.every((holder) => named(holder, 'name')),
    ) ||
    !Array.isArray(value.lawyers) ||
    !value.lawyers.every(
      (lawyer) =>
        record(lawyer) &&
        exact(lawyer, ['accountId', 'profileId', 'fullName', 'firm']) &&
        uuidV4(lawyer.accountId) &&
        uuidV4(lawyer.profileId) &&
        nonempty(lawyer.fullName) &&
        (lawyer.firm === null || nonempty(lawyer.firm)),
    ) ||
    !record(value.dictionaries) ||
    !exact(value.dictionaries, [
      'stages',
      'courts',
      'platforms',
      'caseTypes',
      'infringementTypes',
    ])
  )
    return false;
  const dictionaries = value.dictionaries;
  return (
    Array.isArray(dictionaries.stages) &&
    dictionaries.stages.length === caseStages.length &&
    dictionaries.stages.every((item) => validEntryOption(item, validStage)) &&
    Array.isArray(dictionaries.courts) &&
    dictionaries.courts.every((court) => named(court, 'name')) &&
    Array.isArray(dictionaries.platforms) &&
    dictionaries.platforms.every((item) =>
      validEntryOption(item, validLeadPlatform),
    ) &&
    Array.isArray(dictionaries.caseTypes) &&
    dictionaries.caseTypes.every((item) =>
      validEntryOption(item, validLeadCaseType),
    ) &&
    Array.isArray(dictionaries.infringementTypes) &&
    dictionaries.infringementTypes.every((item) =>
      validEntryOption(item, validInfringementType),
    ) &&
    (value.canCreate || value.customers.length === 0) &&
    (value.canCreate || value.lawyers.length === 0)
  );
}

export async function getExternalEntryOptions(
  options: RequestOptions = {},
): Promise<ExternalEntryOptions> {
  const response = await getJson('/cases/external-entry-options', options);
  if (!validEntryOptions(response)) throw invalidResponse();
  return response;
}

function validExternalEntryInput(input: ExternalCaseEntryInput): boolean {
  return (
    record(input) &&
    exact(input, [
      'idempotencyKey',
      'entryKind',
      'initialStage',
      'stageReachedOn',
      'source',
      'reason',
      'customerId',
      'rightsHolderId',
      'defendants',
      'lawyerAccountId',
      'lawyerProfileId',
      'known',
    ]) &&
    input.idempotencyKey.length >= 1 &&
    input.idempotencyKey.length <= 128 &&
    validEntryKind(input.entryKind) &&
    validStage(input.initialStage) &&
    businessDate(input.stageReachedOn) &&
    input.stageReachedOn <= todayShanghai() &&
    nonempty(input.source) &&
    input.source.trim() === input.source &&
    input.source.length <= 500 &&
    nonempty(input.reason) &&
    input.reason.trim() === input.reason &&
    input.reason.length <= 500 &&
    uuidV4(input.customerId) &&
    uuidV4(input.rightsHolderId) &&
    Array.isArray(input.defendants) &&
    (input.initialStage !== 'PENDING_MATCH' ||
      (input.defendants.length === 0 &&
        input.lawyerAccountId === null &&
        input.lawyerProfileId === null)) &&
    input.defendants.every(
      (defendant) =>
        record(defendant) &&
        exactWithOptional(
          defendant,
          ['kind', 'name'],
          ['idNo', 'phone', 'address'],
        ) &&
        (defendant.kind === 'PERSON' || defendant.kind === 'ORGANIZATION') &&
        nonempty(defendant.name) &&
        (!('idNo' in defendant) || nonempty(defendant.idNo)) &&
        (!('phone' in defendant) || nonempty(defendant.phone)) &&
        (!('address' in defendant) || nonempty(defendant.address)),
    ) &&
    ((input.lawyerAccountId === null && input.lawyerProfileId === null) ||
      (uuidV4(input.lawyerAccountId) && uuidV4(input.lawyerProfileId))) &&
    validExternalEntryKnown(input.known)
  );
}
export async function createExternalCaseEntry(
  input: ExternalCaseEntryInput,
  options: RequestOptions = {},
): Promise<ExternalCaseEntryResult> {
  if (!validExternalEntryInput(input))
    throw new ApiError('转入／补录案件信息无效', 400, 'VALIDATION_ERROR');
  const response = await requestJson('/cases/external-entries', {
    ...writeRequestOptions(input.idempotencyKey, options),
    method: 'POST',
    body: input,
  });
  if (
    !record(response) ||
    !exact(response, [
      'id',
      'businessNo',
      'stage',
      'version',
      'entryId',
      'recordedAt',
    ]) ||
    !uuidV4(response.id) ||
    !nonempty(response.businessNo) ||
    response.stage !== input.initialStage ||
    response.version !== 1 ||
    !uuidV4(response.entryId) ||
    !utcTimestamp(response.recordedAt)
  )
    throw invalidResponse();
  return response as ExternalCaseEntryResult;
}

export type UpdateCaseDefendantContactInput = {
  defendantId: string;
  expectedContactRevision: number;
  idempotencyKey: string;
  phone: string | null;
  address: string | null;
};
export type UpdateCaseDefendantContactResult = {
  caseId: string;
  defendantId: string;
  changeId: string;
  contactRevision: number;
  phone: string | null;
  address: string | null;
  recordedAt: string;
};
export type CorrectCaseAcceptanceInput = {
  paymentDueAt?: string | null;
  acceptanceId: string;
  expectedAcceptanceRevision: number;
  idempotencyKey: string;
  acceptedAt: string;
  courtCaseNo: string;
  reason: string;
};
export type CorrectCaseAcceptanceResult = {
  caseId: string;
  acceptanceId: string;
  correctionId: string;
  acceptanceRevision: number;
  acceptedAt: string;
  courtCaseNo: string;
  recordedAt: string;
};
export type SaveSecondInstanceAcceptanceInput = {
  choiceId: string | null;
  trialRoundId: string;
  expectedAcceptanceRevision: number;
  idempotencyKey: string;
  acceptedAt: string | null;
  courtCaseNo: string | null;
  reason: string | null;
};
export type SaveSecondInstanceAcceptanceResult = {
  caseId: string;
  choiceId: string | null;
  trialRoundId: string;
  changeId: string;
  acceptanceRevision: number;
  acceptedAt: string | null;
  courtCaseNo: string | null;
  recordedAt: string;
};

function writeRequestOptions(
  idempotencyKey: string,
  options: RequestOptions,
): RequestOptions {
  const { headers, ...rest } = options;
  return {
    ...rest,
    headers: { ...headers, 'Idempotency-Key': idempotencyKey },
  };
}

export type UpdateCaseDefendantProfileInput = {
  defendantId: string;
  expectedContactRevision: number;
  idempotencyKey: string;
  name: string;
  kind: 'PERSON' | 'ORGANIZATION';
  idNo: string | null;
  legalRepresentative: string | null;
  reason: string;
};
export async function updateCaseDefendantProfile(
  id: string,
  input: UpdateCaseDefendantProfileInput,
  options: RequestOptions = {},
): Promise<{ caseId: string; defendantId: string; contactRevision: number }> {
  const response = await requestJson(
    `/cases/${encodeURIComponent(id)}/defendant-profile-update`,
    {
      ...writeRequestOptions(input.idempotencyKey, options),
      method: 'POST',
      body: {
        defendantId: input.defendantId,
        expectedContactRevision: input.expectedContactRevision,
        idempotencyKey: input.idempotencyKey,
        name: input.name,
        kind: input.kind,
        idNo: input.idNo,
        legalRepresentative: input.legalRepresentative,
        reason: input.reason,
      },
    },
  );
  return response as {
    caseId: string;
    defendantId: string;
    contactRevision: number;
  };
}

export async function updateCaseDefendantContact(
  id: string,
  input: UpdateCaseDefendantContactInput,
  options: RequestOptions = {},
): Promise<UpdateCaseDefendantContactResult> {
  if (
    (input.phone !== null && typeof input.phone !== 'string') ||
    (input.address !== null && typeof input.address !== 'string')
  )
    throw new ApiError('被告联系方式无效', 400, 'VALIDATION_ERROR');
  const phone = input.phone?.trim() || null;
  const address = input.address?.trim() || null;
  if (
    !uuidV4(id) ||
    !uuidV4(input.defendantId) ||
    !Number.isInteger(input.expectedContactRevision) ||
    input.expectedContactRevision < 0 ||
    !validIdempotencyKey(input.idempotencyKey) ||
    (phone !== null && phone.length > 100) ||
    (address !== null && address.length > 500)
  )
    throw new ApiError('被告联系方式无效', 400, 'VALIDATION_ERROR');
  const response = await requestJson(
    `/cases/${encodeURIComponent(id)}/defendant-contact-update`,
    {
      ...writeRequestOptions(input.idempotencyKey, options),
      method: 'POST',
      body: {
        defendantId: input.defendantId,
        expectedContactRevision: input.expectedContactRevision,
        idempotencyKey: input.idempotencyKey,
        phone,
        address,
      },
    },
  );
  if (
    !record(response) ||
    !exact(response, [
      'caseId',
      'defendantId',
      'changeId',
      'contactRevision',
      'phone',
      'address',
      'recordedAt',
    ]) ||
    response.caseId !== id ||
    response.defendantId !== input.defendantId ||
    !uuidV4(response.changeId) ||
    response.contactRevision !== input.expectedContactRevision + 1 ||
    response.phone !== phone ||
    response.address !== address ||
    typeof response.recordedAt !== 'string' ||
    Number.isNaN(Date.parse(response.recordedAt))
  )
    throw invalidResponse();
  return response as UpdateCaseDefendantContactResult;
}

export async function correctCaseAcceptance(
  id: string,
  input: CorrectCaseAcceptanceInput,
  options: RequestOptions = {},
): Promise<CorrectCaseAcceptanceResult> {
  if (typeof input.courtCaseNo !== 'string' || typeof input.reason !== 'string')
    throw new ApiError('受理更正信息无效', 400, 'VALIDATION_ERROR');
  const courtCaseNo = input.courtCaseNo.trim();
  const reason = input.reason.trim();
  if (
    !optionalPayment({ ...input }) ||
    !uuidV4(id) ||
    !uuidV4(input.acceptanceId) ||
    !Number.isInteger(input.expectedAcceptanceRevision) ||
    input.expectedAcceptanceRevision < 0 ||
    !validIdempotencyKey(input.idempotencyKey) ||
    !businessDate(input.acceptedAt) ||
    courtCaseNo.length < 1 ||
    courtCaseNo.length > 100 ||
    reason.length < 1 ||
    reason.length > 500
  )
    throw new ApiError('受理更正信息无效', 400, 'VALIDATION_ERROR');
  const response = await requestJson(
    `/cases/${encodeURIComponent(id)}/acceptance-correction`,
    {
      ...writeRequestOptions(input.idempotencyKey, options),
      method: 'POST',
      body: {
        acceptanceId: input.acceptanceId,
        expectedAcceptanceRevision: input.expectedAcceptanceRevision,
        idempotencyKey: input.idempotencyKey,
        ...(!Object.hasOwn(input, 'paymentDueAt')
          ? {}
          : { paymentDueAt: input.paymentDueAt }),
        acceptedAt: input.acceptedAt,
        courtCaseNo,
        reason,
      },
    },
  );
  if (
    !record(response) ||
    !exact(response, [
      'caseId',
      'acceptanceId',
      'correctionId',
      'acceptanceRevision',
      'acceptedAt',
      'courtCaseNo',
      'recordedAt',
    ]) ||
    response.caseId !== id ||
    response.acceptanceId !== input.acceptanceId ||
    !uuidV4(response.correctionId) ||
    response.acceptanceRevision !== input.expectedAcceptanceRevision + 1 ||
    response.acceptedAt !== input.acceptedAt ||
    response.courtCaseNo !== courtCaseNo ||
    typeof response.recordedAt !== 'string' ||
    Number.isNaN(Date.parse(response.recordedAt))
  )
    throw invalidResponse();
  return response as CorrectCaseAcceptanceResult;
}

export async function saveSecondInstanceAcceptance(
  id: string,
  input: SaveSecondInstanceAcceptanceInput,
  options: RequestOptions = {},
): Promise<SaveSecondInstanceAcceptanceResult> {
  if (
    (input.acceptedAt !== null && !businessDate(input.acceptedAt)) ||
    (input.courtCaseNo !== null && typeof input.courtCaseNo !== 'string') ||
    (input.reason !== null && typeof input.reason !== 'string')
  )
    throw new ApiError('二审受理信息无效', 400, 'VALIDATION_ERROR');
  const courtCaseNo = input.courtCaseNo?.trim() || null;
  const reason = input.reason?.trim() || null;
  if (
    !record(input) ||
    !exact(input, [
      'choiceId',
      'trialRoundId',
      'expectedAcceptanceRevision',
      'idempotencyKey',
      'acceptedAt',
      'courtCaseNo',
      'reason',
    ]) ||
    !uuidV4(id) ||
    !(uuidV4(input.choiceId) || input.choiceId === null) ||
    !uuidV4(input.trialRoundId) ||
    !Number.isInteger(input.expectedAcceptanceRevision) ||
    input.expectedAcceptanceRevision < 0 ||
    !validIdempotencyKey(input.idempotencyKey) ||
    (courtCaseNo !== null && courtCaseNo.length > 100) ||
    (input.expectedAcceptanceRevision === 0 &&
      input.acceptedAt === null &&
      courtCaseNo === null) ||
    (input.expectedAcceptanceRevision === 0
      ? reason !== null
      : reason === null || reason.length > 500)
  )
    throw new ApiError('二审受理信息无效', 400, 'VALIDATION_ERROR');
  if (input.choiceId === null) {
    const detail = await getCase(id);
    const root = detail.secondInstance.rounds.find(
      (round) =>
        round.id === input.trialRoundId &&
        round.sequence === 1 &&
        round.sourceResultId === null,
    );
    if (
      detail.id !== id ||
      detail.origin?.kind !== 'EXTERNAL_ENTRY' ||
      detail.origin.initialStage !== 'SECOND_INSTANCE' ||
      !root
    )
      throw new ApiError(
        '当前案件来源或二审资料链不匹配',
        400,
        'VALIDATION_ERROR',
      );
  }
  const response = await requestJson(
    `/cases/${encodeURIComponent(id)}/second-instance-acceptance-save`,
    {
      ...writeRequestOptions(input.idempotencyKey, options),
      method: 'POST',
      body: {
        choiceId: input.choiceId,
        trialRoundId: input.trialRoundId,
        expectedAcceptanceRevision: input.expectedAcceptanceRevision,
        idempotencyKey: input.idempotencyKey,
        acceptedAt: input.acceptedAt,
        courtCaseNo,
        reason,
      },
    },
  );
  if (
    !record(response) ||
    !exact(response, [
      'caseId',
      'choiceId',
      'trialRoundId',
      'changeId',
      'acceptanceRevision',
      'acceptedAt',
      'courtCaseNo',
      'recordedAt',
    ]) ||
    response.caseId !== id ||
    response.choiceId !== input.choiceId ||
    response.trialRoundId !== input.trialRoundId ||
    !uuidV4(response.changeId) ||
    response.acceptanceRevision !== input.expectedAcceptanceRevision + 1 ||
    response.acceptedAt !== input.acceptedAt ||
    response.courtCaseNo !== courtCaseNo ||
    typeof response.recordedAt !== 'string' ||
    Number.isNaN(Date.parse(response.recordedAt))
  )
    throw invalidResponse();
  return response as SaveSecondInstanceAcceptanceResult;
}

export async function prepareCaseDefendants(
  id: string,
  input: PrepareCaseDefendantsInput,
): Promise<void> {
  if (
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    !input.idempotencyKey ||
    input.defendants.length < 1 ||
    input.defendants.length > 20 ||
    input.defendants.some((entry) => !entry.name.trim())
  )
    throw new ApiError('被告信息无效', 400, 'VALIDATION_ERROR');
  const response = await requestJson(
    `/cases/${encodeURIComponent(id)}/defendants/prepare`,
    {
      ...writeRequestOptions(input.idempotencyKey, {}),
      method: 'POST',
      body: {
        expectedVersion: input.expectedVersion,
        idempotencyKey: input.idempotencyKey,
        defendants: input.defendants.map((entry) => ({
          kind: entry.kind,
          name: entry.name.trim(),
          ...(entry.idNo?.trim() ? { idNo: entry.idNo.trim() } : {}),
          ...(entry.phone?.trim() ? { phone: entry.phone.trim() } : {}),
          ...(entry.address?.trim() ? { address: entry.address.trim() } : {}),
          ...(entry.legalRepresentative?.trim()
            ? { legalRepresentative: entry.legalRepresentative.trim() }
            : {}),
        })),
      },
    },
  );
  if (
    !record(response) ||
    response.id !== id ||
    response.stage !== 'PENDING_MATCH' ||
    response.version !== input.expectedVersion + 1 ||
    response.defendantCount !== input.defendants.length
  )
    throw invalidResponse();
}

export async function matchCase(
  id: string,
  input: MatchCaseInput,
): Promise<void> {
  const body = {
    expectedVersion: input.expectedVersion,
    idempotencyKey: input.idempotencyKey,
    matchedOn: input.matchedOn,
    defendants: input.defendants.map(
      ({ kind, name, idNo, phone, address, legalRepresentative }) => ({
        kind,
        name: name.trim(),
        ...(idNo?.trim() ? { idNo: idNo.trim() } : {}),
        ...(phone?.trim() ? { phone: phone.trim() } : {}),
        ...(address?.trim() ? { address: address.trim() } : {}),
        ...(legalRepresentative?.trim()
          ? { legalRepresentative: legalRepresentative.trim() }
          : {}),
      }),
    ),
    ...(input.lawyerAccountId
      ? { lawyerAccountId: input.lawyerAccountId.trim() }
      : {}),
    ...(input.settlementMode ? { settlementMode: input.settlementMode } : {}),
    ...(input.settlementMode && input.baseFee !== undefined
      ? { baseFee: input.baseFee }
      : {}),
    ...(input.settlementMode && input.splitPercent !== undefined
      ? { splitPercent: input.splitPercent }
      : {}),
    ...(input.lawyerProfileId
      ? { lawyerProfileId: input.lawyerProfileId }
      : {}),
  };
  if (
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    !input.idempotencyKey.trim() ||
    !businessDate(input.matchedOn) ||
    input.matchedOn > todayShanghai() ||
    body.defendants.length === 0 ||
    body.defendants.length > 20 ||
    body.defendants.some((entry) => !entry.name) ||
    (!body.lawyerAccountId && !input.lawyerProfileId)
  )
    throw new ApiError('匹配信息无效', 400, 'VALIDATION_ERROR');
  const result = await requestJson(`/cases/${encodeURIComponent(id)}/match`, {
    method: 'POST',
    headers: { 'Idempotency-Key': input.idempotencyKey },
    body,
  });
  if (
    !record(result) ||
    !exact(result, ['id', 'stage', 'version', 'matchedAt', 'matchedOn']) ||
    result.id !== id ||
    result.stage !== 'WAITING_COMPLAINT' ||
    result.version !== input.expectedVersion + 1 ||
    typeof result.matchedAt !== 'string' ||
    Number.isNaN(Date.parse(result.matchedAt)) ||
    result.matchedOn !== input.matchedOn
  )
    throw invalidResponse();
}

export async function submitComplaint(
  id: string,
  input: SubmitComplaintInput,
  audience: 'internal' | 'lawyer' = 'internal',
): Promise<{
  id: string;
  stage: 'WAITING_COMPLAINT_CONFIRMATION';
  version: number;
  submittedAt: string;
}> {
  const idsValid = (ids: string[], min = 1) =>
    ids.length >= min && ids.length <= 10 && ids.every(nonempty);
  if (
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    !input.idempotencyKey.trim() ||
    !idsValid(input.complaintContentVersionIds) ||
    // 授权委托书／起诉状已合并为一个上传控件，授权材料允许为空。
    !idsValid(input.authorizationContentVersionIds, 0) ||
    (input.submittedOn !== undefined &&
      (!businessDate(input.submittedOn) ||
        input.submittedOn > todayShanghai())) ||
    (input.amountState === 'KNOWN'
      ? input.amount === null ||
        !/^\d+(\.\d+)?$/u.test(input.amount) ||
        input.pendingReason !== null
      : input.amount !== null || !input.pendingReason?.trim())
  ) {
    throw new ApiError('起诉材料信息无效', 400, 'VALIDATION_ERROR');
  }
  const response = await requestJson(
    `/${audience === 'lawyer' ? 'lawyer/cases' : 'cases'}/${encodeURIComponent(id)}/complaint-submit`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': input.idempotencyKey },
      body: input,
    },
  );
  if (
    !record(response) ||
    !exact(response, ['id', 'stage', 'version', 'submittedAt']) ||
    response.id !== id ||
    response.stage !== 'WAITING_COMPLAINT_CONFIRMATION' ||
    response.version !== input.expectedVersion + 1 ||
    typeof response.submittedAt !== 'string' ||
    Number.isNaN(Date.parse(response.submittedAt))
  ) {
    throw invalidResponse();
  }
  return response as unknown as {
    id: string;
    stage: 'WAITING_COMPLAINT_CONFIRMATION';
    version: number;
    submittedAt: string;
  };
}

export async function submitExecution(
  id: string,
  input: SubmitExecutionInput,
  audience: 'internal' | 'lawyer' = 'internal',
): Promise<SubmitExecutionResult> {
  const reason = input.changeReason?.trim();
  const versions = input.executionApplicationContentVersionIds;
  if (
    !record(input) ||
    !exactWithOptional(
      input,
      [
        'expectedVersion',
        'idempotencyKey',
        'trialRoundId',
        'judgmentNextStepId',
        'secondInstanceResultId',
        'expectedSubmissionId',
        'executionApplicationContentVersionIds',
      ],
      ['changeReason'],
    ) ||
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    !validIdempotencyKey(input.idempotencyKey) ||
    !uuidV4(input.trialRoundId) ||
    !(uuidV4(input.judgmentNextStepId) || input.judgmentNextStepId === null) ||
    (input.secondInstanceResultId !== null &&
      !uuidV4(input.secondInstanceResultId)) ||
    (input.expectedSubmissionId !== null &&
      !uuidV4(input.expectedSubmissionId)) ||
    !Array.isArray(versions) ||
    versions.length < 1 ||
    versions.length > 10 ||
    !versions.every(uuidV4) ||
    new Set(versions).size !== versions.length ||
    (input.expectedSubmissionId === null
      ? input.changeReason !== undefined
      : !reason || reason.length > 500)
  ) {
    throw new ApiError('执行材料提交信息无效', 400, 'VALIDATION_ERROR');
  }
  if (input.judgmentNextStepId === null)
    await requireDirectSource(id, audience, [
      'WAITING_EXECUTION_DOCUMENTS',
      'SECOND_INSTANCE',
    ]);
  const body: SubmitExecutionInput =
    input.changeReason === undefined
      ? input
      : { ...input, changeReason: reason };
  const response = await requestJson(
    `/${audience === 'lawyer' ? 'lawyer/cases' : 'cases'}/${encodeURIComponent(id)}/execution-submit`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': input.idempotencyKey },
      body,
    },
  );
  if (
    !record(response) ||
    !exact(response, [
      'id',
      'submissionId',
      'stage',
      'version',
      'submittedAt',
    ]) ||
    response.id !== id ||
    !uuidV4(response.submissionId) ||
    response.stage !== 'WAITING_EXECUTION_CONFIRMATION' ||
    !Number.isInteger(response.version) ||
    Number(response.version) !== input.expectedVersion + 1 ||
    typeof response.submittedAt !== 'string' ||
    Number.isNaN(Date.parse(response.submittedAt))
  )
    throw invalidResponse();
  return response as unknown as SubmitExecutionResult;
}

export async function confirmCaseExecution(
  id: string,
  input: ConfirmExecutionInput,
  audience: 'internal' | 'lawyer' = 'internal',
): Promise<ConfirmExecutionResult> {
  const versions = input.executionApplicationContentVersionIds;
  if (
    !record(input) ||
    !exactWithOptional(
      input,
      ['expectedVersion', 'idempotencyKey', 'expectedSubmissionId'],
      ['executionApplicationContentVersionIds'],
    ) ||
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    !input.idempotencyKey ||
    input.idempotencyKey.trim() !== input.idempotencyKey ||
    input.idempotencyKey.length > 128 ||
    !(
      uuidV4(input.expectedSubmissionId) || input.expectedSubmissionId === null
    ) ||
    (input.expectedSubmissionId === null
      ? !Array.isArray(versions) ||
        versions.length < 1 ||
        versions.length > 10 ||
        !versions.every(uuidV4) ||
        new Set(versions).size !== versions.length
      : versions !== undefined)
  ) {
    throw new ApiError(
      '\u6267\u884c\u6750\u6599\u786e\u8ba4\u4fe1\u606f\u65e0\u6548',
      400,
      'VALIDATION_ERROR',
    );
  }
  if (input.expectedSubmissionId === null)
    await requireDirectSource(id, audience, ['WAITING_EXECUTION_CONFIRMATION']);
  const response = await requestJson(
    `/${audience === 'lawyer' ? 'lawyer/cases' : 'cases'}/${encodeURIComponent(id)}/execution-confirm`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': input.idempotencyKey },
      body: input,
    },
  );
  if (
    !record(response) ||
    !exact(response, [
      'id',
      'confirmationId',
      'submissionId',
      'stage',
      'version',
      'confirmedAt',
    ]) ||
    response.id !== id ||
    !uuidV4(response.confirmationId) ||
    response.submissionId !== input.expectedSubmissionId ||
    response.stage !== 'WAITING_EXECUTION_STAMP' ||
    response.version !== input.expectedVersion + 1 ||
    typeof response.confirmedAt !== 'string' ||
    Number.isNaN(Date.parse(response.confirmedAt))
  ) {
    throw invalidResponse();
  }
  return response as unknown as ConfirmExecutionResult;
}

export async function confirmCaseComplaint(
  id: string,
  input: ConfirmCaseComplaintInput,
  audience: 'internal' | 'lawyer' = 'internal',
): Promise<{
  id: string;
  stage: 'WAITING_COMPLAINT_STAMP';
  version: number;
  confirmedAt: string;
}> {
  if (
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    !input.idempotencyKey ||
    input.idempotencyKey.trim() !== input.idempotencyKey ||
    input.idempotencyKey.length > 128 ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(
      input.confirmedComplaintContentVersionId,
    ) ||
    (input.confirmDisclose !== undefined &&
      input.confirmDisclose !== null &&
      typeof input.confirmDisclose !== 'boolean') ||
    (input.amountState === 'KNOWN'
      ? input.amount === null ||
        !/^(0|[1-9]\d{0,13})(\.\d{1,2})?$/u.test(input.amount) ||
        input.pendingReason !== null
      : input.amount !== null ||
        typeof input.pendingReason !== 'string' ||
        !input.pendingReason ||
        input.pendingReason.trim() !== input.pendingReason ||
        input.pendingReason.length > 500) ||
    (input.changeNote !== undefined &&
      (!input.changeNote ||
        input.changeNote.trim() !== input.changeNote ||
        input.changeNote.length > 500))
  ) {
    throw new ApiError('诉状确认信息无效', 400, 'VALIDATION_ERROR');
  }
  const response = await requestJson(
    `/${audience === 'lawyer' ? 'lawyer/cases' : 'cases'}/${encodeURIComponent(id)}/complaint-confirm`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': input.idempotencyKey },
      body: input,
    },
  );
  if (
    !record(response) ||
    !exact(response, ['id', 'stage', 'version', 'confirmedAt']) ||
    response.id !== id ||
    response.stage !== 'WAITING_COMPLAINT_STAMP' ||
    response.version !== input.expectedVersion + 1 ||
    typeof response.confirmedAt !== 'string' ||
    Number.isNaN(Date.parse(response.confirmedAt))
  ) {
    throw invalidResponse();
  }
  return response as {
    id: string;
    stage: 'WAITING_COMPLAINT_STAMP';
    version: number;
    confirmedAt: string;
  };
}

async function submitArchive(
  id: string,
  input: ArchiveCaseInput | CorrectCaseArchiveInput,
  command: 'ARCHIVE' | 'CORRECT',
  audience: 'internal' | 'lawyer',
): Promise<CaseArchiveResult> {
  if (
    !uuidV4(id) ||
    !record(input) ||
    !exact(input, [
      'expectedVersion',
      'idempotencyKey',
      'expectedClosureVersionId',
      'archiveAt',
      'archiveType',
      'archiveReason',
      ...(input.archiveNote === undefined ? [] : ['archiveNote']),
      ...(command === 'CORRECT'
        ? ['expectedArchiveVersionId', 'correctionReason']
        : []),
    ]) ||
    !Number.isSafeInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    input.expectedVersion >= Number.MAX_SAFE_INTEGER ||
    !validIdempotencyKey(input.idempotencyKey) ||
    !uuidV4(input.expectedClosureVersionId) ||
    !businessDate(input.archiveAt) ||
    input.archiveAt > todayShanghai() ||
    !archiveType(input.archiveType) ||
    !finishText(input.archiveReason) ||
    (input.archiveNote !== undefined &&
      input.archiveNote !== null &&
      (typeof input.archiveNote !== 'string' ||
        input.archiveNote.length > 2000)) ||
    (command === 'CORRECT' &&
      (!('expectedArchiveVersionId' in input) ||
        !uuidV4(input.expectedArchiveVersionId) ||
        !('correctionReason' in input) ||
        !nonempty(input.correctionReason) ||
        input.correctionReason.length > 500)) ||
    (audience !== 'internal' && audience !== 'lawyer') ||
    (command === 'CORRECT' && audience !== 'internal')
  )
    throw new ApiError('归档信息无效', 400, 'VALIDATION_ERROR');
  const response = await requestJson(
    `/${audience === 'lawyer' ? 'lawyer/cases' : 'cases'}/${encodeURIComponent(id)}/${command === 'CORRECT' ? 'archive-correction' : 'archive'}`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': input.idempotencyKey },
      body: input,
    },
  );
  if (
    !record(response) ||
    !exact(response, [
      'id',
      'archiveId',
      'archiveVersionId',
      'closureId',
      'closureVersionId',
      'stage',
      'version',
      'recordedAt',
    ]) ||
    response.id !== id ||
    !uuidV4(response.archiveId) ||
    !uuidV4(response.archiveVersionId) ||
    !uuidV4(response.closureId) ||
    response.closureVersionId !== input.expectedClosureVersionId ||
    response.stage !== 'ARCHIVED' ||
    !Number.isSafeInteger(response.version) ||
    response.version !== input.expectedVersion + 1 ||
    !utcTimestamp(response.recordedAt)
  )
    throw invalidResponse();
  return response as CaseArchiveResult;
}
export function archiveCase(
  id: string,
  input: ArchiveCaseInput,
  audience: 'internal' | 'lawyer' = 'internal',
): Promise<CaseArchiveResult> {
  return submitArchive(id, input, 'ARCHIVE', audience);
}
export function correctCaseArchive(
  id: string,
  input: CorrectCaseArchiveInput,
): Promise<CaseArchiveResult> {
  return submitArchive(id, input, 'CORRECT', 'internal');
}
type ArchiveSessionState = {
  pending: (caseId: string) => CaseArchivePendingRequest | null;
  setPending: (
    caseId: string,
    request: CaseArchivePendingRequest | null,
  ) => void;
  resolveUnknown: (caseId: string) => void;
  retainUnknown: (caseId: string, request: CaseArchivePendingRequest) => void;
  markChanged: (versionId: string) => boolean;
  clear: () => void;
};
function copyArchiveRequest(
  request: CaseArchivePendingRequest,
): CaseArchivePendingRequest {
  return request.command === 'ARCHIVE'
    ? { command: 'ARCHIVE', input: { ...request.input } }
    : { command: 'CORRECT', input: { ...request.input } };
}
const archiveSessions = new WeakMap<object, ArchiveSessionState>();
export function caseArchiveSession(
  owner: object,
  context: () => string,
  recoveryContext: () => string = context,
): ArchiveSessionState {
  const existing = archiveSessions.get(owner);
  if (existing) return existing;
  const requests = shallowRef(new Map<string, CaseArchivePendingRequest>());
  const notified = new Set<string>();
  const unresolved = shallowRef(new Map<string, CaseArchivePendingRequest>());
  const recoveryKey = (caseId: string) =>
    JSON.stringify([recoveryContext(), caseId]);
  const state: ArchiveSessionState = {
    pending: (caseId) => {
      const request =
        requests.value.get(caseId) ?? unresolved.value.get(recoveryKey(caseId));
      return request ? copyArchiveRequest(request) : null;
    },
    setPending: (caseId, request) => {
      const next = new Map(requests.value);
      if (request) next.set(caseId, copyArchiveRequest(request));
      else next.delete(caseId);
      requests.value = next;
    },
    resolveUnknown: (caseId) => {
      const next = new Map(unresolved.value);
      next.delete(recoveryKey(caseId));
      unresolved.value = next;
    },
    retainUnknown: (caseId, request) => {
      const next = new Map(unresolved.value);
      next.set(recoveryKey(caseId), copyArchiveRequest(request));
      unresolved.value = next;
    },
    markChanged: (versionId) => {
      if (notified.has(versionId)) return false;
      notified.add(versionId);
      return true;
    },
    clear: () => {
      // Clear visible drafts on denial or identity changes; unresolved receipts stay actor-scoped.
      requests.value = new Map();
      notified.clear();
    },
  };
  effectScope(true).run(() => watch(context, state.clear, { flush: 'sync' }));
  archiveSessions.set(owner, state);
  return state;
}

type ExecutionFilingFeedbackFields = {
  idempotencyKey: string;
  feedbackOn: string | null;
  courtCaseNo: string | null;
  content: string;
};
type ExecutionFilingFollowupVersion = {
  id: string;
  revision: number;
  recordedAt: string;
};
export type ExecutionFilingFeedbackVersion = ExecutionFilingFollowupVersion & {
  feedbackOn: string | null;
  courtCaseNo: string | null;
  content: string;
};
export type ExecutionFilingSupplementVersion =
  ExecutionFilingFollowupVersion & {
    submittedOn: string | null;
    note: string | null;
    files: CaseFile[];
  };
export type ExecutionFilingFeedbackFollowup = {
  feedbackId: string;
  canCorrect: boolean;
  current: ExecutionFilingFeedbackVersion;
  history: Array<
    ExecutionFilingFeedbackVersion & { correctionReason: string | null }
  >;
};
export type ExecutionFilingSupplementFollowup = {
  supplementId: string;
  canCorrect: boolean;
  current: ExecutionFilingSupplementVersion;
  history: Array<
    ExecutionFilingSupplementVersion & { correctionReason: string | null }
  >;
};
export type LawyerExecutionFilingFeedbackFollowup = Omit<
  ExecutionFilingFeedbackFollowup,
  'history'
> & { history: ExecutionFilingFeedbackVersion[] };
export type LawyerExecutionFilingSupplementFollowup = Omit<
  ExecutionFilingSupplementFollowup,
  'history'
> & { history: ExecutionFilingSupplementVersion[] };
export type ExecutionFilingFollowups = {
  filingId: string;
  canRecordFeedback: boolean;
  canSubmitSupplement: boolean;
  feedbacks: ExecutionFilingFeedbackFollowup[];
  supplements: ExecutionFilingSupplementFollowup[];
};
export type LawyerExecutionFilingFollowups = Omit<
  ExecutionFilingFollowups,
  'feedbacks' | 'supplements'
> & {
  feedbacks: LawyerExecutionFilingFeedbackFollowup[];
  supplements: LawyerExecutionFilingSupplementFollowup[];
};

function normalizedFilingFollowupText(
  value: unknown,
  maximum: number,
): value is string {
  return filingFollowupText(value, maximum) && value.trim() === value;
}
function filingFollowupVersionKeys(
  kind: 'feedbacks' | 'supplements',
): string[] {
  return [
    'id',
    'revision',
    'recordedAt',
    ...(kind === 'feedbacks'
      ? ['feedbackOn', 'courtCaseNo', 'content']
      : ['submittedOn', 'note', 'files']),
  ];
}
function validFilingFollowupVersion(
  value: unknown,
  kind: 'feedbacks' | 'supplements',
  internal: boolean,
  history: boolean,
  filesByVersion: Map<string, CaseFile>,
): value is Record<string, unknown> {
  if (
    !record(value) ||
    !exact(value, [
      ...filingFollowupVersionKeys(kind),
      ...(internal && history ? ['correctionReason'] : []),
    ]) ||
    !uuidV4(value.id) ||
    !recordRevision(value.revision) ||
    value.revision < 1 ||
    !utcTimestamp(value.recordedAt)
  )
    return false;
  if (
    internal &&
    history &&
    (value.revision === 1
      ? value.correctionReason !== null
      : !normalizedFilingFollowupText(value.correctionReason, 500))
  )
    return false;
  if (kind === 'feedbacks')
    return (
      (value.feedbackOn === null || businessDate(value.feedbackOn)) &&
      (value.courtCaseNo === null ||
        normalizedFilingFollowupText(value.courtCaseNo, 100)) &&
      normalizedFilingFollowupText(value.content, 2000)
    );
  if (
    (value.submittedOn !== null && !businessDate(value.submittedOn)) ||
    (value.note !== null && !normalizedFilingFollowupText(value.note, 2000)) ||
    !Array.isArray(value.files) ||
    value.files.length < 1 ||
    value.files.length > 10
  )
    return false;
  const versions = new Set<string>();
  for (const file of value.files) {
    if (
      !caseFile(file) ||
      !uuidV4(file.materialId) ||
      !uuidV4(file.contentVersionId)
    )
      return false;
    const id = file.contentVersionId.toLowerCase();
    if (versions.has(id)) return false;
    versions.add(id);
    const prior = filesByVersion.get(id);
    if (
      prior &&
      (!sameUuid(prior.materialId, file.materialId) ||
        prior.originalFilename !== file.originalFilename ||
        prior.mimeType !== file.mimeType)
    )
      return false;
    filesByVersion.set(id, file);
  }
  return true;
}
function validFilingFollowupRoots(
  value: unknown,
  kind: 'feedbacks' | 'supplements',
  internal: boolean,
  editable: boolean,
  filesByVersion: Map<string, CaseFile>,
): boolean {
  if (!Array.isArray(value)) return false;
  const target = kind === 'feedbacks' ? 'feedbackId' : 'supplementId';
  const roots = new Set<string>();
  const versions = new Set<string>();
  let previous: { time: number; id: string } | undefined;
  for (const root of value) {
    if (
      !record(root) ||
      !exact(root, [target, 'canCorrect', 'current', 'history']) ||
      !uuidV4(root[target]) ||
      typeof root.canCorrect !== 'boolean' ||
      (!editable && root.canCorrect) ||
      !Array.isArray(root.history) ||
      root.history.length === 0 ||
      !validFilingFollowupVersion(
        root.current,
        kind,
        internal,
        false,
        filesByVersion,
      )
    )
      return false;
    const rootId = root[target];
    if (!uuidV4(rootId)) return false;
    const current = root.current;
    if (!record(current)) return false;
    const id = rootId.toLowerCase();
    if (roots.has(id)) return false;
    roots.add(id);
    let revision = 0;
    let last: Record<string, unknown> | undefined;
    for (const version of root.history) {
      if (
        !validFilingFollowupVersion(
          version,
          kind,
          internal,
          true,
          filesByVersion,
        ) ||
        version.revision !== revision + 1 ||
        !uuidV4(version.id) ||
        versions.has(version.id.toLowerCase()) ||
        (revision === 0 && !sameUuid(version.id, root[target]))
      )
        return false;
      versions.add(version.id.toLowerCase());
      revision += 1;
      last = version;
    }
    if (!last) return false;
    const latest = last;
    if (
      !filingFollowupVersionKeys(kind).every((field) =>
        sameSectionValue(current[field], latest[field]),
      )
    )
      return false;
    const first: unknown = root.history[0];
    if (!record(first) || typeof first.recordedAt !== 'string') return false;
    const time = Date.parse(first.recordedAt);
    if (
      previous &&
      (time > previous.time ||
        (time === previous.time && id.localeCompare(previous.id) < 0))
    )
      return false;
    previous = { time, id };
  }
  return true;
}
function validExecutionFilingFollowups(
  detail: Record<string, unknown>,
  internal: boolean,
): boolean {
  if (!('executionFilingFollowups' in detail)) return true;
  const value = detail.executionFilingFollowups;
  if (detail.executionFiling === null) return value === null;
  if (
    !record(detail.executionFiling) ||
    !uuidV4(detail.executionFiling.id) ||
    !record(value) ||
    !exact(value, [
      'filingId',
      'canRecordFeedback',
      'canSubmitSupplement',
      'feedbacks',
      'supplements',
    ]) ||
    !sameUuid(value.filingId, detail.executionFiling.id) ||
    typeof value.canRecordFeedback !== 'boolean' ||
    typeof value.canSubmitSupplement !== 'boolean'
  )
    return false;
  const editable = detail.stage === 'EXECUTING';
  if (!editable && (value.canRecordFeedback || value.canSubmitSupplement))
    return false;
  const files = new Map<string, CaseFile>();
  return (
    validFilingFollowupRoots(
      value.feedbacks,
      'feedbacks',
      internal,
      editable,
      files,
    ) &&
    validFilingFollowupRoots(
      value.supplements,
      'supplements',
      internal,
      editable,
      files,
    )
  );
}
export type RecordExecutionFilingFeedbackInput =
  ExecutionFilingFeedbackFields & {
    feedbackId: string;
    expectedRevision: 0;
  };
export type CorrectExecutionFilingFeedbackInput =
  ExecutionFilingFeedbackFields & {
    expectedRevision: number;
    correctionReason: string;
  };
type ExecutionFilingSupplementFields = {
  idempotencyKey: string;
  submittedOn: string | null;
  note: string | null;
  contentVersionIds: string[];
};
export type SubmitExecutionFilingSupplementInput =
  ExecutionFilingSupplementFields & {
    supplementId: string;
    expectedRevision: 0;
  };
export type CorrectExecutionFilingSupplementInput =
  ExecutionFilingSupplementFields & {
    expectedRevision: number;
    correctionReason: string;
  };
type ExecutionFilingFollowupResult = {
  id: string;
  filingId: string;
  revision: number;
  recordedAt: string;
};
export type ExecutionFilingFeedbackResult = ExecutionFilingFollowupResult & {
  feedbackId: string;
};
export type ExecutionFilingSupplementResult = ExecutionFilingFollowupResult & {
  supplementId: string;
};
type FilingFollowupInputs =
  | RecordExecutionFilingFeedbackInput
  | CorrectExecutionFilingFeedbackInput
  | SubmitExecutionFilingSupplementInput
  | CorrectExecutionFilingSupplementInput;
type FilingFollowupResults = {
  feedbacks: ExecutionFilingFeedbackResult;
  supplements: ExecutionFilingSupplementResult;
};

function filingFollowupText(value: unknown, maximum: number): value is string {
  // Match DTO validation of normalized text while preserving the submitted bytes.
  if (typeof value !== 'string') return false;
  const text = value.trim();
  // class-validator's MinLength/MaxLength discount surrogate pairs and
  // presentation selectors, rather than counting UTF-16 code units.
  const length =
    Array.from(text).length -
    (text.match(/[^\uFE0F\uFE0E][\uFE0F\uFE0E]/gu)?.length ?? 0);
  return length >= 1 && length <= maximum;
}
function validFilingFollowupInput(
  value: unknown,
  kind: keyof FilingFollowupResults,
  correcting: boolean,
): value is FilingFollowupInputs {
  if (!record(value)) return false;
  const target = kind === 'feedbacks' ? 'feedbackId' : 'supplementId';
  const fields =
    kind === 'feedbacks'
      ? ['feedbackOn', 'courtCaseNo', 'content']
      : ['submittedOn', 'note', 'contentVersionIds'];
  if (
    !exact(value, [
      'idempotencyKey',
      'expectedRevision',
      ...fields,
      ...(correcting ? ['correctionReason'] : [target]),
    ]) ||
    !filingFollowupText(value.idempotencyKey, 128) ||
    !recordRevision(value.expectedRevision) ||
    (correcting
      ? value.expectedRevision < 1 ||
        !filingFollowupText(value.correctionReason, 500)
      : value.expectedRevision !== 0 || !uuidV4(value[target]))
  )
    return false;
  if (kind === 'feedbacks')
    return (
      (value.feedbackOn === null || businessDate(value.feedbackOn)) &&
      (value.courtCaseNo === null ||
        filingFollowupText(value.courtCaseNo, 100)) &&
      filingFollowupText(value.content, 2000)
    );
  return (
    (value.submittedOn === null || businessDate(value.submittedOn)) &&
    (value.note === null || filingFollowupText(value.note, 2000)) &&
    Array.isArray(value.contentVersionIds) &&
    uniqueVersions(value.contentVersionIds, 1, 10) &&
    new Set(value.contentVersionIds.map((id: string) => id.toLowerCase()))
      .size === value.contentVersionIds.length
  );
}
async function sendFilingFollowup<K extends keyof FilingFollowupResults>(
  prefix: 'cases' | 'lawyer/cases',
  caseId: string,
  filingId: string,
  targetId: string | null,
  raw: FilingFollowupInputs,
  kind: K,
  options?: RequestOptions,
): Promise<FilingFollowupResults[K]> {
  const correcting = targetId !== null;
  if (
    !uuidV4(caseId) ||
    !uuidV4(filingId) ||
    (correcting && !uuidV4(targetId)) ||
    !validFilingFollowupInput(raw, kind, correcting)
  )
    throw new ApiError('执行申请后续资料输入无效', 400, 'VALIDATION_ERROR');
  const body = structuredClone(raw);
  const submitted: unknown = body;
  if (!record(submitted)) throw invalidResponse();
  const target = kind === 'feedbacks' ? 'feedbackId' : 'supplementId';
  const expectedTarget = correcting ? targetId : submitted[target];
  const expectedRevision = body.expectedRevision;
  const headers = new Headers(options?.headers);
  try {
    headers.set('Idempotency-Key', body.idempotencyKey);
  } catch {
    throw new ApiError('幂等键无法用于请求头', 400, 'VALIDATION_ERROR');
  }
  const path = `/${prefix}/${encodeURIComponent(caseId)}/execution-filings/${encodeURIComponent(filingId)}/${kind}${correcting ? `/${encodeURIComponent(targetId)}/corrections` : ''}`;
  options?.signal?.throwIfAborted();
  // A transport abort cannot prove rollback. Recovery belongs to the caller's
  // original actor, route anchors, complete body and key; no pending is cleared.
  const response = await requestJson(path, {
    ...options,
    method: 'POST',
    headers: Object.fromEntries(headers),
    body,
    retryOnCsrfInvalid: false,
  });
  options?.signal?.throwIfAborted();
  if (
    !record(response) ||
    !exact(response, ['id', 'filingId', target, 'revision', 'recordedAt']) ||
    !uuidV4(response.id) ||
    !sameUuid(response.filingId, filingId) ||
    !sameUuid(response[target], expectedTarget) ||
    !recordRevision(response.revision) ||
    response.revision < 1 ||
    response.revision !== expectedRevision + 1 ||
    !utcTimestamp(response.recordedAt)
  )
    throw invalidResponse();
  return response as FilingFollowupResults[K];
}

export function recordCaseExecutionFilingFeedback(
  caseId: string,
  filingId: string,
  input: RecordExecutionFilingFeedbackInput,
  options?: RequestOptions,
): Promise<ExecutionFilingFeedbackResult> {
  return sendFilingFollowup(
    'cases',
    caseId,
    filingId,
    null,
    input,
    'feedbacks',
    options,
  );
}
export function correctCaseExecutionFilingFeedback(
  caseId: string,
  filingId: string,
  feedbackId: string,
  input: CorrectExecutionFilingFeedbackInput,
  options?: RequestOptions,
): Promise<ExecutionFilingFeedbackResult> {
  return sendFilingFollowup(
    'cases',
    caseId,
    filingId,
    feedbackId,
    input,
    'feedbacks',
    options,
  );
}
export function submitCaseExecutionFilingSupplement(
  caseId: string,
  filingId: string,
  input: SubmitExecutionFilingSupplementInput,
  options?: RequestOptions,
): Promise<ExecutionFilingSupplementResult> {
  return sendFilingFollowup(
    'cases',
    caseId,
    filingId,
    null,
    input,
    'supplements',
    options,
  );
}
export function correctCaseExecutionFilingSupplement(
  caseId: string,
  filingId: string,
  supplementId: string,
  input: CorrectExecutionFilingSupplementInput,
  options?: RequestOptions,
): Promise<ExecutionFilingSupplementResult> {
  return sendFilingFollowup(
    'cases',
    caseId,
    filingId,
    supplementId,
    input,
    'supplements',
    options,
  );
}
export function recordLawyerCaseExecutionFilingFeedback(
  caseId: string,
  filingId: string,
  input: RecordExecutionFilingFeedbackInput,
  options?: RequestOptions,
): Promise<ExecutionFilingFeedbackResult> {
  return sendFilingFollowup(
    'lawyer/cases',
    caseId,
    filingId,
    null,
    input,
    'feedbacks',
    options,
  );
}
export function correctLawyerCaseExecutionFilingFeedback(
  caseId: string,
  filingId: string,
  feedbackId: string,
  input: CorrectExecutionFilingFeedbackInput,
  options?: RequestOptions,
): Promise<ExecutionFilingFeedbackResult> {
  return sendFilingFollowup(
    'lawyer/cases',
    caseId,
    filingId,
    feedbackId,
    input,
    'feedbacks',
    options,
  );
}
export function submitLawyerCaseExecutionFilingSupplement(
  caseId: string,
  filingId: string,
  input: SubmitExecutionFilingSupplementInput,
  options?: RequestOptions,
): Promise<ExecutionFilingSupplementResult> {
  return sendFilingFollowup(
    'lawyer/cases',
    caseId,
    filingId,
    null,
    input,
    'supplements',
    options,
  );
}
export function correctLawyerCaseExecutionFilingSupplement(
  caseId: string,
  filingId: string,
  supplementId: string,
  input: CorrectExecutionFilingSupplementInput,
  options?: RequestOptions,
): Promise<ExecutionFilingSupplementResult> {
  return sendFilingFollowup(
    'lawyer/cases',
    caseId,
    filingId,
    supplementId,
    input,
    'supplements',
    options,
  );
}

function optionalPayment(value: Record<string, unknown>): boolean {
  return (
    !('paymentDueAt' in value) ||
    value.paymentDueAt === null ||
    businessDate(value.paymentDueAt)
  );
}
function optionalHearingDetails(value: Record<string, unknown>): boolean {
  return (['hearingPlace', 'judgeName'] as const).every(
    (key) =>
      !(key in value) ||
      value[key] === null ||
      (typeof value[key] === 'string' &&
        value[key] === value[key].trim() &&
        value[key].length <= (key === 'hearingPlace' ? 500 : 200)),
  );
}

export type AddCaseDefendantInput = {
  kind: 'PERSON' | 'ORGANIZATION';
  name: string;
  idNo: string | null;
  phone: string | null;
  address: string | null;
  legalRepresentative: string | null;
  idempotencyKey: string;
};
export type AddCaseDefendantResult = {
  caseId: string;
  defendantId: string;
  contactRevision: number;
  recordedAt: string;
};

export async function addCaseDefendant(
  id: string,
  input: AddCaseDefendantInput,
  options: RequestOptions = {},
): Promise<AddCaseDefendantResult> {
  const name = input.name.trim();
  if (!uuidV4(id) || !validIdempotencyKey(input.idempotencyKey))
    throw new ApiError('被告资料无效', 400, 'VALIDATION_ERROR');
  if (input.kind !== 'PERSON' && input.kind !== 'ORGANIZATION')
    throw new ApiError('被告类型无效', 400, 'VALIDATION_ERROR');
  if (!name || name.length > 200)
    throw new ApiError(
      '被告名称不能为空且不超过200字符',
      400,
      'VALIDATION_ERROR',
    );
  const optional = (value: string | null, max: number, label: string) => {
    if (value !== null && typeof value !== 'string')
      throw new ApiError(`${label}无效`, 400, 'VALIDATION_ERROR');
    const trimmed = value?.trim() ?? '';
    if (trimmed.length > max)
      throw new ApiError(`${label}超出长度上限`, 400, 'VALIDATION_ERROR');
    return trimmed || null;
  };
  const body = {
    kind: input.kind,
    name,
    idNo: optional(input.idNo, 100, '证件号码'),
    phone: optional(input.phone, 100, '联系电话'),
    address: optional(input.address, 500, '联系地址'),
    legalRepresentative: optional(input.legalRepresentative, 200, '法定代表人'),
    idempotencyKey: input.idempotencyKey,
  };
  const response = await requestJson(
    `/cases/${encodeURIComponent(id)}/defendants`,
    {
      ...writeRequestOptions(input.idempotencyKey, options),
      method: 'POST',
      body,
    },
  );
  if (!record(response))
    throw new ApiError('被告登记结果无效', 502, 'INVALID_RESPONSE');
  const row = response;
  if (
    row.caseId !== id ||
    typeof row.defendantId !== 'string' ||
    typeof row.contactRevision !== 'number' ||
    typeof row.recordedAt !== 'string'
  )
    throw new ApiError('被告登记结果无效', 502, 'INVALID_RESPONSE');
  return {
    caseId: id,
    defendantId: row.defendantId,
    contactRevision: row.contactRevision,
    recordedAt: row.recordedAt,
  };
}

export type ResponsibleUserCandidate = {
  id: string;
  displayName: string;
  canReadCases: boolean;
};

export async function listResponsibleCandidates(
  caseId: string,
  options: RequestOptions = {},
): Promise<ResponsibleUserCandidate[]> {
  if (!uuidV4(caseId))
    throw new ApiError('案件编号无效', 400, 'VALIDATION_ERROR');
  const response = await requestJson(
    `/cases/${encodeURIComponent(caseId)}/responsible-candidates`,
    options,
  );
  if (!Array.isArray(response))
    throw new ApiError('候选运营结果无效', 502, 'INVALID_RESPONSE');
  return response.map((entry) => {
    if (
      !record(entry) ||
      typeof entry.id !== 'string' ||
      typeof entry.displayName !== 'string' ||
      typeof entry.canReadCases !== 'boolean'
    )
      throw new ApiError('候选运营结果无效', 502, 'INVALID_RESPONSE');
    return {
      id: entry.id,
      displayName: entry.displayName,
      canReadCases: entry.canReadCases,
    };
  });
}

export type ChangeResponsibleUserInput = {
  userId: string;
  reason: string | null;
  idempotencyKey: string;
};
export type ChangeResponsibleUserResult = {
  caseId: string;
  responsibleUserId: string;
  responsibilityEpoch: number;
  recordedAt: string;
};

export async function changeCaseResponsibleUser(
  caseId: string,
  input: ChangeResponsibleUserInput,
  options: RequestOptions = {},
): Promise<ChangeResponsibleUserResult> {
  if (
    !uuidV4(caseId) ||
    !uuidV4(input.userId) ||
    !validIdempotencyKey(input.idempotencyKey)
  )
    throw new ApiError('移交信息无效', 400, 'VALIDATION_ERROR');
  const reason = input.reason?.trim() || null;
  if (reason !== null && reason.length > 500)
    throw new ApiError('移交原因不超过500字符', 400, 'VALIDATION_ERROR');
  const response = await requestJson(
    `/cases/${encodeURIComponent(caseId)}/responsible-user`,
    {
      ...writeRequestOptions(input.idempotencyKey, options),
      method: 'POST',
      body: {
        userId: input.userId,
        reason,
        idempotencyKey: input.idempotencyKey,
      },
    },
  );
  if (
    !record(response) ||
    response.caseId !== caseId ||
    typeof response.responsibleUserId !== 'string' ||
    typeof response.responsibilityEpoch !== 'number' ||
    typeof response.recordedAt !== 'string'
  )
    throw new ApiError('移交结果无效', 502, 'INVALID_RESPONSE');
  return {
    caseId,
    responsibleUserId: response.responsibleUserId,
    responsibilityEpoch: response.responsibilityEpoch,
    recordedAt: response.recordedAt,
  };
}

export async function removeCaseDefendant(
  caseId: string,
  defendantId: string,
  options: RequestOptions = {},
): Promise<{ caseId: string; defendantId: string }> {
  if (!uuidV4(caseId) || !uuidV4(defendantId))
    throw new ApiError('被告编号无效', 400, 'VALIDATION_ERROR');
  const response = await requestJson(
    `/cases/${encodeURIComponent(caseId)}/defendants/${encodeURIComponent(defendantId)}`,
    { ...options, method: 'DELETE' },
  );
  if (
    !record(response) ||
    response.caseId !== caseId ||
    response.defendantId !== defendantId
  )
    throw new ApiError('删除结果无效', 502, 'INVALID_RESPONSE');
  return { caseId, defendantId };
}

const LEAD_CASE_TYPES = [
  'CIVIL',
  'CRIMINAL',
  'ADMINISTRATIVE',
  'INVESTIGATION',
  'NOTARIZATION',
  'HEARING_REPRESENTATION',
] as const;
const INFRINGEMENT_TYPES = [
  'TRADEMARK',
  'SOFTWARE_COPYRIGHT',
  'ART_COPYRIGHT',
  'AUDIOVISUAL_COPYRIGHT',
  'TEXT_COPYRIGHT',
  'INVENTION_PATENT',
  'DESIGN_PATENT',
  'UTILITY_MODEL_PATENT',
  'UNFAIR_COMPETITION',
  'NETWORK_DISSEMINATION',
  'PORTRAIT_RIGHT',
  'OTHER',
] as const;

export type ChangeCaseTypesInput = {
  caseType: (typeof LEAD_CASE_TYPES)[number];
  infringementTypes: Array<(typeof INFRINGEMENT_TYPES)[number]>;
  reason: string;
  idempotencyKey: string;
};
export type ChangeCaseTypesResult = {
  caseId: string;
  leadId: string;
  caseType: string;
  infringementTypes: string[];
  affectedCaseCount: number;
  recordedAt: string;
};

export async function changeCaseTypes(
  caseId: string,
  input: ChangeCaseTypesInput,
  options: RequestOptions = {},
): Promise<ChangeCaseTypesResult> {
  if (!uuidV4(caseId) || !validIdempotencyKey(input.idempotencyKey))
    throw new ApiError('案件类型更正无效', 400, 'VALIDATION_ERROR');
  if (!LEAD_CASE_TYPES.includes(input.caseType))
    throw new ApiError('案件类型无效', 400, 'VALIDATION_ERROR');
  const types = [...new Set(input.infringementTypes)];
  if (
    types.length === 0 ||
    types.some((type) => !INFRINGEMENT_TYPES.includes(type))
  )
    throw new ApiError('侵权类型无效', 400, 'VALIDATION_ERROR');
  const reason = input.reason.trim();
  if (!reason || reason.length > 500)
    throw new ApiError(
      '更正原因不能为空且不超过500字符',
      400,
      'VALIDATION_ERROR',
    );
  const response = await requestJson(
    `/cases/${encodeURIComponent(caseId)}/case-types`,
    {
      ...writeRequestOptions(input.idempotencyKey, options),
      method: 'POST',
      body: {
        caseType: input.caseType,
        infringementTypes: types,
        reason,
        idempotencyKey: input.idempotencyKey,
      },
    },
  );
  if (
    !record(response) ||
    response.caseId !== caseId ||
    typeof response.leadId !== 'string' ||
    typeof response.caseType !== 'string' ||
    !Array.isArray(response.infringementTypes) ||
    typeof response.affectedCaseCount !== 'number' ||
    typeof response.recordedAt !== 'string'
  )
    throw new ApiError('类型更正结果无效', 502, 'INVALID_RESPONSE');
  return {
    caseId,
    leadId: response.leadId,
    caseType: response.caseType,
    infringementTypes: response.infringementTypes.filter(
      (entry): entry is string => typeof entry === 'string',
    ),
    affectedCaseCount: response.affectedCaseCount,
    recordedAt: response.recordedAt,
  };
}

export type CaseTypesContext = {
  leadId: string | null;
  affectedCaseCount: number;
};

export async function getCaseTypesContext(
  caseId: string,
  options: RequestOptions = {},
): Promise<CaseTypesContext> {
  if (!uuidV4(caseId))
    throw new ApiError('案件编号无效', 400, 'VALIDATION_ERROR');
  const response = await requestJson(
    `/cases/${encodeURIComponent(caseId)}/case-types-context`,
    options,
  );
  if (
    !record(response) ||
    (response.leadId !== null && typeof response.leadId !== 'string') ||
    typeof response.affectedCaseCount !== 'number'
  )
    throw new ApiError('类型影响范围无效', 502, 'INVALID_RESPONSE');
  return {
    leadId: response.leadId,
    affectedCaseCount: response.affectedCaseCount,
  };
}

export async function setCaseDefendantDisabled(
  caseId: string,
  defendantId: string,
  disabled: boolean,
  options: RequestOptions = {},
): Promise<{ caseId: string; defendantId: string; disabledAt: string | null }> {
  if (!uuidV4(caseId) || !uuidV4(defendantId))
    throw new ApiError('被告编号无效', 400, 'VALIDATION_ERROR');
  const response = await requestJson(
    `/cases/${encodeURIComponent(caseId)}/defendants/${encodeURIComponent(defendantId)}/${disabled ? 'disable' : 'enable'}`,
    { ...options, method: 'POST' },
  );
  if (
    !record(response) ||
    response.caseId !== caseId ||
    response.defendantId !== defendantId ||
    (response.disabledAt !== null && typeof response.disabledAt !== 'string')
  )
    throw new ApiError('停用结果无效', 502, 'INVALID_RESPONSE');
  return {
    caseId,
    defendantId,
    disabledAt: response.disabledAt,
  };
}

export type CaseDisclosureInput = {
  license?: string | null;
  entityName?: string | null;
  address?: string | null;
  entityType?: string | null;
  idNumber?: string | null;
  legalPerson?: string | null;
  phone?: string | null;
  emergencyPhone?: string | null;
  extraInfo?: string | null;
  salesAmount?: string | null;
  disclosedOn?: string | null;
};

/** 维护案件的披露信息（历史迁移快照的更正入口）。 */
export async function updateCaseDisclosure(
  id: string,
  input: CaseDisclosureInput,
  options: RequestOptions = {},
): Promise<{ id: string }> {
  return (await requestJson(`/cases/${encodeURIComponent(id)}/disclosure`, {
    ...options,
    method: 'PATCH',
    body: input,
  })) as { id: string };
}

/** 清空案件的披露信息。 */
export async function deleteCaseDisclosure(
  id: string,
  options: RequestOptions = {},
): Promise<{ id: string }> {
  return (await requestJson(`/cases/${encodeURIComponent(id)}/disclosure`, {
    ...options,
    method: 'DELETE',
  })) as { id: string };
}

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

export type CaseLegacyProductEditItem = {
  legacyTortId?: string;
  title: string | null;
  url: string | null;
  quantity: number;
  unitPrice: string;
  commentCount: number;
  tortNotes?: string | null;
  orderSpecs?: string | null;
  orderAmount?: string | null;
  orderExpress?: string | null;
  orderTracking?: string | null;
  orderStatus?: string | null;
  exhibitNumber?: string | null;
  exhibitShelf?: string | null;
  exhibitOutbound?: string | null;
  returnAmount?: string | null;
  returnShipping?: string | null;
};

/** 维护旧库迁移带入的补充信息。 */
export async function updateCaseLegacyFacts(
  id: string,
  input: CaseLegacyFactsInput,
  options: RequestOptions = {},
): Promise<{ id: string }> {
  return (await requestJson(`/cases/${encodeURIComponent(id)}/legacy-facts`, {
    ...options,
    method: 'PATCH',
    body: input,
  })) as { id: string };
}

export type CaseSectionEditSection =
  | 'case-info'
  | 'lead-info'
  | 'first-instance'
  | 'second-instance'
  | 'judgment'
  | 'execution'
  | 'closure-info';

export type CaseSectionEditInput = {
  section: CaseSectionEditSection;
  reason?: string | null;
  fields: Record<string, string | null>;
};

export type CaseSectionEditRecord = {
  id: string;
  action: string;
  section: string | null;
  sectionLabel: string | null;
  reason: string | null;
  changes: Array<{
    key: string;
    label: string;
    before: string | null;
    after: string | null;
  }>;
  recordedAt: string;
  actorName: string | null;
};

/** 案件卡片更正留痕（仅内部账号可读）。 */
export async function listCaseSectionEdits(
  id: string,
  options: RequestOptions = {},
): Promise<CaseSectionEditRecord[]> {
  const data = await getJson(
    `/cases/${encodeURIComponent(id)}/section-edits`,
    options,
  );
  if (!Array.isArray(data) || !data.every(validCaseSectionEditRecord))
    throw invalidResponse();
  return data as CaseSectionEditRecord[];
}

function validCaseSectionEditRecord(value: unknown): boolean {
  if (!record(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.action === 'string' &&
    (value.section === null || typeof value.section === 'string') &&
    (value.sectionLabel === null || typeof value.sectionLabel === 'string') &&
    (value.reason === null || typeof value.reason === 'string') &&
    typeof value.recordedAt === 'string' &&
    (value.actorName === null || typeof value.actorName === 'string') &&
    Array.isArray(value.changes) &&
    value.changes.every(
      (change) =>
        record(change) &&
        typeof change.key === 'string' &&
        typeof change.label === 'string' &&
        (change.before === null || typeof change.before === 'string') &&
        (change.after === null || typeof change.after === 'string'),
    )
  );
}

/** 折叠卡片原位更正：只写该卡片负责的补充字段，并留下审计事件。 */
export async function updateCaseSectionEdits(
  id: string,
  input: CaseSectionEditInput,
  options: RequestOptions = {},
): Promise<{
  id: string;
  updatedCount: number;
  auditEventId: string | null;
}> {
  const data = await requestJson(
    `/cases/${encodeURIComponent(id)}/section-edits`,
    {
      ...options,
      method: 'PATCH',
      body: input,
    },
  );
  if (
    !record(data) ||
    typeof data.id !== 'string' ||
    typeof data.updatedCount !== 'number' ||
    (data.auditEventId !== null && typeof data.auditEventId !== 'string')
  )
    throw invalidResponse();
  return data as unknown as {
    id: string;
    updatedCount: number;
    auditEventId: string | null;
  };
}

/** 维护历史迁移案件涉案商品明细。 */
export async function updateCaseLegacyProducts(
  id: string,
  products: CaseLegacyProductEditItem[],
  options: RequestOptions = {},
): Promise<{ id: string }> {
  return (await requestJson(
    `/cases/${encodeURIComponent(id)}/legacy-products`,
    {
      ...options,
      method: 'PATCH',
      body: { products },
    },
  )) as { id: string };
}

/** 撤销归档：退回待归档，回退后可继续修改资料。 */
export async function revokeCaseArchive(
  id: string,
  reason: string,
  options: RequestOptions = {},
): Promise<{ id: string; stage: string }> {
  return (await requestJson(
    `/cases/${encodeURIComponent(id)}/archive-revocation`,
    {
      ...options,
      method: 'POST',
      body: { reason },
    },
  )) as { id: string; stage: string };
}

/** 卡片原位更正案件进展（仅限非结案/非归档阶段）。 */
export async function updateCaseStage(
  id: string,
  input: { stage: CaseStage; reason?: string | null },
  options: RequestOptions = {},
): Promise<{
  id: string;
  stage: CaseStage;
  version: number;
  auditEventId: string | null;
}> {
  const data = await requestJson(`/cases/${encodeURIComponent(id)}/stage`, {
    ...options,
    method: 'PATCH',
    body: input,
  });
  if (
    !record(data) ||
    typeof data.id !== 'string' ||
    !validStage(data.stage) ||
    typeof data.version !== 'number' ||
    (data.auditEventId !== null && typeof data.auditEventId !== 'string')
  )
    throw invalidResponse();
  return data as unknown as {
    id: string;
    stage: CaseStage;
    version: number;
    auditEventId: string | null;
  };
}
