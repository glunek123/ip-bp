<script setup lang="ts">
import {
  computed,
  nextTick,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  ref,
  shallowRef,
  watch,
} from 'vue';
import { ElButton } from 'element-plus/es/components/button/index.mjs';
import {
  advanceCaseHearingNow,
  registerCaseAcceptance,
  scheduleCaseHearing,
  caseAcceptanceDraft,
  todayShanghai,
  type AcceptanceMaterials,
  type CaseFile,
  type CaseOrigin,
  type LawyerCaseOrigin,
  type CaseWorkflowItem,
  type RegisterCaseAcceptanceInput,
} from '../../api/cases';
import { ApiError } from '../../api/http';
import type { CaseAiExtractionResult } from '../../api/case-ai-extraction';
import AiCandidateConfirm from '../../components/ai/AiCandidateConfirm.vue';
import AiExtractTrigger from '../../components/ai/AiExtractTrigger.vue';
import { notifyErrorMessage } from '../../app/error-feedback';
import {
  deleteCaseMaterial,
  downloadMaterialVersion,
  uploadMaterialFile,
} from '../../api/materials';
import { createFee } from '../../api/settlements';
import { notifyWorkflowChanged } from '../../app/workflow-events';

type Category = keyof AcceptanceMaterials;
type PanelItem = CaseWorkflowItem & {
  canScheduleHearing?: boolean;
  filingSubmission: { submittedAt: string } | null;
  origin?: CaseOrigin | LawyerCaseOrigin;
  hearing?: {
    currentArrangement: {
      hearingAt?: string | null;
      hearingPlace?: string | null;
      judgeName?: string | null;
    } | null;
  };
};
const categories: ReadonlyArray<{ value: Category; label: string }> = [
  { value: 'ACCEPTANCE_NOTICE', label: '受理通知书' },
  { value: 'PAYMENT_LIST', label: '缴费清单' },
  { value: 'SERVICE_DOCUMENT', label: '送达文书' },
];
const buckets = ['frozen', 'later'] as const;
const props = defineProps<{
  submitCommand?: (input: RegisterCaseAcceptanceInput) => Promise<void>;
  item: PanelItem;
  contextKey: string;
  lawyer?: boolean;
  /** 在抽屉中把主操作停靠到底部固定栏；内联编辑时保持原位。 */
  dockActions?: boolean;
}>();
const emit = defineEmits<{ changed: []; refresh: []; 'draft-saved': [] }>();
const footerTarget = shallowRef<globalThis.Element | null>(null);
async function syncFooterTarget(): Promise<void> {
  await nextTick();
  footerTarget.value = props.dockActions
    ? globalThis.document.querySelector('[data-workflow-footer-actions]')
    : null;
}
onMounted(() => void syncFooterTarget());
watch(
  () => props.dockActions,
  () => void syncFooterTarget(),
);

const acceptedAt = ref(todayShanghai());
const courtCaseNo = ref('');
const paymentDueAt = ref('');
const hearingAt = ref('');
const hearingPlace = ref('');
const judgeName = ref('');
const courtDisclosureText = ref('');
type DisclosureFile = { contentVersionId: string; filename: string };
const disclosureFiles = ref<DisclosureFile[]>([]);
const disclosureUploading = ref(false);
const disclosureError = ref('');
const feeOpen = ref(false);
const feeAmount = ref('');
const feeSubmitting = ref(false);
const feeError = ref('');
const selected = ref(new Set<string>());
const uploaded = ref<Record<Category, CaseFile[]>>({
  ACCEPTANCE_NOTICE: [],
  PAYMENT_LIST: [],
  SERVICE_DOCUMENT: [],
});
const uploading = ref<Category | null>(null);
const uploadError = ref<Record<Category, string>>({
  ACCEPTANCE_NOTICE: '',
  PAYMENT_LIST: '',
  SERVICE_DOCUMENT: '',
});
const error = ref('');
const success = ref('');
const submitting = ref(false);
const draftLoading = ref(false);
const draftSaving = ref(false);
const savedVersion = ref<number | null>(null);
const hearingAiTrigger = ref<InstanceType<typeof AiExtractTrigger> | null>(
  null,
);
const hearingAiResult = ref<CaseAiExtractionResult | null>(null);
const hearingAiLoading = ref(false);
const hearingAiFilledKeys = ref<Set<string>>(new Set());
const acceptanceAiTrigger = ref<InstanceType<typeof AiExtractTrigger> | null>(
  null,
);
const acceptanceAiResult = ref<CaseAiExtractionResult | null>(null);
const acceptanceAiLoading = ref(false);
const acceptanceAiFilledKeys = ref<Set<string>>(new Set());
const draftBusy = computed(() => draftLoading.value || draftSaving.value);
const audience = computed(() => (props.lawyer ? 'lawyer' : 'internal'));
const unknownRequest = ref<RegisterCaseAcceptanceInput | null>(null);
let requestFingerprint = '';
let requestKey = '';
let revision = 0;
let active = true;
const downloads = new Set<AbortController>();

type Context = { caseId: string; contextKey: string; revision: number };
function captureContext(): Context {
  return { caseId: props.item.id, contextKey: props.contextKey, revision };
}
function isCurrent(context: Context): boolean {
  return (
    active &&
    context.revision === revision &&
    context.caseId === props.item.id &&
    context.contextKey === props.contextKey
  );
}
function abortDownloads(): void {
  for (const controller of downloads) controller.abort();
  downloads.clear();
}
function clearContext(): void {
  acceptedAt.value = todayShanghai();
  courtCaseNo.value = '';
  paymentDueAt.value = '';
  hearingAt.value = '';
  hearingPlace.value = '';
  judgeName.value = '';
  courtDisclosureText.value = '';
  disclosureFiles.value = [];
  disclosureUploading.value = false;
  disclosureError.value = '';
  feeOpen.value = false;
  feeAmount.value = '';
  feeSubmitting.value = false;
  feeError.value = '';
  selected.value = new Set();
  uploaded.value = {
    ACCEPTANCE_NOTICE: [],
    PAYMENT_LIST: [],
    SERVICE_DOCUMENT: [],
  };
  uploadError.value = {
    ACCEPTANCE_NOTICE: '',
    PAYMENT_LIST: '',
    SERVICE_DOCUMENT: '',
  };
  uploading.value = null;
  error.value = '';
  success.value = '';
  submitting.value = false;
  draftLoading.value = false;
  draftSaving.value = false;
  savedVersion.value = null;
  hearingAiResult.value = null;
  hearingAiLoading.value = false;
  hearingAiFilledKeys.value = new Set();
  acceptanceAiResult.value = null;
  acceptanceAiLoading.value = false;
  acceptanceAiFilledKeys.value = new Set();
  unknownRequest.value = null;
  requestFingerprint = '';
  requestKey = '';
}
watch(
  [() => props.item.id, () => props.contextKey],
  () => {
    revision += 1;
    abortDownloads();
    clearContext();
  },
  { immediate: true, flush: 'sync' },
);
const minimumAcceptedAt = computed(() => {
  const candidates = [props.item.filingSubmission?.submittedAt];
  if (props.item.origin?.kind === 'EXTERNAL_ENTRY')
    candidates.push(props.item.origin.stageReachedOn);
  return (
    candidates
      .filter((value): value is string => value !== undefined)
      .sort()
      .at(-1) ?? ''
  );
});
watch(
  [() => props.item.stage, () => unknownRequest.value !== null] as const,
  ([stage, hasUnknownRequest], [previousStage, previouslyUnknown]) => {
    if (
      hasUnknownRequest &&
      stage === 'WAITING_HEARING' &&
      (previousStage !== stage || !previouslyUnknown)
    ) {
      notifyWorkflowChanged();
    }
  },
  { flush: 'sync' },
);
onDeactivated(() => {
  active = false;
  revision += 1;
  abortDownloads();
  submitting.value = false;
  uploading.value = null;
});
onActivated(() => {
  active = true;
});
onBeforeUnmount(() => {
  active = false;
  revision += 1;
  abortDownloads();
});

const canRegister = computed(
  () =>
    props.item.stage === 'WAITING_FORMAL_ACCEPTANCE' &&
    props.item.canRegisterAcceptance &&
    props.item.acceptance === null,
);

// 待开庭阶段的「更新」卡：直接改开庭时间与地点，不必再走单独的更正流程。
const arranged = computed(() => props.item.hearing?.currentArrangement ?? null);
const updateHearingAt = ref(arranged.value?.hearingAt?.slice(0, 10) ?? '');
const updateHearingPlace = ref(arranged.value?.hearingPlace ?? '');
const updateJudgeName = ref(arranged.value?.judgeName ?? '');
const hearingBusy = ref(false);
const hearingError = ref('');
const hearingSuccess = ref('');
watch(arranged, (value) => {
  updateHearingAt.value = value?.hearingAt?.slice(0, 10) ?? '';
  updateHearingPlace.value = value?.hearingPlace ?? '';
  updateJudgeName.value = value?.judgeName ?? '';
});
function onHearingAiResult(result: CaseAiExtractionResult): void {
  hearingAiResult.value = result;
  hearingError.value = '';
  hearingSuccess.value = '';
}
function applyHearingAiFields(values: Record<string, string>): void {
  const next = new Set(hearingAiFilledKeys.value);
  if (typeof values.hearingAt === 'string') {
    updateHearingAt.value = values.hearingAt;
    next.add('hearingAt');
  }
  if (typeof values.hearingPlace === 'string') {
    updateHearingPlace.value = values.hearingPlace;
    next.add('hearingPlace');
  }
  if (typeof values.judgeName === 'string') {
    updateJudgeName.value = values.judgeName;
    next.add('judgeName');
  }
  hearingAiFilledKeys.value = next;
  hearingAiResult.value = null;
}
function clearHearingAiHighlight(key: string): void {
  if (!hearingAiFilledKeys.value.has(key)) return;
  const next = new Set(hearingAiFilledKeys.value);
  next.delete(key);
  hearingAiFilledKeys.value = next;
}
function onAcceptanceAiResult(result: CaseAiExtractionResult): void {
  acceptanceAiResult.value = result;
  error.value = '';
  success.value = '';
}
function applyAcceptanceAiFields(values: Record<string, string>): void {
  const next = new Set(acceptanceAiFilledKeys.value);
  if (typeof values.courtCaseNo === 'string') {
    courtCaseNo.value = values.courtCaseNo;
    next.add('courtCaseNo');
  }
  if (typeof values.acceptedAt === 'string') {
    acceptedAt.value = values.acceptedAt;
    next.add('acceptedAt');
  }
  if (typeof values.paymentDueAt === 'string') {
    paymentDueAt.value = values.paymentDueAt;
    next.add('paymentDueAt');
  }
  if (typeof values.judgeName === 'string') {
    judgeName.value = values.judgeName;
    next.add('judgeName');
  }
  if (typeof values.hearingAt === 'string') {
    hearingAt.value = values.hearingAt;
    next.add('hearingAt');
  }
  if (typeof values.hearingPlace === 'string') {
    hearingPlace.value = values.hearingPlace;
    next.add('hearingPlace');
  }
  acceptanceAiFilledKeys.value = next;
  acceptanceAiResult.value = null;
}
function clearAcceptanceAiHighlight(key: string): void {
  if (!acceptanceAiFilledKeys.value.has(key)) return;
  const next = new Set(acceptanceAiFilledKeys.value);
  next.delete(key);
  acceptanceAiFilledKeys.value = next;
}
const canAdvanceHearingNow = computed(() => {
  if (
    props.lawyer ||
    props.item.stage !== 'WAITING_HEARING' ||
    !props.item.canScheduleHearing
  )
    return false;
  const scheduledDate = arranged.value?.hearingAt?.slice(0, 10) ?? '';
  return Boolean(scheduledDate) && scheduledDate <= todayShanghai();
});
const advancingHearing = ref(false);
async function advanceHearingNow(): Promise<void> {
  if (
    hearingBusy.value ||
    advancingHearing.value ||
    !canAdvanceHearingNow.value
  )
    return;
  advancingHearing.value = true;
  hearingError.value = '';
  hearingSuccess.value = '';
  try {
    await advanceCaseHearingNow(props.item.id, props.item.version);
    hearingSuccess.value = '已确认开庭并推进至「待判决」。';
    notifyWorkflowChanged();
    emit('changed');
    emit('refresh');
  } catch (error) {
    hearingError.value =
      error instanceof Error && error.message
        ? error.message
        : '推进待判决失败，请刷新后重试。';
  } finally {
    advancingHearing.value = false;
  }
}
async function saveHearing(): Promise<void> {
  if (hearingBusy.value) return;
  hearingBusy.value = true;
  hearingError.value = '';
  hearingSuccess.value = '';
  try {
    await scheduleCaseHearing(props.item.id, {
      expectedVersion: props.item.version,
      idempotencyKey: globalThis.crypto.randomUUID(),
      hearingAt: updateHearingAt.value || null,
      hearingPlace: updateHearingPlace.value.trim() || null,
      judgeName: updateJudgeName.value.trim() || null,
    });
    hearingSuccess.value = '开庭时间已更新。';
    hearingAiFilledKeys.value = new Set();
    hearingAiResult.value = null;
    emit('refresh');
  } catch (error) {
    hearingError.value =
      error instanceof Error && error.message
        ? error.message
        : '开庭时间更新失败，请重试。';
  } finally {
    hearingBusy.value = false;
  }
}

watch(
  [() => props.item.id, () => props.contextKey, canRegister],
  async ([id, , allowed]) => {
    if (!allowed) return;
    const context = captureContext();
    draftLoading.value = true;
    try {
      const { draft, version } = await caseAcceptanceDraft(id, audience.value);
      if (!isCurrent(context) || !draft) return;
      savedVersion.value = version;
      acceptedAt.value = draft.acceptedAt ?? '';
      paymentDueAt.value = draft.paymentDueAt ?? '';
      courtCaseNo.value = draft.courtCaseNo ?? '';
      hearingAt.value = draft.hearingAt ?? '';
      hearingPlace.value = draft.hearingPlace ?? '';
      judgeName.value = draft.judgeName ?? '';
      courtDisclosureText.value = draft.courtDisclosureText ?? '';
      disclosureFiles.value = (
        draft.courtDisclosureContentVersionIds ?? []
      ).map((contentVersionId) => ({
        contentVersionId,
        filename: '已保存的披露附件',
      }));
      selected.value = new Set([
        ...draft.acceptanceNoticeContentVersionIds,
        ...draft.paymentListContentVersionIds,
        ...draft.serviceDocumentContentVersionIds,
      ]);
    } catch {
      if (isCurrent(context))
        error.value = '无法读取正式立案草稿，请刷新后核对。';
    } finally {
      if (isCurrent(context)) draftLoading.value = false;
    }
  },
  { immediate: true },
);
const canUpload = computed(
  () =>
    props.item.canUploadAcceptanceMaterials &&
    (props.item.stage === 'WAITING_FORMAL_ACCEPTANCE' ||
      props.item.stage === 'WAITING_HEARING'),
);
function files(category: Category, bucket: 'available' | 'frozen' | 'later') {
  const serverFiles = props.item.acceptanceMaterials[category][bucket];
  if (bucket !== 'available') return serverFiles;
  const known = new Set(
    [
      ...props.item.acceptanceMaterials[category].available,
      ...props.item.acceptanceMaterials[category].frozen,
      ...props.item.acceptanceMaterials[category].later,
    ].map((file) => file.contentVersionId),
  );
  return [
    ...serverFiles,
    ...uploaded.value[category].filter(
      (file) => !known.has(file.contentVersionId),
    ),
  ];
}
function activeMaterialCount(category: Category): number {
  return new Set(
    [
      ...props.item.acceptanceMaterials[category].available,
      ...props.item.acceptanceMaterials[category].frozen,
      ...props.item.acceptanceMaterials[category].later,
      ...uploaded.value[category],
    ].map((file) => file.materialId),
  ).size;
}
function validBusinessDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}
const ready = computed(
  () =>
    canRegister.value &&
    !draftBusy.value &&
    validBusinessDate(acceptedAt.value) &&
    acceptedAt.value <= todayShanghai() &&
    acceptedAt.value >= minimumAcceptedAt.value &&
    (props.item.filingSubmission !== null ||
      props.item.origin?.kind === 'EXTERNAL_ENTRY') &&
    courtCaseNo.value.trim().length >= 1 &&
    courtCaseNo.value.trim().length <= 100 &&
    (!hearingAt.value ||
      (validBusinessDate(hearingAt.value) &&
        hearingAt.value >= acceptedAt.value)) &&
    hearingPlace.value.trim().length <= 500 &&
    judgeName.value.trim().length <= 200 &&
    courtDisclosureText.value.trim().length <= 2000 &&
    uploading.value === null &&
    !disclosureUploading.value &&
    unknownRequest.value === null &&
    !submitting.value,
);
const submitBlockers = computed(() => {
  const blockers: string[] = [];
  if (
    !validBusinessDate(acceptedAt.value) ||
    acceptedAt.value > todayShanghai()
  )
    blockers.push('立案受理日期（须为有效日期且不晚于今天）');
  else if (acceptedAt.value < minimumAcceptedAt.value)
    blockers.push(`立案受理日期不得早于 ${minimumAcceptedAt.value}`);
  if (
    props.item.filingSubmission === null &&
    props.item.origin?.kind !== 'EXTERNAL_ENTRY'
  )
    blockers.push('缺少前置提交立案记录');
  if (
    courtCaseNo.value.trim().length < 1 ||
    courtCaseNo.value.trim().length > 100
  )
    blockers.push('法院案号（1 至 100 字）');
  if (
    hearingAt.value &&
    (!validBusinessDate(hearingAt.value) || hearingAt.value < acceptedAt.value)
  )
    blockers.push('开庭日期不能早于立案受理日期');
  if (hearingPlace.value.trim().length > 500)
    blockers.push('开庭地点不超过 500 字');
  if (judgeName.value.trim().length > 200)
    blockers.push('承办法官不超过 200 字');
  if (courtDisclosureText.value.trim().length > 2000)
    blockers.push('披露数据不超过 2000 字');
  if (uploading.value !== null || disclosureUploading.value)
    blockers.push('文件上传中');
  return blockers;
});
function makeKey(): string {
  return typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
function selectedIds(category: Category): string[] {
  return files(category, 'available')
    .filter((file) => selected.value.has(file.contentVersionId))
    .map((file) => file.contentVersionId);
}
function makeInput(): RegisterCaseAcceptanceInput {
  const input: RegisterCaseAcceptanceInput = {
    expectedVersion: savedVersion.value ?? props.item.version,
    idempotencyKey: requestKey || (requestKey = makeKey()),
    paymentDueAt: paymentDueAt.value || null,
    acceptedAt: acceptedAt.value,
    courtCaseNo: courtCaseNo.value.trim(),
    acceptanceNoticeContentVersionIds: selectedIds('ACCEPTANCE_NOTICE'),
    paymentListContentVersionIds: selectedIds('PAYMENT_LIST'),
    serviceDocumentContentVersionIds: selectedIds('SERVICE_DOCUMENT'),
    hearingAt: hearingAt.value || null,
    hearingPlace: hearingPlace.value.trim() || null,
    judgeName: judgeName.value.trim() || null,
    courtDisclosureText: courtDisclosureText.value.trim() || null,
    courtDisclosureContentVersionIds: disclosureFiles.value.map(
      (file) => file.contentVersionId,
    ),
  };
  const fingerprint = JSON.stringify({ ...input, idempotencyKey: undefined });
  if (fingerprint !== requestFingerprint) {
    requestFingerprint = fingerprint;
    requestKey = makeKey();
    input.idempotencyKey = requestKey;
  }
  return input;
}
function failureMessage(reason: unknown): string {
  if (
    reason instanceof ApiError &&
    ['NETWORK_ERROR', 'TIMEOUT', 'INTERNAL_ERROR', 'INVALID_RESPONSE'].includes(
      reason.code,
    )
  )
    return '登记结果暂时未知；请刷新核对，或使用相同请求安全重试。';
  if (
    reason instanceof ApiError &&
    ['VERSION_CONFLICT', 'INVALID_STATE'].includes(reason.code)
  )
    return '案件阶段或版本已变化，请刷新案件后核对登记结果。';
  if (reason instanceof ApiError && reason.code === 'IDEMPOTENCY_CONFLICT')
    return '请求键已用于不同的正式立案信息，请刷新案件后重新填写。';
  if (
    reason instanceof ApiError &&
    ['ACTION_FORBIDDEN', 'CASE_ACTION_FORBIDDEN', 'FORBIDDEN'].includes(
      reason.code,
    )
  )
    return '当前账号无权登记此案件。';
  if (reason instanceof ApiError && reason.code === 'VALIDATION_ERROR')
    return '正式立案信息未通过校验，请核对日期、案号和材料。';
  return '正式立案登记失败，请稍后重试或刷新核对。';
}
async function register(input: RegisterCaseAcceptanceInput): Promise<void> {
  const context = captureContext();
  unknownRequest.value = input;
  submitting.value = true;
  error.value = '';
  try {
    if (props.submitCommand) await props.submitCommand(input);
    else
      await registerCaseAcceptance(
        context.caseId,
        input,
        props.lawyer ? 'lawyer' : 'internal',
      );
    if (!isCurrent(context)) return;
    unknownRequest.value = null;
    success.value =
      '正式立案登记已完成；填写的开庭与披露信息已一并登记，案件进入待开庭。';
    requestFingerprint = '';
    requestKey = '';
    notifyWorkflowChanged();
    emit('changed');
  } catch (reason) {
    if (!isCurrent(context)) return;
    error.value = failureMessage(reason);
    notifyErrorMessage(error.value);
    if (error.value.startsWith('登记结果暂时未知'))
      unknownRequest.value = input;
    else if (
      reason instanceof ApiError &&
      ['VERSION_CONFLICT', 'INVALID_STATE', 'IDEMPOTENCY_CONFLICT'].includes(
        reason.code,
      )
    ) {
      unknownRequest.value = null;
      requestFingerprint = '';
      requestKey = '';
      emit('refresh');
    } else unknownRequest.value = null;
  } finally {
    if (isCurrent(context)) submitting.value = false;
  }
}
async function saveDraft(): Promise<void> {
  if (
    !canRegister.value ||
    draftBusy.value ||
    submitting.value ||
    uploading.value ||
    unknownRequest.value
  )
    return;
  const context = captureContext();
  draftSaving.value = true;
  error.value = '';
  success.value = '';
  try {
    const result = await caseAcceptanceDraft(context.caseId, audience.value, {
      expectedVersion: savedVersion.value ?? props.item.version,
      ...(acceptedAt.value ? { acceptedAt: acceptedAt.value } : {}),
      paymentDueAt: paymentDueAt.value || null,
      ...(courtCaseNo.value.trim()
        ? { courtCaseNo: courtCaseNo.value.trim() }
        : {}),
      acceptanceNoticeContentVersionIds: selectedIds('ACCEPTANCE_NOTICE'),
      paymentListContentVersionIds: selectedIds('PAYMENT_LIST'),
      serviceDocumentContentVersionIds: selectedIds('SERVICE_DOCUMENT'),
      hearingAt: updateHearingAt.value || null,
      hearingPlace: updateHearingPlace.value.trim() || null,
      judgeName: updateJudgeName.value.trim() || null,
      courtDisclosureText: courtDisclosureText.value.trim() || null,
      courtDisclosureContentVersionIds: disclosureFiles.value.map(
        (file) => file.contentVersionId,
      ),
    });
    if (!isCurrent(context)) return;
    savedVersion.value = result.version;
    success.value = '已保存草稿，案件仍在待正式立案。';
    emit('draft-saved');
  } catch (reason) {
    if (isCurrent(context))
      error.value =
        reason instanceof ApiError
          ? reason.message
          : '草稿保存失败，请刷新后核对。';
  } finally {
    if (isCurrent(context)) draftSaving.value = false;
  }
}

const feeValid = computed(() => {
  const value = feeAmount.value.trim();
  return (
    /^(?:0|[1-9]\d{0,13})(?:\.\d{1,2})?$/u.test(value) && Number(value) > 0
  );
});
function openFee(): void {
  feeOpen.value = true;
  feeError.value = '';
}
function closeFee(): void {
  if (feeSubmitting.value) return;
  feeOpen.value = false;
  feeError.value = '';
}
async function confirmFee(): Promise<void> {
  if (!feeValid.value || feeSubmitting.value || !canRegister.value) return;
  const context = captureContext();
  feeSubmitting.value = true;
  feeError.value = '';
  try {
    await createFee({
      caseId: context.caseId,
      type: '诉讼费',
      direction: '支出',
      amount: feeAmount.value.trim(),
      status: '发起',
      feeDate: todayShanghai(),
      idempotencyKey: makeKey(),
    });
    if (!isCurrent(context)) return;
    feeOpen.value = false;
    feeAmount.value = '';
    success.value = '已在费用中心创建一条状态为“发起”的诉讼费记录。';
    notifyWorkflowChanged();
    emit('refresh');
  } catch (reason) {
    if (isCurrent(context))
      feeError.value =
        reason instanceof ApiError
          ? reason.message
          : '发起缴费失败，请稍后重试。';
  } finally {
    if (isCurrent(context)) feeSubmitting.value = false;
  }
}
async function submit(): Promise<void> {
  if (!ready.value) return;
  await register(makeInput());
}
async function retry(): Promise<void> {
  if (!unknownRequest.value || submitting.value) return;
  await register(unknownRequest.value);
}
function supported(file: InstanceType<typeof globalThis.File>): boolean {
  const extension = file.name.toLowerCase().match(/\.[^.]+$/u)?.[0];
  const types = new Map([
    ['.pdf', 'application/pdf'],
    ['.jpg', 'image/jpeg'],
    ['.jpeg', 'image/jpeg'],
    ['.png', 'image/png'],
  ]);
  return extension !== undefined && types.get(extension) === file.type;
}
async function uploadFiles(
  event: InstanceType<typeof globalThis.Event>,
  category: Category,
): Promise<void> {
  const input = event.target;
  if (!(input instanceof globalThis.HTMLInputElement)) return;
  const chosen = Array.from(input.files ?? []);
  input.value = '';
  uploadError.value[category] = '';
  if (!chosen.length || !canUpload.value || unknownRequest.value) return;
  if (activeMaterialCount(category) + chosen.length > 10) {
    uploadError.value[category] =
      '该类材料已达到每案10份上限；系统不能删除、替换或扩容。';
    return;
  }
  if (chosen.some((file) => file.size > 50 * 1024 * 1024 || !supported(file))) {
    uploadError.value[category] = '仅支持单份不超过50MiB的PDF、JPEG或PNG文件。';
    return;
  }
  const context = captureContext();
  uploading.value = category;
  try {
    for (const file of chosen) {
      if (!isCurrent(context)) return;
      const result = await uploadMaterialFile({
        ownerType: 'CASE',
        ownerId: context.caseId,
        category,
        purpose: category,
        file,
      });
      if (!isCurrent(context)) return;
      uploaded.value[category] = [
        ...uploaded.value[category],
        {
          materialId: result.materialId,
          contentVersionId: result.contentVersionId,
          originalFilename: result.originalFilename,
          mimeType: result.mimeType,
        },
      ];
    }
    emit('refresh');
  } catch (reason) {
    if (isCurrent(context))
      uploadError.value[category] =
        reason instanceof ApiError && reason.code === 'VALIDATION_ERROR'
          ? '仅支持单份不超过50MiB的PDF、JPEG或PNG文件。'
          : '材料上传失败，请检查连接后重试。';
  } finally {
    if (isCurrent(context)) uploading.value = null;
  }
}
async function uploadDisclosureFiles(
  event: InstanceType<typeof globalThis.Event>,
): Promise<void> {
  const input = event.target;
  if (!(input instanceof globalThis.HTMLInputElement)) return;
  const chosen = Array.from(input.files ?? []);
  input.value = '';
  disclosureError.value = '';
  if (!chosen.length || !canRegister.value || unknownRequest.value) return;
  if (disclosureFiles.value.length + chosen.length > 10) {
    disclosureError.value = '披露附件每案最多10份；系统不能删除、替换或扩容。';
    return;
  }
  if (chosen.some((file) => file.size > 50 * 1024 * 1024 || !supported(file))) {
    disclosureError.value = '仅支持单份不超过50MiB的PDF、JPEG或PNG文件。';
    return;
  }
  const context = captureContext();
  disclosureUploading.value = true;
  try {
    for (const file of chosen) {
      if (!isCurrent(context)) return;
      const result = await uploadMaterialFile({
        ownerType: 'CASE',
        ownerId: context.caseId,
        category: 'CASE_COURT_DISCLOSURE_ATTACHMENT',
        purpose: 'CASE_COURT_DISCLOSURE_ATTACHMENT',
        file,
        caseSupplementReason: '正式立案登记时录入法院披露',
      });
      if (!isCurrent(context)) return;
      disclosureFiles.value = [
        ...disclosureFiles.value,
        {
          contentVersionId: result.contentVersionId,
          filename: result.originalFilename,
        },
      ];
    }
    success.value = '';
  } catch (reason) {
    if (isCurrent(context))
      disclosureError.value =
        reason instanceof ApiError && reason.code === 'VALIDATION_ERROR'
          ? '仅支持单份不超过50MiB的PDF、JPEG或PNG文件。'
          : '披露附件上传失败，请检查连接后重试。';
  } finally {
    if (isCurrent(context)) disclosureUploading.value = false;
  }
}
function removeDisclosureFile(contentVersionId: string): void {
  disclosureFiles.value = disclosureFiles.value.filter(
    (file) => file.contentVersionId !== contentVersionId,
  );
  disclosureError.value = '';
  error.value = '';
  success.value = '';
}
const removedMaterialIds = ref<Set<string>>(new Set());
function isRemovedMaterial(file: CaseFile): boolean {
  return removedMaterialIds.value.has(file.materialId);
}
async function removeMaterial(file: CaseFile): Promise<void> {
  if (submitting.value || draftBusy.value || unknownRequest.value !== null)
    return;
  const confirmed = globalThis.window.confirm(
    `确认删除材料「${file.originalFilename}」？删除后不可恢复。`,
  );
  if (!confirmed) return;
  error.value = '';
  success.value = '';
  try {
    const context = captureContext();
    await deleteCaseMaterial(props.item.id, file.materialId);
    if (!isCurrent(context)) return;
    selected.value.delete(file.contentVersionId);
    removedMaterialIds.value = new Set([
      ...removedMaterialIds.value,
      file.materialId,
    ]);
    globalThis.window.alert('材料已删除');
    emit('refresh');
  } catch {
    error.value = '删除失败，请稍后重试。';
  }
}

async function download(file: CaseFile): Promise<void> {
  const context = captureContext();
  const controller = new AbortController();
  downloads.add(controller);
  error.value = '';
  try {
    await downloadMaterialVersion(
      file.materialId,
      file.contentVersionId,
      controller.signal,
    );
  } catch {
    if (isCurrent(context) && !controller.signal.aborted)
      error.value = '材料下载失败，请稍后重试。';
  } finally {
    downloads.delete(controller);
  }
}
</script>

<template>
  <section class="demo-card demo-card--pad" data-test="case-acceptance-panel">
    <template v-if="canRegister">
      <h2 class="form-section-title">正式立案登记</h2>
      <p class="field-help">填写日期与案号即进入待开庭；材料可后补。</p>
    </template>
    <template v-else>
      <h2 class="form-section-title">更新</h2>
      <div class="form-stack" data-test="acceptance-hearing-form">
        <div
          v-if="item.stage === 'WAITING_HEARING' && item.canScheduleHearing"
          class="acceptance-hearing-ai"
        >
          <AiExtractTrigger
            ref="hearingAiTrigger"
            :case-id="item.id"
            scene="CASE_HEARING_SUMMONS"
            :audience="lawyer ? 'lawyer' : 'internal'"
            :context-key="contextKey"
            :disabled="hearingBusy || advancingHearing"
            button-label="AI 识别开庭传票"
            @result="onHearingAiResult"
            @clear="hearingAiResult = null"
            @loading-change="hearingAiLoading = $event"
          />
          <AiCandidateConfirm
            v-if="hearingAiResult"
            :result="hearingAiResult"
            :current-values="{
              hearingAt: updateHearingAt,
              hearingPlace: updateHearingPlace,
              judgeName: updateJudgeName,
            }"
            :disabled="hearingBusy || advancingHearing"
            :hd-retrying="hearingAiLoading"
            @apply="applyHearingAiFields"
            @retry-hd="hearingAiTrigger?.retryHd()"
            @close="hearingAiResult = null"
          />
        </div>
        <label>
          <span>开庭日期</span>
          <input
            v-model="updateHearingAt"
            type="date"
            :class="{ 'ai-filled-input': hearingAiFilledKeys.has('hearingAt') }"
            data-test="acceptance-hearing-at"
            @input="clearHearingAiHighlight('hearingAt')"
          />
        </label>
        <label>
          <span>开庭地点</span>
          <input
            v-model="updateHearingPlace"
            :class="{
              'ai-filled-input': hearingAiFilledKeys.has('hearingPlace'),
            }"
            data-test="acceptance-hearing-place"
            @input="clearHearingAiHighlight('hearingPlace')"
          />
        </label>
        <label>
          <span>法官</span>
          <input
            v-model="updateJudgeName"
            :class="{ 'ai-filled-input': hearingAiFilledKeys.has('judgeName') }"
            data-test="acceptance-hearing-judge"
            @input="clearHearingAiHighlight('judgeName')"
          />
        </label>
        <p v-if="hearingError" role="alert" class="submit-error">
          {{ hearingError }}
        </p>
        <p v-if="hearingSuccess" role="status">{{ hearingSuccess }}</p>
        <Teleport
          :to="footerTarget ?? 'body'"
          :disabled="!props.dockActions || !footerTarget"
        >
          <ElButton
            v-if="canAdvanceHearingNow"
            data-test="acceptance-hearing-advance"
            :loading="advancingHearing"
            :disabled="hearingBusy || advancingHearing"
            @click="advanceHearingNow"
          >
            已开庭，推进至待判决
          </ElButton>
          <ElButton
            type="primary"
            data-test="acceptance-hearing-save"
            :loading="hearingBusy"
            :disabled="hearingBusy || advancingHearing"
            @click="saveHearing"
          >
            保存开庭时间
          </ElButton>
        </Teleport>
      </div>
      <h3 class="form-section-title">补交受理材料</h3>
    </template>

    <form v-if="canRegister" class="form-stack" @submit.prevent="submit">
      <div class="acceptance-hearing-ai">
        <AiExtractTrigger
          ref="acceptanceAiTrigger"
          :case-id="item.id"
          scene="CASE_ACCEPTANCE_NOTICE"
          :audience="lawyer ? 'lawyer' : 'internal'"
          :context-key="contextKey"
          :disabled="unknownRequest !== null || submitting || draftBusy"
          button-label="AI 识别立案受理通知书"
          @result="onAcceptanceAiResult"
          @clear="acceptanceAiResult = null"
          @loading-change="acceptanceAiLoading = $event"
        />
        <AiCandidateConfirm
          v-if="acceptanceAiResult"
          :result="acceptanceAiResult"
          :current-values="{
            courtCaseNo,
            acceptedAt,
            paymentDueAt,
            judgeName,
            hearingAt,
            hearingPlace,
          }"
          :disabled="unknownRequest !== null || submitting || draftBusy"
          :hd-retrying="acceptanceAiLoading"
          @apply="applyAcceptanceAiFields"
          @retry-hd="acceptanceAiTrigger?.retryHd()"
          @close="acceptanceAiResult = null"
        />
      </div>
      <label>
        <span>立案受理日期 <span class="required-mark">*</span></span>
        <input
          v-model="acceptedAt"
          data-test="acceptance-accepted-at"
          type="date"
          required
          :min="minimumAcceptedAt"
          :max="todayShanghai()"
          :class="{
            'ai-filled-input': acceptanceAiFilledKeys.has('acceptedAt'),
          }"
          :disabled="unknownRequest !== null || submitting || draftBusy"
          @input="
            clearAcceptanceAiHighlight('acceptedAt');
            error = '';
            success = '';
          "
        />
      </label>
      <label
        >缴费截止日期<input
          v-model="paymentDueAt"
          type="date"
          :class="{
            'ai-filled-input': acceptanceAiFilledKeys.has('paymentDueAt'),
          }"
          :disabled="submitting || draftBusy"
          @input="clearAcceptanceAiHighlight('paymentDueAt')"
      /></label>
      <label>
        <span>法院案号 <span class="required-mark">*</span></span>
        <input
          v-model="courtCaseNo"
          data-test="acceptance-court-case-no"
          maxlength="100"
          required
          :class="{
            'ai-filled-input': acceptanceAiFilledKeys.has('courtCaseNo'),
          }"
          :disabled="unknownRequest !== null || submitting || draftBusy"
          @input="
            clearAcceptanceAiHighlight('courtCaseNo');
            error = '';
            success = '';
          "
        />
      </label>
      <label>
        <span>开庭日期</span>
        <input
          v-model="hearingAt"
          data-test="acceptance-hearing-at"
          type="date"
          :min="acceptedAt"
          :class="{
            'ai-filled-input': acceptanceAiFilledKeys.has('hearingAt'),
          }"
          :disabled="unknownRequest !== null || submitting || draftBusy"
          @input="
            clearAcceptanceAiHighlight('hearingAt');
            error = '';
            success = '';
          "
        />
        <span class="field-help"
          >法院通知的开庭日期；填写后随本次登记一并建立开庭安排。</span
        >
      </label>
      <label>
        <span>开庭地点</span>
        <input
          v-model="hearingPlace"
          data-test="acceptance-hearing-place"
          maxlength="500"
          :class="{
            'ai-filled-input': acceptanceAiFilledKeys.has('hearingPlace'),
          }"
          :disabled="unknownRequest !== null || submitting || draftBusy"
          @input="
            clearAcceptanceAiHighlight('hearingPlace');
            error = '';
            success = '';
          "
        />
      </label>
      <label>
        <span>承办法官</span>
        <input
          v-model="judgeName"
          data-test="acceptance-judge-name"
          maxlength="200"
          :class="{
            'ai-filled-input': acceptanceAiFilledKeys.has('judgeName'),
          }"
          :disabled="unknownRequest !== null || submitting || draftBusy"
          @input="
            clearAcceptanceAiHighlight('judgeName');
            error = '';
            success = '';
          "
        />
      </label>
      <label>
        <span>披露数据</span>
        <textarea
          v-model="courtDisclosureText"
          data-test="acceptance-disclosure-text"
          maxlength="2000"
          rows="3"
          :disabled="unknownRequest !== null || submitting || draftBusy"
          @input="
            error = '';
            success = '';
          "
        ></textarea>
        <span class="field-help"
          >法院披露的文本；与附件一起记入本案法院披露补录。</span
        >
      </label>
      <label>
        <span>披露附件</span>
        <input
          data-test="acceptance-disclosure-files"
          type="file"
          accept=".pdf,.jpg,.jpeg,.png"
          multiple
          :disabled="
            unknownRequest !== null ||
            submitting ||
            draftBusy ||
            disclosureUploading ||
            disclosureFiles.length >= 10
          "
          @change="uploadDisclosureFiles"
        />
      </label>
      <p v-if="disclosureUploading" class="field-help">正在上传披露附件…</p>
      <p v-if="disclosureError" class="submit-error" role="alert">
        {{ disclosureError }}
      </p>
      <ul
        v-if="disclosureFiles.length"
        data-test="acceptance-disclosure-list"
        class="field-help"
      >
        <li v-for="file in disclosureFiles" :key="file.contentVersionId">
          {{ file.filename }}
          <button
            type="button"
            :disabled="unknownRequest !== null || submitting || draftBusy"
            @click="removeDisclosureFile(file.contentVersionId)"
          >
            移除
          </button>
        </li>
      </ul>
    </form>

    <p
      v-else-if="item.stage === 'WAITING_FORMAL_ACCEPTANCE'"
      class="field-help"
    >
      当前账号仅可查看此案件及其获准材料。
    </p>

    <p v-if="success" role="status">{{ success }}</p>
    <p v-if="error" class="submit-error" role="alert">{{ error }}</p>
    <p v-if="unknownRequest && item.acceptance" class="field-help">
      案件已有正式立案记录，本次提交结果尚未确认；请使用相同请求重试核对。
    </p>
    <ElButton
      v-if="unknownRequest"
      type="primary"
      data-test="acceptance-retry"
      :loading="submitting"
      :disabled="submitting || draftBusy"
      @click="retry"
      >使用相同请求重试</ElButton
    >

    <div class="form-stack">
      <section v-for="category in categories" :key="category.value">
        <h3>{{ category.label }}</h3>
        <p v-if="canRegister" class="field-help">
          可选材料（登记时未选择的材料仍可查看）
        </p>
        <ul
          v-if="files(category.value, 'available').length"
          class="notary-offices-list"
        >
          <li
            v-for="file in files(category.value, 'available')"
            v-show="!isRemovedMaterial(file)"
            :key="file.contentVersionId"
          >
            <label v-if="canRegister" class="checkbox-row">
              <input
                type="checkbox"
                :checked="selected.has(file.contentVersionId)"
                :disabled="unknownRequest !== null || submitting || draftBusy"
                @change="
                  selected.has(file.contentVersionId)
                    ? selected.delete(file.contentVersionId)
                    : selected.add(file.contentVersionId)
                "
              />
              {{ file.originalFilename }}
            </label>
            <template v-else>{{ file.originalFilename }}</template>
            <ElButton text @click="download(file)">下载</ElButton>
            <ElButton
              v-if="canRegister"
              text
              data-test="acceptance-remove-material"
              :disabled="unknownRequest !== null || submitting || draftBusy"
              @click="removeMaterial(file)"
              >删除</ElButton
            >
          </li>
        </ul>
        <p v-else class="field-help">当前没有可选材料。</p>
        <template v-for="bucket in buckets" :key="bucket">
          <h4 v-if="files(category.value, bucket).length">
            {{ bucket === 'frozen' ? '受理时冻结的版本' : '受理后补传材料' }}
          </h4>
          <ul
            v-if="files(category.value, bucket).length"
            class="notary-offices-list"
          >
            <li
              v-for="file in files(category.value, bucket)"
              v-show="!isRemovedMaterial(file)"
              :key="file.contentVersionId"
            >
              {{ file.originalFilename }}
              <ElButton text @click="download(file)">下载</ElButton>
            </li>
          </ul>
        </template>
        <label v-if="canUpload" class="upload-field">
          <span>上传{{ category.label }}（可多选）</span>
          <input
            :data-test="`acceptance-material-input-${category.value}`"
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            multiple
            :disabled="
              uploading !== null ||
              draftBusy ||
              submitting ||
              unknownRequest !== null ||
              activeMaterialCount(category.value) >= 10
            "
            @change="uploadFiles($event, category.value)"
          />
        </label>
        <p v-if="activeMaterialCount(category.value) >= 10" class="field-help">
          该类材料已达到每案10份有效材料上限。
        </p>
        <p v-if="uploadError[category.value]" class="submit-error" role="alert">
          {{ uploadError[category.value] }}
        </p>
      </section>
    </div>
    <p
      v-if="
        canRegister &&
        !submitting &&
        !draftBusy &&
        unknownRequest === null &&
        submitBlockers.length > 0
      "
      class="field-error"
      data-test="acceptance-submit-blockers"
    >
      请完善后再提交：{{ submitBlockers.join('、') }}
    </p>
    <div v-if="canRegister" class="operation-bar acceptance-actions">
      <ElButton
        data-test="acceptance-save"
        :disabled="
          draftBusy ||
          submitting ||
          uploading !== null ||
          unknownRequest !== null
        "
        :loading="draftSaving"
        @click="saveDraft"
        >保存</ElButton
      >
      <ElButton
        data-test="acceptance-fee-issue"
        :disabled="submitting || unknownRequest !== null"
        @click="openFee"
        >发起缴费</ElButton
      >
      <ElButton
        type="primary"
        data-test="acceptance-register"
        :disabled="!ready"
        :loading="submitting"
        @click="submit"
        >提交</ElButton
      >
    </div>

    <div
      v-if="feeOpen"
      class="fee-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="发起缴费"
      data-test="acceptance-fee-dialog"
      @click.self="closeFee"
    >
      <div class="fee-dialog">
        <header class="fee-dialog__head">
          <h3>发起缴费</h3>
          <button
            type="button"
            class="fee-dialog__close"
            aria-label="关闭"
            :disabled="feeSubmitting"
            @click="closeFee"
          >
            ×
          </button>
        </header>
        <div class="fee-dialog__body">
          <label class="fee-field">
            <span>费用类型</span>
            <input class="text-input" value="诉讼费" readonly />
          </label>
          <label class="fee-field">
            <span>金额（元） <span class="required-mark">*</span></span>
            <input
              v-model="feeAmount"
              class="text-input"
              inputmode="decimal"
              data-test="acceptance-fee-amount"
              placeholder="如：6500"
              :disabled="feeSubmitting"
            />
          </label>
          <p class="field-help">
            确认后将在「费用中心」创建一条状态为发起的缴费记录。
          </p>
          <p v-if="feeError" class="submit-error" role="alert">
            {{ feeError }}
          </p>
        </div>
        <footer class="fee-dialog__foot">
          <ElButton :disabled="feeSubmitting" @click="closeFee">取消</ElButton>
          <ElButton
            type="primary"
            data-test="acceptance-fee-confirm"
            :disabled="!feeValid || feeSubmitting"
            :loading="feeSubmitting"
            @click="confirmFee"
            >确认发起</ElButton
          >
        </footer>
      </div>
    </div>
  </section>
</template>

<style scoped>
.acceptance-hearing-ai {
  display: grid;
  gap: 8px;
}
.ai-filled-input {
  border-color: #3370ff;
  background-color: #f0f6ff;
}
.acceptance-actions {
  justify-content: flex-end;
}
.fee-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2100;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgb(0 0 0 / 45%);
}
.fee-dialog {
  width: min(420px, calc(100vw - 32px));
  border-radius: 10px;
  background: #fff;
  color: #1f2329;
  box-shadow: 0 12px 40px rgb(0 0 0 / 25%);
}
.fee-dialog__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  border-bottom: 1px solid #ebeef5;
}
.fee-dialog__head h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}
.fee-dialog__close {
  border: 0;
  background: none;
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  color: #8a919f;
}
.fee-dialog__body {
  display: grid;
  gap: 12px;
  padding: 16px 20px;
}
.fee-field {
  display: grid;
  gap: 6px;
  font-size: 13px;
  color: #4e5969;
}
.fee-dialog__foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 20px 16px;
}
</style>
