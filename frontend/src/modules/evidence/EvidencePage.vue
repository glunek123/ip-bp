<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { routeLocationKey, routerKey } from 'vue-router';
import { isListRowClick } from '../../app/list-row-navigation';
import { ElButton } from 'element-plus/es/components/button/index.mjs';
import {
  ElOption,
  ElSelect,
} from 'element-plus/es/components/select/index.mjs';
import { downloadMaterialVersion } from '../../api/materials';
import { ApiError } from '../../api/http';
import {
  bulkEvidenceStatus,
  exportSelectedEvidence,
  getEvidenceGroup,
  getEvidenceItemGroup,
  getEvidenceSourceGroup,
  listEvidence,
  matchingEvidenceIds,
  saveEvidenceGroup,
  saveEvidenceSourceGroup,
  type EvidenceDraftRow,
  type EvidenceFilter,
  type EvidenceGroup,
  type EvidenceSourceKind,
  type EvidenceItem,
  type EvidencePage as Page,
  type EvidenceStatus,
  type PaperStatus,
  type SaveEvidenceGroup,
  type BulkEvidenceStatus,
  type EvidenceElectronicFile,
} from '../../api/evidence';
import type { LeadPlatform } from '../../api/leads';
import {
  reconcileEvidenceSelection,
  toggleVisibleEvidence,
} from './evidence-selection';
import { evidenceStageLabel, evidenceStages } from './evidence-stage-labels';
import { labelLeadPlatform } from '../leads';
import DateRangeFilter from '../../app/DateRangeFilter.vue';

const statusLabels: Record<EvidenceStatus, string> = {
  UNDELIVERED: '未交付',
  IN_STOCK: '在库',
  MAILED_TO_LAWYER: '已邮寄律师',
  DESTROYED: '已销毁',
};
const paperLabels: Record<PaperStatus, string> = {
  NOT_ISSUED: '未出纸质证',
  MAILED_TO_LAWYER: '纸质证邮寄律师',
};
const evidenceProvenanceLabels: Readonly<Record<string, string>> = {
  'notary.certificate_issued': '公证出证',
};
function platformLabel(value: string | null): string {
  if (!value) return '—';
  const label = labelLeadPlatform(value as LeadPlatform);
  return typeof label === 'string' ? label : '—';
}
function provenanceLabel(value: string | null): string {
  if (!value) return '—';
  if (Object.hasOwn(evidenceProvenanceLabels, value)) {
    const label = evidenceProvenanceLabels[value];
    return typeof label === 'string' ? label : '—';
  }
  if (Object.hasOwn(Object.prototype, value)) return '—';
  return /^(?:[a-z][a-z\d]*(?:[._-][a-z\d]+)+|[A-Z][A-Z\d]*(?:_[A-Z\d]+)+)$/u.test(
    value,
  )
    ? '—'
    : value;
}
const statusKeys = Object.keys(statusLabels) as EvidenceStatus[];
const paperKeys = Object.keys(paperLabels) as PaperStatus[];
const route = inject(routeLocationKey, null);
const router = inject(routerKey, null);
const stageOptions = computed(() =>
  evidenceStages.map((stage) => ({
    value: stage.value,
    label: `${stage.label} ${page.value ? (page.value.counts.stages[stage.value] ?? 0) : '—'}`,
  })),
);
const filter = ref<EvidenceFilter>({ page: 1, pageSize: 20, stages: [] });
const page = ref<Page | null>(null);
const matchingIds = ref<string[]>([]);
const selected = ref(new Set<string>());
const selectedVisibleItem = computed(() =>
  selected.value.size === 1
    ? (page.value?.items.find((item) => selected.value.has(item.id)) ?? null)
    : null,
);
const busy = ref(false);
const saving = ref(false);
const dialogLoading = ref(false);
const error = ref('');
const notice = ref('');
const dialog = ref<'view' | 'edit' | 'bulk' | null>(null);
const group = ref<EvidenceGroup | null>(null);
const draft = ref<EvidenceDraftRow[]>([]);
const remark = ref('');
const paperDraft = ref<{ id: string; status: PaperStatus }[]>([]);
const bulkEvidence = ref<EvidenceStatus | ''>('');
const bulkPaper = ref<PaperStatus | ''>('');
const bulkPapers = ref<
  { id: string; number: string | null; selected: boolean }[]
>([]);
const bulkRemarks = ref<
  {
    id: string;
    displayCode: string | null;
    expectedVersion: number;
    original: string | null;
    value: string;
    edited: boolean;
  }[]
>([]);
const allVisibleSelected = computed(
  () =>
    matchingIds.value.length > 0 &&
    matchingIds.value.every((id) => selected.value.has(id)),
);
const showPagination = computed(
  () =>
    (filter.value.page ?? 1) > 1 ||
    (page.value !== null && page.value.total > page.value.pageSize),
);

let loadSequence = 0;
let groupReadSequence = 0;
let loadRequest: AbortController | undefined;
async function load() {
  const sequence = ++loadSequence;
  loadRequest?.abort();
  const request = new AbortController();
  loadRequest = request;
  busy.value = true;
  error.value = '';
  try {
    const [result, ids] = await Promise.all([
      listEvidence(filter.value, { signal: request.signal }),
      matchingEvidenceIds(filter.value, { signal: request.signal }),
    ]);
    if (sequence === loadSequence) {
      page.value = result;
      matchingIds.value = ids;
    }
  } catch (cause) {
    if (sequence === loadSequence) {
      error.value = cause instanceof Error ? cause.message : '证物列表加载失败';
      page.value = null;
      matchingIds.value = [];
    }
  } finally {
    if (sequence === loadSequence) busy.value = false;
  }
}

watch(filter, () => void load(), { deep: true });
onMounted(() => void load());
onBeforeUnmount(() => {
  ++loadSequence;
  ++groupReadSequence;
  loadRequest?.abort();
});

function setFilter<K extends keyof EvidenceFilter>(
  key: K,
  value: EvidenceFilter[K],
) {
  filter.value = { ...filter.value, page: 1, [key]: value };
}

function toggleOne(id: string) {
  if (dialogLoading.value) return;
  const next = new Set(selected.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  selected.value = next;
}

function toggleVisible() {
  if (busy.value || dialogLoading.value) return;
  if (!matchingIds.value.length) {
    notice.value = '当前筛选下没有证物';
    return;
  }
  selected.value = toggleVisibleEvidence(selected.value, matchingIds.value);
}

async function openGroup(item: EvidenceItem, mode: 'view' | 'edit') {
  if (
    busy.value ||
    dialogLoading.value ||
    saving.value ||
    !page.value?.items.some((row) => row.id === item.id)
  )
    return;
  const sequence = ++groupReadSequence;
  const listSequence = loadSequence;
  dialogLoading.value = true;
  error.value = '';
  notice.value = '';
  try {
    const loaded = await getEvidenceGroup(item.groupId);
    if (
      sequence === groupReadSequence &&
      listSequence === loadSequence &&
      page.value?.items.some((row) => row.id === item.id)
    )
      prepareGroup(loaded, mode);
  } catch (cause) {
    if (sequence === groupReadSequence)
      error.value = cause instanceof Error ? cause.message : '证物分组加载失败';
  } finally {
    if (sequence === groupReadSequence) dialogLoading.value = false;
  }
}

function prepareGroup(loaded: EvidenceGroup, mode: 'view' | 'edit') {
  group.value = loaded;
  draft.value = loaded.items.map((row) => ({
    id: row.id,
    displayCode: row.displayCode ?? '',
    shelfLocation: row.shelfLocation ?? '',
    status: row.status,
    manualStatus: false,
  }));
  const remarks = [...new Set(loaded.items.map((row) => row.remark ?? ''))];
  remark.value = remarks.length === 1 ? (remarks[0] ?? '') : '';
  paperDraft.value = loaded.paperCertificates.map((paper) => ({
    id: paper.id,
    status: paper.status,
  }));
  if (!draft.value.length) addDraftRow();
  dialog.value = mode;
}

async function openSourceGroup(kind: EvidenceSourceKind, sourceId: string) {
  const sequence = ++groupReadSequence;
  dialogLoading.value = true;
  error.value = '';
  notice.value = '';
  try {
    const loaded = await getEvidenceSourceGroup(kind, sourceId);
    if (sequence === groupReadSequence) prepareGroup(loaded, 'edit');
  } catch (cause) {
    if (sequence === groupReadSequence)
      error.value = cause instanceof Error ? cause.message : '证物来源加载失败';
  } finally {
    if (sequence === groupReadSequence) dialogLoading.value = false;
  }
}

function closeGroupEditor() {
  ++groupReadSequence;
  dialogLoading.value = false;
  dialog.value = null;
  group.value = null;
  draft.value = [];
  paperDraft.value = [];
  remark.value = '';
  if (!route || !router) return;
  const query = { ...route.query };
  delete query.entrySourceKind;
  delete query.entrySourceId;
  void router.replace({ path: route.path, query });
}

watch(
  () => [route?.query.entrySourceKind, route?.query.entrySourceId] as const,
  ([kind, sourceId]) => {
    ++groupReadSequence;
    dialogLoading.value = false;
    dialog.value = null;
    group.value = null;
    draft.value = [];
    paperDraft.value = [];
    remark.value = '';
    error.value = '';
    notice.value = '';
    if (kind === undefined && sourceId === undefined) return;
    if (
      (kind !== 'CASE' && kind !== 'NOTARY_MATTER') ||
      typeof sourceId !== 'string' ||
      !sourceId.trim()
    ) {
      error.value = '证物来源参数无效';
      return;
    }
    void openSourceGroup(kind as EvidenceSourceKind, sourceId);
  },
  { immediate: true },
);

function addDraftRow() {
  draft.value.push({
    displayCode: '',
    shelfLocation: '',
    status: 'UNDELIVERED',
    manualStatus: false,
  });
}

function fillDraftRow(row: EvidenceDraftRow) {
  if (row.manualStatus || row.status !== 'UNDELIVERED') return;
  if (!row.displayCode.trim() || !row.shelfLocation.trim()) return;
  const old = group.value?.items.find((item) => item.id === row.id);
  if (!old || !old.displayCode || !old.shelfLocation) row.status = 'IN_STOCK';
}

type Attempt = { fingerprint: string; key: string };
let groupAttempt: Attempt | undefined;
let bulkAttempt: Attempt | undefined;

async function saveGroup() {
  if (saving.value || dialog.value !== 'edit' || !group.value) return;
  const editSequence = groupReadSequence;
  saving.value = true;
  error.value = '';
  try {
    const currentGroup = group.value;
    const beforeIds = currentGroup.items.map((item) => item.id);
    const input: SaveEvidenceGroup = {
      expectedGroupVersion: currentGroup.groupVersion,
      rows: draft.value,
      ...(remark.value.trim() ? { remark: remark.value.trim() } : {}),
      paperCertificates: paperDraft.value,
    };
    const fingerprint = JSON.stringify({
      groupId:
        currentGroup.groupId ??
        `${currentGroup.sourceKind}:${currentGroup.sourceId}:${currentGroup.sourceVersion}`,
      input,
    });
    if (groupAttempt?.fingerprint !== fingerprint)
      groupAttempt = { fingerprint, key: globalThis.crypto.randomUUID() };
    let result;
    if (currentGroup.groupId) {
      result = await saveEvidenceGroup(
        currentGroup.groupId,
        input,
        groupAttempt.key,
      );
    } else {
      if (currentGroup.items.length || currentGroup.paperCertificates.length)
        throw new Error('该来源已有记录，但没有可编辑的组身份');
      result = await saveEvidenceSourceGroup(
        currentGroup.sourceKind,
        currentGroup.sourceId,
        {
          expectedGroupVersion: 0,
          expectedSourceVersion: currentGroup.sourceVersion,
          rows: draft.value,
          ...(remark.value.trim() ? { remark: remark.value.trim() } : {}),
        },
        groupAttempt.key,
      );
    }
    if (editSequence !== groupReadSequence) {
      groupAttempt = undefined;
      await load();
      return;
    }
    groupAttempt = undefined;
    notice.value = result.changed ? '证物已保存' : '未做任何修改';
    selected.value = reconcileEvidenceSelection(
      selected.value,
      beforeIds.filter(
        (id) => !result.group.items.some((item) => item.id === id),
      ),
    );
    group.value = result.group;
    closeGroupEditor();
    if (result.changed) {
      await load();
    }
  } catch (cause) {
    if (editSequence === groupReadSequence)
      error.value = cause instanceof Error ? cause.message : '证物保存失败';
  } finally {
    saving.value = false;
  }
}

const bulkConflict = ref(false);

function readBulkRemarks(ids: string[], groups: EvidenceGroup[]) {
  return groups.map((entry, index) => {
    const item = entry.items.find((row) => row.id === ids[index]);
    if (!item) throw new Error('所选证物已不可用，请重新选择。');
    return {
      id: item.id,
      displayCode: item.displayCode || item.name || item.shopName,
      expectedVersion: item.version,
      original: item.remark,
      value: item.remark ?? '',
      edited: false,
    };
  });
}

async function refreshBulkRemarks() {
  if (dialogLoading.value || saving.value) return;
  dialogLoading.value = true;
  try {
    const ids = bulkRemarks.value.map((row) => row.id);
    const groups = await Promise.all(ids.map((id) => getEvidenceItemGroup(id)));
    bulkRemarks.value = readBulkRemarks(ids, groups).map((row, index) => {
      const draft = bulkRemarks.value[index];
      return draft?.edited ? { ...row, value: draft.value, edited: true } : row;
    });
    bulkConflict.value = false;
    error.value = '';
    notice.value = '已刷新原备注，保留了您的修改。请核对后再保存。';
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '证物备注刷新失败';
  } finally {
    dialogLoading.value = false;
  }
}

async function openBulk() {
  if (dialogLoading.value || saving.value) return;
  if (!selected.value.size) {
    notice.value = '请先勾选证物';
    return;
  }
  error.value = '';
  notice.value = '';
  dialogLoading.value = true;
  try {
    const ids = [...selected.value];
    const groups = await Promise.all(ids.map((id) => getEvidenceItemGroup(id)));
    bulkRemarks.value = readBulkRemarks(ids, groups);
    bulkConflict.value = false;
    const papers = new Map<
      string,
      { id: string; number: string | null; selected: boolean }
    >();
    groups.forEach((entry) =>
      entry.paperCertificates.forEach((paper) => {
        papers.set(paper.id, {
          id: paper.id,
          number: paper.number,
          selected: false,
        });
      }),
    );
    bulkPapers.value = [...papers.values()];
    bulkEvidence.value = '';
    bulkPaper.value = '';
    dialog.value = 'bulk';
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '批量对象加载失败';
  } finally {
    dialogLoading.value = false;
  }
}

async function saveBulk() {
  if (saving.value || dialogLoading.value || bulkConflict.value) return;
  const remarks = bulkRemarks.value
    .filter((row) => row.edited)
    .map((row) => ({
      id: row.id,
      expectedVersion: row.expectedVersion,
      remark: row.value.trim() || null,
    }));
  if (!bulkEvidence.value && !bulkPaper.value && !remarks.length) {
    notice.value = '没有要更改的状态或备注';
    return;
  }
  const paperIds = bulkPapers.value
    .filter((paper) => paper.selected)
    .map((paper) => paper.id);
  if (bulkPaper.value && !paperIds.length) {
    notice.value = '请明确勾选要更改的纸质公证书';
    return;
  }
  saving.value = true;
  error.value = '';
  try {
    const input: BulkEvidenceStatus = {
      evidenceIds: [...selected.value],
      paperCertificateIds: paperIds,
      ...(bulkEvidence.value ? { evidenceStatus: bulkEvidence.value } : {}),
      ...(bulkPaper.value ? { paperStatus: bulkPaper.value } : {}),
      ...(remarks.length ? { remarks } : {}),
    };
    const fingerprint = JSON.stringify(input);
    if (bulkAttempt?.fingerprint !== fingerprint)
      bulkAttempt = { fingerprint, key: globalThis.crypto.randomUUID() };
    const result = await bulkEvidenceStatus(input, bulkAttempt.key);
    bulkAttempt = undefined;
    const count =
      result.changedEvidence +
      result.changedPaperCertificates +
      result.changedRemarks;
    notice.value = count
      ? `已更新 ${result.changedEvidence} 件证物状态、${result.changedPaperCertificates} 件纸质证状态、${result.changedRemarks} 条备注`
      : '没有变化';
    if (count) {
      dialog.value = null;
      await load();
    }
  } catch (cause) {
    bulkConflict.value =
      cause instanceof ApiError && cause.code === 'EVIDENCE_VERSION_CONFLICT';
    error.value = cause instanceof Error ? cause.message : '批量更改失败';
  } finally {
    saving.value = false;
  }
}

async function exportSelected() {
  if (!selected.value.size) {
    notice.value = '请先勾选证物';
    return;
  }
  error.value = '';
  const requestedIds = [...selected.value];
  try {
    const result = await exportSelectedEvidence(requestedIds);
    downloadFile(
      new globalThis.Blob([result.csv], { type: 'text/csv;charset=utf-8' }),
      result.filename,
    );
    notice.value = `已导出所选 ${requestedIds.length} 件证物`;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '证物导出失败';
  }
}

function downloadFile(
  blob: InstanceType<typeof globalThis.Blob>,
  filename: string,
) {
  const url = globalThis.URL.createObjectURL(blob);
  try {
    const link = globalThis.document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
  } finally {
    globalThis.URL.revokeObjectURL(url);
  }
}

async function downloadPaperVersion(file: EvidenceElectronicFile) {
  error.value = '';
  try {
    await downloadMaterialVersion(file.materialId, file.contentVersionId);
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '电子公证书下载失败';
  }
}

function paperSummary(item: EvidenceItem, field: 'number' | 'status') {
  const values = item.paperCertificates.map((paper) =>
    field === 'number' ? paper.number || '—' : paperLabels[paper.status],
  );
  return values.length ? values.join(' / ') : '—';
}

function paperIdentity(
  id: string,
  papers: readonly { id: string; number: string | null }[],
): string {
  const paper = papers.find((entry) => entry.id === id);
  const number = paper?.number ?? null;
  if (!number || papers.filter((entry) => entry.number === number).length > 1)
    return `${number || '未编号'} · 记录 ${id}`;
  return number;
}
</script>

<template>
  <main class="page-view business-list-page evidence-page">
    <h1 class="sr-only">证物管理</h1>
    <p v-if="dialogLoading && !dialog" class="message" role="status">
      正在读取所选记录…
    </p>
    <p v-if="error && !dialog" class="message error" role="alert">
      {{ error }}
    </p>
    <p v-if="notice && !dialog" class="message" role="status">{{ notice }}</p>

    <section class="filters" aria-label="证物筛选">
      <div class="operation-actions status-row" aria-label="证物状态筛选">
        <ElButton
          class="action-size--standard"
          native-type="button"
          :class="{ active: !filter.status }"
          @click="setFilter('status', undefined)"
        >
          全部 {{ page?.counts.statuses.ALL ?? '—' }}
        </ElButton>
        <ElButton
          v-for="status in statusKeys"
          :key="status"
          native-type="button"
          :class="{ active: filter.status === status }"
          @click="setFilter('status', status)"
        >
          {{ statusLabels[status] }} {{ page?.counts.statuses[status] ?? '—' }}
        </ElButton>
      </div>
      <div class="filter-grid">
        <label
          >店铺名<input
            :value="filter.shopQuery ?? ''"
            placeholder="搜索店铺名…"
            @input="
              setFilter('shopQuery', ($event.target as HTMLInputElement).value)
            "
        /></label>
        <label
          >办案律师<input
            :value="filter.lawyerQuery ?? ''"
            placeholder="搜索办案律师…"
            @input="
              setFilter(
                'lawyerQuery',
                ($event.target as HTMLInputElement).value,
              )
            "
        /></label>
        <div class="stage-filter" role="group" aria-label="案件进展">
          <span>案件进展</span>
          <ElSelect
            :model-value="filter.stages ?? []"
            multiple
            filterable
            clearable
            collapse-tags
            collapse-tags-tooltip
            :max-collapse-tags="2"
            :fit-input-width="true"
            placeholder="搜索并选择案件进展"
            aria-label="按案件进展筛选"
            popper-class="evidence-stage-options"
            @update:model-value="setFilter('stages', $event)"
          >
            <ElOption
              v-for="stage in stageOptions"
              :key="stage.value"
              :label="stage.label"
              :value="stage.value"
            />
          </ElSelect>
          <small
            >已选 {{ filter.stages?.length ?? 0 }} 项 ·
            {{ page?.counts.allStageCases ?? '—' }} 案</small
          >
        </div>
        <DateRangeFilter
          label="开庭日期"
          start-label="起始日期"
          end-label="结束日期"
          :start="filter.hearFrom ?? ''"
          :end="filter.hearTo ?? ''"
          @update:start="setFilter('hearFrom', $event)"
          @update:end="setFilter('hearTo', $event)"
        />
        <DateRangeFilter
          label="结案日期"
          start-label="起始日期"
          end-label="结束日期"
          :start="filter.closeFrom ?? ''"
          :end="filter.closeTo ?? ''"
          @update:start="setFilter('closeFrom', $event)"
          @update:end="setFilter('closeTo', $event)"
        />
      </div>
    </section>

    <section class="list-card">
      <div class="operation-bar actions">
        <span class="selection-count">已勾选 {{ selected.size }} 件证物</span>
        <div class="operation-actions">
          <ElButton
            native-type="button"
            @click="
              filter = {
                ...filter,
                hearFrom: undefined,
                hearTo: undefined,
                closeFrom: undefined,
                closeTo: undefined,
                page: 1,
              }
            "
            >清除时间</ElButton
          >
          <ElButton
            class="action-size--compact"
            :disabled="!selectedVisibleItem || busy || dialogLoading"
            :title="
              selectedVisibleItem ? '编辑所选证物' : '请在当前页选择一件证物'
            "
            @click="
              selectedVisibleItem && openGroup(selectedVisibleItem, 'edit')
            "
            >编辑</ElButton
          >
          <ElButton
            class="action-size--wide"
            native-type="button"
            :disabled="dialogLoading"
            @click="openBulk"
            >批量更改状态</ElButton
          >
          <ElButton
            class="action-size--standard"
            native-type="button"
            @click="exportSelected"
            >导出清单</ElButton
          >
        </div>
      </div>
      <div class="table-wrap business-list-scroll" tabindex="0">
        <table class="demo-table business-list-table">
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  aria-label="全选或反选当前筛选集合"
                  :checked="allVisibleSelected"
                  :disabled="busy || dialogLoading"
                  @change="toggleVisible"
                />
              </th>
              <th>店铺名</th>
              <th>案件进展</th>
              <th>办案律师</th>
              <th>公证书编号</th>
              <th>公证书状态</th>
              <th>证物编号</th>
              <th>货架号</th>
              <th>证物状态</th>
              <th>备注</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="item in page?.items ?? []"
              :key="item.id"
              class="business-row-link"
              tabindex="0"
              :aria-label="`查看证物 ${item.displayCode ?? item.id}`"
              @click="
                isListRowClick($event) &&
                !dialogLoading &&
                openGroup(item, 'view')
              "
              @keydown.enter.self="!dialogLoading && openGroup(item, 'view')"
            >
              <td>
                <input
                  type="checkbox"
                  :aria-label="`选择证物 ${item.displayCode ?? item.id}`"
                  :disabled="dialogLoading"
                  :checked="selected.has(item.id)"
                  @change="toggleOne(item.id)"
                />
              </td>
              <td>{{ item.shopName || '—' }}</td>
              <td>{{ evidenceStageLabel(item.stage) }}</td>
              <td>{{ item.lawyerName || '—' }}</td>
              <td>{{ paperSummary(item, 'number') }}</td>
              <td>{{ paperSummary(item, 'status') }}</td>
              <td>{{ item.displayCode || '—' }}</td>
              <td>{{ item.shelfLocation || '—' }}</td>
              <td>{{ statusLabels[item.status] }}</td>
              <td>{{ item.remark || '—' }}</td>
            </tr>
            <tr v-if="!busy && page && !page.items.length">
              <td colspan="10">没有匹配的证物，请调整筛选条件。</td>
            </tr>
            <tr v-if="busy">
              <td colspan="10">正在加载证物…</td>
            </tr>
            <tr v-if="!busy && !page && error">
              <td colspan="10">
                列表未加载成功
                <ElButton native-type="button" @click="load">重试</ElButton>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="showPagination" class="operation-bar pager">
        <ElButton
          class="action-size--standard"
          native-type="button"
          :disabled="(filter.page ?? 1) <= 1"
          @click="filter = { ...filter, page: (filter.page ?? 1) - 1 }"
        >
          上一页</ElButton
        ><span>第 {{ filter.page ?? 1 }} 页</span
        ><ElButton
          class="action-size--standard"
          native-type="button"
          :disabled="
            (filter.page ?? 1) * (filter.pageSize ?? 20) >= (page?.total ?? 0)
          "
          @click="filter = { ...filter, page: (filter.page ?? 1) + 1 }"
        >
          下一页
        </ElButton>
      </div>
    </section>

    <div
      v-if="(dialog === 'view' || dialog === 'edit') && group"
      class="overlay"
      role="presentation"
      @click.self="dialog === 'view' && closeGroupEditor()"
    >
      <section
        v-if="dialog === 'view'"
        class="modal"
        role="dialog"
        aria-modal="true"
        aria-label="查看证物与公证书"
      >
        <h2>证物与公证书</h2>
        <div class="modal-body">
          <p v-if="error" class="message error" role="alert">{{ error }}</p>
          <a
            v-if="group.case.id"
            :href="`/cases/${encodeURIComponent(group.case.id)}`"
            >查看关联案件</a
          >
          <p>
            平台：{{ platformLabel(group.case.platform) }} · 店铺名：{{
              group.case.shopName || '—'
            }}
            · 案号：{{ group.case.caseNo || '—' }}
          </p>
          <p>
            案件进展：{{ evidenceStageLabel(group.case.stage) }} · 办案律师：{{
              group.case.lawyerName || '—'
            }}
          </p>
          <h3>证物（{{ group.items.length }}）</h3>
          <ul>
            <li v-for="item in group.items" :key="item.id">
              {{ item.displayCode || '—' }} · {{ item.shelfLocation || '—' }} ·
              {{ statusLabels[item.status] }} · {{ item.remark || '—' }}
              <p>
                名称：{{ item.name || '—' }} · 类型：{{ item.kind || '—' }} ·
                采集日期：{{ item.collectedOn || '—' }} · 保管人：{{
                  item.keeperName || '—'
                }}
              </p>
              <p>来源：{{ provenanceLabel(item.provenance) }}</p>
            </li>
          </ul>
          <p v-if="!group.items.length">该案件暂无证物</p>
          <h3>纸质公证书（{{ group.paperCertificates.length }}）</h3>
          <ul>
            <li v-for="paper in group.paperCertificates" :key="paper.id">
              {{ paperIdentity(paper.id, group.paperCertificates) }} ·
              {{ paperLabels[paper.status] }} · {{ paper.issuedOn || '—' }} ·
              {{ paper.officeName || '—' }}
              <ElButton
                v-for="file in paper.electronicFiles"
                :key="`${file.materialId}:${file.contentVersionId}`"
                native-type="button"
                @click="downloadPaperVersion(file)"
                >下载 {{ file.filename }}</ElButton
              >
            </li>
          </ul>
          <p v-if="!group.paperCertificates.length">暂无纸质公证书</p>
        </div>
        <footer>
          <ElButton native-type="button" @click="dialog = null">关闭</ElButton>
        </footer>
      </section>
      <section
        v-else-if="dialog === 'edit'"
        class="modal"
        role="dialog"
        aria-modal="true"
        aria-label="编辑证物"
      >
        <h2>编辑证物</h2>
        <div class="modal-body">
          <p v-if="error" class="message error" role="alert">{{ error }}</p>
          <p v-if="notice" class="message" role="status">{{ notice }}</p>
          <p>
            {{ group.case.shopName || '—' }} · {{ group.case.caseNo || '—' }} ·
            {{ evidenceStageLabel(group.case.stage) }} ·
            {{ group.case.lawyerName || '—' }}
          </p>
          <label
            >备注<input
              v-model="remark"
              :disabled="saving"
              placeholder="证物备注"
          /></label>
          <h3>纸质公证书</h3>
          <div v-for="paper in paperDraft" :key="paper.id" class="edit-row">
            <span>{{ paperIdentity(paper.id, group.paperCertificates) }}</span
            ><select v-model="paper.status" :disabled="saving">
              <option v-for="status in paperKeys" :key="status" :value="status">
                {{ paperLabels[status] }}
              </option>
            </select>
          </div>
          <h3>证物（{{ draft.length }}）</h3>
          <div
            v-for="(row, index) in draft"
            :key="row.id ?? `new-${index}`"
            class="edit-row"
          >
            <input
              v-model="row.displayCode"
              :disabled="saving"
              aria-label="证物编号"
              placeholder="证物编号"
              @input="fillDraftRow(row)"
            />
            <input
              v-model="row.shelfLocation"
              :disabled="saving"
              aria-label="货架号"
              placeholder="货架号"
              @input="fillDraftRow(row)"
            />
            <select
              v-model="row.status"
              :disabled="saving"
              aria-label="证物状态"
              @change="row.manualStatus = true"
            >
              <option
                v-for="status in statusKeys"
                :key="status"
                :value="status"
              >
                {{ statusLabels[status] }}
              </option>
            </select>
            <ElButton
              native-type="button"
              :aria-label="`移除第 ${index + 1} 行`"
              :disabled="saving"
              @click="draft.splice(index, 1)"
            >
              移除
            </ElButton>
          </div>
          <ElButton native-type="button" :disabled="saving" @click="addDraftRow"
            >+ 添加证物</ElButton
          >
        </div>
        <footer>
          <ElButton
            native-type="button"
            :disabled="saving"
            @click="closeGroupEditor"
            >取消</ElButton
          ><ElButton native-type="button" :disabled="saving" @click="saveGroup">
            保存
          </ElButton>
        </footer>
      </section>
    </div>
    <div v-if="dialog === 'bulk'" class="overlay" role="presentation">
      <section
        class="modal"
        role="dialog"
        aria-modal="true"
        aria-label="批量更改状态"
      >
        <h2>批量更改状态 · {{ selected.size }} 件证物</h2>
        <div class="modal-body">
          <p v-if="error" class="message error" role="alert">{{ error }}</p>
          <p v-if="notice" class="message" role="status">{{ notice }}</p>
          <ElButton
            v-if="bulkConflict"
            native-type="button"
            :disabled="dialogLoading"
            @click="refreshBulkRemarks"
          >
            刷新原备注
          </ElButton>
          <label
            >证物状态<select v-model="bulkEvidence" :disabled="saving">
              <option value="">不修改</option>
              <option
                v-for="status in statusKeys"
                :key="status"
                :value="status"
              >
                {{ statusLabels[status] }}
              </option>
            </select></label
          >
          <label
            >纸质公证书状态<select v-model="bulkPaper" :disabled="saving">
              <option value="">不修改</option>
              <option v-for="status in paperKeys" :key="status" :value="status">
                {{ paperLabels[status] }}
              </option>
            </select></label
          >
          <fieldset v-if="bulkPaper">
            <legend>明确选择要修改的纸质公证书</legend>
            <label v-for="paper in bulkPapers" :key="paper.id"
              ><input
                v-model="paper.selected"
                :disabled="saving"
                type="checkbox"
              />{{ paperIdentity(paper.id, bulkPapers) }}</label
            >
            <p v-if="!bulkPapers.length">所选证物没有关联纸质公证书</p>
          </fieldset>
          <fieldset>
            <legend>所选证物备注</legend>
            <label v-for="row in bulkRemarks" :key="row.id">
              {{ row.displayCode || row.id }}（原备注：{{
                row.original || '无'
              }}）
              <textarea
                v-model="row.value"
                :aria-label="`修改 ${row.displayCode || row.id} 的备注`"
                :disabled="saving"
                maxlength="1000"
                @input="row.edited = true"
              />
            </label>
            <p>清空备注框并保存可清除该条备注。</p>
          </fieldset>
        </div>
        <footer>
          <ElButton
            native-type="button"
            :disabled="saving"
            @click="dialog = null"
            >取消</ElButton
          ><ElButton
            native-type="button"
            :disabled="saving || dialogLoading || bulkConflict"
            @click="saveBulk"
          >
            保存
          </ElButton>
        </footer>
      </section>
    </div>
  </main>
</template>

<style scoped>
.evidence-page {
  display: grid;
  gap: 12px;
  padding: 20px 24px 32px;
  color: var(--color-ink, #0f1011);
}
.page-head,
.page-head__actions,
.pager {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.page-head {
  align-items: flex-start;
}
.page-head__actions {
  justify-content: flex-end;
}
.page-head__actions > span {
  color: var(--color-ink-muted, #5c5e66);
  font-size: 12px;
  white-space: nowrap;
}
h1 {
  margin: 0;
  font-size: 20px;
}
h2 {
  margin: 0;
}
.page-head p {
  margin: 4px 0 0;
  color: var(--color-ink-muted, #5c5e66);
  font-size: 12px;
}
h2 {
  font-size: 18px;
}
h3 {
  font-size: 14px;
}
.filters {
  display: grid;
  gap: 8px;
}
.list-card {
  display: grid;
  gap: 8px;
  min-width: 0;
}
.operation-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 12px;
  min-width: 0;
}
.operation-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 8px;
}
.selection-count {
  margin-right: auto;
  color: var(--color-ink-muted, #5c5e66);
  font-size: 12px;
}
.filter-grid {
  display: grid;
  align-items: end;
  gap: 8px;
}
.status-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-start;
  gap: 6px;
}
.filter-grid {
  grid-template-columns: repeat(5, minmax(0, 1fr));
}
.stage-filter {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 4px;
  min-width: 0;
  color: var(--color-ink-muted, #5c5e66);
  font-size: 12px;
}
.stage-filter small {
  grid-column: 2;
  grid-row: 1;
  justify-self: end;
  font-size: 11px;
}
.stage-filter :deep(.el-select) {
  grid-column: 1 / -1;
  grid-row: 2;
  width: 100%;
}
.filter-grid label,
.modal label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
}
.filter-grid label {
  min-width: 0;
  color: var(--color-ink-muted, #5c5e66);
}
button,
input,
select {
  min-height: var(--app-control-height, 32px);
  border: 1px solid var(--color-hairline-strong, #d2d2d8);
  border-radius: 6px;
  background: #fff;
  color: inherit;
  padding: 4px 8px;
}
.filter-grid input {
  width: 100%;
  min-width: 0;
}
button {
  cursor: pointer;
}
button:hover,
.status-row .active {
  color: var(--color-primary, #5e6ad2);
  border-color: var(--color-primary, #5e6ad2);
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
input[type='checkbox'] {
  min-height: auto;
}
.table-wrap {
  width: 100%;
  overflow-x: auto;
  min-width: 0;
  overscroll-behavior-x: contain;
}
.business-list-table {
  width: 100%;
  min-width: 1200px;
  table-layout: auto;
  border-collapse: collapse;
  white-space: nowrap;
  font-size: 13px;
  line-height: 1.5;
}
.business-list-table th,
.business-list-table td {
  height: 44px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--color-hairline, #e5e5e9);
  text-align: left;
  vertical-align: middle;
}
.business-list-table th {
  background: var(--color-surface-2, #f4f4f6);
  color: var(--color-ink-muted, #5c5e66);
  font-weight: 550;
  font-size: 12px;
  white-space: nowrap;
}
.evidence-row-actions {
  flex-wrap: nowrap;
  gap: 4px;
}
.pager {
  justify-content: flex-end;
  min-height: 48px;
  padding: 8px 12px;
  border-top: 1px solid var(--color-hairline, #e5e5e9);
}
.pager > span {
  color: var(--color-ink-muted, #5c5e66);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.overlay {
  position: fixed;
  inset: 0;
  background: rgba(15, 16, 17, 0.45);
  display: grid;
  place-items: center;
  z-index: 200;
}
.modal {
  display: flex;
  flex-direction: column;
  width: min(900px, 94vw);
  max-height: 90vh;
  overflow: hidden;
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 24px 64px rgba(15, 16, 17, 0.14);
}
.modal > h2 {
  flex: 0 0 auto;
  padding: 20px 24px 14px;
  border-bottom: 1px solid var(--color-hairline, #e5e5e9);
}
.modal-body {
  min-height: 0;
  overflow: auto;
  padding: 16px 24px;
}
.edit-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  align-items: end;
  margin: 8px 0;
}
.edit-row input {
  width: 100%;
  min-width: 0;
}
.modal footer {
  flex: 0 0 auto;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 24px;
  border-top: 1px solid var(--color-hairline, #e5e5e9);
}
.message {
  padding: 8px;
  color: var(--color-info, #2563eb);
}
.message.error {
  color: var(--color-danger, #c4272b);
}
@media (max-width: 900px) {
  .filter-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .edit-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 700px) {
  .evidence-page {
    padding: 16px 12px 24px;
  }
  .page-head {
    flex-direction: column;
    align-items: stretch;
  }
  .page-head__actions {
    justify-content: space-between;
  }
  .status-row {
    flex-wrap: nowrap;
    min-width: 0;
    max-width: 100%;
    overflow-x: auto;
    padding-bottom: 3px;
  }
  .status-row :deep(.el-button) {
    flex: 0 0 auto;
  }
  .filter-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .operation-bar {
    align-items: flex-start;
  }
  .operation-bar.actions {
    flex-direction: column;
  }
  .operation-bar.actions .operation-actions {
    width: 100%;
    justify-content: flex-start;
  }
}
@media (max-width: 420px) {
  .filter-grid,
  .edit-row {
    grid-template-columns: 1fr;
  }
  .stage-filter {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .operation-bar.actions .operation-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .operation-bar.actions :deep(.el-button) {
    min-width: 0;
    width: 100%;
  }
  .modal-body {
    padding: 14px 16px;
  }
  .modal > h2 {
    padding: 16px;
  }
  .modal footer {
    padding: 10px 16px;
  }
}
</style>
