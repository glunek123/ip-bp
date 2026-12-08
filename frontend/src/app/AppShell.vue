<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { ElButton } from 'element-plus/es/components/button/index.mjs';
import { ApiError, setSessionIdentity } from '../api/http';
import { nextBeijingNineDelay } from './reminder-clock';
import { getCalendarSummary } from '../api/calendar';
import {
  listDueReminders,
  markAllRemindersRead,
  markReminderRead,
  registerRefundApplication,
  type DueReminder,
} from '../api/calendar-reminders';
import { getSettlementContext } from '../api/settlements';
import { getLitigationRefundCapabilities } from '../api/litigation-refunds';
import { listEvidence } from '../api/evidence';
import { getReportsCapability } from '../api/reports';
import { listCases, type CaseStage, type CaseStageGroup } from '../api/cases';
import { listLawyerCases } from '../api/cases';
import { listLeads, type LeadStatus } from '../api/leads';
import { getOrganizationManagementContext } from '../api/organization';
import { listLawyerAccounts } from '../api/lawyer-accounts';
import { listLawyerProfiles } from '../api/lawyer-profiles';
import { listDeletionAuditLogs } from '../api/deletion-audit';
import { getAiSettings } from '../api/ai-settings';
import {
  listNotaryMatters,
  listNotaryOffices,
  type NotaryListStage,
} from '../api/notary';
import { leadStatusCards } from '../modules/leads/lead-options';
import { useAuthStore } from '../stores/auth';
import {
  calendarSummaryReadEvent,
  notifyWorkflowChanged,
  workflowChangedEvent,
} from './workflow-events';
import GlobalSearchDialog from './GlobalSearchDialog.vue';

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const drawerOpen = ref(false);
const searchOpen = ref(false);
const canViewPeople = ref(false);
const canViewNotaryOffices = ref(false);
const canManageLawyerAccounts = ref(false);
const canViewLawyerLibrary = ref(false);
const canViewDeletionLogs = ref(false);
const canManageAiSettings = ref(false);
const canViewNotaryMatters = ref(false);
const canViewCases = ref(false);
const caseReadError = ref('');
const caseReadLoading = ref(false);
const caseReadRevision = ref(0);
let deniedCaseIdentity: string | null = null;
const leadCounts = ref<Record<LeadStatus, number> | null>(null);
const notaryCounts = ref<Record<NotaryListStage, number> | null>(null);
const caseCounts = ref<Record<CaseStage, number> | null>(null);
const internalCaseCounts = ref<Record<
  'mine' | 'department',
  Record<CaseStage, number>
> | null>(null);
const calendarCount = ref<number | null>(null);
const dueReminders = ref<DueReminder[]>([]);
const remindersOpen = ref(false);
const remindersExpanded = ref(false);
const remindersUnreadOnly = ref(false);
const reminderError = ref('');
const refundSource = ref<DueReminder | null>(null);
const refundDate = ref('');
const refundNote = ref('');
const refundError = ref('');
const reminderBusy = ref(false);
let reminderRevision = 0;
let reminderTimer: ReturnType<typeof globalThis.setInterval> | undefined;
let reminderNineTimer: ReturnType<typeof globalThis.setTimeout> | undefined;
const unreadReminderCount = computed(
  () => dueReminders.value.filter((item) => item.readAt === null).length,
);
const filteredReminders = computed(() => {
  const sorted = [...dueReminders.value].sort(
    (a, b) => Number(a.readAt !== null) - Number(b.readAt !== null),
  );
  return remindersUnreadOnly.value
    ? sorted.filter((item) => item.readAt === null)
    : sorted;
});
const visibleReminders = computed(() =>
  remindersExpanded.value
    ? filteredReminders.value
    : filteredReminders.value.slice(0, 3),
);
let announcedReminderKeys = new Set<string>();
function reminderKey(item: DueReminder): string {
  return `${item.sourceType}:${item.sourceId}:${item.sourceEpoch}:${item.eventDate}`;
}
let calendarSummaryRevision = 0;
const countRevision = ref(0);
const expandedGroup = ref<
  'cases' | 'department-cases' | 'leads' | 'notary' | 'settings' | null
>(null);
type CaseStageCard = { label: string; stages: readonly CaseStage[] } & (
  | { stage: CaseStage; stageGroup?: never }
  | { stage?: never; stageGroup: CaseStageGroup }
);
const caseStageCards: readonly CaseStageCard[] = [
  { stage: 'PENDING_MATCH', stages: ['PENDING_MATCH'], label: '案件待匹配' },
  {
    stageGroup: 'COMPLAINT_PREPARATION',
    stages: [
      'WAITING_COMPLAINT',
      'WAITING_COMPLAINT_CONFIRMATION',
      'WAITING_COMPLAINT_STAMP',
    ],
    label: '准备起诉文书',
  },
  { stage: 'WAITING_FILING', stages: ['WAITING_FILING'], label: '待提交立案' },
  {
    stage: 'WAITING_FORMAL_ACCEPTANCE',
    stages: ['WAITING_FORMAL_ACCEPTANCE'],
    label: '待正式立案',
  },
  { stage: 'WAITING_HEARING', stages: ['WAITING_HEARING'], label: '待开庭' },
  { stage: 'WAITING_JUDGMENT', stages: ['WAITING_JUDGMENT'], label: '待判决' },
  { stage: 'SECOND_INSTANCE', stages: ['SECOND_INSTANCE'], label: '二审' },
  {
    stageGroup: 'EXECUTION_PREPARATION',
    stages: [
      'WAITING_EXECUTION_DOCUMENTS',
      'WAITING_EXECUTION_CONFIRMATION',
      'WAITING_EXECUTION_STAMP',
    ],
    label: '准备执行文书',
  },
  {
    stage: 'WAITING_EXECUTION_FILING',
    stages: ['WAITING_EXECUTION_FILING'],
    label: '待申请执行',
  },
  { stage: 'EXECUTING', stages: ['EXECUTING'], label: '强制执行中' },
  { stage: 'WAITING_ARCHIVE', stages: ['WAITING_ARCHIVE'], label: '待归档' },
  { stage: 'ARCHIVED', stages: ['ARCHIVED'], label: '已归档' },
];
function caseCardSelected(card: CaseStageCard): boolean {
  return selectedCaseStage.value !== undefined
    ? card.stages.some((stage) => stage === selectedCaseStage.value)
    : card.stageGroup !== undefined &&
        card.stageGroup === selectedCaseStageGroup.value;
}
function caseCardCount(
  card: CaseStageCard,
  view?: 'mine' | 'department',
): number {
  return card.stages.reduce(
    (sum, stage) =>
      sum +
      (view
        ? (internalCaseCounts.value?.[view][stage] ?? 0)
        : (caseCounts.value?.[stage] ?? 0)),
    0,
  );
}
const notaryStageCards: ReadonlyArray<{
  stage: NotaryListStage;
  label: string;
}> = [
  { stage: 'PENDING_EVIDENCE', label: '待取证' },
  { stage: 'WAITING_UNBOX', label: '待取件开箱' },
  { stage: 'UNBOX_REVIEW', label: '开箱待审核' },
  { stage: 'ISSUANCE_DECISION', label: '开箱待确认' },
  { stage: 'WAITING_CERTIFICATE', label: '待出证' },
  { stage: 'WAITING_RETURN', label: '待退货' },
  { stage: 'ARCHIVED', label: '已归档' },
];
const loggingOut = ref(false);
const logoutError = ref('');
const isClient = computed(() => auth.session?.principalType === 'CLIENT');
const isNotary = computed(() => auth.session?.principalType === 'NOTARY');
const isLawyer = computed(() => auth.session?.principalType === 'LAWYER');
const calendarPath = computed(() =>
  isClient.value
    ? '/client/calendar'
    : isLawyer.value
      ? '/lawyer/calendar'
      : '/calendar',
);
const homePath = computed(() =>
  isClient.value
    ? '/client/leads'
    : isNotary.value
      ? '/notary-portal/matters'
      : isLawyer.value
        ? '/lawyer/cases'
        : '/customers',
);

const identity = computed(() =>
  auth.session === null
    ? null
    : `${auth.session.user.id}:${auth.session.principalType}:${auth.session.department?.id ?? ''}:${auth.session.authorizationRevision}`,
);
const calendarIdentity = computed(() => {
  const session = auth.session;
  return session === null
    ? null
    : JSON.stringify([
        session.user.id,
        session.principalType,
        session.department?.id,
        session.customer?.id,
        session.authorizationRevision,
      ]);
});
async function refreshReminders(): Promise<void> {
  const currentIdentity = identity.value;
  const currentRevision = ++reminderRevision;
  if (auth.session?.principalType !== 'INTERNAL' || currentIdentity === null) {
    dueReminders.value = [];
    return;
  }
  try {
    const items = await listDueReminders();
    if (
      currentIdentity === identity.value &&
      currentRevision === reminderRevision
    ) {
      // 新的未读提醒只更新角标，不自动展开浮层：浮层浮在内容之上会拦截
      // 下方列表/表单的点击（运营必须手动关掉才能继续操作）。
      for (const item of items) {
        if (item.readAt === null) announcedReminderKeys.add(reminderKey(item));
      }
      dueReminders.value = items;
      reminderError.value = '';
    }
  } catch {
    if (
      currentIdentity === identity.value &&
      currentRevision === reminderRevision
    )
      reminderError.value = '提醒暂时无法读取';
  }
}
function viewReminder(item: DueReminder): void {
  remindersOpen.value = false;
  if (item.caseId)
    void router.push(`/cases/${encodeURIComponent(item.caseId)}`);
  else if (item.customerId)
    void router.push(`/customers/${encodeURIComponent(item.customerId)}`);
  else if (item.sourceType === 'MANUAL')
    void router.push(
      `/calendar?month=${encodeURIComponent(item.eventDate.slice(0, 7))}`,
    );
}
async function readReminder(item: DueReminder): Promise<void> {
  if (reminderBusy.value) return;
  reminderBusy.value = true;
  try {
    await markReminderRead(item);
    await refreshReminders();
  } catch (error) {
    reminderError.value =
      error instanceof ApiError ? error.message : '标记已读失败';
  } finally {
    reminderBusy.value = false;
  }
}
async function readAllReminders(): Promise<void> {
  if (reminderBusy.value || unreadReminderCount.value === 0) return;
  reminderBusy.value = true;
  reminderError.value = '';
  try {
    const result = await markAllRemindersRead();
    dueReminders.value = dueReminders.value.map((entry) =>
      entry.readAt === null ? { ...entry, readAt: result.readAt } : entry,
    );
    await refreshReminders();
  } catch (error) {
    reminderError.value =
      error instanceof ApiError ? error.message : '一键已读失败';
  } finally {
    reminderBusy.value = false;
  }
}
function openRefund(item: DueReminder): void {
  refundSource.value = item;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const part = (type: string) =>
    parts.find((entry) => entry.type === type)!.value;
  refundDate.value = `${part('year')}-${part('month')}-${part('day')}`;
  refundNote.value = '';
  refundError.value = '';
}
async function saveRefund(): Promise<void> {
  const item = refundSource.value;
  if (!item || reminderBusy.value) return;
  reminderBusy.value = true;
  try {
    await registerRefundApplication(
      item,
      refundDate.value,
      refundNote.value || null,
    );
    refundSource.value = null;
    refundError.value = '';
    notifyWorkflowChanged();
    await refreshReminders();
  } catch (error) {
    refundError.value =
      error instanceof ApiError && error.status === 403
        ? '当前账号无「退费申请登记」权限，请联系管理员开通后重试。'
        : error instanceof ApiError
          ? error.message
          : '登记失败';
  } finally {
    reminderBusy.value = false;
  }
}
function onReminderResume(): void {
  void refreshReminders();
}
function onReminderVisibility(): void {
  if (globalThis.document.visibilityState === 'visible')
    void refreshReminders();
}
function scheduleBeijingNine(): void {
  reminderNineTimer = globalThis.setTimeout(() => {
    void refreshReminders();
    scheduleBeijingNine();
  }, nextBeijingNineDelay(new Date()));
}
watch(
  identity,
  () => {
    dueReminders.value = [];
    announcedReminderKeys = new Set();
    refundSource.value = null;
    remindersOpen.value = false;
    remindersExpanded.value = false;
    remindersUnreadOnly.value = false;
    void refreshReminders();
  },
  { immediate: true },
);
function closeRemindersOnOutsidePointer(event: globalThis.Event): void {
  if (!remindersOpen.value) return;
  const target = event.target;
  if (target instanceof globalThis.Element && target.closest('.app-reminders'))
    return;
  remindersOpen.value = false;
}
function handleGlobalSearchShortcut(event: globalThis.KeyboardEvent): void {
  if (auth.session?.principalType !== 'INTERNAL') return;
  if (
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    !event.shiftKey &&
    event.key.toLowerCase() === 'k'
  ) {
    event.preventDefault();
    searchOpen.value = true;
  }
}
onMounted(() => {
  reminderTimer = globalThis.setInterval(onReminderResume, 60_000);
  scheduleBeijingNine();
  globalThis.window.addEventListener('focus', onReminderResume);
  globalThis.window.addEventListener('online', onReminderResume);
  globalThis.window.addEventListener(workflowChangedEvent, onReminderResume);
  globalThis.window.addEventListener('keydown', handleGlobalSearchShortcut);
  globalThis.document.addEventListener(
    'visibilitychange',
    onReminderVisibility,
  );
  globalThis.document.addEventListener(
    'pointerdown',
    closeRemindersOnOutsidePointer,
  );
});
onBeforeUnmount(() => {
  if (reminderTimer) globalThis.clearInterval(reminderTimer);
  if (reminderNineTimer) globalThis.clearTimeout(reminderNineTimer);
  globalThis.window.removeEventListener('focus', onReminderResume);
  globalThis.window.removeEventListener('online', onReminderResume);
  globalThis.window.removeEventListener(workflowChangedEvent, onReminderResume);
  globalThis.window.removeEventListener('keydown', handleGlobalSearchShortcut);
  globalThis.document.removeEventListener(
    'visibilitychange',
    onReminderVisibility,
  );
  globalThis.document.removeEventListener(
    'pointerdown',
    closeRemindersOnOutsidePointer,
  );
  reminderRevision += 1;
});
watch(
  [calendarIdentity, countRevision],
  async ([currentIdentity], _previous, onCleanup) => {
    calendarCount.value = null;
    if (currentIdentity === null || isNotary.value) return;
    const controller = new AbortController();
    const requestRevision = calendarSummaryRevision;
    let current = true;
    onCleanup(() => {
      current = false;
      controller.abort();
    });
    try {
      const summary = await getCalendarSummary({ signal: controller.signal });
      if (
        current &&
        calendarIdentity.value === currentIdentity &&
        requestRevision === calendarSummaryRevision
      )
        calendarCount.value = summary.metrics.next30.count;
    } catch {
      if (current && requestRevision === calendarSummaryRevision)
        calendarCount.value = null;
    }
  },
  { immediate: true },
);
function acceptCalendarSummary(event: globalThis.Event): void {
  if (calendarIdentity.value === null || isNotary.value) return;
  if (!(event instanceof globalThis.CustomEvent)) return;
  const detail: unknown = event.detail;
  if (
    detail === null ||
    typeof detail !== 'object' ||
    !('identity' in detail) ||
    detail.identity !== calendarIdentity.value ||
    !('count' in detail) ||
    (detail.count !== null &&
      (typeof detail.count !== 'number' ||
        !Number.isSafeInteger(detail.count) ||
        detail.count < 0))
  )
    return;
  calendarSummaryRevision += 1;
  calendarCount.value = detail.count;
}

function createReadNavigation(
  read: (signal: globalThis.AbortSignal) => Promise<boolean>,
  failureMessage: string,
  options: { watchSession?: boolean } = {},
) {
  const visible = ref(false);
  const error = ref('');
  const loading = ref(false);
  const retryRevision = ref(0);
  let deniedIdentity: string | null = null;
  let failedIdentity: string | null = null;
  watch(
    [
      identity,
      () => route.fullPath,
      countRevision,
      retryRevision,
      () => (options.watchSession ? auth.session : null),
    ],
    async (
      [currentIdentity, , , currentRetry, currentSession],
      previous,
      onCleanup,
    ) => {
      loading.value = false;
      if (
        currentIdentity !== previous?.[0] ||
        (options.watchSession && currentSession !== previous?.[4])
      ) {
        visible.value = false;
        error.value = '';
        deniedIdentity = null;
        failedIdentity = null;
      }
      if (
        currentIdentity === null ||
        isClient.value ||
        isNotary.value ||
        isLawyer.value ||
        deniedIdentity === currentIdentity ||
        (failedIdentity === currentIdentity && currentRetry === previous?.[3])
      )
        return;
      const controller = new AbortController();
      let current = true;
      onCleanup(() => {
        current = false;
        controller.abort();
      });
      loading.value = true;
      try {
        const allowed = await read(controller.signal);
        if (!current || identity.value !== currentIdentity) return;
        visible.value = allowed;
        error.value = '';
        failedIdentity = null;
        if (!allowed) deniedIdentity = currentIdentity;
      } catch (cause) {
        if (!current || identity.value !== currentIdentity) return;
        if (cause instanceof ApiError && cause.status === 403) {
          visible.value = false;
          error.value = '';
          deniedIdentity = currentIdentity;
          failedIdentity = null;
        } else {
          error.value = failureMessage;
          failedIdentity = currentIdentity;
        }
      } finally {
        if (current && identity.value === currentIdentity)
          loading.value = false;
      }
    },
    { immediate: true },
  );
  return {
    visible,
    error,
    loading,
    retry: () => {
      if (!loading.value) retryRevision.value += 1;
    },
  };
}
const {
  visible: canViewSettlements,
  error: settlementReadError,
  loading: settlementReadLoading,
  retry: retrySettlements,
} = createReadNavigation(async (signal) => {
  const context = await getSettlementContext({ signal });
  return context.read || context.feeRead;
}, '结算导航暂时无法读取，请重试。');
const { visible: canViewLitigationRefunds } = createReadNavigation(
  async (signal) => {
    return (await getLitigationRefundCapabilities({ signal })).read;
  },
  '诉讼退费导航暂时无法读取，请重试。',
);
const {
  visible: canViewEvidence,
  error: evidenceReadError,
  loading: evidenceReadLoading,
  retry: retryEvidence,
} = createReadNavigation(async (signal) => {
  await listEvidence({ page: 1, pageSize: 1 }, { signal });
  return true;
}, '证物导航暂时无法读取，请重试。');
const {
  visible: canViewReports,
  error: reportsReadError,
  loading: reportsReadLoading,
  retry: retryReports,
} = createReadNavigation(
  async (signal) => (await getReportsCapability({ signal })).canRead,
  '报表导航暂时无法读取，请重试。',
  { watchSession: true },
);
onMounted(() =>
  globalThis.window.addEventListener(
    calendarSummaryReadEvent,
    acceptCalendarSummary,
  ),
);
onBeforeUnmount(() =>
  globalThis.window.removeEventListener(
    calendarSummaryReadEvent,
    acceptCalendarSummary,
  ),
);
const breadcrumbs = computed(() =>
  Array.isArray(route.meta.breadcrumbs)
    ? route.meta.breadcrumbs
        .filter((item): item is string => typeof item === 'string')
        .map((item, index) =>
          isCaseRoute.value && index === 0
            ? selectedCaseView.value === 'mine'
              ? '我的案件'
              : '部门案件'
            : item,
        )
    : [],
);
const isCustomerRoute = computed(() => route.path.startsWith('/customers'));
const isCaseRoute = computed(
  () =>
    route.path === '/cases' ||
    (route.path.startsWith('/cases/') &&
      route.path !== '/cases/external-entry'),
);
const isLawyerCaseRoute = computed(
  () =>
    route.path === '/lawyer/cases' || route.path.startsWith('/lawyer/cases/'),
);
const isCaseContext = computed(
  () => isCaseRoute.value || isLawyerCaseRoute.value,
);
const selectedCaseView = computed(() =>
  isCaseRoute.value && route.query.view === 'department'
    ? 'department'
    : 'mine',
);
const selectedCaseStage = computed(() =>
  isCaseContext.value &&
  typeof route.query.stage === 'string' &&
  route.query.stage !== 'all'
    ? route.query.stage
    : undefined,
);
const selectedCaseStageGroup = computed(() =>
  isCaseContext.value &&
  (route.query.stage === undefined || route.query.stage === 'all') &&
  (route.query.stageGroup === 'COMPLAINT_PREPARATION' ||
    route.query.stageGroup === 'EXECUTION_PREPARATION')
    ? route.query.stageGroup
    : undefined,
);
const allCaseStagesSelected = computed(
  () =>
    isCaseContext.value &&
    (route.query.stage === undefined || route.query.stage === 'all') &&
    route.query.stageGroup === undefined,
);
function caseViewQuery(view: 'mine' | 'department') {
  return {
    view,
    ...(isCaseRoute.value
      ? { stage: route.query.stage, stageGroup: route.query.stageGroup }
      : {}),
  };
}
const isLeadRoute = computed(
  () => route.path === '/leads' || route.path.startsWith('/leads/'),
);
const isNotaryRoute = computed(() => route.path.startsWith('/notary-matters'));
const isSettingsRoute = computed(
  () => route.path === '/notary-offices' || route.path.startsWith('/settings/'),
);
const isClientLeadRoute = computed(() =>
  route.path.startsWith('/client/leads'),
);
const isClientCaseRoute = computed(() =>
  route.path.startsWith('/client/cases'),
);
const isClientNotaryRoute = computed(() =>
  route.path.startsWith('/client/notary-matters'),
);
const selectedLeadStatus = computed(() =>
  typeof route.query.status === 'string' ? route.query.status : undefined,
);
const selectedNotaryStage = computed(() =>
  typeof route.query.stage === 'string' ? route.query.stage : undefined,
);
const leadTotal = computed(() =>
  leadCounts.value === null
    ? null
    : leadStatusCards.reduce(
        (total, card) => total + leadCounts.value![card.status],
        0,
      ),
);
const notaryTotal = computed(() =>
  notaryCounts.value === null
    ? null
    : notaryStageCards.reduce(
        (total, card) => total + notaryCounts.value![card.stage],
        0,
      ),
);
const caseTotal = (view: 'mine' | 'department') =>
  internalCaseCounts.value === null
    ? null
    : Object.values(internalCaseCounts.value[view]).reduce(
        (total, count) => total + count,
        0,
      );
const lawyerCaseTotal = computed(() =>
  caseCounts.value === null
    ? null
    : Object.values(caseCounts.value).reduce(
        (total, count) => total + count,
        0,
      ),
);
const userInitial = computed(
  () => auth.session?.user.displayName.trim().slice(0, 1) || '用',
);

watch(
  () => route.fullPath,
  () => {
    const path = route.path;
    if (path.startsWith('/cases'))
      expandedGroup.value =
        route.query.view === 'department' ? 'department-cases' : 'cases';
    else if (path.startsWith('/notary-matters')) expandedGroup.value = 'notary';
    else if (path.startsWith('/leads')) expandedGroup.value = 'leads';
    else if (path === '/notary-offices' || path.startsWith('/settings/'))
      expandedGroup.value = 'settings';
  },
  { immediate: true },
);

watch(
  identity,
  async (currentIdentity, _previousIdentity, onCleanup) => {
    canViewPeople.value = false;
    canManageLawyerAccounts.value = false;
    if (
      currentIdentity === null ||
      isClient.value ||
      isNotary.value ||
      isLawyer.value
    )
      return;
    const controller = new AbortController();
    let current = true;
    onCleanup(() => {
      current = false;
      controller.abort();
    });
    try {
      await getOrganizationManagementContext({ signal: controller.signal });
      if (current && identity.value === currentIdentity) {
        canViewPeople.value = true;
      }
    } catch {
      if (current) canViewPeople.value = false;
    }
  },
  { immediate: true },
);

watch(
  identity,
  async (currentIdentity, _previous, onCleanup) => {
    canManageLawyerAccounts.value = false;
    if (
      currentIdentity === null ||
      isClient.value ||
      isNotary.value ||
      isLawyer.value
    )
      return;
    const controller = new AbortController();
    let current = true;
    onCleanup(() => {
      current = false;
      controller.abort();
    });
    try {
      await listLawyerAccounts(1, 1, { signal: controller.signal });
      if (current && identity.value === currentIdentity)
        canManageLawyerAccounts.value = true;
    } catch {
      if (current) canManageLawyerAccounts.value = false;
    }
  },
  { immediate: true },
);

watch(
  identity,
  async (currentIdentity, _previous, onCleanup) => {
    canViewLawyerLibrary.value = false;
    if (
      currentIdentity === null ||
      isClient.value ||
      isNotary.value ||
      isLawyer.value
    )
      return;
    const controller = new AbortController();
    let current = true;
    onCleanup(() => {
      current = false;
      controller.abort();
    });
    try {
      await listLawyerProfiles(
        { page: 1, pageSize: 1 },
        { signal: controller.signal },
      );
      if (current && identity.value === currentIdentity)
        canViewLawyerLibrary.value = true;
    } catch {
      if (current) canViewLawyerLibrary.value = false;
    }
  },
  { immediate: true },
);

watch(
  identity,
  async (currentIdentity, _previous, onCleanup) => {
    canViewDeletionLogs.value = false;
    canManageAiSettings.value = false;
    if (
      currentIdentity === null ||
      isClient.value ||
      isNotary.value ||
      isLawyer.value
    )
      return;
    const controller = new AbortController();
    let current = true;
    onCleanup(() => {
      current = false;
      controller.abort();
    });
    const [logsRes, aiRes] = await Promise.allSettled([
      listDeletionAuditLogs(
        { page: 1, pageSize: 1 },
        { signal: controller.signal },
      ),
      getAiSettings({ signal: controller.signal }),
    ]);
    if (current && identity.value === currentIdentity) {
      canViewDeletionLogs.value = logsRes.status === 'fulfilled';
      canManageAiSettings.value = aiRes.status === 'fulfilled';
    }
  },
  { immediate: true },
);

watch(
  identity,
  async (currentIdentity, _previousIdentity, onCleanup) => {
    canViewNotaryOffices.value = false;
    if (
      currentIdentity === null ||
      isClient.value ||
      isNotary.value ||
      isLawyer.value
    )
      return;
    const controller = new AbortController();
    let current = true;
    onCleanup(() => {
      current = false;
      controller.abort();
    });
    try {
      await listNotaryOffices({ signal: controller.signal });
      if (current && identity.value === currentIdentity)
        canViewNotaryOffices.value = true;
    } catch {
      if (current) canViewNotaryOffices.value = false;
    }
  },
  { immediate: true },
);

watch(
  [identity, () => route.fullPath, countRevision],
  async ([currentIdentity], previous, onCleanup) => {
    if (currentIdentity !== previous?.[0]) {
      leadCounts.value = null;
      notaryCounts.value = null;
      canViewNotaryMatters.value = false;
    }
    if (
      currentIdentity === null ||
      isClient.value ||
      isNotary.value ||
      isLawyer.value
    )
      return;
    const controller = new AbortController();
    let current = true;
    onCleanup(() => {
      current = false;
      controller.abort();
    });
    try {
      const [leadResult, notaryResult] = await Promise.allSettled([
        listLeads(1, 1, { signal: controller.signal }, undefined, 'LIBRARY'),
        listNotaryMatters(1, 1, { signal: controller.signal }),
      ]);
      if (!current || identity.value !== currentIdentity) return;
      if (leadResult.status === 'fulfilled')
        leadCounts.value = leadResult.value.counts;
      else leadCounts.value = null;
      if (notaryResult.status === 'fulfilled') {
        notaryCounts.value = notaryResult.value.counts;
        canViewNotaryMatters.value = true;
      } else {
        notaryCounts.value = null;
        canViewNotaryMatters.value = false;
      }
    } catch {
      if (current) {
        leadCounts.value = null;
        notaryCounts.value = null;
      }
    }
  },
  { immediate: true },
);

watch(
  [identity, countRevision, caseReadRevision],
  async ([currentIdentity], previous, onCleanup) => {
    caseCounts.value = null;
    internalCaseCounts.value = null;
    caseReadLoading.value = false;
    if (currentIdentity !== previous?.[0]) {
      canViewCases.value = false;
      caseReadError.value = '';
      deniedCaseIdentity = null;
    }
    if (
      currentIdentity === null ||
      isClient.value ||
      isNotary.value ||
      isLawyer.value ||
      deniedCaseIdentity === currentIdentity
    )
      return;
    const controller = new AbortController();
    let current = true;
    onCleanup(() => {
      current = false;
      controller.abort();
    });
    caseReadLoading.value = true;
    try {
      const [mineResult, departmentResult] = await Promise.all([
        listCases(1, 1, { signal: controller.signal, view: 'mine' }),
        listCases(1, 1, { signal: controller.signal, view: 'department' }),
      ]);
      if (!current || identity.value !== currentIdentity) return;
      internalCaseCounts.value = {
        mine: mineResult.counts,
        department: departmentResult.counts,
      };
      canViewCases.value = true;
      caseReadError.value = '';
    } catch (error) {
      if (!current || identity.value !== currentIdentity) return;
      if (error instanceof ApiError && error.status === 403) {
        canViewCases.value = false;
        caseReadError.value = '';
        deniedCaseIdentity = currentIdentity;
      } else {
        caseReadError.value = '案件导航暂时无法读取，请重试。';
      }
    } finally {
      if (current && identity.value === currentIdentity)
        caseReadLoading.value = false;
    }
  },
  { immediate: true },
);

watch(
  [identity, () => route.fullPath, countRevision],
  async ([currentIdentity], _previous, onCleanup) => {
    if (currentIdentity === null || !isLawyer.value) return;
    const controller = new AbortController();
    let current = true;
    onCleanup(() => {
      current = false;
      controller.abort();
    });
    try {
      const result = await listLawyerCases(1, 1, undefined, {
        signal: controller.signal,
      });
      if (current && identity.value === currentIdentity)
        caseCounts.value = result.counts;
    } catch {
      if (current && identity.value === currentIdentity)
        caseCounts.value = null;
    }
  },
  { immediate: true },
);

function refreshCounters(): void {
  countRevision.value += 1;
}
onMounted(() =>
  globalThis.window.addEventListener(workflowChangedEvent, refreshCounters),
);
onBeforeUnmount(() =>
  globalThis.window.removeEventListener(workflowChangedEvent, refreshCounters),
);

function closeDrawer(): void {
  drawerOpen.value = false;
}
function toggleCaseGroup(group: 'cases' | 'department-cases'): void {
  expandedGroup.value = expandedGroup.value === group ? null : group;
  closeDrawer();
}

async function logout(): Promise<void> {
  if (loggingOut.value) return;
  const logoutSession = auth.session;
  loggingOut.value = true;
  logoutError.value = '';
  try {
    await auth.logout();
    await router.replace('/login');
  } catch (error) {
    if (auth.session !== logoutSession) return;
    if (
      error instanceof ApiError &&
      error.status === 401 &&
      error.code === 'UNAUTHORIZED'
    ) {
      auth.clear();
      setSessionIdentity(null);
      await router.replace('/login');
      return;
    }
    logoutError.value =
      error instanceof ApiError
        ? error.message
        : '退出登录失败，请检查连接后重试';
  } finally {
    loggingOut.value = false;
  }
}
</script>

<template>
  <div class="app-shell" data-test="app-shell">
    <button
      v-if="drawerOpen"
      class="app-sidebar-backdrop"
      type="button"
      aria-label="关闭导航"
      @click="closeDrawer"
    />
    <aside class="app-sidebar" data-test="app-sidebar" :data-open="drawerOpen">
      <RouterLink class="app-brand" :to="homePath" @click="closeDrawer">
        <span class="app-brand__mark" aria-hidden="true">案</span>
        <span>
          <strong>知产案管系统</strong>
          <small>{{
            isClient
              ? '企业审核端'
              : isNotary
                ? '公证处办理端'
                : isLawyer
                  ? '律师办理端'
                  : '业务管理系统'
          }}</small>
        </span>
      </RouterLink>

      <nav v-if="isNotary" class="app-nav" aria-label="公证处导航">
        <p class="app-nav__label">公证处工作台</p>
        <RouterLink
          class="app-nav__item"
          data-test="notary-portal-nav"
          to="/notary-portal/matters"
          @click="closeDrawer"
        >
          <span>公证事项</span>
        </RouterLink>
        <p class="app-nav__label app-nav__label--spaced">系统</p>
        <RouterLink
          class="app-nav__item"
          :class="{ active: route.path === '/settings/password' }"
          data-test="change-password-nav"
          to="/settings/password"
          @click="closeDrawer"
        >
          <span>修改密码</span>
        </RouterLink>
      </nav>
      <nav v-else-if="isLawyer" class="app-nav" aria-label="律师导航">
        <p class="app-nav__label">律师工作台</p>
        <RouterLink
          class="app-nav__item"
          :class="{ active: isLawyerCaseRoute }"
          data-test="lawyer-case-nav"
          to="/lawyer/cases"
          @click="closeDrawer"
        >
          <span>本人案件</span
          ><span v-if="lawyerCaseTotal !== null" class="app-nav__badge">{{
            lawyerCaseTotal
          }}</span>
        </RouterLink>
        <div class="app-subnav" aria-label="本人案件阶段">
          <RouterLink
            class="app-subnav__item"
            :class="{
              active: route.path === '/lawyer/cases' && allCaseStagesSelected,
            }"
            to="/lawyer/cases"
            @click="closeDrawer"
            ><span>全部阶段</span
            ><span v-if="lawyerCaseTotal !== null" class="app-nav__badge">{{
              lawyerCaseTotal
            }}</span></RouterLink
          >
          <div
            v-for="card in caseStageCards"
            :key="card.stageGroup ?? card.stage"
            :data-test="
              card.stageGroup === 'COMPLAINT_PREPARATION'
                ? 'lawyer-complaint-preparation-nav'
                : card.stageGroup === 'EXECUTION_PREPARATION'
                  ? 'lawyer-execution-preparation-nav'
                  : undefined
            "
          >
            <RouterLink
              class="app-subnav__item"
              :class="{
                active: isLawyerCaseRoute && caseCardSelected(card),
              }"
              :data-test="
                card.stageGroup === 'COMPLAINT_PREPARATION'
                  ? 'complaint-preparation-stage'
                  : card.stageGroup === 'EXECUTION_PREPARATION'
                    ? 'execution-preparation-stage'
                    : 'case-stage'
              "
              :to="{
                path: '/lawyer/cases',
                query: {
                  ...(card.stageGroup
                    ? { stageGroup: card.stageGroup }
                    : { stage: card.stage }),
                },
              }"
              @click="closeDrawer"
            >
              <span>{{ card.label }}</span
              ><span v-if="caseCounts" class="app-nav__badge">{{
                caseCardCount(card)
              }}</span>
            </RouterLink>
          </div>
        </div>
        <p class="app-nav__label app-nav__label--spaced">工具栏</p>
        <RouterLink
          class="app-nav__item"
          :class="{ active: route.path === calendarPath }"
          data-test="calendar-nav"
          :to="calendarPath"
          @click="closeDrawer"
          ><span>日历</span
          ><span
            v-if="calendarCount !== null"
            class="app-nav__badge"
            data-test="calendar-count"
            >{{ calendarCount }}</span
          ></RouterLink
        >
        <p class="app-nav__label app-nav__label--spaced">系统</p>
        <RouterLink
          class="app-nav__item"
          :class="{ active: route.path === '/settings/password' }"
          data-test="change-password-nav"
          to="/settings/password"
          @click="closeDrawer"
        >
          <span>修改密码</span>
        </RouterLink>
      </nav>
      <nav v-else class="app-nav" aria-label="主要导航">
        <p class="app-nav__label">工作台</p>
        <div v-if="!isClient" class="app-nav__group">
          <RouterLink
            class="app-nav__item"
            :class="{ active: isLeadRoute }"
            data-test="lead-nav"
            to="/leads"
            @click="closeDrawer"
          >
            <span>线索库</span>
            <span v-if="leadTotal !== null" class="app-nav__badge">{{
              leadTotal
            }}</span>
          </RouterLink>
          <button
            class="app-nav__expand"
            type="button"
            data-test="lead-expand"
            :aria-expanded="expandedGroup === 'leads'"
            aria-label="展开或收起线索库"
            @click="expandedGroup = expandedGroup === 'leads' ? null : 'leads'"
          >
            {{ expandedGroup === 'leads' ? '⌄' : '›' }}
          </button>
        </div>

        <div
          v-if="!isClient && expandedGroup === 'leads'"
          class="app-subnav"
          aria-label="线索状态"
        >
          <RouterLink
            class="app-subnav__item"
            :class="{ active: selectedLeadStatus === undefined }"
            to="/leads"
            @click="closeDrawer"
          >
            <span>全部</span>
            <span v-if="leadTotal !== null" class="app-nav__badge">{{
              leadTotal
            }}</span>
          </RouterLink>
          <RouterLink
            v-for="card in leadStatusCards"
            :key="card.status"
            class="app-subnav__item"
            :class="{ active: selectedLeadStatus === card.status }"
            data-test="lead-counter"
            :to="{ path: '/leads', query: { status: card.status } }"
            @click="closeDrawer"
          >
            <span>{{ card.label }}</span>
            <span v-if="leadCounts" class="app-nav__badge">{{
              leadCounts[card.status]
            }}</span>
          </RouterLink>
        </div>

        <div v-if="!isClient && canViewNotaryMatters" class="app-nav__group">
          <RouterLink
            class="app-nav__item"
            :class="{ active: isNotaryRoute }"
            data-test="notary-nav"
            to="/notary-matters"
            @click="closeDrawer"
          >
            <span>公证阶段</span>
            <span v-if="notaryTotal !== null" class="app-nav__badge">{{
              notaryTotal
            }}</span>
          </RouterLink>
          <button
            class="app-nav__expand"
            type="button"
            data-test="notary-expand"
            :aria-expanded="expandedGroup === 'notary'"
            aria-label="展开或收起公证阶段"
            @click="
              expandedGroup = expandedGroup === 'notary' ? null : 'notary'
            "
          >
            {{ expandedGroup === 'notary' ? '⌄' : '›' }}
          </button>
        </div>
        <div
          v-if="!isClient && canViewNotaryMatters && expandedGroup === 'notary'"
          class="app-subnav"
          aria-label="公证阶段状态"
        >
          <RouterLink
            class="app-subnav__item"
            :class="{
              active: isNotaryRoute && selectedNotaryStage === undefined,
            }"
            to="/notary-matters"
            @click="closeDrawer"
          >
            <span>全部</span
            ><span v-if="notaryTotal !== null" class="app-nav__badge">{{
              notaryTotal
            }}</span>
          </RouterLink>
          <RouterLink
            v-for="card in notaryStageCards"
            :key="card.stage"
            class="app-subnav__item"
            :class="{
              active: isNotaryRoute && selectedNotaryStage === card.stage,
            }"
            data-test="notary-counter"
            :to="{ path: '/notary-matters', query: { stage: card.stage } }"
            @click="closeDrawer"
          >
            <span>{{ card.label }}</span
            ><span v-if="notaryCounts" class="app-nav__badge">{{
              notaryCounts[card.stage]
            }}</span>
          </RouterLink>
        </div>

        <div
          v-if="!isClient && caseReadError"
          class="app-nav__status"
          data-test="case-nav-error"
          role="status"
        >
          <p>{{ caseReadError }}</p>
          <ElButton
            text
            size="small"
            data-test="case-nav-retry"
            :loading="caseReadLoading"
            :disabled="caseReadLoading"
            @click="caseReadRevision += 1"
            >重新读取案件导航</ElButton
          >
        </div>
        <div v-if="!isClient && canViewCases" class="app-nav__group">
          <RouterLink
            class="app-nav__item"
            :class="{ active: isCaseRoute && selectedCaseView === 'mine' }"
            data-test="case-view-mine"
            data-case-view="mine"
            :aria-expanded="expandedGroup === 'cases'"
            :to="{ path: '/cases', query: { ...caseViewQuery('mine') } }"
            @click="toggleCaseGroup('cases')"
          >
            <span>我的案件</span
            ><span v-if="caseTotal('mine') !== null" class="app-nav__badge">{{
              caseTotal('mine')
            }}</span
            ><span class="app-nav__chevron" aria-hidden="true">{{
              expandedGroup === 'cases' ? '⌄' : '›'
            }}</span>
          </RouterLink>
        </div>
        <div
          v-if="
            !isClient &&
            canViewCases &&
            expandedGroup === 'cases' &&
            selectedCaseView === 'mine'
          "
          class="app-subnav"
          aria-label="案件范围与阶段"
        >
          <RouterLink
            class="app-subnav__item"
            :class="{
              active:
                isCaseRoute &&
                selectedCaseView === 'mine' &&
                allCaseStagesSelected,
            }"
            :to="{ path: '/cases', query: { view: 'mine' } }"
            @click="closeDrawer"
            ><span>全部阶段</span
            ><span v-if="caseTotal('mine') !== null" class="app-nav__badge">{{
              caseTotal('mine')
            }}</span></RouterLink
          >
          <RouterLink
            v-for="card in caseStageCards"
            :key="card.stageGroup ?? card.stage"
            class="app-subnav__item"
            :data-test="
              card.stageGroup === 'COMPLAINT_PREPARATION'
                ? 'complaint-preparation-stage'
                : card.stageGroup === 'EXECUTION_PREPARATION'
                  ? 'execution-preparation-stage'
                  : 'case-stage'
            "
            :class="{
              active:
                isCaseRoute &&
                selectedCaseView === 'mine' &&
                caseCardSelected(card),
            }"
            :to="{
              path: '/cases',
              query: {
                view: 'mine',
                ...(card.stageGroup
                  ? { stageGroup: card.stageGroup }
                  : { stage: card.stage }),
              },
            }"
            @click="closeDrawer"
            ><span>{{ card.label }}</span
            ><span v-if="internalCaseCounts" class="app-nav__badge">{{
              caseCardCount(card, 'mine')
            }}</span></RouterLink
          >
        </div>
        <div v-if="canViewCases" class="app-nav__group">
          <RouterLink
            v-if="canViewCases"
            class="app-nav__item"
            :class="{
              active: isCaseRoute && selectedCaseView === 'department',
            }"
            data-test="case-view-department"
            :aria-expanded="expandedGroup === 'department-cases'"
            data-case-view="department"
            :to="{ path: '/cases', query: { ...caseViewQuery('department') } }"
            @click="toggleCaseGroup('department-cases')"
            ><span>部门案件</span
            ><span
              v-if="caseTotal('department') !== null"
              class="app-nav__badge"
              >{{ caseTotal('department') }}</span
            ><span class="app-nav__chevron" aria-hidden="true">{{
              expandedGroup === 'department-cases' ? '⌄' : '›'
            }}</span></RouterLink
          >
        </div>
        <div
          v-if="
            !isClient && canViewCases && expandedGroup === 'department-cases'
          "
          class="app-subnav"
          aria-label="案件范围与阶段"
        >
          <RouterLink
            class="app-subnav__item"
            :class="{
              active:
                isCaseRoute &&
                selectedCaseView === 'department' &&
                allCaseStagesSelected,
            }"
            :to="{ path: '/cases', query: { view: 'department' } }"
            @click="closeDrawer"
            ><span>全部阶段</span
            ><span
              v-if="caseTotal('department') !== null"
              class="app-nav__badge"
              >{{ caseTotal('department') }}</span
            ></RouterLink
          >
          <RouterLink
            v-for="card in caseStageCards"
            :key="card.stageGroup ?? card.stage"
            class="app-subnav__item"
            :data-test="
              card.stageGroup === 'COMPLAINT_PREPARATION'
                ? 'complaint-preparation-stage'
                : card.stageGroup === 'EXECUTION_PREPARATION'
                  ? 'execution-preparation-stage'
                  : 'case-stage'
            "
            :class="{
              active:
                isCaseRoute &&
                selectedCaseView === 'department' &&
                caseCardSelected(card),
            }"
            :to="{
              path: '/cases',
              query: {
                view: 'department',
                ...(card.stageGroup
                  ? { stageGroup: card.stageGroup }
                  : { stage: card.stage }),
              },
            }"
            @click="closeDrawer"
            ><span>{{ card.label }}</span
            ><span v-if="internalCaseCounts" class="app-nav__badge">{{
              caseCardCount(card, 'department')
            }}</span></RouterLink
          >
        </div>
        <RouterLink
          v-if="isClient"
          class="app-nav__item"
          :class="{ active: isClientLeadRoute }"
          data-test="client-lead-nav"
          to="/client/leads"
          @click="closeDrawer"
        >
          <span>线索审核</span>
        </RouterLink>
        <RouterLink
          v-if="isClient"
          class="app-nav__item"
          :class="{ active: isClientCaseRoute }"
          data-test="client-case-nav"
          to="/client/cases"
          @click="closeDrawer"
          ><span>案件</span></RouterLink
        >
        <RouterLink
          v-if="isClient"
          class="app-nav__item"
          :class="{ active: isClientNotaryRoute }"
          data-test="client-notary-nav"
          to="/client/notary-matters"
          @click="closeDrawer"
        >
          <span>公证审核</span>
        </RouterLink>

        <p class="app-nav__label app-nav__label--spaced">工具栏</p>
        <RouterLink
          v-if="!isNotary"
          class="app-nav__item"
          :class="{ active: route.path === calendarPath }"
          data-test="calendar-nav"
          :to="calendarPath"
          @click="closeDrawer"
          ><span>日历</span
          ><span
            v-if="calendarCount !== null"
            class="app-nav__badge"
            data-test="calendar-count"
            >{{ calendarCount }}</span
          ></RouterLink
        >
        <RouterLink
          v-if="canViewReports"
          class="app-nav__item"
          :class="{ active: route.path === '/reports' }"
          data-test="reports-nav"
          to="/reports"
          @click="closeDrawer"
          ><span>数据报表</span></RouterLink
        >
        <div v-if="reportsReadError" data-test="reports-nav-error">
          <p role="alert">{{ reportsReadError }}</p>
          <ElButton
            data-test="reports-nav-retry"
            :disabled="reportsReadLoading"
            @click="retryReports"
            >重新读取报表导航</ElButton
          >
        </div>
        <RouterLink
          v-if="!isClient && (canViewSettlements || canViewLitigationRefunds)"
          class="app-nav__item"
          :class="{ active: route.path === '/settlements' }"
          data-test="settlement-nav"
          :to="
            canViewSettlements
              ? '/settlements'
              : { path: '/settlements', query: { tab: 'refunds' } }
          "
          @click="closeDrawer"
          ><span>结算中心</span></RouterLink
        >
        <div v-if="settlementReadError" data-test="settlement-nav-error">
          <p role="alert">{{ settlementReadError }}</p>
          <ElButton
            data-test="settlement-nav-retry"
            :disabled="settlementReadLoading"
            @click="retrySettlements"
            >重新读取结算导航</ElButton
          >
        </div>
        <RouterLink
          v-if="canViewEvidence"
          class="app-nav__item"
          :class="{ active: route.path === '/evidence' }"
          data-test="evidence-nav"
          to="/evidence"
          @click="closeDrawer"
          ><span>证物管理</span></RouterLink
        >
        <div v-if="evidenceReadError" data-test="evidence-nav-error">
          <p role="alert">{{ evidenceReadError }}</p>
          <ElButton
            data-test="evidence-nav-retry"
            :disabled="evidenceReadLoading"
            @click="retryEvidence"
            >重新读取证物导航</ElButton
          >
        </div>
        <RouterLink
          v-if="!isClient"
          class="app-nav__item"
          :class="{ active: isCustomerRoute }"
          data-test="customer-nav"
          to="/customers"
          @click="closeDrawer"
        >
          <span>客户管理</span>
        </RouterLink>

        <p class="app-nav__label app-nav__label--spaced">系统</p>
        <button
          class="app-nav__item app-nav__settings"
          type="button"
          data-test="settings-expand"
          :class="{ active: isSettingsRoute }"
          :aria-expanded="expandedGroup === 'settings'"
          @click="
            expandedGroup = expandedGroup === 'settings' ? null : 'settings'
          "
        >
          <span>设置</span>
          <span class="app-nav__chevron" aria-hidden="true">{{
            expandedGroup === 'settings' ? '⌄' : '›'
          }}</span>
        </button>
        <div v-if="expandedGroup === 'settings'" class="app-subnav">
          <RouterLink
            v-if="!isClient && canViewNotaryOffices"
            class="app-subnav__item"
            :class="{ active: route.path === '/notary-offices' }"
            data-test="notary-offices-nav"
            to="/notary-offices"
            @click="closeDrawer"
          >
            <span>公证处</span>
          </RouterLink>
          <RouterLink
            v-if="!isClient && canViewPeople"
            class="app-subnav__item"
            :class="{ active: route.path === '/settings/people-access' }"
            data-test="people-access-nav"
            to="/settings/people-access"
            @click="closeDrawer"
          >
            <span>人员与权限</span>
          </RouterLink>
          <RouterLink
            v-if="!isClient && canViewLawyerLibrary"
            class="app-subnav__item"
            :class="{ active: route.path === '/settings/lawyer-profiles' }"
            data-test="lawyer-library-nav"
            to="/settings/lawyer-profiles"
            @click="closeDrawer"
            ><span>律师库</span></RouterLink
          >
          <RouterLink
            v-if="!isClient && canManageLawyerAccounts"
            class="app-subnav__item"
            :class="{ active: route.path === '/settings/lawyer-accounts' }"
            data-test="lawyer-accounts-nav"
            to="/settings/lawyer-accounts"
            @click="closeDrawer"
            ><span>律师账号</span></RouterLink
          >
          <RouterLink
            v-if="!isClient && canViewDeletionLogs"
            class="app-subnav__item"
            :class="{
              active: route.path === '/settings/deletion-audit-logs',
            }"
            data-test="deletion-audit-logs-nav"
            to="/settings/deletion-audit-logs"
            @click="closeDrawer"
            ><span>删除日志</span></RouterLink
          >
          <RouterLink
            v-if="!isClient && canManageAiSettings"
            class="app-subnav__item"
            :class="{ active: route.path === '/settings/ai-model' }"
            data-test="ai-settings-nav"
            to="/settings/ai-model"
            @click="closeDrawer"
            ><span>大模型配置</span></RouterLink
          >
          <RouterLink
            class="app-subnav__item"
            :class="{ active: route.path === '/settings/password' }"
            data-test="change-password-nav"
            to="/settings/password"
            @click="closeDrawer"
            ><span>修改密码</span></RouterLink
          >
        </div>
      </nav>

      <footer v-if="auth.session" class="app-user">
        <span class="app-user__avatar" aria-hidden="true">{{
          userInitial
        }}</span>
        <span class="app-user__identity">
          <strong>{{ auth.session.user.displayName }}</strong>
          <small>{{
            auth.session.customer?.name ??
            auth.session.department?.name ??
            auth.session.notaryOffice?.name ??
            (isLawyer ? '律师工作台' : '')
          }}</small>
        </span>
        <ElButton
          text
          data-test="logout"
          :loading="loggingOut"
          :disabled="loggingOut"
          aria-label="退出登录"
          @click="logout"
          >退出</ElButton
        >
        <p
          v-if="logoutError"
          class="app-user__error"
          role="alert"
          data-test="logout-error"
        >
          {{ logoutError }}
        </p>
      </footer>
    </aside>

    <div class="app-main">
      <header class="app-topbar">
        <button
          class="mobile-nav-toggle"
          data-test="mobile-nav-toggle"
          type="button"
          :aria-expanded="drawerOpen"
          aria-label="打开导航"
          @click="drawerOpen = !drawerOpen"
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M3 5h14M3 10h14M3 15h14" />
          </svg>
        </button>
        <nav
          class="app-breadcrumbs"
          data-test="breadcrumbs"
          aria-label="面包屑"
        >
          <template
            v-for="(item, index) in breadcrumbs"
            :key="`${item}-${index}`"
          >
            <span
              v-if="index > 0"
              class="app-breadcrumbs__separator"
              aria-hidden="true"
              >/</span
            >
            <span :class="{ current: index === breadcrumbs.length - 1 }">{{
              item
            }}</span>
          </template>
        </nav>
        <div id="module-list-search" class="app-list-search" />
        <div
          v-if="auth.session?.principalType === 'INTERNAL'"
          class="app-topbar__actions"
        >
          <button
            type="button"
            class="app-search-trigger"
            data-test="global-search-trigger"
            @click="searchOpen = true"
          >
            <span>快速搜索</span>
            <kbd>Ctrl K</kbd>
          </button>
          <div class="app-reminders">
            <button
              type="button"
              class="app-reminders__toggle"
              :aria-expanded="remindersOpen"
              @click="
                remindersOpen = !remindersOpen;
                if (remindersOpen) refreshReminders();
              "
            >
              提醒
              <span v-if="unreadReminderCount > 0">{{
                unreadReminderCount
              }}</span>
            </button>
            <section
              v-if="remindersOpen"
              class="app-reminders__panel"
              aria-label="到期提醒"
            >
              <header>
                <strong>到期提醒</strong>
                <div class="app-reminders__header-actions">
                  <button
                    type="button"
                    @click="
                      remindersOpen = false;
                      remindersExpanded = false;
                    "
                  >
                    关闭
                  </button>
                  <button
                    v-if="dueReminders.length > 0"
                    type="button"
                    data-test="reminders-unread-filter"
                    @click="remindersUnreadOnly = !remindersUnreadOnly"
                  >
                    {{ remindersUnreadOnly ? '查看全部' : '仅看未读' }}
                  </button>
                  <button
                    v-if="unreadReminderCount > 0"
                    type="button"
                    data-test="mark-all-reminders-read"
                    :disabled="reminderBusy"
                    @click="readAllReminders"
                  >
                    {{ reminderBusy ? '处理中…' : '一键已读所有' }}
                  </button>
                </div>
              </header>
              <p v-if="reminderError" role="alert">{{ reminderError }}</p>
              <p v-if="dueReminders.length === 0">暂无到期事项</p>
              <p
                v-else-if="filteredReminders.length === 0"
                data-test="reminders-filter-empty"
              >
                暂无未读提醒
              </p>
              <ul v-else>
                <li v-for="item in visibleReminders" :key="reminderKey(item)">
                  <span>{{ item.title }} · {{ item.dueAt.slice(0, 10) }}</span>
                  <small v-if="item.note">{{ item.note }}</small>
                  <button type="button" @click="viewReminder(item)">
                    查看
                  </button>
                  <span v-if="item.readAt">已读</span>
                  <button
                    v-else
                    type="button"
                    :disabled="reminderBusy"
                    @click="readReminder(item)"
                  >
                    标记已读
                  </button>
                  <button
                    v-if="
                      item.sourceType === 'FIRST_INSTANCE_JUDGMENT' ||
                      item.sourceType === 'SECOND_INSTANCE_RESULT'
                    "
                    type="button"
                    @click="openRefund(item)"
                  >
                    登记已申请
                  </button>
                </li>
              </ul>
              <button
                v-if="filteredReminders.length > 3"
                type="button"
                class="app-reminders__expand"
                data-test="reminders-expand-toggle"
                @click="remindersExpanded = !remindersExpanded"
              >
                {{
                  remindersExpanded
                    ? '收起部分提醒'
                    : `展开查看全部（另有 ${filteredReminders.length - 3} 条）`
                }}
              </button>
              <div v-if="refundSource" class="app-reminders__refund">
                <strong>登记真实申请</strong>
                <label
                  >申请日期 <input v-model="refundDate" type="date"
                /></label>
                <label
                  >备注 <input v-model="refundNote" maxlength="1000"
                /></label>
                <p v-if="refundError" role="alert">{{ refundError }}</p>
                <button
                  type="button"
                  :disabled="reminderBusy"
                  @click="saveRefund"
                >
                  保存
                </button>
                <button type="button" @click="refundSource = null">取消</button>
              </div>
            </section>
          </div>
        </div>
      </header>
      <main
        class="app-content"
        :class="{
          'app-content--case-workspace': route.meta.caseWorkspace === true,
        }"
      >
        <slot />
      </main>
    </div>
    <GlobalSearchDialog
      v-if="auth.session?.principalType === 'INTERNAL'"
      :open="searchOpen"
      @close="searchOpen = false"
    />
  </div>
</template>
