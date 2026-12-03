<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ElButton } from 'element-plus/es/components/button/index.mjs';
import { todayShanghai } from '../../api/cases';
import {
  commitComplaintBatchUpload,
  parseComplaintBatchZip,
  type ComplaintBatchCandidate,
  type ComplaintBatchCommitCaseResult,
  type ComplaintBatchParsedFile,
  type ComplaintBatchParseResponse,
} from '../../api/case-complaint-batch-upload';
import { notifyActionError } from '../../app/error-feedback';
import { notifyWorkflowChanged } from '../../app/workflow-events';

const props = defineProps<{
  actorKey: string;
}>();
const emit = defineEmits<{ close: []; changed: [] }>();

type CaseUploadDraft = {
  submittedOn: string;
  amountState: 'PENDING' | 'KNOWN';
  amount: string;
  pendingReason: string;
};

const DEFAULT_PENDING_REASON = '批量上传诉状暂定，待起诉确认';

const selectedFile = ref<globalThis.File | null>(null);
const parsing = ref(false);
const parseError = ref('');
const parseResult = ref<ComplaintBatchParseResponse | null>(null);
const assignments = ref<Record<string, string | null>>({});
const ignoredPaths = ref<Record<string, boolean>>({});
const unmatchedDraftSelection = ref<Record<string, string>>({});
const candidateSearch = ref<Record<string, string>>({});
const caseConfigs = ref<Record<string, CaseUploadDraft>>({});

const defaultSubmittedOn = ref(todayShanghai());
const defaultAmountState = ref<'PENDING' | 'KNOWN'>('PENDING');
const defaultAmount = ref('');
const defaultPendingReason = ref(DEFAULT_PENDING_REASON);

const committing = ref(false);
const commitError = ref('');
const commitResults = ref<Record<string, ComplaintBatchCommitCaseResult>>({});
const commitCompleted = ref(false);

let parseRevision = 0;

function resetAll(clearFile = true): void {
  parseRevision += 1;
  if (clearFile) selectedFile.value = null;
  parsing.value = false;
  parseError.value = '';
  parseResult.value = null;
  assignments.value = {};
  ignoredPaths.value = {};
  unmatchedDraftSelection.value = {};
  candidateSearch.value = {};
  caseConfigs.value = {};
  committing.value = false;
  commitError.value = '';
  commitResults.value = {};
  commitCompleted.value = false;
}

watch(
  () => props.actorKey,
  () => {
    resetAll(true);
  },
);

function ensureCaseConfig(caseId: string): void {
  if (caseConfigs.value[caseId]) return;
  caseConfigs.value = {
    ...caseConfigs.value,
    [caseId]: {
      submittedOn: defaultSubmittedOn.value || todayShanghai(),
      amountState: defaultAmountState.value,
      amount: defaultAmount.value,
      pendingReason: defaultPendingReason.value || DEFAULT_PENDING_REASON,
    },
  };
}

function candidateLabel(candidate: ComplaintBatchCandidate): string {
  const defendants = candidate.defendantNames.join('、') || '未登记被告';
  const shop = candidate.shopName || '未登记店铺';
  const plaintiff =
    candidate.plaintiffName || candidate.customerName || '未登记原告';
  return `${candidate.businessNo} · 被告:${defendants} · 店铺:${shop} · 原告:${plaintiff}`;
}

const candidateMap = computed(
  () =>
    new Map(
      (parseResult.value?.candidates ?? []).map((item) => [item.id, item]),
    ),
);

const matchedCaseEntries = computed(() => {
  const grouped = new Map<string, ComplaintBatchParsedFile[]>();
  for (const file of parseResult.value?.files ?? []) {
    const caseId = assignments.value[file.pathInZip];
    if (!caseId) continue;
    const list = grouped.get(caseId) ?? [];
    list.push(file);
    grouped.set(caseId, list);
  }
  return [...grouped.entries()].flatMap(([caseId, files]) => {
    const candidate = candidateMap.value.get(caseId);
    if (!candidate) return [];
    const matchedFieldSet = new Set<string>();
    for (const file of files) {
      if (file.matchedCaseId === caseId) {
        for (const field of file.matchedFields) matchedFieldSet.add(field);
      }
    }
    return [
      {
        candidate,
        files,
        matchedFields: [...matchedFieldSet],
        result: commitResults.value[caseId] ?? null,
      },
    ];
  });
});

const unmatchedFiles = computed(() =>
  (parseResult.value?.files ?? []).filter(
    (file) =>
      !assignments.value[file.pathInZip] && !ignoredPaths.value[file.pathInZip],
  ),
);

const ignoredFilesCount = computed(
  () =>
    (parseResult.value?.files ?? []).filter(
      (file) =>
        !assignments.value[file.pathInZip] &&
        ignoredPaths.value[file.pathInZip],
    ).length,
);

function filteredCandidates(pathInZip: string): ComplaintBatchCandidate[] {
  const keyword = (candidateSearch.value[pathInZip] ?? '').trim().toLowerCase();
  const list = parseResult.value?.candidates ?? [];
  if (!keyword) return list;
  return list.filter((item) =>
    candidateLabel(item).toLowerCase().includes(keyword),
  );
}

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

async function handleZipSelected(event: globalThis.Event): Promise<void> {
  const input = event.target as globalThis.HTMLInputElement;
  const file = input.files?.[0] ?? null;
  if (!file) return;
  input.value = '';
  selectedFile.value = file;
  await runParse(file);
}

async function runParse(file: globalThis.File): Promise<void> {
  const revision = ++parseRevision;
  resetAll(false);
  parseRevision = revision;
  parsing.value = true;
  parseError.value = '';
  try {
    const parsed = await parseComplaintBatchZip(file);
    if (revision !== parseRevision) return;
    parseResult.value = parsed;
    const nextAssignments: Record<string, string | null> = {};
    for (const entry of parsed.files) {
      nextAssignments[entry.pathInZip] = entry.matchedCaseId;
      if (entry.matchedCaseId) ensureCaseConfig(entry.matchedCaseId);
    }
    assignments.value = nextAssignments;
  } catch (error) {
    if (revision !== parseRevision) return;
    parseError.value = notifyActionError(
      error,
      '解析压缩包失败，请确认文件为有效 ZIP 压缩包。',
    );
  } finally {
    if (revision === parseRevision) parsing.value = false;
  }
}

function unassignFile(pathInZip: string): void {
  assignments.value = { ...assignments.value, [pathInZip]: null };
}

function assignFileToCase(pathInZip: string, caseId: string): void {
  if (!caseId) return;
  ensureCaseConfig(caseId);
  assignments.value = { ...assignments.value, [pathInZip]: caseId };
  if (ignoredPaths.value[pathInZip]) {
    const nextIgnored = { ...ignoredPaths.value };
    delete nextIgnored[pathInZip];
    ignoredPaths.value = nextIgnored;
  }
}

function ignoreUnmatchedFile(pathInZip: string): void {
  ignoredPaths.value = { ...ignoredPaths.value, [pathInZip]: true };
}

function applyDefaultsToMatchedCases(): void {
  const updated: Record<string, CaseUploadDraft> = { ...caseConfigs.value };
  for (const entry of matchedCaseEntries.value) {
    if (entry.result?.ok) continue;
    updated[entry.candidate.id] = {
      submittedOn: defaultSubmittedOn.value || todayShanghai(),
      amountState: defaultAmountState.value,
      amount: defaultAmount.value,
      pendingReason: defaultPendingReason.value || DEFAULT_PENDING_REASON,
    };
  }
  caseConfigs.value = updated;
}

const pendingEntries = computed(() =>
  matchedCaseEntries.value.filter((entry) => !entry.result?.ok),
);

const canCommit = computed(() => {
  if (
    committing.value ||
    parsing.value ||
    !selectedFile.value ||
    pendingEntries.value.length === 0
  ) {
    return false;
  }
  return pendingEntries.value.every((entry) => {
    const cfg = caseConfigs.value[entry.candidate.id];
    if (!cfg || !/^\d{4}-\d{2}-\d{2}$/u.test(cfg.submittedOn)) return false;
    if (cfg.amountState === 'KNOWN') {
      return /^(0|[1-9]\d{0,13})(\.\d{1,2})?$/u.test(cfg.amount.trim());
    }
    return cfg.pendingReason.trim().length >= 1;
  });
});

const submitBlockers = computed(() => {
  if (!parseResult.value) return [];
  if (pendingEntries.value.length === 0) {
    return ['请先将至少 1 份诉状文件归入待提交案件'];
  }
  const invalidCases: string[] = [];
  for (const entry of pendingEntries.value) {
    const cfg = caseConfigs.value[entry.candidate.id];
    const okDate = cfg && /^\d{4}-\d{2}-\d{2}$/u.test(cfg.submittedOn);
    const okAmount =
      cfg &&
      (cfg.amountState === 'KNOWN'
        ? /^(0|[1-9]\d{0,13})(\.\d{1,2})?$/u.test(cfg.amount.trim())
        : cfg.pendingReason.trim().length >= 1);
    if (!okDate || !okAmount) {
      invalidCases.push(
        `${entry.candidate.businessNo}（缺少有效日期/标的额/暂定原因）`,
      );
    }
  }
  return invalidCases;
});

async function submitBatch(): Promise<void> {
  if (!canCommit.value || !selectedFile.value) return;
  committing.value = true;
  commitError.value = '';
  try {
    const items = pendingEntries.value.map((entry) => {
      const cfg = caseConfigs.value[entry.candidate.id]!;
      return {
        caseId: entry.candidate.id,
        expectedVersion: entry.candidate.version,
        submittedOn: cfg.submittedOn || null,
        amountState: cfg.amountState,
        amount: cfg.amountState === 'KNOWN' ? cfg.amount.trim() : null,
        pendingReason:
          cfg.amountState === 'PENDING'
            ? cfg.pendingReason.trim() || DEFAULT_PENDING_REASON
            : null,
        filePaths: entry.files.map((item) => item.pathInZip),
      };
    });
    const response = await commitComplaintBatchUpload(
      selectedFile.value,
      items,
    );
    const nextResults = { ...commitResults.value };
    let anySucceeded = false;
    for (const item of response.results) {
      nextResults[item.caseId] = item;
      if (item.ok) anySucceeded = true;
    }
    commitResults.value = nextResults;
    commitCompleted.value = true;
    if (anySucceeded) {
      notifyWorkflowChanged();
      emit('changed');
    }
  } catch (error) {
    commitError.value = notifyActionError(error, '批量提交诉状失败，请重试。');
  } finally {
    committing.value = false;
  }
}

function cancelBatchUpload(): void {
  resetAll(true);
  emit('close');
}
</script>

<template>
  <section
    class="demo-card demo-card--pad complaint-batch-upload-panel"
    aria-label="批量上传诉状"
    data-test="complaint-batch-upload-panel"
  >
    <div class="batch-panel-head">
      <div>
        <h2 class="form-section-title">批量上传诉状（压缩包智能匹配）</h2>
        <p class="field-help">
          上传包含诉状（Word 文档、PDF 或图片）的 ZIP
          压缩包，系统将自动提取文字，按<strong>被告、店铺名、原告</strong>匹配「准备起诉文书」阶段案件；未匹配到的文件可在下方人工归案。
        </p>
      </div>
      <div class="batch-panel-head__actions">
        <ElButton
          :disabled="committing"
          data-test="cancel-complaint-batch-upload"
          @click="cancelBatchUpload"
          >取消批量上传诉状</ElButton
        >
      </div>
    </div>

    <div class="demo-card demo-card--pad batch-upload-picker">
      <label class="batch-upload-picker__label">
        <span>选择诉状 ZIP 压缩包（最大 50MB）</span>
        <input
          type="file"
          accept=".zip,application/zip,application/x-zip-compressed"
          :disabled="parsing || committing"
          data-test="complaint-batch-zip-input"
          @change="handleZipSelected"
        />
      </label>
      <div v-if="selectedFile" class="batch-upload-picker__file">
        <span class="pill">{{ selectedFile.name }}</span>
        <span class="field-help">{{ formatBytes(selectedFile.size) }}</span>
        <ElButton
          size="small"
          :loading="parsing"
          :disabled="committing"
          data-test="reparse-complaint-batch-zip"
          @click="runParse(selectedFile)"
          >重新解析</ElButton
        >
      </div>
      <p v-if="parsing" role="status" class="field-help">
        正在解压并识别诉状内容，请稍候...
      </p>
      <p v-if="parseError" role="alert" class="submit-error">
        {{ parseError }}
      </p>
    </div>

    <template v-if="parseResult">
      <div class="batch-summary-bar" data-test="complaint-batch-upload-summary">
        <span class="pill"
          >可归案待提交案件 {{ parseResult.candidates.length }} 件</span
        >
        <span class="pill">解析有效文件 {{ parseResult.files.length }} 份</span>
        <span class="pill">已匹配案件 {{ matchedCaseEntries.length }} 件</span>
        <span class="pill">待人工归案 {{ unmatchedFiles.length }} 份</span>
        <span v-if="ignoredFilesCount > 0" class="pill">
          已忽略 {{ ignoredFilesCount }} 份
        </span>
        <span v-if="parseResult.skippedFiles.length > 0" class="pill">
          不支持/跳过 {{ parseResult.skippedFiles.length }} 份
        </span>
      </div>

      <div
        v-if="parseResult.skippedFiles.length > 0"
        class="demo-card demo-card--pad batch-skipped-box"
      >
        <strong>以下文件未纳入上传：</strong>
        <ul>
          <li
            v-for="skipped in parseResult.skippedFiles"
            :key="skipped.pathInZip"
          >
            {{ skipped.pathInZip }}（{{ skipped.reason }}）
          </li>
        </ul>
      </div>

      <div
        v-if="matchedCaseEntries.length > 0"
        class="demo-card demo-card--pad batch-defaults-bar"
      >
        <h3 class="batch-sub-title">统一设置默认提交参数</h3>
        <div class="demo-form-grid">
          <label
            >上传诉状日期
            <input
              v-model="defaultSubmittedOn"
              type="date"
              class="text-input"
              :max="todayShanghai()"
            />
          </label>
          <label
            >标的额状态
            <select v-model="defaultAmountState" class="text-input">
              <option value="PENDING">暂定（待起诉确认）</option>
              <option value="KNOWN">已确定标的额</option>
            </select>
          </label>
          <label v-if="defaultAmountState === 'KNOWN'"
            >默认标的额（万元）
            <input
              v-model="defaultAmount"
              class="text-input"
              placeholder="例如 5.5"
            />
          </label>
          <label v-else
            >暂定原因
            <input
              v-model="defaultPendingReason"
              class="text-input"
              maxlength="500"
            />
          </label>
        </div>
        <div>
          <ElButton size="small" @click="applyDefaultsToMatchedCases"
            >应用到全部未提交案件</ElButton
          >
        </div>
      </div>

      <div class="batch-section-block">
        <h3 class="batch-sub-title">
          已匹配案件（{{ matchedCaseEntries.length }} 件）
        </h3>
        <p v-if="matchedCaseEntries.length === 0" class="field-help">
          暂无自动匹配到案件的文件；请在下方「待人工归案文件」中选择对应案件。
        </p>
        <div
          v-for="entry in matchedCaseEntries"
          :key="entry.candidate.id"
          class="demo-card demo-card--pad batch-case-card"
          :data-test="`matched-case-card-${entry.candidate.id}`"
        >
          <div class="batch-case-card__head">
            <div class="batch-case-card__meta">
              <strong>{{ entry.candidate.businessNo }}</strong>
              <span
                >原告：{{
                  entry.candidate.plaintiffName ||
                  entry.candidate.customerName ||
                  '未登记'
                }}</span
              >
              <span
                >被告：{{
                  entry.candidate.defendantNames.join('、') || '未登记'
                }}</span
              >
              <span>店铺：{{ entry.candidate.shopName || '未登记' }}</span>
            </div>
            <div class="batch-case-card__badges">
              <span
                v-for="field in entry.matchedFields"
                :key="field"
                class="pill"
                >命中：{{ field }}</span
              >
              <span
                v-if="entry.result"
                class="pill"
                :data-test="`commit-status-${entry.candidate.id}`"
              >
                {{ entry.result.ok ? '已提交' : `失败：${entry.result.error}` }}
              </span>
            </div>
          </div>

          <ul class="batch-file-list">
            <li
              v-for="file in entry.files"
              :key="file.pathInZip"
              class="batch-file-list__item"
            >
              <div>
                <strong>{{ file.filename }}</strong>
                <span class="field-help">
                  （{{ file.pathInZip }} · {{ formatBytes(file.sizeBytes) }}）
                </span>
              </div>
              <ElButton
                v-if="!entry.result?.ok"
                size="small"
                text
                :disabled="committing"
                :data-test="`unassign-file-${file.pathInZip}`"
                @click="unassignFile(file.pathInZip)"
                >移出此案</ElButton
              >
            </li>
          </ul>

          <div
            v-if="caseConfigs[entry.candidate.id] && !entry.result?.ok"
            class="demo-form-grid"
          >
            <label
              >上传诉状日期
              <input
                v-model="caseConfigs[entry.candidate.id]!.submittedOn"
                type="date"
                class="text-input"
                :max="todayShanghai()"
                :disabled="committing"
              />
            </label>
            <label
              >标的额状态
              <select
                v-model="caseConfigs[entry.candidate.id]!.amountState"
                class="text-input"
                :disabled="committing"
              >
                <option value="PENDING">暂定（待起诉确认）</option>
                <option value="KNOWN">已确定</option>
              </select>
            </label>
            <label
              v-if="caseConfigs[entry.candidate.id]!.amountState === 'KNOWN'"
              >标的额（万元）
              <input
                v-model="caseConfigs[entry.candidate.id]!.amount"
                class="text-input"
                inputmode="decimal"
                placeholder="例如 5.00"
                :disabled="committing"
              />
            </label>
            <label v-else
              >暂定原因
              <input
                v-model="caseConfigs[entry.candidate.id]!.pendingReason"
                class="text-input"
                maxlength="500"
                :disabled="committing"
              />
            </label>
          </div>
        </div>
      </div>

      <div
        v-if="unmatchedFiles.length > 0"
        class="demo-card demo-card--pad batch-section-block"
        data-test="unmatched-files-section"
      >
        <h3 class="batch-sub-title">
          待人工归案文件（{{ unmatchedFiles.length }} 份）
        </h3>
        <div
          v-for="file in unmatchedFiles"
          :key="file.pathInZip"
          class="unmatched-file-row"
          :data-test="`unmatched-file-${file.pathInZip}`"
        >
          <div class="unmatched-file-row__info">
            <strong>{{ file.filename }}</strong>
            <span class="field-help">
              {{ file.pathInZip }} · {{ formatBytes(file.sizeBytes) }}
            </span>
            <p v-if="file.extractedPreview" class="field-help">
              识别摘要：{{ file.extractedPreview }}
            </p>
          </div>
          <div class="unmatched-file-row__assign">
            <input
              v-model="candidateSearch[file.pathInZip]"
              class="text-input"
              placeholder="搜索编号/被告/店铺/原告..."
              :disabled="committing"
            />
            <select
              v-model="unmatchedDraftSelection[file.pathInZip]"
              class="text-input"
              :disabled="committing"
              :data-test="`manual-case-select-${file.pathInZip}`"
            >
              <option value="">请选择归属案件</option>
              <option
                v-for="candidate in filteredCandidates(file.pathInZip)"
                :key="candidate.id"
                :value="candidate.id"
              >
                {{ candidateLabel(candidate) }}
              </option>
            </select>
            <ElButton
              type="primary"
              size="small"
              :disabled="!unmatchedDraftSelection[file.pathInZip] || committing"
              :data-test="`assign-unmatched-${file.pathInZip}`"
              @click="
                assignFileToCase(
                  file.pathInZip,
                  unmatchedDraftSelection[file.pathInZip]!,
                )
              "
              >归入该案</ElButton
            >
            <ElButton
              size="small"
              text
              :disabled="committing"
              @click="ignoreUnmatchedFile(file.pathInZip)"
              >暂不上传</ElButton
            >
          </div>
        </div>
      </div>

      <p v-if="commitError" role="alert" class="submit-error">
        {{ commitError }}
      </p>

      <p
        v-if="!committing && !parsing && submitBlockers.length > 0"
        class="field-error"
        data-test="complaint-batch-upload-blockers"
      >
        请完善后再提交：{{ submitBlockers.join('、') }}
      </p>

      <div class="operation-bar">
        <ElButton
          type="primary"
          :loading="committing"
          :disabled="!canCommit"
          data-test="commit-complaint-batch-upload"
          @click="submitBatch"
          >确认批量上传诉状（{{ pendingEntries.length }} 件）</ElButton
        >
        <ElButton
          :disabled="committing"
          data-test="cancel-complaint-batch-upload-footer"
          @click="cancelBatchUpload"
          >取消批量上传诉状</ElButton
        >
      </div>
    </template>
  </section>
</template>

<style scoped>
.complaint-batch-upload-panel {
  display: grid;
  gap: 14px;
}
.batch-panel-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
}
.batch-panel-head__actions {
  display: flex;
  gap: 8px;
}
.batch-upload-picker {
  display: grid;
  gap: 10px;
}
.batch-upload-picker__label {
  display: grid;
  gap: 6px;
}
.batch-upload-picker__file,
.batch-summary-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.batch-sub-title {
  margin: 0 0 8px;
  font-size: 14px;
  font-weight: 600;
}
.batch-section-block {
  display: grid;
  gap: 12px;
}
.batch-case-card {
  display: grid;
  gap: 10px;
}
.batch-case-card__head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.batch-case-card__meta,
.batch-case-card__badges {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  align-items: center;
}
.batch-file-list {
  margin: 0;
  padding-left: 18px;
  display: grid;
  gap: 4px;
}
.batch-file-list__item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
.unmatched-file-row {
  display: grid;
  gap: 8px;
  padding: 10px 0;
  border-top: 1px solid var(--border-color, #e5e7eb);
}
.unmatched-file-row:first-of-type {
  border-top: 0;
  padding-top: 0;
}
.unmatched-file-row__assign {
  display: grid;
  grid-template-columns: minmax(160px, 1fr) minmax(240px, 2fr) auto auto;
  gap: 8px;
  align-items: center;
}
@media (max-width: 900px) {
  .unmatched-file-row__assign {
    grid-template-columns: 1fr;
  }
}
</style>
