<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  ref,
  watch,
} from 'vue';
import { ElButton } from 'element-plus/es/components/button/index.mjs';
import {
  extractCaseDocument,
  getCaseAiExtractionStatus,
  type CaseAiAudience,
  type CaseAiExtractionResult,
  type CaseAiSceneKey,
  type CaseAiStatus,
} from '../../api/case-ai-extraction';
import { formatApiError } from '../../app/error-feedback';
import {
  HD_MAX_PAGES,
  HD_RENDER_OPTIONS,
  STANDARD_RENDER_OPTIONS,
  compressImageToJpeg,
  inspectPdfPages,
  renderPdfPagesToJpegs,
  type RenderQualityOptions,
} from './pdf-to-images';

type CachedSource =
  | { kind: 'pdf'; file: globalThis.File; totalPages: number; pages: number[] }
  | { kind: 'images'; files: globalThis.File[]; pages: number[] };

const props = withDefaults(
  defineProps<{
    caseId: string;
    scene: CaseAiSceneKey;
    audience?: CaseAiAudience;
    contextKey: string;
    disabled?: boolean;
    buttonLabel?: string;
    compact?: boolean;
  }>(),
  {
    audience: 'internal',
    disabled: false,
    buttonLabel: 'AI 识别填充',
    compact: false,
  },
);

const emit = defineEmits<{
  result: [result: CaseAiExtractionResult];
  clear: [];
  'loading-change': [loading: boolean];
}>();

const fileInput = ref<globalThis.HTMLInputElement | null>(null);
const status = ref<CaseAiStatus | null>(null);
const loading = ref(false);
const elapsedSeconds = ref(0);
const error = ref('');
const activeHd = ref(false);
const lastSource = ref<CachedSource | null>(null);
const helpOpen = ref(false);

const SCENE_USAGE_GUIDE: Record<
  CaseAiSceneKey,
  Readonly<{ func: string; files: string; boundary: string }>
> = {
  CASE_HEARING_SUMMONS: {
    func: '提取开庭日期/地点/法官填入草稿，不自动保存提交。',
    files: '法院开庭传票（JPG/PNG/WEBP 或 PDF）。',
    boundary: '拒识加密PDF/模糊手写件；超8页需手动选页，高清重识限4页。',
  },
  CASE_ACCEPTANCE_NOTICE: {
    func: '提取案号/立案日期/缴费截止日/法官填入草稿，不自动保存提交。',
    files: '立案受理通知书、缴费通知书（JPG/PNG/WEBP 或 PDF）。',
    boundary: '已有默认日期需手动勾选覆盖；超8页需选页，高清重识限4页。',
  },
  CASE_PAYMENT_RECEIPT: {
    func: '提取单笔交易日期/金额/收付款方填入草稿，不自动保存。',
    files: '单笔银行电子回单/转账凭证（JPG/PNG/WEBP 或 PDF）。',
    boundary: '仅支持单笔回单；多笔明细流水直接拒识且不合计，不推测到账。',
  },
  CASE_JUDGMENT_DOCUMENT: {
    func: '提取判赔额/预交费/退费填入草稿，不自动保存提交。',
    files: '民事判决书/调解书（JPG/PNG/WEBP 或 PDF）。',
    boundary: '落款日仅供参考，不填收到判决日；超8页需选页，高清限4页。',
  },
};

const usageGuide = computed(() => SCENE_USAGE_GUIDE[props.scene]);

// PDF / 多图页码选择弹窗状态
const pickerOpen = ref(false);
const pickerPendingSource = ref<CachedSource | null>(null);
const pickerSelectedPages = ref<number[]>([]);
const pickerHdMode = ref(false);

let activeController: AbortController | null = null;
let elapsedTimer: ReturnType<typeof globalThis.setInterval> | null = null;
let requestSeq = 0;

const enabled = computed(
  () =>
    status.value?.enabled === true &&
    status.value.supportedScenes.includes(props.scene),
);
const maxPages = computed(() => status.value?.maxPages ?? 8);
const pickerLimit = computed(() =>
  pickerHdMode.value ? Math.min(HD_MAX_PAGES, maxPages.value) : maxPages.value,
);
const pickerTotalPages = computed(() => {
  const src = pickerPendingSource.value;
  if (!src) return 0;
  return src.kind === 'pdf' ? src.totalPages : src.files.length;
});

function stopTimer(): void {
  if (elapsedTimer !== null) {
    globalThis.clearInterval(elapsedTimer);
    elapsedTimer = null;
  }
}

function abortActive(clearError = false): void {
  requestSeq += 1;
  if (activeController) {
    activeController.abort();
    activeController = null;
  }
  stopTimer();
  if (loading.value) {
    loading.value = false;
    emit('loading-change', false);
  }
  if (clearError) error.value = '';
}

function resetState(): void {
  abortActive(true);
  lastSource.value = null;
  pickerOpen.value = false;
  pickerPendingSource.value = null;
  pickerSelectedPages.value = [];
  pickerHdMode.value = false;
  activeHd.value = false;
  helpOpen.value = false;
  emit('clear');
}

async function refreshStatus(): Promise<void> {
  try {
    status.value = await getCaseAiExtractionStatus(props.audience);
  } catch {
    status.value = null;
  }
}

onMounted(() => {
  void refreshStatus();
});

watch(
  [() => props.caseId, () => props.contextKey, () => props.audience],
  () => {
    resetState();
    void refreshStatus();
  },
);

onDeactivated(() => {
  abortActive(false);
});

onBeforeUnmount(() => {
  resetState();
});

function triggerPick(): void {
  if (props.disabled || loading.value || !enabled.value) return;
  fileInput.value?.click();
}

function isAbortError(reason: unknown): boolean {
  return (
    typeof reason === 'object' &&
    reason !== null &&
    'name' in reason &&
    (reason as { name?: unknown }).name === 'AbortError'
  );
}

async function runExtraction(
  source: CachedSource,
  pages: readonly number[],
  hd: boolean,
): Promise<void> {
  if (pages.length === 0) return;
  abortActive(true);
  emit('clear');

  const seq = requestSeq;
  const controller = new AbortController();
  activeController = controller;
  activeHd.value = hd;
  loading.value = true;
  elapsedSeconds.value = 0;
  emit('loading-change', true);
  elapsedTimer = globalThis.setInterval(() => {
    elapsedSeconds.value += 1;
  }, 1000);

  const renderOptions: RenderQualityOptions = hd
    ? HD_RENDER_OPTIONS
    : STANDARD_RENDER_OPTIONS;

  try {
    const rendered =
      source.kind === 'pdf'
        ? await renderPdfPagesToJpegs(
            source.file,
            pages,
            renderOptions,
            controller.signal,
          )
        : await Promise.all(
            pages.map((pageNo) => {
              const imgFile = source.files[pageNo - 1];
              if (!imgFile) {
                throw new Error(`第 ${pageNo} 张图片不存在`);
              }
              return compressImageToJpeg(imgFile, pageNo, renderOptions);
            }),
          );

    if (controller.signal.aborted || seq !== requestSeq) return;

    const result = await extractCaseDocument(
      props.caseId,
      {
        scene: props.scene,
        files: rendered.map((item) => item.file),
        pageNumbers: rendered.map((item) => item.page),
        audience: props.audience,
      },
      { signal: controller.signal },
    );

    if (controller.signal.aborted || seq !== requestSeq) return;

    lastSource.value =
      source.kind === 'pdf'
        ? { ...source, pages: [...pages] }
        : { ...source, pages: [...pages] };
    emit('result', result);
  } catch (reason) {
    if (
      controller.signal.aborted ||
      seq !== requestSeq ||
      isAbortError(reason)
    ) {
      return;
    }
    error.value = formatApiError(reason, 'AI 识别失败，请稍后重试或手工录入');
  } finally {
    if (seq === requestSeq) {
      stopTimer();
      activeController = null;
      loading.value = false;
      emit('loading-change', false);
    }
  }
}

function openPicker(
  source: CachedSource,
  defaultPages: number[],
  hdMode: boolean,
): void {
  pickerPendingSource.value = source;
  pickerSelectedPages.value = [...defaultPages].sort((a, b) => a - b);
  pickerHdMode.value = hdMode;
  pickerOpen.value = true;
}

function selectHeadAndTail(): void {
  const total = pickerTotalPages.value;
  const limit = pickerLimit.value;
  if (total <= 0 || limit <= 0) return;
  const chosen = new Set<number>();
  // 法律文书关键主文与落款常位于末尾，优先保留末 3 页，再补首页
  const tailCount = Math.min(3, total, limit > 1 ? limit - 1 : 1);
  const headTarget = Math.min(2, Math.max(0, limit - tailCount));
  for (
    let p = 1;
    p <= Math.min(headTarget, total) && chosen.size < limit;
    p += 1
  ) {
    chosen.add(p);
  }
  const tailStart = Math.max(1, total - tailCount + 1);
  for (let p = tailStart; p <= total && chosen.size < limit; p += 1) {
    chosen.add(p);
  }
  pickerSelectedPages.value = [...chosen].sort((a, b) => a - b);
}

function clampHdPages(pages: readonly number[], limit: number): number[] {
  if (pages.length <= limit) return [...pages];
  if (limit <= 1) return pages.slice(-1);
  return [pages[0]!, ...pages.slice(-(limit - 1))];
}

function togglePickerPage(pageNo: number, checked: boolean): void {
  const next = new Set(pickerSelectedPages.value);
  if (checked) {
    if (next.size >= pickerLimit.value) return;
    next.add(pageNo);
  } else {
    next.delete(pageNo);
  }
  pickerSelectedPages.value = [...next].sort((a, b) => a - b);
}

function confirmPicker(): void {
  const src = pickerPendingSource.value;
  const pages = [...pickerSelectedPages.value].sort((a, b) => a - b);
  const hd = pickerHdMode.value;
  if (!src || pages.length === 0) return;
  pickerOpen.value = false;
  pickerPendingSource.value = null;
  void runExtraction(src, pages, hd);
}

function cancelPicker(): void {
  pickerOpen.value = false;
  pickerPendingSource.value = null;
}

async function onFileSelected(event: globalThis.Event): Promise<void> {
  const input = event.target as globalThis.HTMLInputElement;
  const files = Array.from(input.files ?? []);
  input.value = '';
  if (!files.length || props.disabled || !enabled.value) return;

  error.value = '';
  const hasPdf = files.some(
    (f) =>
      f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'),
  );
  if (hasPdf && files.length > 1) {
    emit('clear');
    error.value = 'PDF 文书请单独上传一份（如需多图识别可多选图片文件）。';
    return;
  }

  if (hasPdf) {
    const pdfFile = files[0]!;
    try {
      const totalPages = await inspectPdfPages(pdfFile);
      if (totalPages < 1) {
        emit('clear');
        error.value = 'PDF 文件未包含有效页面，请更换文件或手工录入。';
        return;
      }
      const source: CachedSource = {
        kind: 'pdf',
        file: pdfFile,
        totalPages,
        pages: [],
      };
      lastSource.value = source;
      if (totalPages <= maxPages.value) {
        const allPages = Array.from(
          { length: totalPages },
          (_, idx) => idx + 1,
        );
        await runExtraction(source, allPages, false);
        return;
      }
      const initial = Array.from(
        { length: Math.min(2, totalPages) },
        (_, idx) => idx + 1,
      );
      openPicker(source, initial, false);
    } catch {
      emit('clear');
      error.value = 'PDF 读取失败，请确认未加密且格式正常，或改为图片上传。';
    }
    return;
  }

  const imageFiles = files.filter(
    (f) =>
      ['image/jpeg', 'image/png', 'image/webp'].includes(f.type) ||
      /\.(jpe?g|png|webp)$/i.test(f.name),
  );
  if (imageFiles.length !== files.length) {
    emit('clear');
    error.value = '仅支持 JPG、PNG、WEBP 图片或 PDF 文件。';
    return;
  }
  const source: CachedSource = {
    kind: 'images',
    files: imageFiles,
    pages: imageFiles.map((_, idx) => idx + 1),
  };
  lastSource.value = source;
  if (imageFiles.length <= maxPages.value) {
    await runExtraction(source, source.pages, false);
    return;
  }
  openPicker(
    source,
    Array.from({ length: maxPages.value }, (_, idx) => idx + 1),
    false,
  );
}

function retryHd(): void {
  const source = lastSource.value;
  if (!source || loading.value || props.disabled) return;
  const pages =
    source.pages.length > 0
      ? source.pages
      : Array.from(
          {
            length:
              source.kind === 'pdf'
                ? Math.min(source.totalPages, HD_MAX_PAGES)
                : Math.min(source.files.length, HD_MAX_PAGES),
          },
          (_, idx) => idx + 1,
        );
  if (pages.length > HD_MAX_PAGES) {
    openPicker(source, clampHdPages(pages, HD_MAX_PAGES), true);
    return;
  }
  void runExtraction(source, pages, true);
}

defineExpose({ retryHd });
</script>

<template>
  <div
    v-if="enabled"
    class="ai-extract-trigger"
    :class="{ 'ai-extract-trigger--compact': compact }"
    data-test="ai-extract-trigger"
  >
    <input
      ref="fileInput"
      type="file"
      accept="application/pdf,image/jpeg,image/png,image/webp"
      multiple
      class="ai-hidden-input"
      data-test="ai-file-input"
      @change="onFileSelected"
    />

    <div class="ai-trigger-bar">
      <ElButton
        size="small"
        data-test="ai-trigger-button"
        :disabled="disabled || loading"
        @click="triggerPick"
      >
        {{ loading ? '正在识别…' : buttonLabel }}
      </ElButton>

      <template v-if="loading">
        <span class="ai-trigger-status" role="status">
          {{ activeHd ? '高清' : '标准' }}识别中（已用 {{ elapsedSeconds }} 秒）
        </span>
        <ElButton
          size="small"
          text
          type="danger"
          data-test="ai-abort-button"
          @click="abortActive(true)"
        >
          取消
        </ElButton>
      </template>

      <template v-else-if="lastSource && !pickerOpen">
        <ElButton
          size="small"
          text
          data-test="ai-select-pages-button"
          :disabled="disabled"
          @click="
            openPicker(
              lastSource,
              lastSource.pages.length ? lastSource.pages : [1],
              false,
            )
          "
        >
          重选页码
        </ElButton>
      </template>

      <ElButton
        v-if="!loading"
        size="small"
        text
        data-test="ai-usage-help-toggle"
        :aria-expanded="helpOpen"
        @click="helpOpen = !helpOpen"
      >
        {{ helpOpen ? '收起说明' : '使用说明' }}
      </ElButton>

      <span v-if="!loading && !compact" class="ai-trigger-hint">
        仅填草稿不落库，点「使用说明」查看支持文书与边界
      </span>
    </div>

    <div
      v-if="helpOpen"
      class="ai-usage-guide"
      role="note"
      data-test="ai-usage-help-panel"
    >
      <div><strong>功能：</strong>{{ usageGuide.func }}</div>
      <div><strong>可识别：</strong>{{ usageGuide.files }}</div>
      <div><strong>边界：</strong>{{ usageGuide.boundary }}</div>
    </div>

    <div
      v-if="error"
      class="ai-trigger-error"
      role="alert"
      data-test="ai-trigger-error"
    >
      <span>{{ error }}</span>
      <ElButton
        v-if="lastSource && !loading"
        size="small"
        text
        data-test="ai-error-retry-hd"
        @click="retryHd"
      >
        高清重识
      </ElButton>
    </div>

    <div
      v-if="pickerOpen"
      class="ai-page-picker"
      role="dialog"
      aria-label="选择需要识别的页码"
      data-test="ai-page-picker"
    >
      <div class="ai-page-picker__head">
        <strong>
          {{
            pickerHdMode
              ? `高清重识最多选择 ${pickerLimit} 页（共 ${pickerTotalPages} 页）`
              : `请选择需要识别的页码（最多 ${pickerLimit} 页，共 ${pickerTotalPages} 页）`
          }}
        </strong>
        <ElButton size="small" text @click="selectHeadAndTail">
          {{ pickerLimit <= 4 ? '首页 + 末 3 页' : '前 2 页 + 后 3 页' }}
        </ElButton>
      </div>
      <div class="ai-page-picker__grid">
        <label
          v-for="pageNo in pickerTotalPages"
          :key="pageNo"
          class="ai-page-chip"
        >
          <input
            type="checkbox"
            :checked="pickerSelectedPages.includes(pageNo)"
            :disabled="
              !pickerSelectedPages.includes(pageNo) &&
              pickerSelectedPages.length >= pickerLimit
            "
            @change="
              togglePickerPage(
                pageNo,
                ($event.target as HTMLInputElement).checked,
              )
            "
          />
          第 {{ pageNo }} 页
        </label>
      </div>
      <div class="ai-page-picker__foot">
        <ElButton
          type="primary"
          size="small"
          data-test="ai-picker-confirm"
          :disabled="pickerSelectedPages.length === 0"
          @click="confirmPicker"
        >
          开始识别（已选 {{ pickerSelectedPages.length }} 页）
        </ElButton>
        <ElButton size="small" @click="cancelPicker">取消</ElButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ai-extract-trigger {
  display: grid;
  gap: 8px;
}
.ai-hidden-input {
  display: none;
}
.ai-trigger-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.ai-trigger-status {
  font-size: 12px;
  color: #165dff;
}
.ai-trigger-hint {
  font-size: 12px;
  color: #646a73;
}
.ai-usage-guide {
  display: grid;
  gap: 2px;
  padding: 8px 10px;
  border-radius: 6px;
  border: 1px solid #d9e6ff;
  background: #f5f8ff;
  color: #2f3a4a;
  font-size: 12px;
  line-height: 1.5;
}
.ai-trigger-error {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  border-radius: 6px;
  background: #ffece8;
  color: #cb2634;
  font-size: 12px;
}
.ai-page-picker {
  display: grid;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid #d0e2ff;
  border-radius: 8px;
  background: #fff;
  font-size: 12px;
}
.ai-page-picker__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.ai-page-picker__grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.ai-page-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border: 1px solid #e5e6eb;
  border-radius: 4px;
  cursor: pointer;
}
.ai-page-picker__foot {
  display: flex;
  gap: 8px;
}
</style>
