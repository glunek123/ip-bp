<script setup lang="ts">
import BackIconLink from '../../components/BackIconLink.vue';
import CaseExecutionMailingPanel from './CaseExecutionMailingPanel.vue';
import CaseExecutionFilingPanel from './CaseExecutionFilingPanel.vue';
import CaseExecutionFilingFollowupPanel from './CaseExecutionFilingFollowupPanel.vue';
import CaseExecutionFinishPanel from './CaseExecutionFinishPanel.vue';
import CaseClosurePanel from './CaseClosurePanel.vue';
import CaseArchivePanel from './CaseArchivePanel.vue';
import {
  parseCaseActionIntent,
  primaryCaseAction,
  resolveCaseDetailActions,
} from './case-workspace-actions';
import {
  resolveCaseSectionEdits,
  sectionRecordCommands,
} from './case-workspace-section-edits';
import CaseSectionRecordCorrectionPanel, {
  readCaseSectionRecordRequests,
} from './CaseSectionRecordCorrectionPanel.vue';
import ElDialog from 'element-plus/es/components/dialog/index';
import { legacyDisclosureTypeLabels, translateLegacy } from '../leads';
import CaseAdditionalActions from './CaseAdditionalActions.vue';
import CasePreservationDialog from './CasePreservationDialog.vue';

import {
  computed,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  provide,
  reactive,
  ref,
  watch,
} from 'vue';
import {
  useRoute,
  useRouter,
  onBeforeRouteLeave,
  onBeforeRouteUpdate,
} from 'vue-router';
import { ElButton } from 'element-plus/es/components/button/index.mjs';
import {
  ElDropdown,
  ElDropdownItem,
  ElDropdownMenu,
} from 'element-plus/es/components/dropdown/index.mjs';
import { ElDrawer } from 'element-plus/es/components/drawer/index.mjs';
import { ElInput } from 'element-plus/es/components/input/index.mjs';
import { ApiError, type RequestOptions } from '../../api/http';
import { getLead, type LeadDetail } from '../../api/leads';
import { listNotaryOffices } from '../../api/notary';
import {
  getCaseRoutineProfile,
  updateCaseRoutineProfile,
  type CaseRoutineProfile,
  type CaseRoutineEditInput,
} from '../../api/case-routine';
import { LeadProductsEditor, RoutineBusinessEditor } from '../leads/index';
import CaseWorkspaceShell from './CaseWorkspaceShell.vue';
import { caseListQueryKeys } from './case-list-query';
import CaseDetailsSections from './CaseDetailsSections.vue';
import CaseLegacyFactsInlineEditor from './CaseLegacyFactsInlineEditor.vue';
import {
  caseLegacyFactKeys,
  type CaseLegacyFactsSection,
} from './case-legacy-facts-fields';
import CaseConsolidationTrace from './CaseConsolidationTrace.vue';
import CaseWorkspaceFiles from './CaseWorkspaceFiles.vue';
import ProductLegacyAttachmentsCell from '../../components/ProductLegacyAttachmentsCell.vue';
import {
  legacyAttachmentContentUrl,
  listLegacyAttachments,
  type LegacyAttachmentItem,
} from '../../api/legacy-attachments';
import type { LeadProductInput } from '../../api/leads';
import { listCaseFileCatalog, exportCaseFiles } from '../../api/case-files';
import {
  getCaseClosureWorkspace,
  type CaseClosureWorkspace,
} from '../../api/case-closure-workspace';
import {
  getCaseSupplementalWorkspace,
  type CaseSupplementWorkspace,
} from '../../api/case-supplements';
import { getEvidenceSourceGroup, type EvidenceGroup } from '../../api/evidence';
import { getCaseSettlement, type CaseSettlement } from '../../api/settlements';
import CaseWorkspaceFees from './CaseWorkspaceFees.vue';
import { CaseFinancePanel } from '../settlements';
import type { CaseActualSummary } from '../settlements';
import type {
  SectionKey,
  SectionAction,
  WorkspaceTab,
} from './case-workspace-contract';
import {
  buildCaseWorkspaceEvents,
  buildCaseWorkspaceGlance,
  caseStageLabels,
  workspaceDate,
  type LeadState,
} from './case-workspace-read-model';
import { displayValue, isEmptyDisplay } from '../../utils/display-value';
import {
  updateCaseDisclosure,
  deleteCaseDisclosure,
  updateCaseLegacyProducts,
  listCaseSectionEdits,
  updateCaseSectionEdits,
  updateCaseStage,
  type CaseLegacyProductEditItem,
  type CaseSectionEditRecord,
  type CaseStage,
  revokeCaseArchive,
  archiveCase,
  caseArchiveSession,
  type ArchiveCaseInput,
  type CorrectCaseArchiveInput,
  type CaseArchiveResult,
  type CaseArchivePendingRequest,
  correctCaseArchive,
  recordCaseClosure,
  correctCaseClosure,
  caseClosureSession,
  type RecordCaseClosureInput,
  type CorrectCaseClosureInput,
  type CaseClosureResult,
  type CaseClosurePendingRequest,
  finishCaseExecution,
  correctCaseExecutionFinishRecord,
  executionFinishSession,
  type CorrectExecutionFinishRecordInput,
  type FinishCaseExecutionInput,
  type FinishCaseExecutionResult,
  getCase,
  matchCase,
  prepareCaseDefendants,
  listLawyerMatchCandidates,
  submitComplaint,
  todayShanghai,
  type CaseFile,
  type CaseDetail,
  type MatchCaseInput,
  type PrepareCaseDefendantsInput,
  type SubmitComplaintInput,
  type LawyerMatchCandidate,
  changeCaseTypes,
  getCaseTypesContext,
  updateCaseDefendantContact,
  updateCaseDefendantProfile,
  deleteCase,
} from '../../api/cases';
import {
  downloadMaterialVersion,
  listOwnerMaterials,
  uploadMaterialFile,
  type MaterialCategory,
  type OwnerMaterial,
} from '../../api/materials';
import { notifyWorkflowChanged } from '../../app/workflow-events';
import { useAuthStore } from '../../stores/auth';
import CaseComplaintConfirmationPanel from './CaseComplaintConfirmationPanel.vue';
import CaseComplaintMailingPanel from './CaseComplaintMailingPanel.vue';
import CaseComplaintSubmissionForm from './CaseComplaintSubmissionForm.vue';
import CaseFilingPanel from './CaseFilingPanel.vue';
import CaseAcceptancePanel from './CaseAcceptancePanel.vue';
import CaseDefendantContactPanel from './CaseDefendantContactPanel.vue';
import CaseResponsibleUserPanel from './CaseResponsibleUserPanel.vue';
import CaseLawyerReassignPanel from './CaseLawyerReassignPanel.vue';
import {
  getLawyerAssignmentCapability,
  type AssignCaseLawyerResult,
} from '../../api/case-lawyer-assignment';
import { leadCaseTypeLabels, leadInfringementTypeLabels } from '../leads';
import type { InfringementType, LeadCaseType } from '../../api/leads';
import CaseAcceptanceCorrectionPanel from './CaseAcceptanceCorrectionPanel.vue';
import CaseSecondInstanceAcceptancePanel from './CaseSecondInstanceAcceptancePanel.vue';
import CaseHearingPanel from './CaseHearingPanel.vue';
import CaseJudgmentPanel from './CaseJudgmentPanel.vue';
import CaseJudgmentNextStepPanel from './CaseJudgmentNextStepPanel.vue';
import CaseSecondInstancePanel from './CaseSecondInstancePanel.vue';
import CaseExecutionSubmissionPanel from './CaseExecutionSubmissionPanel.vue';
import CaseExecutionConfirmationPanel from './CaseExecutionConfirmationPanel.vue';
import {
  pendingSecondInstanceCommand,
  hasUnclearedSecondInstanceUpload,
} from './case-second-instance-recovery';
import {
  pendingExecutionCommand,
  hasUnclearedExecutionUpload,
} from './case-execution-recovery';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
defineOptions({ name: 'CaseDetailPage' });
const props = defineProps<{ id?: string }>();
const id = computed(() => props.id ?? String(route.params.id));
const identity = computed(() =>
  auth.session === null
    ? ''
    : `${auth.session.principalType}:${auth.session.user.id}:${auth.session.department?.id ?? ''}:${auth.session.authorizationRevision}`,
);
const secondInstanceActorKey = computed(() =>
  auth.session === null
    ? ''
    : `${auth.session.principalType}:${auth.session.user.id}:${auth.session.department?.id ?? ''}`,
);
const backTo = computed(() => ({
  path: '/cases',
  query: Object.fromEntries(
    Object.entries(route.query).filter(([key]) =>
      ['view', 'page', 'stage', 'stageGroup', ...caseListQueryKeys].includes(
        key,
      ),
    ),
  ),
}));
const handlingGroupsTo = computed(() => ({
  path: '/case-handling-groups',
  query: { returnTo: router.resolve(backTo.value).fullPath },
}));
const workspaceContext = computed(() => `${id.value}:${identity.value}`);
const activeTab = computed<WorkspaceTab>(() =>
  route.query.tab === 'files' || route.query.tab === 'fees'
    ? route.query.tab
    : 'details',
);
const caseFees = ref<InstanceType<typeof CaseWorkspaceFees> | null>(null);
const actualSummary = ref<CaseActualSummary>({ state: 'UNAVAILABLE' });
function selectTab(tab: WorkspaceTab): void {
  if (caseFees.value?.canLeave() === false) return;
  if (String(route.params.id) !== id.value) return;
  void router.replace({ path: route.path, query: { ...route.query, tab } });
}
watch(
  () => route.query.tab,
  (tab) => {
    if (String(route.params.id) !== id.value) return;
    if (
      tab !== undefined &&
      tab !== 'details' &&
      tab !== 'files' &&
      tab !== 'fees'
    )
      selectTab('details');
  },
  { immediate: true },
);
const lead = ref<LeadDetail | null>(null);
const leadState = ref<LeadState>('idle');
const closureWorkspace = ref<CaseClosureWorkspace | null>(null);
const supplementWorkspace = ref<CaseSupplementWorkspace | null>(null);
const evidenceGroup = ref<EvidenceGroup | null>(null);
const settlementWorkspace = ref<CaseSettlement | null>(null);
const leadMaterials = ref<OwnerMaterial[] | null>(null);
const notaryMaterials = ref<OwnerMaterial[] | null>(null);
const closureReadState = ref<LeadState>('idle');
const supplementReadState = ref<LeadState>('idle');
const evidenceReadState = ref<LeadState>('idle');
const settlementReadState = ref<LeadState>('idle');
const leadMaterialState = ref<LeadState>('idle');
const notaryMaterialState = ref<LeadState>('idle');
const detailSourcesRevision = ref(0);
const routine = ref<CaseRoutineProfile | null>(null);
const routineEditing = ref(false);
const routineSaving = ref(false);
const routineUnknown = ref(false);
const routineError = ref('');
let routineRequest: AbortController | undefined;
let routineReadGeneration = 0;
// 承办律师指派能力：只在可补指派的案件上向服务端确认，未授权时不渲染入口。
// 待匹配阶段由「匹配律师」表单承担（那里同时落结算约定），不另开指派入口。
const lawyerAssignable = ref<{ caseVersion: number } | null>(null);
/** 执行申请后续资料：有可办动作、历史或待恢复请求时才占版面。 */
const executionFollowupHasContent = computed(() => {
  const followups = item.value?.executionFilingFollowups;
  if (!followups) return false;
  return (
    followups.canRecordFeedback === true ||
    followups.canSubmitSupplement === true ||
    followups.feedbacks.length > 0 ||
    followups.supplements.length > 0
  );
});
let lawyerAssignGeneration = 0;
const additionalActions = ref<{
  canLeave: () => boolean;
  isBusy: () => boolean;
} | null>(null);
function canLeaveCaseDetail() {
  return (
    !routineSaving.value &&
    caseFees.value?.canLeave() !== false &&
    additionalActions.value?.canLeave() !== false
  );
}
onBeforeRouteLeave(canLeaveCaseDetail);
onBeforeRouteUpdate(canLeaveCaseDetail);
const drawerOpen = ref(false);
const closureBridgeRegistrationActive = ref(false);
const closureRegistrationSucceeded = ref(false);
const actionNotice = ref('');
const editorVisible = ref(true);
const editorSection = ref<SectionKey>('case-info');
const selectedCommand = ref('');
const sectionEditing = ref(false);
const inlineEditSection = ref<SectionKey | null>(null);
const inlineCommand = ref('');
const caseDraft = reactive({
  caseType: '' as LeadCaseType | '',
  infringementTypes: [] as InfringementType[],
  stage: '' as CaseStage | '',
});
const editableCaseStages: readonly CaseStage[] = [
  'PENDING_MATCH',
  'WAITING_COMPLAINT',
  'WAITING_COMPLAINT_CONFIRMATION',
  'WAITING_COMPLAINT_STAMP',
  'WAITING_FILING',
  'WAITING_FORMAL_ACCEPTANCE',
  'WAITING_HEARING',
  'WAITING_JUDGMENT',
  'SECOND_INSTANCE',
  'WAITING_EXECUTION_DOCUMENTS',
  'WAITING_EXECUTION_CONFIRMATION',
  'WAITING_EXECUTION_STAMP',
  'WAITING_EXECUTION_FILING',
  'EXECUTING',
];
const editableCaseStageOptions = editableCaseStages.map((stage) => ({
  value: stage,
  label: caseStageLabels[stage],
}));
const canEditCaseStage = computed(() => {
  const current = item.value;
  if (!current || routine.value?.canEdit !== true) return false;
  if (current.stage === 'WAITING_ARCHIVE' || current.stage === 'ARCHIVED')
    return false;
  return (
    !current.archive &&
    !current.earlyArchive &&
    !current.closure &&
    !current.earlyClosure &&
    !current.executionFinish
  );
});
const caseInfoSaving = ref(false);
const caseInfoError = ref('');
const executionDraft = reactive({
  executionOn: '',
  executionNo: '',
});
const executionSaving = ref(false);
const executionError = ref('');
const hasFormalExecutionCourtCaseNo = computed(() => {
  const entries = supplementWorkspace.value?.entries ?? [];
  const sourceId = item.value?.executionFiling?.id ?? '__missing__';
  const priorIds = new Set(
    entries
      .map((entry) => entry.priorEntryId)
      .filter((id): id is string => id !== null),
  );
  const heads = entries.filter(
    (entry) =>
      entry.kind === 'EXECUTION_FORMAL_ACCEPTANCE' &&
      !priorIds.has(entry.id) &&
      entry.sourceId === sourceId,
  );
  return heads.length === 1 && Boolean(heads[0]!.courtCaseNo);
});
const defendantProfileDrafts = reactive<
  Record<
    string,
    {
      kind?: 'PERSON' | 'ORGANIZATION';
      name?: string;
      idNo?: string;
      phone?: string;
      address?: string;
      legalRepresentative?: string;
    }
  >
>({});
const switchingToOrgDefendants = computed(() =>
  inlineEditSection.value === 'case-info'
    ? (item.value?.defendants ?? []).filter(
        (defendant) =>
          defendant.kind === 'PERSON' &&
          defendantProfileDrafts[defendant.id]?.kind === 'ORGANIZATION',
      )
    : [],
);
const caseEditFields = computed(() => {
  if (inlineEditSection.value === 'execution') {
    if (routine.value?.canEdit !== true) return null;
    const fields: Record<
      string,
      {
        kind: 'text' | 'textarea' | 'select' | 'multi' | 'date';
        value: string | string[];
        options?: Array<{ value: string; label: string }>;
      }
    > = {};
    if (!item.value?.executionFiling) {
      fields['执行立案日期'] = {
        kind: 'date',
        value: executionDraft.executionOn,
      };
    }
    if (!hasFormalExecutionCourtCaseNo.value) {
      fields['执行案号'] = {
        kind: 'text',
        value: executionDraft.executionNo,
      };
    }
    return Object.keys(fields).length > 0 ? fields : null;
  }
  if (inlineEditSection.value !== 'case-info') return null;
  const fields: Record<
    string,
    {
      kind: 'text' | 'textarea' | 'select' | 'multi' | 'date';
      value: string | string[];
      options?: Array<{ value: string; label: string }>;
    }
  > = {};
  // 被告身份信息：key 用 字段名@被告ID，避免多被告同名字段冲突；证件号/地址键名与只读字段标签保持一致。
  for (const defendant of item.value?.defendants ?? []) {
    const id = defendant.id;
    const draft = defendantProfileDrafts[id];
    const kind = draft?.kind ?? defendant.kind;
    fields[`姓名／名称@${id}`] = {
      kind: 'text',
      value: draft?.name ?? defendant.name,
    };
    fields[`类型@${id}`] = {
      kind: 'select',
      value: kind,
      options: [
        { value: 'PERSON', label: '自然人' },
        { value: 'ORGANIZATION', label: '法人／个体' },
      ],
    };
    fields[
      `${defendant.kind === 'PERSON' ? '身份证号码' : '统一社会信用代码'}@${id}`
    ] = {
      kind: 'text',
      value: draft?.idNo ?? defendant.idNo ?? '',
    };
    fields[`联系电话@${id}`] = {
      kind: 'text',
      value: draft?.phone ?? defendant.phone ?? '',
    };
    fields[`${defendant.kind === 'PERSON' ? '户籍地址' : '住所地'}@${id}`] = {
      kind: 'textarea',
      value: draft?.address ?? defendant.address ?? '',
    };
    if (defendant.kind === 'ORGANIZATION') {
      fields[`法定代表人@${id}`] = {
        kind: 'text',
        value:
          draft?.legalRepresentative ?? defendant.legalRepresentative ?? '',
      };
    }
  }
  if (canEditCaseStage.value && item.value) {
    fields['案件进展'] = {
      kind: 'select',
      value: caseDraft.stage || item.value.stage,
      options: editableCaseStageOptions,
    };
  }
  // 类型存放在来源线索上，没有来源线索的案件不允许在此更正。
  if (lead.value) {
    fields['案件类型'] = {
      kind: 'select',
      value: caseDraft.caseType,
      options: Object.entries(leadCaseTypeLabels).map(([value, label]) => ({
        value,
        label,
      })),
    };
    fields['侵权类型'] = {
      kind: 'multi',
      value: caseDraft.infringementTypes,
      options: Object.entries(leadInfringementTypeLabels).map(
        ([value, label]) => ({ value, label }),
      ),
    };
  }
  return fields;
});
function inputTargetValue(event: globalThis.Event): string {
  return (event.target as globalThis.HTMLInputElement).value;
}
function updateCaseField(label: string, value: string | string[]): void {
  const at = label.lastIndexOf('@');
  if (at > 0) {
    const field = label.slice(0, at);
    const defendantId = label.slice(at + 1);
    const draft =
      defendantProfileDrafts[defendantId] ??
      (defendantProfileDrafts[defendantId] = {});
    const text = String(value);
    if (field === '姓名／名称') draft.name = text;
    else if (field === '类型')
      draft.kind = text === 'ORGANIZATION' ? 'ORGANIZATION' : 'PERSON';
    else if (field === '身份证号码' || field === '统一社会信用代码')
      draft.idNo = text;
    else if (field === '联系电话') draft.phone = text;
    else if (field === '法定代表人') draft.legalRepresentative = text;
    else if (field === '户籍地址' || field === '住所地') draft.address = text;
    return;
  }
  if (inlineEditSection.value === 'execution') {
    if (label === '执行立案日期') executionDraft.executionOn = String(value);
    else if (label === '执行案号') executionDraft.executionNo = String(value);
    return;
  }
  if (label === '案件进展') caseDraft.stage = value as CaseStage;
  else if (label === '案件类型') caseDraft.caseType = value as LeadCaseType;
  else if (label === '侵权类型')
    caseDraft.infringementTypes = [...(value as InfringementType[])];
}
async function saveCaseInfo(): Promise<void> {
  const current = item.value;
  if (!current || caseInfoSaving.value) return;
  caseInfoSaving.value = true;
  caseInfoError.value = '';
  let contactSaved = false;
  try {
    let profileSaved = false;
    for (const [defendantId, draft] of Object.entries(defendantProfileDrafts)) {
      const target = current.defendants.find(
        (entry) => entry.id === defendantId,
      );
      if (!target) continue;
      const nextKind = draft.kind ?? target.kind;
      const nextName = (draft.name ?? target.name).trim();
      const nextIdNo = (draft.idNo ?? target.idNo ?? '').trim() || null;
      const nextPhone = (draft.phone ?? target.phone ?? '').trim() || null;
      const nextAddress =
        (draft.address ?? target.address ?? '').trim() || null;
      const nextLegal =
        nextKind === 'ORGANIZATION'
          ? (
              draft.legalRepresentative ??
              target.legalRepresentative ??
              ''
            ).trim() || null
          : null;
      const profileChanged =
        nextName !== target.name ||
        nextKind !== target.kind ||
        nextIdNo !== (target.idNo ?? null) ||
        nextLegal !== (target.legalRepresentative ?? null);
      const contactChanged =
        nextPhone !== (target.phone ?? null) ||
        nextAddress !== (target.address ?? null);
      if (!profileChanged && !contactChanged) continue;
      const contact = current.recordEdits?.defendantContacts.find(
        (entry) => entry.defendantId === defendantId,
      );
      if (!contact) continue;
      if (profileChanged) {
        await updateCaseDefendantProfile(
          current.id,
          {
            defendantId,
            expectedContactRevision: contact.contactRevision,
            idempotencyKey: globalThis.crypto.randomUUID(),
            name: nextName,
            kind: nextKind,
            idNo: nextIdNo,
            legalRepresentative: nextLegal,
            reason: '案件详情页面更正被告身份信息',
          },
          {},
        );
        profileSaved = true;
      }
      if (contactChanged) {
        await updateCaseDefendantContact(
          current.id,
          {
            defendantId,
            expectedContactRevision: profileChanged
              ? contact.contactRevision + 1
              : contact.contactRevision,
            idempotencyKey: globalThis.crypto.randomUUID(),
            phone: nextPhone,
            address: nextAddress,
          },
          {},
        );
        contactSaved = true;
      }
    }
    const source = lead.value;
    const typesChanged =
      !!source &&
      (source.caseType !== caseDraft.caseType ||
        [...source.infringementTypes].sort().join(',') !==
          [...caseDraft.infringementTypes].sort().join(','));
    if (typesChanged) {
      if (!caseDraft.caseType) throw new Error('请选择案件类型');
      if (!caseDraft.infringementTypes.length)
        throw new Error('请至少选择一种侵权类型');
      const context = await getCaseTypesContext(current.id);
      if (context.affectedCaseCount > 1) {
        const confirmed = globalThis.confirm(
          `该修改将同步影响 ${context.affectedCaseCount} 个案件（含本案），是否继续？`,
        );
        if (!confirmed) {
          caseInfoSaving.value = false;
          return;
        }
      }
      await changeCaseTypes(current.id, {
        caseType: caseDraft.caseType,
        infringementTypes: caseDraft.infringementTypes,
        reason: '案件详情页面更正案件类型',
        idempotencyKey: globalThis.crypto.randomUUID(),
      });
    }
    const stageChanged =
      canEditCaseStage.value &&
      !!caseDraft.stage &&
      caseDraft.stage !== current.stage;
    if (stageChanged) {
      await updateCaseStage(current.id, {
        stage: caseDraft.stage as CaseStage,
      });
    }
    if (!contactSaved && !typesChanged && !profileSaved && !stageChanged) {
      caseInfoError.value = '没有需要保存的改动。';
      return;
    }
    inlineEditSection.value = null;
    resetCaseInfoDrafts();
    await load();
  } catch (failure) {
    const message =
      failure instanceof Error && !('status' in failure)
        ? failure.message
        : '保存未完成，请核对字段后重试。';
    caseInfoError.value = contactSaved
      ? `联系方式已保存，其他改动未保存：${message}`
      : message;
    if (contactSaved) await load();
  } finally {
    caseInfoSaving.value = false;
  }
}

async function saveExecutionInfo(): Promise<void> {
  const current = item.value;
  if (!current || executionSaving.value) return;
  executionSaving.value = true;
  executionError.value = '';
  try {
    const initialOn = current.legacyFacts?.executionOn?.slice(0, 10) ?? '';
    const initialNo = current.legacyFacts?.executionNo ?? '';
    const fields: Record<string, string | null> = {};
    if (!current.executionFiling) {
      const nextOn = executionDraft.executionOn.trim();
      if (nextOn !== initialOn) {
        fields.executionOn = nextOn === '' ? null : nextOn;
      }
    }
    if (!hasFormalExecutionCourtCaseNo.value) {
      const nextNo = executionDraft.executionNo.trim();
      if (nextNo !== initialNo) {
        fields.executionNo = nextNo === '' ? null : nextNo;
      }
    }
    if (Object.keys(fields).length === 0) {
      executionError.value = '没有需要保存的改动。';
      return;
    }
    await updateCaseSectionEdits(current.id, {
      section: 'execution',
      fields,
    });
    inlineEditSection.value = null;
    await load();
  } catch (failure) {
    executionError.value =
      failure instanceof Error ? failure.message : '保存失败，请稍后重试';
  } finally {
    executionSaving.value = false;
  }
}

const editRequest = ref(0);
const timelineView = ref(false);
// Each command has one instance. Hiding the drawer or switching its view never resets it.
const openedCommands = ref(new Set<string>());
type WorkspaceCommand = { id: string; section: SectionKey; label: string };
const openedCommandEntries = ref(new Map<string, WorkspaceCommand>());
const recordRequestRevision = ref(0);
const recordRecovery = computed(() => {
  void recordRequestRevision.value;
  const current = item.value;
  if (!current || !secondInstanceActorKey.value)
    return { commands: [] as WorkspaceCommand[], error: '' };
  try {
    const stored = readCaseSectionRecordRequests(
      secondInstanceActorKey.value,
      current.id,
    );
    return {
      commands: sectionRecordCommands.filter((command) =>
        stored.some(({ request }) => request.kind === command.kind),
      ),
      error: '',
    };
  } catch {
    return {
      commands: [] as WorkspaceCommand[],
      error:
        '资料更正原请求恢复记录无法读取，请保留当前会话核查；不会自动重发。',
    };
  }
});
const commands = computed<WorkspaceCommand[]>(() => {
  const current = item.value;
  if (!current) return [];
  const result: WorkspaceCommand[] = resolveCaseDetailActions(current);
  if (finishPending.value && !result.some((entry) => entry.id === 'finish'))
    result.push({
      id: 'finish',
      section: 'execution',
      label: '核对执行结束原请求／显式重试',
    });
  if (closurePending.value && !result.some((entry) => entry.id === 'closure'))
    result.push({
      id: 'closure',
      section: 'closure-info',
      label: '核对结案原请求／显式重试',
    });
  if (archivePending.value && !result.some((entry) => entry.id === 'archive'))
    result.push({
      id: 'archive',
      section: 'closure-info',
      label: '核对归档原请求／显式重试',
    });
  if (
    complaintUnknown.value &&
    !result.some((entry) => entry.id === 'complaint')
  )
    result.push({
      id: 'complaint',
      section: 'first-instance',
      label: '核对起诉材料原请求／显式重试',
    });
  if (matchUnknown.value && !result.some((entry) => entry.id === 'match'))
    result.push({
      id: 'match',
      section: 'case-info',
      label: '核对匹配原请求／显式重试',
    });
  const recoveryIdentity = {
    actor: secondInstanceActorKey.value,
    caseId: current.id,
  };

  if (
    (pendingSecondInstanceCommand(recoveryIdentity) ||
      hasUnclearedSecondInstanceUpload(recoveryIdentity)) &&
    !result.some((entry) => entry.id === 'second-instance')
  )
    result.push({
      id: 'second-instance',
      section: 'second-instance',
      label: '核对二审原请求／上传结果',
    });
  if (
    (pendingExecutionCommand(recoveryIdentity) ||
      hasUnclearedExecutionUpload(recoveryIdentity)) &&
    !result.some((entry) => entry.id === 'execution-submission')
  )
    result.push({
      id: 'execution-submission',
      section: 'execution',
      label: '核对执行材料原请求／上传结果',
    });
  // 服务端确认可指派后，才在详情页提供补指派／变更入口。
  if (
    lawyerAssignable.value &&
    !result.some((entry) => entry.id === 'assign-lawyer')
  )
    result.push({
      id: 'assign-lawyer',
      section: 'case-info',
      label: current.lawyers.length ? '变更承办律师' : '指派律师',
    });
  return result;
});
const priorEditors = computed(() =>
  [...openedCommandEntries.value.values()].filter(
    (previous) =>
      !commands.value.some((entry) => entry.id === previous.id) &&
      !sectionEditCommands.value.some((entry) => entry.id === previous.id) &&
      !recordRecovery.value.commands.some((entry) => entry.id === previous.id),
  ),
);
const businessCommands = computed(() =>
  commands.value.filter(
    (entry) =>
      entry.id !== 'defendant-contact-update' &&
      entry.id !== 'acceptance-correction' &&
      entry.id !== 'second-instance-acceptance',
  ),
);
const sectionEditCommands = computed(() =>
  item.value
    ? resolveCaseSectionEdits(item.value).filter(
        (command) =>
          !(command.id === 'closure' && closurePending.value) &&
          !(command.id === 'archive' && archivePending.value),
      )
    : [],
);
const recordRegistrationCommands = computed(() =>
  commands.value.filter(
    (command) =>
      command.id === 'second-instance-acceptance' &&
      item.value?.recordEdits?.secondInstanceAcceptances?.some(
        (entry) => entry.canEdit && entry.acceptanceRevision === 0,
      ),
  ),
);
const sectionActions = computed<Record<SectionKey, SectionAction>>(() => {
  const canEditLegacyFacts = routine.value?.canEdit === true;
  const hasCommand = (section: SectionKey) =>
    sectionEditCommands.value.some((command) => command.section === section);
  const current = item.value;
  const caseEditHint = !current?.recordEdits
    ? '\u5f53\u524d\u63a5\u53e3\u672a\u63d0\u4f9b\u8054\u7cfb\u65b9\u5f0f\u7248\u672c\u4e0e\u64cd\u4f5c\u6743\u9650\uff0c\u8054\u7cfb\u65b9\u5f0f\u7f16\u8f91\u6682\u4e0d\u53ef\u7528\u3002'
    : !current.recordEdits.canUpdateDefendantContact
      ? '\u5f53\u524d\u8d26\u53f7\u6ca1\u6709\u66f4\u65b0\u88ab\u544a\u8054\u7cfb\u65b9\u5f0f\u7684\u6848\u4ef6\u6743\u9650\u3002'
      : current.defendants.length === 0
        ? '\u5f53\u524d\u6848\u4ef6\u6ca1\u6709\u53ef\u7f16\u8f91\u7684\u88ab\u544a\u8d44\u6599\u3002'
        : current.recordEdits.defendantContacts.length !==
            current.defendants.length
          ? '\u88ab\u544a\u8054\u7cfb\u65b9\u5f0f\u7248\u672c\u4fe1\u606f\u4e0d\u5b8c\u6574\uff0c\u6682\u4e0d\u80fd\u7f16\u8f91\u3002'
          : '\u9009\u62e9\u5339\u914d\u529e\u7406\u6216\u66f4\u65b0\u88ab\u544a\u8054\u7cfb\u65b9\u5f0f\u3002';
  const acceptanceEditHint = !current?.recordEdits
    ? '\u5f53\u524d\u63a5\u53e3\u672a\u63d0\u4f9b\u53d7\u7406\u66f4\u6b63\u7248\u672c\u4e0e\u64cd\u4f5c\u6743\u9650\uff0c\u53d7\u7406\u66f4\u6b63\u6682\u4e0d\u53ef\u7528\u3002'
    : !current.recordEdits.canCorrectAcceptance
      ? '\u5f53\u524d\u8d26\u53f7\u6ca1\u6709\u66f4\u6b63\u4e00\u5ba1\u53d7\u7406\u4fe1\u606f\u7684\u6848\u4ef6\u6743\u9650\u3002'
      : current.acceptances.length === 0
        ? '\u5f53\u524d\u6848\u4ef6\u6ca1\u6709\u5df2\u767b\u8bb0\u7684\u4e00\u5ba1\u53d7\u7406\u4e8b\u5b9e\uff0c\u4e0d\u80fd\u66f4\u6b63\u3002'
        : current.recordEdits.acceptanceCorrections.length !==
            current.acceptances.length
          ? '\u53d7\u7406\u66f4\u6b63\u7248\u672c\u4fe1\u606f\u4e0d\u5b8c\u6574\uff0c\u6682\u4e0d\u80fd\u66f4\u6b63\u3002'
          : '\u9009\u62e9\u4e00\u5ba1\u529e\u7406\u6216\u66f4\u6b63\u5df2\u767b\u8bb0\u53d7\u7406\u3002';
  return {
    'case-info': {
      // 迁入案件没有联系方式和类型版本，补充字段仍需可更正。
      enabled: hasCommand('case-info') || canEditLegacyFacts,
      label: '编辑',
      hint: hasCommand('case-info') || canEditLegacyFacts ? '' : caseEditHint,
    },
    'lead-info': {
      enabled: routine.value?.canEdit === true,
      label: '编辑',
      hint: routine.value?.canEdit
        ? ''
        : leadState.value === 'denied'
          ? '无权读取来源线索；案件仍可查看。'
          : '当前账号不能编辑本案资料。',
    },
    'first-instance': {
      // 有原生受理/开庭记录时走版本更正；没有记录时仍可更正迁入的诉调号与开庭日期。
      enabled: hasCommand('first-instance') || canEditLegacyFacts,
      label: '编辑',
      hint:
        hasCommand('first-instance') || canEditLegacyFacts
          ? ''
          : acceptanceEditHint,
    },
    'second-instance': {
      enabled: hasCommand('second-instance') || canEditLegacyFacts,
      label: '编辑',
      hint:
        hasCommand('second-instance') || canEditLegacyFacts
          ? ''
          : '当前账号不能编辑本案资料。',
    },
    judgment: {
      enabled: hasCommand('judgment') || canEditLegacyFacts,
      label: '编辑',
      hint:
        hasCommand('judgment') || canEditLegacyFacts
          ? ''
          : '当前账号不能编辑本案资料。',
    },
    execution: {
      enabled: hasCommand('execution') || canEditLegacyFacts,
      label: '编辑',
      hint:
        hasCommand('execution') || canEditLegacyFacts
          ? ''
          : '当前账号不能编辑本案资料。',
    },
    'closure-info':
      closurePending.value || archivePending.value
        ? {
            enabled: false,
            label: '编辑',
            hint: '请先从原办理入口核对待确认请求，再更正已登记资料。',
          }
        : {
            enabled: hasCommand('closure-info') || canEditLegacyFacts,
            label: '编辑',
            hint:
              hasCommand('closure-info') || canEditLegacyFacts
                ? ''
                : '当前账号不能编辑本案资料。',
          },
    timeline: {
      enabled: false,
      label: '只读',
      hint: '流程时间轴保留真实审计，不允许直接改写；可查看记录。',
    },
  };
});
const inlineOptions = computed(() =>
  inlineEditSection.value
    ? sectionEditCommands.value.filter(
        (entry) => entry.section === inlineEditSection.value,
      )
    : [],
);
const editorCommands = computed(() => {
  if (sectionEditing.value)
    return [
      ...sectionEditCommands.value,
      ...recordRecovery.value.commands.filter(
        (command) =>
          !sectionEditCommands.value.some((entry) => entry.id === command.id),
      ),
    ].filter((entry) => entry.section === editorSection.value);
  const entries = [...commands.value];
  for (const previous of openedCommandEntries.value.values())
    if (
      !previous.id.startsWith('record-') &&
      !entries.some((entry) => entry.id === previous.id)
    )
      entries.push(previous);
  return editorSection.value === 'timeline'
    ? entries
    : entries.filter((command) => command.section === editorSection.value);
});
const primaryCommand = computed(() =>
  primaryCaseAction(item.value?.stage, businessCommands.value),
);
const removeOpen = ref(false);
const removeReason = ref('');
const preservationOpen = ref(false);
const removeBusy = ref(false);
const removeError = ref('');
async function confirmRemove(): Promise<void> {
  const target = item.value;
  if (!target || removeBusy.value) return;
  const reason = removeReason.value.trim();
  if (reason.length < 1) {
    removeError.value = '请填写删除原因（1 至 500 字）';
    return;
  }
  removeBusy.value = true;
  removeError.value = '';
  try {
    await deleteCase(target.id, reason, target.version);
    removeOpen.value = false;
    await router.push(backTo.value);
  } catch (error) {
    removeError.value =
      error instanceof ApiError ? error.message : '删除失败，请稍后重试';
  } finally {
    removeBusy.value = false;
  }
}
const moreCommands = computed(() =>
  businessCommands.value.filter(
    (entry) =>
      entry.id !== primaryCommand.value?.id && entry.id !== 'assign-lawyer',
  ),
);
const sectionEdits = ref<CaseSectionEditRecord[]>([]);
const glance = computed(() =>
  item.value ? buildCaseWorkspaceGlance(item.value) : [],
);
const workspaceSubtitle = computed(() => {
  const current = item.value;
  if (!current) return '';
  const court =
    [current.courtName, current.courtCaseNo].filter(Boolean).join(' ') ||
    '法院未登记';
  const judge = current.judgeName ? ` · 法官 ${current.judgeName}` : '';
  const defendantNames = current.defendants
    .map((entry) => entry.name)
    .filter(Boolean)
    .join('、');
  const party = defendantNames
    ? `${current.customer.name} 诉 ${defendantNames}`
    : current.customer.name;
  return `${court}${judge} · ${party} · ${stageLabel(current.stage)}`;
});
const timelineEvents = computed(() =>
  item.value
    ? buildCaseWorkspaceEvents(
        item.value,
        supplementWorkspace.value,
        sectionEdits.value,
      )
    : [],
);
/** 顶栏「更多操作」下拉统一处理。 */
async function onWorkspaceCommand(command: string): Promise<void> {
  if (command === 'refresh') {
    await load();
    return;
  }
  if (command === 'delete') {
    removeOpen.value = true;
    return;
  }
  if (command === 'handling-groups') {
    await router.push(handlingGroupsTo.value);
    return;
  }
  if (command === 'evidence') {
    await router.push({
      path: '/evidence',
      query: { entrySourceKind: 'CASE', entrySourceId: item.value?.id },
    });
    return;
  }
  if (command.startsWith('recover:')) {
    const id = command.slice('recover:'.length);
    const target = recordRecovery.value.commands.find(
      (entry) => entry.id === id,
    );
    if (target) openCommand(target, true);
    return;
  }
  const target = [
    ...moreCommands.value,
    ...recordRegistrationCommands.value,
  ].find((entry) => entry.id === command);
  if (target) openCommand(target);
}

function openCommand(command: WorkspaceCommand, editing = false): void {
  if (routineEditing.value || routineSaving.value) return;
  const permitted = editing
    ? [...sectionEditCommands.value, ...recordRecovery.value.commands]
    : commands.value;
  if (!permitted.some((entry) => entry.id === command.id)) return;
  if (
    !editing &&
    command.id === 'closure' &&
    item.value?.stage === 'WAITING_ARCHIVE' &&
    !item.value.closure
  )
    closureBridgeRegistrationActive.value = true;
  sectionEditing.value = editing;
  if (editing) editRequest.value += 1;
  timelineView.value = false;
  editorSection.value = command.section;
  selectedCommand.value = command.id;
  openedCommands.value.add(command.id);
  openedCommandEntries.value.set(command.id, command);
  drawerOpen.value = true;
}
function reopenPriorEditor(previous: WorkspaceCommand): void {
  if (!priorEditors.value.some((entry) => entry.id === previous.id)) return;
  sectionEditing.value = previous.id.startsWith('record-');
  timelineView.value = false;
  editorSection.value = previous.section;
  selectedCommand.value = previous.id;
  drawerOpen.value = true;
}
function editSection(section: SectionKey): void {
  if (routineSaving.value) return;
  if (!sectionActions.value[section].enabled) return;
  if (section === 'lead-info') {
    // 线索卡片与其它卡片互斥进入编辑，避免两套编辑区同时展开造成状态错乱。
    inlineEditSection.value = null;
    if (routineEditing.value) {
      // 再次点击收起线索编辑区。
      routineEditing.value = false;
      closeLegacyFactsInline();
      return;
    }
    if (routine.value?.canEdit && !drawerOpen.value)
      routineEditing.value = true;
    openLegacyFactsInline('lead-info');
    return;
  }
  // 切到其它卡片时先收起线索编辑区，否则线索编辑态会挡住后续所有编辑入口。
  if (routineEditing.value) {
    routineEditing.value = false;
    closeLegacyFactsInline();
  }
  if (
    section === 'case-info' ||
    section === 'judgment' ||
    section === 'first-instance' ||
    section === 'execution' ||
    section === 'second-instance' ||
    section === 'closure-info'
  ) {
    if (inlineEditSection.value === section) {
      inlineEditSection.value = null;
      closeLegacyFactsInline();
      return;
    }
    inlineEditSection.value = section;
    editRequest.value += 1;
    if (section === 'case-info') {
      caseDraft.caseType = lead.value?.caseType ?? '';
      caseDraft.infringementTypes = [...(lead.value?.infringementTypes ?? [])];
      caseDraft.stage = item.value?.stage ?? '';
      caseInfoError.value = '';
    } else if (section === 'execution') {
      executionDraft.executionOn =
        item.value?.legacyFacts?.executionOn?.slice(0, 10) ?? '';
      executionDraft.executionNo = item.value?.legacyFacts?.executionNo ?? '';
      executionError.value = '';
    }
    // 迁入案件没有原生子记录时，补充字段仍在同一张卡片内原位更正。
    if (
      section === 'case-info' ||
      section === 'first-instance' ||
      section === 'second-instance' ||
      section === 'judgment' ||
      section === 'closure-info'
    )
      openLegacyFactsInline(section);
    else {
      legacyInlineSection.value = null;
      legacyError.value = '';
    }
    inlineCommand.value =
      sectionEditCommands.value.find((entry) => entry.section === section)
        ?.id ?? '';
    drawerOpen.value = false;
    return;
  }
  const choices = sectionEditCommands.value.filter(
    (entry) => entry.section === section,
  );
  if (choices.length === 0) return;
  timelineView.value = false;
  editorSection.value = section;
  sectionEditing.value = true;
  if (choices.length === 1) {
    openCommand(choices[0], true);
    return;
  }
  selectedCommand.value = '';
  drawerOpen.value = true;
}
function chooseCommand(commandId: string): void {
  const command = editorCommands.value.find((entry) => entry.id === commandId);
  if (!command) return;
  if (sectionEditing.value) editRequest.value += 1;
  selectedCommand.value = command.id;
  openedCommands.value.add(command.id);
  openedCommandEntries.value.set(command.id, command);
}
async function viewTimeline(): Promise<void> {
  sectionEditing.value = false;
  timelineView.value = true;
  drawerOpen.value = true;
  await loadSectionEdits();
}
/** 卡片更正留痕：读取失败不阻断时间线其余内容。 */
async function loadSectionEdits(): Promise<void> {
  const current = item.value;
  if (!current) return;
  try {
    sectionEdits.value = await listCaseSectionEdits(current.id);
  } catch {
    sectionEdits.value = [];
  }
}
function recordEditAccessLost(): void {
  contextRevision += 1;
  readRevision += 1;
  request?.abort();
  request = undefined;
  clearContext();
  void load();
}
function closeRecordEdit(): void {
  if (!closureRegistrationSucceeded.value)
    closureBridgeRegistrationActive.value = false;
  drawerOpen.value = false;
}
function selectInlineCommand(command: WorkspaceCommand): void {
  // 只内联已登记资料的更正；流程办理命令继续走原抽屉。
  if (
    command.id.startsWith('record-') ||
    command.id === 'acceptance-correction' ||
    command.id === 'archive'
  ) {
    inlineCommand.value = command.id;
    return;
  }
  closeInlineEdit();
  openCommand(command, true);
}
function resetCaseInfoDrafts(): void {
  for (const key of Object.keys(defendantProfileDrafts))
    delete defendantProfileDrafts[key];
  caseDraft.caseType = lead.value?.caseType ?? '';
  caseDraft.infringementTypes = [...(lead.value?.infringementTypes ?? [])];
  caseDraft.stage = item.value?.stage ?? '';
  caseInfoError.value = '';
}
function closeInlineEdit(): void {
  inlineEditSection.value = null;
  resetCaseInfoDrafts();
  closeLegacyFactsInline();
}
function closeRoutineEditor(): void {
  routineEditing.value = false;
  closeLegacyFactsInline();
}
function changedInlineEdit(): void {
  inlineEditSection.value = null;
  closeLegacyFactsInline();
  void load();
}

function handleAdditionalActionSuccess(action: string) {
  if (action === 'record-closure' && item.value?.stage === 'WAITING_ARCHIVE')
    closureRegistrationSucceeded.value = true;
  void load();
}
function lawyerAssigned(result: AssignCaseLawyerResult): void {
  drawerOpen.value = false;
  actionNotice.value =
    result.outcome === 'NO_CHANGE'
      ? '承办律师未变化，案件未写入。'
      : result.outcome === 'REASSIGNED'
        ? '已变更承办律师，正在刷新案件。'
        : '已指派承办律师，正在刷新案件。';
  void load();
}
function openLawyerAssign(): void {
  const command = commands.value.find((entry) => entry.id === 'assign-lawyer');
  if (!command) return;
  openCommand(command);
}
// 让费用管理里的结算卡片能直接发起指派，不必让运营自己找按钮。
provide<(() => void) | null>('case:open-lawyer-assign', openLawyerAssign);
function openUpload(): void {
  const stage = item.value?.stage;
  const uploadCommands: Partial<Record<CaseDetail['stage'], string>> = {
    WAITING_COMPLAINT: 'complaint',
    WAITING_COMPLAINT_STAMP: 'mail-complaint',
    WAITING_FILING: 'filing',
    WAITING_FORMAL_ACCEPTANCE: 'acceptance',
    WAITING_JUDGMENT: 'judgment',
    SECOND_INSTANCE: 'second-instance',
    WAITING_EXECUTION_DOCUMENTS: 'execution-submission',
    WAITING_EXECUTION_CONFIRMATION:
      item.value?.origin?.kind === 'EXTERNAL_ENTRY' &&
      item.value.origin.initialStage === 'WAITING_EXECUTION_CONFIRMATION' &&
      item.value.executionSubmission.current === null
        ? 'execution-upload'
        : 'execution-submission',
    WAITING_EXECUTION_STAMP: 'execution-mailing',
    WAITING_EXECUTION_FILING: 'execution-filing',
    EXECUTING: 'finish',
    WAITING_ARCHIVE: 'closure',
  };
  const command = commands.value.find(
    (entry) => stage && entry.id === uploadCommands[stage],
  );
  if (command) openCommand(command);
}
function listCaseMaterials(caseId: string, options?: RequestOptions) {
  return listOwnerMaterials('CASE', caseId, options);
}
const state = ref<'loading' | 'ready' | 'missing' | 'failed'>('loading');
const revokeDialog = ref(false);
const revokeReason = ref('');
const revokeSaving = ref(false);
const revokeError = ref('');
const legacySaving = ref(false);
const legacyError = ref('');
const legacyAttachments = ref<LegacyAttachmentItem[]>([]);
const caseMaterials = ref<OwnerMaterial[]>([]);
const tortAttachmentsByLegacyId = computed(() => {
  const map = new Map<string, LegacyAttachmentItem[]>();
  for (const att of legacyAttachments.value) {
    if (att.categoryCode !== 'CASE_TORT_TORT_FILE' || !att.legacyOwnerId)
      continue;
    const list = map.get(att.legacyOwnerId);
    if (list) list.push(att);
    else map.set(att.legacyOwnerId, [att]);
  }
  return map;
});
type DisclosureDisplayFile =
  | {
      kind: 'material';
      key: string;
      name: string;
      materialId: string;
      contentVersionId: string;
    }
  | {
      kind: 'legacy';
      key: string;
      name: string;
      url: string;
    };
const disclosureAttachmentFiles = computed<DisclosureDisplayFile[]>(() => {
  const files: DisclosureDisplayFile[] = [];
  const seenMaterialKeys = new Set<string>();
  const pushMaterial = (entry: {
    materialId: string;
    contentVersionId: string;
    originalFilename: string;
  }) => {
    const key = `material:${entry.materialId}:${entry.contentVersionId}`;
    if (seenMaterialKeys.has(key)) return;
    seenMaterialKeys.add(key);
    files.push({
      kind: 'material',
      key,
      name: entry.originalFilename,
      materialId: entry.materialId,
      contentVersionId: entry.contentVersionId,
    });
  };
  for (const file of item.value?.certificate?.disclosureFiles ?? []) {
    pushMaterial(file);
  }
  for (const material of caseMaterials.value) {
    if (
      material.status !== 'ACTIVE' ||
      material.currentVersionId === null ||
      material.category !== 'CASE_COURT_DISCLOSURE_ATTACHMENT'
    )
      continue;
    const version = material.contentVersions.find(
      (entry) => entry.id === material.currentVersionId,
    );
    if (!version) continue;
    pushMaterial({
      materialId: material.id,
      contentVersionId: version.id,
      originalFilename: version.originalFilename,
    });
  }
  for (const att of legacyAttachments.value) {
    if (
      att.categoryCode !== 'CASE_DISCLOSURE_FILE' &&
      att.categoryCode !== 'CASE_DISCLOSURE_SALES_FILE'
    )
      continue;
    files.push({
      kind: 'legacy',
      key: `legacy:${att.id}`,
      name: att.filename || att.title || '披露文件',
      url: legacyAttachmentContentUrl(att.id),
    });
  }
  return files;
});
function truncateProductLink(url: string): string {
  return url.length > 26 ? `${url.slice(0, 26)}…` : url;
}
const legacyProductsEditing = ref(false);
const legacyProductsSaving = ref(false);
const legacyProductsError = ref('');
const editableLegacyProducts = computed(() =>
  (item.value?.legacyProducts ?? []).map((product, index) => ({
    id: product.legacyTortId,
    position: index + 1,
    title: product.title,
    url: product.url,
    quantity: Math.round(Number(product.quantity) || 0),
    unitPrice: product.unitPrice,
    commentCount: Math.round(Number(product.commentCount) || 0),
    estimatedAmount: product.estimatedAmount,
    tortNotes: product.tortNotes ?? null,
    orderSpecs: product.orderSpecs ?? null,
    orderAmount: product.orderAmount ?? null,
    orderExpress: product.orderExpress ?? null,
    orderTracking: product.orderTracking ?? null,
    orderStatus: product.orderStatus ?? null,
    exhibitNumber: product.exhibitNumber ?? null,
    exhibitShelf: product.exhibitShelf ?? null,
    exhibitOutbound: product.exhibitOutbound ?? null,
    returnAmount: product.returnAmount ?? null,
    returnShipping: product.returnShipping ?? null,
  })),
);
const disclosureDialog = ref(false);
const disclosureSaving = ref(false);
const disclosureError = ref('');
const disclosureForm = ref({
  extraInfo: '',
});
const disclosurePendingFiles = ref<globalThis.File[]>([]);
const refreshing = ref(false);
const refreshError = ref('');
const item = ref<CaseDetail>();

function openRevokeDialog() {
  revokeReason.value = '';
  revokeError.value = '';
  revokeDialog.value = true;
}

async function confirmRevoke() {
  if (!item.value) return;
  const reason = revokeReason.value.trim();
  if (!reason) {
    revokeError.value = '请填写撤销原因';
    return;
  }
  revokeSaving.value = true;
  revokeError.value = '';
  try {
    await revokeCaseArchive(item.value.id, reason, {});
    revokeDialog.value = false;
    await load();
  } catch (error) {
    revokeError.value =
      error instanceof Error ? error.message : '撤销失败，请稍后重试';
  } finally {
    revokeSaving.value = false;
  }
}

const legacyInlineSection = ref<CaseLegacyFactsSection | null>(null);
const notaryOfficeNames = ref<string[]>([]);
let notaryOfficeRequest: AbortController | undefined;
const legacyFactsSections: readonly CaseLegacyFactsSection[] = [
  'case-info',
  'lead-info',
  'first-instance',
  'second-instance',
  'judgment',
  'execution',
  'closure-info',
];
const legacyFactsInitial = computed<Record<string, string>>(() => {
  const facts = item.value?.legacyFacts as
    Record<string, string | null> | undefined;
  const values: Record<string, string> = {};
  for (const section of legacyFactsSections)
    for (const key of caseLegacyFactKeys(section))
      values[key] = facts?.[key] ?? '';
  values.matchedOn = item.value?.matchedOn?.slice(0, 10) ?? '';
  values.courtCaseNo = item.value?.courtCaseNo ?? '';
  values.judgeName = item.value?.judgeName ?? '';
  return values;
});

async function loadNotaryOfficeNames(): Promise<void> {
  if (notaryOfficeNames.value.length > 0) return;
  notaryOfficeRequest?.abort();
  const controller = new AbortController();
  notaryOfficeRequest = controller;
  try {
    const list = await listNotaryOffices({ signal: controller.signal });
    notaryOfficeNames.value = list.items.map((office) => office.name);
  } catch {
    // 主数据不可用时保留当前值选项，不阻断历史字段更正。
  }
}

function openLegacyFactsInline(section: CaseLegacyFactsSection): void {
  if (routine.value?.canEdit !== true) return;
  legacyError.value = '';
  legacyInlineSection.value = section;
  if (section === 'lead-info') void loadNotaryOfficeNames();
}

function closeLegacyFactsInline(): void {
  legacyInlineSection.value = null;
  if (!routineEditing.value) inlineEditSection.value = null;
  legacyError.value = '';
}

async function saveLegacyFacts(payload: {
  values: Record<string, string>;
  reason: string;
}): Promise<void> {
  const current = item.value;
  const section = legacyInlineSection.value;
  if (!current || !section || legacySaving.value) return;
  legacySaving.value = true;
  legacyError.value = '';
  try {
    // 只提交「改动过」的字段：
    // 1) 不会跨卡片清空其它卡片的补充信息；
    // 2) 取不到初值的键不会被整段写成 null，避免覆盖库里已有值。
    const initial = legacyFactsInitial.value;
    const fields: Record<string, string | null> = {};
    for (const key of caseLegacyFactKeys(section)) {
      const value = (payload.values[key] ?? '').trim();
      if (value === (initial[key] ?? '').trim()) continue;
      fields[key] = value === '' ? null : value;
    }
    if (Object.keys(fields).length === 0) {
      legacyError.value = '没有需要保存的改动。';
      return;
    }
    await updateCaseSectionEdits(current.id, {
      section,
      reason: payload.reason || null,
      fields,
    });
    legacyInlineSection.value = null;
    inlineEditSection.value = null;
    await load();
  } catch (error) {
    legacyError.value =
      error instanceof Error ? error.message : '保存失败，请稍后重试';
  } finally {
    legacySaving.value = false;
  }
}

async function saveLegacyProducts(products: LeadProductInput[]) {
  if (!item.value || legacyProductsSaving.value) return;
  legacyProductsSaving.value = true;
  legacyProductsError.value = '';
  const knownIds = new Set(
    (item.value.legacyProducts ?? []).map((p) => p.legacyTortId),
  );
  const payload: CaseLegacyProductEditItem[] = products.map((p) => ({
    ...(p.id && knownIds.has(p.id) ? { legacyTortId: p.id } : {}),
    title: p.title ?? null,
    url: p.url ?? null,
    quantity: p.quantity,
    unitPrice: p.unitPrice,
    commentCount: p.commentCount,
    tortNotes: p.tortNotes ?? null,
    orderSpecs: p.orderSpecs ?? null,
    orderAmount: p.orderAmount ?? null,
    orderExpress: p.orderExpress ?? null,
    orderTracking: p.orderTracking ?? null,
    orderStatus: p.orderStatus ?? null,
    exhibitNumber: p.exhibitNumber ?? null,
    exhibitShelf: p.exhibitShelf ?? null,
    exhibitOutbound: p.exhibitOutbound ?? null,
    returnAmount: p.returnAmount ?? null,
    returnShipping: p.returnShipping ?? null,
  }));
  try {
    await updateCaseLegacyProducts(item.value.id, payload);
    legacyProductsEditing.value = false;
    await load();
  } catch (error) {
    legacyProductsError.value =
      error instanceof Error ? error.message : '涉案商品保存失败，请稍后重试';
  } finally {
    legacyProductsSaving.value = false;
  }
}

function openDisclosureEdit() {
  const d = item.value?.disclosure;
  disclosureForm.value = {
    extraInfo: d?.extraInfo ?? '',
  };
  disclosurePendingFiles.value = [];
  disclosureError.value = '';
  disclosureDialog.value = true;
}

function onDisclosureFileSelect(event: globalThis.Event) {
  const input = event.target as globalThis.HTMLInputElement | null;
  const picked = Array.from(input?.files ?? []);
  if (input) input.value = '';
  if (picked.length === 0) return;
  const allowed = new Map([
    ['.pdf', 'application/pdf'],
    ['.jpg', 'image/jpeg'],
    ['.jpeg', 'image/jpeg'],
    ['.png', 'image/png'],
  ]);
  for (const file of picked) {
    const ext =
      file.name
        .trim()
        .toLowerCase()
        .match(/\.[^.]+$/u)?.[0] ?? '';
    if (allowed.get(ext) !== file.type || file.size > 20 * 1024 * 1024) {
      disclosureError.value =
        '披露文件仅支持不超过 20MB 的 PDF、JPG 或 PNG 文件';
      return;
    }
  }
  disclosureError.value = '';
  const next = [...disclosurePendingFiles.value];
  for (const file of picked) {
    if (
      !next.some(
        (existing) =>
          existing.name === file.name && existing.size === file.size,
      )
    )
      next.push(file);
  }
  disclosurePendingFiles.value = next;
}

function removePendingDisclosureFile(index: number) {
  disclosurePendingFiles.value = disclosurePendingFiles.value.filter(
    (_, currentIndex) => currentIndex !== index,
  );
}

async function saveDisclosure() {
  if (!item.value) return;
  disclosureSaving.value = true;
  disclosureError.value = '';
  try {
    for (const file of disclosurePendingFiles.value) {
      await uploadMaterialFile({
        ownerType: 'CASE',
        ownerId: item.value.id,
        category: 'CASE_COURT_DISCLOSURE_ATTACHMENT',
        purpose: 'CASE_COURT_DISCLOSURE_ATTACHMENT',
        caseSupplementReason: '案件详情编辑披露信息上传披露文件',
        file,
      });
    }
    await updateCaseDisclosure(
      item.value.id,
      {
        extraInfo: disclosureForm.value.extraInfo.trim() || null,
      },
      {},
    );
    disclosurePendingFiles.value = [];
    disclosureDialog.value = false;
    await load();
  } catch (error) {
    disclosureError.value =
      error instanceof Error ? error.message : '保存失败，请稍后重试';
  } finally {
    disclosureSaving.value = false;
  }
}

async function clearDisclosure() {
  if (!item.value) return;
  if (!globalThis.window.confirm('确定清空该案件的披露信息？该操作不可恢复。'))
    return;
  disclosureSaving.value = true;
  disclosureError.value = '';
  try {
    await deleteCaseDisclosure(item.value.id, {});
    disclosureDialog.value = false;
    await load();
  } catch (error) {
    disclosureError.value =
      error instanceof Error ? error.message : '清空失败，请稍后重试';
  } finally {
    disclosureSaving.value = false;
  }
}
const accessVerified = ref(false);
const authorizedContext = ref<string | null>(null);
const additionalActionBusy = computed(
  () => additionalActions.value?.isBusy() === true,
);
const additionalActionDisabled = computed(
  () =>
    drawerOpen.value ||
    routineEditing.value ||
    routineSaving.value ||
    routineUnknown.value ||
    caseFees.value?.canLeave() === false ||
    additionalActionBusy.value,
);
watch(
  [id, identity],
  () => {
    closureBridgeRegistrationActive.value = false;
    closureRegistrationSucceeded.value = false;
  },
  { flush: 'sync' },
);
watch(
  [
    activeTab,
    workspaceContext,
    () => item.value?.version,
    () => item.value?.sourceLead?.id,
    () => item.value?.sourceNotaryMatter?.id,
    accessVerified,
  ],
  async (
    [tab, contextKey, version, leadId, notaryId, verified],
    _prior,
    onCleanup,
  ) => {
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    leadMaterials.value = null;
    notaryMaterials.value = null;
    leadMaterialState.value = 'idle';
    notaryMaterialState.value = 'idle';
    if (
      tab !== 'details' ||
      !verified ||
      authorizedContext.value !== contextKey ||
      version === undefined ||
      !active
    )
      return;
    const current = () =>
      !controller.signal.aborted &&
      active &&
      workspaceContext.value === contextKey &&
      item.value?.version === version &&
      activeTab.value === 'details';
    const read = async (
      ownerType: 'LEAD' | 'NOTARY_MATTER',
      ownerId: string,
      setItems: (items: OwnerMaterial[]) => void,
      setState: (state: LeadState) => void,
    ) => {
      setState('loading');
      try {
        const result = await listOwnerMaterials(ownerType, ownerId, {
          signal: controller.signal,
        });
        if (!current()) return;
        setItems(result.items);
        setState('ready');
      } catch (error) {
        if (!current()) return;
        setState(
          error instanceof ApiError && [401, 403, 404].includes(error.status)
            ? 'denied'
            : 'failed',
        );
      }
    };
    await Promise.all([
      leadId
        ? read(
            'LEAD',
            leadId,
            (items) => {
              leadMaterials.value = items;
            },
            (state) => {
              leadMaterialState.value = state;
            },
          )
        : Promise.resolve(),
      notaryId
        ? read(
            'NOTARY_MATTER',
            notaryId,
            (items) => {
              notaryMaterials.value = items;
            },
            (state) => {
              notaryMaterialState.value = state;
            },
          )
        : Promise.resolve(),
    ]);
  },
  { flush: 'sync' },
);
watch(
  [
    workspaceContext,
    () => item.value?.id,
    () => item.value?.version,
    accessVerified,
  ],
  async ([contextKey, caseId, version], _prior, onCleanup) => {
    const generation = ++routineReadGeneration;
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    routine.value = null;
    if (
      !caseId ||
      !accessVerified.value ||
      authorizedContext.value !== contextKey ||
      auth.session?.principalType !== 'INTERNAL'
    )
      return;
    try {
      const profile = await getCaseRoutineProfile(caseId, {
        signal: controller.signal,
      });
      if (
        controller.signal.aborted ||
        generation !== routineReadGeneration ||
        workspaceContext.value !== contextKey ||
        item.value?.version !== version
      )
        return;
      routine.value = profile;
      if (item.value?.legacyProducts?.length || item.value?.disclosure) {
        void listLegacyAttachments('CASE', caseId, {
          signal: controller.signal,
        })
          .then((res) => {
            if (
              !controller.signal.aborted &&
              workspaceContext.value === contextKey
            )
              legacyAttachments.value = res.items;
          })
          .catch(() => {
            /* 历史附件读取失败时由文件卡片区域提示，不阻断案件详情 */
          });
      }
      if (route.query.edit === 'routine') {
        if (profile.canEdit && !drawerOpen.value) routineEditing.value = true;
        const query = { ...route.query };
        delete query.edit;
        void router.replace({ query });
      }
    } catch {
      if (!controller.signal.aborted && generation === routineReadGeneration)
        routineError.value = '案件当前资料暂时不可读取，请刷新重试。';
    }
  },
  { flush: 'sync' },
);
async function saveRoutine(value: {
  shopName: string;
  products: CaseRoutineEditInput['products'];
  remark?: string | null;
}) {
  const current = item.value;
  const profile = routine.value;
  if (
    !current ||
    !profile?.canEdit ||
    routineSaving.value ||
    routineUnknown.value
  )
    return;
  const context = workspaceContext.value;
  const controller = new AbortController();
  routineRequest = controller;
  routineSaving.value = true;
  routineError.value = '';
  const generation = ++routineReadGeneration;
  let saved = false;
  try {
    await updateCaseRoutineProfile(
      current.id,
      {
        ...value,
        remark: value.remark ?? null,
        expectedRevision: profile.revision,
      },
      { signal: controller.signal },
    );
    saved = true;
    const fresh = await getCaseRoutineProfile(current.id, {
      signal: controller.signal,
    });
    if (
      controller.signal.aborted ||
      workspaceContext.value !== context ||
      generation !== routineReadGeneration
    )
      return;
    routine.value = fresh;
    routineEditing.value = false;
  } catch (error) {
    if (
      controller.signal.aborted ||
      workspaceContext.value !== context ||
      generation !== routineReadGeneration
    )
      return;
    routineUnknown.value =
      saved ||
      !(error instanceof ApiError) ||
      error.status === 0 ||
      error.status >= 500 ||
      error.code === 'INVALID_RESPONSE';
    routineError.value = routineUnknown.value
      ? saved
        ? '资料已保存，但刷新失败，请刷新核对后再操作。'
        : '保存结果未确认，请刷新核对后再操作。'
      : error instanceof ApiError && error.code === 'VERSION_CONFLICT'
        ? '资料已被修改，请刷新后重新编辑。'
        : '保存失败，请检查资料后重试。';
  } finally {
    if (routineRequest === controller) {
      routineRequest = undefined;
      routineSaving.value = false;
    }
  }
}
async function refreshRoutine() {
  const current = item.value;
  if (!current || routineSaving.value) return;
  const context = workspaceContext.value;
  const generation = ++routineReadGeneration;
  try {
    const profile = await getCaseRoutineProfile(current.id);
    if (
      workspaceContext.value !== context ||
      generation !== routineReadGeneration
    )
      return;
    routine.value = profile;
    routineEditing.value = false;
    routineUnknown.value = false;
    routineError.value = '';
  } catch {
    if (generation === routineReadGeneration)
      routineError.value = '资料读取失败，请稍后刷新核对。';
  }
}
const activationRevision = ref(0);
watch(
  [
    workspaceContext,
    () => item.value?.id,
    () => item.value?.stage,
    () => item.value?.version,
    accessVerified,
  ],
  async ([contextKey, caseId, stage, version, verified]) => {
    const generation = ++lawyerAssignGeneration;
    lawyerAssignable.value = null;
    if (
      !caseId ||
      !stage ||
      stage === 'PENDING_MATCH' ||
      !verified ||
      authorizedContext.value !== contextKey ||
      auth.session?.principalType !== 'INTERNAL'
    )
      return;
    try {
      const capability = await getLawyerAssignmentCapability(caseId);
      if (
        generation !== lawyerAssignGeneration ||
        workspaceContext.value !== contextKey ||
        item.value?.version !== version
      )
        return;
      lawyerAssignable.value = capability.canAssign
        ? { caseVersion: capability.caseVersion }
        : null;
    } catch {
      // 无指派权限或阶段已变化时不提示，仅隐藏入口。
    }
  },
  { flush: 'sync' },
);
watch(
  [
    activeTab,
    workspaceContext,
    () => item.value?.version,
    accessVerified,
    detailSourcesRevision,
  ],
  async ([tab, contextKey, version, verified], _prior, onCleanup) => {
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    closureWorkspace.value = null;
    supplementWorkspace.value = null;
    evidenceGroup.value = null;
    settlementWorkspace.value = null;
    closureReadState.value = 'idle';
    supplementReadState.value = 'idle';
    evidenceReadState.value = 'idle';
    settlementReadState.value = 'idle';
    if (
      tab !== 'details' ||
      !verified ||
      authorizedContext.value !== contextKey ||
      version === undefined ||
      !active
    )
      return;
    const current = () =>
      !controller.signal.aborted &&
      active &&
      activeTab.value === 'details' &&
      workspaceContext.value === contextKey &&
      item.value?.version === version;
    closureReadState.value = 'loading';
    supplementReadState.value = 'loading';
    evidenceReadState.value = 'loading';
    settlementReadState.value = 'loading';
    const [closureResult, supplementResult, evidenceResult, settlementResult] =
      await Promise.allSettled([
        getCaseClosureWorkspace(id.value, { signal: controller.signal }),
        getCaseSupplementalWorkspace(id.value, { signal: controller.signal }),
        getEvidenceSourceGroup('CASE', id.value, { signal: controller.signal }),
        getCaseSettlement(id.value, { signal: controller.signal }),
      ]);
    if (!current()) return;
    if (closureResult.status === 'fulfilled') {
      closureWorkspace.value = closureResult.value;
      closureReadState.value = 'ready';
    } else
      closureReadState.value =
        closureResult.reason instanceof ApiError &&
        [401, 403, 404].includes(closureResult.reason.status)
          ? 'denied'
          : 'failed';
    if (supplementResult.status === 'fulfilled') {
      supplementWorkspace.value = supplementResult.value;
      supplementReadState.value = 'ready';
    } else
      supplementReadState.value =
        supplementResult.reason instanceof ApiError &&
        [401, 403, 404].includes(supplementResult.reason.status)
          ? 'denied'
          : 'failed';
    if (evidenceResult.status === 'fulfilled') {
      evidenceGroup.value = evidenceResult.value;
      evidenceReadState.value = 'ready';
    } else
      evidenceReadState.value =
        evidenceResult.reason instanceof ApiError &&
        [401, 403, 404].includes(evidenceResult.reason.status)
          ? 'denied'
          : 'failed';
    if (settlementResult.status === 'fulfilled') {
      settlementWorkspace.value = settlementResult.value;
      settlementReadState.value = 'ready';
    } else
      settlementReadState.value =
        settlementResult.reason instanceof ApiError &&
        [401, 403, 404].includes(settlementResult.reason.status)
          ? 'denied'
          : 'failed';
  },
  { flush: 'sync' },
);
watch(
  [
    workspaceContext,
    () => item.value?.sourceLead?.id,
    () => item.value?.version,
    accessVerified,
  ],
  async ([contextKey, leadId, version], _prior, onCleanup) => {
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    lead.value = null;
    leadState.value = leadId ? 'loading' : 'idle';
    if (
      !leadId ||
      !accessVerified.value ||
      authorizedContext.value !== contextKey
    )
      return;
    try {
      const result = await getLead(leadId, { signal: controller.signal });
      if (
        controller.signal.aborted ||
        workspaceContext.value !== contextKey ||
        item.value?.sourceLead?.id !== leadId ||
        item.value?.version !== version
      )
        return;
      lead.value = result;
      leadState.value = 'ready';
    } catch (reason) {
      if (
        controller.signal.aborted ||
        workspaceContext.value !== contextKey ||
        item.value?.sourceLead?.id !== leadId ||
        item.value?.version !== version
      )
        return;
      leadState.value =
        reason instanceof ApiError && [401, 403, 404].includes(reason.status)
          ? 'denied'
          : 'failed';
    }
  },
  { flush: 'sync' },
);
const error = ref('');
const downloadError = ref('');
const matchError = ref('');
const matchSuccess = ref('');
const submitting = ref(false);
const complaintUploads = ref<CaseFile[]>([]);
const authorizationUploads = ref<CaseFile[]>([]);
const amountState = ref<'KNOWN' | 'PENDING'>('KNOWN');
const complaintSubmittedOn = ref(todayShanghai());
const amount = ref('');
const pendingReason = ref('');
const uploadErrors = ref<Record<string, string>>({});
const uploadLoading = ref<Record<string, boolean>>({});
const complaintError = ref('');
const complaintSuccess = ref('');
const complaintSubmitting = ref(false);
const complaintUnknown = ref<SubmitComplaintInput | null>(null);
const matchUnknown = ref<MatchCaseInput | null>(null);
const prepareUnknown = ref<PrepareCaseDefendantsInput | null>(null);
let complaintFingerprint = '';
let complaintIdempotencyKey = '';
type DefendantDraft = {
  kind: 'PERSON' | 'ORGANIZATION';
  name: string;
  idNo: string;
  phone: string;
  address: string;
  legalRepresentative: string;
};
const defendants = ref<DefendantDraft[]>([
  {
    kind: 'PERSON',
    name: '',
    idNo: '',
    phone: '',
    address: '',
    legalRepresentative: '',
  },
]);
const lawyerQuery = ref('');
/** 已指派但尚未匹配的当前主办律师：匹配沿用该律师，不在匹配时换人。 */
const currentPrimaryLawyer = computed(() => {
  const assigned = item.value?.lawyers ?? [];
  return assigned.length > 0 ? assigned[0] : null;
});

const lawyerCandidates = ref<LawyerMatchCandidate[]>([]);
const selectedLawyer = ref<LawyerMatchCandidate>();
const settlementMode = ref<'' | 'FULL_RISK' | 'HALF_RISK' | 'FIXED_FEE'>('');
const baseFee = ref('');
const splitPercent = ref<number | ''>('');
const lawyerCandidatesLoading = ref(false);
const lawyerCandidatesError = ref('');
const matchedOn = ref(todayShanghai());
let submissionFingerprint = '';
let idempotencyKey = '';
let request: AbortController | undefined;
let contextRevision = 0;
let readRevision = 0;
let candidateRequest: AbortController | undefined;
let active = true;
let firstActivation = true;

type OperationContext = {
  caseId: string;
  identity: string;
  revision: number;
  version: number | undefined;
};

function operationContext(): OperationContext {
  return {
    caseId: id.value,
    identity: identity.value,
    revision: contextRevision,
    version: item.value?.version,
  };
}

function isCurrentOperation(
  context: OperationContext,
  checkVersion = true,
): boolean {
  return (
    active &&
    context.revision === contextRevision &&
    context.caseId === id.value &&
    context.identity === identity.value &&
    (!checkVersion || context.version === item.value?.version)
  );
}

async function readCommandDetail(
  context: OperationContext,
): Promise<CaseDetail> {
  try {
    return await getCase(context.caseId);
  } catch (reason) {
    if (
      isCurrentOperation(context) &&
      reason instanceof ApiError &&
      [401, 403, 404].includes(reason.status)
    ) {
      contextRevision += 1;
      readRevision += 1;
      request?.abort();
      finishSession.clear();
      closureSession.clear();
      archiveSession.clear();
      clearContext();
      state.value = reason.status === 404 ? 'missing' : 'failed';
      error.value =
        reason.status === 403
          ? '当前账号无权读取该案件。'
          : '案件不存在或已不可访问。';
    }
    throw reason;
  }
}

const finishSession = executionFinishSession(auth, () => identity.value);
const finishPending = computed(() => finishSession.pending(id.value));
const finishCallbacks = computed(() => {
  const caseId = item.value?.id ?? id.value;
  const contextKey = identity.value;
  const revision = contextRevision;
  const version = item.value?.version;
  const current = () =>
    caseId === id.value &&
    contextKey === identity.value &&
    revision === contextRevision &&
    version === item.value?.version;
  const denied = async (reason: unknown) => {
    if (
      current() &&
      reason instanceof ApiError &&
      (reason.status === 401 || reason.status === 403)
    ) {
      contextRevision += 1;
      readRevision += 1;
      request?.abort();
      finishSession.clear();
      closureSession.clear();
      archiveSession.clear();
      clearContext();
      await load();
    }
    throw reason;
  };
  return {
    pending: (input: FinishCaseExecutionInput | null) => {
      if (current()) finishSession.setPending(caseId, input);
    },
    submit: async (targetId: string, input: FinishCaseExecutionInput) => {
      if (!current() || targetId !== caseId)
        throw new ApiError(
          '案件办理身份已变化，请重新读取',
          409,
          'INVALID_STATE',
        );
      // Store before transport as well as pending-change, without changing the original body.
      finishSession.setPending(caseId, input);
      try {
        return await finishCaseExecution(caseId, input, 'internal');
      } catch (reason) {
        return denied(reason);
      }
    },
    correct: async (
      targetId: string,
      input: CorrectExecutionFinishRecordInput,
    ) => {
      if (!current() || targetId !== caseId)
        throw new ApiError(
          '案件办理身份已变化，请重新读取',
          409,
          'INVALID_STATE',
        );
      try {
        return await correctCaseExecutionFinishRecord(caseId, input);
      } catch (reason) {
        return denied(reason);
      }
    },
    list: async (targetId: string): Promise<CaseFile[]> => {
      if (!current() || targetId !== caseId)
        throw new ApiError(
          '案件办理身份已变化，请重新读取',
          409,
          'INVALID_STATE',
        );
      const materials = await listOwnerMaterials('CASE', caseId);
      if (!current())
        throw new ApiError(
          '案件办理身份已变化，请重新读取',
          409,
          'INVALID_STATE',
        );
      return materials.items
        .filter(
          (material) =>
            material.status === 'ACTIVE' &&
            material.category === 'EXECUTION_FINISH_BASIS',
        )
        .flatMap((material) => {
          const version = material.contentVersions.find(
            (entry) => entry.id === material.currentVersionId,
          );
          return version
            ? [
                {
                  materialId: material.id,
                  contentVersionId: version.id,
                  originalFilename: version.originalFilename,
                  mimeType: version.mimeType,
                },
              ]
            : [];
        });
    },
    upload: async (
      targetId: string,
      file: globalThis.File,
    ): Promise<CaseFile> => {
      if (!current() || targetId !== caseId)
        throw new ApiError(
          '案件办理身份已变化，请重新读取',
          409,
          'INVALID_STATE',
        );
      const result = await uploadMaterialFile({
        ownerType: 'CASE',
        ownerId: caseId,
        category: 'EXECUTION_FINISH_BASIS',
        purpose: 'EXECUTION_FINISH_BASIS',
        file,
      });
      if (!current())
        throw new ApiError(
          '案件办理身份已变化，请重新读取',
          409,
          'INVALID_STATE',
        );
      return {
        materialId: result.materialId,
        contentVersionId: result.contentVersionId,
        originalFilename: result.originalFilename,
        mimeType: result.mimeType,
      };
    },
    download: async (
      targetId: string,
      file: CaseFile,
      signal: globalThis.AbortSignal,
    ) => {
      if (!current() || targetId !== caseId)
        throw new ApiError(
          '案件办理身份已变化，请重新读取',
          409,
          'INVALID_STATE',
        );
      return await downloadMaterialVersion(
        file.materialId,
        file.contentVersionId,
        signal,
      );
    },
    changed: (result: FinishCaseExecutionResult) => {
      if (!current() || result.id !== caseId) return;
      finishSession.setPending(caseId, null);
      if (finishSession.markChanged(result.finishId)) {
        notifyWorkflowChanged();
        void load();
      }
    },
    refresh: () => {
      if (current()) void load();
    },
  };
});

const archiveSession = caseArchiveSession(
  auth,
  () => identity.value,
  () => secondInstanceActorKey.value,
);
const archivePending = computed(() => archiveSession.pending(id.value));
const archiveCallbacks = computed(() => {
  const caseId = item.value?.id ?? id.value;
  const closureId = item.value?.closure?.id;
  const archiveId = item.value?.archive?.id;
  const contextKey = identity.value;
  const revision = contextRevision;
  const version = item.value?.version;
  const current = () =>
    caseId === id.value &&
    contextKey === identity.value &&
    revision === contextRevision &&
    version === item.value?.version;
  const denied = async (reason: unknown) => {
    if (
      current() &&
      reason instanceof ApiError &&
      (reason.status === 401 || reason.status === 403)
    ) {
      contextRevision += 1;
      readRevision += 1;
      request?.abort();
      finishSession.clear();
      closureSession.clear();
      archiveSession.clear();
      clearContext();
      await load();
    }
    throw reason;
  };
  return {
    pending: (request: CaseArchivePendingRequest | null) => {
      if (current()) archiveSession.setPending(caseId, request);
    },
    archive: async (targetId: string, input: ArchiveCaseInput) => {
      if (!current() || targetId !== caseId)
        throw new ApiError(
          '案件办理身份已变化，请重新读取',
          409,
          'INVALID_STATE',
        );
      archiveSession.setPending(caseId, { command: 'ARCHIVE', input });
      try {
        const result = await archiveCase(caseId, input, 'internal');
        if (!current())
          throw new ApiError(
            '案件办理身份已变化，请重新读取',
            409,
            'INVALID_STATE',
          );
        if (
          result.closureId !== closureId ||
          (archiveId && result.archiveId !== archiveId)
        )
          throw new ApiError(
            '服务返回了无效的归档锚点',
            200,
            'INVALID_RESPONSE',
          );
        return result;
      } catch (reason) {
        if (
          current() &&
          (!(reason instanceof ApiError) ||
            ['NETWORK_ERROR', 'TIMEOUT', 'INVALID_RESPONSE'].includes(
              reason.code,
            ) ||
            reason.status >= 500)
        )
          archiveSession.retainUnknown(caseId, { command: 'ARCHIVE', input });
        if (
          current() &&
          reason instanceof ApiError &&
          ![401, 403].includes(reason.status) &&
          !['NETWORK_ERROR', 'TIMEOUT', 'INVALID_RESPONSE'].includes(
            reason.code,
          ) &&
          reason.status < 500
        )
          archiveSession.resolveUnknown(caseId);
        return denied(reason);
      }
    },
    correct: async (targetId: string, input: CorrectCaseArchiveInput) => {
      if (!current() || targetId !== caseId)
        throw new ApiError('当前身份不能更正该案件', 403, 'ACTION_FORBIDDEN');
      archiveSession.setPending(caseId, { command: 'CORRECT', input });
      try {
        const result = await correctCaseArchive(caseId, input);
        if (!current())
          throw new ApiError(
            '案件办理身份已变化，请重新读取',
            409,
            'INVALID_STATE',
          );
        if (
          result.closureId !== closureId ||
          (archiveId && result.archiveId !== archiveId)
        )
          throw new ApiError(
            '服务返回了无效的归档锚点',
            200,
            'INVALID_RESPONSE',
          );
        return result;
      } catch (reason) {
        if (
          current() &&
          (!(reason instanceof ApiError) ||
            ['NETWORK_ERROR', 'TIMEOUT', 'INVALID_RESPONSE'].includes(
              reason.code,
            ) ||
            reason.status >= 500)
        )
          archiveSession.retainUnknown(caseId, { command: 'CORRECT', input });
        if (
          current() &&
          reason instanceof ApiError &&
          ![401, 403].includes(reason.status) &&
          !['NETWORK_ERROR', 'TIMEOUT', 'INVALID_RESPONSE'].includes(
            reason.code,
          ) &&
          reason.status < 500
        )
          archiveSession.resolveUnknown(caseId);
        return denied(reason);
      }
    },
    changed: (result: CaseArchiveResult) => {
      if (!current() || result.id !== caseId) return;
      archiveSession.resolveUnknown(caseId);
      archiveSession.setPending(caseId, null);
      if (archiveSession.markChanged(result.archiveVersionId)) {
        notifyWorkflowChanged();
        void load();
      }
    },
    refresh: () => {
      if (current()) void load();
    },
  };
});

const closureSession = caseClosureSession(auth, () => identity.value);
const closurePending = computed(() => closureSession.pending(id.value));
const closureCallbacks = computed(() => {
  const caseId = item.value?.id ?? id.value;
  const contextKey = identity.value;
  const revision = contextRevision;
  const version = item.value?.version;
  const current = () =>
    caseId === id.value &&
    contextKey === identity.value &&
    revision === contextRevision &&
    version === item.value?.version;
  const denied = async (reason: unknown) => {
    if (
      current() &&
      reason instanceof ApiError &&
      (reason.status === 401 || reason.status === 403)
    ) {
      contextRevision += 1;
      readRevision += 1;
      request?.abort();
      finishSession.clear();
      closureSession.clear();
      archiveSession.clear();
      clearContext();
      await load();
    }
    throw reason;
  };
  return {
    pending: (input: CaseClosurePendingRequest | null) => {
      if (current()) closureSession.setPending(caseId, input);
    },
    record: async (targetId: string, input: RecordCaseClosureInput) => {
      if (!current() || targetId !== caseId)
        throw new ApiError(
          '案件办理身份已变化，请重新读取',
          409,
          'INVALID_STATE',
        );
      closureSession.setPending(caseId, { command: 'RECORD', input });
      try {
        const result = await recordCaseClosure(caseId, input, 'internal');
        if (!current())
          throw new ApiError(
            '案件办理身份已变化，请重新读取',
            409,
            'INVALID_STATE',
          );
        return result;
      } catch (reason) {
        return denied(reason);
      }
    },
    correct: async (targetId: string, input: CorrectCaseClosureInput) => {
      if (!current() || targetId !== caseId)
        throw new ApiError('当前身份不能更正该案件', 403, 'ACTION_FORBIDDEN');
      closureSession.setPending(caseId, { command: 'CORRECT', input });
      try {
        const result = await correctCaseClosure(caseId, input);
        if (!current())
          throw new ApiError(
            '案件办理身份已变化，请重新读取',
            409,
            'INVALID_STATE',
          );
        return result;
      } catch (reason) {
        return denied(reason);
      }
    },
    list: async (targetId: string): Promise<CaseFile[]> => {
      if (!current() || targetId !== caseId)
        throw new ApiError(
          '案件办理身份已变化，请重新读取',
          409,
          'INVALID_STATE',
        );
      const materials = await listOwnerMaterials('CASE', caseId);
      if (!current())
        throw new ApiError(
          '案件办理身份已变化，请重新读取',
          409,
          'INVALID_STATE',
        );
      return materials.items
        .filter(
          (material) =>
            material.status === 'ACTIVE' &&
            material.category === 'CASE_CLOSURE_DOCUMENT',
        )
        .flatMap((material) => {
          const version = material.contentVersions.find(
            (entry) => entry.id === material.currentVersionId,
          );
          return version
            ? [
                {
                  materialId: material.id,
                  contentVersionId: version.id,
                  originalFilename: version.originalFilename,
                  mimeType: version.mimeType,
                },
              ]
            : [];
        });
    },
    upload: async (
      targetId: string,
      file: globalThis.File,
    ): Promise<CaseFile> => {
      if (!current() || targetId !== caseId)
        throw new ApiError(
          '案件办理身份已变化，请重新读取',
          409,
          'INVALID_STATE',
        );
      const result = await uploadMaterialFile({
        ownerType: 'CASE',
        ownerId: caseId,
        category: 'CASE_CLOSURE_DOCUMENT',
        purpose: 'CASE_CLOSURE_DOCUMENT',
        file,
      });
      if (!current())
        throw new ApiError(
          '案件办理身份已变化，请重新读取',
          409,
          'INVALID_STATE',
        );
      return {
        materialId: result.materialId,
        contentVersionId: result.contentVersionId,
        originalFilename: result.originalFilename,
        mimeType: result.mimeType,
      };
    },
    download: async (
      targetId: string,
      file: CaseFile,
      signal: globalThis.AbortSignal,
    ) => {
      if (!current() || targetId !== caseId)
        throw new ApiError(
          '案件办理身份已变化，请重新读取',
          409,
          'INVALID_STATE',
        );
      return await downloadMaterialVersion(
        file.materialId,
        file.contentVersionId,
        signal,
      );
    },
    changed: (result: CaseClosureResult) => {
      if (!current() || result.id !== caseId) return;
      const completesClosureBridge =
        closureBridgeRegistrationActive.value &&
        item.value?.stage === 'WAITING_ARCHIVE' &&
        !item.value.closure;
      closureSession.setPending(caseId, null);
      if (closureSession.markChanged(result.closureVersionId)) {
        if (completesClosureBridge) {
          closureBridgeRegistrationActive.value = false;
          closureRegistrationSucceeded.value = true;
          drawerOpen.value = false;
        }
        notifyWorkflowChanged();
        void load();
      }
    },
    refresh: () => {
      if (current()) void load();
    },
  };
});

async function load() {
  if (!active || auth.session === null) return;
  request?.abort();
  const controller = new AbortController();
  request = controller;
  const targetId = id.value;
  const targetIdentity = identity.value;
  const targetContextRevision = contextRevision;
  const thisReadRevision = ++readRevision;
  const requestedAction = route.query.action;
  actionNotice.value = '';
  const preserveCurrent =
    state.value === 'ready' && item.value?.id === targetId;
  const isCurrentRead = () =>
    active &&
    !controller.signal.aborted &&
    thisReadRevision === readRevision &&
    targetContextRevision === contextRevision &&
    targetId === id.value &&
    targetIdentity === identity.value;
  if (preserveCurrent) {
    refreshing.value = true;
    refreshError.value = '';
  } else {
    state.value = 'loading';
    error.value = '';
    refreshError.value = '';
  }
  try {
    const result = await getCase(targetId, { signal: controller.signal });
    if (!isCurrentRead()) return;
    item.value = result;
    authorizedContext.value = `${targetId}:${targetIdentity}`;
    // 卡片更正留痕随案件详情一起取，失败不阻断详情展示。
    if (auth.session?.principalType === 'INTERNAL') void loadSectionEdits();
    if (!accessVerified.value) activationRevision.value += 1;
    accessVerified.value = true;
    if (
      result.stage === 'WAITING_COMPLAINT' &&
      result.canSubmitComplaint &&
      !complaintUnknown.value
    ) {
      const materials = await listOwnerMaterials('CASE', result.id, {
        signal: controller.signal,
      }).catch((reason) => {
        if (!isCurrentRead()) throw reason;
        uploadErrors.value = {
          COMPLAINT: '本案上传池暂不可访问；案件资料仍可查看。',
        };
        return { items: [], total: 0 };
      });
      if (!isCurrentRead()) return;
      caseMaterials.value = materials.items;
      complaintUploads.value = materials.items
        .filter(
          (material) =>
            material.status === 'ACTIVE' &&
            material.currentVersionId !== null &&
            material.category === 'COMPLAINT',
        )
        .flatMap((material) => {
          const version = material.contentVersions.find(
            (entry) => entry.id === material.currentVersionId,
          );
          if (!version) return [];
          const file = {
            materialId: material.id,
            contentVersionId: version.id,
            originalFilename: version.originalFilename,
            mimeType: version.mimeType,
          };
          return material.category === 'COMPLAINT' ? [file] : [];
        });
      authorizationUploads.value = materials.items
        .filter(
          (material) =>
            material.status === 'ACTIVE' &&
            material.currentVersionId !== null &&
            material.category === 'AUTHORIZATION',
        )
        .flatMap((material) => {
          const version = material.contentVersions.find(
            (entry) => entry.id === material.currentVersionId,
          );
          return version
            ? [
                {
                  materialId: material.id,
                  contentVersionId: version.id,
                  originalFilename: version.originalFilename,
                  mimeType: version.mimeType,
                },
              ]
            : [];
        });
    } else if (auth.session?.principalType === 'INTERNAL') {
      void listOwnerMaterials('CASE', result.id, {
        signal: controller.signal,
      })
        .then((materials) => {
          if (isCurrentRead()) caseMaterials.value = materials.items;
        })
        .catch(() => {
          /* 材料列表读取失败时由文件卡片区域兜底，不阻断案件详情 */
        });
    }
    state.value = 'ready';
    refreshError.value = '';
    await consumeActionIntent(result);
  } catch (reason) {
    if (!isCurrentRead()) return;
    await consumeActionIntent();
    if (!isCurrentRead()) return;
    if (
      reason instanceof ApiError &&
      (reason.status === 401 || reason.status === 403 || reason.status === 404)
    ) {
      contextRevision += 1;
      readRevision += 1;
      request?.abort();
      request = undefined;
      finishSession.clear();
      closureSession.clear();
      archiveSession.clear();
      clearContext();
      state.value = reason.status === 404 ? 'missing' : 'failed';
      error.value =
        reason.status === 403
          ? '当前账号无权读取该案件。'
          : '案件不存在或已不可访问。';
      return;
    }
    if (preserveCurrent && item.value?.id === targetId) {
      state.value = 'ready';
      refreshError.value = '详情读取失败，已保留当前案件与待核对请求；请重试。';
      return;
    }
    state.value =
      reason instanceof ApiError && reason.status === 404
        ? 'missing'
        : 'failed';
    error.value =
      reason instanceof ApiError && reason.status === 403
        ? '当前账号无权读取该案件。'
        : '案件暂时无法读取，请刷新重试。';
  } finally {
    if (isCurrentRead()) {
      refreshing.value = false;
      request = undefined;
    }
  }

  async function consumeActionIntent(fresh?: CaseDetail): Promise<void> {
    if (
      requestedAction === undefined ||
      !isCurrentRead() ||
      route.query.action !== requestedAction ||
      String(route.params.id) !== targetId
    )
      return;
    const intent = parseCaseActionIntent(requestedAction);
    const command =
      fresh && fresh.id === targetId && intent
        ? resolveCaseDetailActions(fresh).find(
            (entry) => entry.intent === intent,
          )
        : undefined;
    const query = { ...route.query };
    delete query.action;
    // Replace rather than push: Back and a refresh must not replay an intent.
    await router.replace({ path: route.path, query });
    if (!isCurrentRead() || route.query.action !== undefined) return;
    if (
      command &&
      accessVerified.value &&
      item.value?.version === fresh?.version
    ) {
      openCommand(command);
    } else {
      actionNotice.value = fresh
        ? '此办理入口已失效，请查看当前案件可用操作。'
        : '此办理入口暂时无法核验，请刷新详情后重新选择操作。';
    }
  }
}

function clearContext(): void {
  routineRequest?.abort();
  routineRequest = undefined;
  routineReadGeneration += 1;
  routine.value = null;
  routineEditing.value = false;
  routineSaving.value = false;
  routineUnknown.value = false;
  routineError.value = '';
  actionNotice.value = '';
  accessVerified.value = false;
  authorizedContext.value = null;
  drawerOpen.value = false;
  openedCommands.value = new Set();
  openedCommandEntries.value = new Map();
  selectedCommand.value = '';
  lead.value = null;
  leadState.value = 'idle';
  closureWorkspace.value = null;
  supplementWorkspace.value = null;
  evidenceGroup.value = null;
  settlementWorkspace.value = null;
  leadMaterials.value = null;
  notaryMaterials.value = null;
  closureReadState.value = 'idle';
  supplementReadState.value = 'idle';
  evidenceReadState.value = 'idle';
  settlementReadState.value = 'idle';
  leadMaterialState.value = 'idle';
  notaryMaterialState.value = 'idle';
  actualSummary.value = { state: 'UNAVAILABLE' };
  item.value = undefined;
  state.value = 'loading';
  refreshing.value = false;
  refreshError.value = '';
  error.value = '';
  downloadError.value = '';
  matchError.value = '';
  matchSuccess.value = '';
  submitting.value = false;
  complaintUploads.value = [];
  authorizationUploads.value = [];
  amountState.value = 'KNOWN';
  amount.value = '';
  pendingReason.value = '';
  uploadErrors.value = {};
  uploadLoading.value = {};
  complaintError.value = '';
  complaintSuccess.value = '';
  complaintSubmitting.value = false;
  complaintUnknown.value = null;
  matchUnknown.value = null;
  prepareUnknown.value = null;
  complaintFingerprint = '';
  complaintIdempotencyKey = '';
  defendants.value = [
    {
      kind: 'PERSON',
      name: '',
      idNo: '',
      phone: '',
      address: '',
      legalRepresentative: '',
    },
  ];
  lawyerQuery.value = '';
  lawyerCandidates.value = [];
  selectedLawyer.value = undefined;
  lawyerCandidatesError.value = '';
  matchedOn.value = todayShanghai();
  submissionFingerprint = '';
  idempotencyKey = '';
}

watch(
  [id, identity],
  ([caseId], [priorCaseId]) => {
    if (caseId !== priorCaseId && route.params.id !== undefined) {
      closureSession.clear();
      archiveSession.clear();
    }
    contextRevision += 1;
    readRevision += 1;
    request?.abort();
    request = undefined;
    clearContext();
    void load();
  },
  { flush: 'sync' },
);

watch(
  () => route.query.action,
  (intent) => {
    if (intent === undefined || !active || String(route.params.id) !== id.value)
      return;
    drawerOpen.value = false;
    void load();
  },
);

watch(
  [
    id,
    lawyerQuery,
    () => item.value?.stage,
    () => item.value?.canMatch,
    accessVerified,
  ],
  async ([caseId], [previousCaseId, previousQuery], onCleanup) => {
    candidateRequest?.abort();
    const controller = new AbortController();
    candidateRequest = controller;
    let current = true;
    onCleanup(() => {
      current = false;
      controller.abort();
    });
    lawyerCandidates.value = [];
    const selectedProfileId =
      caseId === previousCaseId && lawyerQuery.value === previousQuery
        ? selectedLawyer.value?.lawyerProfileId
        : undefined;
    if (accessVerified.value) selectedLawyer.value = undefined;
    lawyerCandidatesError.value = '';
    if (
      !caseId ||
      !accessVerified.value ||
      item.value?.stage !== 'PENDING_MATCH' ||
      !item.value.canMatch
    )
      return;
    const assigned = item.value?.lawyers?.[0] ?? null;
    const assignedCandidate: LawyerMatchCandidate | null = assigned
      ? {
          lawyerProfileId: assigned.id,
          lawyerAccountId: null,
          hasAccount: false,
          accountStatus: null,
          username: null,
          displayName: assigned.fullName,
          phone: assigned.phone,
          lawFirm: assigned.lawFirm,
          address: null,
          region: null,
          barNumber: null,
        }
      : null;
    if (assignedCandidate && !selectedProfileId) {
      selectedLawyer.value = assignedCandidate;
    }
    lawyerCandidatesLoading.value = true;
    try {
      const candidates = await listLawyerMatchCandidates(
        caseId,
        lawyerQuery.value,
        { signal: controller.signal },
      );
      if (!current || controller.signal.aborted) return;
      const mergedCandidates =
        assignedCandidate &&
        !lawyerQuery.value.trim() &&
        !candidates.some(
          (candidate) =>
            candidate.lawyerProfileId === assignedCandidate.lawyerProfileId,
        )
          ? [assignedCandidate, ...candidates]
          : candidates;
      lawyerCandidates.value = mergedCandidates;
      const preferredId =
        selectedProfileId ?? assignedCandidate?.lawyerProfileId;
      selectedLawyer.value =
        mergedCandidates.find(
          (candidate) => candidate.lawyerProfileId === preferredId,
        ) ?? (selectedProfileId ? undefined : (assignedCandidate ?? undefined));
    } catch (reason) {
      if (current && !controller.signal.aborted) {
        if (assignedCandidate && !lawyerQuery.value.trim()) {
          lawyerCandidates.value = [assignedCandidate];
          selectedLawyer.value = assignedCandidate;
        }
        lawyerCandidatesError.value =
          reason instanceof ApiError && reason.status === 403
            ? '当前账号无权读取该案的律师候选。'
            : '律师候选暂时无法加载。';
      }
    } finally {
      if (current) lawyerCandidatesLoading.value = false;
    }
  },
  { flush: 'post' },
);
function addDefendant() {
  if (defendants.value.length >= 20) return;
  defendants.value.push({
    kind: 'PERSON',
    name: '',
    idNo: '',
    phone: '',
    address: '',
    legalRepresentative: '',
  });
}
function stageLabel(stage: CaseDetail['stage']): string {
  if (stage === 'PENDING_MATCH') return '待匹配';
  if (stage === 'WAITING_COMPLAINT') return '待写诉状';
  if (stage === 'WAITING_COMPLAINT_CONFIRMATION') return '诉状待确认';
  if (stage === 'WAITING_COMPLAINT_STAMP') return '诉状待盖章';
  if (stage === 'WAITING_FILING') return '待提交立案';
  if (stage === 'WAITING_FORMAL_ACCEPTANCE') return '待正式立案';
  if (stage === 'WAITING_JUDGMENT') return '待判决';
  if (stage === 'SECOND_INSTANCE') return '二审';
  if (stage === 'WAITING_EXECUTION_DOCUMENTS') return '待写执行材料';
  if (stage === 'WAITING_EXECUTION_CONFIRMATION') return '执行材料待确认';
  if (stage === 'WAITING_EXECUTION_STAMP') return '执行材料待盖章';
  if (stage === 'WAITING_EXECUTION_FILING') return '待申请执行';
  if (stage === 'EXECUTING') return '强制执行中';
  if (stage === 'WAITING_ARCHIVE') return '待归档';
  if (stage === 'ARCHIVED') return '已归档';
  return '待开庭';
}
function removeDefendant(index: number) {
  if (defendants.value.length > 1) defendants.value.splice(index, 1);
}
function makeKey(): string {
  return typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
async function uploadComplaintFiles(
  category: Extract<MaterialCategory, 'COMPLAINT' | 'AUTHORIZATION'>,
  event: unknown,
) {
  if (
    complaintUnknown.value ||
    item.value?.stage !== 'WAITING_COMPLAINT' ||
    !item.value.canSubmitComplaint
  )
    return;
  if (
    typeof event !== 'object' ||
    event === null ||
    !('target' in event) ||
    !(event.target instanceof globalThis.HTMLInputElement)
  ) {
    return;
  }
  const input = event.target;
  const files = Array.from(input.files ?? []);
  input.value = '';
  const uploads =
    category === 'COMPLAINT' ? complaintUploads : authorizationUploads;
  const label = category === 'COMPLAINT' ? '起诉状' : '授权材料';
  uploadErrors.value = { ...uploadErrors.value, [category]: '' };
  complaintError.value = '';
  if (uploads.value.length + files.length > 10) {
    uploadErrors.value[category] = `${label}最多上传 10 份。`;
    return;
  }
  uploadLoading.value = { ...uploadLoading.value, [category]: true };
  const context = operationContext();
  for (const file of files) {
    try {
      const result = await uploadMaterialFile({
        ownerType: 'CASE',
        ownerId: context.caseId,
        category,
        purpose: category,
        file,
      });
      if (!isCurrentOperation(context)) return;
      uploads.value.push({
        materialId: result.materialId,
        contentVersionId: result.contentVersionId,
        originalFilename: result.originalFilename,
        mimeType: result.mimeType,
      });
      complaintFingerprint = '';
    } catch (reason) {
      if (!isCurrentOperation(context)) return;
      uploadErrors.value[category] =
        reason instanceof ApiError && reason.code === 'VALIDATION_ERROR'
          ? `${label}格式不支持或超过 50MB。`
          : `${label}上传未完成，请检查连接后重试。`;
      break;
    }
  }
  if (isCurrentOperation(context, false))
    uploadLoading.value = { ...uploadLoading.value, [category]: false };
}
function downloadComplaintFile(file: CaseFile): void {
  void download(file.materialId, file.contentVersionId);
}
function removeComplaintUpload(
  category: 'COMPLAINT' | 'AUTHORIZATION',
  index: number,
): void {
  if (
    complaintUnknown.value ||
    item.value?.stage !== 'WAITING_COMPLAINT' ||
    !item.value.canSubmitComplaint
  )
    return;
  const uploads =
    category === 'COMPLAINT' ? complaintUploads : authorizationUploads;
  uploads.value.splice(index, 1);
  complaintFingerprint = '';
  complaintIdempotencyKey = '';
}
function complaintErrorMessage(reason: unknown): string {
  if (
    reason instanceof ApiError &&
    (reason.code === 'VERSION_CONFLICT' || reason.code === 'INVALID_STATE')
  ) {
    return '案件阶段或版本已变化，正在读取最新信息。';
  }
  if (
    reason instanceof ApiError &&
    (reason.code === 'NETWORK_ERROR' || reason.code === 'TIMEOUT')
  ) {
    return '提交结果暂时未知；表单和请求键已保留，可安全重试或刷新核实。';
  }
  if (reason instanceof ApiError && reason.code === 'IDEMPOTENCY_CONFLICT') {
    complaintIdempotencyKey = '';
    complaintFingerprint = '';
    return '请求键已用于不同的起诉材料，请刷新案件后重新提交。';
  }
  if (reason instanceof ApiError && reason.status === 403) {
    return '当前账号无权办理此案件。';
  }
  return '起诉材料提交未能完成，请检查信息后重试。';
}
async function submitComplaintMaterials() {
  const current = item.value;
  if (
    !current ||
    (!complaintUnknown.value &&
      (current.stage !== 'WAITING_COMPLAINT' || !current.canSubmitComplaint)) ||
    complaintSubmitting.value
  )
    return;
  complaintError.value = '';
  complaintSuccess.value = '';
  if (!complaintUnknown.value && complaintUploads.value.length < 1) {
    complaintError.value = '请至少上传 1 份授权委托书 / 起诉状。';
    return;
  }
  const trimmedAmount = amount.value.trim();
  const trimmedReason = pendingReason.value.trim();
  if (
    !complaintUnknown.value &&
    (amountState.value === 'KNOWN'
      ? !/^\d+(\.\d+)?$/u.test(trimmedAmount)
      : !trimmedReason)
  ) {
    complaintError.value =
      amountState.value === 'KNOWN'
        ? '请输入非负精确金额。'
        : '请填写待确认原因。';
    return;
  }
  const input: SubmitComplaintInput = complaintUnknown.value ?? {
    expectedVersion: current.version,
    idempotencyKey: '',
    amountState: 'KNOWN',
    amount: trimmedAmount,
    pendingReason: null,
    complaintContentVersionIds: complaintUploads.value.map(
      (file) => file.contentVersionId,
    ),
    authorizationContentVersionIds: authorizationUploads.value.map(
      (file) => file.contentVersionId,
    ),
    submittedOn: complaintSubmittedOn.value,
  };
  const fingerprint = JSON.stringify({ ...input, idempotencyKey: undefined });
  if (fingerprint !== complaintFingerprint) {
    complaintFingerprint = fingerprint;
    complaintIdempotencyKey = makeKey();
  }
  complaintSubmitting.value = true;
  const context = operationContext();
  const requestInput = complaintUnknown.value ?? {
    ...input,
    idempotencyKey: complaintIdempotencyKey,
  };
  complaintUnknown.value = requestInput;
  try {
    await submitComplaint(current.id, requestInput);
    if (!isCurrentOperation(context)) return;
    const fresh = await readCommandDetail(context);
    if (!isCurrentOperation(context)) return;
    item.value = fresh;
    if (fresh.stage === 'WAITING_COMPLAINT_CONFIRMATION' && fresh.complaint) {
      complaintSuccess.value = '起诉材料已确认提交，提交完成时为诉状待确认。';
      complaintUnknown.value = null;
      openedCommands.value.delete('complaint');
      openedCommandEntries.value.delete('complaint');
      drawerOpen.value = false;
      complaintFingerprint = '';
      complaintIdempotencyKey = '';
      notifyWorkflowChanged();
    } else {
      complaintError.value =
        '请求已提交，但尚未能从案件详情确认结果；请刷新核实。';
    }
  } catch (reason) {
    if (!isCurrentOperation(context)) return;
    complaintError.value = complaintErrorMessage(reason);
    if (
      reason instanceof ApiError &&
      !['NETWORK_ERROR', 'TIMEOUT'].includes(reason.code) &&
      reason.status < 500 &&
      reason.status !== 0
    )
      complaintUnknown.value = null;
    if (
      reason instanceof ApiError &&
      (reason.code === 'VERSION_CONFLICT' || reason.code === 'INVALID_STATE')
    ) {
      try {
        const fresh = await readCommandDetail(context);
        if (isCurrentOperation(context)) item.value = fresh;
      } catch {
        /* retain the last confirmed detail */
      }
      complaintFingerprint = '';
      complaintIdempotencyKey = '';
    }
  } finally {
    if (isCurrentOperation(context, false)) complaintSubmitting.value = false;
  }
}
async function submitPrepareDefendants() {
  const current = item.value;
  if (
    !current ||
    current.stage !== 'PENDING_MATCH' ||
    !current.canMatch ||
    current.defendants.length ||
    submitting.value
  )
    return;
  matchError.value = '';
  if (
    !prepareUnknown.value &&
    defendants.value.some(({ name }) => !name.trim())
  ) {
    matchError.value = '请填写每位被告的名称。';
    return;
  }
  const input: PrepareCaseDefendantsInput = prepareUnknown.value ?? {
    expectedVersion: current.version,
    idempotencyKey: makeKey(),
    defendants: defendants.value.map((entry) => ({ ...entry })),
  };
  prepareUnknown.value = input;
  submitting.value = true;
  const context = operationContext();
  try {
    await prepareCaseDefendants(current.id, input);
    if (!isCurrentOperation(context)) return;
    const fresh = await readCommandDetail(context);
    if (!isCurrentOperation(context)) return;
    item.value = fresh;
    if (fresh.defendants.length === input.defendants.length) {
      prepareUnknown.value = null;
      matchSuccess.value = '被告已保存，可以匹配律师。';
      notifyWorkflowChanged();
    }
  } catch (reason) {
    if (!isCurrentOperation(context)) return;
    if (
      reason instanceof ApiError &&
      reason.status > 0 &&
      reason.status < 500
    ) {
      prepareUnknown.value = null;
      if (
        reason.code === 'VERSION_CONFLICT' ||
        reason.code === 'DEFENDANTS_ALREADY_PREPARED'
      ) {
        const fresh = await readCommandDetail(context);
        if (isCurrentOperation(context)) item.value = fresh;
      }
    }
    matchError.value =
      reason instanceof ApiError
        ? reason.message
        : '被告保存结果未确认，请重试原请求。';
  } finally {
    if (isCurrentOperation(context, false)) submitting.value = false;
  }
}
async function submitMatch() {
  const current = item.value;
  if (
    !current ||
    (!matchUnknown.value &&
      (current.stage !== 'PENDING_MATCH' || !current.canMatch)) ||
    submitting.value
  )
    return;
  matchError.value = '';
  matchSuccess.value = '';
  if (!matchUnknown.value && current.defendants.length === 0) {
    matchError.value = '请先补充被告。';
    return;
  }
  if (!matchUnknown.value && !selectedLawyer.value) {
    matchError.value =
      '请选择已创建的律师账号；没有候选时请联系有权限的管理员创建账号。';
    return;
  }
  if (
    !matchUnknown.value &&
    (!matchedOn.value || matchedOn.value > todayShanghai())
  ) {
    matchError.value = '请选择真实的委案日期，不能晚于今天。';
    return;
  }
  if (
    !matchUnknown.value &&
    settlementMode.value &&
    settlementMode.value !== 'FULL_RISK' &&
    !/^(?:0|[1-9]\d{0,13})(?:\.\d{1,2})?$/u.test(baseFee.value.trim())
  ) {
    matchError.value = '请填写基础费（元），最多两位小数。';
    return;
  }
  const input: MatchCaseInput = matchUnknown.value ?? {
    expectedVersion: current.version,
    idempotencyKey: '',
    matchedOn: matchedOn.value,
    defendants: current.defendants.map(
      ({ kind, name, idNo, phone, address, legalRepresentative }) => ({
        kind,
        name,
        idNo: idNo ?? undefined,
        phone: phone ?? undefined,
        address: address ?? undefined,
        legalRepresentative: legalRepresentative ?? undefined,
      }),
    ),
    lawyerAccountId: selectedLawyer.value?.lawyerAccountId ?? undefined,
    lawyerProfileId: selectedLawyer.value?.lawyerProfileId ?? '',
    ...(settlementMode.value
      ? {
          settlementMode: settlementMode.value,
          baseFee:
            settlementMode.value === 'FULL_RISK' ? '0' : baseFee.value.trim(),
          splitPercent:
            typeof splitPercent.value === 'number'
              ? splitPercent.value
              : undefined,
        }
      : {}),
  };
  const fingerprint = JSON.stringify({ ...input, idempotencyKey: undefined });
  if (fingerprint !== submissionFingerprint) {
    submissionFingerprint = fingerprint;
    idempotencyKey = makeKey();
  }
  if (!matchUnknown.value) input.idempotencyKey = idempotencyKey;
  matchUnknown.value = input;
  submitting.value = true;
  const context = operationContext();
  try {
    await matchCase(current.id, input);
    if (!isCurrentOperation(context)) return;
    const fresh = await readCommandDetail(context);
    if (!isCurrentOperation(context)) return;
    item.value = fresh;
    if (
      fresh.stage === 'WAITING_COMPLAINT' &&
      fresh.matchedAt !== null &&
      fresh.matchedOn === input.matchedOn
    ) {
      matchSuccess.value = '案件匹配已完成，匹配完成时为待写诉状。';
      matchUnknown.value = null;
      openedCommands.value.delete('match');
      openedCommandEntries.value.delete('match');
      drawerOpen.value = false;
      submissionFingerprint = '';
      idempotencyKey = '';
      notifyWorkflowChanged();
    } else {
      matchError.value =
        '请求已提交，但尚未能从案件详情确认匹配结果；请刷新核实。';
    }
  } catch (reason) {
    if (!isCurrentOperation(context)) return;
    if (
      reason instanceof ApiError &&
      !['NETWORK_ERROR', 'TIMEOUT'].includes(reason.code) &&
      reason.status < 500 &&
      reason.status !== 0
    )
      matchUnknown.value = null;
    if (
      reason instanceof ApiError &&
      (reason.code === 'VERSION_CONFLICT' || reason.code === 'INVALID_STATE')
    ) {
      matchError.value = '案件状态或版本已变化，正在读取最新信息。';
      try {
        const fresh = await readCommandDetail(context);
        if (isCurrentOperation(context)) item.value = fresh;
      } catch {
        /* Keep the confirmed prior detail visible. */
      }
      submissionFingerprint = '';
      idempotencyKey = '';
    } else if (
      reason instanceof ApiError &&
      (reason.status === 403 ||
        ['ACTION_FORBIDDEN', 'CASE_ACTION_FORBIDDEN', 'FORBIDDEN'].includes(
          reason.code,
        ))
    ) {
      matchError.value = '当前账号无权办理此案件。';
    } else if (
      reason instanceof ApiError &&
      ['RESOURCE_NOT_FOUND', 'NOT_FOUND'].includes(reason.code)
    ) {
      matchError.value = '案件不存在或当前账号不可访问。';
    } else if (
      reason instanceof ApiError &&
      reason.code === 'IDEMPOTENCY_CONFLICT'
    ) {
      matchError.value = '请求键已用于不同的匹配信息，请刷新案件后重新提交。';
      submissionFingerprint = '';
      idempotencyKey = '';
    } else if (
      reason instanceof ApiError &&
      reason.code === 'VALIDATION_ERROR'
    ) {
      matchError.value = '匹配信息未通过校验，请检查日期、必填项和字段长度。';
    } else if (
      reason instanceof ApiError &&
      (reason.code === 'NETWORK_ERROR' || reason.code === 'TIMEOUT')
    ) {
      matchError.value =
        '提交结果暂时未知；表单已保留，可安全重试或刷新详情核实。';
    } else {
      matchError.value = '案件匹配未能完成，请检查信息后重试。';
    }
  } finally {
    if (isCurrentOperation(context, false)) submitting.value = false;
  }
}
async function download(materialId: string, versionId: string) {
  const context = operationContext();
  downloadError.value = '';
  try {
    await downloadMaterialVersion(materialId, versionId);
  } catch {
    if (isCurrentOperation(context))
      downloadError.value = '文件下载失败，请稍后重试。';
  }
}
onMounted(() => void load());
onActivated(() => {
  if (firstActivation) {
    firstActivation = false;
    return;
  }
  active = true;
  editorVisible.value = true;
  // The retained editor remains mounted, but no cached case projection is
  // rendered until the server confirms this session can still read it.
  accessVerified.value = false;
  state.value = 'loading';
  void load();
});
onDeactivated(() => {
  active = false;
  editorVisible.value = false;
  contextRevision += 1;
  readRevision += 1;
  request?.abort();
  candidateRequest?.abort();
  request = undefined;
  accessVerified.value = false;
  state.value = 'loading';
  drawerOpen.value = false;
  submitting.value = false;
  complaintSubmitting.value = false;
});
onBeforeUnmount(() => {
  active = false;
  contextRevision += 1;
  readRevision += 1;
  request?.abort();
});
</script>

<template>
  <div class="page-view">
    <p v-if="actionNotice" role="status" data-test="case-action-notice">
      {{ actionNotice }}
    </p>
    <section
      v-if="!accessVerified || state !== 'ready' || !item"
      class="state-panel ledger-panel"
    >
      <p><BackIconLink :to="backTo" label="返回案件列表" /></p>
      <h1 v-if="state === 'loading'">正在读取案件</h1>
      <h1 v-else-if="state === 'missing'">案件不存在或已不可访问</h1>
      <template v-else>
        <h1>案件暂时无法读取</h1>
        <p class="submit-error" role="alert">{{ error }}</p>
        <ElButton type="primary" @click="load">重新加载</ElButton>
      </template>
    </section>
    <CaseWorkspaceShell
      v-if="item"
      v-show="accessVerified && state === 'ready'"
      :business-no="item.businessNo"
      :subtitle="workspaceSubtitle"
      :active-tab="activeTab"
      :context-key="workspaceContext"
      @update:active-tab="selectTab"
    >
      <template #back
        ><BackIconLink :to="backTo" label="返回案件列表"
      /></template>
      <template #actions>
        <div class="detail-actions">
          <span class="pill">{{ stageLabel(item.stage) }}</span>
          <ElButton
            v-if="primaryCommand"
            :type="
              primaryCommand.label.startsWith('撤销') ? 'danger' : 'primary'
            "
            data-test="workspace-primary-action"
            :disabled="routineEditing || routineSaving || additionalActionBusy"
            @click="openCommand(primaryCommand)"
            >{{ primaryCommand.label }}</ElButton
          >
          <ElButton
            v-if="lawyerAssignable"
            plain
            data-test="case-assign-lawyer-open"
            :disabled="routineEditing || routineSaving || additionalActionBusy"
            @click="openLawyerAssign"
            >{{ item.lawyers.length ? '变更承办律师' : '指派律师' }}</ElButton
          >
          <ElButton
            plain
            data-test="case-preservation"
            :disabled="routineEditing || routineSaving || additionalActionBusy"
            @click="preservationOpen = true"
            >保全</ElButton
          >
          <ElDropdown
            trigger="click"
            :teleported="false"
            :disabled="routineEditing || routineSaving || additionalActionBusy"
            @command="onWorkspaceCommand"
          >
            <ElButton plain data-test="workspace-more-actions">
              更多操作
            </ElButton>
            <template #dropdown>
              <ElDropdownMenu>
                <ElDropdownItem
                  v-for="command in moreCommands"
                  :key="command.id"
                  :command="command.id"
                  :divided="command.label.startsWith('撤销')"
                  :data-command="command.id"
                  :data-test="`more-action-${command.id}`"
                >
                  {{ command.label }}
                </ElDropdownItem>
                <template v-if="item.stage !== 'WAITING_ARCHIVE'">
                  <ElDropdownItem
                    v-for="command in recordRegistrationCommands"
                    :key="command.id"
                    :command="command.id"
                    divided
                    data-test="workspace-record-registration"
                  >
                    登记二审受理信息
                  </ElDropdownItem>
                  <ElDropdownItem
                    v-for="command in recordRecovery.commands"
                    :key="command.id"
                    :command="`recover:${command.id}`"
                    :data-test="`recover-${command.id}`"
                  >
                    核对{{ command.label }}原请求
                  </ElDropdownItem>
                </template>
                <ElDropdownItem
                  command="evidence"
                  divided
                  data-test="open-case-evidence-entry"
                >
                  登记或编辑证物
                </ElDropdownItem>
                <ElDropdownItem
                  command="handling-groups"
                  divided
                  data-test="case-handling-groups-entry"
                >
                  案件系列
                </ElDropdownItem>
                <ElDropdownItem command="refresh" data-test="case-refresh">
                  刷新
                </ElDropdownItem>
                <ElDropdownItem
                  command="delete"
                  divided
                  class="case-workspace-danger"
                  data-test="case-delete"
                >
                  删除
                </ElDropdownItem>
              </ElDropdownMenu>
            </template>
          </ElDropdown>
          <p v-if="recordRecovery.error" role="alert">
            {{ recordRecovery.error }}
          </p>
          <CasePreservationDialog
            v-if="item"
            :case-id="item.id"
            :open="preservationOpen"
            @close="preservationOpen = false"
            @saved="load"
          />
          <ElDialog
            v-model="removeOpen"
            title="删除案件"
            width="480px"
            data-test="case-delete-dialog"
          >
            <p>
              确定删除案件
              <strong>{{ item?.businessNo }}</strong>
              ？
            </p>
            <p>删除后不可恢复，删除记录会写入删除留痕。</p>
            <p class="field-help">
              已产生费用、付款、退费、结算，或已进入诉讼流程（确认诉状、提交立案、正式立案）的案件不可删除。
            </p>
            <label class="field-help">
              删除原因
              <ElInput
                v-model="removeReason"
                type="textarea"
                :rows="2"
                maxlength="500"
                show-word-limit
                data-test="case-delete-reason"
                placeholder="说明误建原因，会写入删除留痕"
              />
            </label>
            <p v-if="removeError" role="alert">{{ removeError }}</p>
            <template #footer>
              <ElButton :disabled="removeBusy" @click="removeOpen = false"
                >取消</ElButton
              >
              <ElButton
                type="danger"
                :loading="removeBusy"
                data-test="case-delete-confirm"
                @click="confirmRemove"
                >删除</ElButton
              >
            </template>
          </ElDialog>
          <CaseAdditionalActions
            v-if="item"
            :key="`${item.id}:${identity}`"
            ref="additionalActions"
            :item="item"
            :identity="identity"
            :actor-user-id="auth.session?.user.id"
            :disabled="additionalActionDisabled"
            :closure-registration-succeeded="closureRegistrationSucceeded"
            @success="handleAdditionalActionSuccess"
            @closure-recorded="closureRegistrationSucceeded = true"
            @continue-closure-settlement="closureRegistrationSucceeded = false"
            @refresh="load"
          />
        </div>
      </template>
      <template #details>
        <CaseConsolidationTrace
          v-if="accessVerified && state === 'ready'"
          :case-id="item.id"
          :context-key="identity"
        />
        <p
          v-if="routineError && !routineEditing"
          role="alert"
          class="submit-error"
        >
          {{ routineError }}
          <ElButton text @click="refreshRoutine">刷新核对</ElButton>
        </p>
        <div
          v-if="priorEditors.length > 0"
          class="case-workspace-field__help"
          data-test="workspace-prior-forms"
        >
          <span>先前打开的表单：</span>
          <ElButton
            v-for="previous in priorEditors"
            :key="previous.id"
            text
            data-test="workspace-prior-editor"
            :data-command="previous.id"
            @click="reopenPriorEditor(previous)"
            >{{ previous.label }}</ElButton
          >
        </div>
        <p
          v-if="commands.length === 0"
          data-test="case-read-only"
          class="case-workspace-field__help"
        >
          <template v-if="item.stage === 'ARCHIVED'"
            >案件已归档；普通资料和费用操作可从对应入口办理。</template
          >
          <template v-else
            >可以查看案件和下载获准材料；当前账号不能办理此案。{{
              item.stage === 'WAITING_COMPLAINT' ? '匹配已完成。' : ''
            }}</template
          >
        </p>
        <ElDialog v-model="revokeDialog" title="撤销归档" width="460px">
          <p style="margin: 0 0 10px; font-size: 13px">
            撤销后案件退回「待归档」，可继续修改资料。归档记录会保留在撤销留痕中。
          </p>
          <label style="display: grid; gap: 6px; font-size: 13px">
            撤销原因
            <input
              v-model="revokeReason"
              maxlength="500"
              style="
                padding: 6px 8px;
                border: 1px solid var(--el-border-color);
                border-radius: 4px;
                background: transparent;
                color: inherit;
              "
            />
          </label>
          <p v-if="revokeError" class="submit-error" role="alert">
            {{ revokeError }}
          </p>
          <template #footer>
            <button
              type="button"
              class="legacy-btn"
              :disabled="revokeSaving"
              @click="revokeDialog = false"
            >
              取消
            </button>
            <button
              type="button"
              class="legacy-btn legacy-btn--danger"
              :disabled="revokeSaving"
              @click="confirmRevoke"
            >
              {{ revokeSaving ? '处理中…' : '确认撤销' }}
            </button>
          </template>
        </ElDialog>
        <ElDialog
          v-model="disclosureDialog"
          title="编辑披露信息"
          width="520px"
          :teleported="false"
        >
          <div class="legacy-form">
            <label class="legacy-form__stack">
              <span>披露信息</span>
              <textarea
                v-model="disclosureForm.extraInfo"
                rows="4"
                maxlength="5000"
                placeholder="请输入披露信息"
                data-test="disclosure-info-input"
              />
            </label>
            <div class="legacy-form__stack">
              <span>披露文件（PDF、JPEG、PNG；单个不超过 20 MB）</span>
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                multiple
                data-test="disclosure-file-input"
                @change="onDisclosureFileSelect"
              />
              <ul
                v-if="disclosurePendingFiles.length > 0"
                class="disclosure-pending-list"
              >
                <li
                  v-for="(file, index) in disclosurePendingFiles"
                  :key="`${file.name}:${file.size}`"
                >
                  <span>待上传：{{ file.name }}</span>
                  <button
                    type="button"
                    class="case-workspace-section__view"
                    :disabled="disclosureSaving"
                    @click="removePendingDisclosureFile(index)"
                  >
                    移除
                  </button>
                </li>
              </ul>
              <div
                v-if="disclosureAttachmentFiles.length > 0"
                class="disclosure-files-list"
              >
                <span class="disclosure-files-list__hint">已上传文件：</span>
                <span
                  v-for="file in disclosureAttachmentFiles"
                  :key="file.key"
                  class="disclosure-files-list__tag"
                >
                  {{ file.name }}
                </span>
              </div>
            </div>
            <p v-if="disclosureError" class="submit-error" role="alert">
              {{ disclosureError }}
            </p>
          </div>
          <template #footer>
            <button
              type="button"
              class="legacy-btn"
              :disabled="disclosureSaving"
              @click="disclosureDialog = false"
            >
              取消
            </button>
            <button
              type="button"
              class="legacy-btn legacy-btn--primary"
              :disabled="disclosureSaving"
              data-test="disclosure-save"
              @click="saveDisclosure"
            >
              {{ disclosureSaving ? '保存中…' : '保存' }}
            </button>
          </template>
        </ElDialog>
        <p v-if="refreshing" role="status">正在刷新案件详情…</p>
        <p v-if="refreshError" class="submit-error" role="alert">
          {{ refreshError }}
        </p>
        <p v-if="matchSuccess" role="status">{{ matchSuccess }}</p>
        <CaseDetailsSections
          :item="item"
          :lead="lead"
          :lead-state="leadState"
          :routine="routine"
          :closure-workspace="closureWorkspace"
          :supplement-workspace="supplementWorkspace"
          :evidence-group="evidenceGroup"
          :settlement-workspace="settlementWorkspace"
          :lead-materials="leadMaterials"
          :notary-materials="notaryMaterials"
          :closure-read-state="closureReadState"
          :supplement-read-state="supplementReadState"
          :evidence-read-state="evidenceReadState"
          :settlement-read-state="settlementReadState"
          :lead-material-state="leadMaterialState"
          :notary-material-state="notaryMaterialState"
          :actions="sectionActions"
          :context-key="workspaceContext"
          :supplement-actor-key="secondInstanceActorKey"
          :section-edits="sectionEdits"
          :editing-section="routineEditing ? 'lead-info' : inlineEditSection"
          :edit-fields="caseEditFields"
          @update-field="updateCaseField"
          @edit="editSection"
          @view-timeline="viewTimeline"
          @supplement-changed="detailSourcesRevision += 1"
        >
          <template #glance>
            <div class="case-workspace-glance" data-test="workspace-glance">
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
          </template>
          <template #tools-case-info>
            <button
              v-if="item.stage === 'ARCHIVED'"
              type="button"
              class="case-workspace-section__view"
              @click="openRevokeDialog"
            >
              撤销归档
            </button>
          </template>
          <template #section-lead-info>
            <div
              v-if="
                (item.legacyProducts && item.legacyProducts.length > 0) ||
                (!item.sourceLead && auth.session?.principalType === 'INTERNAL')
              "
              class="case-workspace-payment-table"
              data-test="case-legacy-products"
            >
              <div class="legacy-panel__head">
                <h3>涉案商品明细</h3>
                <div
                  v-if="auth.session?.principalType === 'INTERNAL'"
                  class="legacy-panel__actions"
                >
                  <button
                    type="button"
                    class="case-workspace-section__view"
                    data-test="edit-case-legacy-products"
                    @click="legacyProductsEditing = !legacyProductsEditing"
                  >
                    {{
                      legacyProductsEditing ? '取消编辑商品' : '编辑涉案商品'
                    }}
                  </button>
                </div>
              </div>
              <p v-if="legacyProductsError" class="submit-error" role="alert">
                {{ legacyProductsError }}
              </p>
              <LeadProductsEditor
                v-if="legacyProductsEditing"
                :products="editableLegacyProducts"
                :pending="legacyProductsSaving"
                :allow-empty="true"
                @save="saveLegacyProducts"
                @cancel="legacyProductsEditing = false"
              />
              <table
                v-else-if="
                  item.legacyProducts && item.legacyProducts.length > 0
                "
                class="case-products-table"
              >
                <thead>
                  <tr>
                    <th>商品名称</th>
                    <th>商品链接</th>
                    <th>销量</th>
                    <th>单价（元）</th>
                    <th>评论数</th>
                    <th>销售额（元）</th>
                    <th>采购规格</th>
                    <th>采购金额（元）</th>
                    <th>采购物流</th>
                    <th>订单状态</th>
                    <th>证物信息</th>
                    <th>退货／运费</th>
                    <th>备注</th>
                    <th>历史附件</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="product in item.legacyProducts"
                    :key="product.legacyTortId"
                  >
                    <td>{{ product.title || '未登记' }}</td>
                    <td>
                      <a
                        v-if="product.url"
                        class="product-link-ellipsis"
                        :href="product.url"
                        :title="product.url"
                        target="_blank"
                        rel="noopener noreferrer"
                        >{{ truncateProductLink(product.url) }}</a
                      >
                      <span v-else>未登记</span>
                    </td>
                    <td class="mono">{{ product.quantity }}</td>
                    <td class="mono">{{ product.unitPrice }}</td>
                    <td class="mono">{{ product.commentCount }}</td>
                    <td class="mono">{{ product.estimatedAmount }}</td>
                    <td>{{ product.orderSpecs || '—' }}</td>
                    <td class="mono">{{ product.orderAmount ?? '—' }}</td>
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
                    <td>
                      <ProductLegacyAttachmentsCell
                        :items="
                          tortAttachmentsByLegacyId.get(product.legacyTortId) ??
                          []
                        "
                      />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="case-workspace-summary-group">
              <div class="legacy-panel__head">
                <h3>披露信息</h3>
                <div class="legacy-panel__actions">
                  <button
                    type="button"
                    class="case-workspace-section__view"
                    @click="openDisclosureEdit"
                  >
                    编辑披露信息
                  </button>
                  <button
                    v-if="item.disclosure"
                    type="button"
                    class="case-workspace-section__view"
                    :disabled="disclosureSaving"
                    @click="clearDisclosure"
                  >
                    清空披露信息
                  </button>
                </div>
              </div>
              <dl
                class="case-workspace-fields"
                data-test="case-disclosure-card"
              >
                <div
                  class="case-workspace-field"
                  data-test="disclosure-info-field"
                >
                  <dt class="case-workspace-field__label">披露信息</dt>
                  <dd class="case-workspace-field__value disclosure-info-text">
                    <span
                      v-if="!item.disclosure?.extraInfo"
                      class="case-workspace-field__value--empty"
                    >
                      未登记
                    </span>
                    <template v-else>{{ item.disclosure.extraInfo }}</template>
                  </dd>
                </div>
                <div
                  class="case-workspace-field"
                  data-test="disclosure-files-field"
                >
                  <dt class="case-workspace-field__label">披露文件</dt>
                  <dd class="case-workspace-field__value">
                    <span
                      v-if="disclosureAttachmentFiles.length === 0"
                      class="case-workspace-field__value--empty"
                    >
                      未登记
                    </span>
                    <div v-else class="disclosure-files-list">
                      <template
                        v-for="file in disclosureAttachmentFiles"
                        :key="file.key"
                      >
                        <button
                          v-if="file.kind === 'material'"
                          type="button"
                          class="case-workspace-section__view"
                          :title="file.name"
                          @click="
                            downloadMaterialVersion(
                              file.materialId,
                              file.contentVersionId,
                            )
                          "
                        >
                          {{ file.name }}
                        </button>
                        <a
                          v-else
                          :href="file.url"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="case-workspace-section__view"
                          :title="file.name"
                        >
                          {{ file.name }}
                        </a>
                      </template>
                    </div>
                  </dd>
                </div>
                <template v-if="item.disclosure">
                  <div
                    v-if="item.disclosure.license"
                    class="case-workspace-field"
                  >
                    <dt class="case-workspace-field__label">营业执照</dt>
                    <dd class="case-workspace-field__value">
                      {{ item.disclosure.license }}
                    </dd>
                  </div>
                  <div
                    v-if="item.disclosure.entityName"
                    class="case-workspace-field"
                  >
                    <dt class="case-workspace-field__label">披露经营者</dt>
                    <dd class="case-workspace-field__value">
                      {{ item.disclosure.entityName }}
                    </dd>
                  </div>
                  <div
                    v-if="item.disclosure.entityType"
                    class="case-workspace-field"
                  >
                    <dt class="case-workspace-field__label">主体类型</dt>
                    <dd class="case-workspace-field__value">
                      {{
                        translateLegacy(
                          legacyDisclosureTypeLabels,
                          item.disclosure.entityType,
                        )
                      }}
                    </dd>
                  </div>
                  <div
                    v-if="item.disclosure.legalPerson"
                    class="case-workspace-field"
                  >
                    <dt class="case-workspace-field__label">
                      披露法人单位名称
                    </dt>
                    <dd class="case-workspace-field__value">
                      {{ item.disclosure.legalPerson }}
                    </dd>
                  </div>
                  <div
                    v-if="item.disclosure.phone"
                    class="case-workspace-field"
                  >
                    <dt class="case-workspace-field__label">联系电话</dt>
                    <dd class="case-workspace-field__value">
                      {{ item.disclosure.phone }}
                    </dd>
                  </div>
                  <div
                    v-if="item.disclosure.address"
                    class="case-workspace-field"
                  >
                    <dt class="case-workspace-field__label">经营地址</dt>
                    <dd class="case-workspace-field__value">
                      {{ item.disclosure.address }}
                    </dd>
                  </div>
                  <div
                    v-if="item.disclosure.salesAmount"
                    class="case-workspace-field"
                  >
                    <dt class="case-workspace-field__label">销售额</dt>
                    <dd class="case-workspace-field__value">
                      {{ item.disclosure.salesAmount }}
                    </dd>
                  </div>
                </template>
              </dl>
              <p v-if="disclosureError" class="submit-error" role="alert">
                {{ disclosureError }}
              </p>
            </div>
          </template>
          <template #section-closure-info>
            <div
              v-if="item.legacyPayments && item.legacyPayments.length > 0"
              class="case-workspace-payment-table"
              data-test="case-legacy-payments"
            >
              <h3>补充实收流水</h3>
              <table>
                <thead>
                  <tr>
                    <th>付款日期</th>
                    <th>付款人</th>
                    <th>金额（元）</th>
                    <th>核实状态</th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="payment in item.legacyPayments"
                    :key="payment.legacyPaymentId"
                  >
                    <td class="mono">{{ payment.paidOn || '未登记' }}</td>
                    <td>{{ payment.payer || '未登记' }}</td>
                    <td class="mono">{{ payment.amount }}</td>
                    <td>{{ payment.verified ? '已核实' : '待核实' }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>
          <template #edit-lead-info>
            <section
              v-if="routineEditing && routine"
              class="case-inline-editor"
              data-test="case-routine-editor"
            >
              <RoutineBusinessEditor
                :shop-name="routine.shopName ?? ''"
                :remark="routine.remark"
                :products="routine.products"
                :pending="routineSaving || routineUnknown"
                @save="saveRoutine"
                @cancel="closeRoutineEditor"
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
            <CaseLegacyFactsInlineEditor
              v-if="legacyInlineSection === 'lead-info'"
              section="lead-info"
              :initial="legacyFactsInitial"
              :saving="legacySaving"
              :error="legacyError"
              :notary-offices="notaryOfficeNames"
              @save="saveLegacyFacts"
              @cancel="closeLegacyFactsInline"
            />
          </template>
          <template #edit-case-info>
            <section
              v-if="inlineEditSection === 'case-info'"
              class="case-inline-editor"
              data-test="case-info-inline-editor"
            >
              <label
                v-for="defendant in switchingToOrgDefendants"
                :key="`legal:${defendant.id}`"
                class="form-field"
              >
                法定代表人（{{ defendant.name }}）
                <input
                  :value="
                    defendantProfileDrafts[defendant.id]?.legalRepresentative ??
                    defendant.legalRepresentative ??
                    ''
                  "
                  class="text-input"
                  data-test="edit-field-法定代表人"
                  @input="
                    updateCaseField(
                      `法定代表人@${defendant.id}`,
                      inputTargetValue($event),
                    )
                  "
                />
              </label>
              <p v-if="caseInfoError" role="alert">{{ caseInfoError }}</p>
              <div class="form-actions">
                <button
                  type="button"
                  data-test="case-info-save"
                  :disabled="caseInfoSaving"
                  @click="saveCaseInfo"
                >
                  保存
                </button>
                <button
                  type="button"
                  data-test="case-info-cancel"
                  :disabled="caseInfoSaving"
                  @click="closeInlineEdit"
                >
                  取消
                </button>
              </div>
              <CaseDefendantContactPanel
                :item="item"
                :context-key="workspaceContext"
                embedded
                fields-external
                @changed="changedInlineEdit"
                @refresh="load"
                @access-lost="recordEditAccessLost"
                @cancel="closeInlineEdit"
              />
              <CaseResponsibleUserPanel
                :item="item"
                :context-key="workspaceContext"
                @changed="changedInlineEdit"
              />
            </section>
            <CaseLegacyFactsInlineEditor
              v-if="legacyInlineSection === 'case-info'"
              section="case-info"
              :initial="legacyFactsInitial"
              :saving="legacySaving"
              :error="legacyError"
              @save="saveLegacyFacts"
              @cancel="closeLegacyFactsInline"
            />
          </template>
          <template #edit-judgment>
            <section
              v-if="
                inlineEditSection === 'judgment' &&
                (inlineOptions.length > 0 || Boolean(inlineCommand))
              "
              class="case-inline-editor"
              data-test="judgment-inline-editor"
            >
              <CaseSectionRecordCorrectionPanel
                :item="item"
                kind="judgment"
                :actor-key="secondInstanceActorKey"
                :context-key="workspaceContext"
                :open-revision="editRequest"
                @changed="changedInlineEdit"
                @refresh="load"
                @access-lost="recordEditAccessLost"
                @cancel="closeInlineEdit"
                @state-change="recordRequestRevision += 1"
              />
            </section>
            <CaseLegacyFactsInlineEditor
              v-if="legacyInlineSection === 'judgment'"
              section="judgment"
              :initial="legacyFactsInitial"
              :saving="legacySaving"
              :error="legacyError"
              @save="saveLegacyFacts"
              @cancel="closeLegacyFactsInline"
            />
          </template>
          <template #edit-first-instance>
            <section
              v-if="
                inlineEditSection === 'first-instance' &&
                (inlineOptions.length > 0 || Boolean(inlineCommand))
              "
              class="case-inline-editor"
              data-test="first-instance-inline-editor"
            >
              <div
                v-if="inlineOptions.length > 1"
                class="case-inline-tabs"
                role="tablist"
              >
                <button
                  v-for="entry in inlineOptions"
                  :key="entry.id"
                  type="button"
                  role="tab"
                  :aria-selected="inlineCommand === entry.id"
                  :class="{ 'is-active': inlineCommand === entry.id }"
                  :data-test="`inline-tab-${entry.id}`"
                  @click="inlineCommand = entry.id"
                >
                  {{ entry.label }}
                </button>
              </div>
              <CaseAcceptanceCorrectionPanel
                v-if="inlineCommand === 'acceptance-correction'"
                :item="item"
                :context-key="workspaceContext"
                @changed="changedInlineEdit"
                @refresh="load"
                @access-lost="recordEditAccessLost"
                @cancel="closeInlineEdit"
              />
              <CaseSectionRecordCorrectionPanel
                v-else-if="inlineCommand === 'record-hearing-first'"
                :item="item"
                kind="hearing"
                :actor-key="secondInstanceActorKey"
                :context-key="workspaceContext"
                :open-revision="editRequest"
                @changed="changedInlineEdit"
                @refresh="load"
                @access-lost="recordEditAccessLost"
                @cancel="closeInlineEdit"
                @state-change="recordRequestRevision += 1"
              />
            </section>
            <CaseLegacyFactsInlineEditor
              v-if="legacyInlineSection === 'first-instance'"
              section="first-instance"
              :initial="legacyFactsInitial"
              :saving="legacySaving"
              :error="legacyError"
              :hidden-keys="
                item.acceptance || item.origin?.kind !== 'EXTERNAL_ENTRY'
                  ? ['courtCaseNo']
                  : []
              "
              @save="saveLegacyFacts"
              @cancel="closeLegacyFactsInline"
            />
          </template>
          <template #edit-execution>
            <section
              v-if="
                inlineEditSection === 'execution' &&
                (inlineOptions.length > 0 || Boolean(inlineCommand))
              "
              class="case-inline-editor"
              data-test="execution-inline-editor"
            >
              <div
                v-if="inlineOptions.length > 1"
                class="case-inline-tabs"
                role="tablist"
              >
                <button
                  v-for="entry in inlineOptions"
                  :key="entry.id"
                  type="button"
                  role="tab"
                  :aria-selected="inlineCommand === entry.id"
                  :class="{ 'is-active': inlineCommand === entry.id }"
                  :data-test="`inline-tab-${entry.id}`"
                  @click="inlineCommand = entry.id"
                >
                  {{ entry.label }}
                </button>
              </div>
              <CaseSectionRecordCorrectionPanel
                v-if="inlineCommand === 'record-execution-mailing'"
                :item="item"
                kind="execution-mailing"
                :actor-key="secondInstanceActorKey"
                :context-key="workspaceContext"
                :open-revision="editRequest"
                @changed="changedInlineEdit"
                @refresh="load"
                @access-lost="recordEditAccessLost"
                @cancel="closeInlineEdit"
                @state-change="recordRequestRevision += 1"
              />
              <CaseSectionRecordCorrectionPanel
                v-else-if="inlineCommand === 'record-execution-filing'"
                :item="item"
                kind="execution-filing"
                :actor-key="secondInstanceActorKey"
                :context-key="workspaceContext"
                :open-revision="editRequest"
                @changed="changedInlineEdit"
                @refresh="load"
                @access-lost="recordEditAccessLost"
                @cancel="closeInlineEdit"
                @state-change="recordRequestRevision += 1"
              />
              <CaseSectionRecordCorrectionPanel
                v-else-if="inlineCommand === 'record-execution-finish'"
                :item="item"
                kind="execution-finish"
                :actor-key="secondInstanceActorKey"
                :context-key="workspaceContext"
                :open-revision="editRequest"
                @changed="changedInlineEdit"
                @refresh="load"
                @access-lost="recordEditAccessLost"
                @cancel="closeInlineEdit"
                @state-change="recordRequestRevision += 1"
              />
            </section>
            <section
              v-if="
                inlineEditSection === 'execution' &&
                caseEditFields &&
                Object.keys(caseEditFields).length > 0
              "
              class="case-inline-editor"
              data-test="execution-inline-actions"
            >
              <p v-if="executionError" role="alert">{{ executionError }}</p>
              <div class="form-actions">
                <button
                  type="button"
                  data-test="execution-info-save"
                  :disabled="executionSaving"
                  @click="saveExecutionInfo"
                >
                  保存
                </button>
                <button
                  type="button"
                  data-test="execution-info-cancel"
                  :disabled="executionSaving"
                  @click="closeInlineEdit"
                >
                  取消
                </button>
              </div>
            </section>
          </template>
          <template #edit-second-instance>
            <section
              v-if="
                inlineEditSection === 'second-instance' &&
                (inlineOptions.length > 0 || Boolean(inlineCommand))
              "
              class="case-inline-editor"
              data-test="second-instance-inline-editor"
            >
              <CaseSecondInstanceAcceptancePanel
                :item="item"
                :context-key="workspaceContext"
                registered-only
                @changed="changedInlineEdit"
                @refresh="load"
                @access-lost="recordEditAccessLost"
                @cancel="closeInlineEdit"
              />
            </section>
            <CaseLegacyFactsInlineEditor
              v-if="legacyInlineSection === 'second-instance'"
              section="second-instance"
              :initial="legacyFactsInitial"
              :saving="legacySaving"
              :error="legacyError"
              @save="saveLegacyFacts"
              @cancel="closeLegacyFactsInline"
            />
          </template>
          <template #edit-closure-info>
            <section
              v-if="
                inlineEditSection === 'closure-info' &&
                (inlineOptions.length > 0 || Boolean(inlineCommand))
              "
              class="case-inline-editor"
              data-test="closure-info-inline-editor"
            >
              <div
                v-if="inlineOptions.length > 1"
                class="case-inline-tabs"
                role="tablist"
              >
                <button
                  v-for="entry in inlineOptions"
                  :key="entry.id"
                  type="button"
                  role="tab"
                  :aria-selected="inlineCommand === entry.id"
                  :class="{ 'is-active': inlineCommand === entry.id }"
                  :data-test="`inline-tab-${entry.id}`"
                  @click="selectInlineCommand(entry)"
                >
                  {{ entry.label }}
                </button>
              </div>
              <CaseSectionRecordCorrectionPanel
                v-if="inlineCommand === 'record-closure'"
                :item="item"
                kind="closure"
                :actor-key="secondInstanceActorKey"
                :context-key="workspaceContext"
                :open-revision="editRequest"
                @changed="changedInlineEdit"
                @refresh="load"
                @access-lost="recordEditAccessLost"
                @cancel="closeInlineEdit"
                @state-change="recordRequestRevision += 1"
              />
              <CaseArchivePanel
                v-else-if="inlineCommand === 'archive'"
                :item="item"
                :context-key="identity"
                edit-only
                :edit-request="editRequest"
                :pending-request="archivePending"
                :archive-case="archiveCallbacks.archive"
                :correct-archive="archiveCallbacks.correct"
                @pending-change="archiveCallbacks.pending"
                @changed="archiveCallbacks.changed"
                @refresh="archiveCallbacks.refresh"
                @cancel="closeInlineEdit"
              />
            </section>
            <CaseLegacyFactsInlineEditor
              v-if="legacyInlineSection === 'closure-info'"
              section="closure-info"
              :initial="legacyFactsInitial"
              :saving="legacySaving"
              :error="legacyError"
              @save="saveLegacyFacts"
              @cancel="closeLegacyFactsInline"
            />
          </template>
        </CaseDetailsSections>
        <CaseExecutionFilingFollowupPanel
          v-if="executionFollowupHasContent"
          :item="item"
          :actor-key="identity"
          @refresh="load"
        />
      </template>
      <template #files>
        <CaseWorkspaceFiles
          :item="item"
          :context-key="`${workspaceContext}:${item.version}:${activationRevision}`"
          :list-file-catalog="listCaseFileCatalog"
          :export-selected="exportCaseFiles"
          :list-case-materials="listCaseMaterials"
          :download-version="downloadMaterialVersion"
          @open-upload="openUpload"
        />
        <!-- 历史迁移附件已按分类并入 16 张文件卡片，此处不再重复展示；
             涉案商品明细的附件关联仍由上面的历史附件读取提供。 -->
      </template>
      <template #fees
        ><CaseFinancePanel
          v-if="activeTab === 'fees' && accessVerified && state === 'ready'"
          :key="workspaceContext"
          :case-id="item.id"
          :closure-version-id="item.closure?.current.id ?? null"
          :actual-summary="actualSummary"
          layout="case-detail" /><CaseWorkspaceFees
          ref="caseFees"
          :item="item"
          :actor-key="identity"
          :actor-user-id="auth.session?.user.id"
          :actual-enabled="
            activeTab === 'fees' && accessVerified && state === 'ready'
          "
          summary-only
          @actual-summary="actualSummary = $event"
      /></template>
      <template #editors>
        <ElDrawer
          v-model="drawerOpen"
          :modal-class="
            editorVisible ? undefined : 'case-workspace-editors--inactive'
          "
          class="case-workspace-editors drawer-card"
          :title="
            timelineView
              ? '流程时间轴记录'
              : sectionEditing
                ? '更正本栏已登记信息'
                : '案件流程办理'
          "
          size="min(720px, 100vw)"
          append-to-body
          :destroy-on-close="false"
        >
          <div v-show="timelineView" class="case-workspace-timeline">
            <ol>
              <li
                v-for="event in timelineEvents"
                :key="`${event.source}:${event.id}`"
              >
                <h3>{{ event.title }}</h3>
                <p>业务日期／时间：{{ workspaceDate(event.businessAt) }}</p>
                <p>记录时间：{{ workspaceDate(event.recordedAt) }}</p>
                <p v-for="field in event.fields" :key="field.label">
                  {{ field.label }}：{{ field.value }}
                </p>
              </li>
            </ol>
          </div>
          <label v-show="!timelineView"
            >{{ sectionEditing ? '本栏资料' : '业务命令' }}
            <select
              class="text-input"
              :value="selectedCommand"
              data-test="workspace-command"
              @change="
                chooseCommand(($event.target as HTMLSelectElement).value)
              "
            >
              <option v-if="!selectedCommand" value="" disabled>
                请选择具体操作
              </option>
              <option
                v-for="command in editorCommands"
                :key="command.id"
                :value="command.id"
              >
                {{ command.label }}
              </option>
              <option
                v-if="
                  !editorCommands.some(
                    (command) => command.id === selectedCommand,
                  )
                "
                :value="selectedCommand"
                disabled
              >
                原请求待核对；请使用原表单刷新／显式重试
              </option>
            </select>
          </label>

          <template v-for="command in sectionRecordCommands" :key="command.id">
            <CaseSectionRecordCorrectionPanel
              v-if="
                openedCommands.has(command.id) &&
                inlineEditSection !== command.section
              "
              v-show="!timelineView && selectedCommand === command.id"
              :item="item"
              :kind="command.kind"
              :actor-key="secondInstanceActorKey"
              :context-key="workspaceContext"
              :open-revision="selectedCommand === command.id ? editRequest : 0"
              @changed="load"
              @refresh="load"
              @access-lost="recordEditAccessLost"
              @cancel="closeRecordEdit"
              @state-change="recordRequestRevision += 1"
            />
          </template>
          <div
            v-if="openedCommands.has('confirm-complaint')"
            v-show="!timelineView && selectedCommand === 'confirm-complaint'"
          >
            <CaseComplaintConfirmationPanel
              :item="item"
              :read-revision="activationRevision"
              @changed="load"
              @refresh="load"
            />
          </div>
          <div
            v-if="openedCommands.has('mail-complaint')"
            v-show="!timelineView && selectedCommand === 'mail-complaint'"
          >
            <CaseComplaintMailingPanel
              :item="item"
              @changed="load"
              @refresh="load"
            />
          </div>
          <div
            v-if="openedCommands.has('filing')"
            v-show="!timelineView && selectedCommand === 'filing'"
          >
            <CaseFilingPanel
              :item="item"
              :read-revision="activationRevision"
              :context-key="identity"
              @changed="load"
              @refresh="load"
            />
          </div>
          <div
            v-if="openedCommands.has('acceptance')"
            v-show="!timelineView && selectedCommand === 'acceptance'"
          >
            <CaseAcceptancePanel
              :item="item"
              :context-key="identity"
              @changed="load"
              @refresh="load"
            />
          </div>
          <div
            v-if="openedCommands.has('defendant-contact-update')"
            v-show="
              !timelineView && selectedCommand === 'defendant-contact-update'
            "
          >
            <CaseDefendantContactPanel
              :item="item"
              :context-key="workspaceContext"
              @changed="load"
              @refresh="load"
              @access-lost="recordEditAccessLost"
              @cancel="closeRecordEdit"
            />
          </div>
          <div
            v-if="openedCommands.has('acceptance-correction')"
            v-show="
              !timelineView && selectedCommand === 'acceptance-correction'
            "
          >
            <CaseAcceptanceCorrectionPanel
              :item="item"
              :context-key="workspaceContext"
              @changed="load"
              @refresh="load"
              @access-lost="recordEditAccessLost"
              @cancel="closeRecordEdit"
            />
          </div>
          <div
            v-if="openedCommands.has('hearing')"
            v-show="!timelineView && selectedCommand === 'hearing'"
          >
            <CaseHearingPanel
              :item="item"
              :context-key="identity"
              @changed="load"
              @refresh="load"
            />
          </div>
          <div
            v-if="openedCommands.has('judgment')"
            v-show="!timelineView && selectedCommand === 'judgment'"
          >
            <CaseJudgmentPanel
              :item="item"
              :context-key="identity"
              :edit-only="sectionEditing"
              :edit-request="
                sectionEditing && selectedCommand === 'judgment'
                  ? editRequest
                  : 0
              "
              @cancel="closeRecordEdit"
              @changed="load"
              @refresh="load"
            />
          </div>
          <div
            v-if="openedCommands.has('next-step')"
            v-show="!timelineView && selectedCommand === 'next-step'"
          >
            <CaseJudgmentNextStepPanel
              :item="item"
              :context-key="identity"
              @changed="load"
              @refresh="load"
            />
          </div>
          <div
            v-if="openedCommands.has('second-instance')"
            v-show="!timelineView && selectedCommand === 'second-instance'"
          >
            <CaseSecondInstancePanel
              :item="item"
              :context-key="identity"
              :actor-key="secondInstanceActorKey"
              @changed="load"
              @refresh="load"
            />
          </div>
          <div
            v-if="openedCommands.has('second-instance-acceptance')"
            v-show="
              !timelineView && selectedCommand === 'second-instance-acceptance'
            "
          >
            <CaseSecondInstanceAcceptancePanel
              :item="item"
              :context-key="workspaceContext"
              :registered-only="sectionEditing"
              @changed="load"
              @refresh="load"
              @access-lost="recordEditAccessLost"
              @cancel="closeRecordEdit"
            />
          </div>
          <div
            v-if="openedCommands.has('execution-upload')"
            v-show="!timelineView && selectedCommand === 'execution-upload'"
          >
            <CaseExecutionSubmissionPanel
              :item="item"
              :context-key="identity"
              :actor-key="secondInstanceActorKey"
              :read-revision="activationRevision"
              upload-only
              @changed="load"
              @refresh="load"
            />
          </div>
          <div
            v-if="openedCommands.has('execution-submission')"
            v-show="!timelineView && selectedCommand === 'execution-submission'"
          >
            <CaseExecutionSubmissionPanel
              :item="item"
              :context-key="identity"
              :actor-key="secondInstanceActorKey"
              :read-revision="activationRevision"
              @changed="load"
              @refresh="load"
            />
          </div>
          <div
            v-if="openedCommands.has('execution-mailing')"
            v-show="!timelineView && selectedCommand === 'execution-mailing'"
          >
            <CaseExecutionMailingPanel
              :item="item"
              :read-revision="activationRevision"
              :context-key="identity"
              @changed="load"
              @refresh="load"
            />
          </div>
          <div
            v-if="openedCommands.has('finish')"
            v-show="!timelineView && selectedCommand === 'finish'"
          >
            <CaseExecutionFinishPanel
              :item="item"
              :read-revision="activationRevision"
              :context-key="identity"
              :finish-revision="
                item.recordEdits?.executionFinishes?.[0]?.finishRevision ?? 0
              "
              :pending-request="finishPending"
              :submit-finish="finishCallbacks.submit"
              :correct-finish="finishCallbacks.correct"
              :list-basis-files="finishCallbacks.list"
              :upload-basis-file="finishCallbacks.upload"
              :download-basis-file="finishCallbacks.download"
              @pending-change="finishCallbacks.pending"
              @changed="finishCallbacks.changed"
              @refresh="finishCallbacks.refresh"
            />
          </div>
          <div
            v-if="openedCommands.has('archive')"
            v-show="!timelineView && selectedCommand === 'archive'"
          >
            <CaseArchivePanel
              :item="item"
              :context-key="identity"
              :edit-only="sectionEditing"
              :edit-request="
                sectionEditing && selectedCommand === 'archive'
                  ? editRequest
                  : 0
              "
              @cancel="closeRecordEdit"
              :pending-request="archivePending"
              :archive-case="archiveCallbacks.archive"
              :correct-archive="archiveCallbacks.correct"
              @pending-change="archiveCallbacks.pending"
              @changed="archiveCallbacks.changed"
              @refresh="archiveCallbacks.refresh"
            />
          </div>
          <div
            v-if="openedCommands.has('closure')"
            v-show="!timelineView && selectedCommand === 'closure'"
          >
            <CaseClosurePanel
              :item="item"
              :edit-only="sectionEditing"
              :edit-request="
                sectionEditing && selectedCommand === 'closure'
                  ? editRequest
                  : 0
              "
              @cancel="closeRecordEdit"
              :read-revision="activationRevision"
              :context-key="identity"
              :pending-request="closurePending"
              :record-closure="closureCallbacks.record"
              :correct-closure="closureCallbacks.correct"
              :list-closure-files="closureCallbacks.list"
              :upload-closure-file="closureCallbacks.upload"
              :download-closure-file="closureCallbacks.download"
              @pending-change="closureCallbacks.pending"
              @changed="closureCallbacks.changed"
              @refresh="closureCallbacks.refresh"
            />
          </div>
          <div
            v-if="openedCommands.has('execution-filing')"
            v-show="!timelineView && selectedCommand === 'execution-filing'"
          >
            <CaseExecutionFilingPanel
              :item="item"
              :read-revision="activationRevision"
              :context-key="identity"
              @changed="load"
              @refresh="load"
            />
          </div>
          <div
            v-if="openedCommands.has('execution-confirmation')"
            v-show="
              !timelineView && selectedCommand === 'execution-confirmation'
            "
          >
            <CaseExecutionConfirmationPanel
              :item="item"
              :context-key="identity"
              :actor-key="secondInstanceActorKey"
              @changed="load"
              @refresh="load"
            />
          </div>
          <div
            v-if="openedCommands.has('assign-lawyer')"
            v-show="!timelineView && selectedCommand === 'assign-lawyer'"
            class="demo-card demo-card--pad"
            data-test="case-assign-lawyer-form"
          >
            <CaseLawyerReassignPanel
              :case-id="item.id"
              :case-version="lawyerAssignable?.caseVersion ?? item.version"
              :current-lawyer-names="
                item.lawyers.map((entry) => entry.fullName)
              "
              :mode="item.lawyers.length ? 'reassign' : 'assign'"
              @close="drawerOpen = false"
              @completed="lawyerAssigned"
            />
          </div>
          <section
            v-if="openedCommands.has('match')"
            v-show="!timelineView && selectedCommand === 'match'"
            class="demo-card demo-card--pad"
            data-test="case-match-form"
            :inert="
              !!matchUnknown ||
              !!prepareUnknown ||
              item.stage !== 'PENDING_MATCH' ||
              !item.canMatch
            "
          >
            <h2 class="form-section-title">
              {{
                item.defendants.length
                  ? currentPrimaryLawyer
                    ? '完成匹配'
                    : '匹配律师'
                  : '补充被告'
              }}
            </h2>
            <div v-if="item.defendants.length" class="demo-form-grid">
              <label
                >匹配日期 <span aria-hidden="true">*</span
                ><input
                  v-model="matchedOn"
                  type="date"
                  class="text-input"
                  :max="todayShanghai()"
                  required
                  :aria-required="true"
              /></label>
              <p class="field-help">
                默认今天；补录时可改为真实的过去日期。系统会另记本次登记时间。
              </p>
            </div>
            <template v-if="!item.defendants.length">
              <div
                v-for="(defendant, index) in defendants"
                :key="index"
                class="demo-form-grid"
              >
                <h3>被告 {{ index + 1 }}</h3>
                <label
                  >主体类型
                  <select v-model="defendant.kind" class="text-input">
                    <option value="PERSON">自然人</option>
                    <option value="ORGANIZATION">法人／个体</option>
                  </select></label
                >
                <label
                  >名称 <span aria-hidden="true">*</span
                  ><input
                    v-model="defendant.name"
                    class="text-input"
                    required
                    :aria-required="true"
                /></label>
                <label
                  >身份证号（选填）<input
                    v-model="defendant.idNo"
                    class="text-input"
                /></label>
                <label
                  >电话（选填）<input
                    v-model="defendant.phone"
                    class="text-input"
                /></label>
                <label
                  >地址（选填）<input
                    v-model="defendant.address"
                    class="text-input"
                /></label>
                <label v-if="defendant.kind === 'ORGANIZATION'"
                  >法定代表人<input
                    v-model="defendant.legalRepresentative"
                    class="text-input"
                /></label>
                <ElButton
                  v-if="defendants.length > 1"
                  text
                  @click="removeDefendant(index)"
                  >移除此被告</ElButton
                >
              </div>
            </template>
            <ElButton
              v-if="!item.defendants.length"
              text
              :disabled="defendants.length >= 20"
              @click="addDefendant"
              >添加被告（最多 20 位）</ElButton
            >
            <div v-if="item.defendants.length" class="demo-form-grid">
              <h3>承办律师</h3>
              <p
                v-if="currentPrimaryLawyer"
                class="field-help"
                data-test="lawyer-current-assignment"
              >
                当前承办律师：{{ currentPrimaryLawyer.fullName
                }}{{
                  currentPrimaryLawyer.lawFirm
                    ? `（${currentPrimaryLawyer.lawFirm}）`
                    : ''
                }}；可直接沿用或在下方改选其他承办律师。
              </p>
              <label
                >输入姓名搜索<input
                  v-model="lawyerQuery"
                  class="text-input"
                  autocomplete="off"
              /></label>
              <label
                >承办律师 <span aria-hidden="true">*</span
                ><select
                  v-model="selectedLawyer"
                  class="text-input"
                  data-test="lawyer-select"
                  :disabled="
                    lawyerCandidatesLoading || lawyerCandidates.length === 0
                  "
                >
                  <option :value="undefined">
                    {{
                      lawyerCandidatesLoading
                        ? '正在读取律师库'
                        : '请选择承办律师'
                    }}
                  </option>
                  <option
                    v-for="candidate in lawyerCandidates"
                    :key="candidate.lawyerProfileId"
                    :value="candidate"
                  >
                    {{ candidate.displayName
                    }}{{
                      candidate.username
                        ? `（${candidate.username}）`
                        : '（未开通账号）'
                    }}
                  </option>
                </select></label
              >
              <p class="field-help" data-test="lawyer-contact">
                律师电话：{{
                  selectedLawyer?.phone ?? currentPrimaryLawyer?.phone ?? '—'
                }}
                · 律所名称：{{
                  selectedLawyer?.lawFirm ??
                  currentPrimaryLawyer?.lawFirm ??
                  '—'
                }}
                · 律师地址：{{ selectedLawyer?.address ?? '—' }}
              </p>
              <p
                v-if="selectedLawyer && !selectedLawyer.hasAccount"
                class="field-help"
              >
                该律师未开通系统账号：指派不受影响，交付与律师结算由运营线下跟进。
              </p>
              <label
                >律师结算模式 <span aria-hidden="true">*</span
                ><select
                  v-model="settlementMode"
                  class="text-input"
                  data-test="settlement-mode"
                  required
                >
                  <option value="">请选择</option>
                  <option value="FULL_RISK">全风险</option>
                  <option value="HALF_RISK">半风险</option>
                  <option value="FIXED_FEE">固定费用</option>
                </select></label
              >
              <label
                >基础费（元）
                <input
                  v-model="baseFee"
                  class="text-input"
                  data-test="base-fee"
                  inputmode="decimal"
                  :disabled="settlementMode === 'FULL_RISK'"
                  :placeholder="
                    settlementMode === 'FULL_RISK'
                      ? '全风险固定为 0'
                      : '如 5000'
                  "
                />
              </label>
              <label
                >分成比例 <span aria-hidden="true">*</span
                ><select
                  v-model.number="splitPercent"
                  class="text-input"
                  data-test="split-percent"
                  required
                >
                  <option value="">请选择</option>
                  <option v-for="p in 101" :key="p" :value="p - 1">
                    {{ p - 1 }}%
                  </option>
                </select></label
              >
              <p v-if="lawyerCandidatesError" class="submit-error" role="alert">
                {{ lawyerCandidatesError }}
              </p>
              <p
                v-else-if="
                  !lawyerCandidatesLoading && lawyerCandidates.length === 0
                "
                class="field-help"
              >
                律师库里还没有可选律师。请先在律师库录入律师，或联系有权限的管理员。
              </p>
            </div>
            <p v-if="matchError" class="submit-error" role="alert">
              {{ matchError }}
            </p>
            <ElButton
              v-if="!item.defendants.length"
              type="primary"
              :loading="submitting"
              :disabled="submitting"
              @click="submitPrepareDefendants"
              >保存被告</ElButton
            >
            <ElButton
              v-else
              type="primary"
              :loading="submitting"
              :disabled="submitting"
              @click="submitMatch"
              >{{ currentPrimaryLawyer ? '完成匹配' : '匹配律师' }}</ElButton
            >
          </section>
          <ElButton
            v-if="
              prepareUnknown && !timelineView && selectedCommand === 'match'
            "
            :disabled="submitting"
            @click="submitPrepareDefendants"
            >重试保存被告原请求</ElButton
          >
          <ElButton
            v-if="matchUnknown && !timelineView && selectedCommand === 'match'"
            :disabled="submitting"
            data-test="match-retry-original"
            @click="submitMatch"
            >显式重试匹配原请求</ElButton
          >
          <p
            v-if="matchUnknown && !timelineView && selectedCommand === 'match'"
            class="field-help"
          >
            原请求：案件版本 {{ matchUnknown.expectedVersion }}；委案日期
            {{ matchUnknown.matchedOn }}；被告
            {{
              matchUnknown.defendants.map((entry) => entry.name).join('、')
            }}；律师账号
            {{ matchUnknown.lawyerAccountId }}。重试沿用原内容及请求键。
          </p>
          <ElButton
            v-if="
              complaintUnknown &&
              !timelineView &&
              selectedCommand === 'complaint'
            "
            :disabled="complaintSubmitting"
            data-test="complaint-retry-original"
            @click="submitComplaintMaterials"
            >显式重试起诉材料原请求</ElButton
          >
          <p
            v-if="
              complaintUnknown &&
              !timelineView &&
              selectedCommand === 'complaint'
            "
            class="field-help"
          >
            原请求：案件版本 {{ complaintUnknown.expectedVersion }}；诉请金额
            {{
              complaintUnknown.amountState === 'KNOWN'
                ? complaintUnknown.amount
                : `待确认（${complaintUnknown.pendingReason}）`
            }}；起诉状
            {{ complaintUnknown.complaintContentVersionIds.length }}
            份，授权材料
            {{ complaintUnknown.authorizationContentVersionIds.length }}
            份。重试沿用原内容及请求键。
          </p>
          <CaseComplaintSubmissionForm
            v-if="openedCommands.has('complaint')"
            v-show="!timelineView && selectedCommand === 'complaint'"
            :inert="
              !!complaintUnknown ||
              item.stage !== 'WAITING_COMPLAINT' ||
              !item.canSubmitComplaint
            "
            :complaint-files="complaintUploads"
            :authorization-files="authorizationUploads"
            v-model:amount="amount"
            :submitted-on="complaintSubmittedOn"
            @update:submitted-on="complaintSubmittedOn = $event"
            :upload-loading="uploadLoading"
            :upload-errors="uploadErrors"
            :error="complaintError"
            :success="complaintSuccess"
            :submitting="complaintSubmitting"
            :locked="uploadLoading.COMPLAINT || uploadLoading.AUTHORIZATION"
            @upload="uploadComplaintFiles"
            @download="downloadComplaintFile"
            @remove="removeComplaintUpload"
            @submit="submitComplaintMaterials"
          />
        </ElDrawer>
      </template>
    </CaseWorkspaceShell>
  </div>
</template>

<style>
.legacy-panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.legacy-panel__actions {
  display: flex;
  gap: 8px;
}
.legacy-btn {
  padding: 4px 12px;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  background: transparent;
  color: inherit;
  font-size: 13px;
  cursor: pointer;
}
.legacy-btn--primary {
  background: var(--el-color-primary);
  border-color: var(--el-color-primary);
  color: #fff;
}
.legacy-btn--danger {
  color: var(--el-color-danger);
  border-color: var(--el-color-danger);
}
.legacy-form {
  display: grid;
  gap: 10px;
}
.legacy-form--wide {
  max-height: 68vh;
  overflow-y: auto;
  padding-right: 4px;
}
.legacy-fieldset {
  margin: 0;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}
.legacy-fieldset legend {
  padding: 0 6px;
  font-size: 13px;
  font-weight: 600;
}
.legacy-fieldset__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 14px;
}
@media (max-width: 640px) {
  .legacy-fieldset__grid {
    grid-template-columns: 1fr;
  }
}
.legacy-form label {
  display: grid;
  grid-template-columns: 96px 1fr;
  gap: 8px;
  align-items: center;
  font-size: 13px;
}
.legacy-form input {
  padding: 4px 8px;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  background: transparent;
  color: inherit;
}
.legacy-panel {
  margin: 12px 0 18px;
  padding: 12px 16px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}
.legacy-grid {
  display: grid;
  grid-template-columns: 120px 1fr 120px 1fr;
  gap: 6px 12px;
  margin: 8px 0 0;
  font-size: 13px;
}
.legacy-grid dt {
  color: var(--el-text-color-secondary);
}
.legacy-grid dd {
  margin: 0;
}
.case-workspace-editors--inactive {
  display: none !important;
}

.legacy-form__stack {
  display: grid !important;
  grid-template-columns: 1fr !important;
  gap: 6px !important;
  align-items: stretch !important;
  font-size: 13px;
}
.legacy-form textarea {
  padding: 6px 8px;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
  background: transparent;
  color: inherit;
  font-family: inherit;
  resize: vertical;
}
.disclosure-pending-list {
  margin: 4px 0 0;
  padding-left: 18px;
  font-size: 12px;
}
.disclosure-pending-list li {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}
.disclosure-files-list__hint,
.disclosure-files-list__tag {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.case-inline-editor {
  margin-top: 12px;
  padding: 12px;
  background: var(--color-surface-2);
  border: 1px dashed var(--color-hairline-strong);
  border-radius: 8px;
}
.case-inline-editor .form-section-title {
  margin-bottom: 8px;
  font-size: 13px;
}
.case-inline-subblock {
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px dashed var(--color-hairline-strong);
}
.case-inline-subblock > summary {
  font-size: 12px;
  color: var(--color-ink-muted);
  cursor: pointer;
}
.disabled-defendant-list {
  margin: 8px 0 0;
  padding-left: 18px;
  font-size: 12px;
  color: var(--color-ink-muted);
}
.disabled-defendant-list li {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-bottom: 4px;
}
.product-link-ellipsis {
  display: inline-block;
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: bottom;
}
.case-products-table {
  width: max-content;
  min-width: 100%;
}
.case-products-table th,
.case-products-table td.mono {
  white-space: nowrap;
}
.case-products-table td:first-child {
  min-width: 180px;
  max-width: 260px;
}
.disclosure-info-text {
  white-space: pre-wrap;
  word-break: break-word;
}
.disclosure-files-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
</style>
