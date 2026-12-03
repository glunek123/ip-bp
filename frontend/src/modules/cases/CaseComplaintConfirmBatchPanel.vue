<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { ElButton } from 'element-plus/es/components/button/index.mjs';
import { getCase, type CaseDetail, type CaseSummary } from '../../api/cases';
import { ApiError } from '../../api/http';
import CaseComplaintConfirmationPanel from './CaseComplaintConfirmationPanel.vue';
import { summarizeBatchCaseParties } from './case-complaint-batch-helpers';

const props = defineProps<{
  selectedCases: readonly CaseSummary[];
  actorKey: string;
}>();
const emit = defineEmits<{ close: []; changed: [] }>();

type ConfirmBatchEntry = {
  summary: CaseSummary;
  detail: CaseDetail | null;
  loading: boolean;
  error: string;
  readRevision: number;
  done: boolean;
  collapsed: boolean;
};

const entries = ref<ConfirmBatchEntry[]>([]);
let loadGeneration = 0;
let activeController: AbortController | null = null;

function eligibleForConfirm(item: CaseSummary): boolean {
  return (
    item.stage === 'WAITING_COMPLAINT_CONFIRMATION' && item.canConfirmComplaint
  );
}

async function loadAll(): Promise<void> {
  activeController?.abort();
  const controller = new AbortController();
  activeController = controller;
  const generation = ++loadGeneration;
  const unique = [
    ...new Map(props.selectedCases.map((item) => [item.id, item])).values(),
  ].slice(0, 20);

  entries.value = unique.map((summary) => ({
    summary,
    detail: null,
    loading: eligibleForConfirm(summary),
    error: eligibleForConfirm(summary)
      ? ''
      : '当前案件不处于「待确认诉状」阶段或无确认权限',
    readRevision: 0,
    done: false,
    collapsed: false,
  }));

  await Promise.allSettled(
    unique.map(async (summary) => {
      if (!eligibleForConfirm(summary)) return;
      try {
        const detail = await getCase(summary.id, { signal: controller.signal });
        if (generation !== loadGeneration) return;
        entries.value = entries.value.map((entry) =>
          entry.summary.id === summary.id
            ? {
                ...entry,
                detail,
                loading: false,
                error: '',
                done: detail.stage !== 'WAITING_COMPLAINT_CONFIRMATION',
              }
            : entry,
        );
      } catch (reason) {
        if (controller.signal.aborted || generation !== loadGeneration) return;
        const message =
          reason instanceof ApiError && reason.message
            ? reason.message
            : '读取案件详情失败，请重试';
        entries.value = entries.value.map((entry) =>
          entry.summary.id === summary.id
            ? { ...entry, loading: false, error: message }
            : entry,
        );
      }
    }),
  );
}

watch(
  () => [
    props.actorKey,
    props.selectedCases.map((item) => `${item.id}:${item.version}`).join('|'),
  ],
  () => {
    void loadAll();
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  loadGeneration += 1;
  activeController?.abort();
});

async function reloadEntry(caseId: string): Promise<void> {
  const generation = loadGeneration;
  entries.value = entries.value.map((entry) =>
    entry.summary.id === caseId
      ? { ...entry, loading: true, error: '' }
      : entry,
  );
  try {
    const detail = await getCase(caseId, { signal: activeController?.signal });
    if (generation !== loadGeneration) return;
    entries.value = entries.value.map((entry) =>
      entry.summary.id === caseId
        ? {
            ...entry,
            detail,
            loading: false,
            readRevision: entry.readRevision + 1,
            done: detail.stage !== 'WAITING_COMPLAINT_CONFIRMATION',
          }
        : entry,
    );
  } catch (reason) {
    if (generation !== loadGeneration) return;
    const message =
      reason instanceof ApiError && reason.message
        ? reason.message
        : '刷新案件详情失败';
    entries.value = entries.value.map((entry) =>
      entry.summary.id === caseId
        ? { ...entry, loading: false, error: message }
        : entry,
    );
  }
}

function handleEntryChanged(caseId: string): void {
  entries.value = entries.value.map((entry) =>
    entry.summary.id === caseId ? { ...entry, done: true } : entry,
  );
  emit('changed');
}

function toggleCollapsed(caseId: string): void {
  entries.value = entries.value.map((entry) =>
    entry.summary.id === caseId
      ? { ...entry, collapsed: !entry.collapsed }
      : entry,
  );
}

const completedCount = computed(
  () => entries.value.filter((entry) => entry.done).length,
);
const eligibleCount = computed(
  () =>
    entries.value.filter((entry) => eligibleForConfirm(entry.summary)).length,
);
</script>

<template>
  <section
    class="demo-card demo-card--pad complaint-confirm-batch-panel"
    aria-label="批量确认诉状"
    data-test="complaint-confirm-batch-panel"
  >
    <div class="batch-panel-head">
      <div>
        <h2 class="form-section-title">批量确认诉状（单列集中办理）</h2>
        <p class="field-help">
          共 {{ entries.length }} 件案件（可确认 {{ eligibleCount }} 件，已完成
          {{ completedCount }} 件），可在下方同一列中依次填写并提交确认。
        </p>
      </div>
      <div class="batch-panel-head__actions">
        <ElButton
          data-test="close-complaint-confirm-batch"
          @click="emit('close')"
          >关闭批量确认</ElButton
        >
      </div>
    </div>

    <p v-if="entries.length === 0" class="field-help">
      当前列表中暂无可确认诉状的案件。
    </p>

    <div v-else class="batch-vertical-column">
      <article
        v-for="entry in entries"
        :key="entry.summary.id"
        class="demo-card demo-card--pad batch-column-item"
        :data-test="`confirm-batch-card-${entry.summary.id}`"
      >
        <div class="batch-column-item__head">
          <div class="batch-column-item__title">
            <strong>{{ entry.summary.businessNo }}</strong>
            <span class="field-help">{{
              summarizeBatchCaseParties(entry.summary)
            }}</span>
          </div>
          <div class="batch-column-item__actions">
            <span class="pill">
              {{
                entry.done
                  ? '已确认'
                  : entry.loading
                    ? '加载中'
                    : entry.error
                      ? '不可办理'
                      : '待确认'
              }}
            </span>
            <ElButton
              v-if="entry.detail"
              size="small"
              text
              @click="toggleCollapsed(entry.summary.id)"
              >{{ entry.collapsed ? '展开卡片' : '收起卡片' }}</ElButton
            >
          </div>
        </div>

        <p v-if="entry.loading" class="field-help">正在读取案件详情...</p>
        <div v-else-if="entry.error" class="batch-column-item__error">
          <p role="alert" class="submit-error">{{ entry.error }}</p>
          <ElButton
            v-if="eligibleForConfirm(entry.summary)"
            size="small"
            @click="reloadEntry(entry.summary.id)"
            >重新读取</ElButton
          >
        </div>
        <div v-else-if="entry.detail && !entry.collapsed">
          <CaseComplaintConfirmationPanel
            :item="entry.detail"
            :read-revision="entry.readRevision"
            @changed="handleEntryChanged(entry.summary.id)"
            @refresh="reloadEntry(entry.summary.id)"
          />
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
.complaint-confirm-batch-panel {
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
.batch-vertical-column {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.batch-column-item {
  display: grid;
  gap: 12px;
}
.batch-column-item__head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.batch-column-item__title {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  align-items: center;
}
.batch-column-item__actions {
  display: flex;
  gap: 8px;
  align-items: center;
}
.batch-column-item__error {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
}
</style>
