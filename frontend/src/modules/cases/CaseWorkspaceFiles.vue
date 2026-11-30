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
import { ElDialog } from 'element-plus/es/components/dialog/index.mjs';
import { ElInput } from 'element-plus/es/components/input/index.mjs';
import type { CaseDetail, CaseFile } from '../../api/cases';
import { ApiError, getBlob, type RequestOptions } from '../../api/http';
import type { OwnerMaterial } from '../../api/materials';
import type {
  FileCatalog,
  FileExportResult,
  FileSelection,
  CatalogFile,
  LegacyCatalogFile,
} from '../../api/case-files';
import {
  deleteLegacyAttachment,
  legacyAttachmentContentUrl,
} from '../../api/legacy-attachments';

const props = defineProps<{
  item: CaseDetail;
  contextKey: string;
  listCaseMaterials: (
    caseId: string,
    options?: RequestOptions,
  ) => Promise<{ items: OwnerMaterial[]; total: number }>;
  downloadVersion: (
    materialId: string,
    contentVersionId: string,
    signal?: globalThis.AbortSignal,
  ) => Promise<void>;
  listFileCatalog?: (
    caseId: string,
    options?: RequestOptions,
  ) => Promise<FileCatalog>;
  exportSelected?: (
    caseId: string,
    selections: FileSelection[],
    options?: RequestOptions,
  ) => Promise<{
    blob: globalThis.Blob;
    filename: string;
    results: FileExportResult[];
  }>;
}>();
const emit = defineEmits<{ 'open-upload': [] }>();
type FileRow = CaseFile & {
  key: string;
  sources: string[];
  versionLabels: string[];
  technicalSources: string[];
};
const pool = ref<OwnerMaterial[]>([]);
const catalog = ref<FileCatalog | null>(null);
const selected = ref(new Set<string>());
const exporting = ref(false);
const exportMessage = ref('');
const showOther = ref(false);
const loadState = ref<'loading' | 'ready' | 'denied' | 'failed'>('loading');
const downloadMessage = ref('');
const invalidFiles = ref(new Set<string>());
const downloading = ref(new Set<string>());
let revision = 0;
let active = true;
let loadController: AbortController | undefined;
const downloadControllers = new Map<string, AbortController>();
const previewOpen = ref(false);
const previewUrl = ref('');
const previewName = ref('');
const previewMime = ref('');

function fileKey(file: CaseFile): string {
  return JSON.stringify([file.materialId, file.contentVersionId]);
}
function catalogFileKey(file: FileSelection): string {
  return JSON.stringify([file.materialId, file.contentVersionId]);
}
const catalogVersionCount = computed(
  () =>
    new Set(
      [
        ...(catalog.value?.groups.flatMap((group) => group.files) ?? []),
        ...(catalog.value?.otherFiles ?? []),
      ]
        .map(catalogFileKey)
        .filter((key) => !invalidFiles.value.has(key)),
    ).size,
);
const visibleCatalogFiles = computed(() =>
  [
    ...(catalog.value?.groups.flatMap((group) => group.files) ?? []),
    ...(showOther.value ? (catalog.value?.otherFiles ?? []) : []),
  ].filter((file) => !invalidFiles.value.has(catalogFileKey(file))),
);
function availableGroupFiles(files: CatalogFile[]): CatalogFile[] {
  return files.filter((file) => !invalidFiles.value.has(catalogFileKey(file)));
}
function legacyFilesOf(group: { legacyFiles?: LegacyCatalogFile[] }):
  | LegacyCatalogFile[]
  | [] {
  return group.legacyFiles ?? [];
}
function legacySizeLabel(file: LegacyCatalogFile): string {
  if (file.sizeBytes === null) return '大小未知';
  if (file.sizeBytes < 1024) return `${file.sizeBytes} B`;
  if (file.sizeBytes < 1024 * 1024)
    return `${(file.sizeBytes / 1024).toFixed(1)} KB`;
  return `${(file.sizeBytes / 1024 / 1024).toFixed(1)} MB`;
}
function legacyFileLabel(file: LegacyCatalogFile): string {
  return `${file.originalFilename} · ${legacySizeLabel(file)} · ${file.categoryLabel}`;
}
const legacyDeleteTarget = ref<LegacyCatalogFile | null>(null);
const legacyDeleteOpen = computed({
  get: () => legacyDeleteTarget.value !== null,
  set: (open: boolean) => {
    if (!open) {
      legacyDeleteTarget.value = null;
      legacyDeleteReason.value = '';
      legacyDeleteError.value = '';
    }
  },
});
const legacyDeleteReason = ref('');
const legacyDeleteError = ref('');
const legacyDeleting = ref(false);
async function confirmLegacyDelete(): Promise<void> {
  const target = legacyDeleteTarget.value;
  if (!target || legacyDeleting.value) return;
  const reason = legacyDeleteReason.value.trim();
  if (reason.length < 1 || reason.length > 500) {
    legacyDeleteError.value = '请填写删除原因（1 至 500 字）';
    return;
  }
  legacyDeleting.value = true;
  legacyDeleteError.value = '';
  try {
    await deleteLegacyAttachment(target.id, reason);
    legacyDeleteTarget.value = null;
    legacyDeleteReason.value = '';
    await load();
  } catch (error) {
    legacyDeleteError.value =
      error instanceof ApiError ? error.message : '删除失败，请稍后重试';
  } finally {
    legacyDeleting.value = false;
  }
}
const legacyOtherGroups = computed(() => {
  const grouped = new Map<string, LegacyCatalogFile[]>();
  for (const file of catalog.value?.otherLegacyFiles ?? []) {
    const bucket = grouped.get(file.categoryLabel) ?? [];
    bucket.push(file);
    grouped.set(file.categoryLabel, bucket);
  }
  return [...grouped.entries()].map(([label, files]) => ({ label, files }));
});
function onOtherToggle(event: globalThis.Event): void {
  showOther.value = (event.target as globalThis.HTMLDetailsElement).open;
}
const allVisibleSelected = computed(
  () =>
    visibleCatalogFiles.value.length > 0 &&
    visibleCatalogFiles.value.every((file) =>
      selected.value.has(catalogFileKey(file)),
    ),
);
function toggleFile(file: FileSelection): void {
  const next = new Set(selected.value);
  const key = catalogFileKey(file);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  selected.value = next;
}
function toggleAllVisible(): void {
  const next = new Set(selected.value);
  for (const file of visibleCatalogFiles.value) {
    const key = catalogFileKey(file);
    if (allVisibleSelected.value) next.delete(key);
    else next.add(key);
  }
  selected.value = next;
}
function catalogFileLabel(file: CatalogFile): string {
  const detail = rows.value.find(
    (row) =>
      row.materialId === file.materialId &&
      row.contentVersionId === file.contentVersionId,
  );
  const matches = (candidate: CaseFile) =>
    candidate.materialId === file.materialId &&
    candidate.contentVersionId === file.contentVersionId;
  const roundLabels = [
    ...[props.item.judgment.current, ...props.item.judgment.history]
      .filter((fact) => fact?.files.some(matches))
      .map((fact) => `一审轮次 ${fact!.trialRoundId}`),
    ...props.item.secondInstance.progresses
      .filter((progress) =>
        [...progress.documentFiles, ...progress.serviceFiles].some(matches),
      )
      .map((progress) => `二审轮次 ${progress.trialRoundId}`),
    ...props.item.secondInstance.results
      .filter((result) => result.files.some(matches))
      .map((result) => `二审轮次 ${result.trialRoundId}`),
  ];
  const labels = [...file.labels, ...(detail?.sources ?? []), ...roundLabels];
  return `${file.originalFilename} · ${[...new Set(labels)].join(' / ')} · ${file.contentVersionId}`;
}
async function exportFiles(): Promise<void> {
  if (!props.exportSelected || !catalog.value || exporting.value) return;
  const files = [
    ...new Map(
      [
        ...catalog.value.groups.flatMap((group) => group.files),
        ...catalog.value.otherFiles,
      ].map((file) => [catalogFileKey(file), file]),
    ).values(),
  ];
  const selections = files
    .filter((file) => selected.value.has(catalogFileKey(file)))
    .map((file) => ({
      materialId: file.materialId,
      contentVersionId: file.contentVersionId,
    }));
  if (!selections.length) return;
  exporting.value = true;
  exportMessage.value = '';
  const currentRevision = revision;
  const caseId = props.item.id;
  try {
    const result = await props.exportSelected(caseId, selections);
    if (currentRevision !== revision || caseId !== props.item.id) return;
    const url = globalThis.URL.createObjectURL(result.blob);
    try {
      const link = globalThis.document.createElement('a');
      link.href = url;
      link.download = result.filename || 'case-files.zip';
      link.click();
      link.remove();
    } finally {
      globalThis.URL.revokeObjectURL(url);
    }
    const failed = result.results.filter(
      (item) => item.status === 'FAILED',
    ).length;
    exportMessage.value = failed
      ? `已生成 ZIP；${failed} 个文件失败，详情见包内 manifest.json。`
      : `已生成 ${result.results.length} 个文件的 ZIP。`;
  } catch (error) {
    if (currentRevision !== revision || caseId !== props.item.id) return;
    exportMessage.value =
      error instanceof ApiError && error.code === 'CASE_EXPORT_EMPTY'
        ? '所选文件均不可导出，请刷新目录。'
        : '导出失败，请重试。';
  } finally {
    if (currentRevision === revision) exporting.value = false;
  }
}
async function preview(file: CatalogFile): Promise<void> {
  if (
    !['application/pdf', 'image/png', 'image/jpeg', 'image/webp'].includes(
      file.mimeType,
    )
  )
    return;
  if (!active) return;
  const currentRevision = revision;
  const caseId = props.item.id;
  const contextKey = props.contextKey;
  try {
    const response = await getBlob(
      `/materials/${encodeURIComponent(file.materialId)}/versions/${encodeURIComponent(file.contentVersionId)}/content`,
    );
    if (
      !active ||
      currentRevision !== revision ||
      caseId !== props.item.id ||
      contextKey !== props.contextKey
    )
      return;
    closePreview();
    previewUrl.value = globalThis.URL.createObjectURL(response.blob);
    previewMime.value = file.mimeType;
    previewName.value = catalogFileLabel(file);
    previewOpen.value = true;
  } catch {
    if (active && currentRevision === revision) {
      downloadMessage.value = '预览失败，请重试。';
    }
  }
}
function closePreview(): void {
  if (previewUrl.value) globalThis.URL.revokeObjectURL(previewUrl.value);
  previewUrl.value = '';
  previewOpen.value = false;
}
const rows = computed(() => {
  const files = new Map<string, FileRow>();
  function add(
    items: readonly CaseFile[],
    source: string,
    versionLabel = '已登记版本',
    sourceId?: string,
  ): void {
    for (const file of items) {
      const key = fileKey(file);
      if (invalidFiles.value.has(key)) continue;
      const existing = files.get(key);
      if (existing) {
        if (!existing.sources.includes(source)) existing.sources.push(source);
        if (!existing.versionLabels.includes(versionLabel))
          existing.versionLabels.push(versionLabel);
        if (sourceId && !existing.technicalSources.includes(sourceId))
          existing.technicalSources.push(sourceId);
      } else
        files.set(key, {
          ...file,
          key,
          sources: [source],
          versionLabels: [versionLabel],
          technicalSources: sourceId ? [sourceId] : [],
        });
    }
  }
  const item = props.item;
  if (item.certificate) {
    add(item.certificate.files, '来源公证书');
    add(item.certificate.disclosureFiles, '来源披露材料');
  }
  add(item.complaint?.complaintFiles ?? [], '起诉诉状');
  add(item.complaint?.authorizationFiles ?? [], '起诉授权材料');
  add(
    item.complaintConfirmation?.complaintFile
      ? [item.complaintConfirmation.complaintFile]
      : [],
    '已确认诉状',
  );
  add(item.complaintMailing?.receiptFiles ?? [], '诉状邮寄回执');
  add(item.filingSubmission?.evidenceFiles ?? [], '立案证据');
  add(item.filingSubmission?.screenshotFiles ?? [], '立案截图');
  add(item.acceptance?.files ?? [], '受理材料');
  for (const entry of item.acceptances)
    add(entry.files, '历史受理材料', '已登记版本', entry.id);
  for (const [category, group] of Object.entries(item.acceptanceMaterials)) {
    const categoryLabel = materialCategoryLabel(
      category as OwnerMaterial['category'],
    );
    add(group.available, `${categoryLabel} 可用材料`);
    add(group.frozen, `${categoryLabel} 冻结材料`);
    add(group.later, `${categoryLabel} 后续材料`);
  }
  add(item.judgment.current?.files ?? [], '一审判决');
  for (const entry of item.judgment.history)
    add(entry.files, '历史一审判决', '已登记版本', entry.id);
  add(item.judgment.availableFiles, '可用判决材料');
  const second = item.secondInstance;
  add(second.currentProgress?.documentFiles ?? [], '二审文书');
  add(second.currentProgress?.serviceFiles ?? [], '二审送达材料');
  for (const entry of second.progresses) {
    add(entry.documentFiles, '历史二审文书', '已登记版本', entry.id);
    add(entry.serviceFiles, '历史二审送达材料', '已登记版本', entry.id);
  }
  add(second.currentResult?.files ?? [], '二审裁判');
  for (const entry of second.results)
    add(entry.files, '历史二审裁判', '已登记版本', entry.id);
  add(item.executionSubmission.current?.files ?? [], '执行申请');
  for (const entry of item.executionSubmission.submissions)
    add(entry.files, '历史执行申请', '已登记版本', entry.id);
  add(item.executionSubmission.availableFiles, '可用执行材料');
  add(item.executionConfirmation?.files ?? [], '已确认执行材料');
  add(item.executionMailing?.files ?? [], '执行邮寄回执');
  add(item.executionFiling?.files ?? [], '执行立案凭证');
  add(item.executionFinish?.files ?? [], '执行结束依据');
  add(item.closure?.current.files ?? [], '结案材料');
  for (const entry of item.closure?.history ?? [])
    add(entry.files, '历史结案材料', '已登记版本', entry.id);
  for (const material of pool.value) {
    if (
      material.ownerType !== 'CASE' ||
      material.ownerId !== item.id ||
      material.status !== 'ACTIVE'
    )
      continue;
    for (const version of material.contentVersions) {
      if (version.status !== 'AVAILABLE') continue;
      add(
        [
          {
            materialId: material.id,
            contentVersionId: version.id,
            originalFilename: version.originalFilename,
            mimeType: version.mimeType,
          },
        ],
        materialCategoryLabel(material.category),
        version.id === material.currentVersionId ? '当前版本' : '历史版本',
      );
    }
  }
  return [...files.values()];
});

function materialCategoryLabel(category: OwnerMaterial['category']): string {
  const labels: Record<OwnerMaterial['category'], string> = {
    CUSTOMER_IDENTITY: '客户身份证明',
    CUSTOMER_RIGHT_EVIDENCE: '权利证明',
    CUSTOMER_AGREEMENT: '客户协议',
    LEAD_SCREENSHOT: '线索截图',
    NOTARY_OPENING_PHOTO: '公证开箱照片',
    NOTARY_CERTIFICATE: '公证书',
    NOTARY_DISCLOSURE: '披露材料',
    COMPLAINT: '起诉状',
    AUTHORIZATION: '授权材料',
    MAIL_RECEIPT: '邮寄回执',
    FILING_EVIDENCE: '立案证据',
    FILING_SCREENSHOT: '立案截图',
    ACCEPTANCE_NOTICE: '受理通知',
    PAYMENT_LIST: '缴费清单',
    SERVICE_DOCUMENT: '送达文书',
    JUDGMENT: '一审判决',
    SECOND_INSTANCE_DOCUMENT: '二审文书',
    SECOND_INSTANCE_SERVICE: '二审送达材料',
    SECOND_INSTANCE_JUDGMENT: '二审裁判',
    EXECUTION_APPLICATION: '执行申请',
    EXECUTION_FILING_PROOF: '执行立案凭证',
    EXECUTION_SUPPLEMENT: '执行补充材料',
    EXECUTION_FINISH_BASIS: '执行结束依据',
    CASE_CLOSURE_DOCUMENT: '结案材料',
    CASE_CLOSURE_PAYMENT_PROOF: '付款截图',
    FEE_PROOF: '费用凭证',
    CASE_PRESERVATION_DOCUMENT: '保全文书',
    CASE_COURT_DISCLOSURE_ATTACHMENT: '披露数据附件',
    CASE_RECORD_RETRIEVAL_DOCUMENT: '调档文书',
    EXECUTION_FORMAL_DOCUMENT: '执行文书',
  };
  return labels[category];
}

function primaryUse(sources: readonly string[]): string {
  const priorities = [
    '已确认诉状',
    '已确认执行材料',
    '执行立案凭证',
    '执行结束依据',
    '一审判决',
    '二审裁判',
    '二审文书',
    '二审送达材料',
    '受理材料',
    '执行申请',
    '结案材料',
    '历史一审判决',
    '历史二审裁判',
    '历史二审文书',
    '历史二审送达材料',
    '历史受理材料',
    '历史结案材料',
    '来源公证书',
    '来源披露材料',
    '起诉授权材料',
    '诉状邮寄回执',
    '立案证据',
    '立案截图',
    '起诉诉状',
  ];
  return (
    priorities.find((source) => sources.includes(source)) ??
    sources[0] ??
    '案件材料'
  );
}

function primaryVersion(labels: readonly string[]): string {
  if (labels.includes('当前版本')) return '当前版本';
  if (labels.includes('历史版本')) return '历史版本';
  return '已登记版本';
}

// This requests the existing stage editor; it never grants generic upload access.
const canOpenUpload = computed(() => {
  const item = props.item;
  switch (item.stage) {
    case 'WAITING_COMPLAINT':
      return item.canSubmitComplaint;
    case 'WAITING_COMPLAINT_STAMP':
      return item.canMailComplaint && !item.complaintMailing;
    case 'WAITING_FILING':
      return item.canSubmitFiling;
    case 'WAITING_FORMAL_ACCEPTANCE':
      return item.canUploadAcceptanceMaterials;
    case 'WAITING_HEARING':
      // 待开庭阶段没有可推进的操作：立案信息已在正式立案时登记完毕。
      return false;
    case 'WAITING_JUDGMENT':
      return (
        (item.canRegisterJudgment && !item.judgment.current) ||
        (item.canCorrectJudgment &&
          !!item.judgment.current &&
          !item.judgmentNextStep.current)
      );
    case 'SECOND_INSTANCE':
      return (
        !!item.secondInstance.currentTrialRoundId &&
        item.judgmentNextStep.current?.next === 'APPEAL' &&
        item.judgmentNextStep.current.trialRoundId ===
          item.secondInstance.currentTrialRoundId &&
        (item.canSaveSecondInstance ||
          (item.canRegisterSecondInstanceResult &&
            !item.secondInstance.currentResult))
      );
    case 'WAITING_EXECUTION_DOCUMENTS':
      return item.canSubmitExecution && !item.executionConfirmation;
    case 'WAITING_EXECUTION_CONFIRMATION':
      return item.origin?.kind === 'EXTERNAL_ENTRY' &&
        item.origin.initialStage === 'WAITING_EXECUTION_CONFIRMATION' &&
        item.executionSubmission.current === null
        ? 'canUploadDirectExecutionMaterials' in item &&
            item.canUploadDirectExecutionMaterials === true &&
            !item.executionConfirmation
        : item.canSubmitExecution && !item.executionConfirmation;
    case 'WAITING_EXECUTION_STAMP':
      return (
        item.canMailExecution &&
        !!item.executionConfirmation &&
        !item.executionMailing
      );
    case 'WAITING_EXECUTION_FILING':
      return (
        item.canSubmitExecutionFiling &&
        !!item.executionMailing &&
        !item.executionFiling
      );
    case 'EXECUTING':
      return (
        item.canFinishExecution &&
        !!item.executionFiling &&
        !item.executionFinish
      );
    case 'WAITING_ARCHIVE':
      return (
        !!item.executionFinish &&
        ((item.canRecordClosure && !item.closure) ||
          (item.canCorrectClosure && !!item.closure))
      );
    default:
      return false;
  }
});
function openUpload(): void {
  if (active && canOpenUpload.value) emit('open-upload');
}
async function load(): Promise<void> {
  if (!active) return;
  loadController?.abort();
  const controller = new AbortController();
  loadController = controller;
  const currentRevision = revision;
  const caseId = props.item.id;
  const contextKey = props.contextKey;
  const isCurrent = () =>
    active &&
    !controller.signal.aborted &&
    currentRevision === revision &&
    caseId === props.item.id &&
    contextKey === props.contextKey;
  pool.value = [];
  catalog.value = null;
  loadState.value = 'loading';
  try {
    const result = props.listFileCatalog
      ? await props.listFileCatalog(caseId, {
          signal: controller.signal,
        })
      : await props.listCaseMaterials(caseId, {
          signal: controller.signal,
        });
    if (!isCurrent()) return;
    if ('groups' in result) catalog.value = result;
    else pool.value = result.items;
    loadState.value = 'ready';
  } catch (error) {
    if (!isCurrent()) return;
    loadState.value =
      error instanceof ApiError && [403, 404].includes(error.status)
        ? 'denied'
        : 'failed';
  }
}
function cancel(): void {
  revision += 1;
  loadController?.abort();
  for (const controller of downloadControllers.values()) controller.abort();
  downloadControllers.clear();
  closePreview();
  downloading.value = new Set();
}
watch(
  [() => props.item.id, () => props.contextKey],
  () => {
    cancel();
    pool.value = [];
    catalog.value = null;
    selected.value = new Set();
    exportMessage.value = '';
    invalidFiles.value = new Set();
    showOther.value = false;
    downloadMessage.value = '';
    void load();
  },
  { immediate: true },
);
onBeforeUnmount(cancel);
onDeactivated(() => {
  active = false;
  cancel();
});
onActivated(() => {
  active = true;
});

async function download(row: FileRow | CatalogFile): Promise<void> {
  const key = fileKey(row);
  if (!active || downloading.value.has(key) || invalidFiles.value.has(key))
    return;
  const currentRevision = revision;
  const caseId = props.item.id;
  const contextKey = props.contextKey;
  const controller = new AbortController();
  downloadControllers.set(key, controller);
  downloading.value.add(key);
  downloadMessage.value = '';
  try {
    await props.downloadVersion(
      row.materialId,
      row.contentVersionId,
      controller.signal,
    );
  } catch (error) {
    if (
      !active ||
      controller.signal.aborted ||
      currentRevision !== revision ||
      caseId !== props.item.id ||
      contextKey !== props.contextKey
    )
      return;
    if (error instanceof ApiError && [403, 404].includes(error.status)) {
      invalidFiles.value.add(key);
      const next = new Set(selected.value);
      next.delete(key);
      selected.value = next;
      downloadMessage.value =
        '该文件版本已不可访问，已移除失效引用。其他文件仍可查看。';
    } else downloadMessage.value = '文件下载失败，请重试。';
  } finally {
    if (
      currentRevision === revision &&
      downloadControllers.get(key) === controller
    ) {
      downloadControllers.delete(key);
      downloading.value.delete(key);
    }
  }
}
</script>

<template>
  <section class="case-workspace-files" aria-label="文件管理">
    <div class="case-workspace-section__header">
      <h2>案件文件</h2>
      <ElButton v-if="canOpenUpload" data-test="open-upload" @click="openUpload"
        >进入本阶段材料表单</ElButton
      >
    </div>
    <p v-if="loadState === 'loading'" role="status">正在加载本案上传材料…</p>
    <p v-else-if="loadState === 'denied'" role="alert">
      本案上传池不存在或无访问权限；以下仅显示案件详情已授权的文件引用。
    </p>
    <p v-else-if="loadState === 'failed'" role="alert">
      本案上传材料加载失败；已授权的文件引用仍可查看。
    </p>
    <ElButton
      v-if="loadState === 'failed'"
      data-test="retry-files"
      @click="load"
      >重新加载材料</ElButton
    >
    <p v-if="downloadMessage" role="alert">{{ downloadMessage }}</p>
    <template v-if="catalog">
      <p
        class="case-workspace-files__count"
        data-test="case-file-version-count"
      >
        共 {{ catalogVersionCount }} 份文件<template
          v-if="catalog.summary && catalog.summary.legacyCount > 0"
        >
          · 系统 {{ catalog.summary.materialCount }} · 历史
          {{ catalog.summary.legacyCount }}</template
        >
      </p>
      <div class="case-file-actions">
        <label
          ><input
            type="checkbox"
            data-test="select-all-files"
            :checked="allVisibleSelected"
            :disabled="!visibleCatalogFiles.length"
            @change="toggleAllVisible"
          />全选当前显示的文件版本</label
        >
        <ElButton
          data-test="export-selected-files"
          :loading="exporting"
          :disabled="selected.size === 0 || !exportSelected"
          @click="exportFiles"
          >批量下载 ZIP（{{ selected.size }}）</ElButton
        >
      </div>
      <p v-if="exportMessage" role="status">{{ exportMessage }}</p>
      <div class="case-file-groups">
        <section
          v-for="group in catalog.groups"
          :key="group.id"
          class="case-file-group"
          :class="{
            'case-file-group--empty':
              !availableGroupFiles(group.files).length &&
              !legacyFilesOf(group).length,
          }"
          :data-test="`file-group-${group.id}`"
        >
          <h3>
            {{ group.name }}
            <span
              v-if="
                availableGroupFiles(group.files).length ||
                legacyFilesOf(group).length
              "
              class="case-file-group__count"
              :data-test="`file-group-count-${group.id}`"
            >
              {{
                availableGroupFiles(group.files).length +
                legacyFilesOf(group).length
              }}
            </span>
          </h3>
          <p
            v-if="
              !availableGroupFiles(group.files).length &&
              !legacyFilesOf(group).length
            "
            class="case-workspace-field__help"
          >
            未记录／未接入
          </p>
          <ul v-if="legacyFilesOf(group).length" data-test="legacy-group-files">
            <li
              v-for="file in legacyFilesOf(group)"
              :key="file.id"
              data-test="legacy-file"
            >
              <span>{{ legacyFileLabel(file) }}</span>
              <span class="case-file-buttons">
                <a
                  :href="legacyAttachmentContentUrl(file.id)"
                  target="_blank"
                  rel="noopener"
                  data-test="legacy-file-preview"
                  >查看</a
                >
                <a
                  :href="legacyAttachmentContentUrl(file.id, true)"
                  download
                  data-test="legacy-file-download"
                  >下载</a
                >
                <ElButton
                  size="small"
                  type="danger"
                  plain
                  data-test="legacy-file-delete"
                  @click="legacyDeleteTarget = file"
                  >删除</ElButton
                >
              </span>
            </li>
          </ul>
          <ul v-if="availableGroupFiles(group.files).length">
            <li
              v-for="file in availableGroupFiles(group.files)"
              :key="catalogFileKey(file)"
            >
              <label
                ><input
                  type="checkbox"
                  :checked="selected.has(catalogFileKey(file))"
                  @change="toggleFile(file)"
                />{{ catalogFileLabel(file) }}</label
              >
              <span class="case-file-buttons">
                <ElButton
                  v-if="
                    [
                      'application/pdf',
                      'image/png',
                      'image/jpeg',
                      'image/webp',
                    ].includes(file.mimeType)
                  "
                  size="small"
                  @click="preview(file)"
                  >预览</ElButton
                >
                <ElButton size="small" @click="download(file)">下载</ElButton>
              </span>
            </li>
          </ul>
        </section>
      </div>
      <details
        v-if="
          catalog.otherFiles.length ||
          (catalog.otherLegacyFiles?.length ?? 0) > 0
        "
        class="case-file-other"
        @toggle="onOtherToggle"
      >
        <summary>
          其他材料与历史迁移附件（{{
            catalog.otherFiles.length +
            (catalog.otherLegacyFiles?.length ?? 0)
          }}）
        </summary>
        <ul>
          <li
            v-for="file in availableGroupFiles(catalog.otherFiles)"
            :key="catalogFileKey(file)"
          >
            <label
              ><input
                type="checkbox"
                :checked="selected.has(catalogFileKey(file))"
                @change="toggleFile(file)"
              />{{ catalogFileLabel(file) }} · {{ file.groupId }}</label
            >
            <ElButton size="small" @click="download(file)">下载</ElButton>
          </li>
        </ul>
        <details
          v-for="group in legacyOtherGroups"
          :key="group.label"
          class="case-file-other-group"
          data-test="legacy-other-group"
        >
          <summary>{{ group.label }}（{{ group.files.length }}）</summary>
          <ul>
            <li
              v-for="file in group.files"
              :key="file.id"
              data-test="legacy-file"
            >
              <span>{{ legacyFileLabel(file) }}</span>
              <span class="case-file-buttons">
                <a
                  :href="legacyAttachmentContentUrl(file.id)"
                  target="_blank"
                  rel="noopener"
                  data-test="legacy-file-preview"
                  >查看</a
                >
                <a
                  :href="legacyAttachmentContentUrl(file.id, true)"
                  download
                  data-test="legacy-file-download"
                  >下载</a
                >
                <ElButton
                  size="small"
                  type="danger"
                  plain
                  data-test="legacy-file-delete"
                  @click="legacyDeleteTarget = file"
                  >删除</ElButton
                >
              </span>
            </li>
          </ul>
        </details>
      </details>
    </template>
    <ElDialog
      v-model="legacyDeleteOpen"
      title="删除历史附件"
      width="480px"
      data-test="legacy-delete-dialog"
    >
      <p>
        确定删除历史附件
        <strong>{{ legacyDeleteTarget?.originalFilename }}</strong> ？
      </p>
      <p class="field-help">删除操作与原因会永久写入删除留痕。</p>
      <ElInput
        v-model="legacyDeleteReason"
        type="textarea"
        :rows="2"
        maxlength="500"
        show-word-limit
        data-test="legacy-delete-reason"
        placeholder="请填写删除原因（1 至 500 字）"
      />
      <p v-if="legacyDeleteError" role="alert">{{ legacyDeleteError }}</p>
      <template #footer>
        <ElButton :disabled="legacyDeleting" @click="legacyDeleteOpen = false"
          >取消</ElButton
        >
        <ElButton
          type="danger"
          :loading="legacyDeleting"
          data-test="legacy-delete-confirm"
          @click="confirmLegacyDelete"
          >删除</ElButton
        >
      </template>
    </ElDialog>
    <p
      v-if="
        !catalog &&
        rows.length === 0 &&
        loadState === 'ready' &&
        !downloadMessage
      "
    >
      尚未登记文件
    </p>
    <ul v-if="!catalog && rows.length" class="case-workspace-fields">
      <li v-for="row in rows" :key="row.key" data-test="workspace-file">
        <span class="case-workspace-field__value">{{
          row.originalFilename
        }}</span>
        <p class="case-workspace-field__help">
          用途：{{ primaryUse(row.sources) }}
        </p>
        <p class="case-workspace-field__help">
          版本：{{ primaryVersion(row.versionLabels) }}
        </p>
        <details
          class="case-workspace-field__help"
          data-test="workspace-file-details"
        >
          <summary>来源与版本详情</summary>
          <p>关联用途：{{ row.sources.join('；') }}</p>
          <p>文件类型：{{ row.mimeType }}</p>
        </details>
        <ElButton
          :loading="downloading.has(row.key)"
          :disabled="downloading.has(row.key)"
          :aria-label="`下载 ${row.originalFilename} 版本 ${row.contentVersionId}`"
          @click="download(row)"
          >下载此版本</ElButton
        >
      </li>
    </ul>
  </section>
  <ElDialog
    v-model="previewOpen"
    :title="previewName || '文件预览'"
    width="80%"
    top="4vh"
    class="file-preview"
    data-test="file-preview-dialog"
    @closed="closePreview"
  >
    <div class="file-preview__body">
      <iframe
        v-if="previewMime === 'application/pdf'"
        :src="previewUrl"
        title="文件预览"
        class="file-preview__frame"
      ></iframe>
      <img
        v-else
        :src="previewUrl"
        :alt="previewName"
        class="file-preview__image"
      />
    </div>
  </ElDialog>
</template>

<style scoped>
.file-preview__body {
  height: 76vh;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: auto;
}
.file-preview__frame {
  width: 100%;
  height: 100%;
  border: 0;
}
.file-preview__image {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}
.case-file-actions {
  display: flex;
  align-items: center;
  gap: 16px;
  margin: 12px 0;
  flex-wrap: wrap;
}
.case-file-groups {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px 12px;
}

@media (max-width: 1023px) {
  .case-file-groups {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.case-file-group__count {
  margin-left: 4px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--color-surface-2);
  color: var(--color-ink-muted);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

/* 空分类收矮为单行，避免 16 张空卡占满一屏。 */
.case-file-group--empty {
  min-height: 44px;
  border-style: dashed;
  opacity: 0.75;
}
.case-file-group {
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  padding: 7px 8px;
  min-width: 0;
}
.case-file-group h3 {
  margin: 0 0 5px;
  font-size: 12.5px;
  line-height: 1.3;
}
.case-file-group ul,
.case-file-other ul {
  padding-left: 0;
  margin: 0;
  list-style: none;
}
.case-file-group li,
.case-file-other li {
  margin-top: 5px;
  overflow-wrap: anywhere;
}
.case-file-buttons {
  display: flex;
  gap: 4px;
  margin-top: 4px;
}
.case-file-other {
  margin-top: 14px;
}
@media (max-width: 1100px) {
  .case-file-groups {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 700px) {
  .case-file-groups {
    grid-template-columns: repeat(1, minmax(0, 1fr));
  }
}
</style>
