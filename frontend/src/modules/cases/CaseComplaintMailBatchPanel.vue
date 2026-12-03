<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { ElButton } from 'element-plus/es/components/button/index.mjs';
import {
  getCase,
  todayShanghai,
  type CaseDetail,
  type CaseSummary,
} from '../../api/cases';
import { ApiError } from '../../api/http';
import CaseComplaintMailingPanel from './CaseComplaintMailingPanel.vue';
import { summarizeBatchCaseParties } from './case-complaint-batch-helpers';

const props = defineProps<{
  selectedCases: readonly CaseSummary[];
  actorKey: string;
}>();
const emit = defineEmits<{ close: []; changed: [] }>();

type MailBatchEntry = {
  summary: CaseSummary;
  detail: CaseDetail | null;
  loading: boolean;
  error: string;
  done: boolean;
  collapsed: boolean;
  defaultsRevision: number;
};

const batchMailedAt = ref(todayShanghai());
const batchRemark = ref('');
const appliedDefaults = ref({
  mailedAt: todayShanghai(),
  remark: '',
});
const entries = ref<MailBatchEntry[]>([]);
const filteredOutCount = ref(0);
let loadGeneration = 0;
let activeController: AbortController | null = null;

function eligibleForMail(item: CaseSummary): boolean {
  return item.stage === 'WAITING_COMPLAINT_STAMP' && item.canMailComplaint;
}

async function loadAll(): Promise<void> {
  activeController?.abort();
  const controller = new AbortController();
  activeController = controller;
  const generation = ++loadGeneration;
  const unique = [
    ...new Map(props.selectedCases.map((item) => [item.id, item])).values(),
  ].slice(0, 20);
  const eligible = unique.filter((summary) => eligibleForMail(summary));
  filteredOutCount.value = unique.length - eligible.length;

  entries.value = eligible.map((summary) => ({
    summary,
    detail: null,
    loading: true,
    error: '',
    done: false,
    collapsed: false,
    defaultsRevision: 0,
  }));

  await Promise.allSettled(
    eligible.map(async (summary) => {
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
                done:
                  detail.stage !== 'WAITING_COMPLAINT_STAMP' ||
                  detail.complaintMailing !== null,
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
            done:
              detail.stage !== 'WAITING_COMPLAINT_STAMP' ||
              detail.complaintMailing !== null,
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

function applyBatchDefaults(): void {
  appliedDefaults.value = {
    mailedAt: batchMailedAt.value || todayShanghai(),
    remark: batchRemark.value,
  };
  entries.value = entries.value.map((entry) =>
    entry.done
      ? entry
      : { ...entry, defaultsRevision: entry.defaultsRevision + 1 },
  );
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
</script>

<template>
  <section
    class="demo-card demo-card--pad complaint-mail-batch-panel"
    aria-label="批量登记邮寄"
    data-test="complaint-mail-batch-panel"
  >
    <div class="batch-panel-head">
      <div>
        <h2 class="form-section-title">批量登记邮寄（单列集中办理）</h2>
        <p class="field-help">
          共 {{ entries.length }} 件待邮寄案件，已完成 {{ completedCount }} 件{{
            filteredOutCount > 0
              ? `（已自动过滤 ${filteredOutCount} 件非待邮寄案件）`
              : ''
          }}，可在下方同一列中集中填写并提交邮寄记录。
        </p>
      </div>
      <div class="batch-panel-head__actions">
        <ElButton data-test="close-complaint-mail-batch" @click="emit('close')"
          >关闭批量邮寄</ElButton
        >
      </div>
    </div>

    <div class="demo-card demo-card--pad batch-defaults-bar">
      <div class="demo-form-grid">
        <label
          >本批邮寄日期
          <input
            v-model="batchMailedAt"
            type="date"
            class="text-input"
            :max="todayShanghai()"
            data-test="batch-mail-date"
          />
        </label>
        <label
          >本批邮寄备注
          <input
            v-model="batchRemark"
            class="text-input"
            maxlength="1000"
            data-test="batch-mail-remark"
          />
        </label>
      </div>
      <div>
        <ElButton
          size="small"
          data-test="apply-batch-mail-defaults"
          @click="applyBatchDefaults"
          >应用到所有待登记案件</ElButton
        >
      </div>
    </div>

    <p v-if="entries.length === 0" class="field-help">
      所选案件中暂无处于「待邮寄」阶段的可办理案件。
    </p>

    <div v-else class="batch-vertical-column">
      <article
        v-for="entry in entries"
        :key="`${entry.summary.id}:${entry.defaultsRevision}`"
        class="demo-card demo-card--pad batch-column-item"
        :data-test="`mail-batch-card-${entry.summary.id}`"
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
                  ? '已登记'
                  : entry.loading
                    ? '加载中'
                    : entry.error
                      ? '不可办理'
                      : '待登记'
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
            v-if="eligibleForMail(entry.summary)"
            size="small"
            @click="reloadEntry(entry.summary.id)"
            >重新读取</ElButton
          >
        </div>
        <div v-else-if="entry.detail && !entry.collapsed">
          <CaseComplaintMailingPanel
            :item="entry.detail"
            :batch-defaults="appliedDefaults"
            @changed="handleEntryChanged(entry.summary.id)"
            @refresh="reloadEntry(entry.summary.id)"
          />
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
.complaint-mail-batch-panel {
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
.batch-defaults-bar {
  display: grid;
  gap: 10px;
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
