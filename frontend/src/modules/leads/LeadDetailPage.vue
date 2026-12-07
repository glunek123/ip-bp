<script setup lang="ts">
import FieldValue from '../../components/FieldValue.vue';
import {
  ElDropdown,
  ElDropdownItem,
  ElDropdownMenu,
} from 'element-plus/es/components/dropdown/index.mjs';
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import {
  RouterLink,
  useRoute,
  useRouter,
  onBeforeRouteLeave,
  onBeforeRouteUpdate,
} from 'vue-router';
import { ElButton } from 'element-plus/es/components/button/index.mjs';
import { ElInput } from 'element-plus/es/components/input/index.mjs';
import { notifyWorkflowChanged } from '../../app/workflow-events';
import { ApiError } from '../../api/http';
import { resolveProductLink } from './product-url';
import MaterialPreviewDialog from '../../app/MaterialPreviewDialog.vue';
import LegacyAttachmentsSection from '../../components/LegacyAttachmentsSection.vue';
import ProductLegacyAttachmentsCell from '../../components/ProductLegacyAttachmentsCell.vue';
import type { LegacyAttachmentItem } from '../../api/legacy-attachments';
import {
  getLead,
  getLeadEditContext,
  getLeadFormContext,
  updateLead,
  updateLeadRoutine,
  updateLeadLegacyFields,
  type LeadCaseType,
  type LeadDetail,
  type LeadFormContext,
  type LeadPlatform,
  type LeadProductInput,
  type LeadSource,
} from '../../api/leads';
import { deleteLead, updateLeadProductScreenshots } from '../../api/leads';
import {
  getLeadImageImports,
  retryLeadImageImport,
  type LeadImageImportTask,
} from '../../api/lead-workbook';
import {
  downloadMaterialVersion,
  listOwnerMaterials,
  uploadMaterialFile,
} from '../../api/materials';
import ProductScreenshotsRow, {
  type ProductScreenshot,
} from './ProductScreenshotsRow.vue';
import {
  labelLeadPlatform,
  leadCaseTypeLabels,
  leadInfringementTypeLabels,
  leadSourceLabels,
  leadStatusLabels,
} from './lead-options';
import {
  legacyClueSourceLabels,
  legacyClueCheckOpinionLabels,
  translateLegacy,
} from './legacy-enums';
import { summarizeLeadProducts } from './lead-display';
import { useAuthStore } from '../../stores/auth';
import { listReturnPath } from '../../app/list-row-navigation';
import LeadQuickActionsPanel from './LeadQuickActionsPanel.vue';
import ProxyLeadEvidencePanel from './ProxyLeadEvidencePanel.vue';
import { hasPendingProxyLeadEvidence } from './lead-proxy-evidence-recovery';
import LeadFactsEditor, { type LeadFactsValue } from './LeadFactsEditor.vue';
import LeadProductsEditor from './LeadProductsEditor.vue';
import ActionDrawer from '../../app/ActionDrawer.vue';
import LeadDecisionPanel from './LeadDecisionPanel.vue';
import { reviveLead } from '../../api/lead-decisions';
import {
  leadArchiveTypeLabels,
  leadBusinessDate,
} from '../../api/lead-decisions';
import {
  readPendingLeadCommands,
  type LeadWorkflowResult,
} from './LeadListWorkflowPanel.vue';
const route = useRoute();
const router = useRouter();
const returnTo = computed(() => listReturnPath(route.query.returnTo, '/leads'));
const auth = useAuthStore();
const actorKey = computed(
  () =>
    `${auth.session?.user.id ?? ''}:${auth.session?.principalType ?? ''}:${auth.session?.department?.id ?? ''}:${auth.session?.authorizationRevision ?? ''}`,
);
const requestScopeKey = computed(
  () => `${String(route.params.id)}:${actorKey.value}`,
);
let contextGeneration = 0;
let refreshGeneration = 0;
let request: AbortController | undefined;
let routineRequest: AbortController | undefined;
const routineEditing = ref<'base' | 'products' | null>(null);
const factsEditing = ref(false);
const productsEditing = ref(false);
const editContext = ref<LeadFormContext>();
const editContextLoading = ref(false);
const editContextError = ref('');
const productsEditor = ref<{ addProduct: () => void }>();
const anyEditing = computed(
  () =>
    Boolean(routineEditing.value) ||
    factsEditing.value ||
    productsEditing.value,
);
const baseEditing = computed(
  () => factsEditing.value || routineEditing.value === 'base',
);
const productEditing = computed(
  () => productsEditing.value || routineEditing.value === 'products',
);
const decisionOpen = ref<'review' | 'confirm' | null>(null);
const reviveBusy = ref(false);
const reviveError = ref('');
let reviveAttempt: { id: string; version: number; key: string } | undefined;
const routineSaving = ref(false);
const routineUnknown = ref(false);
const routineError = ref('');
onBeforeRouteLeave(() => !routineSaving.value);
onBeforeRouteUpdate(() => !routineSaving.value);
const downloadRequests = new Set<AbortController>();
const state = ref<'loading' | 'ready' | 'missing' | 'failed'>('loading');
const lead = ref<LeadDetail>();
const customerName = computed(
  () => lead.value?.displayNames.customerName ?? '客户名称不可见',
);
const holderName = computed(
  () => lead.value?.displayNames.rightsHolderName ?? '权利主体名称不可见',
);
const productSummary = computed(() =>
  summarizeLeadProducts(lead.value?.products ?? []),
);
const orderedProducts = computed(() =>
  [...(lead.value?.products ?? [])]
    .sort((a, b) => a.position - b.position)
    .map((product) => ({
      ...product,
      link: resolveProductLink(product.url),
    })),
);
const hasProcurementColumns = computed(() =>
  orderedProducts.value.some(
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
const screenshots = ref<
  Array<{ materialId: string; versionId: string; filename: string }>
>([]);
const productScreenshotMetadata = ref(new Map<string, ProductScreenshot>());
const productScreenshotBusy = ref(new Set<string>());
const productScreenshotUncertain = ref(new Set<string>());
const screenshotMessage = ref('');
const imageTasks = ref<LeadImageImportTask[]>([]);
const imageTaskError = ref('');
const retryUrls = ref<Record<string, string>>({});
let imagePoll: ReturnType<typeof globalThis.setInterval> | undefined;
const tasksForProduct = (productId: string) =>
  imageTasks.value.filter((task) => task.productId === productId);
function imageFailureMessage(code: string | null): string {
  const messages: Record<string, string> = {
    INVALID_URL: '链接格式无效',
    BLOCKED_ADDRESS: '链接指向不可访问的地址',
    HTTP_ERROR: '链接无法直接下载',
    INVALID_IMAGE: '返回内容不是有效图片',
    TOO_LARGE: '图片超过大小限制',
    TIMEOUT: '下载超时',
    NOT_AUTHORIZED: '当前无权附加截图',
    PROCESSING_TIMEOUT: '处理超时',
    PROCESSING_ERROR: '保存图片失败',
  };
  return messages[code ?? ''] ?? '处理失败';
}
async function retryImageTask(task: LeadImageImportTask): Promise<void> {
  const url = retryUrls.value[task.id] ?? task.url;
  try {
    await retryLeadImageImport(taskProductLeadId(), task.id, url);
    imageTaskError.value = '';
    imageTasks.value = await getLeadImageImports(taskProductLeadId());
  } catch (error) {
    imageTaskError.value = error instanceof Error ? error.message : '重试失败';
  }
}
function taskProductLeadId(): string {
  return String(route.params.id);
}
const selectedScreenshot = ref<{
  materialId: string;
  versionId: string;
  filename: string;
}>();
const downloadError = ref('');
const productLinkMessage = ref('');
const workflowOpen = ref(false);
const pendingCommands = ref(readPendingLeadCommands());
const pendingPush = computed(
  () => pendingCommands.value?.[actorKey.value] ?? null,
);
const transferredMatter = ref<{ id: string; businessNo: string }>();
const transferSuccess = ref('');
function readPending() {
  pendingCommands.value = readPendingLeadCommands();
}
async function workflowCompleted(result: LeadWorkflowResult) {
  const scope = requestScopeKey.value;
  if (
    result.attempt.identity !== actorKey.value ||
    result.attempt.leadId !== String(route.params.id)
  )
    return;
  notifyWorkflowChanged();
  readPending();
  const expectedRefresh = refreshGeneration + 1;
  await load();
  if (scope !== requestScopeKey.value || refreshGeneration !== expectedRefresh)
    return;
  if (
    result.matter &&
    lead.value?.notaryMatters.some((matter) => matter.id === result.matter?.id)
  ) {
    transferredMatter.value = result.matter;
    transferSuccess.value = '已创建本次公证取证批次，请打开对应事项继续办理。';
  }
}
/** 顶栏「更多操作」下拉：刷新与危险删除。 */
async function onLeadCommand(command: string): Promise<void> {
  if (command === 'refresh') {
    await load();
    return;
  }
  if (command === 'delete') {
    removeReason.value = '';
    removeError.value = '';
    removeOpen.value = true;
  }
}

async function reviveArchivedLead() {
  const current = lead.value;
  if (!current?.capabilities.revive || reviveBusy.value) return;
  const generation = contextGeneration;
  const actor = actorKey.value;
  reviveBusy.value = true;
  reviveError.value = '';
  try {
    if (!reviveAttempt) {
      const latest = await getLead(current.id);
      if (generation !== contextGeneration || actor !== actorKey.value) return;
      if (!latest.capabilities.revive) {
        reviveError.value = '线索状态或权限已变化，请刷新核对。';
        return;
      }
      reviveAttempt = {
        id: latest.id,
        version: latest.version,
        key: globalThis.crypto.randomUUID(),
      };
    }
    await reviveLead(
      reviveAttempt.id,
      reviveAttempt.version,
      reviveAttempt.key,
    );
    if (generation !== contextGeneration || actor !== actorKey.value) return;
    reviveAttempt = undefined;
    notifyWorkflowChanged();
    await load();
  } catch (error) {
    if (generation !== contextGeneration || actor !== actorKey.value) return;
    const definitelyRejected =
      error instanceof ApiError &&
      error.status >= 400 &&
      error.status < 500 &&
      error.status !== 408 &&
      error.code !== 'INVALID_RESPONSE';
    if (definitelyRejected) {
      reviveAttempt = undefined;
      reviveError.value = error.message;
      void load();
    } else {
      reviveError.value = '复活结果未确认；请重试或刷新核对。';
    }
  } finally {
    reviveBusy.value = false;
  }
}
const workflowNotice = computed(() => {
  const current = lead.value;
  if (!current) return '';
  switch (current.status) {
    case 'WAITING_REVIEW':
      return '等待客户审核；运营不能代客户确认。';
    case 'WAITING_EVIDENCE_DECISION':
      return current.capabilities.transferToNotary
        ? ''
        : '当前记录未提供办理入口，请刷新核对最新记录。';
    case 'ARCHIVED':
      return current.pendingWithdrawalApplication
        ? '撤回申请待原客户企业确认。'
        : '';
    default:
      return '';
  }
});
async function copyProductUrl(url: string): Promise<void> {
  const resolved = resolveProductLink(url);
  if (resolved.kind === 'none') return;
  try {
    await globalThis.navigator.clipboard.writeText(resolved.copyText);
    productLinkMessage.value = '商品链接已复制';
  } catch {
    productLinkMessage.value = '复制失败，请打开商品链接后从地址栏复制';
  }
}
function formatTime(value: string): string {
  return new Date(value).toLocaleString('zh-CN', {
    timeZone: 'Asia/Shanghai',
    hour12: false,
  });
}
async function load(): Promise<void> {
  refreshGeneration += 1;
  const generation = contextGeneration;
  request?.abort();
  const controller = new AbortController();
  request = controller;
  state.value = 'loading';
  lead.value = undefined;
  screenshots.value = [];
  productScreenshotMetadata.value = new Map();
  imageTasks.value = [];
  selectedScreenshot.value = undefined;
  transferredMatter.value = undefined;
  transferSuccess.value = '';
  try {
    const current = await getLead(String(route.params.id), {
      signal: controller.signal,
    });
    if (
      controller.signal.aborted ||
      generation !== contextGeneration ||
      request !== controller
    )
      return;
    lead.value = current;
    productScreenshotUncertain.value = new Set();
    screenshotMessage.value = '';
    const materials = await listOwnerMaterials('LEAD', current.id, {
      signal: controller.signal,
    }).catch(() => null);
    if (
      controller.signal.aborted ||
      generation !== contextGeneration ||
      request !== controller
    )
      return;
    screenshots.value = (materials?.items ?? []).flatMap((material) => {
      if (
        material.status !== 'ACTIVE' ||
        !material.currentVersionId ||
        !current.leadScreenshotContentVersionIds.includes(
          material.currentVersionId,
        )
      )
        return [];
      const version = material.contentVersions.find(
        (item) => item.id === material.currentVersionId,
      );
      return version
        ? [
            {
              materialId: material.id,
              versionId: version.id,
              filename: version.originalFilename,
            },
          ]
        : [];
    });
    productScreenshotMetadata.value = new Map(
      (materials?.items ?? [])
        .filter(
          (material) =>
            material.status === 'ACTIVE' &&
            material.ownerType === 'LEAD' &&
            material.ownerId === current.id &&
            material.category === 'LEAD_SCREENSHOT' &&
            material.purpose === 'LEAD_SCREENSHOT',
        )
        .flatMap((material) =>
          material.contentVersions.map(
            (version) =>
              [
                version.id,
                {
                  versionId: version.id,
                  materialId: material.id,
                  filename: version.originalFilename,
                },
              ] as const,
          ),
        ),
    );
    try {
      imageTasks.value = await getLeadImageImports(current.id, {
        signal: controller.signal,
      });
    } catch {
      imageTaskError.value = '图片导入状态暂不可用，请刷新重试。';
    }
    state.value = 'ready';
    if (imagePoll) globalThis.clearInterval(imagePoll);
    imagePoll = globalThis.setInterval(() => {
      if (
        !imageTasks.value.some((task) =>
          ['PENDING', 'LEASED', 'STORED'].includes(task.status),
        )
      )
        return;
      const scope = requestScopeKey.value;
      void getLeadImageImports(current.id)
        .then((next) => {
          if (scope !== requestScopeKey.value) return;
          const becameAttached = next.some(
            (item) =>
              item.status === 'ATTACHED' &&
              imageTasks.value.find((previous) => previous.id === item.id)
                ?.status !== 'ATTACHED',
          );
          imageTasks.value = next;
          if (becameAttached) void load();
        })
        .catch(() => {
          imageTaskError.value = '图片导入状态暂不可用，请刷新重试。';
        });
    }, 5_000);
  } catch (error) {
    if (
      controller.signal.aborted ||
      generation !== contextGeneration ||
      request !== controller
    )
      return;
    lead.value = undefined;
    state.value =
      error instanceof ApiError && error.code === 'RESOURCE_NOT_FOUND'
        ? 'missing'
        : 'failed';
  }
}
function productInput(
  product: LeadDetail['products'][number],
): LeadProductInput {
  return {
    id: product.id,
    ...(product.title === null ? {} : { title: product.title }),
    ...(product.url === null ? {} : { url: product.url }),
    quantity: product.quantity,
    unitPrice: product.unitPrice,
    commentCount: product.commentCount,
    screenshotContentVersionIds: [
      ...(product.screenshotContentVersionIds ?? []),
    ],
    ...(product.tortNotes !== undefined
      ? { tortNotes: product.tortNotes }
      : {}),
    ...(product.orderSpecs !== undefined
      ? { orderSpecs: product.orderSpecs }
      : {}),
    ...(product.orderAmount !== undefined
      ? { orderAmount: product.orderAmount }
      : {}),
    ...(product.orderExpress !== undefined
      ? { orderExpress: product.orderExpress }
      : {}),
    ...(product.orderTracking !== undefined
      ? { orderTracking: product.orderTracking }
      : {}),
    ...(product.orderStatus !== undefined
      ? { orderStatus: product.orderStatus }
      : {}),
    ...(product.exhibitNumber !== undefined
      ? { exhibitNumber: product.exhibitNumber }
      : {}),
    ...(product.exhibitShelf !== undefined
      ? { exhibitShelf: product.exhibitShelf }
      : {}),
    ...(product.exhibitOutbound !== undefined
      ? { exhibitOutbound: product.exhibitOutbound }
      : {}),
    ...(product.returnAmount !== undefined
      ? { returnAmount: product.returnAmount }
      : {}),
    ...(product.returnShipping !== undefined
      ? { returnShipping: product.returnShipping }
      : {}),
  };
}
function staticRoutineContext(): LeadFormContext {
  const onlineKeys: LeadPlatform[] = [
    'TAOBAO',
    'TMALL',
    'PINDUODUO',
    'JD',
    'DOUYIN',
    'ALIBABA_1688',
    'XIAOHONGSHU',
    'KUAISHOU',
    'XIANYU',
    'WECHAT',
    'OTHER',
  ];
  const offlineKeys: LeadPlatform[] = ['MEITUAN', 'DIANPING', 'MAP', 'OTHER'];
  return {
    operators: [],
    customers: [],
    dictionaries: {
      caseTypes: (Object.keys(leadCaseTypeLabels) as LeadCaseType[]).map(
        (value) => ({ value, label: leadCaseTypeLabels[value] }),
      ),
      infringementTypes: (
        Object.keys(leadInfringementTypeLabels) as Array<
          keyof typeof leadInfringementTypeLabels
        >
      ).map((value) => ({ value, label: leadInfringementTypeLabels[value] })),
      sources: (Object.keys(leadSourceLabels) as LeadSource[]).map((value) => ({
        value,
        label: leadSourceLabels[value],
      })),
      platforms: {
        ONLINE: onlineKeys.map((value) => ({
          value,
          label: labelLeadPlatform(value),
        })),
        OFFLINE: offlineKeys.map((value) => ({
          value,
          label: labelLeadPlatform(value),
        })),
      },
    },
  };
}
function factsFromLead(current: LeadDetail): LeadFactsValue {
  return {
    caseType: current.caseType,
    infringementTypes: [...current.infringementTypes],
    source: current.source,
    platform: current.platform,
    foundAt: current.foundAt,
    shopName: current.shopName,
    ...(current.shopExternalId === null
      ? {}
      : { shopExternalId: current.shopExternalId }),
    needDisclose: current.needDisclose,
    ...(current.remark === null ? {} : { remark: current.remark }),
  };
}
async function loadEditContext(): Promise<boolean> {
  const current = lead.value;
  if (!current) return false;
  if (editContext.value) return true;
  if (editContextLoading.value) return false;
  editContextLoading.value = true;
  editContextError.value = '';
  const generation = contextGeneration;
  try {
    const context = current.capabilities.edit
      ? await getLeadEditContext(current.id)
      : await getLeadFormContext().catch(() => staticRoutineContext());
    if (generation !== contextGeneration) return false;
    editContext.value = context ?? staticRoutineContext();
    return true;
  } catch {
    if (generation === contextGeneration) {
      if (!current.capabilities.edit && current.capabilities.routineEdit) {
        editContext.value = staticRoutineContext();
        return true;
      }
      editContextError.value = '编辑选项加载失败，请刷新后重试。';
    }
    return false;
  } finally {
    if (generation === contextGeneration) editContextLoading.value = false;
  }
}
async function openFactsEditor(): Promise<void> {
  const current = lead.value;
  if (
    !current ||
    routineSaving.value ||
    workflowOpen.value ||
    Boolean(decisionOpen.value)
  )
    return;
  if (current.capabilities.edit || current.capabilities.routineEdit) {
    if (!(await loadEditContext())) return;
    routineEditing.value = null;
    productsEditing.value = false;
    routineUnknown.value = false;
    routineError.value = '';
    factsEditing.value = true;
  }
}
async function openProductsEditor(addNew: boolean): Promise<void> {
  const current = lead.value;
  if (
    !current ||
    routineSaving.value ||
    workflowOpen.value ||
    Boolean(decisionOpen.value)
  )
    return;
  if (current.capabilities.edit || current.capabilities.routineEdit) {
    if (current.capabilities.edit && !(await loadEditContext())) return;
    routineEditing.value = null;
    factsEditing.value = false;
    routineUnknown.value = false;
    routineError.value = '';
    productsEditing.value = true;
    if (addNew) {
      await nextTick();
      productsEditor.value?.addProduct();
    }
  }
}
async function saveBusiness(payload: {
  facts?: LeadFactsValue;
  products?: LeadProductInput[];
}): Promise<void> {
  const current = lead.value;
  if (
    !current ||
    routineSaving.value ||
    routineUnknown.value ||
    workflowOpen.value ||
    Boolean(decisionOpen.value)
  )
    return;
  const generation = contextGeneration;
  const controller = new AbortController();
  routineRequest = controller;
  routineSaving.value = true;
  routineError.value = '';
  try {
    if (current.capabilities.edit) {
      await updateLead(current.id, {
        ...(payload.facts ?? factsFromLead(current)),
        products: payload.products ?? current.products.map(productInput),
        leadScreenshotContentVersionIds: [
          ...current.leadScreenshotContentVersionIds,
        ],
        expectedVersion: current.version,
      });
      if (payload.facts) {
        const f = payload.facts;
        const legacyChanged =
          (f.legacyClueSource ?? null) !== (current.legacyClueSource ?? null) ||
          (f.legacyApprovedOn ?? null) !== (current.legacyApprovedOn ?? null) ||
          (f.legacyConfirmedOn ?? null) !==
            (current.legacyConfirmedOn ?? null) ||
          (f.legacyPurchasedOn ?? null) !==
            (current.legacyPurchasedOn ?? null) ||
          (f.legacyReviewOpinion ?? null) !==
            (current.legacyReviewOpinion ?? null) ||
          (f.legacyReviewNote ?? null) !== (current.legacyReviewNote ?? null);
        if (legacyChanged) {
          await updateLeadLegacyFields(
            current.id,
            {
              clueSource: f.legacyClueSource ?? null,
              approvedOn: f.legacyApprovedOn ?? null,
              confirmedOn: f.legacyConfirmedOn ?? null,
              purchasedOn: f.legacyPurchasedOn ?? null,
              reviewOpinion: f.legacyReviewOpinion ?? null,
              reviewNote: f.legacyReviewNote ?? null,
            },
            { signal: controller.signal },
          );
        }
      }
    } else if (current.capabilities.routineEdit) {
      const f = payload.facts;
      const productList = payload.products;
      await updateLeadRoutine(
        current.id,
        {
          expectedRevision: current.version,
          shopName: f ? f.shopName : current.shopName,
          remark: f ? (f.remark ?? null) : current.remark,
          ...(f
            ? {
                shopExternalId: f.shopExternalId ?? null,
                caseType: f.caseType,
                source: f.source,
                platform: f.platform,
                ...(f.responsibleUserId
                  ? { responsibleUserId: f.responsibleUserId }
                  : {}),
                foundAt: f.foundAt,
                infringementTypes: f.infringementTypes,
                needDisclose: f.needDisclose,
                legacyClueSource: f.legacyClueSource ?? null,
                legacyApprovedOn: f.legacyApprovedOn ?? null,
                legacyConfirmedOn: f.legacyConfirmedOn ?? null,
                legacyPurchasedOn: f.legacyPurchasedOn ?? null,
                legacyReviewOpinion: f.legacyReviewOpinion ?? null,
                legacyReviewNote: f.legacyReviewNote ?? null,
              }
            : {}),
          ...(productList ? { allowProductListEdit: true } : {}),
          products: (productList ?? current.products.map(productInput)).map(
            (product) => ({
              ...(product.id ? { id: product.id } : {}),
              title: product.title ?? null,
              url: product.url ?? null,
              quantity: product.quantity,
              unitPrice: product.unitPrice,
              commentCount: product.commentCount,
              ...(product.tortNotes !== undefined
                ? { tortNotes: product.tortNotes }
                : {}),
              ...(product.orderSpecs !== undefined
                ? { orderSpecs: product.orderSpecs }
                : {}),
              ...(product.orderAmount !== undefined
                ? { orderAmount: product.orderAmount }
                : {}),
              ...(product.orderExpress !== undefined
                ? { orderExpress: product.orderExpress }
                : {}),
              ...(product.orderTracking !== undefined
                ? { orderTracking: product.orderTracking }
                : {}),
              ...(product.orderStatus !== undefined
                ? { orderStatus: product.orderStatus }
                : {}),
              ...(product.exhibitNumber !== undefined
                ? { exhibitNumber: product.exhibitNumber }
                : {}),
              ...(product.exhibitShelf !== undefined
                ? { exhibitShelf: product.exhibitShelf }
                : {}),
              ...(product.exhibitOutbound !== undefined
                ? { exhibitOutbound: product.exhibitOutbound }
                : {}),
              ...(product.returnAmount !== undefined
                ? { returnAmount: product.returnAmount }
                : {}),
              ...(product.returnShipping !== undefined
                ? { returnShipping: product.returnShipping }
                : {}),
            }),
          ),
        },
        { signal: controller.signal },
      );
    } else {
      return;
    }
    if (controller.signal.aborted || generation !== contextGeneration) return;
    factsEditing.value = false;
    productsEditing.value = false;
    await load();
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
        : error instanceof ApiError && error.message
          ? error.message
          : '保存失败，请检查资料或刷新后重试。';
  } finally {
    if (routineRequest === controller) {
      routineRequest = undefined;
      routineSaving.value = false;
    }
  }
}
function refreshRoutine() {
  routineEditing.value = null;
  factsEditing.value = false;
  productsEditing.value = false;
  routineUnknown.value = false;
  routineError.value = '';
  reviveAttempt = undefined;
  reviveError.value = '';
  void load();
}
function productScreenshotItems(ids: string[]): ProductScreenshot[] {
  return (ids ?? []).flatMap((id) => {
    const item = productScreenshotMetadata.value.get(id);
    return item ? [item] : [];
  });
}
async function saveProductScreenshots(
  productId: string,
  nextIds: string[],
  files: Array<InstanceType<typeof globalThis.File>> = [],
): Promise<void> {
  const current = lead.value;
  const product = current?.products.find((item) => item.id === productId);
  const generation = contextGeneration;
  if (
    !current ||
    !product ||
    !current.capabilities.productScreenshotsEdit ||
    productScreenshotBusy.value.has(productId) ||
    productScreenshotUncertain.value.has(productId)
  )
    return;
  if (
    current.products.reduce(
      (total, product) =>
        total + (product.screenshotContentVersionIds?.length ?? 0),
      0,
    ) -
      (product.screenshotContentVersionIds?.length ?? 0) +
      nextIds.length +
      files.length >
    20
  ) {
    screenshotMessage.value = '所有商品截图合计最多 20 份';
    return;
  }
  productScreenshotBusy.value = new Set([
    ...productScreenshotBusy.value,
    productId,
  ]);
  screenshotMessage.value = '';
  try {
    for (const file of files) {
      const uploaded = await uploadMaterialFile({
        ownerType: 'LEAD',
        ownerId: current.id,
        category: 'LEAD_SCREENSHOT',
        purpose: 'LEAD_SCREENSHOT',
        file,
      });
      if (
        generation !== contextGeneration ||
        String(route.params.id) !== current.id
      )
        return;
      nextIds.push(uploaded.contentVersionId);
    }
    await updateLeadProductScreenshots(current.id, productId, {
      expectedVersion: current.version,
      screenshotContentVersionIds: nextIds,
    });
    if (
      generation !== contextGeneration ||
      String(route.params.id) !== current.id
    )
      return;
    await load();
  } catch (error) {
    if (generation !== contextGeneration) return;
    productScreenshotUncertain.value = new Set([
      ...productScreenshotUncertain.value,
      productId,
    ]);
    screenshotMessage.value =
      error instanceof ApiError && error.code === 'VERSION_CONFLICT'
        ? '线索已更新，截图未确认关联；请刷新后核对当前商品截图。'
        : '截图关联结果未确认，请刷新核对后再操作。';
  } finally {
    productScreenshotBusy.value = new Set(
      [...productScreenshotBusy.value].filter((id) => id !== productId),
    );
  }
}
function removeProductScreenshot(productId: string, versionId: string): void {
  const product = lead.value?.products.find((item) => item.id === productId);
  if (!product || productScreenshotUncertain.value.has(productId)) return;
  void saveProductScreenshots(
    productId,
    (product.screenshotContentVersionIds ?? []).filter(
      (id) => id !== versionId,
    ),
  );
}
function replaceProductScreenshots(
  productId: string,
  files: Array<InstanceType<typeof globalThis.File>>,
): void {
  const allowed = new Set([
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
  ]);
  if (
    files.some(
      (file) => !allowed.has(file.type) || file.size > 20 * 1024 * 1024,
    )
  ) {
    screenshotMessage.value =
      '截图仅支持 PDF、JPG/JPEG、PNG、WEBP，每份不超过 20MB';
    return;
  }
  void saveProductScreenshots(productId, [], files);
}
async function downloadScreenshot(
  materialId: string,
  versionId: string,
): Promise<void> {
  const generation = contextGeneration;
  const controller = new AbortController();
  downloadRequests.add(controller);
  downloadError.value = '';
  try {
    await downloadMaterialVersion(materialId, versionId, controller.signal);
  } catch {
    if (!controller.signal.aborted && generation === contextGeneration)
      downloadError.value = '截图下载失败，请稍后重试';
  } finally {
    downloadRequests.delete(controller);
  }
}
function handleScreenshotUnavailable(status: 403 | 404): void {
  selectedScreenshot.value = undefined;
  if (status === 403) screenshots.value = [];
  downloadError.value =
    status === 403
      ? '当前账号无权查看该截图，请刷新线索资料'
      : '截图文件已不存在，请刷新线索资料';
}
function clearContext() {
  if (imagePoll) globalThis.clearInterval(imagePoll);
  imagePoll = undefined;
  contextGeneration += 1;
  routineRequest?.abort();
  routineRequest = undefined;
  routineEditing.value = null;
  factsEditing.value = false;
  productsEditing.value = false;
  editContext.value = undefined;
  editContextLoading.value = false;
  editContextError.value = '';
  routineSaving.value = false;
  routineUnknown.value = false;
  routineError.value = '';
  request?.abort();
  for (const controller of downloadRequests) controller.abort();
  downloadRequests.clear();
  lead.value = undefined;
  screenshots.value = [];
  productScreenshotMetadata.value = new Map();
  selectedScreenshot.value = undefined;
  downloadError.value = '';
  transferredMatter.value = undefined;
  transferSuccess.value = '';
  workflowOpen.value = false;
}
watch(
  requestScopeKey,
  () => {
    clearContext();
    readPending();
    workflowOpen.value = pendingPush.value?.leadId === String(route.params.id);
    void load();
  },
  { immediate: true, flush: 'sync' },
);
onBeforeUnmount(clearContext);
import ElDialog from 'element-plus/es/components/dialog/index';

const removeOpen = ref(false);
const removeReason = ref('');
const removeBusy = ref(false);
const removeError = ref('');

async function confirmRemove(): Promise<void> {
  const target = lead.value;
  if (!target || removeBusy.value) return;
  const reason = removeReason.value.trim();
  if (reason.length < 1 || reason.length > 500) {
    removeError.value = '请填写删除原因（1 至 500 字）';
    return;
  }
  removeBusy.value = true;
  removeError.value = '';
  try {
    await deleteLead(target.id, reason, target.version);
    removeOpen.value = false;
    notifyWorkflowChanged();
    await router.push(returnTo.value);
  } catch (error) {
    removeError.value =
      error instanceof ApiError ? error.message : '删除失败，请稍后重试';
  } finally {
    removeBusy.value = false;
  }
}
</script>
<template>
  <div class="page-view page-view--narrow lead-detail-page">
    <main>
      <RouterLink class="back-link" :to="returnTo">← 返回线索列表</RouterLink>
      <p
        v-if="pendingPush?.leadId === String(route.params.id) && !workflowOpen"
        role="alert"
      >
        该线索有未确认请求，请先核对原请求。
        <ElButton data-test="reopen-pending-lead" @click="workflowOpen = true"
          >核对未确认请求</ElButton
        >
      </p>
      <section
        v-if="transferredMatter"
        class="demo-card demo-card--pad"
        data-test="handoff-success"
        role="status"
      >
        <h2 class="form-section-title">本次移交成功</h2>
        <p>{{ transferSuccess }}</p>
        <RouterLink
          data-test="handoff-matter-link"
          :to="`/notary-matters/${transferredMatter.id}`"
          >打开 {{ transferredMatter.businessNo }}，继续办理</RouterLink
        >
        <p>请在该事项查看当前阶段、下一责任人与办理入口。</p>
      </section>
      <section v-if="state === 'loading'" class="state-panel ledger-panel">
        <h1>正在读取线索</h1>
      </section>
      <section v-else-if="state === 'missing'" class="state-panel ledger-panel">
        <h1>线索不存在或当前不可访问</h1>
      </section>
      <section v-else-if="state === 'failed'" class="state-panel ledger-panel">
        <h1>线索详情暂时无法加载</h1>
        <ElButton data-test="refresh" @click="load">重新加载</ElButton>
      </section>
      <template v-else-if="lead">
        <div class="page-head">
          <div>
            <span class="pill">{{ leadStatusLabels[lead.status] }}</span>
            <h1>{{ lead.businessNo }}</h1>
          </div>
          <div class="detail-actions">
            <ElButton
              v-if="lead.capabilities.push"
              type="primary"
              data-test="push-lead"
              :disabled="anyEditing || routineSaving"
              @click="workflowOpen = true"
              >推送客户审核</ElButton
            >
            <ElButton
              v-if="
                lead.status === 'WAITING_REVIEW' &&
                lead.capabilities.proxyReview
              "
              data-test="review-lead"
              type="primary"
              :disabled="anyEditing || routineSaving"
              @click="decisionOpen = 'review'"
              >审核</ElButton
            >
            <ElButton
              v-if="
                lead.status === 'WAITING_EVIDENCE_DECISION' &&
                (lead.capabilities.evidenceDecide ||
                  lead.capabilities.transferToNotary)
              "
              data-test="confirm-lead"
              type="primary"
              :disabled="anyEditing || routineSaving"
              @click="decisionOpen = 'confirm'"
              >确认</ElButton
            >
            <ElButton
              v-if="lead.status === 'ARCHIVED' && lead.capabilities.revive"
              plain
              data-test="revive-lead"
              :loading="reviveBusy"
              :disabled="anyEditing || routineSaving"
              @click="reviveArchivedLead"
              >复活</ElButton
            >
            <ElDropdown
              trigger="click"
              :teleported="false"
              :disabled="anyEditing || routineSaving"
              @command="onLeadCommand"
            >
              <ElButton plain data-test="lead-more-actions">更多操作</ElButton>
              <template #dropdown>
                <ElDropdownMenu>
                  <ElDropdownItem command="refresh" data-test="refresh">
                    刷新
                  </ElDropdownItem>
                  <ElDropdownItem
                    v-if="auth.session?.principalType === 'INTERNAL'"
                    command="delete"
                    divided
                    class="case-workspace-danger"
                    data-test="lead-delete"
                  >
                    删除
                  </ElDropdownItem>
                </ElDropdownMenu>
              </template>
            </ElDropdown>
            <ElButton
              v-if="
                lead.capabilities.transferToNotary ||
                lead.capabilities.createEvidenceBatch ||
                lead.capabilities.evidenceDecide ||
                (lead.capabilities.withdrawApply && lead.status !== 'ARCHIVED')
              "
              data-test="open-lead-workflow"
              type="primary"
              :disabled="anyEditing || routineSaving"
              @click="workflowOpen = true"
              >{{
                lead.capabilities.createEvidenceBatch
                  ? '新建取证批次'
                  : lead.capabilities.withdrawApply &&
                      lead.status !== 'ARCHIVED'
                    ? '申请撤回归档'
                    : '确认取证安排'
              }}</ElButton
            >
          </div>
        </div>
        <p
          v-if="workflowNotice"
          class="field-help"
          data-test="lead-workflow-status"
        >
          {{ workflowNotice }}
        </p>
        <p v-if="reviveError" role="alert" class="submit-error">
          {{ reviveError }}
        </p>
        <p
          v-if="editContextError"
          role="alert"
          class="submit-error"
          data-test="lead-edit-context-error"
        >
          {{ editContextError }}
        </p>
        <ActionDrawer
          :model-value="!!decisionOpen"
          @update:model-value="
            (open) => {
              if (!open) decisionOpen = null;
            }
          "
        >
          <LeadDecisionPanel
            v-if="decisionOpen"
            :leads="[lead]"
            :identity="actorKey"
            :kind="decisionOpen"
            @close="decisionOpen = null"
            @completed="
              decisionOpen = null;
              notifyWorkflowChanged();
              load();
            "
          />
        </ActionDrawer>
        <ProxyLeadEvidencePanel
          v-if="
            lead.capabilities.proxyConfirmEvidence ||
            hasPendingProxyLeadEvidence(actorKey, lead.id)
          "
          :lead-id="lead.id"
          :identity="actorKey"
          :detail="lead"
          @completed="load"
        />
        <section class="demo-card demo-card--pad lead-facts-card">
          <div class="lead-card-heading">
            <h2 class="form-section-title">基础信息</h2>
            <ElButton
              v-if="lead.capabilities.edit || lead.capabilities.routineEdit"
              data-test="edit-lead-base-card"
              :disabled="
                routineSaving ||
                routineUnknown ||
                editContextLoading ||
                workflowOpen ||
                Boolean(decisionOpen)
              "
              @click="openFactsEditor"
              >编辑</ElButton
            >
          </div>
          <LeadFactsEditor
            v-if="factsEditing && editContext"
            :context="editContext"
            :lead="lead"
            :pending="routineSaving || routineUnknown"
            :allow-operator-change="
              !lead.capabilities.edit && lead.capabilities.routineEdit
            "
            @save="saveBusiness({ facts: $event })"
            @cancel="factsEditing = false"
          />
          <p
            v-if="baseEditing && routineError"
            role="alert"
            class="submit-error"
          >
            {{ routineError }}
          </p>
          <ElButton
            v-if="
              baseEditing && (routineUnknown || routineError.includes('刷新'))
            "
            @click="refreshRoutine"
            >刷新核对</ElButton
          >
          <dl
            v-if="!baseEditing"
            class="demo-detail-grid lead-facts-grid"
            data-test="lead-facts"
          >
            <div>
              <dt>客户</dt>
              <dd>{{ customerName }}</dd>
            </div>
            <div>
              <dt>权利主体</dt>
              <dd>{{ holderName }}</dd>
            </div>
            <div>
              <dt>案件类型</dt>
              <dd>{{ leadCaseTypeLabels[lead.caseType] }}</dd>
            </div>
            <div>
              <dt>来源</dt>
              <dd>{{ leadSourceLabels[lead.source] }}</dd>
            </div>
            <div>
              <dt>平台</dt>
              <dd>{{ labelLeadPlatform(lead.platform) }}</dd>
            </div>
            <div>
              <dt>运营</dt>
              <dd>{{ lead.displayNames.responsibleUserName }}</dd>
            </div>
            <div>
              <dt>店铺名</dt>
              <dd><FieldValue :value="lead.shopName || '—'" /></dd>
            </div>
            <div>
              <dt>店铺 ID</dt>
              <dd class="mono">
                <FieldValue :value="lead.shopExternalId || '—'" />
              </dd>
            </div>
            <div>
              <dt>线索发现日期</dt>
              <dd class="mono">{{ leadBusinessDate(lead.foundAt) }}</dd>
            </div>
            <div>
              <dt>侵权类型</dt>
              <dd>
                {{
                  lead.infringementTypes
                    .map((type) => leadInfringementTypeLabels[type])
                    .join('、')
                }}
              </dd>
            </div>
            <div>
              <dt>披露标记</dt>
              <dd>{{ lead.needDisclose ? '需要披露' : '无需披露' }}</dd>
            </div>
            <div>
              <dt>原始来源</dt>
              <dd>
                {{
                  lead.legacyClueSource
                    ? (legacyClueSourceLabels[lead.legacyClueSource] ??
                      lead.legacyClueSource)
                    : '—'
                }}
              </dd>
            </div>
            <div>
              <dt>审核通过日</dt>
              <dd class="mono">
                <FieldValue :value="lead.legacyApprovedOn || '—'" />
              </dd>
            </div>
            <div>
              <dt>客户确认日</dt>
              <dd class="mono">
                <FieldValue :value="lead.legacyConfirmedOn || '—'" />
              </dd>
            </div>
            <div>
              <dt>买样日期</dt>
              <dd class="mono">
                <FieldValue :value="lead.legacyPurchasedOn || '—'" />
              </dd>
            </div>
            <div class="detail-grid__wide">
              <dt>审核意见</dt>
              <dd>
                {{
                  translateLegacy(
                    legacyClueCheckOpinionLabels,
                    lead.legacyReviewOpinion,
                  ) || '未填写'
                }}
              </dd>
            </div>
            <div class="detail-grid__wide">
              <dt>审核备注</dt>
              <dd>
                {{ lead.legacyReviewNote || '未填写' }}
              </dd>
            </div>
            <div class="detail-grid__wide">
              <dt>备注</dt>
              <dd>{{ lead.remark || '未填写' }}</dd>
            </div>
          </dl>
        </section>
        <section class="demo-card" data-test="lead-products-table">
          <div class="lead-card-heading">
            <h2 class="card-section-title">商品信息</h2>
            <div class="lead-card-heading__actions">
              <ElButton
                v-if="lead.capabilities.edit || lead.capabilities.routineEdit"
                data-test="add-lead-product"
                :disabled="
                  anyEditing ||
                  routineSaving ||
                  routineUnknown ||
                  workflowOpen ||
                  Boolean(decisionOpen)
                "
                @click="openProductsEditor(true)"
                >新增商品</ElButton
              >
              <ElButton
                v-if="lead.capabilities.edit || lead.capabilities.routineEdit"
                data-test="edit-lead-products-card"
                :disabled="
                  anyEditing ||
                  routineSaving ||
                  routineUnknown ||
                  workflowOpen ||
                  Boolean(decisionOpen)
                "
                @click="openProductsEditor(false)"
                >编辑</ElButton
              >
            </div>
          </div>
          <LeadProductsEditor
            v-if="productsEditing"
            ref="productsEditor"
            :products="lead.products"
            :pending="routineSaving || routineUnknown"
            :allow-empty="lead.creationChannel === 'HISTORICAL'"
            :preserve-new-id-blank="!lead.capabilities.edit"
            @save="saveBusiness({ products: $event })"
            @cancel="productsEditing = false"
          />
          <p
            v-if="productEditing && routineError"
            role="alert"
            class="submit-error"
          >
            {{ routineError }}
          </p>
          <ElButton
            v-if="
              productEditing &&
              (routineUnknown || routineError.includes('刷新'))
            "
            @click="refreshRoutine"
            >刷新核对</ElButton
          >
          <div
            v-if="!productEditing"
            class="demo-table-wrap business-list-scroll"
            tabindex="0"
            role="region"
            aria-label="商品明细，可横向滚动"
          >
            <table class="demo-table business-list-table lead-product-table">
              <colgroup>
                <col style="width: 200px" />
                <col style="width: 260px" />
                <col style="width: 100px" />
                <col style="width: 120px" />
                <col style="width: 100px" />
                <col style="width: 160px" />
              </colgroup>
              <thead>
                <tr>
                  <th>商品名称</th>
                  <th>商品链接</th>
                  <th class="num">销量</th>
                  <th class="num">单价（元）</th>
                  <th class="num">评论数</th>
                  <th class="num">销售额（元）</th>
                  <th>商品截图</th>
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
                <tr v-for="product in orderedProducts" :key="product.id">
                  <td class="business-list-cell--text">
                    <span
                      class="lead-product-text"
                      :title="product.title || '未登记商品名称'"
                      >{{ product.title || '未登记商品名称' }}</span
                    >
                  </td>
                  <td class="business-list-cell--text">
                    <div
                      v-if="product.link.kind !== 'none'"
                      class="lead-product-link-row"
                    >
                      <a
                        v-if="product.link.kind === 'link'"
                        :href="product.link.href"
                        :title="product.url ?? ''"
                        target="_blank"
                        rel="noopener noreferrer"
                        >{{ product.link.label }}</a
                      >
                      <span
                        v-else
                        class="lead-product-text"
                        :title="product.url ?? ''"
                        >{{ product.link.text }}</span
                      >
                      <button
                        type="button"
                        :aria-label="`复制商品链接：${product.title || '未登记商品名称'}`"
                        @click="copyProductUrl(product.url!)"
                      >
                        复制
                      </button>
                    </div>
                    <span v-else>无有效商品链接</span>
                  </td>
                  <td class="num mono business-list-cell--number">
                    {{ product.quantity }}
                  </td>
                  <td class="num mono business-list-cell--number">
                    {{ product.unitPrice }}
                  </td>
                  <td class="num mono business-list-cell--number">
                    {{ product.commentCount }}
                  </td>
                  <td class="num mono business-list-cell--number">
                    {{ product.estimatedAmount }}
                  </td>
                  <td>
                    <ProductScreenshotsRow
                      :items="
                        productScreenshotItems(
                          product.screenshotContentVersionIds ?? [],
                        )
                      "
                      :can-edit="
                        lead.capabilities.productScreenshotsEdit &&
                        !productScreenshotUncertain.has(product.id)
                      "
                      :busy="productScreenshotBusy.has(product.id)"
                      @preview="selectedScreenshot = $event"
                      @download="
                        downloadScreenshot($event.materialId, $event.versionId)
                      "
                      @remove="removeProductScreenshot(product.id, $event)"
                      @replace="replaceProductScreenshots(product.id, $event)"
                    />
                    <ProductLegacyAttachmentsCell
                      v-if="product.legacyTortId"
                      :items="
                        tortAttachmentsByLegacyId.get(product.legacyTortId) ??
                        []
                      "
                    />
                    <ul
                      v-if="tasksForProduct(product.id).length"
                      data-test="lead-image-import-tasks"
                    >
                      <li
                        v-for="task in tasksForProduct(product.id)"
                        :key="task.id"
                      >
                        导入第 {{ task.rowNumber }} 行／商品组
                        {{ task.productNumber }}：
                        {{
                          task.status === 'ATTACHED'
                            ? '已保存到系统'
                            : task.status === 'FAILED'
                              ? `待补：${imageFailureMessage(task.failureCode)}`
                              : '下载处理中'
                        }}
                        <span class="mono">{{ task.url }}</span>
                        <template
                          v-if="
                            task.status === 'FAILED' &&
                            lead.capabilities.productScreenshotsEdit
                          "
                        >
                          <input
                            v-model="retryUrls[task.id]"
                            :placeholder="task.url"
                            aria-label="补充图片链接"
                          />
                          <ElButton @click="retryImageTask(task)"
                            >重试链接</ElButton
                          >
                        </template>
                      </li>
                    </ul>
                  </td>
                  <template v-if="hasProcurementColumns">
                    <td>{{ product.orderSpecs || '—' }}</td>
                    <td class="num mono">{{ product.orderAmount ?? '—' }}</td>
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
              <tfoot>
                <tr data-test="lead-product-summary">
                  <th colspan="5" scope="row">销售总额</th>
                  <td class="num mono business-list-cell--number">
                    {{ productSummary.estimatedAmount }}
                  </td>
                  <td></td>
                  <td v-if="hasProcurementColumns" colspan="7"></td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p v-if="productLinkMessage" role="status" class="field-help">
            {{ productLinkMessage }}
          </p>
          <p v-if="screenshotMessage" role="status" class="field-help">
            {{ screenshotMessage }}
          </p>
          <p v-if="imageTaskError" role="alert">{{ imageTaskError }}</p>
          <div
            v-if="lead.leadScreenshotContentVersionIds.length > 0"
            class="lead-unassigned-screenshots"
            data-test="lead-attachments"
          >
            <h3>历史截图</h3>
            <ul v-if="screenshots.length">
              <li v-for="screenshot in screenshots" :key="screenshot.versionId">
                <span>{{ screenshot.filename }}</span>
                <ElButton
                  text
                  :data-test="`preview-screenshot-${screenshot.versionId}`"
                  @click="selectedScreenshot = screenshot"
                  >预览</ElButton
                >
                <ElButton
                  text
                  :data-test="`download-screenshot-${screenshot.versionId}`"
                  @click="
                    downloadScreenshot(
                      screenshot.materialId,
                      screenshot.versionId,
                    )
                  "
                  >下载</ElButton
                >
              </li>
            </ul>
            <p v-else role="status">截图暂时无法读取，请刷新线索资料。</p>
            <p v-if="downloadError" class="field-error" role="alert">
              {{ downloadError }}
            </p>
          </div>
        </section>
        <LegacyAttachmentsSection
          v-if="auth.session?.principalType === 'INTERNAL'"
          owner-type="LEAD"
          :owner-id="lead.id"
          :can-delete="true"
          @loaded="legacyAttachments = $event"
        />
        <section
          v-if="
            lead.reviewDecision ||
            lead.legacyApprovedOn ||
            lead.legacyReviewOpinion ||
            lead.legacyReviewNote
          "
          class="demo-card demo-card--pad"
          data-test="client-review-record"
        >
          <h2 class="form-section-title">客户审核记录</h2>
          <dl class="demo-detail-grid">
            <template v-if="lead.reviewDecision">
              <div>
                <dt>审核结果</dt>
                <dd>
                  {{
                    lead.reviewDecision.result === 'INFRINGEMENT'
                      ? '侵权'
                      : '不侵权'
                  }}
                </dd>
              </div>
              <div v-if="lead.reviewDecision.result === 'NO_INFRINGEMENT'">
                <dt>归档原因</dt>
                <dd>{{ lead.reviewDecision.reason }}</dd>
              </div>
              <div>
                <dt>审核人</dt>
                <dd>{{ lead.reviewDecision.reviewerDisplayName }}</dd>
              </div>
              <div v-if="lead.reviewDecision.result === 'NO_INFRINGEMENT'">
                <dt>归档日期</dt>
                <dd class="mono">
                  {{
                    leadBusinessDate(
                      lead.reviewDecision.archiveDate ??
                        lead.reviewDecision.archivedAt,
                    )
                  }}
                </dd>
              </div>
              <div>
                <dt>审核时间</dt>
                <dd class="mono">
                  {{ formatTime(lead.reviewDecision.decidedAt) }}
                </dd>
              </div>
            </template>
            <template
              v-if="
                lead.legacyReviewOpinion ||
                lead.legacyApprovedOn ||
                lead.legacyConfirmedOn ||
                lead.legacyReviewNote
              "
            >
              <div>
                <dt>审核意见</dt>
                <dd>
                  {{
                    translateLegacy(
                      legacyClueCheckOpinionLabels,
                      lead.legacyReviewOpinion,
                    ) || '未填写'
                  }}
                </dd>
              </div>
              <div>
                <dt>审核通过日</dt>
                <dd class="mono">
                  <FieldValue :value="lead.legacyApprovedOn || '—'" />
                </dd>
              </div>
              <div>
                <dt>客户确认日</dt>
                <dd class="mono">
                  <FieldValue :value="lead.legacyConfirmedOn || '—'" />
                </dd>
              </div>
              <div class="detail-grid__wide">
                <dt>审核备注</dt>
                <dd>{{ lead.legacyReviewNote || '未填写' }}</dd>
              </div>
            </template>
          </dl>
        </section>
        <section
          v-if="
            lead.customerEvidenceConfirmation ||
            lead.evidenceDecision ||
            lead.status === 'WAITING_EVIDENCE_DECISION' ||
            lead.status === 'TRANSFERRED_TO_NOTARY' ||
            lead.notaryMatters.length > 0
          "
          class="demo-card demo-card--pad"
          data-test="customer-evidence-confirmation"
        >
          <h2 class="form-section-title">客户取证选择</h2>
          <template v-if="lead.customerEvidenceConfirmation">
            <p>
              选择：{{
                lead.customerEvidenceConfirmation.result === 'EVIDENCE'
                  ? '同意取证'
                  : '选择不取证'
              }}
            </p>
            <p>
              决定人：
              {{
                lead.customerEvidenceConfirmation.actorKind === 'INTERNAL_PROXY'
                  ? `运营代办（客户决定） · ${lead.customerEvidenceConfirmation.actorDisplayName}`
                  : lead.customerEvidenceConfirmation.actorDisplayName
              }}
            </p>
            <p>
              决定时间：{{
                formatTime(lead.customerEvidenceConfirmation.decidedAt)
              }}
            </p>
            <p
              v-if="
                lead.customerEvidenceConfirmation.result === 'NO_EVIDENCE' &&
                lead.customerEvidenceConfirmation.reason
              "
            >
              原因：{{ lead.customerEvidenceConfirmation.reason }}
            </p>
          </template>
          <p v-else>未记录客户决定；决定日期未记录。</p>
        </section>
        <section
          v-if="lead.evidenceDecision"
          class="demo-card demo-card--pad"
          data-test="evidence-decision-record"
        >
          <h2 class="form-section-title">运营不取证归档记录</h2>
          <p>决定：不取证并归档</p>
          <p>操作人：{{ lead.evidenceDecision.decidedByDisplayName }}</p>
          <p>决定时间：{{ formatTime(lead.evidenceDecision.decidedAt) }}</p>
          <p>归档原因：{{ lead.evidenceDecision.reason }}</p>
          <p>
            归档类型：{{
              leadArchiveTypeLabels[lead.evidenceDecision.archiveType]
            }}
          </p>
          <p>
            归档日期：{{
              leadBusinessDate(
                lead.evidenceDecision.archiveDate ??
                  lead.evidenceDecision.archivedAt,
              )
            }}
          </p>
        </section>
        <section
          v-if="lead.notaryMatters.length"
          id="notary-matters"
          class="demo-card demo-card--pad"
          data-test="notary-matters"
        >
          <h2 class="form-section-title">公证取证批次</h2>
          <p>本线索已进入公证流程；新增批次会保留原有批次记录。</p>
          <ul>
            <li v-for="matter in lead.notaryMatters" :key="matter.id">
              <RouterLink
                :data-test="`matter-link-${matter.id}`"
                :to="`/notary-matters/${matter.id}`"
                >{{ matter.businessNo }}</RouterLink
              >
              · {{ matter.notaryOfficeName }} · {{ matter.batchPurpose }} ·
              {{ formatTime(matter.createdAt) }}
            </li>
          </ul>
        </section>
        <section
          v-if="lead.pendingWithdrawalApplication"
          class="demo-card demo-card--pad"
          data-test="withdrawal-pending"
        >
          <h2 class="form-section-title">待客户确认的撤回申请</h2>
          <p>
            申请人：{{ lead.pendingWithdrawalApplication.applicantDisplayName }}
          </p>
          <p>
            申请时间：{{
              formatTime(lead.pendingWithdrawalApplication.appliedAt)
            }}
          </p>
          <p>申请原因：{{ lead.pendingWithdrawalApplication.reason }}</p>
          <p>线索仍保持归档，等待原客户企业确认。</p>
        </section>
        <section
          v-if="lead.history?.length"
          class="demo-card demo-card--pad"
          data-test="withdrawal-history"
        >
          <h2 class="form-section-title">审核和撤回历史</h2>
          <ol>
            <li v-for="item in lead.history" :key="item.id">
              {{
                item.kind === 'REVIEW_DECISION'
                  ? '客户审核'
                  : item.kind === 'WITHDRAWAL_APPLICATION'
                    ? '撤回申请'
                    : item.kind === 'CUSTOMER_EVIDENCE_CONFIRMATION'
                      ? '客户取证选择（运营代办）'
                      : item.kind === 'EVIDENCE_DECISION'
                        ? '运营不取证归档'
                        : '客户确认撤回'
              }}
              · {{ formatTime(item.occurredAt) }}
              <span v-if="item.reviewerDisplayName">
                · {{ item.reviewerDisplayName }}</span
              >
              <span v-if="item.applicantDisplayName">
                · {{ item.applicantDisplayName }}</span
              >
              <span
                v-if="
                  item.kind === 'CUSTOMER_EVIDENCE_CONFIRMATION' &&
                  item.actorDisplayName
                "
              >
                · 代办人 {{ item.actorDisplayName }}</span
              >
              <span v-if="item.result">
                ·
                {{
                  item.kind === 'CUSTOMER_EVIDENCE_CONFIRMATION'
                    ? item.result === 'EVIDENCE'
                      ? '同意取证'
                      : '不取证'
                    : item.result === 'NO_INFRINGEMENT'
                      ? '判定不侵权'
                      : item.result === 'INFRINGEMENT'
                        ? '确认侵权'
                        : item.result === 'NO_EVIDENCE'
                          ? '不取证并归档'
                          : item.result
                }}</span
              >
              <span v-if="item.archiveType">
                · 归档类型
                {{
                  Object.hasOwn(leadArchiveTypeLabels, item.archiveType)
                    ? leadArchiveTypeLabels[
                        item.archiveType as keyof typeof leadArchiveTypeLabels
                      ]
                    : item.archiveType
                }}</span
              >
              <span v-if="item.archiveDate">
                · 归档日期 {{ leadBusinessDate(item.archiveDate) }}</span
              >
              <span v-if="item.reason">
                ·
                {{
                  item.kind === 'REVIEW_DECISION' ||
                  item.kind === 'EVIDENCE_DECISION'
                    ? '归档原因：'
                    : '原因：'
                }}{{ item.reason }}</span
              >
            </li>
          </ol>
        </section>
        <section class="demo-card demo-card--pad lead-record-meta">
          <h2 class="form-section-title">记录信息</h2>
          <p class="mono">创建于 {{ formatTime(lead.createdAt) }}</p>
          <p class="mono">
            更新于 {{ formatTime(lead.updatedAt) }} · 版本 {{ lead.version }}
          </p>
          <p v-if="lead.pushedAt" class="mono" data-test="push-record">
            推送于 {{ formatTime(lead.pushedAt) }} · 操作人
            {{ lead.pushedByDisplayName || '已记录运营人员' }}
          </p>
        </section>
      </template>
    </main>
    <LeadQuickActionsPanel
      v-if="workflowOpen"
      :lead-id="String(route.params.id)"
      :identity="actorKey"
      :pending-push="pendingPush"
      @pending="readPending"
      @completed="workflowCompleted"
      @close="workflowOpen = false"
    />
    <MaterialPreviewDialog
      v-if="selectedScreenshot"
      :material-id="selectedScreenshot.materialId"
      :content-version-id="selectedScreenshot.versionId"
      :filename="selectedScreenshot.filename"
      :scope-key="requestScopeKey"
      @close="selectedScreenshot = undefined"
      @unavailable="handleScreenshotUnavailable"
    />
  </div>
  <ElDialog
    v-model="removeOpen"
    title="删除线索"
    width="480px"
    data-test="lead-delete-dialog"
  >
    <p>
      确定删除线索 <strong>{{ lead?.businessNo }}</strong
      >？
    </p>
    <p class="field-help">
      已产生公证批次或诉讼案件的线索不可直接删除；删除操作与原因会永久写入删除留痕。
    </p>
    <ElInput
      v-model="removeReason"
      type="textarea"
      :rows="2"
      maxlength="500"
      show-word-limit
      data-test="lead-delete-reason"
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
        data-test="lead-delete-confirm"
        @click="confirmRemove"
        >删除</ElButton
      >
    </template>
  </ElDialog>
</template>

<style scoped>
.lead-product-table {
  min-width: 940px;
  table-layout: fixed;
}
.lead-product-table .business-list-cell--text {
  min-width: 0;
}
.lead-product-text,
.lead-product-link-row a {
  display: block;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.lead-product-link-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.lead-product-link-row a {
  flex: 1 1 auto;
}
.lead-product-link-row button {
  flex: 0 0 auto;
  border: 0;
  background: transparent;
  color: var(--color-primary);
  cursor: pointer;
}
.lead-estimate-note {
  margin: 4px 16px 10px;
}
.lead-detail-page .demo-detail-grid > div {
  padding-bottom: 8px;
}
.lead-card-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px 0;
}
.lead-card-heading h2 {
  margin: 0;
}
.lead-card-heading__actions {
  display: flex;
  gap: 8px;
}
.lead-facts-card {
  container-type: inline-size;
}
.lead-facts-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
@container (min-width: 680px) {
  .lead-facts-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@container (max-width: 479px) {
  .lead-facts-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
.lead-unassigned-screenshots {
  margin: 8px 16px 14px;
  padding-top: 8px;
  border-top: 1px solid var(--color-hairline);
}
.lead-unassigned-screenshots h3 {
  margin: 0 0 4px;
  font-size: 14px;
}
.lead-unassigned-screenshots p {
  margin: 2px 0;
}
.lead-unassigned-screenshots ul {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 6px 0 0;
  padding: 0;
  list-style: none;
}
.lead-unassigned-screenshots li {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border: 1px solid var(--color-hairline);
  border-radius: 5px;
}
</style>
