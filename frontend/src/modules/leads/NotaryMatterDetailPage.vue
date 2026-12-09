<script setup lang="ts">
import FieldValue from '../../components/FieldValue.vue';
import {
  ElDropdown,
  ElDropdownItem,
  ElDropdownMenu,
} from 'element-plus/es/components/dropdown/index.mjs';
import { displayValue, isEmptyDisplay } from '../../utils/display-value';
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import {
  RouterLink,
  useRoute,
  useRouter,
  onBeforeRouteLeave,
  onBeforeRouteUpdate,
} from 'vue-router';
import { ElButton } from 'element-plus/es/components/button/index.mjs';
import { ElDrawer } from 'element-plus/es/components/drawer/index.mjs';
import { ElInput } from 'element-plus/es/components/input/index.mjs';
import { ApiError } from '../../api/http';
import {
  labelLeadPlatform,
  leadCaseTypeLabels,
  leadInfringementTypeLabels,
  leadSourceLabels,
} from './lead-options';
import { useAuthStore } from '../../stores/auth';
import { listReturnPath } from '../../app/list-row-navigation';
import { downloadMaterialVersion } from '../../api/materials';
import MaterialPreviewDialog from '../../app/MaterialPreviewDialog.vue';
import NotaryOpeningPhotoGallery from './NotaryOpeningPhotoGallery.vue';
import LegacyAttachmentsSection from '../../components/LegacyAttachmentsSection.vue';
import ProductLegacyAttachmentsCell from '../../components/ProductLegacyAttachmentsCell.vue';
import type { LegacyAttachmentItem } from '../../api/legacy-attachments';
import {
  deleteNotaryMatter,
  setNotarySampleFeeRefund,
  getNotaryMatter,
  getNotarySampleFeeRefund,
  normalizeRefundAmount,
  updateNotaryRoutineProfile,
  type RoutineBusinessEditInput,
  type NotaryMatterDetail,
  type NotaryReturnChoice,
  type NotaryReturnAmountSummary,
  type NotarySampleFeeRefundSummary,
} from '../../api/notary';
import { createListWorkflowContext } from '../../app/list-workflow-context';
import NotaryMatterWorkflowPanel from './NotaryMatterWorkflowPanel.vue';
import NotaryRecordCorrectionPanel from './NotaryRecordCorrectionPanel.vue';
import RoutineBusinessEditor from './RoutineBusinessEditor.vue';
import { resolveProductLink } from './product-url';
const route = useRoute();
const router = useRouter();
const returnTo = computed(() =>
  listReturnPath(route.query.returnTo, '/notary-matters'),
);
const auth = useAuthStore();
const actorKey = computed(() =>
  [
    auth.session?.user.id ?? '',
    auth.session?.principalType ?? '',
    auth.session?.department?.id ?? '',
    auth.session?.authorizationRevision ?? '',
  ].join(':'),
);
function currentMatterId(): string {
  return typeof route.params.id === 'string' ? route.params.id.trim() : '';
}
const requestScopeKey = computed(
  () => currentMatterId() + ':' + actorKey.value,
);
let contextGeneration = 0;
let request: AbortController | undefined;
let correctionRefreshRequest: AbortController | undefined;
let routineRequest: AbortController | undefined;
const routineEditing = ref(false);
const routineSaving = ref(false);
const routineUnknown = ref(false);
const routineError = ref('');
const legacySaving = ref(false);
const legacyError = ref('');
const emptyLegacyForm = () => ({
  notarizationType: '',
  notarizationPlatform: '',
  notarizationNumber: '',
  notaryOffice: '',
  uploadOn: '',
  forensicsOpenOn: '',
  forensicsConfirmOn: '',
  forensicsApproveOn: '',
  forensicsIssueOn: '',
  senderName: '',
  senderPhone: '',
  senderAddress: '',
  senderTracking: '',
  checkOpinion: '',
  checkNote: '',
  checkResult: '',
  checkInfo: '',
});
const legacyForm = ref(emptyLegacyForm());
const legacyInitial = ref(emptyLegacyForm());
const downloadRequests = new Set<AbortController>();
const state = ref<'loading' | 'ready' | 'missing' | 'failed'>('loading');
type DetailElement = InstanceType<typeof globalThis.HTMLElement>;
const detailRoot = ref<DetailElement>();
const matter = ref<NotaryMatterDetail>();
const openingPhotoPreview = ref<{
  materialId: string;
  contentVersionId: string;
  filename: string;
} | null>(null);
const selectedProductRows = computed(() =>
  (matter.value?.selectedProducts ?? []).map((product) => ({
    ...product,
    link: resolveProductLink(product.url),
  })),
);
const correctionPanel = ref<{ canLeave: () => boolean }>();
const correctionLocked = ref(false);
const correctionRefreshing = ref(false);
const correctionRefreshError = ref(false);
const downloadError = ref('');
const legacyAttachments = ref<LegacyAttachmentItem[]>([]);
const tortAttachmentsByLegacyId = computed(() => {
  const map = new Map<string, LegacyAttachmentItem[]>();
  for (const item of legacyAttachments.value) {
    if (item.categoryCode !== 'CASE_TORT_TORT_FILE' || !item.legacyOwnerId)
      continue;
    const list = map.get(item.legacyOwnerId);
    if (list) list.push(item);
    else map.set(item.legacyOwnerId, [item]);
  }
  return map;
});
const hasProcurementColumns = computed(() =>
  (matter.value?.selectedProducts ?? []).some(
    (product) =>
      Boolean(product.orderSpecs) ||
      (product.orderAmount !== null && product.orderAmount !== undefined) ||
      Boolean(product.orderExpress) ||
      Boolean(product.orderTracking) ||
      Boolean(product.orderStatus) ||
      Boolean(product.exhibitNumber) ||
      Boolean(product.exhibitShelf) ||
      Boolean(product.exhibitOutbound) ||
      (product.returnAmount !== null && product.returnAmount !== undefined) ||
      (product.returnShipping !== null &&
        product.returnShipping !== undefined) ||
      Boolean(product.tortNotes),
  ),
);

const glance = computed(() => {
  const current = matter.value;
  if (!current) return [];
  const legacy = current.legacyNotarization;
  const certificate = current.certificateSummary;
  const confirmedTotal = current.detailFacts
    ? current.detailFacts.feeTotals.confirmedTotal === null
      ? '尚未完整确认'
      : `${current.detailFacts.feeTotals.confirmedTotal} 元`
    : null;
  return [
    { key: 'shop', label: '店铺名', value: current.sourceSummary.shopName },
    {
      key: 'type',
      label: '公证类型／平台',
      value: legacy
        ? `${legacy.type ? (legacyNotarizationTypeLabels[legacy.type] ?? legacy.type) : '—'}／${
            legacy.platform
              ? (legacyNotarizationPlatformLabels[legacy.platform] ??
                legacy.platform)
              : '—'
          }`
        : '—',
    },
    {
      key: 'number',
      label: '公证书编号',
      value: certificate?.certificateNo ?? legacy?.number ?? null,
    },
    {
      key: 'issued',
      label: '出证日期',
      value: certificate?.certificateDate ?? legacy?.issueOn ?? null,
    },
    { key: 'fees', label: '已确认费用总额', value: confirmedTotal ?? null },
  ];
});

const disclosureFiles = computed(() =>
  (matter.value?.certificateFiles ?? []).filter(
    (file) => file.purpose === 'NOTARY_DISCLOSURE',
  ),
);
const hasAnyRecord = computed(() => {
  const m = matter.value;
  if (!m) return false;
  return Boolean(
    m.detailFacts ||
    m.evidence ||
    m.reviewDecision ||
    m.issuanceDecision ||
    m.returnArchive ||
    legacyAttachments.value.length > 0,
  );
});

const workflowGuidance = computed(() => {
  const current = matter.value;
  if (!current) return { text: '' };
  const unavailable = '当前记录未提供本账号的办理入口，请刷新核对最新记录。';
  switch (current.stage) {
    case 'PENDING_EVIDENCE':
      return {
        text: '下一步由运营登记真实取证日期、样品费及物流，保存后进入开箱环节。',
        ...(current.capabilities.recordEvidence
          ? { anchor: 'evidence-form', action: '填写取证物流' }
          : { text: `由运营核对取证物流。${unavailable}` }),
      };
    case 'WAITING_UNBOX':
      return {
        text: '下一步由公证处在公证处办理端登记开箱材料；获授权的运营也可在本页登记。',
        ...(current.capabilities.recordOpening
          ? { anchor: 'opening-form', action: '填写开箱材料' }
          : {}),
      };
    case 'UNBOX_REVIEW':
      return {
        text: '下一步由客户在客户办理端审核开箱材料；获授权的运营也可在本页办理开箱审核。',
        ...(current.capabilities.reviewOpening
          ? { anchor: 'review-form', action: '查看并审核开箱材料' }
          : {}),
      };
    case 'ISSUANCE_DECISION':
      return {
        text: '下一步由运营根据审核结论决定是否出证；不出证将进入退货归档分支。',
        ...(current.capabilities.decideIssuance
          ? { anchor: 'issuance-form', action: '办理出证决定' }
          : { text: `下一步由运营决定是否出证。${unavailable}` }),
      };
    case 'WAITING_CERTIFICATE':
      return {
        text: '下一步登记真实公证书、材料和费用；获授权的运营可在本页代办公证处出证。',
        ...(current.capabilities.proxyIssueCertificate
          ? { anchor: 'certificate', action: '填写出证' }
          : {}),
      };
    case 'WAITING_RETURN':
      return {
        text: '已决定不出证，下一步由运营办理退货归档，按实际情况记录退货、保留或仅退款。',
        ...(current.capabilities.archiveReturn
          ? { anchor: 'return-archive-form', action: '填写退货归档资料' }
          : {
              text: `已决定不出证，下一步由运营核对退货归档安排。${unavailable}`,
            }),
      };
    case 'ARCHIVED':
      return {
        text: current.linkedCase
          ? '公证事项已归档，下一步由运营进入下方案件，按案件当前阶段继续办理。'
          : current.certificateSummary
            ? '公证事项已出证归档，由运营核对案件后续安排。当前没有可展示的关联案件入口，请刷新核对记录。'
            : '公证事项已归档，本次公证流程结束；归档结论见下方记录。',
      };
  }
  return { text: '当前阶段未提供办理说明，请刷新核对当前事项记录。' };
});

function feeLabel(
  fee: NotaryMatterDetail['fees']['notary'] | undefined,
): string {
  if (!fee) return '—';
  return fee.state === 'KNOWN'
    ? `${fee.amount} 元`
    : fee.state === 'PENDING'
      ? '待定'
      : '—';
}

function formatTime(value: string): string {
  return new Date(value).toLocaleString('zh-CN', {
    timeZone: 'Asia/Shanghai',
    hour12: false,
  });
}

function returnChoiceLabel(choice: NotaryReturnChoice | null): string {
  if (!choice) return '';
  return choice === 'RETURN'
    ? '退货并退款'
    : choice === 'KEEP'
      ? '保留商品，不退款'
      : '不寄回商品，只退款';
}
function archiveTypeLabel(type: string | null | undefined): string {
  return (
    (
      {
        LINK_REMOVED: '链接下架',
        NO_INFRINGEMENT_INFORMATION: '无侵权信息',
        NO_EVIDENCE: '不取证',
        NOT_SHIPPED_REFUND_ONLY: '不发货-仅退款',
        RECEIVED_KEEP: '收到货-不退货',
        RECEIVED_RETURN_REFUND: '收到货-退货退款',
      } as Record<string, string>
    )[type ?? ''] ?? ''
  );
}

function returnPartyLabel(kind: string | null): string {
  return kind === 'CUSTOMER'
    ? '客户'
    : kind === 'FIRM'
      ? '我方'
      : kind === 'MERCHANT'
        ? '商家／平台'
        : kind === 'OTHER'
          ? '其他'
          : '';
}

function returnAmountLabel(
  label: string,
  amount: NotaryReturnAmountSummary | null,
): string {
  if (!amount) return `${label}：不适用`;
  if (amount.state === 'PENDING') return `${label}：待定`;
  const party = amount.partyKind
    ? `；${amount.partyKind === 'OTHER' ? amount.partyName : returnPartyLabel(amount.partyKind)}`
    : '';
  return `${label}：${amount.amount} 元${party}`;
}

async function downloadMaterial(
  materialId: string,
  contentVersionId: string,
): Promise<void> {
  const generation = contextGeneration;
  const controller = new AbortController();
  downloadRequests.add(controller);
  downloadError.value = '';
  try {
    await downloadMaterialVersion(
      materialId,
      contentVersionId,
      controller.signal,
    );
  } catch {
    if (controller.signal.aborted || generation !== contextGeneration) return;
    downloadError.value = '附件下载失败，请稍后重试';
  } finally {
    downloadRequests.delete(controller);
  }
}
// 样品费退款：只有待退货阶段可登记，登记后不回退流程、只影响样品费净值。
const sampleRefund = ref<NotarySampleFeeRefundSummary | null>(null);
const refundOpen = ref(false);
const refundAmount = ref('');
const refundNote = ref('');
const refundBusy = ref(false);
const refundError = ref('');

async function loadSampleRefunds(id: string): Promise<void> {
  try {
    sampleRefund.value = await getNotarySampleFeeRefund(id);
  } catch {
    sampleRefund.value = null;
  }
}

function openSampleRefundFromWorkflow(): void {
  if (sampleRefund.value?.canRefund) refundOpen.value = true;
  void nextTick(() =>
    globalThis.document
      .querySelector('[data-test="notary-fee-summary"]')
      ?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }),
  );
}

function formatRefundAmount(): void {
  const normalized = normalizeRefundAmount(refundAmount.value);
  if (normalized !== null) refundAmount.value = normalized;
}

async function submitSampleRefund(): Promise<void> {
  const matterId = currentMatterId();
  if (refundBusy.value || !matterId) return;
  refundError.value = '';
  refundBusy.value = true;
  try {
    await setNotarySampleFeeRefund(matterId, {
      amount: refundAmount.value.trim(),
      ...(refundNote.value.trim() ? { note: refundNote.value.trim() } : {}),
    });
    refundOpen.value = false;
    refundNote.value = '';
    await load();
  } catch (error) {
    refundError.value =
      error instanceof ApiError ? error.message : '保存失败，请重试';
  } finally {
    refundBusy.value = false;
  }
}

/** 打开编辑时预填当前退款金额，便于直接改值。 */
function toggleSampleRefund(): void {
  if (!refundOpen.value)
    refundAmount.value = sampleRefund.value?.refundAmount ?? '';
  refundOpen.value = !refundOpen.value;
}

async function load(): Promise<boolean> {
  const generation = contextGeneration;
  const matterId = currentMatterId();
  request?.abort();
  if (!matterId) {
    state.value = 'loading';
    matter.value = undefined;
    return false;
  }
  const controller = new AbortController();
  request = controller;
  state.value = 'loading';
  matter.value = undefined;
  if (!auth.session || auth.session.principalType !== 'INTERNAL') {
    state.value = 'missing';
    return false;
  }
  try {
    const current = await getNotaryMatter(matterId, {
      signal: controller.signal,
    });
    if (controller.signal.aborted || generation !== contextGeneration)
      return false;
    matter.value = current;
    state.value = 'ready';
    await loadSampleRefunds(current.id);
    return generation === contextGeneration && !controller.signal.aborted;
  } catch (error) {
    if (controller.signal.aborted || generation !== contextGeneration)
      return false;
    state.value =
      error instanceof ApiError && error.code === 'RESOURCE_NOT_FOUND'
        ? 'missing'
        : 'failed';
    return false;
  }
}
async function refreshCorrectionFacts(): Promise<void> {
  const matterId = currentMatterId();
  if (correctionRefreshing.value || !matterId) return;
  const generation = contextGeneration;
  const controller = new AbortController();
  correctionRefreshRequest = controller;
  correctionRefreshing.value = true;
  correctionRefreshError.value = false;
  try {
    const fresh = await getNotaryMatter(matterId, {
      signal: controller.signal,
    });
    if (
      controller.signal.aborted ||
      generation !== contextGeneration ||
      currentMatterId() !== matterId ||
      !auth.session ||
      auth.session.principalType !== 'INTERNAL'
    )
      return;
    matter.value = fresh;
    state.value = 'ready';
  } catch {
    // Keep the current correction form and its conflict message available.
    if (!controller.signal.aborted && generation === contextGeneration)
      correctionRefreshError.value = true;
  } finally {
    if (correctionRefreshRequest === controller) {
      correctionRefreshRequest = undefined;
      if (generation === contextGeneration) correctionRefreshing.value = false;
    }
  }
}

const workflow = createListWorkflowContext<NotaryMatterDetail>(
  async () => {
    if (!matter.value) throw new Error('Missing matter');
    return matter.value;
  },
  { success: () => void load() },
);
const workflowState = workflow.state;
function canLeaveDetail() {
  return (
    !routineSaving.value &&
    !legacySaving.value &&
    workflowState.value.requestState === 'idle' &&
    (correctionPanel.value?.canLeave() ?? true)
  );
}
async function saveRoutine(
  value: Omit<RoutineBusinessEditInput, 'expectedRevision'>,
) {
  const current = matter.value;
  if (
    !current ||
    current.routineRevision === undefined ||
    routineSaving.value ||
    legacySaving.value ||
    routineUnknown.value ||
    workflowState.value.requestState !== 'idle' ||
    correctionLocked.value ||
    correctionRefreshing.value
  )
    return;
  const generation = contextGeneration;
  const controller = new AbortController();
  routineRequest = controller;
  routineSaving.value = true;
  routineError.value = '';
  let routineSaved = false;
  try {
    await updateNotaryRoutineProfile(
      current.id,
      { ...value, expectedRevision: current.routineRevision },
      { signal: controller.signal },
    );
    if (controller.signal.aborted || generation !== contextGeneration) return;
    routineSaved = true;
  } catch (error) {
    if (controller.signal.aborted || generation !== contextGeneration) return;
    routineUnknown.value =
      !(error instanceof ApiError) ||
      error.status === 0 ||
      error.status >= 500 ||
      error.code === 'INVALID_RESPONSE';
    routineError.value = routineUnknown.value
      ? '保存结果未确认，请刷新核对后再操作。'
      : error instanceof ApiError && error.code === 'VERSION_CONFLICT'
        ? '资料已被修改，请刷新后重新编辑。'
        : '保存失败，请检查资料或刷新后重试。';
  } finally {
    if (routineRequest === controller) {
      routineRequest = undefined;
      routineSaving.value = false;
    }
  }
  if (!routineSaved) return;
  if (hasLegacyChanges()) {
    const legacyOk = await saveLegacyChanges();
    if (!legacyOk) {
      // 基础资料已保存成功，刷新最新版本号，但保留抽屉与公证寄件草稿以便重试。
      await load();
      return;
    }
  }
  routineEditing.value = false;
  await load();
}
function refreshRoutine() {
  routineEditing.value = false;
  routineUnknown.value = false;
  routineError.value = '';
  void load();
}
onBeforeRouteLeave(canLeaveDetail);
onBeforeRouteUpdate(canLeaveDetail);
function actorIdentityKey(value: string): string {
  return value.split(':').slice(0, 3).join(':');
}
function hasPendingWorkflowRequest(
  recordId: string,
  actionKey: string,
): boolean {
  for (let index = 0; index < globalThis.sessionStorage.length; index += 1) {
    const key = globalThis.sessionStorage.key(index);
    const prefix =
      actionKey === 'certificate'
        ? 'notary-proxy-certificate-request:'
        : 'notary-list-request:';
    if (!key?.startsWith(prefix)) continue;
    try {
      const tuple: unknown = JSON.parse(key.slice(prefix.length));
      if (
        Array.isArray(tuple) &&
        tuple.length === 3 &&
        typeof tuple[0] === 'string' &&
        actorIdentityKey(tuple[0]) === actorIdentityKey(actorKey.value) &&
        tuple[1] === recordId &&
        tuple[2] === actionKey
      )
        return true;
    } catch {
      continue;
    }
  }
  return false;
}
watch(
  matter,
  (current) => {
    if (!current) {
      void workflow.sync(null);
      return;
    }
    const actions = [
      'evidence-form',
      'opening-form',
      'review-form',
      'issuance-form',
      'return-archive-form',
      'certificate',
    ];
    let saved: string | undefined;
    try {
      saved = actions.find(
        (action) =>
          globalThis.sessionStorage.getItem(
            (action === 'certificate'
              ? 'notary-proxy-certificate-request:'
              : 'notary-list-request:') +
              JSON.stringify([actorKey.value, current.id, action]),
          ) || hasPendingWorkflowRequest(current.id, action),
      );
    } catch {
      /* The panel blocks dispatch when storage is unavailable. */
    }
    const actionKey = saved ?? workflowGuidance.value.anchor;
    void workflow.sync(
      actionKey
        ? {
            recordId: current.id,
            actorKey: actorKey.value,
            actionKey,
            title: workflowGuidance.value.action ?? '',
          }
        : null,
    );
  },
  { flush: 'sync' },
);
function clearContext() {
  contextGeneration += 1;
  routineRequest?.abort();
  routineRequest = undefined;
  routineEditing.value = false;
  routineSaving.value = false;
  routineUnknown.value = false;
  routineError.value = '';
  legacySaving.value = false;
  legacyError.value = '';
  correctionRefreshRequest?.abort();
  correctionRefreshRequest = undefined;
  correctionRefreshing.value = false;
  correctionRefreshError.value = false;
  request?.abort();
  for (const controller of downloadRequests) controller.abort();
  downloadRequests.clear();
  matter.value = undefined;
  correctionLocked.value = false;
  downloadError.value = '';
  workflow.dispose();
}
watch(
  requestScopeKey,
  () => {
    clearContext();
    if (!currentMatterId()) return;
    void load();
  },
  { immediate: true, flush: 'sync' },
);
onBeforeUnmount(clearContext);
watch(
  [() => route.hash, () => state.value, () => matter.value?.id],
  () => {
    if (state.value !== 'ready') return;
    const anchor = route.hash.slice(1);
    if (
      ![
        'evidence-form',
        'opening-form',
        'saved-opening',
        'review-form',
        'issuance-form',
        'return-archive-form',
        'certificate-summary',
        'certificate',
        'notary-record-edit',
      ].includes(anchor)
    )
      return;
    const target = detailRoot.value?.querySelector<DetailElement>(`#${anchor}`);
    target?.scrollIntoView?.({ block: 'start' });
    target?.focus({ preventScroll: true });
  },
  { flush: 'post' },
);
import { listNotaryOffices, updateNotaryLegacyFields } from '../../api/notary';
import {
  legacyNotarizationTypeLabels,
  legacyNotarizationPlatformLabels,
  legacyForensicsCheckOpinionLabels,
  legacyForensicsCheckResultLabels,
  legacyEnumOptions,
  translateLegacy,
} from './legacy-enums';
import ElDialog from 'element-plus/es/components/dialog/index';

const removeOpen = ref(false);
const removeReason = ref('');
const removeBusy = ref(false);
const removeError = ref('');

async function confirmRemove(): Promise<void> {
  const target = matter.value;
  if (!target || removeBusy.value) return;
  const reason = removeReason.value.trim();
  if (reason.length < 1 || reason.length > 500) {
    removeError.value = '请填写删除原因（1 至 500 字）';
    return;
  }
  removeBusy.value = true;
  removeError.value = '';
  try {
    await deleteNotaryMatter(target.id, reason, target.version);
    removeOpen.value = false;
    await router.push(returnTo.value);
  } catch (error) {
    removeError.value =
      error instanceof ApiError ? error.message : '删除失败，请稍后重试';
  } finally {
    removeBusy.value = false;
  }
}

const notaryOffices = ref<{ id: string; name: string }[]>([]);
async function loadNotaryOffices(): Promise<void> {
  try {
    const list = await listNotaryOffices();
    notaryOffices.value = list.items;
  } catch {
    // 主数据不可用时保留原值选项，不阻断历史字段更正
    notaryOffices.value = [];
  }
}

const legacyNotarizationTypeOptions = computed(() =>
  legacyEnumOptions(
    legacyNotarizationTypeLabels,
    legacyForm.value.notarizationType,
  ),
);
const legacyNotarizationPlatformOptions = computed(() =>
  legacyEnumOptions(
    legacyNotarizationPlatformLabels,
    legacyForm.value.notarizationPlatform,
  ),
);
const legacyCheckOpinionOptions = computed(() =>
  legacyEnumOptions(
    legacyForensicsCheckOpinionLabels,
    legacyForm.value.checkOpinion,
  ),
);
const legacyCheckResultOptions = computed(() =>
  legacyEnumOptions(
    legacyForensicsCheckResultLabels,
    legacyForm.value.checkResult,
  ),
);
/** 公证处主数据；加载失败时退回为仅保留原值，不阻塞编辑。 */
const notaryOfficeOptions = computed(() => {
  const options = [
    { value: '', label: '未登记' },
    ...notaryOffices.value.map((office) => ({
      value: office.name,
      label: office.name,
    })),
  ];
  const current = legacyForm.value.notaryOffice.trim();
  if (current && !options.some((option) => option.value === current))
    options.unshift({ value: current, label: current });
  return options;
});

function openEditDrawer(): void {
  const d = matter.value?.legacyNotarization;
  if (d) {
    void loadNotaryOffices();
    legacyForm.value = {
      notarizationType: d.type ?? '',
      notarizationPlatform: d.platform ?? '',
      notarizationNumber: d.number ?? '',
      notaryOffice: d.office ?? '',
      uploadOn: d.uploadOn ?? '',
      forensicsOpenOn: d.openOn ?? '',
      forensicsConfirmOn: d.confirmOn ?? '',
      forensicsApproveOn: d.approveOn ?? '',
      forensicsIssueOn: d.issueOn ?? '',
      senderName: d.senderName ?? '',
      senderPhone: d.senderPhone ?? '',
      senderAddress: d.senderAddress ?? '',
      senderTracking: d.senderTracking ?? '',
      checkOpinion: d.checkOpinion ?? '',
      checkNote: d.checkNote ?? '',
      checkResult: d.checkResult ?? '',
      checkInfo: d.checkInfo ?? '',
    };
    legacyInitial.value = { ...legacyForm.value };
    legacyError.value = '';
  }
  routineError.value = '';
  routineEditing.value = true;
}

async function onNotaryCommand(command: string): Promise<void> {
  if (command === 'refresh') {
    await load();
    return;
  }
  if (command === 'delete') {
    removeReason.value = '';
    removeError.value = '';
    removeOpen.value = true;
    return;
  }
  if (command === 'record-edit') {
    await router.push({ hash: '#notary-record-edit' });
  }
}

function hasLegacyChanges(): boolean {
  if (!matter.value?.legacyNotarization) return false;
  const current = legacyForm.value;
  const initial = legacyInitial.value;
  return (Object.keys(current) as (keyof typeof current)[]).some(
    (key) => current[key] !== initial[key],
  );
}

function buildLegacyPayload() {
  const f = legacyForm.value;
  return {
    notarizationType: f.notarizationType.trim() || null,
    notarizationPlatform: f.notarizationPlatform.trim() || null,
    notarizationNumber: f.notarizationNumber.trim() || null,
    notaryOffice: f.notaryOffice.trim() || null,
    uploadOn: f.uploadOn || null,
    forensicsOpenOn: f.forensicsOpenOn || null,
    forensicsConfirmOn: f.forensicsConfirmOn || null,
    forensicsApproveOn: f.forensicsApproveOn || null,
    forensicsIssueOn: f.forensicsIssueOn || null,
    senderName: f.senderName.trim() || null,
    senderPhone: f.senderPhone.trim() || null,
    senderAddress: f.senderAddress.trim() || null,
    senderTracking: f.senderTracking.trim() || null,
    checkOpinion: f.checkOpinion.trim() || null,
    checkNote: f.checkNote.trim() || null,
    checkResult: f.checkResult.trim() || null,
    checkInfo: f.checkInfo.trim() || null,
  };
}

async function saveLegacyChanges(): Promise<boolean> {
  if (!matter.value || legacySaving.value) return false;
  legacySaving.value = true;
  legacyError.value = '';
  try {
    await updateNotaryLegacyFields(matter.value.id, buildLegacyPayload(), {});
    legacyInitial.value = { ...legacyForm.value };
    return true;
  } catch (error) {
    legacyError.value =
      error instanceof ApiError
        ? error.message
        : error instanceof Error
          ? error.message
          : '公证与寄件信息保存失败，请稍后重试';
    return false;
  } finally {
    legacySaving.value = false;
  }
}

async function saveLegacyFields() {
  const ok = await saveLegacyChanges();
  if (!ok) return;
  routineEditing.value = false;
  await load();
}
</script>
<template>
  <div ref="detailRoot" class="page-view notary-matter-detail-page">
    <main v-if="route.hash === '#saved-opening' && matter">
      <RouterLink class="back-link" :to="returnTo">← 返回公证阶段</RouterLink>
      <section
        class="demo-card demo-card--pad"
        data-test="saved-opening-photo-detail"
      >
        <h1>开箱照片</h1>
        <p>店铺名：{{ matter.sourceSummary.shopName }}</p>
        <NotaryOpeningPhotoGallery
          :photos="matter.opening?.photos ?? []"
          :scope-key="requestScopeKey"
          @download="
            (photo) =>
              downloadMaterial(photo.materialId, photo.contentVersionId)
          "
          @preview="
            (photo) =>
              (openingPhotoPreview = {
                materialId: photo.materialId,
                contentVersionId: photo.contentVersionId,
                filename: photo.originalFilename,
              })
          "
        />
      </section>
      <MaterialPreviewDialog
        v-if="openingPhotoPreview"
        :material-id="openingPhotoPreview.materialId"
        :content-version-id="openingPhotoPreview.contentVersionId"
        :filename="openingPhotoPreview.filename"
        :scope-key="requestScopeKey"
        @close="openingPhotoPreview = null"
      />
    </main>
    <main v-else>
      <div class="notary-top-links">
        <RouterLink class="back-link" :to="returnTo">← 返回公证阶段</RouterLink>
        <RouterLink
          v-if="matter"
          class="back-link"
          :to="`/leads/${matter.sourceLead.id}`"
          >查看来源线索</RouterLink
        >
      </div>
      <section v-if="state === 'loading'" class="state-panel ledger-panel">
        <h1>正在读取取证批次</h1>
      </section>
      <section v-else-if="state === 'missing'" class="state-panel ledger-panel">
        <h1>取证批次不存在或当前不可访问</h1>
      </section>
      <section v-else-if="state === 'failed'" class="state-panel ledger-panel">
        <h1>取证批次暂时无法加载</h1>
        <ElButton data-test="refresh-matter" @click="load">重新加载</ElButton>
      </section>
      <template v-else-if="matter">
        <p v-if="workflowState.status === 'denied'" role="alert">
          当前账号无权审核此事项，或事项不存在或当前不可访问，请返回列表核对。
        </p>
        <div class="page-head">
          <div>
            <span class="pill">{{
              matter.stage === 'UNBOX_REVIEW'
                ? '开箱审核中'
                : matter.stage === 'ISSUANCE_DECISION'
                  ? '开箱待确认'
                  : matter.stage === 'WAITING_CERTIFICATE'
                    ? '待出证'
                    : matter.stage === 'WAITING_RETURN'
                      ? '待退货'
                      : matter.stage === 'ARCHIVED'
                        ? '已归档'
                        : matter.stage === 'WAITING_UNBOX'
                          ? '等待开箱'
                          : '待公证处取证'
            }}</span>
            <h1>{{ matter.businessNo }}</h1>
          </div>
          <div
            class="case-workspace-glance"
            data-test="notary-glance"
            style="flex: 1"
          >
            <div
              v-for="entry in glance"
              :key="entry.key"
              class="case-workspace-glance__cell"
            >
              <span class="case-workspace-glance__label">{{
                entry.label
              }}</span>
              <span
                class="case-workspace-glance__value"
                :class="{ 'field-value--empty': isEmptyDisplay(entry.value) }"
              >
                {{ displayValue(entry.value) }}
              </span>
            </div>
          </div>
          <ElButton
            v-if="
              matter.routineRevision !== undefined ||
              Boolean(matter.legacyNotarization)
            "
            data-test="edit-notary-routine"
            :disabled="
              routineSaving ||
              legacySaving ||
              routineUnknown ||
              correctionLocked ||
              correctionRefreshing ||
              workflowState.requestState !== 'idle'
            "
            @click="openEditDrawer"
            >编辑资料</ElButton
          >
          <ElDropdown
            trigger="click"
            :teleported="false"
            :disabled="
              routineEditing ||
              routineSaving ||
              legacySaving ||
              workflowState.requestState !== 'idle' ||
              (correctionPanel && !correctionPanel.canLeave())
            "
            @command="onNotaryCommand"
          >
            <ElButton plain data-test="notary-more-actions">更多操作</ElButton>
            <template #dropdown>
              <ElDropdownMenu>
                <ElDropdownItem
                  v-if="
                    matter.recordEdits?.evidence?.canCorrect ||
                    matter.recordEdits?.openingSender?.canCorrect
                  "
                  command="record-edit"
                  data-test="edit-notary-record"
                >
                  更正取证资料
                </ElDropdownItem>
                <ElDropdownItem command="refresh" data-test="refresh-matter">
                  刷新
                </ElDropdownItem>
                <ElDropdownItem
                  v-if="auth.session?.principalType === 'INTERNAL'"
                  command="delete"
                  divided
                  class="case-workspace-danger"
                  data-test="notary-delete"
                >
                  删除
                </ElDropdownItem>
              </ElDropdownMenu>
            </template>
          </ElDropdown>
        </div>
        <div class="notary-head-links" data-test="notary-workflow">
          <span class="notary-head-links__text">{{
            workflowGuidance.text
          }}</span>
          <RouterLink
            v-if="workflowGuidance.anchor"
            class="button-link"
            data-test="notary-workflow-action"
            :to="{ hash: `#${workflowGuidance.anchor}` }"
            >{{ workflowGuidance.action }}</RouterLink
          >
          <RouterLink
            v-if="matter.linkedCase"
            class="button-link"
            data-test="linked-case"
            :to="`/cases/${matter.linkedCase.id}`"
            >关联案件 {{ matter.linkedCase.businessNo }}</RouterLink
          >
        </div>
        <ElDrawer
          v-model="routineEditing"
          title="编辑资料"
          size="min(720px, 100vw)"
          destroy-on-close
          :close-on-click-modal="!routineSaving && !legacySaving"
          :close-on-press-escape="!routineSaving && !legacySaving"
          :show-close="!routineSaving && !legacySaving"
        >
          <section
            v-if="matter.routineRevision !== undefined"
            class="notary-drawer-section"
            data-test="notary-routine-editor"
          >
            <h3 class="form-section-title">基础与商品资料</h3>
            <RoutineBusinessEditor
              :shop-name="matter.sourceSummary.shopName"
              :remark="matter.detailFacts?.source.remark.value ?? null"
              :batch-purpose="matter.batchPurpose"
              :evidence-mode="matter.evidenceMode"
              :products="matter.selectedProducts"
              :allow-full-product-fields="true"
              :pending="routineSaving || legacySaving || routineUnknown"
              @save="saveRoutine"
              @cancel="routineEditing = false"
            />
            <p v-if="routineError" role="alert" class="submit-error">
              {{ routineError }}
            </p>
            <ElButton
              v-if="routineUnknown || routineError.includes('刷新')"
              @click="refreshRoutine"
              >刷新核对</ElButton
            >
          </section>
          <section
            v-if="matter.legacyNotarization"
            class="notary-drawer-section"
            :class="{
              'notary-drawer-section--divided':
                matter.routineRevision !== undefined,
            }"
            data-test="notary-legacy-editor"
          >
            <h3 class="form-section-title">公证与寄件信息</h3>
            <div class="legacy-edit-grid">
              <label
                >公证类型
                <select
                  v-model="legacyForm.notarizationType"
                  data-test="legacy-notarization-type"
                >
                  <option
                    v-for="option in legacyNotarizationTypeOptions"
                    :key="option.value"
                    :value="option.value"
                  >
                    {{ option.label }}
                  </option>
                </select></label
              >
              <label
                >公证平台
                <select
                  v-model="legacyForm.notarizationPlatform"
                  data-test="legacy-notarization-platform"
                >
                  <option
                    v-for="option in legacyNotarizationPlatformOptions"
                    :key="option.value"
                    :value="option.value"
                  >
                    {{ option.label }}
                  </option>
                </select></label
              >
              <label
                >公证书号<input
                  v-model="legacyForm.notarizationNumber"
                  maxlength="200"
              /></label>
              <label
                >公证处
                <select
                  v-model="legacyForm.notaryOffice"
                  data-test="legacy-notary-office"
                >
                  <option
                    v-for="option in notaryOfficeOptions"
                    :key="option.value"
                    :value="option.value"
                  >
                    {{ option.label }}
                  </option>
                </select></label
              >
              <label
                >材料上传日<input v-model="legacyForm.uploadOn" type="date"
              /></label>
              <label
                >取证开箱日<input
                  v-model="legacyForm.forensicsOpenOn"
                  type="date"
              /></label>
              <label
                >取证确认日<input
                  v-model="legacyForm.forensicsConfirmOn"
                  type="date"
              /></label>
              <label
                >取证审核日<input
                  v-model="legacyForm.forensicsApproveOn"
                  type="date"
              /></label>
              <label
                >出证日期<input
                  v-model="legacyForm.forensicsIssueOn"
                  type="date"
              /></label>
              <label
                >寄件人<input v-model="legacyForm.senderName" maxlength="100"
              /></label>
              <label
                >寄件电话<input
                  v-model="legacyForm.senderPhone"
                  maxlength="100"
              /></label>
              <label
                >寄件单号<input
                  v-model="legacyForm.senderTracking"
                  maxlength="200"
              /></label>
              <label
                >寄件地址<input
                  v-model="legacyForm.senderAddress"
                  maxlength="500"
              /></label>
              <label
                >取证审核意见
                <select
                  v-model="legacyForm.checkOpinion"
                  data-test="legacy-check-opinion"
                >
                  <option
                    v-for="option in legacyCheckOpinionOptions"
                    :key="option.value"
                    :value="option.value"
                  >
                    {{ option.label }}
                  </option>
                </select></label
              >
              <label
                >审核备注<input v-model="legacyForm.checkNote" maxlength="1000"
              /></label>
              <label
                >取证审核结论
                <select
                  v-model="legacyForm.checkResult"
                  data-test="legacy-check-result"
                >
                  <option
                    v-for="option in legacyCheckResultOptions"
                    :key="option.value"
                    :value="option.value"
                  >
                    {{ option.label }}
                  </option>
                </select></label
              >
              <label
                >取证审核说明<input
                  v-model="legacyForm.checkInfo"
                  maxlength="1000"
              /></label>
            </div>
            <p v-if="legacyError" class="submit-error" role="alert">
              {{ legacyError }}
            </p>
            <div class="notary-drawer-actions">
              <ElButton
                type="primary"
                :disabled="legacySaving || routineSaving"
                data-test="notary-legacy-save"
                @click="saveLegacyFields"
                >{{ legacySaving ? '保存中…' : '保存公证与寄件信息' }}</ElButton
              >
              <ElButton
                :disabled="legacySaving || routineSaving"
                data-test="notary-legacy-cancel"
                @click="routineEditing = false"
                >取消</ElButton
              >
            </div>
          </section>
        </ElDrawer>
        <section
          class="demo-card notary-section-card"
          data-test="notary-card-basic"
        >
          <header class="notary-card__header">
            <h2 class="notary-card__title">基础信息</h2>
          </header>
          <div class="notary-card__body">
            <div data-test="notary-matter-detail">
              <dl class="demo-detail-grid notary-facts-grid">
                <div>
                  <dt>客户（当前姓名）</dt>
                  <dd>{{ matter.sourceSummary.customer.name }}</dd>
                </div>
                <div>
                  <dt>权利主体（当前姓名）</dt>
                  <dd>{{ matter.sourceSummary.rightsHolder.name }}</dd>
                </div>
                <div>
                  <dt>平台（当前线索资料）</dt>
                  <dd>
                    {{ labelLeadPlatform(matter.sourceSummary.platform) }}
                  </dd>
                </div>
                <div>
                  <dt>店铺名（当前线索资料）</dt>
                  <dd>{{ matter.sourceSummary.shopName }}</dd>
                </div>
                <div>
                  <dt>店铺 ID（当前线索资料）</dt>
                  <dd class="mono">
                    {{
                      matter.detailFacts?.source.shopExternalId.value ??
                      matter.sourceSummary.shopExternalId ??
                      '—'
                    }}
                  </dd>
                </div>
                <div>
                  <dt>来源线索</dt>
                  <dd>
                    <RouterLink
                      data-test="notary-matter-source-lead"
                      :to="`/leads/${matter.sourceLead.id}`"
                      >{{ matter.sourceLead.businessNo }}</RouterLink
                    >
                  </dd>
                </div>
                <div v-if="matter.evidenceMode">
                  <dt>办理方式</dt>
                  <dd>线上购买</dd>
                </div>
                <div>
                  <dt>移交时间</dt>
                  <dd class="mono">{{ matter.transferredAt }}</dd>
                </div>
                <div>
                  <dt>取证日期</dt>
                  <dd class="mono">
                    <FieldValue :value="matter.evidenceAt ?? '—'" />
                  </dd>
                </div>
                <div>
                  <dt>创建时间</dt>
                  <dd class="mono">{{ formatTime(matter.createdAt) }}</dd>
                </div>
                <div>
                  <dt>需要披露</dt>
                  <dd>
                    {{
                      matter.certificateSummary
                        ? matter.certificateSummary.needDisclose
                          ? '是'
                          : '否'
                        : matter.detailFacts?.source.needDisclose.value ===
                              null ||
                            matter.detailFacts?.source.needDisclose.value ===
                              undefined
                          ? '未记录'
                          : matter.detailFacts.source.needDisclose.value
                            ? '需要披露'
                            : '无需披露'
                    }}
                  </dd>
                </div>
                <div>
                  <dt>披露信息</dt>
                  <dd>
                    {{ matter.certificateSummary?.disclosureInfo || '—' }}
                  </dd>
                </div>
                <div class="detail-grid__wide">
                  <dt>披露文件</dt>
                  <dd>
                    <span v-if="disclosureFiles.length === 0">—</span>
                    <ul v-else class="notary-inline-files">
                      <li
                        v-for="file in disclosureFiles"
                        :key="`${file.purpose}:${file.contentVersionId}`"
                      >
                        <span>{{ file.originalFilename }}</span>
                        <ElButton
                          text
                          :data-test="`download-basic-disclosure-${file.contentVersionId}`"
                          @click="
                            downloadMaterial(
                              file.materialId,
                              file.contentVersionId,
                            )
                          "
                          >下载附件</ElButton
                        >
                      </li>
                    </ul>
                  </dd>
                </div>
                <div v-if="matter.batchPurpose" class="detail-grid__wide">
                  <dt>本批次用途</dt>
                  <dd>{{ matter.batchPurpose }}</dd>
                </div>
              </dl>
            </div>
            <div
              v-if="matter.detailFacts"
              class="notary-subsection notary-fact-card"
              data-test="notary-source-facts"
            >
              <h3 class="notary-subsection__title">来源线索事实</h3>
              <p
                v-if="
                  matter.detailFacts.source.snapshotState === 'UNKNOWN_LEGACY'
                "
              >
                旧记录缺少完整的转入来源快照；未能确认的字段显示为未记录。
              </p>
              <dl class="demo-detail-grid notary-facts-grid">
                <div>
                  <dt>案件类型（转入快照）</dt>
                  <dd>
                    {{
                      matter.detailFacts.source.caseType
                        ? leadCaseTypeLabels[matter.detailFacts.source.caseType]
                        : '未记录'
                    }}
                  </dd>
                </div>
                <div>
                  <dt>来源（转入快照）</dt>
                  <dd>
                    {{
                      matter.detailFacts.source.source
                        ? (leadSourceLabels[matter.detailFacts.source.source] ??
                          matter.detailFacts.source.source)
                        : '未记录'
                    }}
                  </dd>
                </div>
                <div>
                  <dt>平台（转入快照）</dt>
                  <dd>
                    {{
                      matter.detailFacts.source.platform
                        ? labelLeadPlatform(matter.detailFacts.source.platform)
                        : '未记录'
                    }}
                  </dd>
                </div>
                <div>
                  <dt>店铺名（转入快照）</dt>
                  <dd>{{ matter.detailFacts.source.shopName || '未记录' }}</dd>
                </div>
                <div>
                  <dt>店铺 ID（当前线索资料）</dt>
                  <dd class="mono">
                    {{ matter.detailFacts.source.shopExternalId.value || '—' }}
                  </dd>
                </div>
                <div>
                  <dt>披露标记（当前线索资料）</dt>
                  <dd>
                    {{
                      matter.detailFacts.source.needDisclose.value === null
                        ? '未记录'
                        : matter.detailFacts.source.needDisclose.value
                          ? '需要披露'
                          : '无需披露'
                    }}
                  </dd>
                </div>
                <div>
                  <dt>发现时间（转入快照）</dt>
                  <dd class="mono">
                    {{
                      matter.detailFacts.source.foundAt
                        ? formatTime(matter.detailFacts.source.foundAt)
                        : '未记录'
                    }}
                  </dd>
                </div>
                <div>
                  <dt>运营</dt>
                  <dd>
                    {{
                      matter.detailFacts.source.responsibleOperator.name ||
                      '当前姓名不可用'
                    }}
                  </dd>
                </div>
                <div>
                  <dt>推送客户审核时间</dt>
                  <dd class="mono">
                    {{
                      matter.detailFacts.source.leadPushedAt
                        ? formatTime(matter.detailFacts.source.leadPushedAt)
                        : '未记录'
                    }}
                  </dd>
                </div>
                <div class="detail-grid__wide">
                  <dt>侵权类型（当前线索资料）</dt>
                  <dd>
                    {{
                      matter.detailFacts.source.infringements.values
                        .map((value) => leadInfringementTypeLabels[value])
                        .join('、') || '—'
                    }}
                  </dd>
                </div>
                <div class="detail-grid__wide">
                  <dt>备注（当前线索资料）</dt>
                  <dd>
                    {{ matter.detailFacts.source.remark.value || '未填写' }}
                  </dd>
                </div>
              </dl>
              <section
                class="notary-subsection lead-attachments"
                data-test="source-snapshot-materials"
              >
                <h4 class="notary-subsection__title">转入时截图</h4>
                <p v-if="matter.detailFacts.source.screenshots.length === 0">
                  转入时未选择截图。
                </p>
                <ul v-else>
                  <li
                    v-for="photo in matter.detailFacts.source.screenshots"
                    :key="photo.contentVersionId"
                  >
                    {{ photo.originalFilename }}
                    <ElButton
                      text
                      :data-test="`download-source-snapshot-${photo.contentVersionId}`"
                      @click="
                        downloadMaterial(
                          photo.materialId,
                          photo.contentVersionId,
                        )
                      "
                      >下载</ElButton
                    >
                  </li>
                </ul>
              </section>
            </div>
          </div>
        </section>

        <section
          class="demo-card notary-section-card"
          data-test="notary-card-notary"
        >
          <header class="notary-card__header">
            <h2 class="notary-card__title">公证信息</h2>
          </header>
          <div class="notary-card__body">
            <dl class="demo-detail-grid notary-facts-grid">
              <div>
                <dt>公证类型</dt>
                <dd>
                  {{
                    matter.legacyNotarization?.type
                      ? (legacyNotarizationTypeLabels[
                          matter.legacyNotarization.type
                        ] ?? matter.legacyNotarization.type)
                      : '—'
                  }}
                </dd>
              </div>
              <div>
                <dt>公证平台</dt>
                <dd>
                  {{
                    matter.legacyNotarization?.platform
                      ? (legacyNotarizationPlatformLabels[
                          matter.legacyNotarization.platform
                        ] ?? matter.legacyNotarization.platform)
                      : '—'
                  }}
                </dd>
              </div>
              <div>
                <dt>公证处</dt>
                <dd>
                  <FieldValue
                    :value="
                      matter.legacyNotarization?.office ||
                      matter.notaryOffice.name ||
                      '—'
                    "
                  />
                </dd>
              </div>
              <div>
                <dt>采买时间</dt>
                <dd class="mono">
                  <FieldValue
                    :value="
                      matter.evidenceAt || matter.evidence?.evidenceAt || '—'
                    "
                  />
                </dd>
              </div>
              <div>
                <dt>开箱时间</dt>
                <dd class="mono">
                  <FieldValue
                    :value="matter.legacyNotarization?.openOn || '—'"
                  />
                </dd>
              </div>
              <div>
                <dt>开箱审核时间</dt>
                <dd class="mono">
                  <FieldValue
                    :value="
                      matter.legacyNotarization?.approveOn ||
                      (matter.reviewDecision
                        ? formatTime(matter.reviewDecision.decidedAt)
                        : '—')
                    "
                  />
                </dd>
              </div>
              <div>
                <dt>开箱确认时间</dt>
                <dd class="mono">
                  <FieldValue
                    :value="matter.legacyNotarization?.confirmOn || '—'"
                  />
                </dd>
              </div>
              <div>
                <dt>材料上传日</dt>
                <dd class="mono">
                  <FieldValue
                    :value="matter.legacyNotarization?.uploadOn || '—'"
                  />
                </dd>
              </div>
              <div>
                <dt>开箱照片</dt>
                <dd>
                  {{
                    matter.openingSummary
                      ? `${matter.openingSummary.photoCount} 张`
                      : '—'
                  }}
                </dd>
              </div>
              <div>
                <dt>发货单号</dt>
                <dd class="mono">
                  <FieldValue
                    :value="matter.legacyNotarization?.senderTracking || '—'"
                  />
                </dd>
              </div>
              <div>
                <dt>发货人</dt>
                <dd>
                  <FieldValue
                    :value="
                      matter.openingSummary?.senderName ??
                      matter.legacyNotarization?.senderName ??
                      '—'
                    "
                  />
                </dd>
              </div>
              <div>
                <dt>发货电话</dt>
                <dd class="mono">
                  <FieldValue
                    :value="
                      matter.openingSummary?.senderPhone ??
                      matter.legacyNotarization?.senderPhone ??
                      '—'
                    "
                  />
                </dd>
              </div>
              <div class="detail-grid__wide">
                <dt>发货地址</dt>
                <dd>
                  <FieldValue
                    :value="
                      matter.openingSummary?.senderAddress ??
                      matter.legacyNotarization?.senderAddress ??
                      '—'
                    "
                  />
                </dd>
              </div>
              <div>
                <dt>取证审核意见</dt>
                <dd>
                  {{
                    translateLegacy(
                      legacyForensicsCheckOpinionLabels,
                      matter.legacyNotarization?.checkOpinion ?? null,
                    ) ||
                    (matter.reviewDecision
                      ? matter.reviewDecision.result === 'INFRINGEMENT'
                        ? '确认侵权'
                        : '判定不侵权'
                      : '未填写')
                  }}
                </dd>
              </div>
              <div>
                <dt>审核备注</dt>
                <dd>
                  {{
                    matter.legacyNotarization?.checkNote ||
                    matter.reviewDecision?.reason ||
                    '未填写'
                  }}
                </dd>
              </div>
              <div>
                <dt>取证审核结论</dt>
                <dd>
                  {{
                    translateLegacy(
                      legacyForensicsCheckResultLabels,
                      matter.legacyNotarization?.checkResult ?? null,
                    ) || '未填写'
                  }}
                </dd>
              </div>
              <div class="detail-grid__wide">
                <dt>取证审核说明</dt>
                <dd>
                  {{ matter.legacyNotarization?.checkInfo || '未填写' }}
                </dd>
              </div>
              <div
                v-if="!matter.certificateSummary && matter.legacyNotarization"
              >
                <dt>公证书号</dt>
                <dd class="mono">
                  <FieldValue
                    :value="matter.legacyNotarization.number || '—'"
                  />
                </dd>
              </div>
              <div
                v-if="!matter.certificateSummary && matter.legacyNotarization"
              >
                <dt>出证日期</dt>
                <dd class="mono">
                  <FieldValue
                    :value="matter.legacyNotarization.issueOn || '—'"
                  />
                </dd>
              </div>
            </dl>
            <div
              v-if="matter.opening"
              id="saved-opening"
              tabindex="-1"
              class="notary-subsection"
              data-test="saved-opening"
            >
              <h3 class="notary-subsection__title">开箱照片</h3>
              <p>店铺名：{{ matter.sourceSummary.shopName }}</p>
              <NotaryOpeningPhotoGallery
                :photos="matter.opening.photos"
                :scope-key="requestScopeKey"
                @download="
                  (photo) =>
                    downloadMaterial(photo.materialId, photo.contentVersionId)
                "
                @preview="
                  (photo) =>
                    (openingPhotoPreview = {
                      materialId: photo.materialId,
                      contentVersionId: photo.contentVersionId,
                      filename: photo.originalFilename,
                    })
                "
              />
              <MaterialPreviewDialog
                v-if="openingPhotoPreview"
                :material-id="openingPhotoPreview.materialId"
                :content-version-id="openingPhotoPreview.contentVersionId"
                :filename="openingPhotoPreview.filename"
                :scope-key="requestScopeKey"
                @close="openingPhotoPreview = null"
              />
            </div>
            <div
              id="certificate-summary"
              tabindex="-1"
              class="notary-subsection"
              data-test="notary-certificate-summary"
            >
              <h3 class="notary-subsection__title">公证书</h3>
              <template v-if="matter.certificateSummary">
                <dl class="demo-detail-grid">
                  <div>
                    <dt>公证书编号</dt>
                    <dd class="mono">
                      {{ matter.certificateSummary.certificateNo }}
                    </dd>
                  </div>
                  <div>
                    <dt>出证日期</dt>
                    <dd class="mono">
                      {{ matter.certificateSummary.certificateDate }}
                    </dd>
                  </div>
                  <div>
                    <dt>出证登记时间</dt>
                    <dd class="mono">
                      {{ formatTime(matter.certificateSummary.issuedAt) }}
                    </dd>
                  </div>
                  <div>
                    <dt>需要披露</dt>
                    <dd>
                      {{ matter.certificateSummary.needDisclose ? '是' : '否' }}
                    </dd>
                  </div>
                  <div v-if="matter.certificateSummary.disclosureInfo">
                    <dt>披露信息</dt>
                    <dd>{{ matter.certificateSummary.disclosureInfo }}</dd>
                  </div>
                  <div v-if="matter.fees.sample.state === 'KNOWN'">
                    <dt>样品费</dt>
                    <dd>{{ matter.fees.sample.amount }} 元</dd>
                  </div>
                </dl>
              </template>
              <template v-else>
                <span class="field-value--empty">—</span>
              </template>
              <ul v-if="matter.certificateFiles.length">
                <li
                  v-for="file in matter.certificateFiles"
                  :key="`${file.purpose}:${file.contentVersionId}`"
                >
                  {{
                    file.purpose === 'NOTARY_CERTIFICATE'
                      ? '公证书文件'
                      : '披露材料'
                  }}：{{ file.originalFilename }}
                  <ElButton
                    text
                    :data-test="`download-certificate-${file.contentVersionId}`"
                    @click="
                      downloadMaterial(file.materialId, file.contentVersionId)
                    "
                    >下载附件</ElButton
                  >
                </li>
              </ul>
              <p v-if="downloadError" class="field-error" role="alert">
                {{ downloadError }}
              </p>
            </div>
            <div class="notary-subsection" data-test="notary-fee-summary">
              <h3 class="notary-subsection__title">费用信息</h3>
              <dl class="demo-detail-grid">
                <div>
                  <dt>公证费</dt>
                  <dd class="mono">{{ feeLabel(matter.fees.notary) }}</dd>
                </div>
                <div>
                  <dt>调查费</dt>
                  <dd class="mono">
                    {{ feeLabel(matter.fees.investigation) }}
                  </dd>
                </div>
                <div>
                  <dt>原样品费</dt>
                  <dd class="mono" data-test="sample-fee-original">
                    {{ feeLabel(matter.fees.originalSampleFee) }}
                  </dd>
                </div>
                <div>
                  <dt>现样品费</dt>
                  <dd class="mono" data-test="sample-fee-current">
                    {{ feeLabel(matter.fees.sample) }}
                  </dd>
                </div>
                <div>
                  <dt>样品费退款</dt>
                  <dd class="mono">
                    {{ feeLabel(matter.fees.sampleRefund) }}
                    <button
                      v-if="sampleRefund?.canRefund"
                      type="button"
                      class="link-button"
                      data-test="sample-refund-open"
                      @click="toggleSampleRefund"
                    >
                      {{ refundOpen ? '收起' : '修改退款' }}
                    </button>
                  </dd>
                </div>
                <div v-if="matter.detailFacts">
                  <dt>披露费</dt>
                  <dd class="mono">
                    {{ feeLabel(matter.detailFacts.feeTotals.disclosure) }}
                  </dd>
                </div>
                <div v-if="matter.detailFacts">
                  <dt>已知费用小计</dt>
                  <dd class="mono">
                    {{ matter.detailFacts.feeTotals.knownSubtotal }} 元
                  </dd>
                </div>
                <div v-if="matter.detailFacts">
                  <dt>已确认总额</dt>
                  <dd class="mono">
                    {{
                      matter.detailFacts.feeTotals.confirmedTotal === null
                        ? '尚未完整确认'
                        : `${matter.detailFacts.feeTotals.confirmedTotal} 元`
                    }}
                  </dd>
                </div>
              </dl>
              <form
                v-if="refundOpen"
                class="sample-refund-form"
                data-test="sample-refund-form"
                @submit.prevent="submitSampleRefund"
              >
                <label
                  >退款金额（元）<input
                    v-model="refundAmount"
                    data-test="sample-refund-amount"
                    inputmode="decimal"
                    required
                    @blur="formatRefundAmount"
                /></label>
                <label
                  >备注<input
                    v-model="refundNote"
                    data-test="sample-refund-note"
                    maxlength="500"
                /></label>
                <button
                  type="submit"
                  data-test="sample-refund-submit"
                  :disabled="refundBusy"
                >
                  保存
                </button>
                <p
                  v-if="refundError"
                  role="alert"
                  data-test="sample-refund-error"
                >
                  {{ refundError }}
                </p>
              </form>
            </div>
            <p v-if="downloadError" class="field-error" role="alert">
              {{ downloadError }}
            </p>
          </div>
        </section>

        <NotaryMatterWorkflowPanel
          v-if="workflowState.session && workflowState.status === 'ready'"
          :key="workflowState.session.contextKey"
          :detail="matter"
          :session="workflowState.session"
          :disabled="
            routineEditing ||
            routineSaving ||
            correctionLocked ||
            correctionRefreshing ||
            correctionRefreshError
          "
          @open-sample-refund="openSampleRefundFromWorkflow"
        />
        <div id="notary-record-edit" tabindex="-1">
          <NotaryRecordCorrectionPanel
            v-if="matter"
            :key="`${matter.id}:${actorKey}`"
            ref="correctionPanel"
            :detail="matter"
            :actor-key="actorKey"
            :blocked="
              routineEditing ||
              routineSaving ||
              workflowState.requestState !== 'idle'
            "
            :refreshing="correctionRefreshing || correctionRefreshError"
            @refreshed="refreshCorrectionFacts"
            @locking="correctionLocked = $event"
          />
        </div>
        <p
          v-if="correctionRefreshing"
          role="status"
          data-test="correction-refreshing"
        >
          正在重新读取更正事实，读取完成前不能开始新更正或核实原请求。
        </p>
        <p
          v-if="correctionRefreshError"
          role="alert"
          data-test="correction-refresh-error"
        >
          最新事实读取失败。请重试读取；读取成功前不能开始新更正。
          <ElButton
            data-test="retry-correction-refresh"
            @click="refreshCorrectionFacts"
          >
            重新读取
          </ElButton>
        </p>
        <section
          class="demo-card notary-section-card"
          data-test="notary-card-products"
        >
          <header class="notary-card__header">
            <h2 class="notary-card__title">商品信息</h2>
          </header>
          <div class="notary-card__body">
            <div data-test="notary-matter-products">
              <p class="field-help notary-estimate-note">
                商品评估金额沿用线索估算公式，仅供评估参考，不代表实际成交额。
                {{
                  matter.detailFacts?.productEstimate.provenance ===
                  'CURRENT_NOTARY_ROUTINE'
                    ? '金额来自当前公证资料。'
                    : matter.detailFacts?.productEstimate.provenance ===
                        'TRANSFER_SNAPSHOT'
                      ? '金额来自转入时快照。'
                      : '金额来源未记录。'
                }}
              </p>
              <div class="demo-table-wrap">
                <table class="demo-table notary-products-table">
                  <thead>
                    <tr>
                      <th>名称／链接</th>
                      <th class="num">数量</th>
                      <th class="num">单价</th>
                      <th class="num">评论数</th>
                      <th
                        class="num"
                        title="单价×销量；销量为0时按评论数计算。仅用于线索评估"
                      >
                        评估金额（元）
                      </th>
                      <th>历史商品附件</th>
                      <template v-if="hasProcurementColumns">
                        <th>采购规格</th>
                        <th class="num">采购金额（元）</th>
                        <th>采购物流</th>
                        <th>订单状态</th>
                        <th>证物信息</th>
                        <th>退货／运费</th>
                        <th>备注</th>
                      </template>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="product in selectedProductRows"
                      :key="product.id"
                    >
                      <td>
                        <strong>{{ product.title || '未命名商品' }}</strong>
                        <a
                          v-if="product.link.kind === 'link'"
                          class="product-link"
                          :href="product.link.href"
                          :title="product.url ?? ''"
                          target="_blank"
                          rel="noopener noreferrer"
                          >{{ product.link.label }}</a
                        >
                        <span
                          v-else-if="product.link.kind === 'text'"
                          class="product-link"
                          :title="product.url ?? ''"
                          >{{ product.link.text }}</span
                        >
                      </td>
                      <td class="num mono">{{ product.quantity }}</td>
                      <td class="num mono">{{ product.unitPrice }}</td>
                      <td class="num mono">{{ product.commentCount }}</td>
                      <td class="num mono">{{ product.estimatedAmount }}</td>
                      <td>
                        <ProductLegacyAttachmentsCell
                          v-if="product.legacyTortId"
                          :items="
                            tortAttachmentsByLegacyId.get(
                              product.legacyTortId,
                            ) ?? []
                          "
                        />
                        <span v-else class="field-help">—</span>
                      </td>
                      <template v-if="hasProcurementColumns">
                        <td>{{ product.orderSpecs || '—' }}</td>
                        <td class="num mono">
                          {{ product.orderAmount ?? '—' }}
                        </td>
                        <td>
                          {{
                            [product.orderExpress, product.orderTracking]
                              .filter(Boolean)
                              .join(' / ') || '—'
                          }}
                        </td>
                        <td>{{ product.orderStatus || '—' }}</td>
                        <td>
                          {{
                            [
                              product.exhibitNumber,
                              product.exhibitShelf
                                ? `架:${product.exhibitShelf}`
                                : null,
                              product.exhibitOutbound
                                ? `出库:${product.exhibitOutbound}`
                                : null,
                            ]
                              .filter(Boolean)
                              .join(' / ') || '—'
                          }}
                        </td>
                        <td class="mono">
                          {{
                            product.returnAmount || product.returnShipping
                              ? `${product.returnAmount ?? '0'} / ${product.returnShipping ?? '0'}`
                              : '—'
                          }}
                        </td>
                        <td>{{ product.tortNotes || '—' }}</td>
                      </template>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
            <div
              class="notary-subsection lead-attachments"
              data-test="notary-matter-materials"
            >
              <h3 class="notary-subsection__title">本批次截图（转入快照）</h3>
              <p v-if="matter.selectedMaterials.length === 0">
                本批次未选择截图。
              </p>
              <ul v-else>
                <li
                  v-for="material in matter.selectedMaterials"
                  :key="material.contentVersionId"
                >
                  <span>{{ material.originalFilename }}</span>
                  <ElButton
                    text
                    :data-test="`download-matter-material-${material.contentVersionId}`"
                    @click="
                      downloadMaterial(
                        material.materialId,
                        material.contentVersionId,
                      )
                    "
                    >下载附件</ElButton
                  >
                </li>
              </ul>
              <p v-if="downloadError" class="field-error" role="alert">
                {{ downloadError }}
              </p>
            </div>
          </div>
        </section>
        <section
          class="demo-card notary-section-card"
          data-test="notary-card-records"
        >
          <header class="notary-card__header">
            <h2 class="notary-card__title">记录信息</h2>
          </header>
          <div class="notary-card__body">
            <div
              v-if="matter.detailFacts"
              class="notary-subsection"
              data-test="source-lead-review-record"
            >
              <h3 class="notary-subsection__title">来源线索客户审核</h3>
              <template v-if="matter.detailFacts.leadReview.state === 'KNOWN'">
                <p>审核结论：确认侵权</p>
                <p>
                  决定人：
                  {{
                    matter.detailFacts.leadReview.actorKind === 'INTERNAL_PROXY'
                      ? `运营代办（客户决定） · ${matter.detailFacts.leadReview.actorDisplayName}`
                      : matter.detailFacts.leadReview.actorDisplayName
                  }}
                </p>
                <p>
                  决定时间：{{
                    formatTime(matter.detailFacts.leadReview.decidedAt)
                  }}
                </p>
                <p v-if="matter.detailFacts.leadReview.reason">
                  原因：{{ matter.detailFacts.leadReview.reason }}
                </p>
              </template>
              <p v-else>未记录客户决定；决定日期未记录。</p>
            </div>
            <div
              v-if="matter.detailFacts?.archive"
              class="notary-subsection"
              data-test="source-archive-record"
            >
              <h3 class="notary-subsection__title">来源流程归档记录</h3>
              <p>
                归档类型：{{
                  matter.detailFacts.archive.kind === 'OPENING_NO_INFRINGEMENT'
                    ? '开箱判定不侵权'
                    : matter.detailFacts.archive.kind === 'RETURN'
                      ? '退货归档'
                      : '公证出证归档'
                }}
              </p>
              <p>
                归档时间：{{
                  formatTime(matter.detailFacts.archive.occurredAt)
                }}
              </p>
            </div>
            <div
              v-if="matter.evidence"
              class="notary-subsection"
              data-test="saved-evidence"
            >
              <h3 class="notary-subsection__title">取证物流记录</h3>
              <p>取证日期：{{ matter.evidence.evidenceAt }}</p>
              <p>
                样品费用：{{
                  matter.evidence.sampleFeeState === 'PENDING' ||
                  !matter.evidence.sampleFeeAmount
                    ? '无'
                    : `${matter.evidence.sampleFeeAmount} 元`
                }}
              </p>
              <ul>
                <li v-for="row in matter.evidence.logistics" :key="row.id">
                  快递公司：{{
                    row.companyState === 'NONE' ? '无' : row.companyValue
                  }}；快递单号：{{
                    row.trackingState === 'NONE' ? '无' : row.trackingValue
                  }}
                </li>
              </ul>
              <p>登记时间：{{ formatTime(matter.evidence.recordedAt) }}</p>
            </div>
            <div
              v-if="matter.reviewDecision"
              class="notary-subsection"
              data-test="opening-review-record"
            >
              <h3 class="notary-subsection__title">开箱审核记录</h3>
              <p>
                审核结论：{{
                  matter.reviewDecision.result === 'INFRINGEMENT'
                    ? '确认侵权'
                    : '判定不侵权'
                }}
              </p>
              <p>审核人：{{ matter.reviewDecision.actorDisplayName }}</p>
              <p>审核时间：{{ formatTime(matter.reviewDecision.decidedAt) }}</p>
              <p v-if="matter.reviewDecision.reason">
                原因：{{ matter.reviewDecision.reason }}
              </p>
              <p v-if="matter.stage === 'ISSUANCE_DECISION'">
                下一步：由运营决定是否出证。
              </p>
              <p v-else-if="matter.stage === 'ARCHIVED'">
                该事项已归档，普通入口不能撤回。
              </p>
            </div>
            <div
              v-if="matter.issuanceDecision"
              class="notary-subsection"
              data-test="issuance-decision-record"
            >
              <h3 class="notary-subsection__title">出证决定记录</h3>
              <p>
                决定：{{
                  matter.issuanceDecision.decision === 'ISSUE'
                    ? '同意出证'
                    : '退货'
                }}
                →
                {{
                  matter.issuanceDecision.decision === 'ISSUE'
                    ? '待出证'
                    : '待退货'
                }}
              </p>
              <p>决定人：{{ matter.issuanceDecision.actorDisplayName }}</p>
              <p>
                决定时间：{{ formatTime(matter.issuanceDecision.decidedAt) }}
              </p>
            </div>
            <div
              v-if="matter.returnArchive"
              class="notary-subsection"
              data-test="return-archive-record"
            >
              <h3 class="notary-subsection__title">归档记录</h3>
              <p v-if="matter.returnArchive.returnChoice">
                办理方式：{{
                  returnChoiceLabel(matter.returnArchive.returnChoice)
                }}
              </p>
              <p v-if="matter.returnArchive.archiveType">
                归档类型：{{
                  archiveTypeLabel(matter.returnArchive.archiveType)
                }}
              </p>
              <p v-if="matter.returnArchive.archiveDate">
                归档日期：{{ matter.returnArchive.archiveDate }}
              </p>
              <p v-if="matter.returnArchive.notaryFeeAmount !== undefined">
                公证费：{{ matter.returnArchive.notaryFeeAmount ?? '—' }} 元
              </p>
              <p v-if="matter.returnArchive.sampleFeeAmount !== undefined">
                样品费：{{ matter.returnArchive.sampleFeeAmount ?? '—' }} 元
              </p>
              <p>归档原因：{{ matter.returnArchive.archiveReason }}</p>
              <p>归档人：{{ matter.returnArchive.actorDisplayName }}</p>
              <p>归档时间：{{ formatTime(matter.returnArchive.archivedAt) }}</p>
              <p>
                {{ returnAmountLabel('退款', matter.returnArchive.refund) }}
              </p>
              <p>
                {{
                  returnAmountLabel('退货运费', matter.returnArchive.freight)
                }}
              </p>
            </div>
            <LegacyAttachmentsSection
              v-if="auth.session?.principalType === 'INTERNAL'"
              owner-type="NOTARY_MATTER"
              :owner-id="matter.id"
              :can-delete="true"
              embedded
              hide-when-empty
              @loaded="legacyAttachments = $event"
            />
            <p v-if="!hasAnyRecord" class="field-help">暂无流程记录</p>
          </div>
        </section>
      </template>
    </main>
  </div>
  <ElDialog
    v-model="removeOpen"
    title="删除公证取证批次"
    width="480px"
    data-test="notary-delete-dialog"
  >
    <p>
      确定删除公证批次 <strong>{{ matter?.businessNo }}</strong
      >？
    </p>
    <p class="field-help">
      已产生案件、费用或实物证物的公证批次不可直接删除；删除操作与原因会永久写入删除留痕。
    </p>
    <ElInput
      v-model="removeReason"
      type="textarea"
      :rows="2"
      maxlength="500"
      show-word-limit
      data-test="notary-delete-reason"
      placeholder="请填写删除原因（1 至 500 字）"
    />
    <p v-if="removeError" role="alert" class="submit-error">
      {{ removeError }}
    </p>
    <template #footer>
      <ElButton :disabled="removeBusy" @click="removeOpen = false"
        >取消</ElButton
      >
      <ElButton
        type="danger"
        :loading="removeBusy"
        data-test="notary-delete-confirm"
        @click="confirmRemove"
        >删除</ElButton
      >
    </template>
  </ElDialog>
</template>

<style scoped>
.demo-detail-grid dd,
.demo-card li,
.demo-card p {
  overflow-wrap: anywhere;
}

.demo-detail-grid .mono {
  font-variant-numeric: tabular-nums;
}
.product-link {
  display: inline-block;
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: bottom;
}

section[id] {
  scroll-margin-top: 1rem;
}
.notary-matter-detail-page {
  max-width: none;
  background: var(--color-surface-2, #f4f6f9);
  padding: 14px 16px 24px;
  border-radius: 6px;
  font-size: 13px;
  line-height: 1.5;
}
.notary-section-card {
  background: var(--color-surface-1, #ffffff);
  border: 1px solid
    color-mix(in srgb, var(--color-ink-muted) 32%, var(--color-surface-1));
  border-radius: 6px;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  overflow: hidden;
}
.notary-section-card + .notary-section-card {
  margin-top: 12px;
}
.notary-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 40px;
  padding: 9px 16px;
  background: color-mix(
    in srgb,
    var(--color-primary) 5%,
    var(--color-surface-1)
  );
  border-bottom: 1px solid var(--color-hairline);
}
.notary-card__title {
  margin: 0;
  font-size: 15px;
  font-weight: 650;
  line-height: 1.4;
  color: var(--color-ink);
}
.notary-card__body {
  padding: 12px 16px;
}
.notary-matter-detail-page .demo-card,
.notary-matter-detail-page .notary-fact-card {
  container-type: inline-size;
}
.notary-matter-detail-page .demo-detail-grid,
.notary-matter-detail-page .notary-facts-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 16px;
  margin: 0;
}
.notary-matter-detail-page .demo-detail-grid > div {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-content: start;
  gap: 2px;
  min-width: 0;
  padding-bottom: 2px;
}
.notary-matter-detail-page .demo-detail-grid dt {
  margin: 0;
  font-size: 12px;
  font-weight: 400;
  line-height: 1.35;
  color: var(--color-ink-muted);
}
.notary-matter-detail-page .demo-detail-grid dd {
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.45;
  color: var(--color-ink);
}
@container (min-width: 680px) {
  .notary-matter-detail-page .demo-detail-grid,
  .notary-matter-detail-page .notary-facts-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@container (min-width: 900px) {
  .notary-matter-detail-page .demo-detail-grid,
  .notary-matter-detail-page .notary-facts-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
@container (max-width: 479px) {
  .notary-matter-detail-page .demo-detail-grid,
  .notary-matter-detail-page .notary-facts-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
.notary-estimate-note {
  margin: 0 0 8px;
  font-size: 12px;
}
.legacy-edit-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 14px;
  margin-top: 10px;
}
@media (max-width: 640px) {
  .legacy-edit-grid {
    grid-template-columns: 1fr;
  }
}
.legacy-edit-grid label {
  display: grid;
  grid-template-columns: 88px 1fr;
  gap: 8px;
  align-items: center;
  font-size: 13px;
}
.legacy-edit-grid input,
.legacy-edit-grid select {
  padding: 4px 8px;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  background: transparent;
  color: inherit;
}
.notary-drawer-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.notary-drawer-section--divided {
  margin-top: 20px;
  padding-top: 20px;
  border-top: 1px solid var(--el-border-color-lighter);
}
.notary-drawer-actions {
  display: flex;
  gap: 8px;
  margin-top: 12px;
}
.notary-top-links {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
}
.notary-products-table th,
.notary-products-table td.num {
  white-space: nowrap;
}
.notary-products-table .product-link {
  display: block;
  max-width: 280px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.notary-subsection {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--color-hairline);
}
.notary-card__body > .notary-subsection:first-child {
  margin-top: 0;
  padding-top: 0;
  border-top: 0;
}
.notary-subsection__title {
  margin: 0 0 8px;
  padding-left: 8px;
  border-left: 3px solid var(--color-primary);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--color-ink);
}
[data-test='notary-card-records'] p {
  margin: 3px 0;
  font-size: 13px;
  line-height: 1.45;
  color: var(--color-ink);
}
.notary-inline-files {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  margin: 0;
  padding: 0;
  list-style: none;
}
</style>
