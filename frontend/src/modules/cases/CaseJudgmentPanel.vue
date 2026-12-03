<script setup lang="ts">
import {
  computed,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  ref,
  watch,
} from 'vue';
import { ElButton } from 'element-plus/es/components/button/index.mjs';
import {
  correctCaseJudgment,
  registerCaseJudgment,
  todayShanghai,
  type CaseDetail,
  type CaseFile,
  type CaseJudgmentFact,
  type CorrectCaseJudgmentInput,
  type LawyerCaseDetail,
  type RegisterCaseJudgmentInput,
} from '../../api/cases';
import { ApiError } from '../../api/http';
import type { CaseAiExtractionResult } from '../../api/case-ai-extraction';
import AiCandidateConfirm from '../../components/ai/AiCandidateConfirm.vue';
import AiExtractTrigger from '../../components/ai/AiExtractTrigger.vue';
import { getLitigationRefundWorkspace } from '../../api/litigation-refunds';
import {
  downloadMaterialVersion,
  uploadMaterialFile,
} from '../../api/materials';
import { useMaterialRemoval } from './use-material-removal';
import { notifyWorkflowChanged } from '../../app/workflow-events';

type PanelItem = Omit<
  Pick<
    CaseDetail | LawyerCaseDetail,
    | 'id'
    | 'stage'
    | 'version'
    | 'acceptance'
    | 'origin'
    | 'canRegisterJudgment'
    | 'canCorrectJudgment'
    | 'judgmentNextStep'
    | 'judgment'
  >,
  'judgmentNextStep'
> & { judgmentNextStep?: CaseDetail['judgmentNextStep'] };
type Command =
  | { kind: 'register'; input: RegisterCaseJudgmentInput }
  | { kind: 'correct'; input: CorrectCaseJudgmentInput };
const props = defineProps<{
  item: PanelItem;
  contextKey: string;
  lawyer?: boolean;
  editOnly?: boolean;
  editRequest?: number;
  submitCommand?: (command: Command) => Promise<void>;
}>();
const emit = defineEmits<{ changed: []; refresh: []; cancel: [] }>();
const {
  remove: removeMaterial,
  removing: removingMaterial,
  isRemoved,
} = useMaterialRemoval({
  caseId: () => props.item.id,
  onRemoved: () => emit('refresh'),
});

const judgmentReceivedAt = ref('');
type RefundStatus =
  'PENDING' | 'SUBMITTED' | 'RETURNED_UNSETTLED' | 'SETTLED' | 'RECEIVED';
const refundStatuses: ReadonlyArray<{ value: RefundStatus; label: string }> = [
  { value: 'PENDING', label: '待退' },
  { value: 'SUBMITTED', label: '已提交' },
  { value: 'RETURNED_UNSETTLED', label: '已退未结算' },
  { value: 'SETTLED', label: '已结算' },
  { value: 'RECEIVED', label: '已回款' },
];
type RefundPayee = 'PLAINTIFF' | 'LAW_FIRM';
type RefundRow = {
  key: number;
  party: 'COURT' | 'DEFENDANT';
  payee: RefundPayee;
  amount: string;
  status: RefundStatus;
};
const refundRows = ref<RefundRow[]>([]);
const canRecordRefund = ref(false);
let nextRefundKey = 0;
const amountFormat = /^(0|[1-9]\d{0,13})(\.\d{1,2})?$/u;
const refundTotal = computed(() => {
  const cents = refundRows.value.reduce((sum, row) => {
    const value = row.amount.trim();
    if (!amountFormat.test(value)) return sum;
    const [whole, fractional = ''] = value.split('.');
    return sum + BigInt(whole!) * 100n + BigInt(fractional.padEnd(2, '0'));
  }, 0n);
  return (
    (cents / 100n).toLocaleString('zh-CN') +
    '.' +
    (cents % 100n).toString().padStart(2, '0')
  );
});
const judgmentAmount = ref('');

const paidLitigationFee = ref('');
const correctionReason = ref('');
const selectedFiles = ref(new Set<string>());
const uploadedFiles = ref<CaseFile[]>([]);
const uploadError = ref('');
const uploading = ref(false);
const submitting = ref(false);
const error = ref('');
const success = ref('');
const judgmentAiTrigger = ref<InstanceType<typeof AiExtractTrigger> | null>(
  null,
);
const judgmentAiResult = ref<CaseAiExtractionResult | null>(null);
const judgmentAiLoading = ref(false);
const judgmentAiFilledKeys = ref<Set<string>>(new Set());
const unknownRequest = ref<Command | null>(null);
let revision = 0;
let active = true;
const downloads = new Set<AbortController>();

type OperationContext = { id: string; contextKey: string; revision: number };
function captureContext(): OperationContext {
  return { id: props.item.id, contextKey: props.contextKey, revision };
}
function isCurrent(context: OperationContext): boolean {
  return (
    active &&
    context.revision === revision &&
    context.id === props.item.id &&
    context.contextKey === props.contextKey
  );
}
function abortDownloads(): void {
  for (const controller of downloads) controller.abort();
  downloads.clear();
}
function allAvailableFiles(): CaseFile[] {
  const unique = new Map<string, CaseFile>();
  for (const file of [
    ...props.item.judgment.availableFiles,
    ...(props.item.judgment.current?.files ?? []),
    ...uploadedFiles.value,
  ]) {
    if (supportedMaterial(file)) unique.set(file.contentVersionId, file);
  }
  return [...unique.values()];
}
function resetContext(
  preservePendingState = false,
  preserveSuccess = false,
): void {
  const pendingCommand = unknownRequest.value;
  const commandSubmitting = submitting.value;
  const commandUploading = uploading.value;
  const acceptedFeedback = success.value;
  const current = props.item.judgment.current;
  judgmentReceivedAt.value = current?.judgmentReceivedAt ?? '';
  refundRows.value = [];
  canRecordRefund.value = false;
  judgmentAmount.value = current?.judgmentAmount ?? '';
  paidLitigationFee.value = current?.paidLitigationFee ?? '';
  correctionReason.value = '';
  uploadedFiles.value = [];
  uploadError.value = '';
  uploading.value = preservePendingState && commandUploading;
  submitting.value = preservePendingState && commandSubmitting;
  error.value = '';
  success.value = preserveSuccess ? acceptedFeedback : '';
  if (!preservePendingState) {
    judgmentAiResult.value = null;
    judgmentAiLoading.value = false;
    judgmentAiFilledKeys.value = new Set();
  }
  unknownRequest.value = preservePendingState ? pendingCommand : null;
  selectedFiles.value = new Set();
  if (props.editOnly && current) {
    selectedFiles.value = new Set(
      current.files.map((file) => file.contentVersionId),
    );
    return;
  }
  const available = allAvailableFiles();
  if (available.length === 1)
    selectedFiles.value = new Set([available[0]!.contentVersionId]);
}
watch(
  [() => props.item.id, () => props.contextKey],
  () => {
    revision += 1;
    abortDownloads();
    resetContext();
  },
  { immediate: true, flush: 'sync' },
);
watch(
  () => props.item.version,
  () => {
    revision += 1;
    resetContext(true, true);
    submitting.value = false;
    uploading.value = false;
  },
  { flush: 'sync' },
);
watch(
  () => props.editRequest,
  (request) => {
    if (
      request &&
      !unknownRequest.value &&
      !submitting.value &&
      !uploading.value
    )
      resetContext();
  },
);
function cancelEdit(): void {
  if (unknownRequest.value || submitting.value || uploading.value) return;
  resetContext();
  emit('cancel');
}
onDeactivated(() => {
  active = false;
  revision += 1;
  abortDownloads();
  submitting.value = false;
  uploading.value = false;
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
    !props.editOnly &&
    props.item.stage === 'WAITING_JUDGMENT' &&
    props.item.canRegisterJudgment &&
    props.item.judgment.current === null,
);
const canCorrect = computed(
  () =>
    !props.lawyer &&
    props.item.stage === 'WAITING_JUDGMENT' &&
    props.item.canCorrectJudgment &&
    props.item.judgment.current !== null &&
    (props.item.judgmentNextStep?.current === null ||
      props.item.judgmentNextStep === undefined),
);
const canEdit = computed(() => canRegister.value || canCorrect.value);
const availableFiles = computed(allAvailableFiles);
const frozenFileIds = computed(
  () =>
    new Set(
      props.item.judgment.history.flatMap((fact) =>
        fact.files.map((file) => file.contentVersionId),
      ),
    ),
);
const unfrozenFiles = computed(() =>
  availableFiles.value.filter(
    (file) => !frozenFileIds.value.has(file.contentVersionId),
  ),
);
const acceptanceDate = computed(() => props.item.acceptance?.acceptedAt ?? '');
const judgmentDateMinimum = computed(() => {
  const origin = props.item.origin;
  const candidates = [acceptanceDate.value];
  if (origin?.kind === 'EXTERNAL_ENTRY') {
    candidates.push(origin.stageReachedOn);
    if ('known' in origin && origin.known.acceptedOn)
      candidates.push(origin.known.acceptedOn);
  }
  return candidates.filter(Boolean).sort().at(-1) ?? '';
});
function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value &&
    value <= todayShanghai() &&
    value >= judgmentDateMinimum.value
  );
}
function validAmount(amount: string): boolean {
  const value = amount.trim();
  return !value || amountFormat.test(value);
}
watch(
  [() => props.item.id, () => props.contextKey, canEdit],
  async ([id, , allowed]) => {
    if (!allowed || props.lawyer) return;
    const context = captureContext();
    try {
      const workspace = await getLitigationRefundWorkspace(id);
      if (isCurrent(context)) canRecordRefund.value = workspace.canRecord;
    } catch {
      if (isCurrent(context)) canRecordRefund.value = false;
    }
  },
  { immediate: true },
);
const validReason = computed(() => {
  const reason = correctionReason.value.trim();
  return reason.length <= 500;
});
const selectedIds = computed(() =>
  availableFiles.value
    .filter((file) => selectedFiles.value.has(file.contentVersionId))
    .map((file) => file.contentVersionId),
);
const ready = computed(
  () =>
    canEdit.value &&
    validDate(judgmentReceivedAt.value) &&
    validAmount(judgmentAmount.value) &&
    validAmount(paidLitigationFee.value) &&
    (!refundRows.value.length ||
      (canRecordRefund.value &&
        refundRows.value.every((row) =>
          amountFormat.test(row.amount.trim()),
        ))) &&
    selectedIds.value.length >= 1 &&
    selectedIds.value.length <= 10 &&
    (!canCorrect.value || validReason.value) &&
    !uploading.value &&
    !submitting.value &&
    unknownRequest.value === null,
);
const blockedReason = computed(() => {
  if (submitting.value) return '正在提交，请稍候。';
  if (unknownRequest.value !== null)
    return '上次提交结果未知，请先核对结果再登记。';
  if (uploading.value) return '判决书仍在上传，完成后才能提交。';
  if (!canEdit.value) return '当前账号对此案只读，不能登记判决。';
  if (!validDate(judgmentReceivedAt.value))
    return '请填写收到判决日期，且不得晚于今天（北京时间）。';
  if (!validAmount(judgmentAmount.value))
    return '判决金额需为不超过 2 位小数的数字；未判决可留空表示待确认。';
  if (!validAmount(paidLitigationFee.value))
    return '实缴诉讼费需为不超过 2 位小数的数字；未知可留空表示待确认。';
  if (
    refundRows.value.length &&
    (!canRecordRefund.value ||
      !refundRows.value.every((row) => amountFormat.test(row.amount.trim())))
  )
    return canRecordRefund.value
      ? '每笔退费金额需为不超过 2 位小数的数字。'
      : '当前账号不能登记诉讼退费，请移除退费行。';
  if (selectedIds.value.length < 1)
    return '请先上传或选择至少 1 份判决书，再提交登记。';
  if (selectedIds.value.length > 10) return '判决书最多选择 10 份。';
  if (canCorrect.value && !validReason.value) return '更正需要填写更正说明。';
  return '';
});
function makeKey(): string {
  return typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
function makeInput(): RegisterCaseJudgmentInput {
  return {
    expectedVersion: props.item.version,
    idempotencyKey: makeKey(),
    judgmentReceivedAt: judgmentReceivedAt.value,
    judgmentAmountState: judgmentAmount.value.trim() ? 'KNOWN' : 'PENDING',
    judgmentAmount: judgmentAmount.value.trim() || null,
    paidLitigationFeeState: paidLitigationFee.value.trim()
      ? 'KNOWN'
      : 'PENDING',
    paidLitigationFee: paidLitigationFee.value.trim() || null,
    ...(refundRows.value.length
      ? {
          refunds: refundRows.value.map(({ party, payee, amount, status }) => ({
            status,
            party,
            payee,
            amount: amount.trim(),
          })),
        }
      : {}),
    judgmentContentVersionIds: selectedIds.value,
  };
}
function isUnknownOutcome(reason: unknown): boolean {
  return (
    reason instanceof ApiError &&
    (reason.status >= 500 ||
      [
        'NETWORK_ERROR',
        'TIMEOUT',
        'INTERNAL_ERROR',
        'INVALID_RESPONSE',
      ].includes(reason.code))
  );
}
function failureMessage(reason: unknown): string {
  if (isUnknownOutcome(reason))
    return '判决命令结果暂时未知。请保留本次请求，并使用相同请求安全重试；刷新详情不能证明本次请求是否成功。';
  if (reason instanceof ApiError && reason.status === 403)
    return '当前账号无权办理此案件。';
  if (
    reason instanceof ApiError &&
    (reason.status === 409 ||
      ['VERSION_CONFLICT', 'INVALID_STATE', 'IDEMPOTENCY_CONFLICT'].includes(
        reason.code,
      ))
  )
    return '案件版本或当前状态已变化，请刷新案件后核对。';
  if (reason instanceof ApiError && reason.code === 'VALIDATION_ERROR')
    return '判决信息未通过校验，请核对日期、金额、文件和原因。';
  return '判决操作没有完成，请稍后重试或刷新案件核对。';
}
async function send(command: Command): Promise<void> {
  const context = captureContext();
  unknownRequest.value = command;
  submitting.value = true;
  error.value = '';
  success.value = '';
  try {
    if (props.submitCommand) await props.submitCommand(command);
    else if (command.kind === 'register')
      await registerCaseJudgment(
        context.id,
        command.input,
        props.lawyer ? 'lawyer' : 'internal',
      );
    else await correctCaseJudgment(context.id, command.input);
    if (!isCurrent(context)) return;
    unknownRequest.value = null;
    success.value = '判决命令已受理，正在读取案件当前状态。';
    notifyWorkflowChanged();
    emit('changed');
  } catch (reason) {
    if (!isCurrent(context)) return;
    error.value = failureMessage(reason);
    if (isUnknownOutcome(reason)) unknownRequest.value = command;
    else if (
      reason instanceof ApiError &&
      (reason.status === 409 ||
        ['VERSION_CONFLICT', 'INVALID_STATE', 'IDEMPOTENCY_CONFLICT'].includes(
          reason.code,
        ))
    ) {
      unknownRequest.value = null;
      emit('refresh');
    } else unknownRequest.value = null;
  } finally {
    if (isCurrent(context)) submitting.value = false;
  }
}
async function submit(): Promise<void> {
  if (!ready.value) return;
  const input = makeInput();
  if (canCorrect.value)
    await send({
      kind: 'correct',
      input: { ...input, reason: correctionReason.value.trim() || '未填写' },
    });
  else await send({ kind: 'register', input });
}
async function retry(): Promise<void> {
  if (!unknownRequest.value || submitting.value) return;
  await send(unknownRequest.value);
}
function supportedMaterial(file: CaseFile): boolean {
  const extension = file.originalFilename.toLowerCase().match(/\.[^.]+$/u)?.[0];
  const types = new Map([
    ['.pdf', 'application/pdf'],
    ['.jpg', 'image/jpeg'],
    ['.jpeg', 'image/jpeg'],
    ['.png', 'image/png'],
  ]);
  return extension !== undefined && types.get(extension) === file.mimeType;
}
function toggleFile(contentVersionId: string): void {
  const next = new Set(selectedFiles.value);
  if (next.has(contentVersionId)) next.delete(contentVersionId);
  else if (next.size < 10) next.add(contentVersionId);
  selectedFiles.value = next;
  error.value = '';
}
async function uploadFiles(event: globalThis.Event): Promise<void> {
  const input = event.target;
  if (!(input instanceof globalThis.HTMLInputElement)) return;
  const files = Array.from(input.files ?? []);
  input.value = '';
  uploadError.value = '';
  if (
    !files.length ||
    !canEdit.value ||
    submitting.value ||
    unknownRequest.value
  )
    return;
  if (unfrozenFiles.value.length + files.length > 10) {
    uploadError.value = '本案最多保留10份未冻结待选判决书版本。';
    return;
  }
  if (
    files.some(
      (file) =>
        file.size > 50 * 1024 * 1024 ||
        !supportedMaterial({
          materialId: 'pending',
          contentVersionId: 'pending',
          originalFilename: file.name,
          mimeType: file.type,
        }),
    )
  ) {
    uploadError.value = '仅支持单份不超过50MiB的PDF、JPEG或PNG判决书。';
    return;
  }
  const context = captureContext();
  uploading.value = true;
  try {
    for (const file of files) {
      if (!isCurrent(context)) return;
      const result = await uploadMaterialFile({
        ownerType: 'CASE',
        ownerId: context.id,
        category: 'JUDGMENT',
        purpose: 'JUDGMENT',
        file,
      });
      if (!isCurrent(context)) return;
      const added = {
        materialId: result.materialId,
        contentVersionId: result.contentVersionId,
        originalFilename: result.originalFilename,
        mimeType: result.mimeType,
      };
      uploadedFiles.value = [...uploadedFiles.value, added];
    }
    const allFiles = allAvailableFiles();
    if (allFiles.length === 1)
      selectedFiles.value = new Set([allFiles[0]!.contentVersionId]);
    else selectedFiles.value = new Set();
    emit('refresh');
  } catch (reason) {
    if (isCurrent(context))
      uploadError.value =
        reason instanceof ApiError && reason.code === 'VALIDATION_ERROR'
          ? '该文件不符合判决书格式或大小要求。'
          : '判决书上传失败，请检查连接后重试。';
  } finally {
    if (isCurrent(context)) uploading.value = false;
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
      error.value = '判决书下载失败，请稍后重试。';
  } finally {
    downloads.delete(controller);
  }
}
function displayAmount(
  state: 'KNOWN' | 'PENDING',
  amount: string | null,
): string {
  return state === 'KNOWN' ? `已知 ${amount}` : '待定';
}
function historyLabel(fact: CaseJudgmentFact): string {
  return fact.kind === 'REGISTER' ? '首次登记' : '受控更正';
}
const visibleJudgmentAiResult = computed<CaseAiExtractionResult | null>(() => {
  const res = judgmentAiResult.value;
  if (!res) return null;
  if (canRecordRefund.value) return res;
  return {
    ...res,
    fields: res.fields.map((field) => {
      if (
        field.key !== 'courtRefundAmount' &&
        field.key !== 'defendantRefundAmount'
      ) {
        return field;
      }
      return {
        ...field,
        readonlyReference: true,
        note: field.note
          ? `${field.note}；当前无权在此登记诉讼退费`
          : '当前无权在此登记诉讼退费',
      };
    }),
  };
});
function onJudgmentAiResult(result: CaseAiExtractionResult): void {
  judgmentAiResult.value = result;
  error.value = '';
  success.value = '';
}
function applyJudgmentAiFields(values: Record<string, string>): void {
  const next = new Set(judgmentAiFilledKeys.value);
  if (typeof values.judgmentAmount === 'string') {
    judgmentAmount.value = values.judgmentAmount;
    next.add('judgmentAmount');
  }
  if (typeof values.paidLitigationFee === 'string') {
    paidLitigationFee.value = values.paidLitigationFee;
    next.add('paidLitigationFee');
  }
  if (canRecordRefund.value) {
    if (
      typeof values.courtRefundAmount === 'string' &&
      refundRows.value.length < 20
    ) {
      refundRows.value.push({
        key: nextRefundKey++,
        party: 'COURT',
        payee: 'PLAINTIFF',
        amount: values.courtRefundAmount,
        status: 'PENDING',
      });
    }
    if (
      typeof values.defendantRefundAmount === 'string' &&
      refundRows.value.length < 20
    ) {
      refundRows.value.push({
        key: nextRefundKey++,
        party: 'DEFENDANT',
        payee: 'PLAINTIFF',
        amount: values.defendantRefundAmount,
        status: 'PENDING',
      });
    }
  }
  judgmentAiFilledKeys.value = next;
  judgmentAiResult.value = null;
}
function clearJudgmentAiHighlight(key: string): void {
  if (!judgmentAiFilledKeys.value.has(key)) return;
  const next = new Set(judgmentAiFilledKeys.value);
  next.delete(key);
  judgmentAiFilledKeys.value = next;
}
</script>

<template>
  <section class="demo-card demo-card--pad" data-test="case-judgment-panel">
    <h2 class="form-section-title">一审判决</h2>
    <p>登记与更正都不改变阶段，也不发起支付。</p>
    <form v-if="canEdit" class="form-stack" @submit.prevent="submit">
      <div class="judgment-ai-box">
        <AiExtractTrigger
          ref="judgmentAiTrigger"
          :case-id="item.id"
          scene="CASE_JUDGMENT_DOCUMENT"
          :audience="lawyer ? 'lawyer' : 'internal'"
          :context-key="contextKey"
          :disabled="unknownRequest !== null || submitting"
          button-label="AI 识别判决书/调解书"
          @result="onJudgmentAiResult"
          @clear="judgmentAiResult = null"
          @loading-change="judgmentAiLoading = $event"
        />
        <AiCandidateConfirm
          v-if="visibleJudgmentAiResult"
          :result="visibleJudgmentAiResult"
          :current-values="{
            judgmentAmount,
            paidLitigationFee,
            courtRefundAmount: '',
            defendantRefundAmount: '',
            judgmentDocumentDate: '',
          }"
          :disabled="unknownRequest !== null || submitting"
          :hd-retrying="judgmentAiLoading"
          @apply="applyJudgmentAiFields"
          @retry-hd="judgmentAiTrigger?.retryHd()"
          @close="judgmentAiResult = null"
        />
      </div>
      <div class="judgment-fields">
        <label>
          <span>收到判决日期 <span class="required-mark">*</span></span>
          <input
            v-model="judgmentReceivedAt"
            data-test="judgment-date"
            type="date"
            required
            :min="judgmentDateMinimum"
            :disabled="unknownRequest !== null || submitting"
            @input="
              error = '';
              success = '';
            "
          />
        </label>
        <label>
          <span>判决金额（元）</span>
          <input
            v-model="judgmentAmount"
            data-test="judgment-amount"
            type="text"
            inputmode="decimal"
            maxlength="17"
            :class="{
              'ai-filled-input': judgmentAiFilledKeys.has('judgmentAmount'),
            }"
            :disabled="unknownRequest !== null || submitting"
            @input="clearJudgmentAiHighlight('judgmentAmount')"
          />
        </label>
        <label>
          <span>实缴诉讼费（元）</span>
          <input
            v-model="paidLitigationFee"
            data-test="paid-fee-amount"
            type="text"
            inputmode="decimal"
            maxlength="17"
            :class="{
              'ai-filled-input': judgmentAiFilledKeys.has('paidLitigationFee'),
            }"
            :disabled="unknownRequest !== null || submitting"
            @input="clearJudgmentAiHighlight('paidLitigationFee')"
          />
        </label>
      </div>

      <fieldset
        v-if="canRecordRefund"
        class="form-stack"
        data-test="judgment-refunds"
      >
        <legend>诉讼退费（可多笔）</legend>
        <div
          v-for="(row, index) in refundRows"
          :key="row.key"
          class="judgment-refund-row"
        >
          <select
            v-model="row.party"
            :aria-label="'第' + (index + 1) + '笔退费方'"
            :disabled="unknownRequest !== null || submitting"
          >
            <option value="COURT">法院</option>
            <option value="DEFENDANT">被告</option>
          </select>
          <select
            v-model="row.payee"
            :aria-label="'第' + (index + 1) + '笔退给谁'"
            :data-test="`judgment-refund-payee-${index}`"
            :disabled="unknownRequest !== null || submitting"
          >
            <option value="PLAINTIFF">退给原告</option>
            <option value="LAW_FIRM">退给律所</option>
          </select>
          <input
            v-model="row.amount"
            :aria-label="'第' + (index + 1) + '笔退费金额'"
            placeholder="退费金额（元）"
            inputmode="decimal"
            maxlength="17"
            :disabled="unknownRequest !== null || submitting"
          />
          <select
            v-model="row.status"
            :aria-label="'第' + (index + 1) + '笔退费状态'"
            :data-test="`judgment-refund-status-${index}`"
            :disabled="unknownRequest !== null || submitting"
          >
            <option
              v-for="option in refundStatuses"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </option>
          </select>
          <ElButton
            text
            :disabled="unknownRequest !== null || submitting"
            @click="refundRows.splice(index, 1)"
            >删除</ElButton
          >
        </div>
        <ElButton
          :disabled="
            refundRows.length >= 20 || unknownRequest !== null || submitting
          "
          @click="
            refundRows.push({
              key: nextRefundKey++,
              party: 'COURT',
              payee: 'PLAINTIFF',
              amount: '',
              status: 'PENDING',
            })
          "
        >
          + 增加一笔退费
        </ElButton>
        <p>
          退费合计 <strong>¥ {{ refundTotal }}</strong>
        </p>
      </fieldset>

      <fieldset class="form-stack judgment-files">
        <legend>判决书 <span class="required-mark">*</span></legend>
        <p class="field-help">最多10份，单份≤50MiB，PDF/JPEG/PNG。</p>
        <ul v-if="availableFiles.length" class="notary-offices-list">
          <li
            v-for="file in availableFiles"
            v-show="!isRemoved(file)"
            :key="file.contentVersionId"
          >
            <label class="checkbox-row">
              <input
                :data-test="`judgment-file-${file.contentVersionId}`"
                type="checkbox"
                :checked="selectedFiles.has(file.contentVersionId)"
                :disabled="
                  unknownRequest !== null ||
                  submitting ||
                  (!selectedFiles.has(file.contentVersionId) &&
                    selectedFiles.size >= 10)
                "
                @change="toggleFile(file.contentVersionId)"
              />
              {{ file.originalFilename }}
            </label>
            <ElButton text @click="download(file)">下载</ElButton>
            <ElButton
              text
              data-test="case-remove-material"
              :disabled="removingMaterial"
              @click="removeMaterial(file)"
              >删除</ElButton
            >
          </li>
        </ul>
        <p v-else class="field-help">尚无可选判决书，请先上传。</p>
        <label class="upload-field">
          <span>上传判决书（可多选）</span>
          <input
            data-test="judgment-file-input"
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            multiple
            :disabled="
              !canEdit ||
              uploading ||
              submitting ||
              unknownRequest !== null ||
              unfrozenFiles.length >= 10
            "
            @change="uploadFiles"
          />
        </label>
        <p v-if="uploadError" class="submit-error" role="alert">
          {{ uploadError }}
        </p>
      </fieldset>

      <section
        v-if="canCorrect"
        class="form-stack"
        data-test="judgment-correction-form"
      >
        <h3>受控更正</h3>
        <label>
          <span>更正原因（选填）</span>
          <textarea
            v-model="correctionReason"
            data-test="judgment-correction-reason"
            maxlength="500"
            rows="3"
            :disabled="unknownRequest !== null || submitting"
          />
          <span class="field-help">填写时最多500个字符。</span>
        </label>
      </section>
      <section
        v-if="ready"
        class="field-help"
        data-test="judgment-review-summary"
      >
        <h3>提交前核对</h3>
        <p>收到判决日期：{{ judgmentReceivedAt }}</p>
        <p>
          判决金额：{{
            judgmentAmount.trim() ? `已知 ${judgmentAmount.trim()} 元` : '待定'
          }}
        </p>
        <p>
          实缴诉讼费：{{
            paidLitigationFee.trim()
              ? `已知 ${paidLitigationFee.trim()} 元`
              : '待定'
          }}
        </p>
        <p>
          判决书：{{
            availableFiles
              .filter((file) => selectedFiles.has(file.contentVersionId))
              .map((file) => file.originalFilename)
              .join('、')
          }}
        </p>
        <p>
          {{ canCorrect ? '更正后案件仍为待判决。' : '登记后案件仍为待判决。' }}
          本次只记录事实，不会发起支付。
        </p>
      </section>
      <p
        v-if="!ready && blockedReason"
        id="judgment-submit-blocked"
        class="field-help"
        data-test="judgment-submit-blocked"
      >
        {{ blockedReason }}
      </p>
      <ElButton
        v-if="canCorrect"
        type="primary"
        data-test="judgment-correct"
        :disabled="!ready"
        :aria-describedby="ready ? undefined : 'judgment-submit-blocked'"
        :loading="submitting"
        @click="submit"
        >提交</ElButton
      >
      <ElButton
        v-else
        type="primary"
        native-type="submit"
        data-test="judgment-submit"
        :disabled="!ready"
        :aria-describedby="ready ? undefined : 'judgment-submit-blocked'"
        :loading="submitting"
        @click="submit"
        >提交</ElButton
      >
      <ElButton
        v-if="editOnly"
        data-test="judgment-edit-cancel"
        :disabled="unknownRequest !== null || submitting || uploading"
        @click="cancelEdit"
        >取消</ElButton
      >
    </form>
    <p v-else-if="item.judgment.current" class="field-help">
      当前账号仅可查看本案判决事实和获准材料。
    </p>

    <p v-if="success" role="status">{{ success }}</p>
    <p v-if="error" class="submit-error" role="alert">{{ error }}</p>
    <ElButton
      v-if="unknownRequest"
      type="primary"
      data-test="judgment-retry"
      :loading="submitting"
      :disabled="submitting"
      @click="retry"
      >使用相同请求安全重试</ElButton
    >

    <section v-if="item.judgment.current" data-test="judgment-current">
      <h3>当前判决事实</h3>
      <p>收到判决日期：{{ item.judgment.current.judgmentReceivedAt }}</p>
      <p>
        判决金额：{{
          displayAmount(
            item.judgment.current.judgmentAmountState,
            item.judgment.current.judgmentAmount,
          )
        }}
      </p>
      <p>
        实缴诉讼费：{{
          displayAmount(
            item.judgment.current.paidLitigationFeeState,
            item.judgment.current.paidLitigationFee,
          )
        }}
      </p>
      <ul class="notary-offices-list">
        <li
          v-for="file in item.judgment.current.files"
          v-show="!isRemoved(file)"
          :key="file.contentVersionId"
        >
          {{ file.originalFilename }}
          <ElButton text @click="download(file)">下载判决书</ElButton>
        </li>
      </ul>
    </section>

    <details v-if="item.judgment.history.length" data-test="judgment-history">
      <summary>
        判决登记与更正历史（{{ item.judgment.history.length }}）
      </summary>
      <ol>
        <li v-for="fact in item.judgment.history" :key="fact.id">
          <strong>{{ historyLabel(fact) }}</strong>
          <p>收到判决日期：{{ fact.judgmentReceivedAt }}</p>
          <p>
            判决金额：{{
              displayAmount(fact.judgmentAmountState, fact.judgmentAmount)
            }}
          </p>
          <p>
            实缴诉讼费：{{
              displayAmount(fact.paidLitigationFeeState, fact.paidLitigationFee)
            }}
          </p>
          <p>记录时间：{{ fact.recordedAt }}</p>
          <p v-if="!lawyer && 'reason' in fact && fact.reason">
            更正原因：{{ fact.reason }}
          </p>
          <ul class="notary-offices-list">
            <li
              v-for="file in fact.files"
              v-show="!isRemoved(file)"
              :key="file.contentVersionId"
            >
              {{ file.originalFilename }}
              <ElButton text @click="download(file)">下载判决书</ElButton>
            </li>
          </ul>
        </li>
      </ol>
    </details>
  </section>
</template>

<style scoped>
.judgment-ai-box {
  display: grid;
  gap: 8px;
}
.ai-filled-input {
  border-color: #3370ff;
  background-color: #f0f6ff;
}
.judgment-fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
  gap: var(--s-3);
}
.judgment-fields > label {
  display: grid;
  gap: 4px;
  min-width: 0;
}
.judgment-fields input,
.judgment-fields select,
.judgment-refund-row input,
.judgment-refund-row select {
  width: 100%;
  max-width: 100%;
  min-width: 0;
  box-sizing: border-box;
}
.judgment-files {
  display: grid;
  gap: 8px;
  align-content: start;
}
.judgment-files > p,
.judgment-files > ul,
.judgment-files > label,
.judgment-files > h3 {
  margin-block: 0;
}
.judgment-refund-row {
  display: grid;
  grid-template-columns: minmax(5rem, 1fr) minmax(5rem, 1fr) auto auto;
  align-items: center;
  gap: var(--s-2);
}
</style>
