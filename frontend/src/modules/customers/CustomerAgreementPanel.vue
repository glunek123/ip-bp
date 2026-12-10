<script setup lang="ts">
import { ElButton } from 'element-plus/es/components/button/index.mjs';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { ApiError } from '../../api/http';
import { notifyWorkflowChanged } from '../../app/workflow-events';
import MaterialPreviewDialog from '../../app/MaterialPreviewDialog.vue';
import {
  createCustomerAgreement,
  deleteCustomerAgreement,
  getCustomerAgreement,
  listCustomerAgreementVersions,
  reviseCustomerAgreement,
  type AgreementValidityMode,
  type CustomerAgreement,
  type CustomerAgreementFile,
  type CustomerAgreementResponse,
  type CustomerAgreementVersion,
  type ReviseCustomerAgreementInput,
} from '../../api/customer-agreements-invoice';
import {
  downloadMaterialVersion,
  listOwnerMaterials,
  uploadMaterialFile,
  type MaterialContentVersion,
} from '../../api/materials';
import {
  beginCustomerAgreementUpload,
  clearPendingCustomerAgreementUpload,
  clearPendingCustomerDocumentCommand,
  currentCustomerAgreementUpload,
  hasUnclearedCustomerAgreementUpload,
  readPendingCustomerAgreementUpload,
  readPendingCustomerDocumentCommand,
  savePendingCustomerAgreementUpload,
  savePendingCustomerDocumentCommand,
  type PendingCustomerDocumentCommand,
} from './customer-agreements-invoice-pending';
import {
  customerCooperationModelOptions,
  customerSettlementMethodOptions,
} from './customer-agreement-options';

type Actor = { userId: string; departmentId: string };
type AgreementForm = {
  title: string;
  model: string;
  settlementMethod: string;
  settlementFormula: string;
  validityMode: AgreementValidityMode;
  effectiveFrom: string;
  effectiveTo: string;
  files: CustomerAgreementFile[];
};
type RecoveryFile = {
  materialId: string;
  version: MaterialContentVersion;
};
type FilePreview = {
  materialId: string;
  contentVersionId: string;
  filename: string;
};

const props = defineProps<{
  customerId: string;
  customerVersion: number;
  canRead: boolean;
  canEdit: boolean;
  actor: Actor | null;
  actorKey: string;
  blockedByOtherMaintenance: boolean;
}>();

const emit = defineEmits<{
  'document-state': [
    kind: 'agreement',
    customerId: string,
    actorKey: string,
    field: 'unknown' | 'stale' | 'uploadUnknown',
    value: boolean,
  ];
  'version-updated': [customerId: string, actorKey: string, version: number];
  'refresh-requested': [customerId: string, actorKey: string];
  unavailable: [customerId: string, actorKey: string];
}>();

const state = ref<'loading' | 'ready' | 'failed'>('loading');
const data = ref<CustomerAgreementResponse>();
const form = ref<AgreementForm>(emptyForm());
const editing = ref(false);
const editingAgreementId = ref<string | null>(null);
const deletingId = ref<string | null>(null);
const submitting = ref(false);
const uploading = ref(false);
const status = ref<'idle' | 'unknown' | 'conflict' | 'refresh-needed'>('idle');
const message = ref('');
const uploadUnknown = ref(false);
const recoveryFiles = ref<RecoveryFile[]>([]);
const recoveryLoading = ref(false);
const verifiedRecoveryFiles = ref(new Set<string>());
const history = ref<CustomerAgreementVersion[]>([]);
const historyPage = ref(1);
const historyTotal = ref(0);
const historyLoading = ref(false);
const historyOpen = ref(false);
const historyAgreementId = ref<string | null>(null);
const filePreview = ref<FilePreview>();
const versionCount = 20;
let generation = 0;
let pending: PendingCustomerDocumentCommand | undefined;

function emptyForm(): AgreementForm {
  return {
    title: '',
    model: '',
    settlementMethod: '',
    settlementFormula: '',
    validityMode: 'UNKNOWN',
    effectiveFrom: '',
    effectiveTo: '',
    files: [],
  };
}

const agreements = computed<CustomerAgreement[]>(() => {
  if (Array.isArray(data.value?.agreements)) return data.value.agreements;
  return data.value?.agreement ? [data.value.agreement] : [];
});
const activeEditingAgreement = computed(() =>
  editingAgreementId.value
    ? agreements.value.find((item) => item.id === editingAgreementId.value)
    : undefined,
);
const canSubmit = computed(
  () =>
    props.canRead &&
    props.canEdit &&
    data.value?.canEdit === true &&
    !props.blockedByOtherMaintenance &&
    !submitting.value &&
    !uploading.value &&
    status.value !== 'refresh-needed',
);
const canCancel = computed(
  () =>
    !props.blockedByOtherMaintenance &&
    !uploadUnknown.value &&
    status.value !== 'unknown' &&
    status.value !== 'refresh-needed' &&
    !submitting.value &&
    !uploading.value,
);

function identity() {
  if (!props.actor) return undefined;
  return {
    userId: props.actor.userId,
    departmentId: props.actor.departmentId,
    customerId: props.customerId,
    kind: 'agreement' as const,
  };
}

function uploadIdentity() {
  if (!props.actor) return undefined;
  return {
    userId: props.actor.userId,
    departmentId: props.actor.departmentId,
    customerId: props.customerId,
  };
}

function current(
  requestGeneration: number,
  customerId: string,
  actorKey: string,
): boolean {
  return (
    requestGeneration === generation &&
    customerId === props.customerId &&
    actorKey === props.actorKey
  );
}

function setField(
  field: 'unknown' | 'stale' | 'uploadUnknown',
  value: boolean,
): void {
  emit(
    'document-state',
    'agreement',
    props.customerId,
    props.actorKey,
    field,
    value,
  );
}

function clearSensitiveProjection(): void {
  closeFilePreview();
  data.value = undefined;
  history.value = [];
  historyTotal.value = 0;
  historyOpen.value = false;
  historyAgreementId.value = null;
  recoveryFiles.value = [];
  verifiedRecoveryFiles.value.clear();
  form.value = emptyForm();
  editing.value = false;
  editingAgreementId.value = null;
  deletingId.value = null;
  message.value = '';
}
function closeFilePreview(): void {
  filePreview.value = undefined;
}
function previewFile(file: CustomerAgreementFile): void {
  if (!props.canRead) return;
  filePreview.value = {
    materialId: file.materialId,
    contentVersionId: file.contentVersionId,
    filename: file.originalFilename,
  };
}
function handlePreviewUnavailable(): void {
  const customerId = props.customerId;
  const actorKey = props.actorKey;
  clearSensitiveProjection();
  setField('stale', true);
  emit('unavailable', customerId, actorKey);
}

function formFromVersion(version?: CustomerAgreementVersion): AgreementForm {
  return {
    title: version?.title ?? '',
    model: version?.model ?? '',
    settlementMethod: version?.settlementMethod ?? '',
    settlementFormula: version?.settlementFormula ?? '',
    validityMode: version?.validityMode ?? 'UNKNOWN',
    effectiveFrom: version?.effectiveFrom ?? '',
    effectiveTo: version?.effectiveTo ?? '',
    files: version?.files.map((file) => ({ ...file })) ?? [],
  };
}

function restorePending(): void {
  pending = undefined;
  uploadUnknown.value = false;
  const key = identity();
  const uploadKey = uploadIdentity();
  if (key) pending = readPendingCustomerDocumentCommand(key);
  if (uploadKey)
    uploadUnknown.value =
      !!readPendingCustomerAgreementUpload(uploadKey) ||
      hasUnclearedCustomerAgreementUpload(uploadKey);
  const inFlight = uploadKey
    ? currentCustomerAgreementUpload(uploadKey)
    : undefined;
  uploading.value = !!inFlight;
  if (inFlight) {
    const ownGeneration = generation;
    const customerId = props.customerId;
    const actorKey = props.actorKey;
    void inFlight.then(() => {
      if (current(ownGeneration, customerId, actorKey)) uploading.value = false;
    });
  }
  if (pending) {
    const body = pending.body;
    status.value = 'unknown';
    editing.value = true;
    editingAgreementId.value = pending.agreementId ?? null;
    if ('title' in body) {
      form.value = {
        title: body.title ?? '',
        model: body.model ?? '',
        settlementMethod: body.settlementMethod ?? '',
        settlementFormula: body.settlementFormula ?? '',
        validityMode: body.validityMode ?? 'UNKNOWN',
        effectiveFrom: body.effectiveFrom ?? '',
        effectiveTo: body.effectiveTo ?? '',
        files: [],
      };
    }
    message.value = '合作协议请求结果未知，原请求已保留。请按原请求重试。';
    setField('unknown', true);
  } else {
    status.value = 'idle';
    setField('unknown', false);
  }
  setField('uploadUnknown', uploadUnknown.value);
}

async function refreshCurrent(): Promise<void> {
  const ownGeneration = generation;
  const customerId = props.customerId;
  const actorKey = props.actorKey;
  if (!props.canRead) {
    clearSensitiveProjection();
    state.value = 'ready';
    setField('stale', false);
    return;
  }
  state.value = 'loading';
  try {
    const latest = await getCustomerAgreement(customerId);
    if (!current(ownGeneration, customerId, actorKey)) return;
    data.value = latest;
    state.value = 'ready';
    if (!pending && status.value !== 'refresh-needed') {
      editingAgreementId.value = null;
      form.value = emptyForm();
      editing.value = uploadUnknown.value;
    }
    const currentVersion =
      (pending?.agreementId
        ? latest.agreements?.find((item) => item.id === pending?.agreementId)
            ?.currentVersion
        : undefined) ?? latest.agreement?.currentVersion;
    if (
      pending?.action === 'revise' &&
      'title' in pending.body &&
      currentVersion
    ) {
      if (pending.body.model === undefined)
        form.value.model = currentVersion.model ?? '';
      if (pending.body.settlementMethod === undefined)
        form.value.settlementMethod = currentVersion.settlementMethod ?? '';
    }
    if (status.value === 'refresh-needed') {
      editingAgreementId.value = null;
      form.value = emptyForm();
      editing.value = false;
      status.value = 'idle';
      message.value = '合作协议列表已刷新。';
    }
    setField('stale', false);
    emit('refresh-requested', customerId, actorKey);
  } catch (error) {
    if (!current(ownGeneration, customerId, actorKey)) return;
    state.value = 'failed';
    if (
      error instanceof ApiError &&
      (error.status === 403 || error.status === 404)
    ) {
      clearSensitiveProjection();
      setField('stale', true);
      emit('unavailable', customerId, actorKey);
      return;
    }
    setField('stale', true);
    message.value =
      status.value === 'refresh-needed'
        ? '合作协议已提交，但当前版本刷新失败。请只读刷新。'
        : '合作协议资料暂时无法刷新，请重试读取。';
  }
}

async function loadHistory(agreementId: string, page = 1): Promise<void> {
  if (!props.canRead) return;
  const ownGeneration = generation;
  const customerId = props.customerId;
  const actorKey = props.actorKey;
  historyLoading.value = true;
  try {
    const result = await listCustomerAgreementVersions(
      customerId,
      agreementId,
      page,
      versionCount,
    );
    if (!current(ownGeneration, customerId, actorKey)) return;
    history.value = result.items;
    historyPage.value = result.page;
    historyTotal.value = result.total;
    historyAgreementId.value = agreementId;
    historyOpen.value = true;
  } catch (error) {
    if (!current(ownGeneration, customerId, actorKey)) return;
    if (
      error instanceof ApiError &&
      (error.status === 403 || error.status === 404)
    ) {
      clearSensitiveProjection();
      setField('stale', true);
      emit('unavailable', customerId, actorKey);
    } else {
      message.value = '合作协议历史暂时无法读取，请重试。';
    }
  } finally {
    if (current(ownGeneration, customerId, actorKey))
      historyLoading.value = false;
  }
}

function startCreate(): void {
  if (!canSubmit.value || pending || status.value === 'refresh-needed') return;
  editingAgreementId.value = null;
  form.value = emptyForm();
  editing.value = true;
  status.value = 'idle';
  message.value = '';
}

function startEditing(agreement: CustomerAgreement): void {
  if (!canSubmit.value || pending || status.value === 'refresh-needed') return;
  editingAgreementId.value = agreement.id;
  form.value = formFromVersion(agreement.currentVersion);
  editing.value = true;
  status.value = 'idle';
  message.value = '';
}

function cancelEditing(): void {
  if (!canCancel.value || pending) return;
  editing.value = false;
  editingAgreementId.value = null;
  form.value = emptyForm();
  message.value = '';
}

const legacyModel = computed(() =>
  [form.value.model, activeEditingAgreement.value?.currentVersion.model].find(
    (value) =>
      value &&
      !customerCooperationModelOptions.some((option) => option === value),
  ),
);
const legacySettlementMethod = computed(() =>
  [
    form.value.settlementMethod,
    activeEditingAgreement.value?.currentVersion.settlementMethod,
  ].find(
    (value) =>
      value &&
      !customerSettlementMethodOptions.some((option) => option === value),
  ),
);

function makeBody(): PendingCustomerDocumentCommand['body'] {
  const latest = data.value;
  if (!latest) throw new Error('合作协议资料尚未读取');
  const target = activeEditingAgreement.value;
  if (editingAgreementId.value && !target) {
    throw new Error('目标合作协议不存在或已更新');
  }
  const currentVersion = target?.currentVersion;
  const model = form.value.model || null;
  const settlementMethod = form.value.settlementMethod || null;
  const fields = {
    title: form.value.title.trim(),
    ...(currentVersion && model === currentVersion.model ? {} : { model }),
    ...(currentVersion && settlementMethod === currentVersion.settlementMethod
      ? {}
      : { settlementMethod }),
    ...(form.value.settlementFormula.trim() || currentVersion?.settlementFormula
      ? { settlementFormula: form.value.settlementFormula.trim() || null }
      : {}),
    validityMode: form.value.effectiveTo ? 'FIXED' : 'LONG_TERM',
    effectiveFrom: form.value.effectiveFrom || null,
    effectiveTo: form.value.effectiveTo || null,
    contentVersionIds: form.value.files.map((file) => file.contentVersionId),
  };
  return target
    ? {
        expectedCustomerVersion: props.customerVersion,
        expectedAgreementVersion: target.version,
        ...fields,
      }
    : {
        expectedCustomerVersion: props.customerVersion,
        ...fields,
      };
}

function isUnknown(error: unknown): boolean {
  return (
    !(error instanceof ApiError) ||
    error.status >= 500 ||
    ['BUSY', 'TIMEOUT', 'NETWORK_ERROR', 'INVALID_RESPONSE'].includes(
      error.code,
    )
  );
}

async function submit(): Promise<void> {
  if (submitting.value || uploadUnknown.value || !canSubmit.value) return;
  const key = identity();
  if (!key) return;
  let command = pending;
  if (!command) {
    try {
      const targetAgreementId = editingAgreementId.value;
      command = {
        userId: props.actor!.userId,
        departmentId: props.actor!.departmentId,
        customerId: props.customerId,
        kind: 'agreement',
        action: targetAgreementId ? 'revise' : 'create',
        ...(targetAgreementId ? { agreementId: targetAgreementId } : {}),
        body: makeBody(),
        key: globalThis.crypto.randomUUID(),
      } as PendingCustomerDocumentCommand;
      savePendingCustomerDocumentCommand(command);
    } catch {
      message.value = '无法保存合作协议请求，请检查当前浏览器存储后重试。';
      return;
    }
    pending = command;
    status.value = 'unknown';
    setField('unknown', true);
  }
  const ownGeneration = generation;
  const customerId = props.customerId;
  const actorKey = props.actorKey;
  submitting.value = true;
  message.value = '';
  try {
    const result =
      command.action === 'create'
        ? await createCustomerAgreement(
            customerId,
            command.body as never,
            command.key,
          )
        : await reviseCustomerAgreement(
            customerId,
            command.agreementId ?? editingAgreementId.value ?? '',
            command.body as ReviseCustomerAgreementInput,
            command.key,
          );
    if (!current(ownGeneration, customerId, actorKey)) return;
    clearPendingCustomerDocumentCommand(key);
    pending = undefined;
    setField('unknown', false);
    status.value = 'refresh-needed';
    message.value = `本次提交已成功（第 ${result.agreement?.currentVersion.version ?? '新'} 版），正在刷新当前资料。`;
    setField('stale', true);
    emit('version-updated', customerId, actorKey, result.customerVersion);
    notifyWorkflowChanged();
    await refreshCurrent();
  } catch (error) {
    if (!current(ownGeneration, customerId, actorKey)) return;
    if (error instanceof ApiError && error.status === 409) {
      clearPendingCustomerDocumentCommand(key);
      pending = undefined;
      setField('unknown', false);
      status.value = 'conflict';
      message.value =
        '合作协议已在其他位置更新。草稿已保留，请刷新当前版并核对后再提交。';
      await refreshCurrent();
      status.value = 'conflict';
      return;
    }
    if (
      error instanceof ApiError &&
      (error.status === 403 || error.status === 404)
    ) {
      clearSensitiveProjection();
      status.value = 'unknown';
      message.value =
        '当前权限或客户范围已变化。原请求已保留；恢复权限后可按原请求重试。';
      setField('unknown', true);
      setField('stale', true);
      emit('unavailable', customerId, actorKey);
      return;
    }
    if (isUnknown(error)) {
      status.value = 'unknown';
      message.value = '合作协议请求结果未知，原请求已保留。请按原请求重试。';
      setField('unknown', true);
    } else {
      clearPendingCustomerDocumentCommand(key);
      pending = undefined;
      status.value = 'idle';
      setField('unknown', false);
      message.value =
        error instanceof ApiError
          ? error.message
          : '合作协议未提交，请检查内容后重试。';
    }
  } finally {
    if (current(ownGeneration, customerId, actorKey)) submitting.value = false;
  }
}

async function removeAgreement(agreement: CustomerAgreement): Promise<void> {
  if (
    deletingId.value ||
    submitting.value ||
    uploadUnknown.value ||
    !canSubmit.value
  )
    return;
  if (
    !globalThis.window.confirm(
      `确认删除合作协议“${agreement.currentVersion.title}”吗？`,
    )
  )
    return;
  const ownGeneration = generation;
  const customerId = props.customerId;
  const actorKey = props.actorKey;
  deletingId.value = agreement.id;
  message.value = '';
  try {
    const result = await deleteCustomerAgreement(
      customerId,
      agreement.id,
      {
        expectedCustomerVersion: props.customerVersion,
        expectedAgreementVersion: agreement.version,
      },
      globalThis.crypto.randomUUID(),
    );
    if (!current(ownGeneration, customerId, actorKey)) return;
    if (historyAgreementId.value === agreement.id) {
      historyOpen.value = false;
      historyAgreementId.value = null;
    }
    emit('version-updated', customerId, actorKey, result.customerVersion);
    notifyWorkflowChanged();
    await refreshCurrent();
    if (current(ownGeneration, customerId, actorKey)) {
      message.value = `已删除合作协议“${agreement.currentVersion.title}”。`;
    }
  } catch (error) {
    if (!current(ownGeneration, customerId, actorKey)) return;
    if (error instanceof ApiError && error.status === 409) {
      message.value = '合作协议已在其他位置更新，请刷新后重试删除。';
      await refreshCurrent();
    } else if (
      error instanceof ApiError &&
      (error.status === 403 || error.status === 404)
    ) {
      clearSensitiveProjection();
      setField('stale', true);
      emit('unavailable', customerId, actorKey);
    } else {
      message.value =
        error instanceof ApiError
          ? error.message
          : '合作协议删除失败，请重试。';
    }
  } finally {
    if (current(ownGeneration, customerId, actorKey)) deletingId.value = null;
  }
}

function isUnknownUpload(error: unknown): boolean {
  return (
    !(error instanceof ApiError) ||
    error.status >= 500 ||
    error.status === 403 ||
    error.status === 404 ||
    ['BUSY', 'TIMEOUT', 'NETWORK_ERROR', 'INVALID_RESPONSE'].includes(
      error.code,
    )
  );
}

async function uploadSelectedFile(event: globalThis.Event): Promise<void> {
  const input = event.target as globalThis.HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file || !canSubmit.value || uploadUnknown.value) return;
  const customerId = props.customerId;
  const actorKey = props.actorKey;
  const ownGeneration = generation;
  const key = uploadIdentity();
  if (!key) {
    uploadUnknown.value = true;
    setField('uploadUnknown', true);
    message.value = '无法确认合作协议上传身份，请停止上传并联系管理员核查。';
    return;
  }
  const previousUpload = currentCustomerAgreementUpload(key);
  if (previousUpload) {
    uploadUnknown.value = true;
    uploading.value = true;
    setField('uploadUnknown', true);
    message.value = '合作协议文件仍在上传，请等待结果后再核对。';
    void previousUpload.then(() => {
      if (current(ownGeneration, customerId, actorKey)) uploading.value = false;
    });
    return;
  }
  try {
    savePendingCustomerAgreementUpload({
      ...key,
      kind: 'agreement-upload',
      createdAt: new Date().toISOString(),
    });
  } catch {
    uploadUnknown.value = true;
    setField('uploadUnknown', true);
    message.value =
      '无法保存恢复标记，合作协议文件未上传；请停止重传并联系管理员核查。';
    return;
  }
  let activeUpload: ReturnType<typeof beginCustomerAgreementUpload>;
  try {
    activeUpload = beginCustomerAgreementUpload(key);
  } catch {
    uploadUnknown.value = true;
    setField('uploadUnknown', true);
    message.value = '合作协议文件仍在上传，请等待结果后再核对。';
    return;
  }
  uploadUnknown.value = true;
  setField('uploadUnknown', true);
  uploading.value = true;
  message.value = '';
  try {
    const uploaded = await uploadMaterialFile({
      ownerType: 'CUSTOMER',
      ownerId: customerId,
      category: 'CUSTOMER_AGREEMENT',
      purpose: 'CUSTOMER_AGREEMENT',
      file,
    });
    if (!current(ownGeneration, customerId, actorKey)) return;
    try {
      clearPendingCustomerAgreementUpload(key);
    } catch {
      message.value =
        '合作协议文件已上传，但无法清除恢复标记。请停止重传并人工核对。';
      return;
    }
    uploadUnknown.value = false;
    setField('uploadUnknown', false);
    form.value.files.push({
      materialId: uploaded.materialId,
      contentVersionId: uploaded.contentVersionId,
      originalFilename: uploaded.originalFilename,
      mimeType: uploaded.mimeType,
    });
    message.value = '合作协议文件已上传，尚未绑定到新版本。';
  } catch (error) {
    if (!current(ownGeneration, customerId, actorKey)) return;
    if (
      error instanceof ApiError &&
      (error.status === 403 || error.status === 404)
    ) {
      clearSensitiveProjection();
      setField('stale', true);
      emit('unavailable', customerId, actorKey);
      message.value = '当前权限或客户范围已变化。上传恢复标记已保留。';
    } else if (isUnknownUpload(error)) {
      message.value =
        '合作协议上传结果未知。请刷新已有文件、下载核对精确版本后再明确选用；不要再次上传。';
    } else {
      try {
        clearPendingCustomerAgreementUpload(key);
        uploadUnknown.value = false;
        setField('uploadUnknown', false);
        message.value =
          error instanceof ApiError ? error.message : '合作协议文件上传失败。';
      } catch {
        message.value = '无法清除恢复标记，请停止重传并人工核对。';
      }
    }
  } finally {
    activeUpload.finish();
    if (current(ownGeneration, customerId, actorKey)) uploading.value = false;
  }
}

async function refreshRecoveryFiles(): Promise<void> {
  if (
    !uploadUnknown.value ||
    !props.canRead ||
    recoveryLoading.value ||
    uploading.value
  )
    return;
  const customerId = props.customerId;
  const actorKey = props.actorKey;
  const ownGeneration = generation;
  recoveryLoading.value = true;
  recoveryFiles.value = [];
  verifiedRecoveryFiles.value.clear();
  try {
    const result = await listOwnerMaterials('CUSTOMER', customerId);
    if (!current(ownGeneration, customerId, actorKey)) return;
    recoveryFiles.value = result.items
      .filter(
        (material) =>
          material.ownerType === 'CUSTOMER' &&
          material.ownerId === customerId &&
          material.category === 'CUSTOMER_AGREEMENT' &&
          material.purpose === 'CUSTOMER_AGREEMENT' &&
          material.status === 'ACTIVE',
      )
      .flatMap((material) =>
        material.contentVersions.map((version) => ({
          materialId: material.id,
          version,
        })),
      );
    if (recoveryFiles.value.length === 0) {
      message.value =
        '当前没有可核对的合作协议文件。未知上传标记已保留，请联系管理员核查。';
    } else {
      message.value =
        '请下载每个候选版本人工核对，再选择要用于合作协议的精确版本。';
    }
  } catch (error) {
    if (!current(ownGeneration, customerId, actorKey)) return;
    if (
      error instanceof ApiError &&
      (error.status === 403 || error.status === 404)
    ) {
      clearSensitiveProjection();
      setField('stale', true);
      emit('unavailable', customerId, actorKey);
    } else {
      message.value = '合作协议文件列表暂时无法刷新，未知上传标记已保留。';
    }
  } finally {
    if (current(ownGeneration, customerId, actorKey))
      recoveryLoading.value = false;
  }
}

function recoveryKey(file: RecoveryFile): string {
  return `${file.materialId}:${file.version.id}`;
}

async function downloadRecoveryFile(file: RecoveryFile): Promise<void> {
  if (uploading.value) return;
  const ownGeneration = generation;
  const customerId = props.customerId;
  const actorKey = props.actorKey;
  try {
    await downloadMaterialVersion(file.materialId, file.version.id);
    if (!current(ownGeneration, customerId, actorKey)) return;
    verifiedRecoveryFiles.value.add(recoveryKey(file));
  } catch (error) {
    if (!current(ownGeneration, customerId, actorKey)) return;
    if (
      error instanceof ApiError &&
      (error.status === 403 || error.status === 404)
    ) {
      clearSensitiveProjection();
      setField('stale', true);
      emit('unavailable', customerId, actorKey);
    } else {
      message.value = '文件下载失败，请稍后重试核对。';
    }
  }
}

function adoptRecoveryFile(file: RecoveryFile): void {
  if (
    !verifiedRecoveryFiles.value.has(recoveryKey(file)) ||
    !canSubmit.value ||
    uploading.value
  )
    return;
  if (
    form.value.files.some((item) => item.contentVersionId === file.version.id)
  )
    return;
  const key = uploadIdentity();
  if (key) {
    try {
      clearPendingCustomerAgreementUpload(key);
    } catch {
      message.value = '无法清除恢复标记，请停止重传并联系管理员核查。';
      return;
    }
  }
  form.value.files.push({
    materialId: file.materialId,
    contentVersionId: file.version.id,
    originalFilename: file.version.originalFilename,
    mimeType: file.version.mimeType,
  });
  uploadUnknown.value = false;
  setField('uploadUnknown', false);
  recoveryFiles.value = [];
  message.value = '已人工核对并选用此合作协议文件版本。';
}

async function downloadFile(file: CustomerAgreementFile): Promise<void> {
  const ownGeneration = generation;
  const customerId = props.customerId;
  const actorKey = props.actorKey;
  try {
    await downloadMaterialVersion(file.materialId, file.contentVersionId);
  } catch (error) {
    if (!current(ownGeneration, customerId, actorKey)) return;
    if (
      error instanceof ApiError &&
      (error.status === 403 || error.status === 404)
    ) {
      clearSensitiveProjection();
      setField('stale', true);
      emit('unavailable', customerId, actorKey);
    } else {
      message.value = '合作协议文件下载失败，请稍后重试。';
    }
  }
}

watch(
  () => `${props.customerId}:${props.actorKey}:${props.canRead}`,
  () => {
    generation += 1;
    clearSensitiveProjection();
    restorePending();
    if (props.canRead) void refreshCurrent();
    else {
      state.value = 'ready';
      setField('stale', false);
    }
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  generation += 1;
  closeFilePreview();
});
</script>

<template>
  <section
    class="ledger-panel customer-document-card"
    data-test="agreement-panel"
    aria-labelledby="agreement-heading"
  >
    <header>
      <div>
        <h2 id="agreement-heading">合作协议</h2>
      </div>
      <ElButton
        v-if="
          canRead &&
          state === 'ready' &&
          !editing &&
          status !== 'refresh-needed' &&
          data?.canEdit &&
          canEdit
        "
        native-type="button"
        data-test="agreement-add"
        :disabled="blockedByOtherMaintenance || deletingId !== null"
        @click="startCreate"
      >
        新增合作协议
      </ElButton>
    </header>

    <p v-if="!canRead && (status === 'unknown' || uploadUnknown)" role="status">
      合作协议存在待恢复结果。读取权限恢复后可重试原请求或核对已有文件。
    </p>
    <p v-else-if="!canRead" data-test="agreement-no-read">
      当前没有合作协议读取权限。
    </p>
    <p v-else-if="state === 'loading'">正在读取合作协议资料。</p>
    <div v-else-if="state === 'failed'" role="alert">
      <p>{{ message }}</p>
      <ElButton
        native-type="button"
        data-test="agreement-refresh"
        @click="refreshCurrent"
      >
        只读刷新
      </ElButton>
    </div>
    <template v-else-if="data">
      <template v-if="!editing">
        <p v-if="agreements.length === 0" data-test="agreement-not-created">
          尚未建立合作协议。
        </p>
        <div v-else class="agreement-list">
          <article
            v-for="item in agreements"
            :key="item.id"
            class="agreement-item"
            data-test="agreement-item"
          >
            <div class="agreement-item-header">
              <div>
                <p class="agreement-version-tag" data-test="agreement-version">
                  当前第 {{ item.version }} 版
                </p>
                <h3>{{ item.currentVersion.title }}</h3>
              </div>
              <div
                v-if="data?.canEdit && canEdit"
                class="customer-document-actions"
              >
                <ElButton
                  native-type="button"
                  data-test="agreement-edit"
                  :data-agreement-id="item.id"
                  :disabled="blockedByOtherMaintenance || deletingId !== null"
                  @click="startEditing(item)"
                >
                  编辑
                </ElButton>
                <ElButton
                  native-type="button"
                  type="danger"
                  plain
                  :data-test="`agreement-delete-${item.id}`"
                  :disabled="blockedByOtherMaintenance || deletingId !== null"
                  @click="removeAgreement(item)"
                >
                  {{ deletingId === item.id ? '删除中…' : '删除' }}
                </ElButton>
              </div>
            </div>
            <dl class="detail-grid">
              <div>
                <dt>合作模式</dt>
                <dd>{{ item.currentVersion.model || '未填写' }}</dd>
              </div>
              <div>
                <dt>结算方式</dt>
                <dd>
                  {{ item.currentVersion.settlementMethod || '未填写' }}
                </dd>
              </div>
              <div>
                <dt>结算条件（公式）</dt>
                <dd>
                  {{ item.currentVersion.settlementFormula || '未填写' }}
                </dd>
              </div>
              <div>
                <dt>合作期限</dt>
                <dd>
                  {{ item.currentVersion.effectiveFrom || '起始日未知' }}
                  至
                  {{ item.currentVersion.effectiveTo || '未填截止日' }}
                </dd>
              </div>
            </dl>
            <div class="customer-document-files">
              <p v-if="item.currentVersion.files.length === 0">
                未附合作协议文件
              </p>
              <ul v-else>
                <li
                  v-for="file in item.currentVersion.files"
                  :key="file.contentVersionId"
                >
                  <span>{{ file.originalFilename }}</span>
                  <ElButton
                    native-type="button"
                    :data-test="`agreement-preview-${file.contentVersionId}`"
                    @click="previewFile(file)"
                  >
                    预览
                  </ElButton>
                  <ElButton
                    native-type="button"
                    :data-test="`agreement-download-${file.contentVersionId}`"
                    @click="downloadFile(file)"
                  >
                    下载此版本
                  </ElButton>
                </li>
              </ul>
            </div>
            <div v-if="canRead" class="customer-document-history">
              <ElButton
                native-type="button"
                data-test="agreement-history-toggle"
                :disabled="historyLoading"
                @click="
                  historyOpen && historyAgreementId === item.id
                    ? (historyOpen = false)
                    : loadHistory(item.id, 1)
                "
              >
                {{
                  historyOpen && historyAgreementId === item.id
                    ? '收起版本历史'
                    : '查看版本历史'
                }}
              </ElButton>
              <section
                v-if="historyOpen && historyAgreementId === item.id"
                aria-label="合作协议版本历史"
              >
                <ol>
                  <li v-for="hist in history" :key="hist.id">
                    <h4>第 {{ hist.version }} 版 · {{ hist.title }}</h4>
                    <time
                      >{{ hist.recordedAt }} · {{ hist.recordedByUserId }}</time
                    >
                    <p>合作模式：{{ hist.model || '未填写' }}</p>
                    <p>结算方式：{{ hist.settlementMethod || '未填写' }}</p>
                    <p>
                      结算条件（公式）：{{ hist.settlementFormula || '未填写' }}
                    </p>
                    <p>
                      期限：{{
                        hist.validityMode === 'FIXED'
                          ? `${hist.effectiveFrom || '起始日未知'} 至 ${hist.effectiveTo}`
                          : hist.validityMode === 'LONG_TERM'
                            ? '长期'
                            : '期限未知'
                      }}
                    </p>
                    <p v-if="hist.files.length === 0">未附合作协议文件</p>
                    <ul v-else>
                      <li
                        v-for="file in hist.files"
                        :key="file.contentVersionId"
                      >
                        {{ file.originalFilename }}
                        <ElButton
                          native-type="button"
                          :data-test="`history-preview-${file.contentVersionId}`"
                          @click="previewFile(file)"
                        >
                          预览
                        </ElButton>
                        <ElButton
                          native-type="button"
                          :data-test="`history-download-${file.contentVersionId}`"
                          @click="downloadFile(file)"
                        >
                          下载此历史版本
                        </ElButton>
                      </li>
                    </ul>
                  </li>
                </ol>
                <div class="customer-document-actions">
                  <ElButton
                    native-type="button"
                    :disabled="historyLoading || historyPage <= 1"
                    @click="loadHistory(item.id, historyPage - 1)"
                  >
                    上一页
                  </ElButton>
                  <span>第 {{ historyPage }} 页，共 {{ historyTotal }} 条</span>
                  <ElButton
                    native-type="button"
                    :disabled="
                      historyLoading ||
                      historyPage * versionCount >= historyTotal
                    "
                    @click="loadHistory(item.id, historyPage + 1)"
                  >
                    下一页
                  </ElButton>
                </div>
              </section>
            </div>
          </article>
          <p class="draft-note">仅记录资料，不判断协议效力。</p>
        </div>
      </template>

      <form
        v-else
        class="customer-document-form"
        data-test="agreement-form"
        @submit.prevent="submit"
      >
        <h3>{{ editingAgreementId ? '编辑合作协议' : '新增合作协议' }}</h3>
        <label
          >合作协议名称<input
            v-model="form.title"
            maxlength="200"
            required
            :disabled="
              !canEdit || blockedByOtherMaintenance || status === 'unknown'
            "
        /></label>
        <label
          ><span id="agreement-model-label">合作模式</span
          ><select
            v-model="form.model"
            aria-labelledby="agreement-model-label"
            name="model"
            :disabled="
              !canEdit || blockedByOtherMaintenance || status === 'unknown'
            "
          >
            <option value="">未填写</option>
            <option v-if="legacyModel" :value="legacyModel">
              {{ legacyModel }}
            </option>
            <option
              v-for="option in customerCooperationModelOptions"
              :key="option"
              :value="option"
            >
              {{ option }}
            </option>
          </select></label
        >
        <label
          ><span id="agreement-settlement-method-label">结算方式</span
          ><select
            v-model="form.settlementMethod"
            aria-labelledby="agreement-settlement-method-label"
            name="settlementMethod"
            :disabled="
              !canEdit || blockedByOtherMaintenance || status === 'unknown'
            "
          >
            <option value="">未填写</option>
            <option
              v-if="legacySettlementMethod"
              :value="legacySettlementMethod"
            >
              {{ legacySettlementMethod }}
            </option>
            <option
              v-for="option in customerSettlementMethodOptions"
              :key="option"
              :value="option"
            >
              {{ option }}
            </option>
          </select></label
        >
        <label
          >结算条件（公式）
          <input
            v-model="form.settlementFormula"
            name="settlementFormula"
            maxlength="500"
            :disabled="
              !canEdit || blockedByOtherMaintenance || status === 'unknown'
            "
            placeholder="例：客户结算金额=结案金额*70%"
          />
          <small class="field-guidance"
            >记录合作约定，不会自动修改案件结算条件或金额。</small
          >
        </label>
        <label
          >生效日<input
            v-model="form.effectiveFrom"
            type="date"
            :disabled="
              !canEdit || blockedByOtherMaintenance || status === 'unknown'
            "
        /></label>
        <label
          >截止日<input
            v-model="form.effectiveTo"
            type="date"
            required
            :disabled="
              !canEdit || blockedByOtherMaintenance || status === 'unknown'
            "
        /></label>
        <fieldset
          :disabled="
            !canEdit ||
            blockedByOtherMaintenance ||
            status === 'unknown' ||
            uploadUnknown
          "
        >
          <legend>合作协议文件（最多 10 份）</legend>
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            :disabled="form.files.length >= 10 || uploading"
            @change="uploadSelectedFile"
          />
          <p v-if="form.files.length === 0">未附合作协议文件</p>
          <ul v-else>
            <li v-for="file in form.files" :key="file.contentVersionId">
              <span>{{ file.originalFilename }}</span>
              <ElButton
                native-type="button"
                :disabled="blockedByOtherMaintenance || status === 'unknown'"
                @click="
                  form.files = form.files.filter(
                    (item) => item.contentVersionId !== file.contentVersionId,
                  )
                "
              >
                移除此版附件
              </ElButton>
            </li>
          </ul>
          <p v-if="uploading" role="status">正在上传合作协议文件。</p>
          <p v-if="uploadUnknown" role="alert">
            合作协议上传结果未知。刷新列表后下载核对精确版本，不能再次上传。
          </p>
        </fieldset>
        <p v-if="status === 'unknown' || status === 'conflict'" role="alert">
          {{ message }}
        </p>
        <p v-else-if="status === 'refresh-needed'" role="status">
          {{ message }}
        </p>
        <p v-else-if="message" role="status">{{ message }}</p>
        <div class="customer-document-actions">
          <ElButton
            native-type="submit"
            type="primary"
            data-test="agreement-submit"
            :disabled="
              submitting ||
              uploadUnknown ||
              status === 'refresh-needed' ||
              (!pending && !canSubmit) ||
              (form.validityMode === 'FIXED' && !form.effectiveTo)
            "
          >
            {{
              status === 'unknown'
                ? '按原请求重试'
                : editingAgreementId
                  ? '保存修改'
                  : '保存合作协议'
            }}
          </ElButton>
          <ElButton
            v-if="status === 'refresh-needed'"
            native-type="button"
            data-test="agreement-refresh-current"
            @click="refreshCurrent"
          >
            只读刷新
          </ElButton>
          <ElButton
            native-type="button"
            data-test="agreement-cancel"
            :disabled="
              !canCancel || status === 'unknown' || status === 'refresh-needed'
            "
            @click="cancelEditing"
          >
            取消编辑
          </ElButton>
        </div>
      </form>

      <div v-if="uploadUnknown && canRead" class="customer-document-recovery">
        <p role="status">
          上传结果未知。请下载并人工核对现有精确版本，再选择是否用于合作协议。
        </p>
        <ElButton
          native-type="button"
          data-test="agreement-recovery-refresh"
          :disabled="recoveryLoading || uploading"
          @click="refreshRecoveryFiles"
        >
          刷新已有合作协议文件
        </ElButton>
        <ul>
          <li
            v-for="file in recoveryFiles"
            :key="`${file.materialId}:${file.version.id}`"
          >
            <span
              >{{ file.version.originalFilename }} ·
              {{ file.version.createdAt }}</span
            >
            <ElButton
              native-type="button"
              :data-test="`recovery-download-${file.version.id}`"
              :disabled="uploading"
              @click="downloadRecoveryFile(file)"
            >
              下载核对
            </ElButton>
            <ElButton
              native-type="button"
              :data-test="`recovery-adopt-${file.version.id}`"
              :disabled="
                !verifiedRecoveryFiles.has(recoveryKey(file)) || !canSubmit
              "
              @click="adoptRecoveryFile(file)"
            >
              确认选用此版本
            </ElButton>
          </li>
        </ul>
      </div>

      <p v-if="message && !editing" role="status">{{ message }}</p>
    </template>
    <MaterialPreviewDialog
      v-if="filePreview"
      :material-id="filePreview.materialId"
      :content-version-id="filePreview.contentVersionId"
      :filename="filePreview.filename"
      :scope-key="`${customerId}:${actorKey}:${canRead}`"
      @close="closeFilePreview"
      @unavailable="handlePreviewUnavailable"
    />
  </section>
</template>

<style scoped>
.customer-document-card {
  margin-top: var(--s-4);
  padding: var(--s-5);
}
.customer-document-card header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s-3);
}
.customer-document-card h2 {
  margin: var(--s-1) 0 var(--s-3);
  font-size: 18px;
}
.customer-document-card h3 {
  margin: 0 0 var(--s-3);
  font-size: 16px;
}
.agreement-list {
  display: grid;
  gap: var(--s-4);
}
.agreement-item {
  border: 1px solid var(--color-hairline);
  border-radius: 8px;
  padding: var(--s-4);
}
.agreement-item-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--s-3);
  margin-bottom: var(--s-2);
}
.agreement-version-tag {
  margin: 0 0 var(--s-1);
  color: var(--color-ink-muted);
  font-size: 12px;
}
.customer-document-form {
  display: grid;
  gap: var(--s-3);
  max-width: 620px;
}
.customer-document-form label {
  display: grid;
  gap: var(--s-1);
}
.customer-document-form input,
.customer-document-form textarea,
.customer-document-form select {
  min-height: 38px;
  padding: var(--s-2);
  border: 1px solid var(--color-hairline);
  border-radius: 5px;
  font: inherit;
}
.customer-document-form fieldset {
  display: grid;
  gap: var(--s-2);
  border: 1px solid var(--color-hairline);
  border-radius: 6px;
  padding: var(--s-3);
}
.customer-document-form ul,
.customer-document-files ul {
  list-style: none;
  margin: 0;
  padding: 0;
}
.customer-document-form li,
.customer-document-files li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s-2);
  margin: var(--s-2) 0;
}
.customer-document-actions {
  display: flex;
  align-items: center;
  gap: var(--s-2);
  flex-wrap: wrap;
}
.customer-document-history,
.customer-document-recovery {
  margin-top: var(--s-4);
}
.customer-document-history ol {
  padding-left: var(--s-5);
}
.customer-document-history ol > li {
  margin: var(--s-3) 0;
}
.customer-document-history time {
  display: block;
  color: var(--color-ink-muted);
  font-size: 13px;
}
.customer-document-recovery ul {
  padding-left: var(--s-4);
}
</style>
