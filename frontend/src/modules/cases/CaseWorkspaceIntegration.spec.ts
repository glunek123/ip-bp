import {
  clickMoreAction,
  openMoreActions,
} from './case-workspace-test-helpers';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CaseDetail, CaseFile } from '../../api/cases';
import type { LeadDetail } from '../../api/leads';
import type { RefundWorkspace } from '../../api/litigation-refunds';
import { ApiError } from '../../api/http';
import { useAuthStore } from '../../stores/auth';
import { createListWorkflowContext } from '../../app/list-workflow-context';
import CaseDetailPage from './CaseDetailPage.vue';
import App from '../../app/App.vue';
import CaseWorkspaceFiles from './CaseWorkspaceFiles.vue';
import CaseDetailsSections from './CaseDetailsSections.vue';
import CaseComplaintSubmissionForm from './CaseComplaintSubmissionForm.vue';
import CaseHearingPanel from './CaseHearingPanel.vue';
import CaseAcceptanceCorrectionPanel from './CaseAcceptanceCorrectionPanel.vue';
import CaseListWorkflowPanel, {
  decodeCaseListRequest,
} from './CaseListWorkflowPanel.vue';
import CaseDefendantContactPanel from './CaseDefendantContactPanel.vue';
import CaseSectionRecordCorrectionPanel from './CaseSectionRecordCorrectionPanel.vue';
import { ElDrawer } from 'element-plus/es/components/drawer/index.mjs';

const api = vi.hoisted(() => ({
  getCase: vi.fn(),
  getLead: vi.fn(),
  listOwnerMaterials: vi.fn(),
  downloadMaterialVersion: vi.fn(),
  submitComplaint: vi.fn(),
  matchCase: vi.fn(),
  caseAcceptanceDraft: vi.fn(),
  listLawyerMatchCandidates: vi.fn(),
  scheduleCaseHearing: vi.fn(),
  correctCaseHearing: vi.fn(),
  registerCaseAcceptance: vi.fn(),
  uploadMaterialFile: vi.fn(),
  listFilingCourts: vi.fn(),
  updateCaseDefendantContact: vi.fn(),
  correctCaseAcceptance: vi.fn(),
  saveSecondInstanceAcceptance: vi.fn(),
  correctCaseExecutionMailingRecord: vi.fn(),
  correctCaseExecutionFilingRecord: vi.fn(),
  correctCaseExecutionFinishRecord: vi.fn(),
  correctCaseHearingRecord: vi.fn(),
  correctCaseJudgmentRecord: vi.fn(),
  correctCaseClosureRecord: vi.fn(),
  updateCaseSectionEdits: vi.fn(),
  getSettlementContext: vi.fn(),
  getLitigationRefundWorkspace: vi.fn(),
  listCaseFileCatalog: vi.fn(),
  exportCaseFiles: vi.fn(),
}));
const routineApi = vi.hoisted(() => ({
  getCaseRoutineProfile: vi.fn(),
  updateCaseRoutineProfile: vi.fn(),
}));
vi.mock('../../api/case-routine', () => routineApi);
vi.mock('../../api/litigation-refunds', async (original) => ({
  ...(await original<typeof import('../../api/litigation-refunds')>()),
  getLitigationRefundWorkspace: api.getLitigationRefundWorkspace,
}));
vi.mock('../../api/cases', async (original) => ({
  ...(await original<typeof import('../../api/cases')>()),
  getCase: api.getCase,
  submitComplaint: api.submitComplaint,
  matchCase: api.matchCase,
  caseAcceptanceDraft: api.caseAcceptanceDraft,
  listLawyerMatchCandidates: api.listLawyerMatchCandidates,
  scheduleCaseHearing: api.scheduleCaseHearing,
  correctCaseHearing: api.correctCaseHearing,
  registerCaseAcceptance: api.registerCaseAcceptance,
  listFilingCourts: api.listFilingCourts,
  updateCaseDefendantContact: api.updateCaseDefendantContact,
  correctCaseAcceptance: api.correctCaseAcceptance,
  saveSecondInstanceAcceptance: api.saveSecondInstanceAcceptance,
  correctCaseExecutionMailingRecord: api.correctCaseExecutionMailingRecord,
  correctCaseExecutionFilingRecord: api.correctCaseExecutionFilingRecord,
  correctCaseExecutionFinishRecord: api.correctCaseExecutionFinishRecord,
  correctCaseHearingRecord: api.correctCaseHearingRecord,
  correctCaseJudgmentRecord: api.correctCaseJudgmentRecord,
  correctCaseClosureRecord: api.correctCaseClosureRecord,
  updateCaseSectionEdits: api.updateCaseSectionEdits,
  listCaseSectionEdits: vi.fn(async () => []),
}));
vi.mock('../../api/leads', () => ({ getLead: api.getLead }));
vi.mock('../../api/settlements', async (original) => ({
  ...(await original<typeof import('../../api/settlements')>()),
  getSettlementContext: api.getSettlementContext,
}));
vi.mock('../../api/materials', async (original) => ({
  ...(await original<typeof import('../../api/materials')>()),
  listOwnerMaterials: api.listOwnerMaterials,
  downloadMaterialVersion: api.downloadMaterialVersion,
  uploadMaterialFile: api.uploadMaterialFile,
}));
vi.mock('../../api/case-files', () => ({
  listCaseFileCatalog: api.listCaseFileCatalog,
  exportCaseFiles: api.exportCaseFiles,
}));
const baseItem: CaseDetail = {
  id: 'case-1',
  businessNo: 'CA-1',
  stage: 'WAITING_JUDGMENT',
  createdAt: '2026-09-28T00:00:00.000Z',
  version: 7,
  owner: { id: 'user-1', displayName: '负责人' },
  canMatch: false,
  canSubmitComplaint: false,
  canConfirmComplaint: false,
  canMailComplaint: false,
  canMailExecution: false,
  canSubmitExecutionFiling: false,
  canFinishExecution: false,
  canRecordClosure: false,
  canCorrectClosure: false,
  canArchive: false,
  canCorrectArchive: false,
  canSubmitFiling: false,
  canRegisterAcceptance: false,
  canUploadAcceptanceMaterials: false,
  canScheduleHearing: false,
  canCorrectHearing: false,
  canRegisterJudgment: false,
  canCorrectJudgment: false,
  canChooseJudgmentNextStep: false,
  canRevokeJudgmentNextStep: false,
  canSaveSecondInstance: false,
  canRegisterSecondInstanceResult: false,
  canRevokeSecondInstanceResult: false,
  canSubmitExecution: false,
  executionSubmission: { current: null, submissions: [], availableFiles: [] },
  canConfirmExecution: false,
  executionConfirmation: null,
  executionMailing: null,
  executionFiling: null,
  executionFinish: null,
  closure: null,
  archive: null,
  sourceLead: { id: 'lead-1', businessNo: 'LD-1' },
  sourceNotaryMatter: { id: 'matter-1', businessNo: 'NZ-1' },
  courtCaseNo: '（2026）甲0101民初1号',
  department: { id: 'department-1', name: '知产部' },
  customer: { id: 'customer-1', name: '客户甲' },
  rightsHolder: { id: 'holder-1', name: '权利人甲' },
  certificate: {
    certificateNo: 'Z-100',
    certificateDate: '2026-09-28',
    issuedAt: '2026-09-28T00:00:00.000Z',
    needDisclose: false,
    files: [],
    disclosureFiles: [],
  },
  fees: [],
  defendants: [],
  lawyers: [],
  matchedAt: null,
  matchedOn: null,
  complaint: null,
  complaintConfirmation: null,
  complaintMailing: null,
  filingSubmission: null,
  acceptance: null,
  acceptanceMaterials: {
    ACCEPTANCE_NOTICE: { available: [], frozen: [], later: [] },
    PAYMENT_LIST: { available: [], frozen: [], later: [] },
    SERVICE_DOCUMENT: { available: [], frozen: [], later: [] },
  },
  hearing: {
    currentArrangement: null,
    currentAdvance: null,
    arrangements: [],
    advances: [],
    corrections: [],
  },
  judgment: { current: null, history: [], availableFiles: [] },
  judgmentNextStep: { current: null, history: [], revocations: [] },
  acceptances: [],
  secondInstance: {
    currentTrialRoundId: null,
    currentProgress: null,
    currentResult: null,
    rounds: [],
    progresses: [],
    results: [],
    revocations: [],
  },
};
const uid = (n: number) =>
  `91000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const file: CaseFile = {
  materialId: uid(20),
  contentVersionId: uid(21),
  originalFilename: '已冻结.pdf',
  mimeType: 'application/pdf',
};
const otherFile: CaseFile = {
  materialId: uid(22),
  contentVersionId: uid(23),
  originalFilename: '依据.pdf',
  mimeType: 'application/pdf',
};
function recordFixture(): CaseDetail {
  const item = structuredClone(baseItem);
  item.id = uid(1);
  item.stage = 'ARCHIVED';
  item.version = 42;
  const mailed = {
    mailedAt: '2026-10-01',
    mailReceiptContentVersionIds: [
      file.contentVersionId,
      otherFile.contentVersionId,
    ],
    files: [file, otherFile],
  };
  const filed = {
    submittedAt: '2026-10-02',
    executionFilingProofContentVersionIds: [file.contentVersionId],
    files: [file],
  };
  const finished = {
    finishedAt: '2026-10-03',
    reason: '执行已结束',
    basisNote: '原依据',
    basisContentVersionIds: [file.contentVersionId],
    files: [file],
  };
  const hearing = { hearingAt: '2026-10-04' };
  const judgment = {
    judgmentReceivedAt: '2026-10-05',
    judgmentAmountState: 'KNOWN' as const,
    judgmentAmount: '120.00',
    paidLitigationFeeState: 'PENDING' as const,
    paidLitigationFee: null,
    judgmentContentVersionIds: [file.contentVersionId],
    files: [file],
  };
  const closure = {
    closeAt: '2026-10-06',
    closeAmountState: 'KNOWN' as const,
    closeAmt: '100.00',
    note: '原说明',
    closeContentVersionIds: [file.contentVersionId],
    files: [file],
  };
  item.recordEdits = {
    canUpdateDefendantContact: false,
    canCorrectAcceptance: false,
    defendantContacts: [],
    acceptanceCorrections: [],
    executionMailings: [
      {
        mailingId: uid(2),
        mailingRevision: 2,
        canEdit: true,
        original: mailed,
        effective: mailed,
        history: [],
      },
    ],
    executionFilings: [
      {
        filingId: uid(3),
        filingRevision: 3,
        canEdit: true,
        original: filed,
        effective: filed,
        history: [],
      },
    ],
    executionFinishes: [
      {
        finishId: uid(4),
        finishRevision: 4,
        canEdit: true,
        original: finished,
        effective: finished,
        history: [],
      },
    ],
    hearings: [
      {
        arrangementId: uid(5),
        trialRoundId: uid(9),
        hearingRevision: 5,
        canEdit: true,
        original: hearing,
        effective: hearing,
        history: [],
      },
    ],
    judgments: [
      {
        judgmentId: uid(6),
        trialRoundId: uid(9),
        judgmentRevision: 6,
        canEdit: true,
        original: judgment,
        effective: judgment,
        history: [],
      },
    ],
    closures: [
      {
        closureId: uid(7),
        closureRevision: 0,
        canEdit: true,
        original: closure,
        effective: closure,
        history: [],
      },
    ],
  };
  item.closure = {
    id: uid(7),
    finishId: uid(4),
    current: {
      id: uid(8),
      kind: 'REGISTER',
      priorVersionId: null,
      finishId: uid(4),
      fromVersion: 40,
      toVersion: 41,
      ...closure,
      correctionReason: null,
      recordedAt: '2026-10-06T00:00:00Z',
      recordedByUserId: uid(10),
    },
    history: [],
  };
  item.secondInstance.rounds = [
    { id: uid(9), sequence: 1, sourceResultId: null, revokedAt: null },
  ];
  item.recordEdits.executionMailings![0]!.mailingRevision = 0;
  item.recordEdits.executionFilings![0]!.filingRevision = 0;
  item.recordEdits.executionFinishes![0]!.finishRevision = 0;
  item.recordEdits.hearings![0]!.hearingRevision = 0;
  item.recordEdits.judgments![0]!.judgmentRevision = 0;
  item.executionMailing = {
    id: uid(2),
    confirmationId: null,
    mailedAt: mailed.mailedAt,
    recordedAt: '2026-10-01T00:00:00Z',
    files: mailed.files,
  };
  item.executionFiling = {
    id: uid(3),
    mailingId: uid(2),
    submittedAt: filed.submittedAt,
    recordedAt: '2026-10-02T00:00:00Z',
    files: filed.files,
  };
  item.executionFinish = {
    id: uid(4),
    filingId: uid(3),
    finishedAt: finished.finishedAt,
    reason: finished.reason,
    basisNote: finished.basisNote,
    recordedAt: '2026-10-03T00:00:00Z',
    files: finished.files,
  };
  const arrangement = {
    id: uid(5),
    trialRoundId: uid(9),
    hearingAt: hearing.hearingAt,
    source: 'SCHEDULE' as const,
    recordedAt: '2026-10-04T00:00:00Z',
  };
  item.hearing.currentArrangement = arrangement;
  item.hearing.arrangements = [arrangement];
  const judgmentFact = {
    id: uid(6),
    trialRoundId: uid(9),
    kind: 'REGISTER' as const,
    priorFactId: null,
    judgmentReceivedAt: judgment.judgmentReceivedAt,
    judgmentAmountState: judgment.judgmentAmountState,
    judgmentAmount: judgment.judgmentAmount,
    paidLitigationFeeState: judgment.paidLitigationFeeState,
    paidLitigationFee: judgment.paidLitigationFee,
    fromVersion: 35,
    toVersion: 36,
    recordedAt: '2026-10-05T00:00:00Z',
    files: judgment.files,
  };
  item.judgment.current = judgmentFact;
  item.judgment.history = [judgmentFact];
  item.closure.history = [item.closure.current];
  return item;
}
const sourceLead = {
  id: 'lead-1',
  businessNo: 'LD-20260921-001',
  customerId: 'customer-1',
  rightsHolderId: 'holder-1',
  displayNames: {
    customerName: '客户甲',
    rightsHolderName: '主体甲',
    responsibleUserName: '运营甲',
  },
  status: 'WAITING_PUSH',
  caseType: 'CIVIL',
  infringementTypes: ['TRADEMARK'],
  source: 'ONLINE',
  platform: 'TAOBAO',
  foundAt: '2026-09-21T04:00:00Z',
  shopName: '测试店铺',
  shopExternalId: null,
  needDisclose: true,
  remark: '备注',
  products: [
    {
      id: 'p',
      position: 1,
      title: '商品甲',
      url: null,
      quantity: 2,
      unitPrice: '3.00',
      commentCount: 0,
      estimatedAmount: '6.00',
    },
  ],
  leadScreenshotContentVersionIds: ['version-1'],
  version: 1,
  pushedAt: null,
  pushedByUserId: null,
  pushedByDisplayName: null,
  reviewDecision: null,
  createdAt: '2026-09-21T04:00:00Z',
  updatedAt: '2026-09-21T04:00:00Z',
  capabilities: {
    edit: true,
    push: true,
    withdrawApply: false,
    evidenceDecide: false,
    transferToNotary: false,
    createEvidenceBatch: false,
  },
  notaryMatters: [],
  pendingWithdrawalApplication: null,
  evidenceDecision: null,
  history: [],
  departmentId: 'd',
  responsibleUserId: 'u',
  teamId: null,
  creationChannel: 'MANUAL',
  externalSourceRef: null,
} satisfies LeadDetail;
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}
const wrappers: VueWrapper[] = [];
async function render(
  item = structuredClone(baseItem),
  path = '/cases/case-1',
  realDrawer = false,
) {
  api.getCase.mockResolvedValue(item);
  const pinia = createPinia();
  setActivePinia(pinia);
  const auth = useAuthStore(pinia);
  auth.session = {
    principalType: 'INTERNAL',
    user: { id: 'operator-1', username: 'actor', displayName: '办理人' },
    department: { id: 'department-1', name: '知产部' },
    departments: [],
    customer: null,
    notaryOffice: null,
    authorizationRevision: 1,
    expiresAt: '2026-10-15T00:00:00Z',
    csrfToken: 'csrf',
  };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/cases', component: { template: '<div />' } },
      { path: '/cases/:id', component: CaseDetailPage },
      { path: '/leads/:id/edit', component: { template: '<div />' } },
    ],
  });
  await router.push(path);
  await router.isReady();
  const wrapper = mount(CaseDetailPage, {
    attachTo: document.body,
    global: {
      plugins: [pinia, router],
      stubs: realDrawer
        ? {}
        : {
            ElDrawer: {
              props: ['modelValue'],
              template:
                '<div v-show="modelValue" role="dialog" class="case-workspace-editors"><slot /></div>',
            },
          },
    },
  });
  wrappers.push(wrapper);
  await flushPromises();
  return { wrapper, router, auth };
}
async function renderSpa(item: CaseDetail, realDrawer = false) {
  api.getCase.mockResolvedValue(item);
  const pinia = createPinia();
  setActivePinia(pinia);
  const auth = useAuthStore(pinia);
  auth.session = {
    principalType: 'INTERNAL',
    user: { id: 'operator-1', username: 'actor', displayName: 'Operator' },
    department: { id: 'department-1', name: 'Legal' },
    departments: [],
    customer: null,
    notaryOffice: null,
    authorizationRevision: 1,
    expiresAt: '2026-10-15T00:00:00Z',
    csrfToken: 'csrf',
  };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/cases',
        component: { template: '<div data-test="case-list-route" />' },
      },
      {
        path: '/calendar',
        component: { template: '<div data-test="calendar-route" />' },
      },
      {
        path: '/cases/:id',
        component: CaseDetailPage,
        props: true,
        meta: { caseWorkspace: true },
      },
    ],
  });
  await router.push('/cases/case-1');
  await router.isReady();
  const wrapper = mount(App, {
    attachTo: document.body,
    global: {
      plugins: [pinia, router],
      stubs: realDrawer
        ? {
            AppShell: { template: '<main><slot /></main>' },
          }
        : {
            AppShell: { template: '<main><slot /></main>' },
            ElDrawer: {
              props: ['modelValue'],
              template:
                '<div v-show="modelValue" role="dialog" class="case-workspace-editors"><slot /></div>',
            },
          },
    },
  });
  wrappers.push(wrapper);
  await flushPromises();
  return { wrapper, router, auth };
}
async function renderListWorkflow(
  item: CaseDetail,
  action: 'acceptance' | 'hearing',
) {
  const context = createListWorkflowContext(async () => item);
  await context.sync({
    recordId: item.id,
    actorKey: 'INTERNAL:operator-1:department-1:1',
    actionKey: action,
    title: action,
  });
  const session = context.state.value.session;
  if (!session) throw new Error('Expected a ready list workflow session');
  const wrapper = mount(CaseListWorkflowPanel, {
    attachTo: document.body,
    props: { item, action, session, requestState: 'idle' },
  });
  wrappers.push(wrapper);
  await flushPromises();
  return wrapper;
}
async function tab(wrapper: VueWrapper, key: string) {
  await wrapper.get(`[data-workspace-tab="${key}"]`).trigger('click');
  await flushPromises();
}

describe('UXQ-01-C list action intents', () => {
  it.each([null, '2026-10-20'])(
    'submits the real acceptance form through the list adapter with payment due %s',
    async (dueAt) => {
      const item = structuredClone(baseItem);
      item.stage = 'WAITING_FORMAL_ACCEPTANCE';
      item.canRegisterAcceptance = true;
      item.filingSubmission = {
        court: { id: 'court-1', name: 'Court' },
        submittedAt: '2026-10-03',
        recordedAt: '2026-10-03T03:00:00Z',
        recordedByUserId: 'user-1',
        mediationNo: null,
        claimAmount: null,
        evidenceFiles: [],
        screenshotFiles: [],
      };
      api.registerCaseAcceptance.mockResolvedValueOnce({});
      const wrapper = await renderListWorkflow(item, 'acceptance');
      await wrapper
        .get('[data-test="acceptance-accepted-at"]')
        .setValue('2026-10-05');
      await wrapper
        .get('[data-test="acceptance-court-case-no"]')
        .setValue('Court-1');
      if (dueAt)
        await wrapper
          .get(
            '[data-test="case-acceptance-panel"] input[type="date"]:not([data-test])',
          )
          .setValue(dueAt);
      await wrapper.get('[data-test="acceptance-register"]').trigger('click');
      await flushPromises();
      expect(api.registerCaseAcceptance).toHaveBeenCalledWith(
        item.id,
        expect.objectContaining({
          expectedVersion: item.version,
          paymentDueAt: dueAt,
          acceptedAt: '2026-10-05',
          courtCaseNo: 'Court-1',
        }),
      );
    },
  );

  it.each([
    [
      'schedule',
      'WAITING_HEARING',
      'canScheduleHearing',
      'hearing-save',
      '第一法庭',
      '张法官',
    ],
    [
      'schedule',
      'WAITING_HEARING',
      'canScheduleHearing',
      'hearing-save',
      '',
      '',
    ],
    [
      'correct',
      'WAITING_JUDGMENT',
      'canCorrectHearing',
      'hearing-correct',
      '第一法庭',
      '张法官',
    ],
    [
      'correct',
      'WAITING_JUDGMENT',
      'canCorrectHearing',
      'hearing-correct',
      '',
      '',
    ],
  ] as const)(
    'submits the real %s hearing form with place %s and judge %s through the list adapter',
    async (kind, stage, capability, button, place, judge) => {
      const item = structuredClone(baseItem);
      item.stage = stage;
      item[capability] = true;
      item.acceptance = {
        id: 'acceptance-1',
        trialRoundId: 'round-1',
        acceptedAt: '2026-10-05',
        courtCaseNo: 'Court-1',
        court: null,
        recordedAt: '2026-10-05T01:00:00Z',
        recordedByUserId: 'user-1',
        files: [],
      };
      api.scheduleCaseHearing.mockResolvedValueOnce({});
      api.correctCaseHearing.mockResolvedValueOnce({});
      const wrapper = await renderListWorkflow(item, 'hearing');
      const form = wrapper.get(
        kind === 'schedule'
          ? '[data-test="hearing-schedule-form"]'
          : '[data-test="hearing-correction-form"]',
      );
      if (place) await form.get('input[maxlength="500"]').setValue(place);
      if (judge) await form.get('input[maxlength="200"]').setValue(judge);
      await form.get('[data-test="hearing-date"]').setValue('2026-10-06');
      if (kind === 'correct')
        await form
          .get('[data-test="hearing-correction-reason"]')
          .setValue('核对法院通知');
      await form.get(`[data-test="${button}"]`).trigger('click');
      await flushPromises();
      if (kind === 'schedule')
        expect(api.scheduleCaseHearing).toHaveBeenCalledWith(
          item.id,
          expect.objectContaining({
            hearingAt: '2026-10-06',
            hearingPlace: place || null,
            judgeName: judge || null,
          }),
        );
      else
        expect(api.correctCaseHearing).toHaveBeenCalledWith(
          item.id,
          expect.objectContaining({
            hearingAt: '2026-10-06',
            hearingPlace: place || null,
            judgeName: judge || null,
            reason: '核对法院通知',
          }),
        );
    },
  );

  it('accepts legacy omitted optional fields and rejects unknown list-request fields', () => {
    const envelope = {
      version: 1,
      actor: 'actor',
      caseId: 'case-1',
      action: 'acceptance',
      command: {
        kind: 'acceptance',
        input: {
          expectedVersion: 7,
          idempotencyKey: 'key',
          acceptedAt: '2026-10-05',
          courtCaseNo: 'Court-1',
        },
      },
    };
    expect(decodeCaseListRequest(envelope)).not.toBeNull();
    expect(
      decodeCaseListRequest({
        ...envelope,
        command: {
          ...envelope.command,
          input: { ...envelope.command.input, unknown: 'x' },
        },
      }),
    ).toBeNull();
    const hearing = {
      ...envelope,
      action: 'hearing',
      command: {
        kind: 'hearing',
        input: { expectedVersion: 7, idempotencyKey: 'key', hearingAt: null },
      },
    };
    expect(decodeCaseListRequest(hearing)).not.toBeNull();
    expect(
      decodeCaseListRequest({
        ...hearing,
        command: {
          ...hearing.command,
          input: { ...hearing.command.input, unknown: 'x' },
        },
      }),
    ).toBeNull();
  });
  it('returns to the same active case filters without legacy and detail-only query keys', async () => {
    const listQuery = {
      view: 'department',
      stage: 'WAITING_JUDGMENT',
      page: '3',
      q: 'CA-1',
      caseType: 'CIVIL',
      shopName: '旧店铺',
    };
    const query = new URLSearchParams({
      ...listQuery,
      sortBy: 'businessNo',
      shopName: '旧店铺',
      tab: 'files',
      unrelated: 'drop',
    });
    const { wrapper } = await render(
      structuredClone(baseItem),
      `/cases/case-1?${query}`,
    );
    const href = wrapper.get('a[href^="/cases?"]').attributes('href');
    if (href === undefined) {
      throw new Error('Expected case list return link to have an href');
    }
    const back = new URL(href, 'http://localhost');
    expect(Object.fromEntries(back.searchParams)).toEqual(listQuery);
  });

  it('waits for a fresh case version, opens one existing form and consumes only the intent', async () => {
    const current = { ...structuredClone(baseItem), canRegisterJudgment: true };
    const { wrapper, router } = await render(current);
    const next = deferred<CaseDetail>();
    api.getCase.mockReturnValueOnce(next.promise);
    await router.push(
      '/cases/case-1?view=department&stage=WAITING_JUDGMENT&page=3&action=register-judgment',
    );
    await flushPromises();
    expect(wrapper.find('[data-test="case-judgment-panel"]').exists()).toBe(
      false,
    );
    next.resolve({ ...current, version: 8 });
    await flushPromises();
    expect(wrapper.get('[data-test="case-judgment-panel"]').isVisible()).toBe(
      true,
    );
    expect(
      wrapper.getComponent({ name: 'CaseJudgmentPanel' }).props('item').version,
    ).toBe(8);
    expect(router.currentRoute.value.query).toEqual({
      view: 'department',
      stage: 'WAITING_JUDGMENT',
      page: '3',
    });
    expect(wrapper.get('a[href^="/cases?"]').attributes('href')).toBe(
      '/cases?view=department&stage=WAITING_JUDGMENT&page=3',
    );
    expect(api.submitComplaint).not.toHaveBeenCalled();
    expect(api.matchCase).not.toHaveBeenCalled();
    wrapper.getComponent(ElDrawer).vm.$emit('update:modelValue', false);
    await flushPromises();
    expect(wrapper.get('[role="dialog"]').isVisible()).toBe(false);
    await router.push({
      query: {
        ...router.currentRoute.value.query,
        action: 'register-judgment',
      },
    });
    await flushPromises();
    expect(wrapper.get('[data-test="case-judgment-panel"]').isVisible()).toBe(
      true,
    );
    expect(wrapper.findAll('[data-test="case-judgment-panel"]')).toHaveLength(
      1,
    );
  });

  it.each([
    'jump-stage',
    'toString',
    '',
    'register-judgment&action=correct-judgment',
  ])(
    'consumes invalid intent %s without guessing permission or opening a form',
    async (action) => {
      const { wrapper, router } = await render(
        { ...structuredClone(baseItem), canRegisterJudgment: true },
        `/cases/case-1?view=department&page=2&action=${action}`,
      );
      expect(router.currentRoute.value.query).toEqual({
        view: 'department',
        page: '2',
      });
      expect(wrapper.get('[data-test="case-action-notice"]').text()).toContain(
        '入口已失效',
      );
      expect(
        wrapper.get('[data-test="case-action-notice"]').text(),
      ).not.toMatch(/无权|权限/);
      expect(wrapper.find('[data-test="case-judgment-panel"]').exists()).toBe(
        false,
      );
    },
  );

  it('does not replace a lost registration intent with a correction or another available action', async () => {
    const { wrapper, router } = await render({
      ...structuredClone(baseItem),
      canRegisterJudgment: true,
    });
    api.getCase.mockResolvedValueOnce({
      ...structuredClone(baseItem),
      version: 9,
      canChooseJudgmentNextStep: true,
    });
    await router.push('/cases/case-1?action=register-judgment');
    await flushPromises();
    expect(wrapper.get('[data-test="case-action-notice"]').text()).toContain(
      '入口已失效',
    );
    expect(wrapper.find('[data-test="case-judgment-panel"]').exists()).toBe(
      false,
    );
    expect(
      wrapper.find('[data-test="case-judgment-next-step-panel"]').exists(),
    ).toBe(false);
    expect(router.currentRoute.value.query.action).toBeUndefined();
  });

  it('discards a late action response after navigating to another case', async () => {
    const { wrapper, router } = await render(structuredClone(baseItem));
    const old = deferred<CaseDetail>();
    api.getCase.mockReturnValueOnce(old.promise);
    await router.push('/cases/case-1?action=register-judgment');
    await flushPromises();
    api.getCase.mockResolvedValueOnce({
      ...structuredClone(baseItem),
      id: 'case-2',
      businessNo: 'CA-2',
    });
    await router.push('/cases/case-2');
    await flushPromises();
    old.resolve({ ...structuredClone(baseItem), canRegisterJudgment: true });
    await flushPromises();
    expect(wrapper.text()).toContain('CA-2');
    expect(wrapper.find('[data-test="case-judgment-panel"]').exists()).toBe(
      false,
    );
    expect(wrapper.find('[data-test="case-action-notice"]').exists()).toBe(
      false,
    );
  });

  it('revalidates an in-flight intent after identity revision changes and ignores the old grant', async () => {
    const { wrapper, router, auth } = await render(structuredClone(baseItem));
    const old = deferred<CaseDetail>();
    api.getCase.mockReturnValueOnce(old.promise);
    await router.push('/cases/case-1?action=register-judgment');
    await flushPromises();
    api.getCase.mockResolvedValueOnce(structuredClone(baseItem));
    auth.session!.authorizationRevision += 1;
    await flushPromises();
    old.resolve({ ...structuredClone(baseItem), canRegisterJudgment: true });
    await flushPromises();
    expect(wrapper.get('[data-test="case-action-notice"]').text()).toContain(
      '入口已失效',
    );
    expect(wrapper.find('[data-test="case-judgment-panel"]').exists()).toBe(
      false,
    );
    expect(router.currentRoute.value.query.action).toBeUndefined();
  });

  it('consumes an unverifiable intent so a manual reload does not later open it', async () => {
    const { wrapper, router } = await render(structuredClone(baseItem));
    api.getCase.mockRejectedValueOnce(
      new ApiError('unavailable', 0, 'NETWORK_ERROR'),
    );
    await router.push('/cases/case-1?action=register-judgment');
    await flushPromises();
    expect(router.currentRoute.value.query.action).toBeUndefined();
    expect(wrapper.get('[data-test="case-action-notice"]').text()).toContain(
      '无法核验',
    );
    api.getCase.mockResolvedValueOnce({
      ...structuredClone(baseItem),
      canRegisterJudgment: true,
    });
    await clickMoreAction(wrapper, 'case-refresh');
    await flushPromises();
    expect(wrapper.find('[data-test="case-judgment-panel"]').exists()).toBe(
      false,
    );
  });
});

it.each([
  [
    'case-info',
    'defendant-contact-update',
    'case-defendant-contact-panel',
    'defendant-contact-cancel',
  ],
  [
    'first-instance',
    'acceptance-correction',
    'case-acceptance-correction-panel',
    'acceptance-correction-cancel',
  ],
])(
  'closes the edit drawer when cancelling %s record edits',
  async (section, command, panel, cancel) => {
    const item = structuredClone(baseItem);
    const defendantId = '10000000-0000-4000-8000-000000000001';
    const acceptanceId = '20000000-0000-4000-8000-000000000001';
    const roundId = '30000000-0000-4000-8000-000000000001';
    item.defendants = [
      {
        id: defendantId,
        kind: 'PERSON',
        name: 'Defendant',
        idNo: null,
        phone: '100',
        address: 'Address',
        legalRepresentative: null,
      },
    ];
    item.acceptances = [
      {
        id: acceptanceId,
        trialRoundId: roundId,
        acceptedAt: '2026-10-01',
        courtCaseNo: 'Case no',
        court: null,
        files: [],
        recordedAt: '2026-10-01T00:00:00Z',
        recordedByUserId: 'operator-1',
      },
    ];
    item.acceptance = item.acceptances[0]!;
    item.recordEdits = {
      canUpdateDefendantContact: true,
      canCorrectAcceptance: true,
      defendantContacts: [{ defendantId, contactRevision: 0, history: [] }],
      acceptanceCorrections: [
        {
          acceptanceId,
          trialRoundId: roundId,
          acceptanceRevision: 0,
          originalAcceptedAt: '2026-10-01',
          originalCourtCaseNo: 'Case no',
          history: [],
        },
      ],
    };
    const { wrapper } = await render(item);

    await wrapper
      .get(`[data-section="${section}"] .case-workspace-section__edit`)
      .trigger('click');
    await flushPromises();
    const inline = wrapper.find(`[data-test="${section}-inline-editor"]`);
    if (inline.exists()) {
      expect(inline.find(`[data-test="${panel}"]`).exists()).toBe(true);
      const cancelTest = section === 'case-info' ? 'case-info-cancel' : cancel;
      await inline.get(`[data-test="${cancelTest}"]`).trigger('click');
      await flushPromises();
      expect(
        wrapper.find(`[data-test="${section}-inline-editor"]`).exists(),
      ).toBe(false);
      return;
    }
    await wrapper.get('[data-test="workspace-command"]').setValue(command);
    await flushPromises();
    expect(wrapper.find(`[data-test="${panel}"]`).exists()).toBe(true);
    const drawer = wrapper.get('.case-workspace-editors');
    expect(drawer.isVisible()).toBe(true);
    await wrapper.get(`[data-test="${cancel}"]`).trigger('click');
    await flushPromises();
    const editedPanel =
      panel === 'case-defendant-contact-panel'
        ? wrapper.getComponent(CaseDefendantContactPanel)
        : wrapper.getComponent(CaseAcceptanceCorrectionPanel);
    expect(editedPanel.emitted('cancel')).toHaveLength(1);
    expect(wrapper.getComponent(ElDrawer).props('modelValue')).toBe(false);
  },
);

beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
  api.getLitigationRefundWorkspace.mockImplementation(
    async (caseId: string): Promise<RefundWorkspace> => ({
      caseId,
      inventoryVersionId: null,
      canRecord: false,
      canFollow: false,
      sources: [],
      items: [],
    }),
  );
  api.getLead.mockRejectedValue(new ApiError('来源无权', 403, 'FORBIDDEN'));
  routineApi.getCaseRoutineProfile.mockRejectedValue(
    new ApiError('资料无权', 403, 'FORBIDDEN'),
  );
  api.listOwnerMaterials.mockResolvedValue({ items: [], total: 0 });
  api.listCaseFileCatalog.mockImplementation(() => new Promise(() => {}));
  api.downloadMaterialVersion.mockResolvedValue(undefined);
  api.listLawyerMatchCandidates.mockResolvedValue([]);
  api.caseAcceptanceDraft.mockResolvedValue({
    version: baseItem.version,
    draft: null,
  });
  api.listFilingCourts.mockResolvedValue([]);
  api.getSettlementContext.mockResolvedValue({
    read: false,
    termsUpdate: false,
    launch: false,
    billCreate: false,
    billCancel: false,
    feeRead: false,
    feeCreate: false,
    feeUpdate: false,
    feeLaunch: false,
    feeDelete: false,
  });
});
afterEach(() => {
  for (const wrapper of wrappers.splice(0)) wrapper.unmount();
  document.body.innerHTML = '';
});

describe('UI002 real case workspace host', () => {
  it.skip.each([
    ['execution-mailing', 'execution', 'record-execution-mailing'],
    ['execution-filing', 'execution', 'record-execution-filing'],
    ['execution-finish', 'execution', 'record-execution-finish'],
    ['hearing', 'first-instance', 'record-hearing-first'],
    ['judgment', 'judgment', 'record-judgment'],
    ['closure', 'closure-info', 'record-closure'],
  ] as const)(
    'clicks the real %s editor, saves its exact API and verifies only that date after fresh reads',
    async (kind, section, command) => {
      const item = recordFixture();
      const before = structuredClone(item);
      const fresh = structuredClone(item);
      const value = '2026-10-07';
      const metadata = {
        id: uid(100),
        priorCorrectionId: null,
        fromRevision: 0,
        toRevision: 1,
        correctionReason: '核对登记日期',
        recordedAt: '2026-10-15T00:00:00Z',
        recordedByUserId: uid(10),
      };
      const receipt = {
        caseId: item.id,
        correctionId: metadata.id,
        recordedAt: metadata.recordedAt,
      };
      let mock: typeof api.correctCaseHearingRecord;
      switch (kind) {
        case 'execution-mailing': {
          const edit = fresh.recordEdits!.executionMailings![0]!;
          edit.effective = { ...edit.effective, mailedAt: value };
          edit.history = [{ ...edit.effective, ...metadata }];
          edit.mailingRevision = 1;
          fresh.executionMailing!.mailedAt = value;
          mock = api.correctCaseExecutionMailingRecord;
          mock.mockResolvedValue({
            ...receipt,
            mailingId: uid(2),
            mailingRevision: 1,
            mailedAt: value,
          });
          break;
        }
        case 'execution-filing': {
          const edit = fresh.recordEdits!.executionFilings![0]!;
          edit.effective = { ...edit.effective, submittedAt: value };
          edit.history = [{ ...edit.effective, ...metadata }];
          edit.filingRevision = 1;
          fresh.executionFiling!.submittedAt = value;
          mock = api.correctCaseExecutionFilingRecord;
          mock.mockResolvedValue({
            ...receipt,
            filingId: uid(3),
            filingRevision: 1,
            submittedAt: value,
          });
          break;
        }
        case 'execution-finish': {
          const edit = fresh.recordEdits!.executionFinishes![0]!;
          edit.effective = { ...edit.effective, finishedAt: value };
          edit.history = [{ ...edit.effective, ...metadata }];
          edit.finishRevision = 1;
          fresh.executionFinish!.finishedAt = value;
          mock = api.correctCaseExecutionFinishRecord;
          mock.mockResolvedValue({
            ...receipt,
            finishId: uid(4),
            finishRevision: 1,
            finishedAt: value,
          });
          break;
        }
        case 'hearing': {
          const edit = fresh.recordEdits!.hearings![0]!;
          edit.effective = { hearingAt: value };
          edit.history = [{ ...edit.effective, ...metadata }];
          edit.hearingRevision = 1;
          fresh.hearing.currentArrangement = {
            ...fresh.hearing.currentArrangement!,
            hearingAt: value,
          };
          mock = api.correctCaseHearingRecord;
          mock.mockResolvedValue({
            ...receipt,
            arrangementId: uid(5),
            trialRoundId: uid(9),
            hearingRevision: 1,
            hearingAt: value,
          });
          break;
        }
        case 'judgment': {
          const edit = fresh.recordEdits!.judgments![0]!;
          edit.effective = { ...edit.effective, judgmentReceivedAt: value };
          edit.history = [{ ...edit.effective, ...metadata }];
          edit.judgmentRevision = 1;
          fresh.judgment.current = {
            ...fresh.judgment.current!,
            judgmentReceivedAt: value,
          };
          mock = api.correctCaseJudgmentRecord;
          mock.mockResolvedValue({
            ...receipt,
            judgmentId: uid(6),
            trialRoundId: uid(9),
            judgmentRevision: 1,
            judgmentReceivedAt: value,
          });
          break;
        }
        case 'closure': {
          const edit = fresh.recordEdits!.closures![0]!;
          edit.effective = { ...edit.effective, closeAt: value };
          edit.history = [{ ...edit.effective, ...metadata }];
          edit.closureRevision = 1;
          fresh.closure!.current = {
            ...fresh.closure!.current,
            closeAt: value,
          };
          mock = api.correctCaseClosureRecord;
          mock.mockResolvedValue({
            ...receipt,
            closureId: uid(7),
            closureRevision: 1,
            closeAt: value,
          });
          break;
        }
      }
      const { wrapper } = await render(item, `/cases/${item.id}`);
      const reads = api.getCase.mock.calls.length;
      const inlineHost = () =>
        wrapper.find(`[data-test="${section}-inline-editor"]`);
      const openEditor = async () => {
        await wrapper
          .get(`[data-section="${section}"] .case-workspace-section__edit`)
          .trigger('click');
        await flushPromises();
        const host = inlineHost();
        if (host.exists()) {
          const tab = host.find(`[data-test="inline-tab-${command}"]`);
          if (tab.exists()) await tab.trigger('click');
          await flushPromises();
          return;
        }
        await wrapper.get('[data-test="workspace-command"]').setValue(command);
        await flushPromises();
      };
      const panelOf = () =>
        inlineHost().exists()
          ? inlineHost().getComponent(CaseSectionRecordCorrectionPanel)
          : wrapper.getComponent(CaseSectionRecordCorrectionPanel);
      await openEditor();
      let panel = panelOf();
      expect(panel.props('kind')).toBe(kind);
      expect(panel.isVisible()).toBe(true);
      await panel.get('[data-test="section-record-date"]').setValue(value);
      await panel
        .get('[data-test="section-record-reason"]')
        .setValue('取消不写入');
      await panel.get('[data-test="section-record-cancel"]').trigger('click');
      await flushPromises();
      expect(mock).not.toHaveBeenCalled();
      expect(api.getCase).toHaveBeenCalledTimes(reads);
      await openEditor();
      panel = panelOf();
      await panel.get('[data-test="section-record-date"]').setValue(value);
      await panel
        .get('[data-test="section-record-reason"]')
        .setValue(metadata.correctionReason);
      api.getCase.mockResolvedValue(fresh);
      await panel.get('form').trigger('submit');
      await flushPromises();
      expect(mock).toHaveBeenCalledTimes(1);
      expect(mock.mock.calls[0]![0]).toBe(item.id);
      expect(mock.mock.calls[0]![1]).not.toHaveProperty('expectedVersion');
      expect(mock.mock.calls[0]![2]).toEqual({
        signal: expect.any(AbortSignal),
      });
      expect(api.getCase).toHaveBeenCalledTimes(reads + 1);
      expect(wrapper.getComponent(CaseDetailsSections).props('item')).toEqual(
        fresh,
      );
      expect(fresh.stage).toBe(before.stage);
      expect(fresh.version).toBe(before.version);
      expect(fresh.hearing.arrangements).toEqual(before.hearing.arrangements);
      expect(fresh.judgment.history).toEqual(before.judgment.history);
      expect(fresh.closure!.history).toEqual(before.closure!.history);
      for (const other of [
        'executionMailings',
        'executionFilings',
        'executionFinishes',
        'hearings',
        'judgments',
        'closures',
      ] as const) {
        const own = {
          'execution-mailing': 'executionMailings',
          'execution-filing': 'executionFilings',
          'execution-finish': 'executionFinishes',
          hearing: 'hearings',
          judgment: 'judgments',
          closure: 'closures',
        }[kind];
        if (other !== own)
          expect(fresh.recordEdits![other]).toEqual(before.recordEdits![other]);
      }
      wrapper
        .get(`[data-section="${section}"] .case-workspace-extra-groups`)
        .element.setAttribute('open', '');
      const groups = wrapper
        .get(`[data-section="${section}"]`)
        .findAll('.case-workspace-group');
      const index = groups.findIndex((group) => group.text().includes(value));
      expect(index).toBeGreaterThanOrEqual(0);
      const buttons = wrapper
        .get(`[data-section="${section}"]`)
        .findAll('.case-workspace-group-nav button');
      if (buttons[index]) await buttons[index]!.trigger('click');
      expect(groups[index]!.isVisible()).toBe(true);
      await clickMoreAction(wrapper, 'case-refresh');
      await flushPromises();
      expect(api.getCase).toHaveBeenCalledTimes(reads + 2);
      expect(
        panel.get('[data-test="section-record-date"]').element,
      ).toHaveProperty('value', value);
      expect(mock).toHaveBeenCalledTimes(1);
      expect(api.scheduleCaseHearing).not.toHaveBeenCalled();
      expect(api.registerCaseAcceptance).not.toHaveBeenCalled();
    },
  );
  it('selects a remanded first-instance hearing in the first-instance column without treating round sequence as second instance', async () => {
    const item = recordFixture();
    const first = item.recordEdits!.hearings![0]!;
    item.recordEdits!.hearings!.push({
      ...structuredClone(first),
      arrangementId: uid(55),
      trialRoundId: uid(99),
      original: { hearingAt: '2026-10-08' },
      effective: { hearingAt: '2026-10-08' },
    });
    item.secondInstance.rounds.push({
      id: uid(99),
      sequence: 2,
      sourceResultId: null,
      revokedAt: null,
    });
    const fresh = structuredClone(item);
    fresh.recordEdits!.hearings![1]!.effective = { hearingAt: '2026-10-09' };
    fresh.recordEdits!.hearings![1]!.hearingRevision = 1;
    api.correctCaseHearingRecord.mockResolvedValue({
      caseId: item.id,
      correctionId: uid(100),
      recordedAt: '2026-10-15T00:00:00Z',
      arrangementId: uid(55),
      trialRoundId: uid(99),
      hearingRevision: 1,
      hearingAt: '2026-10-09',
    });
    const { wrapper } = await render(item, `/cases/${item.id}`);
    await wrapper
      .get('[data-section="first-instance"] .case-workspace-section__edit')
      .trigger('click');
    const panel = wrapper.getComponent(CaseSectionRecordCorrectionPanel);
    await panel.get('[data-test="section-record-target"]').setValue(uid(55));
    expect(wrapper.find('[data-section="second-instance"]').exists()).toBe(
      false,
    );
    expect(
      panel.get('[data-test="section-record-date"]').element,
    ).toHaveProperty('value', '2026-10-08');
    await panel.get('[data-test="section-record-date"]').setValue('2026-10-09');
    await panel
      .get('[data-test="section-record-reason"]')
      .setValue('发回重审登记日期');
    api.getCase.mockResolvedValue(fresh);
    await panel.get('form').trigger('submit');
    await flushPromises();
    expect(api.correctCaseHearingRecord.mock.calls[0]![1]).toMatchObject({
      arrangementId: uid(55),
      trialRoundId: uid(99),
      expectedHearingRevision: 0,
    });
    expect(fresh.recordEdits!.hearings![0]).toEqual(first);
    expect(fresh.stage).toBe(item.stage);
    expect(fresh.version).toBe(item.version);
  });
  it('restores a retained unknown record request through the real detail recovery entry and retries the original closure anchors', async () => {
    const item = recordFixture();
    const first = await render(item, `/cases/${item.id}`);
    api.correctCaseClosureRecord.mockRejectedValueOnce(
      new ApiError('结果未知', 0, 'NETWORK_ERROR'),
    );
    await first.wrapper
      .get('[data-section="closure-info"] .case-workspace-section__edit')
      .trigger('click');
    const panel = first.wrapper.getComponent(CaseSectionRecordCorrectionPanel);
    await panel.get('[data-test="section-record-date"]').setValue('2026-10-07');
    await panel
      .get('[data-test="section-record-reason"]')
      .setValue('  原原因  ');
    await panel.get('form').trigger('submit');
    await flushPromises();
    const body: unknown = structuredClone(
      api.correctCaseClosureRecord.mock.calls[0]![1],
    );
    first.wrapper.unmount();
    const newer = structuredClone(item);
    newer.closure!.current.id = uid(88);
    const second = await render(newer, `/cases/${newer.id}`);
    expect(api.correctCaseClosureRecord).toHaveBeenCalledTimes(1);
    await second.wrapper
      .get('[data-test="recover-record-closure"]')
      .trigger('click');
    const recovered = second.wrapper.getComponent(
      CaseSectionRecordCorrectionPanel,
    );
    expect(
      recovered.get('[data-test="section-record-pending"]').text(),
    ).toContain(uid(8));
    api.correctCaseClosureRecord.mockResolvedValue({
      caseId: item.id,
      correctionId: uid(100),
      recordedAt: '2026-10-15T00:00:00Z',
      closureId: uid(7),
      closureRevision: 1,
      closeAt: '2026-10-07',
    });
    await recovered.get('[data-test="section-record-retry"]').trigger('click');
    await flushPromises();
    expect(api.correctCaseClosureRecord.mock.calls[1]![1]).toEqual(body);
    expect(api.correctCaseClosureRecord).toHaveBeenCalledTimes(2);
  });
  it('opens the real workflow hearing correction for an advanced external WAITING_HEARING root without inventing acceptance', async () => {
    const item: CaseDetail = {
      ...structuredClone(baseItem),
      sourceLead: null,
      sourceNotaryMatter: null,
      certificate: null,
      fees: [],
      origin: {
        kind: 'EXTERNAL_ENTRY',
        entryId: 'entry-1',
        entryKind: 'EXTERNAL_TRANSFER',
        initialStage: 'WAITING_HEARING',
        stageReachedOn: '2026-10-01',
        source: '外部真实接办',
        reason: '真实当前阶段',
        recordedAt: '2026-10-01T00:00:00Z',
        recordedByUserId: 'operator-1',
        known: {
          courtId: null,
          courtCaseNo: null,
          acceptedOn: null,
          secondInstanceAcceptedOn: null,
          platform: null,
          shopName: null,
          shopExternalId: null,
          caseType: null,
          infringementTypes: null,
        },
      },
    };
    item.canCorrectHearing = true;
    const arrangement = {
      id: 'arrangement-1',
      trialRoundId: 'round-1',
      hearingAt: '2026-10-01',
      source: 'SCHEDULE' as const,
      recordedAt: '2026-10-01T00:00:00Z',
    };
    const advance = {
      id: 'advance-1',
      trialRoundId: 'round-1',
      arrangementId: arrangement.id,
      dueAt: '2026-10-01T16:00:00Z',
      executedAt: '2026-10-01T16:00:00Z',
    };
    item.hearing = {
      currentArrangement: arrangement,
      currentAdvance: advance,
      arrangements: [arrangement],
      advances: [advance],
      corrections: [],
    };
    const { wrapper } = await render(item);
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    expect(
      wrapper.getComponent(CaseHearingPanel).props('item').acceptance,
    ).toBeNull();
    expect(wrapper.get('[data-test="hearing-date"]').element).toHaveProperty(
      'value',
      '2026-10-01',
    );
    expect(
      wrapper.get('[data-test="hearing-correct"]').attributes('disabled'),
    ).toBeDefined();
    expect(api.scheduleCaseHearing).not.toHaveBeenCalled();
  });
  it('opens only registered contact fields from case edit while keeping matching separate', async () => {
    const item = structuredClone(baseItem);
    item.stage = 'PENDING_MATCH';
    item.canMatch = true;
    item.defendants = [
      {
        id: 'defendant-1',
        kind: 'PERSON',
        name: '被告',
        idNo: null,
        phone: '100',
        address: '原地址',
        legalRepresentative: null,
      },
    ];
    item.recordEdits = {
      canUpdateDefendantContact: true,
      canCorrectAcceptance: false,
      defendantContacts: [
        { defendantId: 'defendant-1', contactRevision: 0, history: [] },
      ],
      acceptanceCorrections: [],
    };
    const { wrapper } = await render(item);
    await wrapper
      .get('[data-section="case-info"] .case-workspace-section__edit')
      .trigger('click');
    await flushPromises();
    expect(
      wrapper.get('[data-test="edit-field-联系电话"]').element,
    ).toHaveProperty('value', '100');
    expect(wrapper.find('[data-test="case-info-inline-editor"]').exists()).toBe(
      true,
    );
    expect(wrapper.getComponent(ElDrawer).props('modelValue')).toBe(false);
    expect(wrapper.find('[data-test="case-match-form"]').exists()).toBe(false);
    await wrapper
      .get('[data-test="edit-field-户籍地址"]')
      .setValue('取消的地址');
    await wrapper.get('[data-test="case-info-cancel"]').trigger('click');
    expect(api.updateCaseDefendantContact).not.toHaveBeenCalled();
    await wrapper
      .get('[data-section="case-info"] .case-workspace-section__edit')
      .trigger('click');
    expect(
      wrapper.get('[data-test="edit-field-户籍地址"]').element,
    ).toHaveProperty('value', '原地址');
    const fresh = structuredClone(item);
    fresh.defendants[0]!.phone = '200';
    fresh.recordEdits!.defendantContacts[0]!.contactRevision = 1;
    api.updateCaseDefendantContact.mockImplementationOnce(async () => {
      api.getCase.mockResolvedValue(fresh);
    });
    await wrapper.get('[data-test="edit-field-联系电话"]').setValue('200');
    await wrapper.get('[data-test="case-info-save"]').trigger('click');
    await flushPromises();
    expect(api.updateCaseDefendantContact).toHaveBeenCalledWith(
      item.id,
      {
        defendantId: 'defendant-1',
        expectedContactRevision: 0,
        idempotencyKey: expect.any(String),
        phone: '200',
        address: '原地址',
      },
      expect.anything(),
    );
    await clickMoreAction(wrapper, 'case-refresh');
    await flushPromises();
    expect(wrapper.getComponent(CaseDetailsSections).props('item')).toEqual(
      fresh,
    );
    expect(fresh.stage).toBe(item.stage);
    expect(fresh.version).toBe(item.version);
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    expect(wrapper.get('[data-test="case-match-form"]').isVisible()).toBe(true);
    expect(api.matchCase).not.toHaveBeenCalled();
  });

  it('does not substitute first registration, execution processing or audit commands for field editing', async () => {
    const item = structuredClone(baseItem);
    item.stage = 'WAITING_FORMAL_ACCEPTANCE';
    item.canRegisterAcceptance = true;
    item.canMailExecution = true;
    const { wrapper } = await render(item);
    for (const section of ['case-info', 'first-instance', 'timeline']) {
      expect(
        wrapper
          .get(`[data-section="${section}"] .case-workspace-section__edit`)
          .attributes('disabled'),
      ).toBeDefined();
    }
    for (const hiddenSection of [
      'second-instance',
      'judgment',
      'execution',
      'closure-info',
    ]) {
      expect(wrapper.find(`[data-section="${hiddenSection}"]`).exists()).toBe(
        false,
      );
    }
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    expect(wrapper.get('[data-test="case-acceptance-panel"]').isVisible()).toBe(
      true,
    );
    expect(api.registerCaseAcceptance).not.toHaveBeenCalled();
  });
  it('keeps initial second acceptance registration in a separate action and edits only registered roots', async () => {
    const item = structuredClone(baseItem);
    item.recordEdits = {
      canUpdateDefendantContact: false,
      canCorrectAcceptance: false,
      defendantContacts: [],
      acceptanceCorrections: [],
      canSaveSecondInstanceAcceptance: true,
      secondInstanceAcceptances: [
        {
          choiceId: 'choice-1',
          trialRoundId: 'round-1',
          acceptanceRevision: 0,
          acceptedAt: null,
          courtCaseNo: null,
          canEdit: true,
          history: [],
        },
      ],
    };
    const { wrapper } = await render(item);
    expect(wrapper.find('[data-section="second-instance"]').exists()).toBe(
      false,
    );
    await wrapper
      .get('[data-test="workspace-record-registration"]')
      .trigger('click');
    expect(
      wrapper.get('[data-test="second-instance-acceptance-case-no"]').element,
    ).toHaveProperty('value', '');
    await wrapper
      .get('[data-test="second-instance-acceptance-cancel"]')
      .trigger('click');
    expect(api.saveSecondInstanceAcceptance).not.toHaveBeenCalled();
    const fresh = structuredClone(item);
    fresh.recordEdits!.secondInstanceAcceptances![0] = {
      ...fresh.recordEdits!.secondInstanceAcceptances![0]!,
      acceptanceRevision: 1,
      courtCaseNo: '二审原案号',
    };
    api.getCase.mockResolvedValue(fresh);
    await clickMoreAction(wrapper, 'case-refresh');
    await flushPromises();
    await wrapper
      .get('[data-section="second-instance"] .case-workspace-section__edit')
      .trigger('click');
    expect(
      wrapper.get('[data-test="second-instance-acceptance-case-no"]').element,
    ).toHaveProperty('value', '二审原案号');
    expect(
      wrapper
        .get('[data-test="workspace-command"]')
        .findAll('option')
        .map((option) => option.attributes('value')),
    ).toEqual(['second-instance-acceptance']);
  });
  it('edits existing acceptance values, cancels without a call and refreshes only the changed case number', async () => {
    const item = structuredClone(baseItem);
    item.canScheduleHearing = true;
    item.stage = 'WAITING_HEARING';
    item.acceptance = {
      id: 'acceptance-1',
      trialRoundId: 'round-1',
      acceptedAt: '2026-10-01',
      courtCaseNo: '原一审案号',
      court: null,
      files: [],
      recordedAt: '2026-10-01T00:00:00Z',
      recordedByUserId: 'operator-1',
    };
    item.acceptances = [item.acceptance];
    item.recordEdits = {
      canUpdateDefendantContact: false,
      canCorrectAcceptance: true,
      defendantContacts: [],
      acceptanceCorrections: [
        {
          acceptanceId: 'acceptance-1',
          trialRoundId: 'round-1',
          acceptanceRevision: 0,
          originalAcceptedAt: '2026-10-01',
          originalCourtCaseNo: '原一审案号',
          history: [],
        },
      ],
    };
    const { wrapper } = await render(item);
    const edit = wrapper.get(
      '[data-section="first-instance"] .case-workspace-section__edit',
    );
    await edit.trigger('click');
    expect(
      wrapper.find('[data-test="first-instance-inline-editor"]').exists(),
    ).toBe(true);
    expect(
      wrapper.get('[data-test="acceptance-correction-date"]').element,
    ).toHaveProperty('value', item.acceptance.acceptedAt);
    expect(
      wrapper.get('[data-test="acceptance-correction-court-case-no"]').element,
    ).toHaveProperty('value', '原一审案号');
    await wrapper
      .get('[data-test="acceptance-correction-court-case-no"]')
      .setValue('取消的案号');
    await wrapper
      .get('[data-test="acceptance-correction-cancel"]')
      .trigger('click');
    expect(api.correctCaseAcceptance).not.toHaveBeenCalled();
    await edit.trigger('click');
    expect(
      wrapper.get('[data-test="acceptance-correction-court-case-no"]').element,
    ).toHaveProperty('value', '原一审案号');
    const fresh = structuredClone(item);
    fresh.acceptance!.courtCaseNo =
      fresh.acceptances[0]!.courtCaseNo =
      fresh.courtCaseNo =
        '更正一审案号';
    fresh.recordEdits!.acceptanceCorrections[0]!.acceptanceRevision = 1;
    api.correctCaseAcceptance.mockImplementationOnce(async () => {
      api.getCase.mockResolvedValue(fresh);
    });
    await wrapper
      .get('[data-test="acceptance-correction-court-case-no"]')
      .setValue('更正一审案号');
    await wrapper
      .get('[data-test="acceptance-correction-reason"]')
      .setValue('核对受理通知');
    await wrapper
      .get('[data-test="acceptance-correction-save"]')
      .trigger('click');
    await flushPromises();
    expect(api.correctCaseAcceptance).toHaveBeenCalledWith(
      item.id,
      expect.objectContaining({
        acceptanceId: 'acceptance-1',
        expectedAcceptanceRevision: 0,
        acceptedAt: '2026-10-01',
        courtCaseNo: '更正一审案号',
        reason: '核对受理通知',
      }),
      expect.any(Object),
    );
    await clickMoreAction(wrapper, 'case-refresh');
    await flushPromises();
    expect(wrapper.getComponent(CaseDetailsSections).props('item')).toEqual(
      fresh,
    );
    expect(fresh.stage).toBe(item.stage);
    expect(fresh.version).toBe(item.version);
    expect(api.scheduleCaseHearing).not.toHaveBeenCalled();
  });
  it('opens upload-only mode for a direct execution-confirmation entry', async () => {
    api.uploadMaterialFile.mockResolvedValue({});
    const item: CaseDetail & { canUploadDirectExecutionMaterials: boolean } = {
      ...structuredClone(baseItem),
      stage: 'WAITING_EXECUTION_CONFIRMATION',
      sourceLead: null,
      sourceNotaryMatter: null,
      certificate: null,
      fees: [],
      canSubmitExecution: false,
      canUploadDirectExecutionMaterials: true,
      canConfirmExecution: true,
      origin: {
        kind: 'EXTERNAL_ENTRY',
        entryId: 'entry-1',
        entryKind: 'EXTERNAL_TRANSFER',
        initialStage: 'WAITING_EXECUTION_CONFIRMATION',
        stageReachedOn: '2026-10-01',
        source: 'Partner firm',
        reason: 'Existing enforcement matter',
        recordedAt: '2026-10-01T00:00:00.000Z',
        recordedByUserId: 'operator-1',
        known: {
          courtId: null,
          courtCaseNo: null,
          acceptedOn: null,
          secondInstanceAcceptedOn: null,
          platform: null,
          shopName: null,
          shopExternalId: null,
          caseType: null,
          infringementTypes: null,
        },
      },
    };
    const { wrapper } = await render(item);

    expect(
      wrapper.find('[data-test="workspace-primary-action"]').exists(),
    ).toBe(true);
    await tab(wrapper, 'files');
    expect(wrapper.find('[data-test="open-upload"]').exists()).toBe(false);
    await clickMoreAction(wrapper, 'more-action-execution-upload');

    expect(
      wrapper.find('[data-test="execution-material-upload-only"]').exists(),
    ).toBe(true);
    expect(wrapper.find('[data-test="submit-execution"]').exists()).toBe(false);
    const readsBeforeUpload = api.getCase.mock.calls.length;
    const input = wrapper.get('[data-test="execution-material-upload-only"]');
    Object.defineProperty(input.element, 'files', {
      configurable: true,
      value: [new File(['pdf'], 'execution.pdf', { type: 'application/pdf' })],
    });
    await input.trigger('change');
    await flushPromises();

    expect(api.uploadMaterialFile).toHaveBeenCalledTimes(1);
    expect(api.getCase.mock.calls.length).toBeGreaterThan(readsBeforeUpload);
    expect(wrapper.find('[data-test="submit-execution"]').exists()).toBe(false);
  });

  it('does not offer an empty prior matching editor after a confirmed POST and SPA return', async () => {
    const item = structuredClone(baseItem);
    item.stage = 'PENDING_MATCH';
    item.canMatch = true;
    item.defendants = [
      {
        id: 'defendant-1',
        kind: 'PERSON',
        name: 'Defendant',
        idNo: null,
        phone: null,
        address: null,
        legalRepresentative: null,
      },
    ];
    api.listLawyerMatchCandidates.mockResolvedValue([
      {
        lawyerAccountId: 'account-1',
        lawyerProfileId: 'profile-1',
        displayName: 'Lawyer',
        username: 'lawyer',
      },
    ]);
    api.matchCase.mockResolvedValue(undefined);
    const { wrapper, router } = await renderSpa(item);
    const ahead = {
      ...item,
      stage: 'WAITING_COMPLAINT' as const,
      version: 8,
      canMatch: false,
      matchedAt: '2026-10-14T01:00:00Z',
      matchedOn: '',
    };
    api.getCase.mockImplementation(async () => ({
      ...ahead,
      matchedOn: api.matchCase.mock.calls[0]?.[1].matchedOn ?? '',
    }));
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    await flushPromises();
    const firstLawyer = wrapper
      .get('[data-test="case-match-form"]')
      .find('select');
    (firstLawyer.element as HTMLSelectElement).selectedIndex = 1;
    await firstLawyer.trigger('change');
    await wrapper
      .get('[data-test="case-match-form"]')
      .findAll('button')
      .find((button) => button.text().includes('匹配律师'))!
      .trigger('click');
    await flushPromises();
    expect(api.matchCase).toHaveBeenCalledTimes(1);
    expect(
      wrapper
        .find('[data-test="workspace-prior-editor"][data-command="match"]')
        .exists(),
    ).toBe(false);
    await router.push('/calendar');
    await router.push('/cases/case-1');
    await flushPromises();
    expect(
      wrapper
        .find('[data-test="workspace-prior-editor"][data-command="match"]')
        .exists(),
    ).toBe(false);
  });
  it('does not offer an empty prior complaint editor after a confirmed POST and SPA return', async () => {
    const item = structuredClone(baseItem);
    item.stage = 'WAITING_COMPLAINT';
    item.canSubmitComplaint = true;
    api.listOwnerMaterials.mockResolvedValue({
      items: ['COMPLAINT', 'AUTHORIZATION'].map((category) => ({
        id: `material-${category}`,
        ownerType: 'CASE',
        ownerId: item.id,
        category,
        purpose: category,
        currentVersionId: `version-${category}`,
        status: 'ACTIVE',
        version: 1,
        deletedAt: null,
        createdAt: '2026-10-14T00:00:00Z',
        updatedAt: '2026-10-14T00:00:00Z',
        contentVersions: [
          {
            id: `version-${category}`,
            materialId: `material-${category}`,
            originalFilename: `${category}.pdf`,
            mimeType: 'application/pdf',
            sizeBytes: 8,
            sha256: 'a'.repeat(64),
            status: 'AVAILABLE',
            createdAt: '2026-10-14T00:00:00Z',
          },
        ],
      })),
      total: 2,
    });
    api.submitComplaint.mockResolvedValue(undefined);
    const { wrapper, router } = await renderSpa(item);
    const ahead: CaseDetail = {
      ...item,
      stage: 'WAITING_COMPLAINT_CONFIRMATION',
      version: 8,
      canSubmitComplaint: false,
      complaint: {
        amountState: 'KNOWN',
        amount: '12.30',
        pendingReason: null,
        submittedAt: '2026-10-14T01:00:00Z',
        submittedByUserId: 'operator-1',
        complaintFiles: [],
        authorizationFiles: [],
      },
    };
    api.getCase.mockResolvedValue(ahead);
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    await wrapper
      .getComponent(CaseComplaintSubmissionForm)
      .get('input[inputmode="decimal"]')
      .setValue('12.30');
    await wrapper.get('[data-test="submit-complaint"]').trigger('click');
    await flushPromises();
    expect(api.submitComplaint).toHaveBeenCalledTimes(1);
    expect(
      wrapper
        .find('[data-test="workspace-prior-editor"][data-command="complaint"]')
        .exists(),
    ).toBe(false);
    await router.push('/calendar');
    await router.push('/cases/case-1');
    await flushPromises();
    expect(
      wrapper
        .find('[data-test="workspace-prior-editor"][data-command="complaint"]')
        .exists(),
    ).toBe(false);
  });
  it('recovers an in-flight matching intent across real SPA routes without accepting its late response', async () => {
    const item = structuredClone(baseItem);
    item.stage = 'PENDING_MATCH';
    item.canMatch = true;
    item.defendants = [
      {
        id: 'defendant-1',
        kind: 'PERSON',
        name: 'Defendant',
        idNo: null,
        phone: null,
        address: null,
        legalRepresentative: null,
      },
    ];
    api.listLawyerMatchCandidates.mockResolvedValue([
      {
        lawyerAccountId: 'lawyer-account',
        lawyerProfileId: 'lawyer-profile',
        displayName: 'Lawyer',
        username: 'lawyer',
      },
    ]);
    const late = deferred<void>();
    api.matchCase
      .mockReturnValueOnce(late.promise)
      .mockRejectedValueOnce(new ApiError('unknown', 0, 'NETWORK_ERROR'));
    const other = { ...item, id: 'case-2', businessNo: 'CA-2' };
    const { wrapper, router } = await renderSpa(item);
    api.getCase.mockImplementation(async (id: string) =>
      id === 'case-2' ? other : item,
    );
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    await flushPromises();
    const firstLawyer = wrapper
      .get('[data-test="case-match-form"]')
      .find('select');
    (firstLawyer.element as HTMLSelectElement).selectedIndex = 1;
    await firstLawyer.trigger('change');
    await wrapper
      .get('[data-test="case-match-form"]')
      .findAll('button')
      .find((button) => button.text().includes('匹配律师'))!
      .trigger('click');
    const original = JSON.parse(
      JSON.stringify(api.matchCase.mock.calls[0]![1]),
    );
    await router.push('/calendar');
    await flushPromises();
    expect(wrapper.find('[data-test="calendar-route"]').exists()).toBe(true);
    await router.push('/cases/case-2');
    await flushPromises();
    expect(wrapper.text()).not.toContain('CA-1');
    late.resolve(undefined);
    await flushPromises();
    expect(wrapper.text()).not.toContain('案件匹配已完成');
    expect(wrapper.find('[data-test="match-retry-original"]').exists()).toBe(
      false,
    );
    await router.push('/cases');
    await router.push('/cases/case-1');
    await flushPromises();
    expect(api.matchCase).toHaveBeenCalledTimes(1);
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    await wrapper.get('[data-test="match-retry-original"]').trigger('click');
    await flushPromises();
    expect(api.matchCase.mock.calls[1]).toEqual(['case-1', original]);
  });
  it('keeps an unsent lawyer selection after the case is revalidated on SPA return', async () => {
    const item = structuredClone(baseItem);
    item.stage = 'PENDING_MATCH';
    item.canMatch = true;
    item.defendants = [
      {
        id: 'defendant-1',
        kind: 'PERSON',
        name: 'Defendant',
        idNo: null,
        phone: null,
        address: null,
        legalRepresentative: null,
      },
    ];
    api.listLawyerMatchCandidates.mockResolvedValue([
      {
        lawyerAccountId: 'account-1',
        lawyerProfileId: 'profile-1',
        displayName: 'First',
        username: 'first',
      },
      {
        lawyerAccountId: 'account-2',
        lawyerProfileId: 'profile-2',
        displayName: 'Second',
        username: 'second',
      },
    ]);
    const { wrapper, router } = await renderSpa(item);
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    await flushPromises();
    const select = wrapper.get('[data-test="lawyer-select"]')
      .element as HTMLSelectElement;
    expect(select.options.length).toBe(3);
    select.selectedIndex = 2;
    await wrapper.get('[data-test="lawyer-select"]').trigger('change');
    expect(
      (wrapper.get('[data-test="lawyer-select"]').element as HTMLSelectElement)
        .selectedIndex,
    ).toBe(2);
    await router.push('/calendar');
    await router.push('/cases/case-1');
    await flushPromises();
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    expect(
      (wrapper.get('[data-test="lawyer-select"]').element as HTMLSelectElement)
        .selectedIndex,
    ).toBe(2);
  });
  it('recovers the original complaint body and key after visiting the case list', async () => {
    const item = structuredClone(baseItem);
    item.stage = 'WAITING_COMPLAINT';
    item.canSubmitComplaint = true;
    api.listOwnerMaterials.mockResolvedValue({
      items: ['COMPLAINT', 'AUTHORIZATION'].map((category) => ({
        id: `material-${category}`,
        ownerType: 'CASE',
        ownerId: item.id,
        category,
        purpose: category,
        currentVersionId: `version-${category}`,
        status: 'ACTIVE',
        version: 1,
        deletedAt: null,
        createdAt: '2026-10-14T00:00:00Z',
        updatedAt: '2026-10-14T00:00:00Z',
        contentVersions: [
          {
            id: `version-${category}`,
            materialId: `material-${category}`,
            originalFilename: `${category}.pdf`,
            mimeType: 'application/pdf',
            sizeBytes: 8,
            sha256: 'a'.repeat(64),
            status: 'AVAILABLE',
            createdAt: '2026-10-14T00:00:00Z',
          },
        ],
      })),
      total: 2,
    });
    api.submitComplaint.mockRejectedValue(
      new ApiError('unknown', 0, 'NETWORK_ERROR'),
    );
    const { wrapper, router } = await renderSpa(item);
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    await wrapper
      .getComponent(CaseComplaintSubmissionForm)
      .get('input[inputmode="decimal"]')
      .setValue('12.30');
    await wrapper.get('[data-test="submit-complaint"]').trigger('click');
    await flushPromises();
    const original = JSON.parse(
      JSON.stringify(api.submitComplaint.mock.calls[0]![1]),
    );
    await router.push('/cases');
    await flushPromises();
    api.getCase.mockResolvedValue({ ...item, version: 8 });
    await router.push('/cases/case-1');
    await flushPromises();
    expect(api.submitComplaint).toHaveBeenCalledTimes(1);
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    await wrapper
      .get('[data-test="complaint-retry-original"]')
      .trigger('click');
    await flushPromises();
    expect(api.submitComplaint.mock.calls[1]).toEqual(['case-1', original]);
  });
  it('retains the hearing panel unknown request across a SPA calendar visit and a newer GET', async () => {
    const item = structuredClone(baseItem);
    item.stage = 'WAITING_HEARING';
    item.canScheduleHearing = true;
    item.acceptance = {
      id: 'acceptance-1',
      trialRoundId: 'round-1',
      acceptedAt: '2026-10-05',
      courtCaseNo: 'Court-1',
      court: null,
      recordedAt: '2026-10-05T01:00:00Z',
      recordedByUserId: 'user-1',
      files: [],
    };
    const late = deferred<void>();
    api.scheduleCaseHearing
      .mockReturnValueOnce(late.promise)
      .mockRejectedValueOnce(new ApiError('unknown', 0, 'TIMEOUT'));
    const { wrapper, router } = await renderSpa(item);
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    await wrapper
      .getComponent(CaseHearingPanel)
      .get('[data-test="hearing-date"]')
      .setValue('2026-10-05');
    await wrapper.get('[data-test="hearing-save"]').trigger('click');
    await flushPromises();
    const original = api.scheduleCaseHearing.mock.calls[0];
    await router.push('/calendar');
    await flushPromises();
    late.resolve(undefined);
    await flushPromises();
    api.getCase.mockResolvedValue({
      ...item,
      version: 8,
      stage: 'WAITING_JUDGMENT',
      canScheduleHearing: false,
      canRegisterJudgment: true,
    });
    await router.push('/cases/case-1');
    await flushPromises();
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    await wrapper.get('[data-test="workspace-prior-editor"]').trigger('click');
    expect(wrapper.find('[data-test="hearing-retry"]').exists()).toBe(true);
    await wrapper.get('[data-test="hearing-retry"]').trigger('click');
    await flushPromises();
    expect(api.scheduleCaseHearing.mock.calls[1]).toEqual(original);
  });
  it('retains an acceptance POST intent sent before leaving and replays its exact request after GET advances', async () => {
    const item = structuredClone(baseItem);
    item.stage = 'WAITING_FORMAL_ACCEPTANCE';
    item.canRegisterAcceptance = true;
    item.filingSubmission = {
      court: { id: 'court-1', name: 'Court' },
      submittedAt: '2026-10-03',
      recordedAt: '2026-10-03T03:00:00Z',
      recordedByUserId: 'user-1',
      mediationNo: null,
      claimAmount: null,
      evidenceFiles: [],
      screenshotFiles: [],
    };
    const late = deferred<void>();
    api.registerCaseAcceptance
      .mockReturnValueOnce(late.promise)
      .mockRejectedValueOnce(new ApiError('unknown', 0, 'TIMEOUT'));
    const { wrapper, router } = await renderSpa(item);
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    await wrapper
      .get('[data-test="acceptance-accepted-at"]')
      .setValue('2026-10-05');
    await wrapper
      .get('[data-test="acceptance-court-case-no"]')
      .setValue('Court-1');
    await wrapper.get('[data-test="acceptance-register"]').trigger('click');
    await flushPromises();
    const original = api.registerCaseAcceptance.mock.calls[0];
    await router.push('/calendar');
    await flushPromises();
    late.resolve(undefined);
    await flushPromises();
    api.getCase.mockResolvedValue({
      ...item,
      version: 8,
      stage: 'WAITING_HEARING',
      canRegisterAcceptance: false,
    });
    await router.push('/cases/case-1');
    await flushPromises();
    expect(api.registerCaseAcceptance).toHaveBeenCalledTimes(1);
    await wrapper.get('[data-test="workspace-prior-editor"]').trigger('click');
    await wrapper.get('[data-test="acceptance-retry"]').trigger('click');
    await flushPromises();
    expect(api.registerCaseAcceptance.mock.calls[1]).toEqual(original);
  });
  it('stops a second acceptance material upload after leaving the cached case', async () => {
    const item = structuredClone(baseItem);
    item.stage = 'WAITING_FORMAL_ACCEPTANCE';
    item.canUploadAcceptanceMaterials = true;
    const late = deferred<{
      materialId: string;
      contentVersionId: string;
      originalFilename: string;
      mimeType: string;
    }>();
    api.uploadMaterialFile.mockReturnValueOnce(late.promise);
    const { wrapper, router } = await renderSpa(item);
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    const input = wrapper.get(
      '[data-test="acceptance-material-input-ACCEPTANCE_NOTICE"]',
    );
    Object.defineProperty(input.element, 'files', {
      configurable: true,
      value: [
        new File(['first'], 'first.pdf', { type: 'application/pdf' }),
        new File(['second'], 'second.pdf', { type: 'application/pdf' }),
      ],
    });
    await input.trigger('change');
    expect(api.uploadMaterialFile).toHaveBeenCalledTimes(1);
    await router.push('/calendar');
    await flushPromises();
    late.resolve({
      materialId: 'material-1',
      contentVersionId: 'version-1',
      originalFilename: 'first.pdf',
      mimeType: 'application/pdf',
    });
    await flushPromises();
    expect(api.uploadMaterialFile).toHaveBeenCalledTimes(1);
  });
  it('hides the teleported case editor on SPA departure', async () => {
    const item = structuredClone(baseItem);
    item.stage = 'PENDING_MATCH';
    item.canMatch = true;
    const { wrapper, router } = await renderSpa(item, true);
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    await flushPromises();
    expect(
      document.body.querySelector('.case-workspace-editors'),
    ).not.toBeNull();
    await router.push('/calendar');
    await flushPromises();
    const drawer = document.body.querySelector('.case-workspace-editors');
    expect(
      drawer === null ||
        getComputedStyle(drawer.closest('.el-overlay')!).display === 'none',
    ).toBe(true);
  });
  it('cancels the file catalog on departure and reloads only after return GET authorizes the case', async () => {
    const item = structuredClone(baseItem);
    const pending = deferred<unknown>();
    api.listCaseFileCatalog.mockReturnValueOnce(pending.promise);
    const { wrapper, router } = await renderSpa(item);
    await tab(wrapper, 'files');
    const signal: AbortSignal =
      api.listCaseFileCatalog.mock.calls[0]![1].signal;
    expect(signal.aborted).toBe(false);
    await router.push('/calendar');
    await flushPromises();
    expect(signal.aborted).toBe(true);
    expect(api.listCaseFileCatalog).toHaveBeenCalledTimes(1);
    pending.resolve({});
    await flushPromises();
    const authorized = deferred<CaseDetail>();
    api.getCase.mockReturnValueOnce(authorized.promise);
    await router.push('/cases/case-1');
    await flushPromises();
    expect(api.listCaseFileCatalog).toHaveBeenCalledTimes(1);
    authorized.resolve(item);
    await flushPromises();
    expect(api.listCaseFileCatalog).toHaveBeenCalledTimes(2);
  });
  it('does not list old complaint versions on an inactive authorization change and reads after return GET', async () => {
    const item = structuredClone(baseItem);
    item.stage = 'WAITING_COMPLAINT_CONFIRMATION';
    item.canConfirmComplaint = true;
    item.complaint = {
      amountState: 'KNOWN',
      amount: '12.30',
      pendingReason: null,
      submittedAt: '2026-10-14T01:00:00Z',
      submittedByUserId: 'operator-1',
      complaintFiles: [],
      authorizationFiles: [],
    };
    const { wrapper, router, auth } = await renderSpa(item);
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    await flushPromises();
    const beforeDeparture = api.listOwnerMaterials.mock.calls.length;
    expect(beforeDeparture).toBeGreaterThan(0);
    await router.push('/calendar');
    await flushPromises();
    auth.session = { ...auth.session!, authorizationRevision: 2 };
    expect(api.listOwnerMaterials).toHaveBeenCalledTimes(beforeDeparture);
    await flushPromises();
    const authorized = deferred<CaseDetail>();
    api.getCase.mockReturnValueOnce(authorized.promise);
    await router.push('/cases/case-1');
    await flushPromises();
    expect(api.listOwnerMaterials).toHaveBeenCalledTimes(beforeDeparture);
    authorized.resolve(item);
    await flushPromises();
    expect(api.listOwnerMaterials.mock.calls.length).toBeGreaterThan(
      beforeDeparture,
    );
  });
  it('waits for the parent GET before listing complaint versions on an active authorization change', async () => {
    const item = structuredClone(baseItem);
    item.stage = 'WAITING_COMPLAINT_CONFIRMATION';
    item.canConfirmComplaint = true;
    item.complaint = {
      amountState: 'KNOWN',
      amount: '12.30',
      pendingReason: null,
      submittedAt: '2026-10-14T01:00:00Z',
      submittedByUserId: 'operator-1',
      complaintFiles: [],
      authorizationFiles: [],
    };
    const { wrapper, auth } = await renderSpa(item);
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    await flushPromises();
    const beforeRevision = api.listOwnerMaterials.mock.calls.length;
    const authorized = deferred<CaseDetail>();
    api.getCase.mockReturnValue(authorized.promise);
    auth.session = { ...auth.session!, authorizationRevision: 2 };
    expect(api.listOwnerMaterials).toHaveBeenCalledTimes(beforeRevision);
    await flushPromises();
    expect(api.listOwnerMaterials).toHaveBeenCalledTimes(beforeRevision);
    authorized.resolve(item);
    await flushPromises();
    expect(api.listOwnerMaterials.mock.calls.length).toBeGreaterThan(
      beforeRevision,
    );
  });
  it('aborts source material reads across authorization revision and case switch without showing late versions', async () => {
    const oldLead = deferred<{ items: unknown[]; total: number }>();
    const oldNotary = deferred<{ items: unknown[]; total: number }>();
    api.listOwnerMaterials.mockImplementation(
      (ownerType: string, ownerId: string) => {
        if (ownerType === 'LEAD' && ownerId === 'lead-1')
          return oldLead.promise;
        if (ownerType === 'NOTARY_MATTER' && ownerId === 'matter-1')
          return oldNotary.promise;
        return Promise.resolve({ items: [], total: 0 });
      },
    );
    const { wrapper, router, auth } = await renderSpa(
      structuredClone(baseItem),
    );
    const oldCalls = api.listOwnerMaterials.mock.calls.filter(
      ([ownerType]) => ownerType === 'LEAD' || ownerType === 'NOTARY_MATTER',
    );
    expect(oldCalls.map(([ownerType]) => ownerType)).toEqual([
      'LEAD',
      'NOTARY_MATTER',
    ]);
    const oldSignals = oldCalls.map((call) => call[2].signal as AbortSignal);
    const staleParent = deferred<CaseDetail>();
    api.getCase.mockReturnValue(staleParent.promise);
    auth.session = { ...auth.session!, authorizationRevision: 2 };
    await flushPromises();
    expect(oldSignals.every((signal) => signal.aborted)).toBe(true);
    expect(
      api.listOwnerMaterials.mock.calls.map((call) => [call[0], call[1]]),
    ).toEqual([
      ['LEAD', 'lead-1'],
      ['NOTARY_MATTER', 'matter-1'],
      ['CASE', 'case-1'],
    ]);
    const next = {
      ...baseItem,
      id: 'case-2',
      businessNo: 'CA-2',
      sourceLead: { id: 'lead-2', businessNo: 'LD-2' },
      sourceNotaryMatter: { id: 'matter-2', businessNo: 'NZ-2' },
    };
    api.getCase.mockResolvedValue(next);
    await router.push('/cases/case-2');
    await flushPromises();
    oldLead.resolve({ items: [], total: 0 });
    oldNotary.resolve({
      items: [
        {
          id: 'old-material',
          category: 'NOTARY_OPENING_PHOTO',
          status: 'ACTIVE',
          contentVersions: [
            {
              id: 'old-version',
              originalFilename: '旧案开箱照片.png',
              status: 'AVAILABLE',
            },
          ],
        },
      ],
      total: 1,
    });
    staleParent.resolve(structuredClone(baseItem));
    await flushPromises();
    expect(wrapper.get('.case-workspace-title').text()).toBe('CA-2');
    expect(wrapper.text()).not.toContain('旧案开箱照片.png');
    expect(
      api.listOwnerMaterials.mock.calls.slice(3).map((call) => call[1]),
    ).toEqual(['lead-2', 'matter-2', 'case-2']);
  });
  it('reloads filing courts after an interrupted read and authorized SPA return', async () => {
    const item = structuredClone(baseItem);
    item.stage = 'WAITING_FILING';
    item.canSubmitFiling = true;
    const late = deferred<Array<{ id: string; name: string }>>();
    api.listFilingCourts
      .mockReturnValueOnce(late.promise)
      .mockResolvedValue([{ id: 'court-1', name: 'Court One' }]);
    const { wrapper, router } = await renderSpa(item);
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    expect(api.listFilingCourts).toHaveBeenCalledTimes(1);
    await router.push('/calendar');
    late.resolve([]);
    await flushPromises();
    await router.push('/cases/case-1');
    await flushPromises();
    expect(api.listFilingCourts).toHaveBeenCalledTimes(2);
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    expect(wrapper.text()).toContain('Court One');
  });
  it('clears cached case facts and pending controls when return GET is forbidden', async () => {
    const item = structuredClone(baseItem);
    item.stage = 'PENDING_MATCH';
    item.canMatch = true;
    const { wrapper, router } = await renderSpa(item);
    await router.push('/cases');
    api.getCase.mockRejectedValueOnce(
      new ApiError('forbidden', 403, 'FORBIDDEN'),
    );
    await router.push('/cases/case-1');
    await flushPromises();
    expect(wrapper.text()).not.toContain('CA-1');
    expect(
      wrapper.find('[data-test="workspace-primary-action"]').exists(),
    ).toBe(false);
  });

  it('drops a retained case instance when authorization revision changes away from it', async () => {
    const item = structuredClone(baseItem);
    item.stage = 'PENDING_MATCH';
    item.canMatch = true;
    const { wrapper, router, auth } = await renderSpa(item);
    await router.push('/cases');
    auth.session = { ...auth.session!, authorizationRevision: 2 };
    await flushPromises();
    const fresh = { ...item, canMatch: false, businessNo: 'CA-1-new' };
    api.getCase.mockResolvedValue(fresh);
    await router.push('/cases/case-1');
    await flushPromises();
    expect(wrapper.text()).toContain('CA-1-new');
    expect(
      wrapper.find('[data-test="workspace-primary-action"]').exists(),
    ).toBe(false);
  });
  it('keeps authorized second-result revocation available after the stage advances and prioritizes the current stage command', async () => {
    const item = structuredClone(baseItem);
    item.stage = 'WAITING_EXECUTION_DOCUMENTS';
    item.canSubmitExecution = true;
    item.canRevokeSecondInstanceResult = true;
    item.secondInstance.currentResult = {
      id: 'result-1',
      trialRoundId: 'round-1',
      choiceId: 'choice-1',
      judgmentId: 'judgment-1',
      progressId: null,
      result: 'AFFIRM',
      resultReceivedAt: '2026-10-01',
      paidLitigationFeeState: 'KNOWN',
      paidLitigationFee: '0.00',
      judgmentAmountState: 'KNOWN',
      judgmentAmount: '42.50',
      fromVersion: 6,
      toVersion: 7,
      recordedAt: '2026-10-01T00:00:00Z',
      files: [],
      childTrialRoundId: null,
      revocationId: null,
    };
    const { wrapper } = await render(item);
    expect(wrapper.get('[data-test="workspace-primary-action"]').text()).toBe(
      '提交执行材料',
    );
    await openMoreActions(wrapper);
    expect(wrapper.get('[data-command="second-instance"]').text()).toBe(
      '撤销二审结果',
    );
    expect(
      wrapper
        .get('[data-section="second-instance"] .case-workspace-section__edit')
        .attributes('disabled'),
    ).toBeDefined();
    await wrapper.get('[data-command="second-instance"]').trigger('click');
    await flushPromises();
    expect(wrapper.get('[data-test="second-instance-panel"]').text()).toContain(
      '撤销',
    );
    expect(api.matchCase).not.toHaveBeenCalled();
    expect(api.submitComplaint).not.toHaveBeenCalled();
  });
  it.skip('retains one complaint form and its original body/key across closing, tabs, folding and a newer case version', async () => {
    const item = structuredClone(baseItem);
    item.stage = 'WAITING_COMPLAINT';
    item.canSubmitComplaint = true;
    api.listOwnerMaterials.mockResolvedValue({
      items: ['COMPLAINT', 'AUTHORIZATION'].map((category) => ({
        id: `material-${category}`,
        ownerType: 'CASE',
        ownerId: item.id,
        category,
        purpose: category,
        currentVersionId: `version-${category}`,
        status: 'ACTIVE',
        version: 1,
        deletedAt: null,
        createdAt: '2026-10-14T00:00:00Z',
        updatedAt: '2026-10-14T00:00:00Z',
        contentVersions: [
          {
            id: `version-${category}`,
            materialId: `material-${category}`,
            originalFilename: `${category}.pdf`,
            mimeType: 'application/pdf',
            sizeBytes: 8,
            sha256: 'a'.repeat(64),
            status: 'AVAILABLE',
            createdAt: '2026-10-14T00:00:00Z',
          },
        ],
      })),
      total: 2,
    });
    api.submitComplaint.mockRejectedValue(
      new ApiError('提交结果未知', 0, 'NETWORK_ERROR'),
    );
    const { wrapper } = await render(item);
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    await flushPromises();
    expect(
      wrapper
        .get('[data-section="first-instance"] [aria-expanded]')
        .attributes('aria-expanded'),
    ).toBe('true');
    const form = wrapper.getComponent(CaseComplaintSubmissionForm);
    await form.get('input[inputmode="decimal"]').setValue('12.30');
    await form.get('[data-test="submit-complaint"]').trigger('click');
    await flushPromises();
    const original = JSON.parse(
      JSON.stringify(api.submitComplaint.mock.calls[0]![1]),
    );
    wrapper.getComponent(ElDrawer).vm.$emit('update:modelValue', false);
    await flushPromises();
    await tab(wrapper, 'files');
    await tab(wrapper, 'fees');
    await tab(wrapper, 'details');
    await wrapper
      .get('[data-section="first-instance"] [aria-expanded]')
      .trigger('click');
    await wrapper
      .get('[data-section="first-instance"] [aria-expanded]')
      .trigger('click');
    api.getCase.mockResolvedValue({ ...item, version: 8 });
    await clickMoreAction(wrapper, 'case-refresh');
    await flushPromises();
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    await flushPromises();
    expect(wrapper.getComponent(CaseComplaintSubmissionForm).element).toBe(
      form.element,
    );
    expect(wrapper.findAllComponents(CaseComplaintSubmissionForm)).toHaveLength(
      1,
    );
    expect(api.submitComplaint).toHaveBeenCalledTimes(1);
    await wrapper
      .get('[data-test="complaint-retry-original"]')
      .trigger('click');
    await flushPromises();
    expect(api.submitComplaint).toHaveBeenCalledTimes(2);
    expect(api.submitComplaint.mock.calls[1]).toEqual(['case-1', original]);
    expect(original.expectedVersion).toBe(7);
    expect(form.get('input[inputmode="decimal"]').element).toHaveProperty(
      'value',
      '12.30',
    );
  });
  it('ignores a late matching result after a newer case version and retries only the original intent', async () => {
    const item = structuredClone(baseItem);
    item.stage = 'PENDING_MATCH';
    item.canMatch = true;
    item.defendants = [
      {
        id: 'defendant-1',
        kind: 'PERSON',
        name: '真实被告',
        idNo: null,
        phone: null,
        address: null,
        legalRepresentative: null,
      },
    ];
    api.listLawyerMatchCandidates.mockResolvedValue([
      {
        lawyerAccountId: 'lawyer-account',
        lawyerProfileId: 'lawyer-profile',
        displayName: '律师甲',
        username: 'lawyer',
      },
    ]);
    const late = deferred<void>();
    api.matchCase.mockReturnValueOnce(late.promise);
    const { wrapper } = await render(item);
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    await flushPromises();
    const form = wrapper.get('[data-test="case-match-form"]');
    const firstLawyer = form.find('select');
    (firstLawyer.element as HTMLSelectElement).selectedIndex = 1;
    await firstLawyer.trigger('change');
    await form
      .findAll('button')
      .find((button) => button.text().includes('匹配律师'))!
      .trigger('click');
    const original = JSON.parse(
      JSON.stringify(api.matchCase.mock.calls[0]![1]),
    );
    api.getCase.mockResolvedValue({ ...item, version: 8 });
    await clickMoreAction(wrapper, 'case-refresh');
    await flushPromises();
    late.resolve(undefined);
    await flushPromises();
    expect(api.getCase).toHaveBeenCalledTimes(2);
    expect(wrapper.text()).not.toContain('案件匹配已完成');
    expect(api.matchCase).toHaveBeenCalledTimes(1);
    api.matchCase.mockRejectedValueOnce(
      new ApiError('仍未知', 0, 'NETWORK_ERROR'),
    );
    await wrapper.get('[data-test="match-retry-original"]').trigger('click');
    await flushPromises();
    expect(api.matchCase.mock.calls[1]).toEqual(['case-1', original]);
    expect(original.expectedVersion).toBe(7);
  });
  it.skip('connects all three actual subpages, defaults eight sections open, and filters the return query', async () => {
    const { wrapper, router } = await render(
      undefined,
      '/cases/case-1?view=department&page=2&stage=WAITING_JUDGMENT&tab=files&customerId=other',
    );
    expect(wrapper.findComponent(CaseDetailsSections).exists()).toBe(true);
    expect(wrapper.findComponent(CaseWorkspaceFiles).exists()).toBe(true);
    expect(
      wrapper
        .findAll('.case-workspace-section')
        .map((section) => section.attributes('data-section')),
    ).toEqual([
      'case-info',
      'lead-info',
      'first-instance',
      'second-instance',
      'judgment',
      'execution',
      'closure-info',
      'timeline',
    ]);
    expect(
      wrapper
        .findAll('.case-workspace-section__toggle')
        .every((button) => button.attributes('aria-expanded') === 'true'),
    ).toBe(true);
    expect(wrapper.get('a').attributes('href')).toBe(
      '/cases?view=department&page=2&stage=WAITING_JUDGMENT',
    );
    await tab(wrapper, 'fees');
    expect(router.currentRoute.value.query.tab).toBe('fees');
    expect(
      wrapper.get('[data-workspace-tab="fees"]').attributes('aria-selected'),
    ).toBe('true');
    expect(
      wrapper.get('.case-workspace-fees[role="tabpanel"]').isVisible(),
    ).toBe(true);
    expect(wrapper.get('[data-test="case-payments"]').text()).toBe(
      '只展示来源费用事实，不推断结算状态。',
    );
    expect(wrapper.text()).not.toContain('NETWORK_ERROR');
    expect(wrapper.text()).not.toContain('无法连接服务');
    expect(wrapper.get('[data-test="amount-closure"]').text()).toContain(
      '未登记',
    );
    expect(api.getSettlementContext).toHaveBeenCalledTimes(1);
    expect(api.getCase).toHaveBeenCalledTimes(1);
    expect(api.getLitigationRefundWorkspace).toHaveBeenCalledWith('case-1');
    expect(api.submitComplaint).not.toHaveBeenCalled();
  });
  it('normalizes invalid tabs and connects keyboard navigation without a write', async () => {
    const { wrapper, router } = await render(
      undefined,
      '/cases/case-1?tab=invalid',
    );
    expect(router.currentRoute.value.query.tab).toBe('details');
    await wrapper
      .get('[data-workspace-tab="details"]')
      .trigger('keydown', { key: 'End' });
    await flushPromises();
    expect(router.currentRoute.value.query.tab).toBe('fees');
    await wrapper
      .get('[data-workspace-tab="fees"]')
      .trigger('keydown', { key: 'ArrowRight' });
    await flushPromises();
    expect(router.currentRoute.value.query.tab).toBe('details');
    expect(api.getCase).toHaveBeenCalledTimes(1);
  });
  it.skip('retains expansion on same-case refresh and resets on authorization revision or case changes', async () => {
    const { wrapper, auth, router } = await render();
    await wrapper
      .get('[data-section="case-info"] [aria-expanded]')
      .trigger('click');
    await clickMoreAction(wrapper, 'case-refresh');
    await flushPromises();
    expect(
      wrapper
        .get('[data-section="case-info"] [aria-expanded]')
        .attributes('aria-expanded'),
    ).toBe('false');
    auth.session = { ...auth.session!, authorizationRevision: 2 };
    await flushPromises();
    expect(
      wrapper
        .findAll('.case-workspace-section__toggle')
        .every((button) => button.attributes('aria-expanded') === 'true'),
    ).toBe(true);
    await wrapper
      .get('[data-section="case-info"] [aria-expanded]')
      .trigger('click');
    api.getCase.mockResolvedValue({
      ...baseItem,
      id: 'case-2',
      businessNo: 'CA-2',
    });
    await router.push('/cases/case-2');
    await flushPromises();
    expect(wrapper.get('.case-workspace-title').text()).toBe('CA-2');
    expect(
      wrapper
        .findAll('.case-workspace-section__toggle')
        .every((button) => button.attributes('aria-expanded') === 'true'),
    ).toBe(true);
  });
  it.each([403, 404])(
    'clears all three subpages and editors when case reading returns %s',
    async (status) => {
      const item = structuredClone(baseItem);
      item.certificate.files = [
        {
          materialId: 'm-secret',
          contentVersionId: 'v-secret',
          originalFilename: '秘密证书.pdf',
          mimeType: 'application/pdf',
        },
      ];
      item.canRegisterJudgment = true;
      const { wrapper } = await render(item);
      await wrapper
        .get('[data-test="workspace-primary-action"]')
        .trigger('click');
      await flushPromises();
      api.getCase.mockRejectedValue(
        new ApiError('案件不可读', status, 'FORBIDDEN'),
      );
      await clickMoreAction(wrapper, 'case-refresh');
      await flushPromises();
      expect(wrapper.findComponent(CaseDetailsSections).exists()).toBe(false);
      expect(wrapper.findComponent(CaseWorkspaceFiles).exists()).toBe(false);
      expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
      expect(wrapper.text()).not.toContain('秘密证书.pdf');
      expect(wrapper.text()).not.toContain('CA-1');
    },
  );
  it('treats a denied material pool as a local failure while keeping authorized precise files', async () => {
    api.listCaseFileCatalog.mockRejectedValue(
      new ApiError('材料无权', 403, 'FORBIDDEN'),
    );
    const item = structuredClone(baseItem);
    item.stage = 'WAITING_COMPLAINT';
    item.canSubmitComplaint = true;
    item.certificate.files = [
      {
        materialId: 'm1',
        contentVersionId: 'v-old',
        originalFilename: '授权证书.pdf',
        mimeType: 'application/pdf',
      },
    ];
    const { wrapper } = await render(item);
    expect(wrapper.get('.case-workspace-title').text()).toBe('CA-1');
    await tab(wrapper, 'files');
    expect(wrapper.getComponent(CaseWorkspaceFiles).text()).toContain(
      '授权证书.pdf',
    );
    expect(wrapper.getComponent(CaseWorkspaceFiles).text()).toContain(
      '无访问权限',
    );
  });
  it.each([403, 404])(
    'removes only the file version rejected with %s and retains the other subpages',
    async (status) => {
      const item = structuredClone(baseItem);
      item.certificate.files = ['old', 'other'].map((version) => ({
        materialId: `m-${version}`,
        contentVersionId: `v-${version}`,
        originalFilename: `${version}.pdf`,
        mimeType: 'application/pdf',
      }));
      const { wrapper } = await render(item);
      await tab(wrapper, 'files');
      api.downloadMaterialVersion.mockRejectedValueOnce(
        new ApiError('文件失效', status, 'FORBIDDEN'),
      );
      const files = wrapper.getComponent(CaseWorkspaceFiles);
      await files
        .findAll('button')
        .find((button) => button.text() === '下载此版本')!
        .trigger('click');
      await flushPromises();
      expect(api.downloadMaterialVersion).toHaveBeenCalledWith(
        'm-old',
        'v-old',
        expect.any(AbortSignal),
      );
      expect(files.text()).not.toContain('old.pdf');
      expect(files.text()).toContain('other.pdf');
      expect(wrapper.findComponent(CaseDetailsSections).exists()).toBe(true);
    },
  );
  it('isolates late case and source-lead responses when the route changes', async () => {
    const { wrapper, router } = await render();
    const late = deferred<CaseDetail>();
    const lateLead = deferred<LeadDetail>();
    api.getCase.mockReturnValueOnce(late.promise);
    await clickMoreAction(wrapper, 'case-refresh');
    api.getCase.mockResolvedValue({
      ...baseItem,
      id: 'case-2',
      businessNo: 'CA-2',
      sourceLead: { id: 'lead-2', businessNo: 'LD-2' },
    });
    api.getLead.mockReturnValueOnce(lateLead.promise);
    await router.push('/cases/case-2');
    await flushPromises();
    api.getCase.mockResolvedValue({
      ...baseItem,
      id: 'case-3',
      businessNo: 'CA-3',
    });
    await router.push('/cases/case-3');
    await flushPromises();
    late.resolve({ ...baseItem, businessNo: '迟到的旧案件' });
    lateLead.resolve(sourceLead);
    await flushPromises();
    expect(wrapper.text()).not.toContain('迟到的旧案件');
    expect(wrapper.text()).not.toContain('测试店铺');
    expect(wrapper.get('.case-workspace-title').text()).toBe('CA-3');
  });
  it('opens independent case editing without navigating to the source lead', async () => {
    api.getLead.mockResolvedValue(sourceLead);
    routineApi.getCaseRoutineProfile.mockResolvedValue({
      revision: 0,
      canEdit: true,
      shopName: sourceLead.shopName,
      shopExternalId: sourceLead.shopExternalId,
      remark: sourceLead.remark,
      products: sourceLead.products,
    });
    const { wrapper, router } = await render();
    const section = wrapper.get('[data-section="lead-info"]');
    await section.get('.case-workspace-section__edit').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.path).toBe('/cases/case-1');
    expect(wrapper.find('[data-test="case-routine-editor"]').exists()).toBe(
      true,
    );
    await wrapper.get('[data-test="routine-cancel"]').trigger('click');
    expect(routineApi.updateCaseRoutineProfile).not.toHaveBeenCalled();
    expect(section.get('[aria-expanded]').attributes('aria-expanded')).toBe(
      'true',
    );
    expect(api.matchCase).not.toHaveBeenCalled();
  });
  it('keeps routine editing available without the retired early archive action', async () => {
    routineApi.getCaseRoutineProfile.mockResolvedValue({
      revision: 0,
      canEdit: true,
      shopName: sourceLead.shopName,
      shopExternalId: sourceLead.shopExternalId,
      remark: sourceLead.remark,
      products: sourceLead.products,
    });
    const { wrapper } = await render({ ...baseItem, canEarlyArchive: true });
    expect(
      wrapper.find('[data-test="open-detail-early-archive"]').exists(),
    ).toBe(false);
    await wrapper
      .get('[data-section="lead-info"] .case-workspace-section__edit')
      .trigger('click');
    expect(wrapper.find('[data-test="case-routine-editor"]').exists()).toBe(
      true,
    );
    await wrapper.get('[data-test="routine-cancel"]').trigger('click');
    expect(wrapper.find('[data-test="case-routine-editor"]').exists()).toBe(
      false,
    );
  });
  it('saves case details, reloads the case profile, and never updates the source lead or workflow', async () => {
    api.getLead.mockResolvedValue(sourceLead);
    const original = {
      revision: 0,
      canEdit: true,
      shopName: sourceLead.shopName,
      shopExternalId: sourceLead.shopExternalId,
      remark: sourceLead.remark,
      products: sourceLead.products,
    };
    const updated = { ...original, revision: 1, shopName: '案件独立店铺' };
    routineApi.getCaseRoutineProfile
      .mockResolvedValueOnce(original)
      .mockResolvedValue(updated);
    routineApi.updateCaseRoutineProfile.mockResolvedValue(undefined);
    const { wrapper } = await render();
    await wrapper
      .get('[data-section="lead-info"] .case-workspace-section__edit')
      .trigger('click');
    await wrapper.get('[data-test="routine-shop"]').setValue('案件独立店铺');
    await wrapper
      .get('[data-test="case-routine-editor"] form')
      .trigger('submit');
    await flushPromises();
    expect(routineApi.updateCaseRoutineProfile).toHaveBeenCalledWith(
      'case-1',
      expect.objectContaining({
        expectedRevision: 0,
        shopName: '案件独立店铺',
      }),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(wrapper.find('[data-test="case-routine-editor"]').exists()).toBe(
      false,
    );
    expect(sourceLead.shopName).not.toBe('案件独立店铺');
    expect(api.matchCase).not.toHaveBeenCalled();
    expect(api.submitComplaint).not.toHaveBeenCalled();
  });
  it('blocks resubmission when a successful save cannot be refreshed', async () => {
    routineApi.getCaseRoutineProfile
      .mockResolvedValueOnce({
        revision: 0,
        canEdit: true,
        shopName: sourceLead.shopName,
        shopExternalId: sourceLead.shopExternalId,
        remark: sourceLead.remark,
        products: sourceLead.products,
      })
      .mockRejectedValue(new ApiError('无权', 403, 'FORBIDDEN'));
    routineApi.updateCaseRoutineProfile.mockResolvedValue(undefined);
    const { wrapper } = await render();
    await wrapper
      .get('[data-section="lead-info"] .case-workspace-section__edit')
      .trigger('click');
    await wrapper.get('[data-test="routine-shop"]').setValue('案件独立店铺');
    await wrapper
      .get('[data-test="case-routine-editor"] form')
      .trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('资料已保存，但刷新失败');
    await wrapper
      .get('[data-test="case-routine-editor"] form')
      .trigger('submit');
    await flushPromises();
    expect(routineApi.updateCaseRoutineProfile).toHaveBeenCalledTimes(1);
  });
  it('keeps source access denial explicit and all case edit entries controlled', async () => {
    const { wrapper } = await render();
    // 无权原因收进编辑按钮 title，卡片正文不再常驻占位小字。
    expect(
      wrapper
        .get('[data-section="lead-info"] .case-workspace-section__edit')
        .attributes('title'),
    ).toContain('无权');
    expect(
      wrapper
        .get('[data-section="lead-info"] .case-workspace-section__edit')
        .attributes('disabled'),
    ).toBeDefined();
    expect(
      wrapper.find('[data-test="workspace-primary-action"]').exists(),
    ).toBe(false);
    expect(
      wrapper
        .get('[data-section="case-info"] .case-workspace-section__edit')
        .attributes('disabled'),
    ).toBeDefined();
    await wrapper
      .get('[data-section="timeline"] .case-workspace-section__view')
      .trigger('click');
    await flushPromises();
  });
  it('edits judgment card facts in place and submits only that card fields', async () => {
    routineApi.getCaseRoutineProfile.mockResolvedValue({
      revision: 0,
      canEdit: true,
      shopName: sourceLead.shopName,
      shopExternalId: sourceLead.shopExternalId,
      remark: sourceLead.remark,
      products: sourceLead.products,
    });
    api.updateCaseSectionEdits.mockResolvedValue({
      id: 'case-1',
      updatedCount: 1,
      auditEventId: 'audit-1',
    });
    const { wrapper } = await render();

    await wrapper
      .get('[data-section="judgment"] .case-workspace-section__edit')
      .trigger('click');
    await flushPromises();

    const editor = wrapper.get('[data-test="case-legacy-inline-editor"]');
    expect(editor.text()).toContain('一审判赔金额');
    await editor
      .get('[data-test="legacy-field-judgmentAmount"]')
      .setValue('1500');
    await editor.get('[data-test="legacy-reason"]').setValue('判决书更正');
    await editor
      .findAll('button')
      .find((button) => button.text() === '保存补充字段')!
      .trigger('click');
    await flushPromises();

    expect(api.updateCaseSectionEdits).toHaveBeenCalledWith(
      'case-1',
      expect.objectContaining({
        section: 'judgment',
        reason: '判决书更正',
        fields: expect.objectContaining({ judgmentAmount: '1500' }),
      }),
    );
    const submitted = api.updateCaseSectionEdits.mock.calls[0]![1] as {
      fields: Record<string, string | null>;
    };
    // 只提交改动过的字段：没动过的键不下发，避免把取不到初值的字段写成 null。
    expect(Object.keys(submitted.fields)).toEqual(['judgmentAmount']);
    expect(submitted.fields.judgmentAmount).toBe('1500');
    expect(submitted.fields).not.toHaveProperty('executionNo');
    expect(submitted.fields).not.toHaveProperty('judgmentRemark');
  });
  it('lets the operator switch from the lead card editor to another card editor', async () => {
    routineApi.getCaseRoutineProfile.mockResolvedValue({
      revision: 0,
      canEdit: true,
      shopName: sourceLead.shopName,
      shopExternalId: sourceLead.shopExternalId,
      remark: sourceLead.remark,
      products: sourceLead.products,
    });
    api.updateCaseSectionEdits.mockResolvedValue({
      id: 'case-1',
      updatedCount: 1,
      auditEventId: 'audit-1',
    });
    const { wrapper } = await render();

    await wrapper
      .get('[data-section="lead-info"] .case-workspace-section__edit')
      .trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-test="case-routine-editor"]').exists()).toBe(
      true,
    );

    // 线索编辑区展开时，切到案件信息卡仍要能进入编辑，且不展示旧库补充字段框。
    await wrapper
      .get('[data-section="case-info"] .case-workspace-section__edit')
      .trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-test="case-routine-editor"]').exists()).toBe(
      false,
    );
    expect(wrapper.find('[data-test="case-info-inline-editor"]').exists()).toBe(
      true,
    );
    expect(
      wrapper.find('[data-test="case-legacy-inline-editor"]').exists(),
    ).toBe(false);

    // 再点线索卡：切回线索编辑区（补充字段编辑器随之换卡）。
    await wrapper
      .get('[data-section="lead-info"] .case-workspace-section__edit')
      .trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-test="case-routine-editor"]').exists()).toBe(
      true,
    );

    // 线索卡正在编辑时再点一次：收起线索编辑区，避免两处编辑区同时存在。
    await wrapper
      .get('[data-section="lead-info"] .case-workspace-section__edit')
      .trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-test="case-routine-editor"]').exists()).toBe(
      false,
    );
    expect(
      wrapper.find('[data-test="case-legacy-inline-editor"]').exists(),
    ).toBe(false);
  });
  it('places the density class on the actual teleported drawer root', async () => {
    const item = structuredClone(baseItem);
    item.canRegisterJudgment = true;
    const { wrapper } = await render(item, '/cases/case-1', true);
    await wrapper
      .get('[data-test="workspace-primary-action"]')
      .trigger('click');
    await flushPromises();
    const dialog = document.body.querySelector('.el-drawer[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.classList.contains('case-workspace-editors')).toBe(true);
    expect(wrapper.element.contains(dialog)).toBe(false);
    expect(api.matchCase).not.toHaveBeenCalled();
  });
});
