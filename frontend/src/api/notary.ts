import { ApiError, getJson, requestJson, type RequestOptions } from './http';
import type {
  InfringementType,
  LeadCaseType,
  LeadPlatform,
  LeadProduct,
  LeadSource,
} from './leads';
import type { CaseStage } from './cases';

export type NotaryOffice = {
  id: string;
  name: string;
  status: 'ACTIVE';
};

export type NotaryOfficeList = {
  items: NotaryOffice[];
  capabilities: { create: boolean };
};

export const notaryListStages = [
  'PENDING_EVIDENCE',
  'WAITING_UNBOX',
  'UNBOX_REVIEW',
  'ISSUANCE_DECISION',
  'WAITING_CERTIFICATE',
  'WAITING_RETURN',
  'ARCHIVED',
] as const;
export type NotaryListStage = (typeof notaryListStages)[number];
export type NotaryDisplayFee =
  | { state: 'UNRECORDED' | 'PENDING'; amount: null }
  | { state: 'KNOWN'; amount: string };
export type NotaryDisplayCapabilities = {
  proxyIssueCertificate?: boolean;
  archiveMatter?: boolean;
  recordEvidence: boolean;
  recordOpening: boolean;
  reviewOpening: boolean;
  decideIssuance: boolean;
  archiveReturn: boolean;
};
export type NotaryMatterDisplay = {
  sourceSummary: {
    customer: { id: string; name: string };
    rightsHolder: { id: string; name: string };
    platform: LeadPlatform;
    shopName: string;
    shopExternalId: string | null;
  };
  transferredAt: string;
  evidenceAt: string | null;
  openingSummary: null | {
    photoCount: number;
    senderName: string | null;
    senderPhone: string | null;
    senderAddress: string | null;
  };
  certificateSummary: null | {
    id: string;
    certificateNo: string;
    certificateDate: string;
    issuedAt: string;
    needDisclose: boolean;
    disclosureInfo?: string;
  };
  fees: {
    notary: NotaryDisplayFee;
    investigation: NotaryDisplayFee;
    /** 样品费净值：取证登记金额 − 待退货阶段登记的退款合计。 */
    sample: NotaryDisplayFee;
    /** 原样品费（登记值），不被退款覆盖。 */
    originalSampleFee: NotaryDisplayFee;
    sampleRefund: NotaryDisplayFee;
  };
  linkedCase: null | { id: string; businessNo: string; stage: CaseStage };
  capabilities: NotaryDisplayCapabilities;
};
export type NotaryCertificateFile = NotaryOpeningPhoto & {
  purpose: 'NOTARY_CERTIFICATE' | 'NOTARY_DISCLOSURE';
};
export type NotaryMatterListItem = NotaryMatterDisplay & {
  id: string;
  businessNo: string;
  stage: NotaryListStage;
  createdAt: string;
  sourceLead: { id: string; businessNo: string };
  notaryOffice: { id: string; name: string };
};
export type NotaryMatterList = {
  items: NotaryMatterListItem[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<NotaryListStage, number>;
};

export type CreateNotaryMatterInput = {
  selectedProductIds: string[];
  selectedContentVersionIds: string[];
  notaryOfficeId: string;
  evidenceMode: 'ONLINE_PURCHASE';
  batchPurpose: string;
  expectedVersion: number;
  createNewBatch?: boolean;
};

export type NotaryMatterResult = {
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

export type NotaryEvidenceLogistics = {
  id: string;
  companyState: 'PRESENT' | 'NONE';
  companyValue: string | null;
  trackingState: 'PRESENT' | 'NONE';
  trackingValue: string | null;
};

export type NotaryEvidence = {
  evidenceAt: string;
  sampleFeeState: 'KNOWN' | 'PENDING';
  sampleFeeAmount: string | null;
  recordedAt: string;
  recordedByUserId: string;
  logistics: NotaryEvidenceLogistics[];
};
export type NotaryEvidenceDraft = {
  shopName: string | null;
  evidenceAt: string | null;
  sampleFeeAmount: string | null;
  logistics: Array<Omit<NotaryEvidenceLogistics, 'id'>>;
};

export type NotaryEvidenceEditValue = {
  evidenceAt: string;
  logistics: NotaryEvidenceLogistics[];
};
export type NotaryOpeningSenderEditValue = {
  senderName: string | null;
  senderPhone: string | null;
  senderAddress: string | null;
};
export type NotaryRecordEditHistory<T> = {
  correctionId: string;
  revision: number;
  correctionReason: string;
  actorUserId: string;
  recordedAt: string;
  before: T;
  after: T;
};
export type NotaryRecordEditGroup<T> = {
  canCorrect: boolean;
  revision: number;
  original: T;
  effective: T;
  history: NotaryRecordEditHistory<T>[];
};
export type NotaryRecordEdits = {
  evidence: NotaryRecordEditGroup<NotaryEvidenceEditValue> | null;
  openingSender: NotaryRecordEditGroup<NotaryOpeningSenderEditValue> | null;
};
export type NotaryRecordCorrectionResult = {
  matterId: string;
  correctionId: string;
  kind: 'EVIDENCE' | 'OPENING_SENDER';
  revision: number;
  recordedAt: string;
};
export type CorrectNotaryEvidenceInput = {
  expectedVersion: number;
  expectedRevision: number;
  correctionReason: string;
  evidenceAt: string;
  logistics: Array<Omit<NotaryEvidenceLogistics, 'id'>>;
};
export type CorrectNotaryOpeningSenderInput = {
  expectedVersion: number;
  expectedRevision: number;
  correctionReason: string;
  senderName: string | null;
  senderPhone: string | null;
  senderAddress: string | null;
};

export type NotaryOpeningPhoto = {
  materialId: string;
  contentVersionId: string;
  originalFilename: string;
  mimeType: string;
};

export type NotaryOpening = {
  senderName: string | null;
  senderPhone: string | null;
  senderAddress: string | null;
  recordedAt: string;
  recordedByUserId: string;
  photos: NotaryOpeningPhoto[];
};

export type RecordNotaryOpeningInput = {
  expectedVersion: number;
  contentVersionIds: string[];
  senderName?: string;
  senderPhone?: string;
  senderAddress?: string;
};

export type RecordNotaryOpeningResult = {
  id: string;
  stage: 'UNBOX_REVIEW';
  version: number;
  opening: Pick<
    NotaryOpening,
    | 'senderName'
    | 'senderPhone'
    | 'senderAddress'
    | 'recordedAt'
    | 'recordedByUserId'
  > & {
    photos: Array<Pick<NotaryOpeningPhoto, 'materialId' | 'contentVersionId'>>;
  };
};

export type OpeningReviewResult = 'INFRINGEMENT' | 'NO_INFRINGEMENT';
export type NotaryOpeningReviewDecision = {
  result: OpeningReviewResult;
  reason: string | null;
  actorKind: 'INTERNAL' | 'CLIENT';
  actorDisplayName: string;
  decidedAt: string;
  archivedAt: string | null;
};
export type NotaryIssuanceDecision = {
  decision: 'ISSUE' | 'NO_ISSUE';
  openingRemark?: string | null;
  actorDisplayName: string;
  decidedAt: string;
};
export type NotaryReturnChoice = 'RETURN' | 'KEEP' | 'REFUND_ONLY';
export type NotaryReturnPartyKind = 'CUSTOMER' | 'FIRM' | 'MERCHANT' | 'OTHER';
export type NotaryReturnAmountInput =
  | {
      state: 'KNOWN';
      amount: string;
      partyKind?: NotaryReturnPartyKind;
      partyName?: string;
    }
  | { state: 'PENDING' };
export type NotaryReturnAmountSummary = {
  state: 'KNOWN' | 'PENDING';
  amount: string | null;
  partyKind: NotaryReturnPartyKind | null;
  partyName: string | null;
};
export type NotaryReturnArchiveSummary = {
  returnChoice: NotaryReturnChoice | null;
  archiveReason: string;
  archivedAt: string;
  actorDisplayName: string;
  refund: NotaryReturnAmountSummary | null;
  freight: NotaryReturnAmountSummary | null;
  archiveType?: NotaryArchiveType | null;
  archiveDate?: string | null;
  notaryFeeAmount?: string | null;
  sampleFeeAmount?: string | null;
};
export type ArchiveNotaryReturnInput = {
  returnChoice?: NotaryReturnChoice;
  refund?: NotaryReturnAmountInput;
  freight?: NotaryReturnAmountInput;
  archiveReason: string;
  notaryFeeAmount?: string;
  sampleFeeAmount?: string;
  archiveDate?: string;
  archiveType?: NotaryArchiveType;
  expectedVersion: number;
};
export type NotaryArchiveType =
  | 'LINK_REMOVED'
  | 'NO_INFRINGEMENT_INFORMATION'
  | 'NO_EVIDENCE'
  | 'NOT_SHIPPED_REFUND_ONLY'
  | 'RECEIVED_KEEP'
  | 'RECEIVED_RETURN_REFUND';
export type ArchiveNotaryReturnResponse = {
  id: string;
  stage: 'ARCHIVED';
  version: number;
  returnArchive: NotaryReturnArchiveSummary;
};
export type DecideNotaryIssuanceInput = {
  decision: 'ISSUE' | 'NO_ISSUE';
  openingRemark?: string | null;
  expectedVersion: number;
};
export type DecideNotaryIssuanceResponse = {
  id: string;
  stage: 'WAITING_CERTIFICATE' | 'WAITING_RETURN';
  version: number;
  issuanceDecision: NotaryIssuanceDecision;
};
export type ReviewNotaryOpeningInput = {
  result: OpeningReviewResult;
  reason?: string;
  expectedVersion: number;
};
export type ReviewNotaryOpeningResponse = {
  id: string;
  stage: 'ISSUANCE_DECISION' | 'ARCHIVED';
  version: number;
  reviewDecision: NotaryOpeningReviewDecision;
};
export type NotaryReturnArchiveResponse = ArchiveNotaryReturnResponse;

type RecordNotaryEvidenceBaseInput = {
  shopName?: string;
  expectedRoutineRevision?: number;
  evidenceAt: string;
  logistics: Array<Omit<NotaryEvidenceLogistics, 'id'>>;
  expectedVersion: number;
};

export type RecordNotaryEvidenceInput = RecordNotaryEvidenceBaseInput &
  (
    | { sampleFeeState: 'KNOWN'; sampleFeeAmount: string }
    | { sampleFeeState: 'PENDING'; sampleFeeAmount?: never }
  );
export type SaveNotaryEvidenceDraftInput = {
  shopName: string | null;
  evidenceAt: string | null;
  sampleFeeAmount: string | null;
  logistics: Array<Omit<NotaryEvidenceLogistics, 'id'>>;
  expectedVersion: number;
};

export type RecordNotaryEvidenceResult = {
  id: string;
  stage: 'WAITING_UNBOX';
  version: number;
  evidence: NotaryEvidence;
};

export type NotaryMatterDetail = Omit<NotaryMatterResult, 'stage'> &
  NotaryMatterDisplay & {
    detailFacts?: NotaryDetailFacts;
    /** 旧库迁移补充信息（只读展示）。 */
    legacyNotarization?: {
      type: string | null;
      platform: string | null;
      number: string | null;
      uploadOn: string | null;
      openOn: string | null;
      confirmOn: string | null;
      approveOn: string | null;
      issueOn: string | null;
      office: string | null;
      senderName: string | null;
      senderPhone: string | null;
      senderAddress: string | null;
      senderTracking: string | null;
      checkOpinion: string | null;
      checkNote: string | null;
      checkResult: string | null;
      checkInfo: string | null;
    } | null;
    disclosureRequired?: boolean;
    certificateFiles: NotaryCertificateFile[];
    stage:
      | 'PENDING_EVIDENCE'
      | 'WAITING_UNBOX'
      | 'UNBOX_REVIEW'
      | 'ISSUANCE_DECISION'
      | 'WAITING_CERTIFICATE'
      | 'WAITING_RETURN'
      | 'ARCHIVED';
    version: number;
    routineRevision?: number;
    capabilities: {
      recordEvidence: boolean;
      recordOpening: boolean;
      reviewOpening: boolean;
      decideIssuance: boolean;
      archiveReturn: boolean;
      archiveMatter?: boolean;
      proxyIssueCertificate?: boolean;
    };
    evidence: NotaryEvidence | null;
    evidenceDraft?: NotaryEvidenceDraft | null;
    opening: NotaryOpening | null;
    reviewDecision: NotaryOpeningReviewDecision | null;
    issuanceDecision: NotaryIssuanceDecision | null;
    returnArchive: NotaryReturnArchiveSummary | null;
    recordEdits?: NotaryRecordEdits;
    sourceLead: { id: string; businessNo: string };
    selectedProducts: LeadProduct[];
    selectedMaterials: Array<{
      materialId: string;
      contentVersionId: string;
      originalFilename: string;
      mimeType: string;
    }>;
  };

export type NotaryDetailFacts = {
  source: {
    snapshotState: 'KNOWN' | 'UNKNOWN_LEGACY';
    snapshotFields: 'TRANSFER_SNAPSHOT';
    caseType: LeadCaseType | null;
    source: LeadSource | null;
    foundAt: string | null;
    platform: LeadPlatform | null;
    shopName: string | null;
    shopExternalId: { value: string | null; provenance: 'CURRENT_LEAD' };
    needDisclose: { value: boolean | null; provenance: 'CURRENT_LEAD' };
    responsibleOperator: {
      id: string;
      name: string | null;
      provenance: 'CURRENT_NAME';
    };
    infringements: { values: InfringementType[]; provenance: 'CURRENT_LEAD' };
    remark: { value: string | null; provenance: 'CURRENT_LEAD' };
    leadPushedAt: string | null;
    screenshots: NotaryOpeningPhoto[];
    screenshotProvenance: 'TRANSFER_SNAPSHOT';
  };
  leadReview:
    | { state: 'UNKNOWN_LEGACY' }
    | {
        state: 'KNOWN';
        result: 'INFRINGEMENT';
        actorKind: 'CLIENT' | 'INTERNAL_PROXY';
        actorDisplayName: string;
        decidedAt: string;
        reason: string | null;
      };
  archive: null | {
    kind: 'OPENING_NO_INFRINGEMENT' | 'RETURN' | 'CERTIFICATE';
    occurredAt: string;
  };
  productEstimate: {
    amount: string;
    label: 'ESTIMATE';
    provenance: 'TRANSFER_SNAPSHOT' | 'CURRENT_NOTARY_ROUTINE';
  };
  feeTotals: {
    disclosure: NotaryDisplayFee;
    knownSubtotal: string;
    confirmedTotal: string | null;
  };
};

function isLogistics(value: unknown): value is NotaryEvidenceLogistics {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    (value.companyState === 'PRESENT' || value.companyState === 'NONE') &&
    (value.trackingState === 'PRESENT' || value.trackingState === 'NONE') &&
    (value.companyState === 'PRESENT'
      ? typeof value.companyValue === 'string' &&
        value.companyValue.trim().length > 0
      : value.companyValue === null) &&
    (value.trackingState === 'PRESENT'
      ? typeof value.trackingValue === 'string' &&
        value.trackingValue.trim().length > 0
      : value.trackingValue === null)
  );
}

function isEvidence(
  value: unknown,
  allowEmptyLogistics = false,
): value is NotaryEvidence {
  return (
    isRecord(value) &&
    typeof value.evidenceAt === 'string' &&
    isCalendarDate(value.evidenceAt) &&
    (value.sampleFeeState === 'KNOWN' || value.sampleFeeState === 'PENDING') &&
    (value.sampleFeeState === 'KNOWN'
      ? isMoney(value.sampleFeeAmount)
      : value.sampleFeeAmount === null) &&
    typeof value.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.recordedAt)) &&
    typeof value.recordedByUserId === 'string' &&
    value.recordedByUserId.length > 0 &&
    Array.isArray(value.logistics) &&
    (allowEmptyLogistics || value.logistics.length > 0) &&
    value.logistics.every(isLogistics)
  );
}

function isEvidenceEditValue(value: unknown): value is NotaryEvidenceEditValue {
  return (
    isRecord(value) &&
    exactKeys(value, ['evidenceAt', 'logistics']) &&
    typeof value.evidenceAt === 'string' &&
    isCalendarDate(value.evidenceAt) &&
    Array.isArray(value.logistics) &&
    value.logistics.length > 0 &&
    value.logistics.every(
      (row) =>
        isRecord(row) &&
        exactKeys(row, [
          'id',
          'companyState',
          'companyValue',
          'trackingState',
          'trackingValue',
        ]) &&
        isLogistics(row),
    )
  );
}

function isOpeningSenderEditValue(
  value: unknown,
): value is NotaryOpeningSenderEditValue {
  return (
    isRecord(value) &&
    exactKeys(value, ['senderName', 'senderPhone', 'senderAddress']) &&
    (value.senderName === null || typeof value.senderName === 'string') &&
    (value.senderPhone === null || typeof value.senderPhone === 'string') &&
    (value.senderAddress === null || typeof value.senderAddress === 'string')
  );
}

function isRecordEditGroup<T>(
  value: unknown,
  isValue: (candidate: unknown) => candidate is T,
): value is NotaryRecordEditGroup<T> {
  if (
    !isRecord(value) ||
    !exactKeys(value, [
      'canCorrect',
      'revision',
      'original',
      'effective',
      'history',
    ]) ||
    typeof value.canCorrect !== 'boolean' ||
    !Number.isInteger(value.revision) ||
    (value.revision as number) < 0 ||
    !isValue(value.original) ||
    !isValue(value.effective) ||
    !Array.isArray(value.history) ||
    value.history.length !== value.revision
  )
    return false;
  return value.history.every(
    (entry, index) =>
      isRecord(entry) &&
      exactKeys(entry, [
        'correctionId',
        'revision',
        'correctionReason',
        'actorUserId',
        'recordedAt',
        'before',
        'after',
      ]) &&
      typeof entry.correctionId === 'string' &&
      entry.correctionId.length > 0 &&
      entry.revision === index + 1 &&
      typeof entry.correctionReason === 'string' &&
      entry.correctionReason.trim().length > 0 &&
      entry.correctionReason === entry.correctionReason.trim() &&
      typeof entry.actorUserId === 'string' &&
      entry.actorUserId.length > 0 &&
      typeof entry.recordedAt === 'string' &&
      !Number.isNaN(Date.parse(entry.recordedAt)) &&
      isValue(entry.before) &&
      isValue(entry.after),
  );
}

function isRecordEdits(value: unknown): value is NotaryRecordEdits {
  return (
    isRecord(value) &&
    exactKeys(value, ['evidence', 'openingSender']) &&
    (value.evidence === null ||
      isRecordEditGroup(value.evidence, isEvidenceEditValue)) &&
    (value.openingSender === null ||
      isRecordEditGroup(value.openingSender, isOpeningSenderEditValue))
  );
}

function isOpeningPhoto(value: unknown): value is NotaryOpeningPhoto {
  return (
    isRecord(value) &&
    typeof value.materialId === 'string' &&
    value.materialId.length > 0 &&
    typeof value.contentVersionId === 'string' &&
    value.contentVersionId.length > 0 &&
    typeof value.originalFilename === 'string' &&
    value.originalFilename.length > 0 &&
    typeof value.mimeType === 'string' &&
    ['image/jpeg', 'image/png', 'image/webp'].includes(value.mimeType)
  );
}

function isOpening(
  value: unknown,
  allowEmptyPhotos = false,
): value is NotaryOpening {
  return (
    isRecord(value) &&
    (value.senderName === null || typeof value.senderName === 'string') &&
    (value.senderPhone === null || typeof value.senderPhone === 'string') &&
    (value.senderAddress === null || typeof value.senderAddress === 'string') &&
    typeof value.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.recordedAt)) &&
    typeof value.recordedByUserId === 'string' &&
    value.recordedByUserId.length > 0 &&
    Array.isArray(value.photos) &&
    (allowEmptyPhotos || value.photos.length > 0) &&
    value.photos.every(isOpeningPhoto)
  );
}

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function exactKeys(
  value: Record<string, unknown>,
  keys: readonly string[],
): boolean {
  return (
    Object.keys(value).length === keys.length &&
    keys.every((key) => key in value)
  );
}

function nonBlank(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isDisplayFee(value: unknown): value is NotaryDisplayFee {
  return (
    isRecord(value) &&
    exactKeys(value, ['state', 'amount']) &&
    (value.state === 'KNOWN'
      ? typeof value.amount === 'string' &&
        /^(0|[1-9]\d{0,15})\.\d{2}$/u.test(value.amount)
      : (value.state === 'UNRECORDED' || value.state === 'PENDING') &&
        value.amount === null)
  );
}

function isNotaryDisplay(
  value: Record<string, unknown>,
): value is Record<string, unknown> & NotaryMatterDisplay {
  const source = value.sourceSummary;
  const opening = value.openingSummary;
  const certificate = value.certificateSummary;
  const fees = value.fees;
  const linked = value.linkedCase;
  const capabilities = value.capabilities;
  const platforms: readonly LeadPlatform[] = [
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
  ];
  const stages: readonly CaseStage[] = [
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
  return (
    isRecord(source) &&
    exactKeys(source, [
      'customer',
      'rightsHolder',
      'platform',
      'shopName',
      'shopExternalId',
    ]) &&
    isRecord(source.customer) &&
    exactKeys(source.customer, ['id', 'name']) &&
    nonBlank(source.customer.id) &&
    nonBlank(source.customer.name) &&
    isRecord(source.rightsHolder) &&
    exactKeys(source.rightsHolder, ['id', 'name']) &&
    nonBlank(source.rightsHolder.id) &&
    nonBlank(source.rightsHolder.name) &&
    platforms.some((platform) => platform === source.platform) &&
    nonBlank(source.shopName) &&
    (source.shopExternalId === null ||
      typeof source.shopExternalId === 'string') &&
    typeof value.transferredAt === 'string' &&
    isCalendarDate(value.transferredAt) &&
    (value.evidenceAt === null ||
      (typeof value.evidenceAt === 'string' &&
        isCalendarDate(value.evidenceAt))) &&
    (opening === null ||
      (isRecord(opening) &&
        exactKeys(opening, [
          'photoCount',
          'senderName',
          'senderPhone',
          'senderAddress',
        ]) &&
        Number.isSafeInteger(opening.photoCount) &&
        typeof opening.photoCount === 'number' &&
        opening.photoCount >= 0 &&
        [opening.senderName, opening.senderPhone, opening.senderAddress].every(
          (part) => part === null || typeof part === 'string',
        ))) &&
    (certificate === null ||
      (isRecord(certificate) &&
        exactKeys(certificate, [
          'id',
          'certificateNo',
          'certificateDate',
          'issuedAt',
          'needDisclose',
          ...(certificate.disclosureInfo === undefined
            ? []
            : ['disclosureInfo']),
        ]) &&
        nonBlank(certificate.id) &&
        nonBlank(certificate.certificateNo) &&
        typeof certificate.certificateDate === 'string' &&
        isCalendarDate(certificate.certificateDate) &&
        typeof certificate.issuedAt === 'string' &&
        !Number.isNaN(Date.parse(certificate.issuedAt)) &&
        typeof certificate.needDisclose === 'boolean' &&
        (certificate.disclosureInfo === undefined ||
          typeof certificate.disclosureInfo === 'string'))) &&
    isRecord(fees) &&
    exactKeys(fees, [
      'notary',
      'investigation',
      'sample',
      'originalSampleFee',
      'sampleRefund',
    ]) &&
    isDisplayFee(fees.notary) &&
    isDisplayFee(fees.investigation) &&
    isDisplayFee(fees.sample) &&
    isDisplayFee(fees.originalSampleFee) &&
    isDisplayFee(fees.sampleRefund) &&
    (linked === null ||
      (isRecord(linked) &&
        exactKeys(linked, ['id', 'businessNo', 'stage']) &&
        nonBlank(linked.id) &&
        nonBlank(linked.businessNo) &&
        stages.some((stage) => stage === linked.stage))) &&
    (linked === null || certificate !== null) &&
    isRecord(capabilities) &&
    exactKeys(capabilities, [
      'recordEvidence',
      'recordOpening',
      'reviewOpening',
      'decideIssuance',
      'archiveReturn',
      ...(capabilities.archiveMatter === undefined ? [] : ['archiveMatter']),
      ...(capabilities.proxyIssueCertificate === undefined
        ? []
        : ['proxyIssueCertificate']),
    ]) &&
    Object.values(capabilities).every((allowed) => typeof allowed === 'boolean')
  );
}

function isCertificateFile(value: unknown): value is NotaryCertificateFile {
  return (
    isRecord(value) &&
    exactKeys(value, [
      'materialId',
      'contentVersionId',
      'originalFilename',
      'mimeType',
      'purpose',
    ]) &&
    nonBlank(value.materialId) &&
    nonBlank(value.contentVersionId) &&
    nonBlank(value.originalFilename) &&
    typeof value.mimeType === 'string' &&
    ['application/pdf', 'image/jpeg', 'image/png'].includes(value.mimeType) &&
    (value.purpose === 'NOTARY_CERTIFICATE' ||
      value.purpose === 'NOTARY_DISCLOSURE')
  );
}

function isReviewDecision(
  value: unknown,
): value is NotaryOpeningReviewDecision {
  return (
    isRecord(value) &&
    exactKeys(value, [
      'result',
      'reason',
      'actorKind',
      'actorDisplayName',
      'decidedAt',
      'archivedAt',
    ]) &&
    (value.result === 'INFRINGEMENT' || value.result === 'NO_INFRINGEMENT') &&
    (value.reason === null || typeof value.reason === 'string') &&
    (value.actorKind === 'INTERNAL' || value.actorKind === 'CLIENT') &&
    typeof value.actorDisplayName === 'string' &&
    value.actorDisplayName.trim().length > 0 &&
    typeof value.decidedAt === 'string' &&
    !Number.isNaN(Date.parse(value.decidedAt)) &&
    (value.archivedAt === null ||
      (typeof value.archivedAt === 'string' &&
        !Number.isNaN(Date.parse(value.archivedAt))))
  );
}

function isIssuanceDecision(value: unknown): value is NotaryIssuanceDecision {
  return (
    isRecord(value) &&
    exactKeys(value, [
      'decision',
      ...(value.openingRemark === undefined ? [] : ['openingRemark']),
      'actorDisplayName',
      'decidedAt',
    ]) &&
    (value.decision === 'ISSUE' || value.decision === 'NO_ISSUE') &&
    (value.openingRemark === undefined ||
      value.openingRemark === null ||
      typeof value.openingRemark === 'string') &&
    typeof value.actorDisplayName === 'string' &&
    value.actorDisplayName.trim().length > 0 &&
    typeof value.decidedAt === 'string' &&
    !Number.isNaN(Date.parse(value.decidedAt))
  );
}

function isReturnAmountSummary(
  value: unknown,
): value is NotaryReturnAmountSummary {
  if (
    !isRecord(value) ||
    !exactKeys(value, ['state', 'amount', 'partyKind', 'partyName']) ||
    (value.state !== 'KNOWN' && value.state !== 'PENDING') ||
    (value.amount !== null && !isMoney(value.amount)) ||
    (value.partyKind !== null &&
      !['CUSTOMER', 'FIRM', 'MERCHANT', 'OTHER'].includes(
        value.partyKind as string,
      )) ||
    (value.partyName !== null &&
      (typeof value.partyName !== 'string' || !value.partyName.trim()))
  )
    return false;
  if (value.state === 'PENDING')
    return (
      value.amount === null &&
      value.partyKind === null &&
      value.partyName === null
    );
  if (value.amount === null) return false;
  const positive = Number(value.amount) > 0;
  return positive
    ? value.partyKind !== null &&
        (value.partyKind === 'OTHER'
          ? value.partyName !== null
          : value.partyName === null)
    : value.partyKind === null && value.partyName === null;
}

export function isNotaryReturnArchiveSummary(
  value: unknown,
): value is NotaryReturnArchiveSummary {
  return (
    isRecord(value) &&
    [
      'returnChoice',
      'archiveReason',
      'archivedAt',
      'actorDisplayName',
      'refund',
      'freight',
    ].every((key) => key in value) &&
    ['archiveType', 'archiveDate', 'notaryFeeAmount', 'sampleFeeAmount'].every(
      (key) =>
        !(key in value) ||
        value[key] === null ||
        typeof value[key] === 'string',
    ) &&
    (value.archiveType === undefined ||
      value.archiveType === null ||
      [
        'LINK_REMOVED',
        'NO_INFRINGEMENT_INFORMATION',
        'NO_EVIDENCE',
        'NOT_SHIPPED_REFUND_ONLY',
        'RECEIVED_KEEP',
        'RECEIVED_RETURN_REFUND',
      ].includes(String(value.archiveType))) &&
    exactKeys(value, [
      'returnChoice',
      'archiveReason',
      'archivedAt',
      'actorDisplayName',
      'refund',
      'freight',
      ...(value.archiveType === undefined ? [] : ['archiveType']),
      ...(value.archiveDate === undefined ? [] : ['archiveDate']),
      ...(value.notaryFeeAmount === undefined ? [] : ['notaryFeeAmount']),
      ...(value.sampleFeeAmount === undefined ? [] : ['sampleFeeAmount']),
    ]) &&
    (value.returnChoice === null ||
      ['RETURN', 'KEEP', 'REFUND_ONLY'].includes(
        value.returnChoice as string,
      )) &&
    typeof value.archiveReason === 'string' &&
    value.archiveReason.trim().length > 0 &&
    typeof value.archivedAt === 'string' &&
    !Number.isNaN(Date.parse(value.archivedAt)) &&
    typeof value.actorDisplayName === 'string' &&
    value.actorDisplayName.trim().length > 0 &&
    (value.refund === null || isReturnAmountSummary(value.refund)) &&
    (value.freight === null || isReturnAmountSummary(value.freight)) &&
    (value.returnChoice === null
      ? value.refund === null && value.freight === null
      : value.returnChoice === 'RETURN'
        ? value.refund !== null && value.freight !== null
        : value.returnChoice === 'REFUND_ONLY'
          ? value.refund !== null && value.freight === null
          : value.refund === null && value.freight === null) &&
    (value.returnChoice !== null || value.archiveType !== undefined) &&
    (value.archiveDate === undefined ||
      value.archiveDate === null ||
      (typeof value.archiveDate === 'string' &&
        isCalendarDate(value.archiveDate))) &&
    (value.notaryFeeAmount === undefined ||
      value.notaryFeeAmount === null ||
      isMoney(value.notaryFeeAmount)) &&
    (value.sampleFeeAmount === undefined ||
      value.sampleFeeAmount === null ||
      isMoney(value.sampleFeeAmount))
  );
}

export function isValidNotaryReturnAmountInput(
  value: NotaryReturnAmountInput,
): boolean {
  if (!value || typeof value !== 'object') return false;
  if (value.state === 'PENDING')
    return exactKeys(value as unknown as Record<string, unknown>, ['state']);
  if (
    value.state !== 'KNOWN' ||
    !isMoney(value.amount) ||
    !exactKeys(
      value as unknown as Record<string, unknown>,
      value.partyName !== undefined
        ? ['state', 'amount', 'partyKind', 'partyName']
        : value.partyKind !== undefined
          ? ['state', 'amount', 'partyKind']
          : ['state', 'amount'],
    )
  )
    return false;
  if (Number(value.amount) === 0)
    return value.partyKind === undefined && value.partyName === undefined;
  return (
    value.partyKind !== undefined &&
    ['CUSTOMER', 'FIRM', 'MERCHANT', 'OTHER'].includes(value.partyKind) &&
    (value.partyKind === 'OTHER'
      ? typeof value.partyName === 'string' && !!value.partyName.trim()
      : value.partyName === undefined)
  );
}

function issuanceDecisionMatchesStage(
  stage: unknown,
  decision: NotaryIssuanceDecision | null,
  returnArchive: NotaryReturnArchiveSummary | null = null,
  isLegacy = false,
): boolean {
  if (isLegacy && decision === null) return true;
  if (stage === 'ISSUANCE_DECISION') return decision === null;
  if (stage === 'WAITING_CERTIFICATE') return decision?.decision === 'ISSUE';
  if (stage === 'WAITING_RETURN') return decision?.decision === 'NO_ISSUE';
  if (stage === 'ARCHIVED' && returnArchive)
    return decision?.decision === 'NO_ISSUE';
  if (stage === 'ARCHIVED')
    return decision === null || decision.decision === 'ISSUE';
  return decision === null;
}

function decisionMatchesStage(
  stage: unknown,
  decision: NotaryOpeningReviewDecision | null,
  returnArchive: NotaryReturnArchiveSummary | null = null,
  issuanceDecision: NotaryIssuanceDecision | null = null,
  isLegacy = false,
): boolean {
  if (isLegacy && decision === null) return true;
  if (stage === 'UNBOX_REVIEW') return decision === null;
  const activeReview =
    decision !== null &&
    (decision.result === 'INFRINGEMENT' ||
      decision.result === 'NO_INFRINGEMENT') &&
    decision.archivedAt === null;
  if (
    stage === 'ISSUANCE_DECISION' ||
    stage === 'WAITING_CERTIFICATE' ||
    stage === 'WAITING_RETURN'
  )
    return activeReview;
  if (stage === 'ARCHIVED' && returnArchive)
    return (
      decision === null ||
      activeReview ||
      (decision.result === 'NO_INFRINGEMENT' &&
        decision.archivedAt === decision.decidedAt)
    );
  if (stage === 'ARCHIVED')
    return issuanceDecision?.decision === 'ISSUE'
      ? activeReview
      : decision?.result === 'NO_INFRINGEMENT' &&
          decision.archivedAt === decision.decidedAt;
  return decision === null;
}

function invalidResponse(): ApiError {
  return new ApiError('服务返回了无效的公证事项数据', 200, 'INVALID_RESPONSE');
}

function isOffice(value: unknown): value is NotaryOffice {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0 &&
    value.status === 'ACTIVE'
  );
}

function isMatterResult(value: unknown): value is NotaryMatterResult {
  // 历史迁移事项没有商品/材料快照，放宽非空要求
  if (isRecord(value) && isRecord(value.detailFacts)) {
    const facts = value.detailFacts;
    if (
      isRecord(facts.source) &&
      facts.source.snapshotState === 'UNKNOWN_LEGACY'
    )
      return legacyMatterResult(value);
  }
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.businessNo === 'string' &&
    typeof value.leadId === 'string' &&
    value.leadStatus === 'TRANSFERRED_TO_NOTARY' &&
    Number.isInteger(value.leadVersion) &&
    (value.leadVersion as number) >= 1 &&
    value.stage === 'PENDING_EVIDENCE' &&
    isRecord(value.notaryOffice) &&
    typeof value.notaryOffice.id === 'string' &&
    typeof value.notaryOffice.name === 'string' &&
    Array.isArray(value.selectedProductIds) &&
    value.selectedProductIds.length >= 1 &&
    value.selectedProductIds.every((id) => typeof id === 'string') &&
    new Set(value.selectedProductIds).size ===
      value.selectedProductIds.length &&
    Array.isArray(value.selectedContentVersionIds) &&
    value.selectedContentVersionIds.every((id) => typeof id === 'string') &&
    new Set(value.selectedContentVersionIds).size ===
      value.selectedContentVersionIds.length &&
    (value.evidenceMode === 'ONLINE_PURCHASE' || value.evidenceMode === null) &&
    (value.batchPurpose === null ||
      (typeof value.batchPurpose === 'string' &&
        value.batchPurpose.trim().length > 0 &&
        [...value.batchPurpose].length <= 500)) &&
    typeof value.createdAt === 'string' &&
    !Number.isNaN(Date.parse(value.createdAt))
  );
}

function legacyMatterResult(value: Record<string, unknown>): boolean {
  return (
    typeof value.id === 'string' &&
    typeof value.businessNo === 'string' &&
    typeof value.leadId === 'string' &&
    value.leadStatus === 'TRANSFERRED_TO_NOTARY' &&
    Number.isInteger(value.leadVersion) &&
    (value.leadVersion as number) >= 1 &&
    value.stage === 'PENDING_EVIDENCE' &&
    isRecord(value.notaryOffice) &&
    typeof value.notaryOffice.id === 'string' &&
    typeof value.notaryOffice.name === 'string' &&
    Array.isArray(value.selectedProductIds) &&
    value.selectedProductIds.every((id) => typeof id === 'string') &&
    Array.isArray(value.selectedContentVersionIds) &&
    value.selectedContentVersionIds.every((id) => typeof id === 'string') &&
    (value.evidenceMode === 'ONLINE_PURCHASE' || value.evidenceMode === null) &&
    (value.batchPurpose === null ||
      (typeof value.batchPurpose === 'string' &&
        value.batchPurpose.trim().length > 0)) &&
    typeof value.createdAt === 'string' &&
    !Number.isNaN(Date.parse(value.createdAt))
  );
}

function isMoney(value: unknown): value is string {
  return typeof value === 'string' && /^(0|[1-9]\d{0,15})\.\d{2}$/u.test(value);
}

function isProductSnapshot(value: unknown): value is LeadProduct {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    Number.isInteger(value.position) &&
    (value.position as number) >= 1 &&
    (value.url === null || typeof value.url === 'string') &&
    (value.title === null || typeof value.title === 'string') &&
    (value.url !== null || value.title !== null) &&
    Number.isInteger(value.quantity) &&
    (value.quantity as number) >= 0 &&
    isMoney(value.unitPrice) &&
    Number.isInteger(value.commentCount) &&
    (value.commentCount as number) >= 0 &&
    isMoney(value.estimatedAmount) &&
    [
      value.legacyTortId,
      value.tortNotes,
      value.orderSpecs,
      value.orderAmount,
      value.orderExpress,
      value.orderTracking,
      value.orderStatus,
      value.exhibitNumber,
      value.exhibitShelf,
      value.exhibitOutbound,
      value.returnAmount,
      value.returnShipping,
    ].every(
      (opt) => opt === undefined || opt === null || typeof opt === 'string',
    )
  );
}

function sameIds(left: unknown, right: string[]): boolean {
  return (
    Array.isArray(left) &&
    left.every((id) => typeof id === 'string') &&
    left.length === right.length &&
    new Set(left).size === left.length &&
    right.every((id) => left.includes(id))
  );
}

function isDetailFacts(value: unknown): value is NotaryDetailFacts {
  if (
    !isRecord(value) ||
    !exactKeys(value, [
      'source',
      'leadReview',
      'archive',
      'productEstimate',
      'feeTotals',
    ])
  )
    return false;
  const source = value.source;
  const review = value.leadReview;
  const archive = value.archive;
  const estimate = value.productEstimate;
  const totals = value.feeTotals;
  const caseTypes: readonly LeadCaseType[] = [
    'CIVIL',
    'CRIMINAL',
    'ADMINISTRATIVE',
    'INVESTIGATION',
    'NOTARIZATION',
    'HEARING_REPRESENTATION',
  ];
  const infringementTypes: readonly InfringementType[] = [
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
  ];
  const platforms: readonly LeadPlatform[] = [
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
  ];
  if (
    !isRecord(source) ||
    !exactKeys(source, [
      'snapshotState',
      'snapshotFields',
      'caseType',
      'source',
      'foundAt',
      'platform',
      'shopName',
      'shopExternalId',
      'needDisclose',
      'responsibleOperator',
      'infringements',
      'remark',
      'leadPushedAt',
      'screenshots',
      'screenshotProvenance',
    ]) ||
    (source.snapshotState !== 'KNOWN' &&
      source.snapshotState !== 'UNKNOWN_LEGACY') ||
    source.snapshotFields !== 'TRANSFER_SNAPSHOT' ||
    (source.caseType !== null &&
      !caseTypes.some((item) => item === source.caseType)) ||
    (source.source !== null &&
      source.source !== 'ONLINE' &&
      source.source !== 'OFFLINE') ||
    (source.foundAt !== null &&
      (typeof source.foundAt !== 'string' ||
        Number.isNaN(Date.parse(source.foundAt)))) ||
    (source.platform !== null &&
      !platforms.some((item) => item === source.platform)) ||
    (source.shopName !== null && !nonBlank(source.shopName)) ||
    !isRecord(source.shopExternalId) ||
    !exactKeys(source.shopExternalId, ['value', 'provenance']) ||
    (source.shopExternalId.value !== null &&
      typeof source.shopExternalId.value !== 'string') ||
    source.shopExternalId.provenance !== 'CURRENT_LEAD' ||
    !isRecord(source.needDisclose) ||
    !exactKeys(source.needDisclose, ['value', 'provenance']) ||
    (source.needDisclose.value !== null &&
      typeof source.needDisclose.value !== 'boolean') ||
    source.needDisclose.provenance !== 'CURRENT_LEAD' ||
    (source.snapshotState === 'KNOWN' &&
      (source.caseType === null ||
        source.source === null ||
        source.foundAt === null ||
        source.platform === null ||
        source.shopName === null)) ||
    !isRecord(source.responsibleOperator) ||
    !exactKeys(source.responsibleOperator, ['id', 'name', 'provenance']) ||
    !nonBlank(source.responsibleOperator.id) ||
    (source.responsibleOperator.name !== null &&
      !nonBlank(source.responsibleOperator.name)) ||
    source.responsibleOperator.provenance !== 'CURRENT_NAME' ||
    !isRecord(source.infringements) ||
    !exactKeys(source.infringements, ['values', 'provenance']) ||
    !Array.isArray(source.infringements.values) ||
    !source.infringements.values.every((item) =>
      infringementTypes.some((type) => type === item),
    ) ||
    source.infringements.provenance !== 'CURRENT_LEAD' ||
    !isRecord(source.remark) ||
    !exactKeys(source.remark, ['value', 'provenance']) ||
    (source.remark.value !== null && typeof source.remark.value !== 'string') ||
    source.remark.provenance !== 'CURRENT_LEAD' ||
    (source.leadPushedAt !== null &&
      (typeof source.leadPushedAt !== 'string' ||
        Number.isNaN(Date.parse(source.leadPushedAt)))) ||
    !Array.isArray(source.screenshots) ||
    !source.screenshots.every(
      (item) =>
        isRecord(item) &&
        exactKeys(item, [
          'materialId',
          'contentVersionId',
          'originalFilename',
          'mimeType',
        ]) &&
        nonBlank(item.materialId) &&
        nonBlank(item.contentVersionId) &&
        typeof item.originalFilename === 'string' &&
        typeof item.mimeType === 'string',
    ) ||
    source.screenshotProvenance !== 'TRANSFER_SNAPSHOT' ||
    !isRecord(review) ||
    (review.state === 'UNKNOWN_LEGACY'
      ? !exactKeys(review, ['state'])
      : review.state !== 'KNOWN' ||
        !exactKeys(review, [
          'state',
          'result',
          'actorKind',
          'actorDisplayName',
          'decidedAt',
          'reason',
        ]) ||
        review.result !== 'INFRINGEMENT' ||
        (review.actorKind !== 'CLIENT' &&
          review.actorKind !== 'INTERNAL_PROXY') ||
        !nonBlank(review.actorDisplayName) ||
        typeof review.decidedAt !== 'string' ||
        Number.isNaN(Date.parse(review.decidedAt)) ||
        (review.reason !== null && typeof review.reason !== 'string')) ||
    (archive !== null &&
      (!isRecord(archive) ||
        !exactKeys(archive, ['kind', 'occurredAt']) ||
        !['OPENING_NO_INFRINGEMENT', 'RETURN', 'CERTIFICATE', 'EARLY'].includes(
          String(archive.kind),
        ) ||
        typeof archive.occurredAt !== 'string' ||
        Number.isNaN(Date.parse(archive.occurredAt)))) ||
    !isRecord(estimate) ||
    !exactKeys(estimate, ['amount', 'label', 'provenance']) ||
    !isMoney(estimate.amount) ||
    estimate.label !== 'ESTIMATE' ||
    (estimate.provenance !== 'TRANSFER_SNAPSHOT' &&
      estimate.provenance !== 'CURRENT_NOTARY_ROUTINE') ||
    !isRecord(totals) ||
    !exactKeys(totals, ['disclosure', 'knownSubtotal', 'confirmedTotal']) ||
    !isDisplayFee(totals.disclosure) ||
    !isMoney(totals.knownSubtotal) ||
    (totals.confirmedTotal !== null && !isMoney(totals.confirmedTotal))
  )
    return false;
  return true;
}

function detailFactsMatch(value: Record<string, unknown>): boolean {
  if (value.detailFacts === undefined) return true;
  // 历史迁移事项没有取证过程，费用与材料对不上是正常的
  const rawFacts = value.detailFacts;
  if (
    isRecord(rawFacts) &&
    isRecord(rawFacts.source) &&
    rawFacts.source.snapshotState === 'UNKNOWN_LEGACY'
  )
    return (
      isRecord(rawFacts.feeTotals) &&
      isRecord(value.fees) &&
      Array.isArray(value.selectedMaterials)
    );
  if (
    !isDetailFacts(value.detailFacts) ||
    !isRecord(value.fees) ||
    !Array.isArray(value.selectedMaterials)
  )
    return false;
  const facts = value.detailFacts;
  const selectedMaterials = value.selectedMaterials as unknown[];
  const fees = [
    value.fees.notary,
    value.fees.investigation,
    value.fees.sample,
    facts.feeTotals.disclosure,
  ];
  if (!fees.every(isDisplayFee)) return false;
  const subtotal = fees.reduce(
    (sum, fee) =>
      sum + (fee.state === 'KNOWN' ? BigInt(fee.amount.replace('.', '')) : 0n),
    0n,
  );
  const displayed = `${subtotal / 100n}.${(subtotal % 100n).toString().padStart(2, '0')}`;
  return (
    facts.feeTotals.knownSubtotal === displayed &&
    facts.feeTotals.confirmedTotal ===
      (fees.every((fee) => fee.state === 'KNOWN') ? displayed : null) &&
    facts.source.screenshots.length === selectedMaterials.length &&
    facts.source.screenshots.every((screenshot) =>
      selectedMaterials.some(
        (material) =>
          isRecord(material) &&
          material.contentVersionId === screenshot.contentVersionId &&
          material.materialId === screenshot.materialId,
      ),
    ) &&
    (value.stage === 'ARCHIVED'
      ? facts.archive !== null
      : facts.archive === null)
  );
}

function isMatterDetail(value: unknown): value is NotaryMatterDetail {
  if (
    !isRecord(value) ||
    !isMatterResult({ ...value, stage: 'PENDING_EVIDENCE' })
  )
    return false;
  const detail = value as Record<string, unknown>;
  const sourceLead = detail.sourceLead;
  const selectedProducts = detail.selectedProducts;
  const selectedMaterials = detail.selectedMaterials;
  const selectedProductIds = detail.selectedProductIds;
  const selectedContentVersionIds = detail.selectedContentVersionIds;
  const isLegacy =
    isRecord(detail.detailFacts) &&
    isRecord(detail.detailFacts.source) &&
    detail.detailFacts.source.snapshotState === 'UNKNOWN_LEGACY';
  return (
    isNotaryDisplay(detail) &&
    detailFactsMatch(detail) &&
    Array.isArray(detail.certificateFiles) &&
    detail.certificateFiles.every(isCertificateFile) &&
    (detail.certificateSummary === null
      ? detail.certificateFiles.length === 0
      : detail.stage === 'ARCHIVED') &&
    Number.isInteger(detail.version) &&
    (detail.version as number) >= 1 &&
    (detail.routineRevision === undefined ||
      (Number.isInteger(detail.routineRevision) &&
        (detail.routineRevision as number) >= 0)) &&
    (detail.stage === 'PENDING_EVIDENCE' ||
      detail.stage === 'WAITING_UNBOX' ||
      detail.stage === 'UNBOX_REVIEW' ||
      detail.stage === 'ISSUANCE_DECISION' ||
      detail.stage === 'WAITING_CERTIFICATE' ||
      detail.stage === 'WAITING_RETURN' ||
      detail.stage === 'ARCHIVED') &&
    isRecord(detail.capabilities) &&
    exactKeys(detail.capabilities, [
      'recordEvidence',
      'recordOpening',
      'reviewOpening',
      'decideIssuance',
      'archiveReturn',
      ...(detail.capabilities.archiveMatter === undefined
        ? []
        : ['archiveMatter']),
      ...(detail.capabilities.proxyIssueCertificate === undefined
        ? []
        : ['proxyIssueCertificate']),
    ]) &&
    typeof detail.capabilities.recordEvidence === 'boolean' &&
    typeof detail.capabilities.recordOpening === 'boolean' &&
    typeof detail.capabilities.reviewOpening === 'boolean' &&
    typeof detail.capabilities.decideIssuance === 'boolean' &&
    (detail.capabilities.archiveMatter === undefined ||
      typeof detail.capabilities.archiveMatter === 'boolean') &&
    typeof detail.capabilities.archiveReturn === 'boolean' &&
    (detail.evidenceDraft === undefined ||
      detail.evidenceDraft === null ||
      isNotaryEvidenceDraft(detail.evidenceDraft)) &&
    (detail.disclosureRequired === undefined ||
      typeof detail.disclosureRequired === 'boolean') &&
    (detail.capabilities.proxyIssueCertificate === undefined ||
      typeof detail.capabilities.proxyIssueCertificate === 'boolean') &&
    (detail.evidence === null || isEvidence(detail.evidence, isLegacy)) &&
    (detail.recordEdits === undefined || isRecordEdits(detail.recordEdits)) &&
    (detail.opening === null || isOpening(detail.opening, isLegacy)) &&
    (detail.reviewDecision === null ||
      isReviewDecision(detail.reviewDecision)) &&
    (detail.issuanceDecision === null ||
      isIssuanceDecision(detail.issuanceDecision)) &&
    (detail.returnArchive === null ||
      isNotaryReturnArchiveSummary(detail.returnArchive)) &&
    decisionMatchesStage(
      detail.stage,
      detail.reviewDecision as NotaryOpeningReviewDecision | null,
      detail.returnArchive as NotaryReturnArchiveSummary | null,
      detail.issuanceDecision as NotaryIssuanceDecision | null,
      isLegacy,
    ) &&
    issuanceDecisionMatchesStage(
      detail.stage,
      detail.issuanceDecision as NotaryIssuanceDecision | null,
      detail.returnArchive as NotaryReturnArchiveSummary | null,
      isLegacy,
    ) &&
    (detail.stage === 'WAITING_RETURN'
      ? detail.returnArchive === null
      : detail.capabilities.archiveReturn === false) &&
    (detail.stage === 'ARCHIVED'
      ? detail.returnArchive === null ||
        isLegacy ||
        (detail.returnArchive !== null &&
          detail.issuanceDecision !== null &&
          detail.reviewDecision !== null)
      : detail.returnArchive === null) &&
    (detail.stage === 'PENDING_EVIDENCE'
      ? detail.evidence === null && detail.opening === null
      : (detail.evidence !== null ||
          (isRecord(detail.detailFacts) &&
            isRecord(detail.detailFacts.source) &&
            detail.detailFacts.source.snapshotState === 'UNKNOWN_LEGACY')) &&
        detail.capabilities.recordEvidence === false) &&
    (detail.stage === 'PENDING_EVIDENCE' || detail.stage === 'WAITING_UNBOX'
      ? detail.opening === null
      : detail.opening !== null ||
        (isRecord(detail.detailFacts) &&
          isRecord(detail.detailFacts.source) &&
          detail.detailFacts.source.snapshotState === 'UNKNOWN_LEGACY')) &&
    (detail.stage === 'UNBOX_REVIEW'
      ? detail.capabilities.recordOpening === false
      : true) &&
    (detail.stage === 'ISSUANCE_DECISION' ||
    detail.stage === 'ARCHIVED' ||
    detail.stage === 'WAITING_CERTIFICATE' ||
    detail.stage === 'WAITING_RETURN'
      ? (detail.opening !== null || isLegacy) &&
        detail.capabilities.reviewOpening === false &&
        detail.capabilities.recordOpening === false &&
        detail.capabilities.recordEvidence === false
      : true) &&
    (detail.stage === 'UNBOX_REVIEW' ||
      detail.capabilities.reviewOpening === false) &&
    (detail.stage === 'ISSUANCE_DECISION' ||
      detail.capabilities.decideIssuance === false) &&
    (detail.stage !== 'PENDING_EVIDENCE' ||
      detail.capabilities.recordOpening === false) &&
    isRecord(sourceLead) &&
    typeof sourceLead.id === 'string' &&
    typeof sourceLead.businessNo === 'string' &&
    Array.isArray(selectedProducts) &&
    selectedProducts.every(isProductSnapshot) &&
    Array.isArray(selectedProductIds) &&
    selectedProductIds.every((id) => typeof id === 'string') &&
    Array.isArray(selectedMaterials) &&
    selectedMaterials.every(
      (material) =>
        isRecord(material) &&
        typeof material.materialId === 'string' &&
        typeof material.contentVersionId === 'string' &&
        typeof material.originalFilename === 'string' &&
        typeof material.mimeType === 'string',
    ) &&
    Array.isArray(selectedContentVersionIds) &&
    selectedContentVersionIds.every((id) => typeof id === 'string') &&
    (selectedProducts as LeadProduct[]).length === selectedProductIds.length &&
    selectedProductIds.every((id) =>
      (selectedProducts as LeadProduct[]).some((product) => product.id === id),
    ) &&
    (selectedMaterials as Array<Record<string, unknown>>).length ===
      selectedContentVersionIds.length &&
    selectedContentVersionIds.every((id) =>
      (selectedMaterials as Array<Record<string, unknown>>).some(
        (material) => material.contentVersionId === id,
      ),
    )
  );
}

function isRecordOpeningResult(
  value: unknown,
): value is RecordNotaryOpeningResult {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    value.stage === 'UNBOX_REVIEW' &&
    Number.isInteger(value.version) &&
    (value.version as number) >= 2 &&
    isRecord(value.opening) &&
    (value.opening.senderName === null ||
      typeof value.opening.senderName === 'string') &&
    (value.opening.senderPhone === null ||
      typeof value.opening.senderPhone === 'string') &&
    (value.opening.senderAddress === null ||
      typeof value.opening.senderAddress === 'string') &&
    typeof value.opening.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.opening.recordedAt)) &&
    typeof value.opening.recordedByUserId === 'string' &&
    value.opening.recordedByUserId.length > 0 &&
    Array.isArray(value.opening.photos) &&
    value.opening.photos.length > 0 &&
    value.opening.photos.every(
      (photo) =>
        isRecord(photo) &&
        typeof photo.materialId === 'string' &&
        photo.materialId.length > 0 &&
        typeof photo.contentVersionId === 'string' &&
        photo.contentVersionId.length > 0,
    )
  );
}

function isRecordEvidenceResult(
  value: unknown,
): value is RecordNotaryEvidenceResult {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    value.stage === 'WAITING_UNBOX' &&
    Number.isInteger(value.version) &&
    (value.version as number) >= 2 &&
    isEvidence(value.evidence)
  );
}

function isReviewResponse(
  value: unknown,
  id: string,
  input: ReviewNotaryOpeningInput,
): value is ReviewNotaryOpeningResponse {
  if (
    !isRecord(value) ||
    !exactKeys(value, ['id', 'stage', 'version', 'reviewDecision']) ||
    value.id !== id ||
    value.stage !== 'ISSUANCE_DECISION' ||
    !Number.isInteger(value.version) ||
    value.version !== input.expectedVersion + 1 ||
    !isReviewDecision(value.reviewDecision)
  )
    return false;
  const decision = value.reviewDecision;
  const reason = input.reason?.trim() || null;
  return (
    decision.actorKind === 'INTERNAL' &&
    decision.actorKind === 'INTERNAL' &&
    decision.result === input.result &&
    decision.reason === reason &&
    decision.archivedAt === null
  );
}

export async function listNotaryOffices(
  options: RequestOptions = {},
): Promise<NotaryOfficeList> {
  const data = await getJson('/notary-offices', options);
  if (
    !isRecord(data) ||
    !Array.isArray(data.items) ||
    !data.items.every(isOffice) ||
    !isRecord(data.capabilities) ||
    typeof data.capabilities.create !== 'boolean'
  )
    throw invalidResponse();
  return data as NotaryOfficeList;
}

export async function listNotaryMatters(
  page = 1,
  pageSize = 20,
  options: RequestOptions = {},
  stage?: NotaryListStage,
  filters: {
    q?: string;
    customerId?: string;
    rightsHolderId?: string;
    shopName?: string;
  } = {},
): Promise<NotaryMatterList> {
  const query = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });
  if (stage !== undefined) query.set('stage', stage);
  if (filters.q?.trim()) query.set('q', filters.q.trim());
  if (filters.customerId) query.set('customerId', filters.customerId);
  if (filters.rightsHolderId)
    query.set('rightsHolderId', filters.rightsHolderId);
  if (filters.shopName?.trim()) query.set('shopName', filters.shopName.trim());
  const data = await getJson(`/notary-matters?${query.toString()}`, options);
  const counts = isRecord(data) ? data.counts : undefined;
  if (
    !isRecord(data) ||
    !Array.isArray(data.items) ||
    !data.items.every(
      (item) =>
        isRecord(item) &&
        isNotaryDisplay(item) &&
        typeof item.id === 'string' &&
        item.id.length > 0 &&
        typeof item.businessNo === 'string' &&
        item.businessNo.length > 0 &&
        notaryListStages.some((stage) => stage === item.stage) &&
        typeof item.createdAt === 'string' &&
        !Number.isNaN(Date.parse(item.createdAt)) &&
        isRecord(item.sourceLead) &&
        typeof item.sourceLead.id === 'string' &&
        typeof item.sourceLead.businessNo === 'string' &&
        isRecord(item.notaryOffice) &&
        typeof item.notaryOffice.id === 'string' &&
        typeof item.notaryOffice.name === 'string',
    ) ||
    !Number.isInteger(data.total) ||
    (data.total as number) < 0 ||
    !Number.isInteger(data.page) ||
    (data.page as number) < 1 ||
    !Number.isInteger(data.pageSize) ||
    (data.pageSize as number) < 1 ||
    (data.pageSize as number) > 100 ||
    !isRecord(counts) ||
    Object.keys(counts).length !== notaryListStages.length ||
    !notaryListStages.every(
      (stage) =>
        Number.isInteger(counts[stage]) && (counts[stage] as number) >= 0,
    )
  )
    throw invalidResponse();
  return data as NotaryMatterList;
}

export async function getNotaryMatter(
  id: string,
  options: RequestOptions = {},
): Promise<NotaryMatterDetail> {
  const data = await getJson(
    `/notary-matters/${encodeURIComponent(id)}`,
    options,
  );
  if (!isMatterDetail(data)) throw invalidResponse();
  return data;
}

export type RoutineBusinessEditInput = {
  expectedRevision: number;
  shopName: string;
  remark?: string | null;
  batchPurpose?: string | null;
  evidenceMode?: 'ONLINE_PURCHASE' | null;
  products: Array<{
    id: string;
    title: string | null;
    url: string | null;
    quantity: number;
    unitPrice: string;
    commentCount?: number;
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
  }>;
};

export async function updateNotaryRoutineProfile(
  id: string,
  input: RoutineBusinessEditInput,
  options: RequestOptions = {},
): Promise<void> {
  const result = await requestJson(
    `/notary-matters/${encodeURIComponent(id)}/routine-profile`,
    { method: 'PATCH', ...options, body: input },
  );
  if (
    !isRecord(result) ||
    result.revision !== input.expectedRevision + 1 ||
    result.shopName !== input.shopName.trim() ||
    (result.shopExternalId !== null &&
      typeof result.shopExternalId !== 'string') ||
    !Array.isArray(result.products) ||
    !result.products.every(isProductSnapshot) ||
    !sameIds(
      input.products.map((product) => product.id),
      result.products.map((product: LeadProduct) => product.id),
    )
  )
    throw invalidResponse();
}

export async function reviewNotaryOpening(
  id: string,
  input: ReviewNotaryOpeningInput,
  idempotencyKey: string,
): Promise<ReviewNotaryOpeningResponse> {
  const reason = input.reason?.trim();
  if (
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    (input.result !== 'INFRINGEMENT' && input.result !== 'NO_INFRINGEMENT') ||
    (reason !== undefined && reason.length > 2000) ||
    idempotencyKey.trim().length === 0
  )
    throw new ApiError('开箱审核信息无效', 400, 'VALIDATION_ERROR');
  const body = {
    result: input.result,
    ...(reason ? { reason } : {}),
    expectedVersion: input.expectedVersion,
  };
  const data = await requestJson(
    `/notary-matters/${encodeURIComponent(id)}/opening-review`,
    { method: 'POST', headers: { 'Idempotency-Key': idempotencyKey }, body },
  );
  if (!isReviewResponse(data, id, { ...input, ...(reason ? { reason } : {}) }))
    throw invalidResponse();
  return data;
}

function isDecideNotaryIssuanceResponse(
  value: unknown,
  id: string,
  input: DecideNotaryIssuanceInput,
): value is DecideNotaryIssuanceResponse {
  return (
    isRecord(value) &&
    exactKeys(value, ['id', 'stage', 'version', 'issuanceDecision']) &&
    value.id === id &&
    value.stage ===
      (input.decision === 'ISSUE' ? 'WAITING_CERTIFICATE' : 'WAITING_RETURN') &&
    value.version === input.expectedVersion + 1 &&
    isIssuanceDecision(value.issuanceDecision) &&
    value.issuanceDecision.decision === input.decision &&
    (input.openingRemark === undefined ||
      value.issuanceDecision.openingRemark === input.openingRemark)
  );
}

export async function decideNotaryIssuance(
  id: string,
  input: DecideNotaryIssuanceInput,
  idempotencyKey: string,
): Promise<DecideNotaryIssuanceResponse> {
  if (
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    (input.decision !== 'ISSUE' && input.decision !== 'NO_ISSUE') ||
    (input.openingRemark !== undefined &&
      input.openingRemark !== null &&
      [...input.openingRemark].length > 2000) ||
    idempotencyKey.trim().length === 0
  )
    throw new ApiError('出证决定信息无效', 400, 'VALIDATION_ERROR');
  const data = await requestJson(
    `/notary-matters/${encodeURIComponent(id)}/issuance-decision`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: input,
    },
  );
  if (!isDecideNotaryIssuanceResponse(data, id, input)) throw invalidResponse();
  return data;
}

export async function archiveNotaryReturn(
  id: string,
  input: ArchiveNotaryReturnInput,
  idempotencyKey: string,
): Promise<ArchiveNotaryReturnResponse> {
  const archiveReason = input.archiveReason.trim();
  const validChoice =
    (input.returnChoice === 'RETURN' &&
      input.refund !== undefined &&
      input.freight !== undefined) ||
    (input.returnChoice === 'REFUND_ONLY' &&
      input.refund !== undefined &&
      input.freight === undefined) ||
    (input.returnChoice === 'KEEP' &&
      input.refund === undefined &&
      input.freight === undefined) ||
    (input.returnChoice === undefined &&
      input.refund === undefined &&
      input.freight === undefined &&
      input.notaryFeeAmount !== undefined &&
      input.archiveType !== undefined);
  if (
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    !validChoice ||
    !archiveReason ||
    [...archiveReason].length > 5000 ||
    (input.refund !== undefined &&
      !isValidNotaryReturnAmountInput(input.refund)) ||
    (input.freight !== undefined &&
      !isValidNotaryReturnAmountInput(input.freight)) ||
    idempotencyKey.trim().length === 0 ||
    (input.notaryFeeAmount !== undefined && !isMoney(input.notaryFeeAmount)) ||
    (input.sampleFeeAmount !== undefined && !isMoney(input.sampleFeeAmount)) ||
    (input.archiveDate !== undefined && !isCalendarDate(input.archiveDate))
  )
    throw new ApiError('退货归档信息无效', 400, 'VALIDATION_ERROR');
  const body = {
    ...(input.returnChoice ? { returnChoice: input.returnChoice } : {}),
    ...(input.refund ? { refund: { ...input.refund } } : {}),
    ...(input.freight ? { freight: { ...input.freight } } : {}),
    ...(input.notaryFeeAmount !== undefined
      ? { notaryFeeAmount: input.notaryFeeAmount }
      : {}),
    ...(input.sampleFeeAmount !== undefined
      ? { sampleFeeAmount: input.sampleFeeAmount }
      : {}),
    ...(input.archiveDate !== undefined
      ? { archiveDate: input.archiveDate }
      : {}),
    ...(input.archiveType !== undefined
      ? { archiveType: input.archiveType }
      : {}),
    archiveReason,
    expectedVersion: input.expectedVersion,
  };
  const data = await requestJson(
    `/notary-matters/${encodeURIComponent(id)}/return-archive`,
    { method: 'POST', headers: { 'Idempotency-Key': idempotencyKey }, body },
  );
  if (
    !isRecord(data) ||
    !exactKeys(data, ['id', 'stage', 'version', 'returnArchive']) ||
    data.id !== id ||
    data.stage !== 'ARCHIVED' ||
    data.version !== input.expectedVersion + 1 ||
    !isNotaryReturnArchiveSummary(data.returnArchive) ||
    data.returnArchive.returnChoice !== (input.returnChoice ?? null) ||
    data.returnArchive.archiveReason !== archiveReason
  )
    throw invalidResponse();
  return data as ArchiveNotaryReturnResponse;
}

export async function recordNotaryEvidence(
  id: string,
  input: RecordNotaryEvidenceInput,
  idempotencyKey: string,
): Promise<RecordNotaryEvidenceResult> {
  const data = await requestJson(
    `/notary-matters/${encodeURIComponent(id)}/evidence`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: {
        ...(input.shopName === undefined ? {} : { shopName: input.shopName }),
        ...(input.expectedRoutineRevision === undefined
          ? {}
          : { expectedRoutineRevision: input.expectedRoutineRevision }),
        evidenceAt: input.evidenceAt,
        sampleFeeState: input.sampleFeeState,
        ...(input.sampleFeeState === 'KNOWN'
          ? { sampleFeeAmount: input.sampleFeeAmount }
          : {}),
        logistics: input.logistics.map((row) => ({ ...row })),
        expectedVersion: input.expectedVersion,
      },
    },
  );
  if (
    !isRecordEvidenceResult(data) ||
    data.id !== id ||
    data.version !== input.expectedVersion + 1 ||
    data.evidence.evidenceAt !== input.evidenceAt ||
    data.evidence.sampleFeeState !== input.sampleFeeState ||
    (input.sampleFeeState === 'KNOWN'
      ? data.evidence.sampleFeeAmount !== input.sampleFeeAmount
      : data.evidence.sampleFeeAmount !== null) ||
    data.evidence.logistics.length !== input.logistics.length ||
    data.evidence.logistics.some((row, index) => {
      const submitted = input.logistics[index];
      return (
        row.companyState !== submitted.companyState ||
        row.companyValue !== submitted.companyValue ||
        row.trackingState !== submitted.trackingState ||
        row.trackingValue !== submitted.trackingValue
      );
    })
  )
    throw invalidResponse();
  return data;
}

export type SaveNotaryEvidenceDraftResult = {
  id: string;
  version: number;
  evidenceDraft: NotaryEvidenceDraft;
};

export async function saveNotaryEvidenceDraft(
  id: string,
  input: SaveNotaryEvidenceDraftInput,
): Promise<SaveNotaryEvidenceDraftResult> {
  const data = await requestJson(
    `/notary-matters/${encodeURIComponent(id)}/evidence-draft`,
    { method: 'PATCH', body: input },
  );
  if (
    !isRecord(data) ||
    !exactKeys(data, ['id', 'version', 'evidenceDraft']) ||
    data.id !== id ||
    data.version !== input.expectedVersion ||
    !isNotaryEvidenceDraft(data.evidenceDraft)
  )
    throw invalidResponse();
  return data as SaveNotaryEvidenceDraftResult;
}

function isNotaryEvidenceDraft(value: unknown): value is NotaryEvidenceDraft {
  return (
    isRecord(value) &&
    exactKeys(value, [
      'shopName',
      'evidenceAt',
      'sampleFeeAmount',
      'logistics',
    ]) &&
    (value.shopName === null || typeof value.shopName === 'string') &&
    (value.evidenceAt === null ||
      (typeof value.evidenceAt === 'string' &&
        isCalendarDate(value.evidenceAt))) &&
    (value.sampleFeeAmount === null || isMoney(value.sampleFeeAmount)) &&
    Array.isArray(value.logistics) &&
    value.logistics.every(
      (row) =>
        isRecord(row) &&
        exactKeys(row, [
          'companyState',
          'companyValue',
          'trackingState',
          'trackingValue',
        ]) &&
        isLogistics({ id: 'draft', ...row }),
    )
  );
}

export async function recordNotaryOpening(
  id: string,
  input: RecordNotaryOpeningInput,
  idempotencyKey: string,
  options: RequestOptions = {},
): Promise<RecordNotaryOpeningResult> {
  if (
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    input.contentVersionIds.length < 1 ||
    input.contentVersionIds.length > 50 ||
    input.contentVersionIds.some(
      (id) => typeof id !== 'string' || id.length === 0,
    ) ||
    new Set(input.contentVersionIds).size !== input.contentVersionIds.length
  )
    throw new ApiError('开箱照片信息无效', 400, 'VALIDATION_ERROR');
  const data = await requestJson(
    `/notary-matters/${encodeURIComponent(id)}/opening`,
    {
      ...options,
      method: 'POST',
      headers: { ...options.headers, 'Idempotency-Key': idempotencyKey },
      body: {
        expectedVersion: input.expectedVersion,
        contentVersionIds: [...input.contentVersionIds],
        ...(input.senderName === undefined
          ? {}
          : { senderName: input.senderName }),
        ...(input.senderPhone === undefined
          ? {}
          : { senderPhone: input.senderPhone }),
        ...(input.senderAddress === undefined
          ? {}
          : { senderAddress: input.senderAddress }),
      },
    },
  );
  if (
    !isRecordOpeningResult(data) ||
    data.id !== id ||
    data.version !== input.expectedVersion + 1 ||
    !sameIds(
      data.opening.photos.map((photo) => photo.contentVersionId),
      input.contentVersionIds,
    ) ||
    data.opening.senderName !== (input.senderName?.trim() || null) ||
    data.opening.senderPhone !== (input.senderPhone?.trim() || null) ||
    data.opening.senderAddress !== (input.senderAddress?.trim() || null)
  )
    throw invalidResponse();
  return data;
}

function isCorrectionResult(
  value: unknown,
  matterId: string,
  kind: NotaryRecordCorrectionResult['kind'],
  revision: number,
): value is NotaryRecordCorrectionResult {
  return (
    isRecord(value) &&
    exactKeys(value, [
      'matterId',
      'correctionId',
      'kind',
      'revision',
      'recordedAt',
    ]) &&
    value.matterId === matterId &&
    typeof value.correctionId === 'string' &&
    value.correctionId.length > 0 &&
    value.kind === kind &&
    value.revision === revision &&
    typeof value.recordedAt === 'string' &&
    !Number.isNaN(Date.parse(value.recordedAt))
  );
}

function validCorrectionBase(
  input: {
    expectedVersion: number;
    expectedRevision: number;
    correctionReason: string;
  },
  key: string,
): boolean {
  const reason = input.correctionReason.trim();
  return (
    Number.isInteger(input.expectedVersion) &&
    input.expectedVersion >= 1 &&
    Number.isInteger(input.expectedRevision) &&
    input.expectedRevision >= 0 &&
    reason.length >= 1 &&
    reason.length <= 500 &&
    key.length >= 1 &&
    key.length <= 128
  );
}

export async function correctNotaryEvidence(
  matterId: string,
  input: CorrectNotaryEvidenceInput,
  idempotencyKey: string,
  options: RequestOptions = {},
): Promise<NotaryRecordCorrectionResult> {
  if (
    !validCorrectionBase(input, idempotencyKey) ||
    !isCalendarDate(input.evidenceAt) ||
    !Array.isArray(input.logistics) ||
    input.logistics.length === 0 ||
    !input.logistics.every(
      (row) =>
        (row.companyState === 'PRESENT'
          ? typeof row.companyValue === 'string' &&
            row.companyValue.trim().length >= 1 &&
            row.companyValue.trim().length <= 200
          : row.companyState === 'NONE' && row.companyValue === null) &&
        (row.trackingState === 'PRESENT'
          ? typeof row.trackingValue === 'string' &&
            row.trackingValue.trim().length >= 1 &&
            row.trackingValue.trim().length <= 100
          : row.trackingState === 'NONE' && row.trackingValue === null),
    )
  )
    throw new ApiError('取证更正信息无效', 400, 'VALIDATION_ERROR');
  const data = await requestJson(
    `/notary-matters/${encodeURIComponent(matterId)}/evidence-corrections`,
    {
      method: 'POST',
      ...options,
      headers: { ...options.headers, 'Idempotency-Key': idempotencyKey },
      body: {
        expectedVersion: input.expectedVersion,
        expectedRevision: input.expectedRevision,
        correctionReason: input.correctionReason.trim(),
        evidenceAt: input.evidenceAt,
        logistics: input.logistics.map((row) => ({
          companyState: row.companyState,
          companyValue: row.companyValue,
          trackingState: row.trackingState,
          trackingValue: row.trackingValue,
        })),
      },
    },
  );
  if (
    !isCorrectionResult(data, matterId, 'EVIDENCE', input.expectedRevision + 1)
  )
    throw invalidResponse();
  return data;
}

export async function correctNotaryOpeningSender(
  matterId: string,
  input: CorrectNotaryOpeningSenderInput,
  idempotencyKey: string,
  options: RequestOptions = {},
): Promise<NotaryRecordCorrectionResult> {
  if (
    !validCorrectionBase(input, idempotencyKey) ||
    !(['senderName', 'senderPhone', 'senderAddress'] as const).every(
      (field) =>
        input[field] === null ||
        (typeof input[field] === 'string' &&
          input[field]!.length <=
            { senderName: 200, senderPhone: 100, senderAddress: 500 }[field]),
    )
  )
    throw new ApiError('寄件更正信息无效', 400, 'VALIDATION_ERROR');
  const data = await requestJson(
    `/notary-matters/${encodeURIComponent(matterId)}/opening-sender-corrections`,
    {
      method: 'POST',
      ...options,
      headers: { ...options.headers, 'Idempotency-Key': idempotencyKey },
      body: {
        expectedVersion: input.expectedVersion,
        expectedRevision: input.expectedRevision,
        correctionReason: input.correctionReason.trim(),
        senderName: input.senderName,
        senderPhone: input.senderPhone,
        senderAddress: input.senderAddress,
      },
    },
  );
  if (
    !isCorrectionResult(
      data,
      matterId,
      'OPENING_SENDER',
      input.expectedRevision + 1,
    )
  )
    throw invalidResponse();
  return data;
}

export async function createNotaryOffice(name: string): Promise<NotaryOffice> {
  const data = await requestJson('/notary-offices', {
    method: 'POST',
    body: { name: name.trim() },
  });
  if (!isOffice(data)) throw invalidResponse();
  return data;
}

export async function createNotaryMatter(
  leadId: string,
  input: CreateNotaryMatterInput,
  idempotencyKey: string,
): Promise<NotaryMatterResult> {
  const data = await requestJson(
    `/leads/${encodeURIComponent(leadId)}/notary-matters`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: {
        ...input,
        selectedProductIds: [...input.selectedProductIds],
        selectedContentVersionIds: [...input.selectedContentVersionIds],
        batchPurpose: input.batchPurpose.trim(),
      },
    },
  );
  if (
    !isMatterResult(data) ||
    data.leadId !== leadId ||
    data.leadVersion !== input.expectedVersion + 1 ||
    !sameIds(data.selectedProductIds, input.selectedProductIds) ||
    !sameIds(data.selectedContentVersionIds, input.selectedContentVersionIds) ||
    data.batchPurpose !== input.batchPurpose.trim()
  )
    throw invalidResponse();
  return data;
}

export type ConfirmNotaryHandoffItem = {
  leadId: string;
  expectedVersion: number;
};

export async function confirmNotaryHandoff(
  leadId: string,
  input: { notaryOfficeId: string; expectedVersion: number },
  idempotencyKey: string,
): Promise<NotaryMatterResult> {
  const data = await requestJson(
    `/leads/${encodeURIComponent(leadId)}/notary-matters/confirm`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: input,
    },
  );
  if (
    !isMatterResult(data) ||
    data.leadId !== leadId ||
    data.leadVersion !== input.expectedVersion + 1 ||
    data.evidenceMode !== null ||
    data.batchPurpose !== null
  )
    throw invalidResponse();
  return data;
}

export async function confirmNotaryHandoffBatch(
  input: { notaryOfficeId: string; items: ConfirmNotaryHandoffItem[] },
  idempotencyKey: string,
): Promise<{ items: NotaryMatterResult[] }> {
  const data = await requestJson('/leads/notary-matters/batch-confirm', {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: input,
  });
  if (
    !isRecord(data) ||
    !Array.isArray(data.items) ||
    data.items.length !== input.items.length ||
    !data.items.every(
      (item) =>
        isMatterResult(item) &&
        item.evidenceMode === null &&
        item.batchPurpose === null &&
        input.items.some(
          (source) =>
            source.leadId === item.leadId &&
            source.expectedVersion + 1 === item.leadVersion,
        ),
    )
  )
    throw invalidResponse();
  return data as { items: NotaryMatterResult[] };
}

export type NotarySampleFeeRefundItem = {
  id: string;
  amount: string;
  refundedOn: string;
  note: string | null;
  recordedAt: string;
  recordedByUserId: string;
};

export type NotarySampleFeeRefundSummary = {
  matterId: string;
  stage: string;
  sampleFeeState: 'KNOWN' | 'PENDING';
  /** 原样品费：取证登记的金额，不随退款变化。 */
  sampleFeeAmount: string | null;
  /** 退款金额：可随时修改的单值。 */
  refundAmount: string;
  /** 现样品费 = 原样品费 − 退款金额。 */
  netSampleFee: string | null;
  canRefund: boolean;
};

/**
 * 退款金额自动补足两位小数：10 → 10.00，10.5 → 10.50，10.00 原样。
 * 只接受非负、最多两位小数的数字，避免把键盘输入误当金额。
 */
export function normalizeRefundAmount(raw: string): string | null {
  const value = raw.trim().replaceAll(',', '');
  if (!/^\d{1,16}(?:\.\d{1,2})?$/u.test(value)) return null;
  const [integer, fraction = ''] = value.split('.');
  return `${integer}.${fraction.padEnd(2, '0')}`;
}

/**
 * 设置样品费退款：一个可随时修改的值，不推进流程。
 * 现样品费 = 原样品费 − 退款金额，原值保持不变。
 */
export async function setNotarySampleFeeRefund(
  id: string,
  input: { amount: string; note?: string },
): Promise<{
  matterId: string;
  sampleFeeAmount: string | null;
  refundAmount: string;
  netSampleFee: string | null;
  recordedAt: string;
}> {
  const amount = normalizeRefundAmount(input.amount);
  if (amount === null)
    throw new ApiError('请输入有效的退款金额', 400, 'VALIDATION_ERROR');
  const note = input.note?.trim();
  return (await requestJson(
    `/notary-matters/${encodeURIComponent(id)}/sample-fee-refund`,
    {
      method: 'POST',
      body: { amount, ...(note ? { note } : {}) },
    },
  )) as {
    matterId: string;
    sampleFeeAmount: string | null;
    refundAmount: string;
    netSampleFee: string | null;
    recordedAt: string;
  };
}

export function getNotarySampleFeeRefund(
  id: string,
): Promise<NotarySampleFeeRefundSummary> {
  return requestJson(
    `/notary-matters/${encodeURIComponent(id)}/sample-fee-refund`,
  ) as Promise<NotarySampleFeeRefundSummary>;
}

export type NotaryLegacyInput = {
  notarizationType?: string | null;
  notarizationPlatform?: string | null;
  notarizationNumber?: string | null;
  notaryOffice?: string | null;
  senderName?: string | null;
  senderPhone?: string | null;
  senderAddress?: string | null;
  senderTracking?: string | null;
  uploadOn?: string | null;
  forensicsOpenOn?: string | null;
  forensicsConfirmOn?: string | null;
  forensicsApproveOn?: string | null;
  forensicsIssueOn?: string | null;
  checkOpinion?: string | null;
  checkNote?: string | null;
  checkResult?: string | null;
  checkInfo?: string | null;
};

/** 维护旧库公证与寄件字段。 */
export async function updateNotaryLegacyFields(
  id: string,
  input: NotaryLegacyInput,
  options: RequestOptions = {},
): Promise<{ id: string }> {
  return (await requestJson(
    `/notary-matters/${encodeURIComponent(id)}/legacy-fields`,
    { ...options, method: 'PATCH', body: input },
  )) as { id: string };
}

export async function deleteNotaryMatter(
  id: string,
  reason: string,
  expectedVersion?: number | null,
  options: RequestOptions = {},
): Promise<void> {
  await requestJson(`/notary-matters/${encodeURIComponent(id)}`, {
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
