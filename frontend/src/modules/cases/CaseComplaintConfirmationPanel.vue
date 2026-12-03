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
  confirmCaseComplaint,
  type CaseWorkflowItem,
  type CaseFile,
  type ConfirmCaseComplaintInput,
} from '../../api/cases';
import { ApiError } from '../../api/http';
import {
  downloadMaterialVersion,
  listOwnerMaterials,
  uploadMaterialFile,
  type OwnerMaterial,
} from '../../api/materials';
import { useAuthStore } from '../../stores/auth';
import { notifyErrorMessage } from '../../app/error-feedback';
import { notifyWorkflowChanged } from '../../app/workflow-events';

const props = defineProps<{
  submitCommand?: (input: ConfirmCaseComplaintInput) => Promise<void>;
  item: CaseWorkflowItem & {
    rightsHolder?: { name: string };
    defendants?: Array<{ name: string }>;
    certificate?: { needDisclose: boolean } | null;
  };
  lawyer?: boolean;
  readRevision?: number;
}>();
const emit = defineEmits<{ changed: []; refresh: [] }>();
type ComplaintVersion = CaseFile & { createdAt: string };

const auth = useAuthStore();
const versions = ref<ComplaintVersion[]>([]);
const versionsLoading = ref(false);
const versionsError = ref('');
const selectedVersionId = ref('');
const amountState = ref<'KNOWN' | 'PENDING'>('KNOWN');
const amount = ref('');
const pendingReason = ref('');
const changeNote = ref('');
const bodyText = ref('');
watch(
  () => [props.item.id, props.readRevision] as const,
  () => {
    bodyText.value = props.item.complaintConfirmation?.bodyText ?? '';
  },
  { immediate: true },
);
const confirmDisclose = ref<boolean | null>(null);
const uploadLoading = ref(false);
const uploadError = ref('');
const downloadError = ref('');
const confirmationError = ref('');
const confirmationSuccess = ref('');
const confirmationSubmitting = ref(false);
const confirmationPostSucceeded = ref(false);
const unknownRequest = ref<ConfirmCaseComplaintInput | null>(null);
const contextRevision = ref(0);
let versionsRequest: AbortController | undefined;
const downloads = new Set<AbortController>();
let mounted = true;

function abortDownloads(): void {
  for (const controller of downloads) controller.abort();
  downloads.clear();
}

const identity = computed(() =>
  auth.session === null
    ? ''
    : `${auth.session.user.id}:${auth.session.authorizationRevision}`,
);
const verifiedIdentity = identity.value;
const requestScopeKey = computed(() => `${props.item.id}:${identity.value}`);
const factsKey = computed(() => `${props.item.version}:${props.item.stage}`);
const canConfirm = computed(
  () =>
    props.item.stage === 'WAITING_COMPLAINT_CONFIRMATION' &&
    props.item.canConfirmComplaint,
);
const originalFiles = computed(
  () => props.item.complaint?.complaintFiles ?? [],
);
const amountValid = computed(() =>
  amountState.value === 'KNOWN'
    ? /^(0|[1-9]\d{0,13})(\.\d{1,2})?$/u.test(amount.value.trim())
    : pendingReason.value.trim().length >= 1 &&
      pendingReason.value.trim().length <= 500,
);
const noteValid = computed(() => changeNote.value.trim().length <= 500);
const readyToReview = computed(
  () =>
    canConfirm.value &&
    selectedVersionId.value.length > 0 &&
    amountValid.value &&
    noteValid.value &&
    !versionsLoading.value &&
    !confirmationSubmitting.value &&
    !confirmationPostSucceeded.value &&
    unknownRequest.value === null,
);
const submitBlockers = computed(() => {
  const blockers: string[] = [];
  if (selectedVersionId.value.length === 0) blockers.push('起诉状版本');
  if (amountState.value === 'KNOWN') {
    if (!/^(0|[1-9]\d{0,13})(\.\d{1,2})?$/u.test(amount.value.trim()))
      blockers.push('标的额（万元）格式有误');
  } else if (
    pendingReason.value.trim().length < 1 ||
    pendingReason.value.trim().length > 500
  ) {
    blockers.push('暂定原因（1 至 500 字）');
  }
  if (!noteValid.value) blockers.push('修改说明不超过 500 字');
  return blockers;
});

function uniqueVersions(materials: OwnerMaterial[]): ComplaintVersion[] {
  const byVersion = new Map<string, ComplaintVersion>();
  for (const material of materials) {
    if (material.category !== 'COMPLAINT' || material.status !== 'ACTIVE')
      continue;
    for (const version of material.contentVersions) {
      if (version.status !== 'AVAILABLE') continue;
      byVersion.set(version.id, {
        materialId: material.id,
        contentVersionId: version.id,
        originalFilename: version.originalFilename,
        mimeType: version.mimeType,
        createdAt: version.createdAt,
      });
    }
  }
  for (const file of originalFiles.value) {
    if (!byVersion.has(file.contentVersionId)) {
      byVersion.set(file.contentVersionId, {
        ...file,
        createdAt: '',
      });
    }
  }
  return [...byVersion.values()].sort((left, right) =>
    right.createdAt.localeCompare(left.createdAt),
  );
}

function resetDraft(): void {
  const complaint = props.item.complaint;
  amountState.value = complaint?.amountState ?? 'PENDING';
  amount.value = complaint?.amount ?? '';
  pendingReason.value = complaint?.pendingReason ?? '';
  selectedVersionId.value = '';
  changeNote.value = '';
  confirmDisclose.value = props.item.certificate?.needDisclose ?? null;
  unknownRequest.value = null;
  confirmationError.value = '';
  confirmationSuccess.value = '';
  confirmationPostSucceeded.value = false;
  downloadError.value = '';
}

async function loadVersions(revision: number): Promise<void> {
  if (!mounted || identity.value !== verifiedIdentity) return;
  versionsRequest?.abort();
  const controller = new AbortController();
  versionsRequest = controller;
  versions.value = [];
  versionsError.value = '';
  const shouldLoad =
    props.item.stage === 'WAITING_COMPLAINT_CONFIRMATION' ||
    props.item.stage === 'WAITING_COMPLAINT_STAMP';
  if (!shouldLoad) return;
  versionsLoading.value = true;
  try {
    const result = await listOwnerMaterials('CASE', props.item.id, {
      signal: controller.signal,
    });
    if (
      !mounted ||
      controller.signal.aborted ||
      revision !== contextRevision.value
    )
      return;
    versions.value = uniqueVersions(result.items);
    if (originalFiles.value.length === 1)
      selectedVersionId.value = originalFiles.value[0]!.contentVersionId;
    else if (versions.value.length >= 1 && !selectedVersionId.value)
      // 默认取最新版本，减少运营必填项；需要改版本时再展开。
      selectedVersionId.value = versions.value[0]!.contentVersionId;
  } catch {
    if (
      !mounted ||
      controller.signal.aborted ||
      revision !== contextRevision.value
    )
      return;
    versions.value = uniqueVersions([]);
    versionsError.value =
      '诉状版本暂时无法加载；原已提交版本仍可查看，修订版请重试加载。';
  } finally {
    if (mounted && revision === contextRevision.value)
      versionsLoading.value = false;
  }
}

watch(
  [requestScopeKey, factsKey],
  ([scope], [previousScope]) => {
    if (scope !== previousScope) abortDownloads();
    const preserveUnknownRequest =
      previousScope === scope && unknownRequest.value !== null;
    const preserveSuccessfulPost =
      previousScope === scope && confirmationPostSucceeded.value;
    contextRevision.value += 1;
    confirmationSubmitting.value = false;
    uploadLoading.value = false;
    if (preserveUnknownRequest || preserveSuccessfulPost) {
      confirmationError.value = '';
      if (preserveUnknownRequest) confirmationSuccess.value = '';
      downloadError.value = '';
    } else {
      resetDraft();
    }
    void loadVersions(contextRevision.value);
  },
  { immediate: true, flush: 'sync' },
);

async function uploadRevisions(event: globalThis.Event): Promise<void> {
  if (
    !canConfirm.value ||
    unknownRequest.value ||
    confirmationSubmitting.value ||
    confirmationPostSucceeded.value
  )
    return;
  const input = event.target;
  if (!(input instanceof globalThis.HTMLInputElement)) return;
  const files = Array.from(input.files ?? []);
  input.value = '';
  uploadError.value = '';
  if (files.length === 0) return;
  uploadLoading.value = true;
  const revision = contextRevision.value;
  const caseId = props.item.id;
  const currentIdentity = identity.value;
  try {
    for (const file of files) {
      const result = await uploadMaterialFile({
        ownerType: 'CASE',
        ownerId: caseId,
        category: 'COMPLAINT',
        purpose: 'COMPLAINT',
        file,
      });
      if (
        !mounted ||
        revision !== contextRevision.value ||
        props.item.id !== caseId ||
        identity.value !== currentIdentity
      )
        return;
      if (
        !versions.value.some(
          (entry) => entry.contentVersionId === result.contentVersionId,
        )
      ) {
        versions.value = [
          ...versions.value,
          {
            materialId: result.materialId,
            contentVersionId: result.contentVersionId,
            originalFilename: result.originalFilename,
            mimeType: result.mimeType,
            createdAt: new Date().toISOString(),
          },
        ].sort((left, right) => right.createdAt.localeCompare(left.createdAt));
      }
      selectedVersionId.value = result.contentVersionId;
    }
  } catch (reason) {
    if (
      mounted &&
      revision === contextRevision.value &&
      props.item.id === caseId &&
      identity.value === currentIdentity
    ) {
      uploadError.value =
        reason instanceof ApiError && reason.code === 'VALIDATION_ERROR'
          ? '诉状仅支持不超过 50MB 的 PDF、DOC 或 DOCX 文件。'
          : '修订诉状上传失败，请检查后重试。';
    }
  } finally {
    if (mounted && revision === contextRevision.value)
      uploadLoading.value = false;
  }
}

async function download(file: CaseFile): Promise<void> {
  const revision = contextRevision.value;
  const caseId = props.item.id;
  const currentIdentity = identity.value;
  const isCurrent = () =>
    mounted &&
    revision === contextRevision.value &&
    props.item.id === caseId &&
    identity.value === currentIdentity;
  downloadError.value = '';
  const controller = new AbortController();
  downloads.add(controller);
  try {
    await downloadMaterialVersion(
      file.materialId,
      file.contentVersionId,
      controller.signal,
    );
  } catch {
    if (!controller.signal.aborted && isCurrent())
      downloadError.value = '附件下载失败，请稍后重试。';
  } finally {
    downloads.delete(controller);
  }
}

function createRequest(): ConfirmCaseComplaintInput | null {
  if (!readyToReview.value) return null;
  return {
    expectedVersion: props.item.version,
    idempotencyKey: globalThis.crypto.randomUUID(),
    confirmedComplaintContentVersionId: selectedVersionId.value,
    amountState: amountState.value,
    amount: amountState.value === 'KNOWN' ? amount.value.trim() : null,
    pendingReason:
      amountState.value === 'PENDING' ? pendingReason.value.trim() : null,
    ...(changeNote.value.trim() ? { changeNote: changeNote.value.trim() } : {}),
    confirmDisclose: confirmDisclose.value,
    bodyText: bodyText.value.trim() || null,
  };
}

function isUnknownResult(reason: unknown): boolean {
  if (!(reason instanceof ApiError)) return true;
  return (
    reason.status >= 500 ||
    reason.code === 'NETWORK_ERROR' ||
    reason.code === 'TIMEOUT' ||
    reason.code === 'INVALID_RESPONSE'
  );
}

async function sendConfirmation(
  body: ConfirmCaseComplaintInput,
): Promise<void> {
  if (
    confirmationSubmitting.value ||
    confirmationPostSucceeded.value ||
    (unknownRequest.value !== body &&
      (props.item.stage !== 'WAITING_COMPLAINT_CONFIRMATION' ||
        !props.item.canConfirmComplaint))
  )
    return;
  unknownRequest.value = body;
  confirmationSubmitting.value = true;
  confirmationError.value = '';
  const revision = contextRevision.value;
  const caseId = props.item.id;
  const currentIdentity = identity.value;
  const isCurrent = () =>
    mounted &&
    revision === contextRevision.value &&
    props.item.id === caseId &&
    identity.value === currentIdentity;
  try {
    if (props.submitCommand) await props.submitCommand(body);
    else if (props.lawyer) await confirmCaseComplaint(caseId, body, 'lawyer');
    else await confirmCaseComplaint(caseId, body);
    if (!isCurrent()) return;
    unknownRequest.value = null;
    confirmationPostSucceeded.value = true;
    confirmationSuccess.value =
      '确认已成功，正在同步案件详情；暂不可再次确认。';
    notifyWorkflowChanged();
    emit('changed');
  } catch (reason) {
    if (!isCurrent()) return;
    if (isUnknownResult(reason)) {
      unknownRequest.value = body;
      confirmationError.value =
        '确认结果暂时未知；原表单和请求键已保留。请刷新案件核实，或使用同一请求键重试。';
    } else {
      unknownRequest.value = null;
      confirmationError.value =
        reason instanceof ApiError && reason.code === 'IDEMPOTENCY_CONFLICT'
          ? '该请求键已用于不同的确认内容。案件详情已刷新，请核对后重新办理。'
          : '案件阶段、版本或权限已变化，请刷新案件核对最新状态。';
      emit('refresh');
    }
    notifyErrorMessage(confirmationError.value);
  } finally {
    if (isCurrent()) confirmationSubmitting.value = false;
  }
}

function submitConfirmation(): void {
  const body = createRequest();
  if (body) void sendConfirmation(body);
}

function retryUnknownRequest(): void {
  const body = unknownRequest.value;
  if (body) void sendConfirmation(body);
}

function checkUnknownResult(): void {
  emit('refresh');
}

watch(
  () => props.readRevision,
  () => {
    if (mounted) void loadVersions(contextRevision.value);
  },
  { flush: 'sync' },
);
onDeactivated(() => {
  mounted = false;
  contextRevision.value += 1;
  versionsRequest?.abort();
  abortDownloads();
  confirmationSubmitting.value = false;
  uploadLoading.value = false;
});
onActivated(() => {
  mounted = true;
});
onBeforeUnmount(() => {
  mounted = false;
  contextRevision.value += 1;
  versionsRequest?.abort();
  abortDownloads();
});
</script>

<template>
  <section
    class="demo-card demo-card--pad"
    data-test="complaint-confirmation-panel"
  >
    <h2 class="form-section-title">
      {{
        item.stage === 'WAITING_COMPLAINT_STAMP' ? '诉状确认记录' : '确认诉状'
      }}
    </h2>

    <div v-if="unknownRequest" class="confirmation-unknown">
      <ElButton text data-test="confirmation-check" @click="checkUnknownResult"
        >刷新核对结果</ElButton
      >
      <ElButton
        type="primary"
        data-test="confirmation-retry"
        :loading="confirmationSubmitting"
        @click="retryUnknownRequest"
        >使用原请求键重试</ElButton
      >
    </div>

    <template v-if="item.stage === 'WAITING_COMPLAINT_CONFIRMATION'">
      <div v-if="confirmationPostSucceeded" role="status">
        {{ confirmationSuccess }}
      </div>
      <p v-else-if="!canConfirm" data-test="case-read-only">
        当前账号对此案只读。
      </p>
      <div
        v-if="canConfirm && !confirmationPostSucceeded"
        class="demo-form-grid"
        data-test="confirmation-form"
      >
        <label
          >标的额（万元）
          <input
            v-model="amount"
            data-test="confirmation-amount"
            inputmode="decimal"
            class="text-input"
            :disabled="unknownRequest !== null || confirmationSubmitting"
            @input="
              amountState = amount.trim()
                ? 'KNOWN'
                : (item.complaint?.amountState ?? 'PENDING')
            "
          />
        </label>
        <label>
          在线预览并修改
          <textarea
            v-model="bodyText"
            data-test="confirmation-body-text"
            class="text-input"
            rows="8"
            maxlength="20000"
            :disabled="
              unknownRequest !== null ||
              confirmationSubmitting ||
              !!item.complaintConfirmation
            "
            placeholder="可在此核对并修改诉状正文；确认后按本次内容留存快照。"
          ></textarea>
        </label>
        <details :open="!selectedVersionId && versions.length > 1">
          <summary>诉状材料与版本</summary>
          <p v-if="versionsLoading">正在读取诉状版本…</p>
          <p v-if="versions.length === 0">尚无诉状版本。</p>
          <p v-if="!selectedVersionId && versions.length > 1">
            请选择本次确认的诉状版本。
          </p>
          <label
            v-for="version in versions"
            :key="version.contentVersionId"
            class="confirmation-version"
          >
            <input
              v-model="selectedVersionId"
              type="radio"
              name="confirmed-complaint-version"
              :value="version.contentVersionId"
              :data-test="`complaint-version-${version.contentVersionId}`"
            />
            {{ version.originalFilename }}
            <ElButton text @click.prevent="download(version)">下载</ElButton>
          </label>
          <label
            >上传修订诉状
            <input
              type="file"
              data-test="complaint-revision-upload"
              accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              :disabled="
                uploadLoading ||
                confirmationSubmitting ||
                unknownRequest !== null
              "
              @change="uploadRevisions"
            />
          </label>
          <p
            v-if="versionsError || uploadError || downloadError"
            role="alert"
            class="submit-error"
          >
            {{ versionsError || uploadError || downloadError }}
          </p>
        </details>
        <p v-if="confirmationError" role="alert" class="submit-error">
          {{ confirmationError }}
        </p>
        <p
          v-if="
            !confirmationSubmitting &&
            unknownRequest === null &&
            !versionsLoading &&
            submitBlockers.length > 0
          "
          class="field-error"
          data-test="confirmation-submit-blockers"
        >
          请完善后再提交：{{ submitBlockers.join('、') }}
        </p>
        <ElButton
          v-if="unknownRequest"
          type="primary"
          data-test="confirmation-retry"
          :loading="confirmationSubmitting"
          @click="retryUnknownRequest"
          >使用原请求键重试</ElButton
        >
        <ElButton
          v-else
          type="primary"
          data-test="confirmation-submit"
          :disabled="!readyToReview"
          :loading="confirmationSubmitting"
          @click="submitConfirmation"
          >提交</ElButton
        >
      </div>
    </template>

    <template v-else>
      <div
        v-if="item.complaintConfirmation"
        data-test="confirmed-complaint-record"
      >
        <p>
          确认时间：{{
            new Date(item.complaintConfirmation.confirmedAt).toLocaleString(
              'zh-CN',
              {
                timeZone: 'Asia/Shanghai',
                hour12: false,
              },
            )
          }}
        </p>
        <p>
          确认金额：{{
            item.complaintConfirmation.amountState === 'PENDING'
              ? `待确认（${item.complaintConfirmation.pendingReason}）`
              : `¥ ${item.complaintConfirmation.amount}`
          }}
        </p>
        <p>
          披露要求：{{
            item.complaintConfirmation.confirmDisclose === null
              ? '未确认'
              : item.complaintConfirmation.confirmDisclose
                ? '是'
                : '否'
          }}
        </p>
        <p v-if="item.complaintConfirmation.changeNote">
          变更说明：{{ item.complaintConfirmation.changeNote }}
        </p>
        <div v-if="item.complaintConfirmation.complaintFile">
          <span>{{
            item.complaintConfirmation.complaintFile.originalFilename
          }}</span>
          <ElButton
            text
            data-test="confirmed-complaint-download"
            @click="download(item.complaintConfirmation!.complaintFile!)"
            >逐件下载确认版本</ElButton
          >
        </div>
        <p v-else class="field-help">
          确认版本元数据当前不可用；原提交诉状和授权书仍可逐件查看与下载。
        </p>
      </div>
      <p v-else class="field-help">当前案件尚无诉状确认记录。</p>
      <p v-if="downloadError" class="submit-error" role="alert">
        {{ downloadError }}
      </p>
    </template>
  </section>
</template>
