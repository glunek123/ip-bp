<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { listCases, type CaseSummary } from '../api/cases';
import { listCustomers, type CustomerSummary } from '../api/customers';
import { ApiError } from '../api/http';
import { listLeads, type Lead } from '../api/leads';
import {
  listNotaryMatters,
  type NotaryListStage,
  type NotaryMatterListItem,
} from '../api/notary';
import { caseStageLabels } from '../modules/cases/case-workspace-read-model';
import { leadStatusLabels } from '../modules/leads/lead-options';

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();

type SearchResultItem = {
  key: string;
  title: string;
  subtitle: string;
  badge: string;
  to: string;
};

type SearchGroup = {
  id: 'cases' | 'notary' | 'leads' | 'customers';
  label: string;
  total: number;
  items: SearchResultItem[];
  viewAllTo: { path: string; query: Record<string, string> };
};

const notaryStageLabels: Record<NotaryListStage, string> = {
  PENDING_EVIDENCE: '待取证',
  WAITING_UNBOX: '待取件开箱',
  UNBOX_REVIEW: '开箱待审核',
  ISSUANCE_DECISION: '开箱待确认',
  WAITING_CERTIFICATE: '待出证',
  WAITING_RETURN: '待退货',
  ARCHIVED: '已归档',
};

const router = useRouter();
const inputRef = ref<globalThis.HTMLInputElement | null>(null);
const query = ref('');
const loading = ref(false);
const errorMessage = ref('');
const groups = ref<SearchGroup[]>([]);
const activeIndex = ref(0);

let debounceTimer: ReturnType<typeof globalThis.setTimeout> | undefined;
let activeController: globalThis.AbortController | undefined;
let searchGeneration = 0;

const flatItems = computed(() =>
  groups.value.flatMap((group) => group.items),
);

const flatIndexByKey = computed(() => {
  const indexMap = new Map<string, number>();
  let index = 0;
  for (const group of groups.value) {
    for (const item of group.items) {
      indexMap.set(item.key, index);
      index += 1;
    }
  }
  return indexMap;
});

function clearPending(): void {
  if (debounceTimer !== undefined) {
    globalThis.clearTimeout(debounceTimer);
    debounceTimer = undefined;
  }
  activeController?.abort();
  activeController = undefined;
}

function isAbort(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  );
}

function isForbidden(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403;
}

function joinParts(parts: Array<string | null | undefined>): string {
  return parts
    .map((part) => (part ?? '').trim())
    .filter((part) => part.length > 0)
    .join(' · ');
}

function mapCaseItem(item: CaseSummary): SearchResultItem {
  const defendantNames = item.displaySummary.defendants
    .map((entry) => entry.name)
    .join('、');
  return {
    key: `case:${item.id}`,
    title: joinParts([item.businessNo, item.displaySummary.courtCaseNo]),
    subtitle: joinParts([
      item.displaySummary.customerName,
      defendantNames,
      item.displaySummary.source.shopName,
    ]),
    badge: caseStageLabels[item.stage] ?? item.stage,
    to: `/cases/${encodeURIComponent(item.id)}`,
  };
}

function mapNotaryItem(item: NotaryMatterListItem): SearchResultItem {
  return {
    key: `notary:${item.id}`,
    title: joinParts([
      item.businessNo,
      item.certificateSummary?.certificateNo,
    ]),
    subtitle: joinParts([
      item.sourceSummary.customer.name,
      item.sourceSummary.shopName,
      item.notaryOffice.name,
    ]),
    badge: notaryStageLabels[item.stage] ?? item.stage,
    to: `/notary-matters/${encodeURIComponent(item.id)}`,
  };
}

function mapLeadItem(item: Lead): SearchResultItem {
  return {
    key: `lead:${item.id}`,
    title: joinParts([item.businessNo, item.shopName]),
    subtitle: joinParts([
      item.displayNames.customerName,
      item.displayNames.rightsHolderName,
    ]),
    badge: leadStatusLabels[item.status] ?? item.status,
    to: `/leads/${encodeURIComponent(item.id)}`,
  };
}

function mapCustomerItem(item: CustomerSummary): SearchResultItem {
  return {
    key: `customer:${item.id}`,
    title: joinParts([item.name, item.businessId]),
    subtitle: joinParts([item.region, item.customerManagerName]),
    badge: item.profileStatus === 'admitted' ? '已准入' : '草稿',
    to: `/customers/${encodeURIComponent(item.id)}`,
  };
}

async function fetchCasesWithScopeFallback(
  q: string,
  signal: globalThis.AbortSignal,
): Promise<{ view: 'mine' | 'department'; items: CaseSummary[]; total: number }> {
  try {
    const result = await listCases(1, 5, {
      q,
      view: 'department',
      signal,
    });
    return { view: 'department', items: result.items, total: result.total };
  } catch (error) {
    if (!isForbidden(error)) throw error;
    const mine = await listCases(1, 5, { q, view: 'mine', signal });
    return { view: 'mine', items: mine.items, total: mine.total };
  }
}

async function runSearch(rawQuery: string): Promise<void> {
  const q = rawQuery.trim();
  const generation = ++searchGeneration;
  activeController?.abort();

  if (!q) {
    loading.value = false;
    errorMessage.value = '';
    groups.value = [];
    activeIndex.value = 0;
    return;
  }

  const controller = new globalThis.AbortController();
  activeController = controller;
  loading.value = true;
  errorMessage.value = '';

  const [casesRes, notaryRes, leadsRes, customersRes] =
    await Promise.allSettled([
      fetchCasesWithScopeFallback(q, controller.signal),
      listNotaryMatters(1, 5, { signal: controller.signal }, undefined, { q }),
      listLeads(1, 5, { signal: controller.signal }, undefined, 'LIBRARY', q),
      listCustomers(1, 5, { signal: controller.signal }, { q }),
    ]);

  if (generation !== searchGeneration || controller.signal.aborted) return;
  loading.value = false;

  const nextGroups: SearchGroup[] = [];
  let unexpectedFailures = 0;

  if (casesRes.status === 'fulfilled') {
    if (casesRes.value.items.length > 0) {
      nextGroups.push({
        id: 'cases',
        label: '案件',
        total: casesRes.value.total,
        items: casesRes.value.items.map(mapCaseItem),
        viewAllTo: {
          path: '/cases',
          query: { view: casesRes.value.view, q },
        },
      });
    }
  } else if (!isForbidden(casesRes.reason) && !isAbort(casesRes.reason)) {
    unexpectedFailures += 1;
  }

  if (notaryRes.status === 'fulfilled') {
    if (notaryRes.value.items.length > 0) {
      nextGroups.push({
        id: 'notary',
        label: '公证事项',
        total: notaryRes.value.total,
        items: notaryRes.value.items.map(mapNotaryItem),
        viewAllTo: { path: '/notary-matters', query: { q } },
      });
    }
  } else if (!isForbidden(notaryRes.reason) && !isAbort(notaryRes.reason)) {
    unexpectedFailures += 1;
  }

  if (leadsRes.status === 'fulfilled') {
    if (leadsRes.value.items.length > 0) {
      nextGroups.push({
        id: 'leads',
        label: '线索',
        total: leadsRes.value.total,
        items: leadsRes.value.items.map(mapLeadItem),
        viewAllTo: { path: '/leads', query: { q } },
      });
    }
  } else if (!isForbidden(leadsRes.reason) && !isAbort(leadsRes.reason)) {
    unexpectedFailures += 1;
  }

  if (customersRes.status === 'fulfilled') {
    if (customersRes.value.items.length > 0) {
      nextGroups.push({
        id: 'customers',
        label: '客户',
        total: customersRes.value.total,
        items: customersRes.value.items.map(mapCustomerItem),
        viewAllTo: { path: '/customers', query: { q } },
      });
    }
  } else if (
    !isForbidden(customersRes.reason) &&
    !isAbort(customersRes.reason)
  ) {
    unexpectedFailures += 1;
  }

  groups.value = nextGroups;
  activeIndex.value = 0;

  if (unexpectedFailures === 4) {
    errorMessage.value = '搜索服务暂时不可用，请稍后重试。';
  }
}

watch(
  () => props.open,
  async (opened) => {
    if (opened) {
      await nextTick();
      inputRef.value?.focus();
      inputRef.value?.select();
    } else {
      clearPending();
      searchGeneration += 1;
      loading.value = false;
    }
  },
);

watch(query, (next) => {
  clearPending();
  const trimmed = next.trim();
  if (!trimmed) {
    void runSearch('');
    return;
  }
  debounceTimer = globalThis.setTimeout(() => {
    void runSearch(next);
  }, 250);
});

onBeforeUnmount(() => {
  clearPending();
});

function closeDialog(): void {
  emit('close');
}

async function navigateTo(
  target: string | { path: string; query: Record<string, string> },
): Promise<void> {
  closeDialog();
  await router.push(target);
}

function handleKeydown(event: globalThis.KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.preventDefault();
    closeDialog();
    return;
  }
  const items = flatItems.value;
  if (items.length === 0) return;
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    activeIndex.value = (activeIndex.value + 1) % items.length;
    return;
  }
  if (event.key === 'ArrowUp') {
    event.preventDefault();
    activeIndex.value = (activeIndex.value - 1 + items.length) % items.length;
    return;
  }
  if (event.key === 'Enter') {
    const selected = items[activeIndex.value];
    if (selected) {
      event.preventDefault();
      void navigateTo(selected.to);
    }
  }
}
</script>

<template>
  <div
    v-if="open"
    class="global-search-backdrop"
    data-test="global-search-dialog"
    role="dialog"
    aria-modal="true"
    aria-label="全局快速搜索"
    @click.self="closeDialog"
    @keydown="handleKeydown"
  >
    <div class="global-search-modal">
      <div class="global-search-header">
        <input
          ref="inputRef"
          v-model="query"
          type="search"
          class="global-search-input"
          data-test="global-search-input"
          placeholder="搜索案号、业务单号、被告姓名、店铺名、公证书编号或客户名称…"
          aria-label="全局搜索关键词"
        />
        <button
          type="button"
          class="global-search-close"
          data-test="global-search-close"
          @click="closeDialog"
        >
          Esc
        </button>
      </div>

      <div class="global-search-body">
        <p v-if="!query.trim()" class="global-search-hint">
          输入关键词直达案件、公证事项、线索或客户详情；方向键选择，Enter 跳转。
        </p>
        <p
          v-else-if="loading"
          class="global-search-hint"
          data-test="global-search-loading"
        >
          正在搜索…
        </p>
        <p
          v-else-if="errorMessage"
          class="global-search-error"
          role="alert"
          data-test="global-search-error"
        >
          {{ errorMessage }}
        </p>
        <p
          v-else-if="groups.length === 0"
          class="global-search-hint"
          data-test="global-search-empty"
        >
          未找到与「{{ query.trim() }}」匹配的案件、公证、线索或客户。
        </p>

        <div v-else class="global-search-groups">
          <section
            v-for="group in groups"
            :key="group.id"
            class="global-search-group"
            :data-test="`global-search-group-${group.id}`"
          >
            <header class="global-search-group__head">
              <strong>{{ group.label }}</strong>
              <button
                v-if="group.total > group.items.length"
                type="button"
                class="global-search-view-all"
                data-test="global-search-view-all"
                @click="navigateTo(group.viewAllTo)"
              >
                查看全部 {{ group.total }} 条
              </button>
            </header>
            <ul class="global-search-list">
              <li v-for="item in group.items" :key="item.key">
                <button
                  type="button"
                  class="global-search-item"
                  :class="{ active: flatIndexByKey.get(item.key) === activeIndex }"
                  data-test="global-search-item"
                  @mouseenter="
                    activeIndex = flatIndexByKey.get(item.key) ?? 0
                  "
                  @click="navigateTo(item.to)"
                >
                  <span class="global-search-item__main">
                    <strong class="global-search-item__title">{{
                      item.title
                    }}</strong>
                    <small
                      v-if="item.subtitle"
                      class="global-search-item__subtitle"
                      >{{ item.subtitle }}</small
                    >
                  </span>
                  <span class="global-search-item__badge">{{
                    item.badge
                  }}</span>
                </button>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.global-search-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding: min(12vh, 88px) 16px 24px;
  background: rgba(15, 23, 42, 0.42);
}
.global-search-modal {
  width: min(680px, 100%);
  max-height: min(76vh, 640px);
  display: flex;
  flex-direction: column;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 20px 50px rgba(15, 23, 42, 0.24);
  overflow: hidden;
}
.global-search-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  border-bottom: 1px solid #e5e8ef;
}
.global-search-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  font-size: 15px;
  color: #1f2329;
  background: transparent;
}
.global-search-close {
  padding: 3px 8px;
  border: 1px solid #d9dee7;
  border-radius: 6px;
  background: #f8fafc;
  color: #5c6675;
  font-size: 12px;
  cursor: pointer;
}
.global-search-body {
  overflow-y: auto;
  padding: 12px 16px 16px;
}
.global-search-hint {
  margin: 12px 0;
  color: #646a73;
  font-size: 13px;
  text-align: center;
}
.global-search-error {
  margin: 8px 0;
  padding: 8px 12px;
  border-radius: 6px;
  background: #ffece8;
  color: #cb2634;
  font-size: 13px;
}
.global-search-groups {
  display: grid;
  gap: 14px;
}
.global-search-group__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
  font-size: 12px;
  color: #5c6675;
}
.global-search-view-all {
  border: none;
  background: transparent;
  color: #165dff;
  font-size: 12px;
  cursor: pointer;
}
.global-search-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 4px;
}
.global-search-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 10px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: #f8fafc;
  text-align: left;
  cursor: pointer;
}
.global-search-item.active,
.global-search-item:hover {
  border-color: #c2d4ff;
  background: #f2f7ff;
}
.global-search-item__main {
  display: grid;
  gap: 2px;
  min-width: 0;
}
.global-search-item__title {
  font-size: 13px;
  color: #1f2329;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.global-search-item__subtitle {
  font-size: 12px;
  color: #646a73;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.global-search-item__badge {
  flex: none;
  padding: 2px 8px;
  border-radius: 999px;
  background: #e8eef8;
  color: #344054;
  font-size: 11px;
}
</style>
