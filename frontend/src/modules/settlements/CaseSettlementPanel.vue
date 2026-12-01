<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { ElButton } from 'element-plus/es/components/button/index.mjs';
import { ElInput } from 'element-plus/es/components/input/index.mjs';
import {
  ElSelect,
  ElOption,
} from 'element-plus/es/components/select/index.mjs';
import { ApiError } from '../../api/http';
import {
  getCaseSettlement,
  getCaseSettlementChanges,
  launchSettlement,
  updateCaseSettlementTerms,
  type CaseSettlement,
  type LawyerSettlementMode,
  type SettlementSide,
  type SettlementChange,
} from '../../api/settlements';
import { todayShanghai } from '../../api/cases';
import { useAuthStore } from '../../stores/auth';
import { previewSettlement, roundManualSettlement } from './settlement-preview';
import type { CaseActualSummary } from './case-actual-summary';
import {
  loadFinancialPending,
  storeFinancialPending,
  clearFinancialPending,
  isPendingTerms,
  isPendingLaunch,
} from './financial-pending';
const props = withDefaults(
  defineProps<{
    caseId: string;
    closureVersionId?: string | null;
    canUpdate?: boolean;
    canLaunch?: boolean;
    showBothSummaries?: boolean;
    actualSummary?: CaseActualSummary;
  }>(),
  { canUpdate: false, canLaunch: false },
);
const auth = useAuthStore();
const identity = computed(
  () =>
    `${auth.session?.user.id ?? ''}:${auth.session?.department?.id ?? ''}:${auth.session?.authorizationRevision ?? ''}:${props.caseId}`,
);
const pendingScope = computed(
  () =>
    `${auth.session?.user.id ?? ''}:${auth.session?.department?.id ?? ''}:${props.caseId}`,
);
const detail = ref<CaseSettlement | null>(null);
const state = ref<'loading' | 'ready' | 'failed'>('loading');
const error = ref('');
const notice = ref('');
const saving = ref(false);
const side = ref<SettlementSide>('CUSTOMER');
const formula = ref('');
const mode = ref<LawyerSettlementMode>('FULL_RISK');
const baseFee = ref('0');
const split = ref('30');
const draftAmount = ref('');
const launchAmount = ref('');
const launchDate = ref(todayShanghai());
const launchNote = ref('');
const lawyerId = ref('');
let hydrating = false;
let revision = 0;
let request: AbortController | null = null;
let pendingTerms: Parameters<typeof updateCaseSettlementTerms>[1] | null = null;
let pendingLaunch: Parameters<typeof launchSettlement>[1] | null = null;
const unknownTerms = ref(false);
const unknownLaunch = ref(false);
const uncertain = computed(() => unknownTerms.value || unknownLaunch.value);
const amount = computed(() =>
  side.value === 'CUSTOMER'
    ? detail.value?.figures.customerAmount
    : detail.value?.figures.lawyerAmount,
);
const balance = computed(() =>
  side.value === 'CUSTOMER'
    ? detail.value?.customerBalance
    : detail.value?.lawyerBalance,
);
const preview = computed(() =>
  previewSettlement(detail.value?.figures.basis ?? null, side.value, {
    formula: formula.value,
    mode: mode.value,
    baseFee: baseFee.value,
    splitPercent: split.value,
  }),
);
const sideLaunches = computed(
  () => detail.value?.launches.filter((row) => row.side === side.value) ?? [],
);
const nextNth = computed(
  () => Math.max(0, ...sideLaunches.value.map((row) => row.nth)) + 1,
);
const canLaunch = computed(
  () =>
    props.canLaunch &&
    detail.value?.stage === 'WAITING_ARCHIVE' &&
    amount.value !== null &&
    amount.value !== undefined &&
    balance.value?.remaining != null &&
    !/^0(?:\.0+)?$/u.test(balance.value.remaining),
);
function launchBlocker(target: SettlementSide): string {
  const current = detail.value;
  if (!current) return '';
  if (!props.canLaunch) return '当前账号没有发起结算权限。';
  if (current.stage !== 'WAITING_ARCHIVE') return '当前案件阶段不可发起结算。';
  const remaining =
    target === 'CUSTOMER'
      ? current.customerBalance.remaining
      : current.lawyerBalance.remaining;
  if (remaining === null)
    return target === 'CUSTOMER'
      ? '客户结算金额待定，请先录入本案结算条件。'
      : '律师结算金额待定，请先录入本案结算条件。';
  if (/^0(?:\.0+)?$/u.test(remaining))
    return target === 'CUSTOMER'
      ? '客户侧已没有待发起金额。'
      : '律师侧已没有待发起金额。';
  return '';
}

const lawyerMissing = computed(
  () => side.value === 'LAWYER' && (detail.value?.lawyers.length ?? 0) === 0,
);
// 案件详情页会提供这个回调；其他挂载位置没有则隐藏入口。
const openLawyerAssign = inject<(() => void) | null>(
  'case:open-lawyer-assign',
  null,
);
// 金额待定时按钮是灰的，直接给一个能展开并定位到条件表单的入口。
const operationsRef = ref<globalThis.HTMLDetailsElement | null>(null);
function openTerms(target: SettlementSide): void {
  side.value = target;
  const element = operationsRef.value;
  if (!element) return;
  element.open = true;
  void nextTick(() =>
    element.scrollIntoView?.({ behavior: 'smooth', block: 'start' }),
  );
}

const manual = computed(() => {
  if (draftAmount.value === '' || draftAmount.value === preview.value.amount)
    return false;
  try {
    return roundManualSettlement(draftAmount.value) !== preview.value.amount;
  } catch {
    return true;
  }
});
function actualText(kind: 'customer' | 'lawyer'): string {
  const summary = props.actualSummary;
  if (!summary) return '未取得授权实际登记';
  if (summary.state === 'READY') {
    const scope = summary.scope === 'CONSOLIDATION' ? '（主案来源分配）' : '';
    if (kind === 'customer')
      return summary.customerReceiptState === 'RECORDED'
        ? `${summary.customerReceivedAmount} 元${scope}`
        : '未记录';
    return summary.lawyerInvoiceState === 'RECORDED'
      ? `${summary.lawyerInvoicedAmount} 元${scope}`
      : '未记录';
  }
  return {
    UNAVAILABLE: '未取得授权实际登记',
    LOADING: '正在读取',
    DENIED: '无权读取',
    ERROR: '读取失败',
  }[summary.state];
}
function settlementCondition(summarySide: SettlementSide): string {
  const terms = detail.value?.terms;
  if (!terms) return '未记录';
  if (summarySide === 'CUSTOMER') return terms.customerFormula ?? '未记录';
  if (!terms.lawyerMode) return '未记录';
  const label = {
    FULL_RISK: '全风险',
    HALF_RISK: '半风险',
    FIXED_FEE: '固定费用',
  }[terms.lawyerMode];
  return `${label} · 基础费 ${formatYuan(terms.lawyerBaseFee)} · 分成 ${terms.lawyerSplitPercent ?? '待定'}%`;
}
function message(cause: unknown): string {
  return cause instanceof ApiError
    ? cause.message
    : cause instanceof Error
      ? cause.message
      : '操作失败，请稍后重试';
}
function rejected(cause: unknown): boolean {
  return (
    cause instanceof ApiError &&
    [400, 401, 403, 404, 409, 413, 415, 422].includes(cause.status)
  );
}
function syncSide(): void {
  if (!detail.value) return;
  draftAmount.value =
    pendingTerms?.side === side.value
      ? (pendingTerms.manualAmount ?? preview.value.amount ?? '')
      : (amount.value ?? '');
  launchAmount.value =
    pendingLaunch?.side === side.value
      ? pendingLaunch.amount
      : (balance.value?.remaining ?? '');
  if (pendingLaunch?.side === side.value) {
    launchDate.value = pendingLaunch.launchDate;
    launchNote.value = pendingLaunch.note ?? '';
  }
  lawyerId.value =
    detail.value.lawyers.length === 1 ? detail.value.lawyers[0]!.id : '';
  if (pendingLaunch?.side === 'LAWYER')
    lawyerId.value = pendingLaunch.lawyerId ?? '';
}
watch(
  [formula, mode, baseFee, split],
  () => {
    if (hydrating || uncertain.value) return;
    hydrating = true;
    if (mode.value === 'FULL_RISK') {
      baseFee.value = '0';
      if (/^0(?:\.0+)?$/u.test(split.value)) split.value = '30';
    }
    hydrating = false;
    draftAmount.value = preview.value.amount ?? '';
  },
  { flush: 'sync' },
);
const changes = ref<SettlementChange[]>([]);
const changesError = ref('');
const changesCursor = ref<string | null>(null);
const changesLoading = ref(false);
function changeLabel(action: string): string {
  const labels: Record<string, string> = {
    'case.closure.recorded': '登记结案',
    'case.closure.corrected': '更正结案',
    'case.closure.settlement.update': '结算更新',
    'case.closure.settlement_amounts.updated': '结算金额调整',
    'case.closure.refund.recorded': '登记退费',
    'case.closure.refund.corrected': '更正退费',
    'case.closure.refund.followed': '退费跟进',
    'case.closure.payment.recorded': '登记付款',
    'case.closure.payment.corrected': '更正付款',
  };
  return labels[action] ?? action;
}
function formatChangeAt(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString('zh-CN', { hour12: false });
}
async function loadChanges(before?: string | null): Promise<void> {
  if (changesLoading.value) return;
  changesLoading.value = true;
  changesError.value = '';
  try {
    const page = await getCaseSettlementChanges(props.caseId, before ?? null);
    changes.value = before ? [...changes.value, ...page.items] : page.items;
    changesCursor.value = page.nextBefore;
  } catch (error) {
    changesError.value =
      error instanceof Error && error.message
        ? error.message
        : '变更记录读取失败。';
  } finally {
    changesLoading.value = false;
  }
}
watch(
  () => props.caseId,
  () => {
    void loadChanges(null);
  },
  { immediate: true },
);
watch(side, syncSide);
async function load(options: { preserveDraft?: boolean } = {}): Promise<void> {
  const preserved = options.preserveDraft
    ? {
        formula: formula.value,
        mode: mode.value,
        baseFee: baseFee.value,
        split: split.value,
        draftAmount: draftAmount.value,
        manualAmount: manual.value,
        launchAmount: launchAmount.value,
        launchDate: launchDate.value,
        launchNote: launchNote.value,
        lawyerId: lawyerId.value,
      }
    : null;
  const current = ++revision;
  request?.abort();
  request = new AbortController();
  state.value = 'loading';
  error.value = '';
  try {
    const next = await getCaseSettlement(props.caseId, {
      signal: request.signal,
    });
    if (current !== revision) return;
    detail.value = next;
    if (preserved) {
      formula.value = preserved.formula;
      mode.value = preserved.mode;
      baseFee.value = preserved.baseFee;
      split.value = preserved.split;
      draftAmount.value = pendingTerms
        ? preserved.draftAmount
        : preserved.manualAmount
          ? preserved.draftAmount
          : (preview.value.amount ?? '');
      launchAmount.value = preserved.launchAmount;
      launchDate.value = preserved.launchDate;
      launchNote.value = preserved.launchNote;
      lawyerId.value = preserved.lawyerId;
    } else {
      hydrating = true;
      formula.value =
        pendingTerms?.customerFormula ?? next.terms?.customerFormula ?? '';
      mode.value =
        pendingTerms?.lawyerMode ?? next.terms?.lawyerMode ?? 'FULL_RISK';
      baseFee.value =
        pendingTerms?.lawyerBaseFee ?? next.terms?.lawyerBaseFee ?? '0';
      split.value =
        pendingTerms?.lawyerSplitPercent ??
        next.terms?.lawyerSplitPercent ??
        '30';
      hydrating = false;
      syncSide();
    }
    state.value = 'ready';
  } catch (cause) {
    if (current === revision) {
      state.value = 'failed';
      error.value = message(cause);
    }
  }
}
watch(
  [identity, () => props.closureVersionId],
  async ([currentIdentity], [previousIdentity]) => {
    if (
      previousIdentity !== undefined &&
      currentIdentity === previousIdentity
    ) {
      await load({ preserveDraft: true });
      return;
    }
    pendingTerms = null;
    pendingLaunch = null;
    unknownTerms.value = false;
    unknownLaunch.value = false;
    notice.value = '';
    saving.value = false;
    detail.value = null;
    let recoveryError = '';
    const scope = pendingScope.value;
    try {
      pendingTerms = loadFinancialPending(scope, 'terms', isPendingTerms);
      pendingLaunch = loadFinancialPending(scope, 'launch', isPendingLaunch);
      unknownTerms.value = pendingTerms !== null;
      unknownLaunch.value = pendingLaunch !== null;
      if (pendingTerms) side.value = pendingTerms.side;
      if (pendingLaunch) side.value = pendingLaunch.side;
    } catch (cause) {
      recoveryError = message(cause);
    }
    await load();
    if (scope === pendingScope.value && recoveryError)
      error.value = recoveryError;
  },
  { immediate: true },
);
onBeforeUnmount(() => {
  revision += 1;
  request?.abort();
});
/** 金额展示：未登记时只显示「待定」，不再拼出「待定 元」。 */
function formatYuan(value: string | null | undefined): string {
  return value ? `${value} 元` : '待定';
}

async function saveTerms(): Promise<void> {
  if (!detail.value || saving.value || !props.canUpdate || unknownLaunch.value)
    return;
  const originalIdentity = identity.value;
  const scope = pendingScope.value;
  let submitted = false;
  saving.value = true;
  error.value = '';
  try {
    if (pendingTerms === null) {
      if (preview.value.error) throw new Error(preview.value.error);
      const manualAmount = manual.value
        ? roundManualSettlement(draftAmount.value)
        : null;
      if (!manualAmount) {
        if (side.value === 'CUSTOMER' && formula.value.trim() === '')
          throw new Error('请填写客户结算公式，例如：结案金额×70%');
        if (
          side.value === 'LAWYER' &&
          mode.value !== 'FIXED_FEE' &&
          split.value.trim() === ''
        )
          throw new Error('请填写律师分成比例，或改用手工填写结算金额');
      }
      const common = {
        expectedTermsVersion: detail.value.termsVersion,
        side: side.value,
        manualAmount,
        idempotencyKey: globalThis.crypto.randomUUID(),
      };
      pendingTerms =
        side.value === 'CUSTOMER'
          ? { ...common, customerFormula: formula.value }
          : {
              ...common,
              lawyerMode: mode.value,
              lawyerBaseFee: mode.value === 'FULL_RISK' ? '0' : baseFee.value,
              lawyerSplitPercent: split.value,
            };
    }
    storeFinancialPending(scope, 'terms', pendingTerms);
    submitted = true;
    const original = pendingTerms;
    await updateCaseSettlementTerms(props.caseId, original);
    if (originalIdentity !== identity.value) return;
    clearFinancialPending(scope, 'terms', original);
    pendingTerms = null;
    unknownTerms.value = false;
    notice.value = '本案结算条件已保存';
    await load();
  } catch (cause) {
    if (originalIdentity !== identity.value) return;
    if (rejected(cause) && pendingTerms)
      clearFinancialPending(scope, 'terms', pendingTerms);
    if (rejected(cause) || !submitted) pendingTerms = null;
    unknownTerms.value = pendingTerms !== null;
    error.value = message(cause);
  } finally {
    if (originalIdentity === identity.value) saving.value = false;
  }
}
async function launch(targetSide?: SettlementSide): Promise<void> {
  // 摘要卡上的按钮需要指定侧别；操作区的表单提交会传入事件对象，忽略非字符串参数。
  const target = typeof targetSide === 'string' ? targetSide : side.value;
  // 侧别切换后 syncSide 才会填好金额与律师，必须等一轮渲染再走原有守卫。
  if (target !== side.value) {
    side.value = target;
    await nextTick();
  }
  if (
    !detail.value ||
    saving.value ||
    !props.canLaunch ||
    unknownTerms.value ||
    (pendingLaunch === null && !canLaunch.value)
  )
    return;
  const originalIdentity = identity.value;
  const scope = pendingScope.value;
  let submitted = false;
  saving.value = true;
  error.value = '';
  pendingLaunch ??= {
    side: side.value,
    amount: launchAmount.value,
    launchDate: launchDate.value,
    note: launchNote.value,
    expectedTermsVersion: detail.value.termsVersion,
    ...(side.value === 'LAWYER' && lawyerId.value
      ? { lawyerId: lawyerId.value }
      : {}),
    idempotencyKey: globalThis.crypto.randomUUID(),
  };
  try {
    storeFinancialPending(scope, 'launch', pendingLaunch);
    submitted = true;
    const original = pendingLaunch;
    const result = await launchSettlement(props.caseId, original);
    if (originalIdentity !== identity.value) return;
    clearFinancialPending(scope, 'launch', original);
    pendingLaunch = null;
    unknownLaunch.value = false;
    launchNote.value = '';
    notice.value = `第${result.nth}次结算已发起，金额${result.amount}元`;
    await load();
  } catch (cause) {
    if (originalIdentity !== identity.value) return;
    if (rejected(cause) && pendingLaunch)
      clearFinancialPending(scope, 'launch', pendingLaunch);
    if (rejected(cause) || !submitted) pendingLaunch = null;
    unknownLaunch.value = pendingLaunch !== null;
    error.value = message(cause);
  } finally {
    if (originalIdentity === identity.value) saving.value = false;
  }
}
</script>

<template>
  <section class="case-settlement">
    <header class="case-settlement__heading">
      <h2>案件结算</h2>
      <RouterLink to="/settlements">前往结算中心</RouterLink>
    </header>
    <p v-if="state === 'loading'">正在读取结算条件…</p>
    <p v-else-if="state === 'failed'" role="alert">
      {{ error }}<ElButton @click="load()">重试</ElButton>
    </p>
    <template v-else-if="detail">
      <p class="case-settlement__identity">
        {{ detail.businessNo }} · {{ detail.customer.name }}
      </p>
      <div
        v-if="props.showBothSummaries"
        class="case-settlement__pair case-settlement__summary-pair"
      >
        <section
          v-for="summarySide in ['CUSTOMER', 'LAWYER'] as const"
          :key="summarySide"
          class="case-settlement__pair-side"
          :aria-label="
            summarySide === 'CUSTOMER' ? '客户结算摘要' : '律师结算摘要'
          "
        >
          <h3>{{ summarySide === 'CUSTOMER' ? '客户结算' : '律师结算' }}</h3>
          <p class="pair-side__meta">
            已发起
            {{
              detail.launches.filter(
                (row) => row.side === summarySide && !row.withdrawn,
              ).length
            }}
            次 · 已关联账单
            {{
              new Set(
                detail.launches
                  .filter(
                    (row) =>
                      row.side === summarySide &&
                      !row.withdrawn &&
                      row.billId !== null,
                  )
                  .map((row) => row.billId),
              ).size
            }}
            张 · {{ summarySide === 'CUSTOMER' ? '客户回款' : '律师开票' }}
            {{ actualText(summarySide === 'CUSTOMER' ? 'customer' : 'lawyer') }}
          </p>
          <div class="pair-side__row pair-side__row--amount">
            <span class="pair-side__label"
              >{{ summarySide === 'CUSTOMER' ? '客户' : '律师' }}结算金额</span
            >
            <strong
              >{{
                summarySide === 'CUSTOMER'
                  ? (detail.figures.customerAmount ?? '待定')
                  : (detail.figures.lawyerAmount ?? '待定')
              }}
              元</strong
            >
            <span
              v-if="props.canLaunch"
              class="pair-side__launch"
              :title="launchBlocker(summarySide) || undefined"
            >
              <ElButton
                size="small"
                type="primary"
                plain
                :disabled="saving || Boolean(launchBlocker(summarySide))"
                :data-test="`launch-${summarySide.toLowerCase()}`"
                @click="launch(summarySide)"
                >发起结算</ElButton
              >
            </span>
          </div>
          <p
            v-if="launchBlocker(summarySide)"
            class="pair-side__row pair-side__hint"
            :data-test="`launch-blocked-${summarySide.toLowerCase()}`"
          >
            {{ launchBlocker(summarySide) }}
            <ElButton
              v-if="
                (summarySide === 'CUSTOMER'
                  ? detail.figures.customerAmount
                  : detail.figures.lawyerAmount) === null
              "
              text
              size="small"
              data-test="settlement-open-terms"
              @click="openTerms(summarySide)"
              >录入结算条件</ElButton
            >
          </p>
          <p
            v-if="summarySide === 'LAWYER' && !detail.lawyers.length"
            class="pair-side__row pair-side__hint"
            data-test="summary-lawyer-unassigned"
          >
            未指派承办律师：可先录条件并记为待归集。
            <ElButton
              v-if="openLawyerAssign"
              text
              size="small"
              data-test="settlement-open-assign"
              @click="openLawyerAssign()"
              >去指派律师</ElButton
            >
          </p>
          <p class="pair-side__row">
            <span class="pair-side__label">结算条件</span>
            <span>{{ settlementCondition(summarySide) }}</span>
          </p>
          <p class="pair-side__row">
            <span class="pair-side__label">结算日期</span>
            <span>{{
              detail.launches
                .filter((row) => row.side === summarySide && !row.withdrawn)
                .sort((a, b) => b.launchDate.localeCompare(a.launchDate))[0]
                ?.launchDate ?? '—'
            }}</span>
          </p>
        </section>
      </div>
      <details
        ref="operationsRef"
        class="case-settlement__operations"
        :open="!props.showBothSummaries"
      >
        <summary>编辑条件、发起结算与查看完整历史</summary>
        <div class="operation-bar" role="tablist" aria-label="结算侧别">
          <ElButton
            role="tab"
            class="action-size--standard"
            :aria-selected="side === 'CUSTOMER'"
            :disabled="uncertain || saving"
            @click="side = 'CUSTOMER'"
            >客户结算</ElButton
          ><ElButton
            role="tab"
            class="action-size--standard"
            :aria-selected="side === 'LAWYER'"
            :disabled="uncertain || saving"
            @click="side = 'LAWYER'"
            >律师结算</ElButton
          >
        </div>
        <div class="case-settlement__summary">
          <p>
            结案基数：{{ formatYuan(detail.figures.basis) }}；当前保存金额：{{
              formatYuan(amount)
            }}。
          </p>
          <p>
            已发起：{{ formatYuan(balance?.launched) }}；可发起余额：{{
              formatYuan(balance?.remaining)
            }}。
          </p>
        </div>
        <p v-if="balance?.overLaunched" role="alert">
          当前保存金额低于历史已发起额。历史记录保留，当前不能继续发起。
        </p>
        <form
          v-if="props.canUpdate"
          class="case-settlement__form case-settlement__terms"
          @submit.prevent="saveTerms"
        >
          <label v-if="side === 'CUSTOMER'"
            >结算条件<ElInput
              v-model="formula"
              :disabled="uncertain || saving"
              placeholder="客户结算金额=结案金额×70%"
          /></label>
          <template v-else>
            <label
              >律师结算模式<ElSelect
                v-model="mode"
                :disabled="uncertain || saving"
                ><ElOption value="FULL_RISK" label="全风险" /><ElOption
                  value="HALF_RISK"
                  label="半风险" /><ElOption
                  value="FIXED_FEE"
                  label="固定费用" /></ElSelect
            ></label>
            <label
              >基础费（元）<ElInput
                v-model="baseFee"
                inputmode="decimal"
                :disabled="mode === 'FULL_RISK' || uncertain || saving"
            /></label>
            <label
              >分成比例（%）<ElInput
                v-model="split"
                inputmode="decimal"
                :disabled="mode === 'FIXED_FEE' || uncertain || saving"
            /></label>
          </template>
          <label
            >{{ side === 'CUSTOMER' ? '客户' : '律师' }}结算金额（元）<ElInput
              v-model="draftAmount"
              inputmode="decimal"
              :disabled="uncertain || saving"
              placeholder="待定，可手工填写"
          /></label>
          <p
            v-if="lawyerMissing"
            class="pair-side__row pair-side__hint"
            data-test="terms-lawyer-required"
          >
            该案件未指派律师：条件可先录入，结算金额记为待归集，指派后再挂接。
          </p>
          <p v-if="preview.error" role="alert">{{ preview.error }}</p>
          <p v-else>
            试算金额：{{ formatYuan(preview.amount) }}；{{
              manual ? '将按手工调整值保存' : '按公式自动计算'
            }}。修改条款后自动重新试算。
          </p>
          <ElButton
            native-type="submit"
            class="action-size--wide"
            :disabled="saving || unknownLaunch || !!preview.error"
            >{{
              unknownTerms ? '用原请求重试保存' : '保存本案结算条件'
            }}</ElButton
          >
        </form>
        <form
          v-if="canLaunch || unknownLaunch"
          class="case-settlement__form case-settlement__launch"
          @submit.prevent="launch()"
        >
          <h3>
            发起第 {{ nextNth }} 次{{
              side === 'CUSTOMER' ? '客户' : '律师'
            }}结算
          </h3>
          <label v-if="side === 'LAWYER'"
            >结算律师<template v-if="detail.lawyers.length"
              ><ElSelect v-model="lawyerId" :disabled="uncertain || saving"
                ><ElOption
                  v-for="lawyer in detail.lawyers"
                  :key="lawyer.id"
                  :value="lawyer.id"
                  :label="
                    lawyer.name + (lawyer.firm ? ' / ' + lawyer.firm : '')
                  " /></ElSelect></template
            ><span
              v-else
              class="field-help"
              data-test="launch-lawyer-unassigned"
              >未指派承办律师：本次结算记为待归集，指派后再挂接。</span
            ></label
          >
          <label
            >本次金额（元）<ElInput
              v-model="launchAmount"
              inputmode="decimal"
              :disabled="uncertain || saving" /></label
          ><label
            >发起日期<ElInput
              v-model="launchDate"
              type="date"
              :disabled="uncertain || saving" /></label
          ><label
            >备注<ElInput
              v-model="launchNote"
              :maxlength="500"
              :disabled="uncertain || saving"
          /></label>
          <ElButton
            native-type="submit"
            class="action-size--wide"
            :disabled="
              saving ||
              unknownTerms ||
              (side === 'LAWYER' && detail.lawyers.length > 1 && !lawyerId)
            "
            >{{ unknownLaunch ? '用原请求重试发起' : '发起结算' }}</ElButton
          >
        </form>
        <p v-else-if="!props.canLaunch">当前账号没有发起结算权限。</p>
        <p v-else-if="detail.stage !== 'WAITING_ARCHIVE'">
          当前案件阶段不可发起结算。
        </p>
        <p v-else-if="side === 'LAWYER' && detail.lawyers.length === 0">
          当前案件没有有效主办律师，请先完成律师匹配。
        </p>
        <p v-else>结算条件待补全，或当前余额已发起完毕。</p>
        <p v-if="uncertain" role="alert">
          操作结果尚未确认。请使用原请求重试，核对结果后继续编辑。
        </p>
        <p v-if="error" role="alert">{{ error }}</p>
        <p v-if="notice" role="status">{{ notice }}</p>
        <h3>发起记录</h3>
        <p v-if="sideLaunches.length === 0">暂无发起记录</p>
        <div v-else class="case-settlement__table">
          <table>
            <thead>
              <tr>
                <th>次数</th>
                <th>发起日期</th>
                <th>金额（元）</th>
                <th>账单</th>
                <th>备注</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in sideLaunches" :key="row.id">
                <td>{{ row.nth }}</td>
                <td>{{ row.launchDate }}</td>
                <td class="money">{{ row.amount }}</td>
                <td>
                  {{
                    row.withdrawn ? '已撤回' : row.billId ? '已入单' : '未入单'
                  }}
                </td>
                <td>
                  {{ row.note ?? '—' }}
                  <span
                    v-if="row.withdrawn"
                    class="field-help"
                    data-test="launch-withdrawn"
                    >{{ row.withdrawalReason ?? '已撤回' }}</span
                  >
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>
    </template>
    <section
      v-if="changes.length || changesError"
      class="case-settlement__summary"
      data-test="settlement-changes"
      aria-label="变更记录"
    >
      <h3>变更记录</h3>
      <p v-if="changesError" role="alert">{{ changesError }}</p>
      <ol v-else>
        <li v-for="change in changes" :key="change.id">
          {{ formatChangeAt(change.at) }} · {{ change.actorName }} ·
          {{ changeLabel(change.action) }}
          <template v-if="change.kind === 'PAYMENT'">
            {{ change.note }} {{ change.closeAmt }}
          </template>
          <template v-else-if="change.note">{{ change.note }}</template>
          <template v-for="diff in change.changes" :key="diff.field">
            ｜{{ diff.field }} {{ diff.from ?? '空' }} → {{ diff.to ?? '空' }}
          </template>
          <template v-if="change.reason">：{{ change.reason }}</template>
        </li>
      </ol>
      <button
        v-if="changesCursor"
        type="button"
        :disabled="changesLoading"
        data-test="settlement-changes-more"
        @click="loadChanges(changesCursor)"
      >
        {{ changesLoading ? '加载中…' : '加载更多' }}
      </button>
    </section>
  </section>
</template>
<style scoped>
.case-settlement__pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin: 8px 0 12px;
}
.case-settlement__pair-side {
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  padding: 10px 12px;
  min-width: 0;
}
.case-settlement__pair-side h3 {
  margin: 0 0 6px;
  font-size: 13px;
  font-weight: 600;
}
.pair-side__meta {
  margin: 0 0 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  border-bottom: 1px solid var(--el-border-color-lighter);
  padding-bottom: 6px;
}
.pair-side__row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 5px 0;
  font-size: 12.5px;
  border-bottom: 1px dashed var(--el-border-color-lighter);
}
.pair-side__row:last-child {
  border-bottom: 0;
}
.pair-side__row--amount strong {
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}
.pair-side__label {
  flex: 0 0 auto;
  min-width: 72px;
  color: var(--el-text-color-secondary);
}
.case-settlement {
  display: grid;
  gap: 10px;
  min-width: 0;
  padding: 0;
  color: var(--color-ink);
}
.case-settlement__summary-pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.case-settlement__summary-pair > section {
  min-width: 0;
  padding-top: 8px;
  border-top: 1px solid var(--color-hairline);
}
.case-settlement__summary-pair h3 {
  margin: 0 0 8px;
  font-size: 13px;
}
.case-settlement__summary-pair p {
  margin: 0;
  padding: 7px 0;
  border-bottom: 1px solid var(--color-hairline);
  overflow-wrap: anywhere;
}
.case-settlement__operations > summary {
  cursor: pointer;
  color: var(--color-primary);
  padding: 8px 0;
}
@media (max-width: 767px) {
  .case-settlement__summary-pair {
    grid-template-columns: minmax(0, 1fr);
  }
}
.case-settlement__heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.case-settlement__heading h2 {
  margin: 0;
  font-size: 15px;
}
.case-settlement__identity {
  margin: 0;
  color: var(--color-ink-muted);
  font-size: 12px;
}
.case-settlement__summary {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 16px;
  padding: 8px 12px;
  background: var(--color-surface-1);
}
.case-settlement__summary p {
  margin: 0;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.case-settlement__form {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px 12px;
  align-items: end;
  padding: 0;
}
.case-settlement label {
  display: grid;
  gap: 4px;
  min-width: 0;
  font-size: 12px;
}
.case-settlement__form h3,
.case-settlement__form > p,
.case-settlement__form > button {
  grid-column: 1 / -1;
}
.case-settlement__form > button {
  justify-self: end;
}
.case-settlement__table {
  min-width: 0;
  overflow-x: auto;
}
.case-settlement__table table {
  width: 100%;
  min-width: 560px;
  border-collapse: collapse;
  font-size: 12px;
}
.case-settlement__table th,
.case-settlement__table td {
  padding: 7px 8px;
  border-bottom: 1px solid var(--color-hairline);
  text-align: left;
}
.case-settlement__table th {
  color: var(--color-ink-muted);
  background: var(--color-surface-2);
}
.case-settlement__table .money {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
@media (max-width: 760px) {
  .case-settlement__form {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .case-settlement__form h3,
  .case-settlement__form > p,
  .case-settlement__form > button {
    grid-column: 1 / -1;
  }
}
.case-settlement button,
.case-settlement input,
.case-settlement select {
  min-height: var(--app-control-height, 32px);
}
.case-settlement button[aria-selected='true'] {
  border-color: var(--color-primary);
  color: var(--color-primary);
}
.case-settlement [role='alert'] {
  color: var(--color-danger);
}
</style>
