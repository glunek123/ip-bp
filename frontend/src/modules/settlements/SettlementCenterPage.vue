<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import {
  cancelSettlementBill,
  createSettlementBill,
  getSettlementBill,
  getSettlementContext,
  listSettlementBills,
  listSettlementLaunches,
  withdrawSettlementLaunch,
  type CenterLaunch,
  type Page,
  type SettlementBill,
  type SettlementBillDetail,
  type SettlementSide,
  type SettlementCapabilities,
  type SettlementLaunchPage,
} from '../../api/settlements';
import { useAuthStore } from '../../stores/auth';
import FeeCenterPanel from './FeeCenterPanel.vue';
import LitigationRefundPanel from './LitigationRefundPanel.vue';
import { isListRowClick } from '../../app/list-row-navigation';
import { ElButton } from 'element-plus/es/components/button/index.mjs';
import { ElInput } from 'element-plus/es/components/input/index.mjs';
import {
  ElSelect,
  ElOption,
} from 'element-plus/es/components/select/index.mjs';
import { ElCheckbox } from 'element-plus/es/components/checkbox/index.mjs';
import { ApiError } from '../../api/http';
import SettlementActualRegisterDialog from './SettlementActualRegisterDialog.vue';
import { previewSettlementBillNumber } from '../../api/settlements';
import {
  loadFinancialPending,
  storeFinancialPending,
  clearFinancialPending,
  isPendingBill,
  isPendingCancel,
} from './financial-pending';

const tab = ref<'CUSTOMER' | 'LAWYER' | 'FEES' | 'REFUNDS'>('CUSTOMER');
const route = useRoute();
const router = useRouter();
watch(tab, (value) => {
  const query = { ...route.query };
  if (value === 'REFUNDS') query.tab = 'refunds';
  else delete query.tab;
  void router.replace({ query });
});
watch(
  () => route.query.tab,
  (value) => {
    if (value === 'refunds') {
      if (
        hasPendingFinancialRecovery() ||
        unknownBill.value ||
        unknownCancel.value
      ) {
        refundRouteBlocked.value = true;
        tab.value = 'CUSTOMER';
      } else {
        refundRouteBlocked.value = false;
        tab.value = 'REFUNDS';
      }
    } else if (tab.value === 'REFUNDS') tab.value = 'CUSTOMER';
  },
);
const billCreateFormId = useId();
const billFilterFormId = useId();
const auth = useAuthStore();
const identity = computed(
  () =>
    `${auth.session?.user.id ?? ''}:${auth.session?.department?.id ?? ''}:${auth.session?.authorizationRevision ?? ''}`,
);
const pendingScope = computed(
  () =>
    `${auth.session?.user.id ?? ''}:${auth.session?.department?.id ?? ''}:center`,
);
const refundRouteBlocked = ref(false);
function hasPendingFinancialRecovery(): boolean {
  try {
    return (
      loadFinancialPending(pendingScope.value, 'bill', isPendingBill) !==
        null ||
      loadFinancialPending(pendingScope.value, 'cancel', isPendingCancel) !==
        null
    );
  } catch {
    return true;
  }
}
if (route.query.tab === 'refunds') {
  if (hasPendingFinancialRecovery()) refundRouteBlocked.value = true;
  else tab.value = 'REFUNDS';
}
let detailRevision = 0;
const capabilities = ref<SettlementCapabilities | null>(null);
const actualOpen = ref(false);
const actualSide = ref<'CUSTOMER' | 'LAWYER'>('CUSTOMER');
let revision = 0;
let request: AbortController | null = null;
const loading = ref(false);
const saving = ref(false);
const error = ref('');
const notice = ref('');
const page = ref(1);
const billPage = ref(1);
const from = ref('');
const to = ref('');
const billQuery = ref('');
const billHistory = ref('');
const matchingIds = ref<string[]>([]);
const summary = ref<SettlementLaunchPage['summary'] | null>(null);
const billPreview = ref('');
let previewRevision = 0;
const launches = ref<Page<CenterLaunch>>({
  items: [],
  total: 0,
  page: 1,
  pageSize: 100,
});
const bills = ref<Page<SettlementBill>>({
  items: [],
  total: 0,
  page: 1,
  pageSize: 100,
});
const selected = ref(new Set<string>());
const keyword = ref('');
const stage = ref('');
const billState = ref('');
const billDate = ref(today());
const billNote = ref('');
const detail = ref<SettlementBillDetail | null>(null);
const cancelReason = ref('');
let pendingBill: Parameters<typeof createSettlementBill>[0] | null = null;
let pendingCancel: {
  id: string;
  body: Parameters<typeof cancelSettlementBill>[1];
} | null = null;
const unknownBill = ref(false);
const unknownCancel = ref(false);
function rejected(cause: unknown): boolean {
  return (
    cause instanceof ApiError &&
    [400, 401, 403, 404, 409, 413, 415, 422].includes(cause.status)
  );
}

function today(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const part = (key: string) =>
    parts.find((value) => value.type === key)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}
function message(cause: unknown): string {
  return cause instanceof ApiError ? cause.message : '操作失败，请稍后重试';
}
const side = computed<SettlementSide>(() =>
  tab.value === 'LAWYER' ? 'LAWYER' : 'CUSTOMER',
);
const visible = computed(() => launches.value.items);
const allSelected = computed(
  () =>
    matchingIds.value.length > 0 &&
    matchingIds.value.every((id) => selected.value.has(id)),
);
const selectedCount = computed(() => selected.value.size);
const pageCount = computed(() =>
  Math.max(1, Math.ceil(launches.value.total / launches.value.pageSize)),
);
const billPageCount = computed(() =>
  Math.max(1, Math.ceil(bills.value.total / bills.value.pageSize)),
);
const showLaunchPagination = computed(
  () => page.value > 1 || launches.value.total > launches.value.pageSize,
);
const showBillPagination = computed(
  () => billPage.value > 1 || bills.value.total > bills.value.pageSize,
);
function applyFilter(): void {
  if (page.value !== 1) page.value = 1;
  else void load();
}
async function updatePreview(): Promise<void> {
  const current = ++previewRevision;
  billPreview.value = '';
  if (!capabilities.value?.billCreate || !billDate.value) return;
  try {
    const value = await previewSettlementBillNumber(billDate.value);
    if (current === previewRevision) billPreview.value = value;
  } catch {
    if (current === previewRevision) billPreview.value = '';
  }
}
watch(billDate, updatePreview);

async function load(): Promise<void> {
  if (tab.value === 'FEES' || !capabilities.value?.read) return;
  const expected = ++revision;
  request?.abort();
  request = new AbortController();
  loading.value = true;
  error.value = '';
  try {
    const [nextLaunches, nextBills] = await Promise.all([
      listSettlementLaunches(
        side.value,
        page.value,
        {
          signal: request.signal,
        },
        {
          keyword: keyword.value,
          stage: stage.value,
          billed: billState.value,
          from: from.value,
          to: to.value,
        },
      ),
      listSettlementBills(
        side.value,
        billPage.value,
        { signal: request.signal },
        { keyword: billQuery.value, billState: billHistory.value },
      ),
    ]);
    if (expected !== revision) return;
    launches.value = nextLaunches;
    matchingIds.value = nextLaunches.matchingIds;
    summary.value = nextLaunches.summary;
    bills.value = nextBills;
    await updatePreview();
  } catch (cause) {
    if (expected === revision) error.value = message(cause);
  } finally {
    if (expected === revision) loading.value = false;
  }
}
async function initialize(): Promise<void> {
  const expected = ++revision;
  request?.abort();
  request = new AbortController();
  capabilities.value = null;
  selected.value = new Set();
  detail.value = null;
  pendingBill = null;
  pendingCancel = null;
  unknownBill.value = false;
  unknownCancel.value = false;
  summary.value = null;
  matchingIds.value = [];
  billPreview.value = '';
  notice.value = '';
  saving.value = false;
  launches.value = { items: [], total: 0, page: 1, pageSize: 100 };
  bills.value = { items: [], total: 0, page: 1, pageSize: 100 };
  error.value = '';
  try {
    const next = await getSettlementContext({ signal: request.signal });
    if (expected !== revision) return;
    capabilities.value = next;
    if (!next.read && next.feeRead && tab.value !== 'REFUNDS')
      tab.value = 'FEES';
    if (next.read && !next.feeRead && tab.value === 'FEES')
      tab.value = 'CUSTOMER';
    if (!next.read && !next.feeRead)
      error.value = '当前账号未获结算与费用中心读取权限';
    pendingBill = loadFinancialPending(
      pendingScope.value,
      'bill',
      isPendingBill,
    );
    pendingCancel = loadFinancialPending(
      pendingScope.value,
      'cancel',
      isPendingCancel,
    );
    unknownBill.value = pendingBill !== null;
    unknownCancel.value = pendingCancel !== null;
    if (tab.value === 'REFUNDS' && (unknownBill.value || unknownCancel.value)) {
      refundRouteBlocked.value = true;
      tab.value = 'CUSTOMER';
    }
    if (pendingBill && next.read) {
      tab.value = pendingBill.side;
      selected.value = new Set(pendingBill.launchIds);
      billDate.value = pendingBill.billDate;
      billNote.value = pendingBill.note ?? '';
    }
    await load();
    if (pendingCancel && next.read) {
      const originalIdentity = identity.value;
      const value = await getSettlementBill(pendingCancel.id);
      if (originalIdentity === identity.value) {
        detail.value = value;
        cancelReason.value = pendingCancel.body.reason ?? '';
      }
    }
  } catch (cause) {
    if (expected === revision) error.value = message(cause);
  }
}
watch(tab, () => {
  page.value = 1;
  selected.value = new Set(
    pendingBill?.side === side.value ? pendingBill.launchIds : [],
  );
  detail.value = null;
  billPage.value = 1;
  void load();
});
watch(page, () => {
  void load();
});
watch(billPage, () => {
  void load();
});
watch(identity, initialize, { immediate: true });
onBeforeUnmount(() => {
  revision += 1;
  request?.abort();
});
function toggle(id: string): void {
  const next = new Set(selected.value);
  if (unknownBill.value) return;
  if (next.has(id)) next.delete(id);
  else next.add(id);
  selected.value = next;
}
function toggleAll(): void {
  const next = new Set(selected.value);
  if (unknownBill.value) return;
  if (allSelected.value) for (const id of matchingIds.value) next.delete(id);
  else for (const id of matchingIds.value) next.add(id);
  selected.value = next;
}
const billConfirmArmed = ref(false);
/** 撤回结算发起：先点「撤回」进入确认态，填写原因后提交。 */
const withdrawTarget = ref<CenterLaunch | null>(null);
const withdrawReason = ref('');
/** 幂等键在确认态打开时生成一次，重试复用同一把键。 */
const withdrawIdempotencyKey = ref('');
const withdrawing = ref(false);
const withdrawNotice = ref('');
const withdrawError = ref('');

function requestWithdraw(row: CenterLaunch): void {
  withdrawTarget.value = row;
  withdrawReason.value = '';
  withdrawNotice.value = '';
  withdrawError.value = '';
  withdrawIdempotencyKey.value = globalThis.crypto.randomUUID();
}

function cancelWithdraw(): void {
  withdrawTarget.value = null;
  withdrawReason.value = '';
  withdrawIdempotencyKey.value = '';
}

async function submitWithdraw(): Promise<void> {
  const row = withdrawTarget.value;
  if (row === null || withdrawing.value) return;
  const reason = withdrawReason.value.trim();
  if (reason.length === 0) {
    withdrawError.value = '请填写撤回原因。';
    return;
  }
  withdrawing.value = true;
  withdrawError.value = '';
  try {
    const result = await withdrawSettlementLaunch(row.id, {
      reason,
      idempotencyKey: withdrawIdempotencyKey.value,
    });
    withdrawNotice.value = result.actualFactNotice
      ? `已撤回 ${row.businessNo} 第${row.nth}次 ${result.amount} 元；该侧已登记实际收付，请与财务核对。`
      : `已撤回 ${row.businessNo} 第${row.nth}次 ${result.amount} 元。`;
    withdrawTarget.value = null;
    withdrawReason.value = '';
    await load();
  } catch (error) {
    withdrawError.value =
      error instanceof ApiError
        ? error.message
        : '撤回结算发起失败，请稍后重试。';
  } finally {
    withdrawing.value = false;
  }
}
const billSelectedTotal = computed(() => {
  const cents = visible.value
    .filter((row) => selected.value.has(row.id))
    .reduce((sum, row) => sum + Math.round(Number(row.amount) * 100), 0);
  return (cents / 100).toFixed(2);
});
watch([selected, billDate, billNote], () => {
  billConfirmArmed.value = false;
});
function requestBill(): void {
  if (
    saving.value ||
    unknownCancel.value ||
    (pendingBill === null && selected.value.size === 0) ||
    !capabilities.value?.billCreate ||
    (!billDate.value && pendingBill === null)
  )
    return;
  if (!billConfirmArmed.value) {
    billConfirmArmed.value = true;
    return;
  }
  billConfirmArmed.value = false;
  void createBill();
}
async function createBill(): Promise<void> {
  if (
    saving.value ||
    unknownCancel.value ||
    (pendingBill === null && selected.value.size === 0) ||
    !capabilities.value?.billCreate
  )
    return;
  saving.value = true;
  error.value = '';
  notice.value = '';
  pendingBill ??= {
    side: side.value,
    billDate: billDate.value,
    launchIds: [...selected.value],
    note: billNote.value,
    idempotencyKey: globalThis.crypto.randomUUID(),
  };
  const originalIdentity = identity.value;
  const scope = pendingScope.value;
  let submitted = false;
  try {
    storeFinancialPending(scope, 'bill', pendingBill);
    submitted = true;
    const original = pendingBill;
    const result = await createSettlementBill(original);
    if (originalIdentity !== identity.value) return;
    notice.value = `账单 ${result.billNo} 已创建，合计 ${result.amount} 元`;
    clearFinancialPending(scope, 'bill', original);
    pendingBill = null;
    unknownBill.value = false;
    selected.value = new Set();
    billNote.value = '';
    await load();
  } catch (cause) {
    if (originalIdentity !== identity.value) return;
    if (rejected(cause) && pendingBill)
      clearFinancialPending(scope, 'bill', pendingBill);
    if (rejected(cause) || !submitted) pendingBill = null;
    unknownBill.value = pendingBill !== null;
    error.value = message(cause);
  } finally {
    if (originalIdentity === identity.value) saving.value = false;
  }
}
async function viewBill(id: string): Promise<void> {
  if (unknownCancel.value) return;
  error.value = '';
  detail.value = null;
  const current = ++detailRevision;
  try {
    const originalIdentity = identity.value;
    const result = await getSettlementBill(id);
    if (originalIdentity === identity.value && current === detailRevision)
      detail.value = result;
  } catch (cause) {
    error.value = message(cause);
  }
}
function openBillRow(
  event: InstanceType<typeof globalThis.MouseEvent>,
  bill: SettlementBill,
): void {
  if (!isListRowClick(event)) return;
  void viewBill(bill.id);
}
function openBillFromKeyboard(
  event: InstanceType<typeof globalThis.KeyboardEvent>,
  bill: SettlementBill,
): void {
  if (event.target !== event.currentTarget) return;
  void viewBill(bill.id);
}
async function cancelBill(): Promise<void> {
  if (
    detail.value === null ||
    saving.value ||
    unknownBill.value ||
    !capabilities.value?.billCancel
  )
    return;
  if (
    pendingCancel === null &&
    !globalThis.confirm(
      `确认撤销账单 ${detail.value.billNo}？明细将退回未入单。`,
    )
  )
    return;
  saving.value = true;
  error.value = '';
  pendingCancel ??= {
    id: detail.value.id,
    body: {
      reason: cancelReason.value,
      idempotencyKey: globalThis.crypto.randomUUID(),
    },
  };
  const originalIdentity = identity.value;
  const scope = pendingScope.value;
  let submitted = false;
  try {
    storeFinancialPending(scope, 'cancel', pendingCancel);
    submitted = true;
    const original = pendingCancel;
    const result = await cancelSettlementBill(original.id, original.body);
    if (originalIdentity !== identity.value) return;
    notice.value = `账单 ${result.billNo} 已撤销，来源明细可重新选择`;
    clearFinancialPending(scope, 'cancel', original);
    pendingCancel = null;
    unknownCancel.value = false;
    cancelReason.value = '';
    detail.value = null;
    await load();
  } catch (cause) {
    if (originalIdentity !== identity.value) return;
    if (rejected(cause) && pendingCancel)
      clearFinancialPending(scope, 'cancel', pendingCancel);
    if (rejected(cause) || !submitted) pendingCancel = null;
    unknownCancel.value = pendingCancel !== null;
    error.value = message(cause);
  } finally {
    if (originalIdentity === identity.value) saving.value = false;
  }
}
</script>

<template>
  <main class="settlement-center">
    <h1 class="sr-only">结算中心</h1>
    <div
      role="tablist"
      aria-label="结算中心页签"
      class="operation-bar settlement-center__tabs"
    >
      <ElButton
        role="tab"
        class="action-size--standard"
        :disabled="!capabilities?.read || unknownBill || unknownCancel"
        :aria-selected="tab === 'CUSTOMER'"
        @click="tab = 'CUSTOMER'"
      >
        客户结算
      </ElButton>
      <ElButton
        role="tab"
        class="action-size--standard"
        :disabled="!capabilities?.read || unknownBill || unknownCancel"
        :aria-selected="tab === 'LAWYER'"
        @click="tab = 'LAWYER'"
      >
        律师结算
      </ElButton>
      <ElButton
        role="tab"
        class="action-size--wide"
        :disabled="!capabilities?.feeRead || unknownBill || unknownCancel"
        :aria-selected="tab === 'FEES'"
        @click="tab = 'FEES'"
      >
        费用中心
      </ElButton>
      <ElButton
        role="tab"
        class="action-size--wide"
        :disabled="unknownBill || unknownCancel"
        :aria-selected="tab === 'REFUNDS'"
        @click="tab = 'REFUNDS'"
      >
        诉讼退费
      </ElButton>
    </div>
    <div
      v-if="(tab === 'CUSTOMER' || tab === 'LAWYER') && capabilities?.read"
      class="settlement-center__actual"
    >
      <ElButton
        class="action-size--wide"
        data-test="open-actual-register"
        @click="
          actualSide = tab === 'LAWYER' ? 'LAWYER' : 'CUSTOMER';
          actualOpen = true;
        "
      >
        {{ tab === 'LAWYER' ? '登记律师开票' : '登记实际回款' }}
      </ElButton>
    </div>
    <SettlementActualRegisterDialog
      :side="actualSide"
      :open="actualOpen"
      @close="actualOpen = false"
      @registered="load"
    />
    <template v-if="tab === 'REFUNDS'">
      <LitigationRefundPanel />
    </template>
    <template v-else>
      <p v-if="!capabilities && !error">正在读取结算中心权限…</p>
      <p v-else-if="!capabilities" role="alert">{{ error }}</p>
      <FeeCenterPanel
        v-else-if="tab === 'FEES' && capabilities?.feeRead"
        :can-create="capabilities?.feeCreate ?? false"
        :can-update="capabilities?.feeUpdate ?? false"
        :can-launch="capabilities?.feeLaunch ?? false"
        :can-delete="capabilities?.feeDelete ?? false"
      />
      <template v-else-if="capabilities?.read">
        <p v-if="error" role="alert" class="settlement-center__message">
          {{ error }}
          <ElButton class="action-size--standard" @click="load">刷新</ElButton>
        </p>
        <p v-if="notice" role="status">{{ notice }}</p>
        <p
          v-if="refundRouteBlocked"
          role="alert"
          class="settlement-center__message"
        >
          有尚未确认的原结算请求。请先查询并恢复该请求，再进入诉讼退费。
        </p>
        <section class="settlement-center__detail">
          <h2>{{ tab === 'CUSTOMER' ? '客户' : '律师' }}结算明细</h2>
          <dl v-if="summary" class="kpis">
            <div>
              <dt>发起金额</dt>
              <dd class="money">{{ summary.launchedAmount }} 元</dd>
            </div>
            <div>
              <dt>已入单金额</dt>
              <dd class="money">{{ summary.billedAmount }} 元</dd>
            </div>
            <div>
              <dt>未入单金额</dt>
              <dd class="money">
                {{ summary.unbilledAmount }} 元 · {{ summary.unbilledCount }} 条
              </dd>
            </div>
            <div>
              <dt>{{ side === 'CUSTOMER' ? '已开票金额' : '已开票待付' }}</dt>
              <dd class="money">
                {{ summary.invoiceAmount ?? '待财务回填'
                }}<span v-if="summary.invoiceAmount !== null"> 元</span>
              </dd>
            </div>
            <div>
              <dt>{{ side === 'CUSTOMER' ? '实际回款' : '实际打款' }}</dt>
              <dd class="money">
                {{
                  (side === 'CUSTOMER'
                    ? summary.receivedAmount
                    : summary.paidAmount) ?? '待财务回填'
                }}<span
                  v-if="
                    (side === 'CUSTOMER'
                      ? summary.receivedAmount
                      : summary.paidAmount) !== null
                  "
                >
                  元</span
                >
              </dd>
            </div>
            <div>
              <dt>{{ side === 'CUSTOMER' ? '合作客户' : '合作律师' }}</dt>
              <dd>
                {{ summary.cooperatingPayeeCount }}
                {{ side === 'CUSTOMER' ? '家' : '位'
                }}<span v-if="side === 'LAWYER'">
                  · {{ summary.knownLawFirmCount }} 家已知律所</span
                >
              </dd>
            </div>
          </dl>

          <form
            v-if="capabilities.billCreate"
            :id="billCreateFormId"
            class="settlement-center__bill-create"
            @submit.prevent="requestBill"
          >
            <label
              >案件阶段
              <ElSelect
                v-model="stage"
                data-test="settlement-stage"
                @change="applyFilter"
              >
                <ElOption value="" label="全部阶段" />
                <ElOption value="WAITING_ARCHIVE" label="待归档" />
                <ElOption value="ARCHIVED" label="已归档" />
              </ElSelect>
            </label>
            <label
              >账单日期
              <ElInput
                v-model="billDate"
                type="date"
                required
                :disabled="unknownBill"
              />
            </label>
          </form>
          <div class="operation-bar settlement-center__list-toolbar">
            <span class="settlement-center__selection">
              明细 {{ launches.total }} 条 · 已选
              {{ selectedCount }} 条。勾选会在切换筛选时保留。
            </span>
            <div class="operation-actions settlement-center__filter-actions">
              <ElButton
                v-if="capabilities.billCreate"
                :form="billCreateFormId"
                native-type="submit"
                class="action-size--standard"
                title="合并所选结算明细生成账单"
                :disabled="saving || selectedCount === 0"
              >
                生成账单
              </ElButton>
            </div>
          </div>
          <div
            v-if="billConfirmArmed"
            class="settlement-center__note"
            data-test="bill-confirm"
            role="status"
          >
            将把已选 {{ selectedCount }} 条明细合并为一张账单：账单日期
            {{ billDate }}，合计
            {{ billSelectedTotal }} 元，编号按生成结果占用。
            <ElButton
              type="primary"
              native-type="button"
              data-test="bill-confirm-submit"
              :disabled="saving"
              @click="requestBill"
              >确认生成</ElButton
            >
            <ElButton
              native-type="button"
              data-test="bill-confirm-cancel"
              @click="billConfirmArmed = false"
              >取消</ElButton
            >
          </div>
          <p
            v-else-if="capabilities.billCreate && selectedCount > 0"
            class="settlement-center__note"
          >
            已选 {{ selectedCount }} 条，点击「生成账单」后需再次确认。
          </p>
          <p v-if="loading">正在加载…</p>
          <p v-else-if="visible.length === 0">当前条件下暂无结算明细</p>
          <div v-else class="settlement-center__table">
            <table>
              <thead>
                <tr>
                  <th>
                    <ElCheckbox
                      aria-label="全选当前可入单明细"
                      :model-value="allSelected"
                      :disabled="unknownBill"
                      @change="toggleAll"
                    />
                  </th>
                  <th>发起日期</th>
                  <th>{{ side === 'CUSTOMER' ? '客户' : '收付方' }}</th>
                  <th>案件</th>
                  <th>次数</th>
                  <th>金额（元）</th>
                  <th>入单</th>
                  <th v-if="side === 'CUSTOMER'">已开票</th>
                  <th>{{ side === 'CUSTOMER' ? '实际回款' : '实际打款' }}</th>
                  <th>{{ side === 'CUSTOMER' ? '回款日期' : '打款日期' }}</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in visible" :key="row.id">
                  <td>
                    <ElCheckbox
                      :aria-label="`选择 ${row.businessNo} 第${row.nth}次`"
                      :model-value="selected.has(row.id)"
                      :disabled="row.billId !== null || unknownBill"
                      @change="toggle(row.id)"
                    />
                  </td>
                  <td>{{ row.launchDate }}</td>
                  <td data-test="launch-payee">
                    {{ row.payeeName ?? '—'
                    }}{{ row.lawFirm ? ` / ${row.lawFirm}` : ''
                    }}<span
                      v-if="row.unassignedLawyer"
                      class="field-help"
                      data-test="launch-pending-collection"
                      >（待归集）</span
                    >
                  </td>
                  <td>
                    <RouterLink :to="`/cases/${row.caseId}`">{{
                      row.businessNo
                    }}</RouterLink>
                  </td>
                  <td>{{ row.nth }}</td>
                  <td class="money">{{ row.amount }}</td>
                  <td>{{ row.billId ? '已入单' : '未入单' }}</td>
                  <td v-if="side === 'CUSTOMER'">
                    {{ row.invoiceAmount ?? '—' }}
                  </td>
                  <td>
                    {{
                      (side === 'CUSTOMER'
                        ? row.receivedAmount
                        : row.paidAmount) ?? '—'
                    }}
                  </td>
                  <td>{{ row.actualPaymentDate ?? '—' }}</td>
                  <td>
                    <span
                      v-if="row.withdrawn"
                      class="field-help"
                      data-test="launch-withdrawn"
                      >已撤回</span
                    >
                    <ElButton
                      v-else-if="capabilities.launchWithdraw && row.canWithdraw"
                      text
                      class="action-size--standard"
                      data-test="launch-withdraw"
                      :disabled="withdrawing"
                      @click="requestWithdraw(row)"
                      >撤回</ElButton
                    >
                    <span
                      v-else-if="
                        capabilities.launchWithdraw &&
                        row.withdrawDisabledReason
                      "
                      class="field-help"
                      data-test="launch-withdraw-disabled"
                      >{{ row.withdrawDisabledReason }}</span
                    >
                    <span v-else class="field-help">—</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div
            v-if="withdrawTarget !== null"
            class="settlement-center__note"
            data-test="withdraw-confirm"
            role="status"
          >
            撤回 {{ withdrawTarget.businessNo }} 第{{ withdrawTarget.nth }} 次
            {{ withdrawTarget.amount }} 元（{{
              side === 'CUSTOMER' ? '客户侧' : '律师侧'
            }}）：撤回后该笔不再占用余额，需重新发起。
            <label class="field-help"
              >撤回原因
              <ElInput
                v-model="withdrawReason"
                type="textarea"
                :rows="2"
                maxlength="500"
                show-word-limit
                data-test="withdraw-reason"
              />
            </label>
            <ElButton
              type="primary"
              native-type="button"
              data-test="withdraw-submit"
              :loading="withdrawing"
              :disabled="withdrawReason.trim().length === 0"
              @click="submitWithdraw"
              >确认撤回</ElButton
            >
            <ElButton
              native-type="button"
              data-test="withdraw-cancel"
              :disabled="withdrawing"
              @click="cancelWithdraw"
              >取消</ElButton
            >
            <p v-if="withdrawError" role="alert" class="submit-error">
              {{ withdrawError }}
            </p>
          </div>
          <p v-if="withdrawNotice" role="status" data-test="withdraw-notice">
            {{ withdrawNotice }}
          </p>
          <div
            v-if="showLaunchPagination"
            class="operation-bar settlement-center__pager"
          >
            <ElButton
              class="action-size--standard"
              :disabled="page <= 1"
              @click="page -= 1"
              >上一页</ElButton
            ><span>{{ page }} / {{ pageCount }}</span
            ><ElButton
              class="action-size--standard"
              :disabled="page >= pageCount"
              @click="page += 1"
            >
              下一页
            </ElButton>
          </div>
          <p v-if="unknownBill" role="alert" class="settlement-center__message">
            账单创建结果尚未确认。<ElButton
              :disabled="saving"
              @click="createBill"
              >用原请求重试</ElButton
            >
          </p>
        </section>
        <section class="settlement-center__bills">
          <h2>账单</h2>
          <form
            :id="billFilterFormId"
            class="settlement-center__bill-filters"
            @submit.prevent="
              billPage = 1;
              load();
            "
          >
            <label>账单号／收付方<ElInput v-model="billQuery" /></label
            ><label
              >账单状态<ElSelect v-model="billHistory"
                ><ElOption value="" label="全部" /><ElOption
                  value="ACTIVE"
                  label="已发起" /><ElOption
                  value="CANCELLED"
                  label="已撤销" /></ElSelect
            ></label>
          </form>
          <div class="operation-actions settlement-center__bill-filter-actions">
            <ElButton
              :form="billFilterFormId"
              native-type="submit"
              class="action-size--compact"
              >查询账单</ElButton
            >
          </div>
          <p v-if="bills.items.length === 0">暂无账单</p>
          <div v-else class="settlement-center__table">
            <table>
              <thead>
                <tr>
                  <th>编号</th>
                  <th>账单日期</th>
                  <th>收付方</th>
                  <th>条数</th>
                  <th>金额（元）</th>
                  <th>状态</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="bill in bills.items"
                  :key="bill.id"
                  class="business-row-link"
                  data-test="settlement-bill-row"
                  :aria-label="`打开账单 ${bill.billNo} 详情`"
                  tabindex="0"
                  @click="openBillRow($event, bill)"
                  @keydown.enter.prevent="openBillFromKeyboard($event, bill)"
                  @keydown.space.prevent="openBillFromKeyboard($event, bill)"
                >
                  <td>{{ bill.billNo }}</td>
                  <td>{{ bill.billDate }}</td>
                  <td>{{ bill.payees.join('、') }}</td>
                  <td>{{ bill.count }}</td>
                  <td class="money">{{ bill.amount }}</td>
                  <td>{{ bill.cancelledAt ? '已撤销' : '已发起' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div
            v-if="showBillPagination"
            class="operation-bar settlement-center__pager"
          >
            <ElButton
              class="action-size--wide"
              :disabled="billPage <= 1"
              @click="billPage -= 1"
              >上一页账单</ElButton
            ><span>{{ billPage }} / {{ billPageCount }}</span
            ><ElButton
              class="action-size--wide"
              :disabled="billPage >= billPageCount"
              @click="billPage += 1"
              >下一页账单</ElButton
            >
          </div>
        </section>
        <section
          v-if="detail"
          class="settlement-center__bill-detail"
          aria-label="账单详情"
        >
          <h2>账单 {{ detail.billNo }}</h2>
          <p>
            {{ detail.billDate }} · {{ detail.amount }} 元 ·
            {{ detail.cancelledAt ? '已撤销' : '已发起' }}
          </p>
          <p v-if="detail.cancellationReason">
            撤销原因：{{ detail.cancellationReason }}
          </p>
          <p v-if="detail.note">备注：{{ detail.note }}</p>
          <div class="settlement-center__table">
            <table>
              <thead>
                <tr>
                  <th>收付方</th>
                  <th>案件单号</th>
                  <th>发起结算日期</th>
                  <th>次数</th>
                  <th>金额（元）</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in detail.items" :key="item.id">
                  <td>{{ item.payeeName }}</td>
                  <td>
                    <RouterLink :to="`/cases/${item.caseId}`">{{
                      item.caseBusinessNo ?? '历史信息未提供'
                    }}</RouterLink>
                  </td>
                  <td>{{ item.launchDate ?? '历史信息未提供' }}</td>
                  <td>{{ item.nth }}</td>
                  <td class="money">{{ item.amount }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <form
            v-if="!detail.cancelledAt && capabilities.billCancel"
            class="operation-bar settlement-center__bill-cancel"
            @submit.prevent="cancelBill"
          >
            <label
              >撤销说明（可选）
              <ElInput
                v-model="cancelReason"
                maxlength="500"
                :disabled="unknownCancel" /></label
            ><ElButton native-type="submit" :disabled="saving"
              >撤销账单</ElButton
            >
          </form>
          <p v-if="unknownCancel" role="alert">
            撤销结果尚未确认。<ElButton :disabled="saving" @click="cancelBill"
              >用原请求重试撤销</ElButton
            >
          </p>
          <ElButton @click="detail = null">关闭</ElButton>
        </section>
      </template>
      <p v-else role="alert">
        {{ error || '当前账号未获结算与费用中心读取权限' }}
      </p>
    </template>
  </main>
</template>

<style scoped>
.settlement-center__actual {
  display: flex;
  gap: 8px;
  margin: 8px 0 12px;
}
.settlement-center {
  display: grid;
  gap: 12px;
  padding: 12px 16px;
  color: var(--color-ink);
}
.settlement-center__detail h2,
.settlement-center__bills h2,
.settlement-center__bill-detail h2 {
  margin: 0;
}
.settlement-center__note {
  color: var(--color-ink-muted);
  font-size: 12px;
}
.settlement-center__tabs {
  border-bottom: 1px solid var(--color-hairline);
  padding-bottom: 6px;
}
.settlement-center__detail,
.settlement-center__bills,
.settlement-center__bill-detail {
  display: grid;
  gap: 10px;
  min-width: 0;
}
.settlement-center__detail > h2,
.settlement-center__bills > h2,
.settlement-center__bill-detail > h2 {
  font-size: 15px;
  font-weight: 600;
}
.settlement-center__bills,
.settlement-center__bill-detail {
  border-top: 1px solid var(--color-hairline);
  padding-top: 12px;
}
.kpis {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
  margin: 0;
}
.kpis > div {
  display: grid;
  align-content: start;
  gap: 4px;
  min-width: 0;
  min-height: 68px;
  padding: 8px 10px;
  background: var(--color-surface-1);
}
.kpis dt {
  color: var(--color-ink-muted);
  font-size: 12px;
}
.kpis dd {
  min-width: 0;
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.kpis dd.money {
  text-align: right;
}
.settlement-center__filters,
.settlement-center__bill-filters {
  display: grid;
  grid-template-columns:
    minmax(180px, 1.7fr) repeat(2, minmax(120px, 1fr))
    minmax(160px, 1.2fr);
  align-items: end;
  gap: 6px 8px;
  min-width: 0;
}
.settlement-center__bill-filters {
  grid-template-columns: minmax(210px, 2fr) minmax(140px, 1fr);
}
.settlement-center__filters label,
.settlement-center__bill-filters label,
.settlement-center__bill-create label {
  display: grid;
  gap: 4px;
  min-width: 0;
  color: var(--color-ink-muted);
  font-size: 12px;
}
.settlement-center__filters :deep(.el-input),
.settlement-center__filters :deep(.el-select),
.settlement-center__bill-filters :deep(.el-input),
.settlement-center__bill-filters :deep(.el-select),
.settlement-center__bill-create :deep(.el-input) {
  width: 100%;
  min-width: 0;
}
.settlement-center__filter-actions {
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 6px;
}
.settlement-center__list-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
  flex-wrap: wrap;
}
.settlement-center__list-toolbar > .settlement-center__selection {
  margin-right: auto;
}
.settlement-center__bill-filter-actions {
  justify-content: flex-end;
  margin-top: -4px;
}
.settlement-center__selection,
.settlement-center__note {
  margin: 0;
}
.settlement-center__selection {
  color: var(--color-ink-muted);
  font-size: 12px;
}
.settlement-center__table {
  min-width: 0;
  overflow-x: auto;
}
.settlement-center__table table {
  min-width: 960px;
  font-size: 13px;
}
.settlement-center__table th {
  color: var(--color-ink-muted);
  background: var(--color-surface-2);
  font-weight: 550;
  white-space: nowrap;
}
.settlement-center__table td,
.settlement-center__table th {
  padding: 6px 8px;
}
.settlement-center__table .money {
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.settlement-center__pager {
  justify-content: center;
  gap: 8px;
}
.settlement-center__bill-create {
  display: grid;
  grid-template-columns: minmax(130px, 1fr) minmax(220px, 2fr);
  align-items: end;
  gap: 6px 8px;
  padding-top: 0;
}
.settlement-center__bill-create > .settlement-center__note,
.settlement-center__bill-create > [role='alert'] {
  grid-column: 1 / -1;
  margin: 0;
}
.settlement-center__bill-create > [role='alert'] {
  color: var(--color-danger);
}
.settlement-center__bill-create > button {
  justify-self: end;
}
.settlement-center__bill-detail > p {
  margin: 0;
}
.settlement-center__bill-detail > form {
  display: flex;
  align-items: end;
  flex-wrap: wrap;
  gap: 6px 8px;
}
.settlement-center__bill-detail > form label {
  flex: 1 1 240px;
}
.settlement-center__bill-detail .settlement-center__table table {
  min-width: 760px;
}
.settlement-center__bill-detail > [role='alert'] {
  color: var(--color-danger);
}
table {
  width: 100%;
  border-collapse: collapse;
}
th,
td {
  border-bottom: 1px solid var(--color-hairline);
  text-align: left;
}
.settlement-center__pager {
  display: flex;
  align-items: center;
}
.settlement-center__pager > span {
  color: var(--color-ink-muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
button[aria-selected='true'] {
  border-color: var(--color-primary);
  color: var(--color-primary);
}
button:disabled {
  opacity: 0.5;
}
@media (max-width: 1100px) {
  .kpis {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .settlement-center__filters {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 760px) {
  .settlement-center {
    padding: 10px 12px;
  }
  .kpis {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .settlement-center__filters,
  .settlement-center__bill-filters {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .settlement-center__bill-create {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .settlement-center__list-toolbar {
    align-items: flex-start;
  }
  .settlement-center__filter-actions {
    justify-content: flex-start;
  }
}
@media (max-width: 420px) {
  .kpis {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .settlement-center__filters,
  .settlement-center__bill-filters,
  .settlement-center__bill-create {
    grid-template-columns: 1fr;
  }
  .settlement-center__bill-create > .settlement-center__note,
  .settlement-center__bill-create > [role='alert'] {
    grid-column: auto;
  }
  .settlement-center__filter-actions {
    flex-wrap: wrap;
  }
}

/* Keep the shared fee panel compact only while it is hosted by this page. */
.settlement-center :deep(.fee-center) {
  gap: 10px;
}
.settlement-center :deep(.fee-center__metrics) {
  gap: 8px;
}
.settlement-center :deep(.fee-center__metrics > div) {
  min-height: 68px;
  padding: 8px 10px;
}
.settlement-center :deep(.fee-center__metrics strong) {
  font-size: 15px;
}
.settlement-center :deep(.fee-center__filter-fields) {
  gap: 6px 8px;
}
.settlement-center :deep(.fee-center__toolbar),
.settlement-center :deep(.fee-center__toolbar-actions) {
  gap: 6px 8px;
}
.settlement-center :deep(.fee-center__table table) {
  font-size: 13px;
}
.settlement-center :deep(.fee-center__table th),
.settlement-center :deep(.fee-center__table td) {
  padding: 6px 8px;
}
.settlement-center :deep(.fee-center__pager) {
  justify-content: center;
}
.settlement-center :deep(.fee-center__create) {
  gap: 8px;
}
@media (max-width: 760px) {
  .settlement-center :deep(.fee-center__toolbar) {
    align-items: flex-start;
  }
}
</style>
