import {
  clickMoreAction,
  moreActionExists,
  moreActionItem,
  openMoreActions,
} from './case-workspace-test-helpers';
import { mount, flushPromises } from '@vue/test-utils';
import { setActivePinia } from 'pinia';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { AuthSession } from '../../api/auth';
import type { CaseDetail } from '../../api/cases';
import {
  ApiError,
  onUnauthorized,
  setCsrfToken,
  setSessionIdentity,
} from '../../api/http';
import { useAuthStore } from '../../stores/auth';
import { pinia } from '../../app/pinia';
import { router } from '../../app/router';
import App from '../../app/App.vue';
import { CaseFinancePanel } from '../settlements';
import * as http from '../../api/http';
import CaseDetailsSections from './CaseDetailsSections.vue';
const actualWorkspaceRead = vi.hoisted(() => vi.fn());
const refundWorkspaceRead = vi.hoisted(() => vi.fn());
const closureWorkspaceFixture = {
  readPurpose: 'DISPLAY_ONLY',
  caseId: 'case-1',
  caseVersion: 1,
  stage: 'PENDING_MATCH',
  actualRegistrationLawyers: [],
  closure: {
    versionId: null,
    closeOn: null,
    amountState: 'UNKNOWN',
    amount: null,
    paymentType: 'UNKNOWN',
  },
  effectivePayments: [],
  documents: [],
  refund: {
    versionId: null,
    revision: null,
    declaration: 'UNKNOWN',
    items: [],
  },
  assessment: {
    versionId: null,
    revision: null,
    closureVersionId: null,
    termsVersion: null,
    declaration: 'UNKNOWN',
    matchesCurrent: null,
    customerAmount: null,
    lawyerAmount: null,
  },
  actual: {
    connection: 'NOT_CONNECTED',
    scope: null,
    customerReceiptState: 'UNKNOWN',
    lawyerInvoiceState: 'UNKNOWN',
    customerReceivedAmount: null,
    lawyerInvoicedAmount: null,
  },
};
vi.mock('../../api/case-closure-workspace', () => ({
  getCaseClosureWorkspace: actualWorkspaceRead,
}));
vi.mock('../../api/case-supplements', () => ({
  getCaseSupplementalWorkspace: vi.fn(async () => {
    throw new ApiError('补录无权', 403, 'FORBIDDEN');
  }),
}));
vi.mock('../../api/litigation-refunds', () => ({
  getLitigationRefundWorkspace: refundWorkspaceRead,
  getLitigationRefundRequest: vi.fn(),
  recordLitigationRefund: vi.fn(),
  correctLitigationRefund: vi.fn(),
}));

const api = vi.hoisted(() => ({
  getCase: vi.fn(),
  getCaseRoutineProfile: vi.fn(),
  updateCaseStage: vi.fn(),
  updateCaseSectionEdits: vi.fn(),
  login: vi.fn(),
  getSession: vi.fn(),
}));
const assignmentApi = vi.hoisted(() => ({
  getLawyerAssignmentCapability: vi.fn(),
}));
vi.mock('../../api/case-lawyer-assignment', async (original) => ({
  ...(await original<typeof import('../../api/case-lawyer-assignment')>()),
  getLawyerAssignmentCapability: assignmentApi.getLawyerAssignmentCapability,
}));
vi.mock('../../api/case-routine', () => ({
  getCaseRoutineProfile: api.getCaseRoutineProfile,
  updateCaseRoutineProfile: vi.fn(),
}));
vi.mock('../../api/cases', async (original) => ({
  ...(await original<typeof import('../../api/cases')>()),
  getCase: api.getCase,
  updateCaseStage: api.updateCaseStage,
  updateCaseSectionEdits: api.updateCaseSectionEdits,
  listCases: vi.fn(async () => ({ items: [], counts: {}, total: 0 })),
  listLawyerCases: vi.fn(async () => ({ items: [], counts: {}, total: 0 })),
  listLawyerMatchCandidates: vi.fn(async () => []),
  listCaseSectionEdits: vi.fn(async () => []),
}));
vi.mock('../../api/auth', async (original) => ({
  ...(await original<typeof import('../../api/auth')>()),
  login: api.login,
  getSession: api.getSession,
}));
vi.mock('../../api/leads', async (original) => ({
  ...(await original<typeof import('../../api/leads')>()),
  getLead: vi.fn(async () => {
    throw new ApiError('来源不可读', 403, 'FORBIDDEN');
  }),
  listLeads: vi.fn(async () => ({ items: [], counts: {}, total: 0 })),
}));
vi.mock('../../api/materials', async (original) => ({
  ...(await original<typeof import('../../api/materials')>()),
  listOwnerMaterials: vi.fn(async () => ({ items: [], total: 0 })),
}));
vi.mock('../../api/legacy-attachments', () => ({
  listLegacyAttachments: vi.fn(async () => ({ items: [] })),
  deleteLegacyAttachment: vi.fn(async () => ({ id: 'att-1' })),
  legacyAttachmentContentUrl: (id: string, download = false) =>
    `/api/v1/legacy-attachments/${encodeURIComponent(id)}/content${download ? '?download=1' : ''}`,
}));
vi.mock('../../api/case-files', () => ({
  listCaseFileCatalog: vi.fn(async (caseId: string) => ({
    caseId,
    businessNo: 'CA-1',
    groups: Array.from({ length: 16 }, (_, index) => ({
      id: `group-${index}`,
      name: `分组${index}`,
      files: [],
    })),
    otherFiles: [],
    limits: { maxFiles: 20, maxBytes: 1000000 },
  })),
  exportCaseFiles: vi.fn(async () => ({
    blob: new Blob(),
    filename: 'files.zip',
    results: [],
  })),
}));
vi.mock('../../api/calendar', () => ({
  getCalendarSummary: vi.fn(async () => ({
    metrics: { next30: { count: 0 } },
  })),
}));
vi.mock('../../api/calendar-reminders', () => ({
  listDueReminders: vi.fn(async () => []),
  markReminderRead: vi.fn(),
  registerRefundApplication: vi.fn(),
}));
vi.mock('../../api/organization', () => ({
  getOrganizationManagementContext: vi.fn(async () => ({})),
}));
vi.mock('../../api/lawyer-accounts', () => ({
  listLawyerAccounts: vi.fn(async () => ({ items: [], total: 0 })),
}));
vi.mock('../../api/lawyer-profiles', () => ({
  listLawyerProfiles: vi.fn(async () => ({
    items: [],
    total: 0,
    page: 1,
    pageSize: 1,
  })),
}));
vi.mock('../../api/notary', async (original) => ({
  ...(await original<typeof import('../../api/notary')>()),
  listNotaryOffices: vi.fn(async () => []),
  listNotaryMatters: vi.fn(async () => ({ items: [], counts: {}, total: 0 })),
}));
vi.mock('../../api/settlements', async (original) => ({
  ...(await original<typeof import('../../api/settlements')>()),
  getSettlementContext: vi.fn(async () => ({ read: false, feeRead: false })),
  getCaseSettlement: vi.fn(async () => {
    throw new ApiError('结算无权', 403, 'FORBIDDEN');
  }),
  listFees: vi.fn(async () => ({ items: [], total: 0 })),
}));
vi.mock('../../api/evidence', () => ({
  listEvidence: vi.fn(async () => ({ items: [], total: 0 })),
  getEvidenceSourceGroup: vi.fn(async () => {
    throw new ApiError('证物无权', 403, 'FORBIDDEN');
  }),
}));
vi.mock('../../api/reports', () => ({
  getReportsCapability: vi.fn(async () => ({ canRead: false })),
}));
vi.mock('../../api/deletion-audit', () => ({
  listDeletionAuditLogs: vi.fn(async () => ({
    items: [],
    total: 0,
    page: 1,
    pageSize: 1,
  })),
}));
vi.mock('../../api/ai-settings', () => ({
  getAiSettings: vi.fn(async () => ({ configured: false })),
}));
const session: AuthSession = {
  principalType: 'INTERNAL',
  user: { id: 'user-1', displayName: '操作人员', username: 'reader' },
  department: { id: 'department-1', name: '知产部' },
  departments: [{ id: 'department-1', name: '知产部' }],
  customer: null,
  notaryOffice: null,
  authorizationRevision: 1,
  expiresAt: '2099-01-01T00:00:00.000Z',
  csrfToken: 'synthetic-csrf',
};
let wrapper: ReturnType<typeof mount> | undefined,
  unsubscribe: (() => void) | undefined;
const fetchMock = vi.fn<typeof fetch>();
beforeEach(async () => {
  vi.clearAllMocks();
  setActivePinia(pinia);
  const auth = useAuthStore(pinia);
  auth.$reset();
  auth.session = structuredClone(session);
  auth.restored = true;
  setCsrfToken(session.csrfToken);
  setSessionIdentity(session.user.id);
  api.getCase.mockResolvedValue(structuredClone(detail));
  actualWorkspaceRead.mockResolvedValue(
    structuredClone(closureWorkspaceFixture),
  );
  refundWorkspaceRead.mockResolvedValue({
    caseId: 'case-1',
    inventoryVersionId: null,
    canRecord: true,
    canFollow: false,
    sources: [
      {
        type: 'JUDGMENT',
        id: 'judgment-1',
        trialRoundId: 'round-1',
        label: '一审判决',
        courtNo: null,
      },
    ],
    items: [],
  });
  api.getCaseRoutineProfile.mockResolvedValue({
    revision: 0,
    canEdit: false,
    shopName: null,
    shopExternalId: null,
    remark: null,
    products: [],
  });
  assignmentApi.getLawyerAssignmentCapability.mockResolvedValue({
    canAssign: false,
    reason: 'INVALID_STATE',
    caseVersion: 1,
    currentAssignment: null,
  });
  api.getSession.mockRejectedValue(
    new ApiError('会话已失效', 401, 'UNAUTHORIZED'),
  );
  api.login.mockResolvedValue(structuredClone(session));
  fetchMock.mockImplementation(async (url) => {
    expect(String(url)).toContain('/auth/logout');
    return new Response(null, { status: 204 });
  });
  vi.stubGlobal('fetch', fetchMock);
  // Same unauthorized policy as main.ts; the real HTTP client raises this event.
  unsubscribe = onUnauthorized(() => {
    auth.clear();
    if (router.currentRoute.value.path !== '/login')
      void router.replace({
        path: '/login',
        query: { returnTo: router.currentRoute.value.fullPath },
      });
  });
  await router.push('/health');
  await router.push('/cases/case-1');
  await router.isReady();
  wrapper = mount(App, {
    global: { plugins: [pinia, router] },
  });
  await flushPromises();
  expect(wrapper.text()).toContain(detail.businessNo);
  expect(api.getCase).toHaveBeenCalledTimes(1);
});
afterEach(async () => {
  wrapper?.unmount();
  wrapper = undefined;
  unsubscribe?.();
  unsubscribe = undefined;
  useAuthStore(pinia).clear();
  await router.push('/health');
  await flushPromises();
  vi.unstubAllGlobals();
});

it('drops the execution followup block when the case has nothing to follow up', async () => {
  api.getCase.mockResolvedValue({
    ...structuredClone(detail),
    stage: 'WAITING_COMPLAINT',
    version: 4,
    executionFiling: null,
    executionFilingFollowups: {
      filingId: null,
      canRecordFeedback: false,
      canSubmitSupplement: false,
      feedbacks: [],
      supplements: [],
    },
  });
  await clickMoreAction(wrapper!, 'case-refresh');
  await flushPromises();
  // 没有可办动作、历史或待恢复请求时不占版面。
  expect(
    wrapper!.find('[data-test="execution-filing-followup-panel"]').exists(),
  ).toBe(false);
});

it('omits the litigation refund card and shows defendant in subtitle with 3 glance fields', async () => {
  expect(wrapper!.find('[data-test="case-litigation-refunds"]').exists()).toBe(
    false,
  );
  await openMoreActions(wrapper!);
  expect(wrapper!.find('[data-test="case-refund-entry"]').exists()).toBe(false);
  expect(refundWorkspaceRead).not.toHaveBeenCalled();

  const glanceLabels = wrapper!
    .get('[data-test="workspace-glance"]')
    .findAll('.case-workspace-glance__label')
    .map((el) => el.text());
  expect(glanceLabels).toEqual([
    '标的额（万元）',
    '承办法官／承办律师',
    '判赔／结案金额',
  ]);
  expect(wrapper!.get('.case-workspace-subtitle').text()).toContain('客户甲');
});

it('keeps the supplement recovery actor stable while the authorization context advances', async () => {
  const before = wrapper!.getComponent(CaseDetailsSections);
  expect(before.props('supplementActorKey')).toBe(
    'INTERNAL:user-1:department-1',
  );
  expect(before.props('contextKey')).toContain(':1');
  const auth = useAuthStore(pinia);
  auth.session = { ...auth.session!, authorizationRevision: 2 };
  await flushPromises();
  const after = wrapper!.getComponent(CaseDetailsSections);
  expect(after.props('supplementActorKey')).toBe(
    'INTERNAL:user-1:department-1',
  );
  expect(after.props('contextKey')).toContain(':2');
});

it('keeps the case-series resource discoverable from a readable case detail', async () => {
  // 案件系列收进顶栏「更多操作」下拉。
  await openMoreActions(wrapper!);
  const entry = moreActionItem(wrapper!, 'case-handling-groups-entry');
  expect(entry?.textContent).toContain('案件系列');

  await router.push('/cases/case-1?view=department&page=2&tab=files');
  await flushPromises();
  await openMoreActions(wrapper!);
  const filtered = moreActionItem(wrapper!, 'case-handling-groups-entry');
  expect(filtered?.textContent).toContain('案件系列');
  expect(filtered?.closest('li')).not.toBeNull();
});

it('keeps 案件系列 and 删除 in 更多操作 while omitting 改变开庭时间, 登记或编辑证物, and 刷新', async () => {
  expect(wrapper!.find('[data-test="case-evidence-entry"]').exists()).toBe(
    false,
  );
  await openMoreActions(wrapper!);
  expect(moreActionExists(wrapper!, 'case-handling-groups-entry')).toBe(true);
  expect(moreActionExists(wrapper!, 'case-delete')).toBe(true);
  expect(moreActionExists(wrapper!, 'open-case-evidence-entry')).toBe(false);
  expect(moreActionExists(wrapper!, 'case-refresh')).toBe(false);
  expect(moreActionExists(wrapper!, 'more-action-hearing')).toBe(false);
});

it('does not expose the retired early-archive action even with a legacy capability', async () => {
  api.getCase.mockResolvedValue({
    ...structuredClone(detail),
    canEarlyArchive: true,
  });
  await clickMoreAction(wrapper!, 'case-refresh');
  await flushPromises();
  expect(
    wrapper!.find('[data-test="open-detail-early-archive"]').exists(),
  ).toBe(false);
  await openMoreActions(wrapper!);
  expect(moreActionExists(wrapper!, 'case-handling-groups-entry')).toBe(true);
});

it('offers lawyer assignment once a matched case has no assigned lawyer', async () => {
  assignmentApi.getLawyerAssignmentCapability.mockResolvedValue({
    canAssign: true,
    caseVersion: 4,
    currentAssignment: null,
  });
  api.getCase.mockResolvedValue({
    ...structuredClone(detail),
    stage: 'WAITING_COMPLAINT',
    version: 4,
  });
  await clickMoreAction(wrapper!, 'case-refresh');
  await flushPromises();

  const entry = wrapper!.get('[data-test="case-assign-lawyer-open"]');
  expect(entry.text()).toBe('指派律师');
  expect(
    wrapper!
      .findAll('[data-test="workspace-more-actions"] button')
      .some((button) => button.text() === '指派律师'),
  ).toBe(false);
  expect(wrapper!.find('[data-test="workspace-primary-action"]').exists()).toBe(
    false,
  );

  await entry.trigger('click');
  await flushPromises();
  const form = document.body.querySelector<HTMLElement>(
    '[data-test="case-assign-lawyer-form"]',
  );
  expect(form).not.toBeNull();
  expect(form!.textContent).toContain('本案尚未指派承办律师');
  expect(form!.textContent).toContain('确认指派');
});

it('matches with the already assigned lawyer instead of asking to pick another', async () => {
  api.getCase.mockResolvedValue({
    ...structuredClone(detail),
    stage: 'PENDING_MATCH',
    canMatch: true,
    version: 4,
    defendants: [
      {
        id: 'defendant-1',
        kind: 'PERSON',
        name: '被告甲',
        idNo: null,
        phone: null,
        address: null,
      },
    ],
    lawyers: [
      {
        id: 'lawyer-profile-1',
        fullName: '律师甲',
        lawFirm: '甲律师事务所',
        phone: '13800000000',
        role: 'PRIMARY',
        assignedAt: '2026-11-01T00:00:00.000Z',
      },
    ],
  });
  await clickMoreAction(wrapper!, 'case-refresh');
  await flushPromises();

  // 进入匹配表单。
  const primary = wrapper!.get('[data-test="workspace-primary-action"]');
  expect(primary.text()).toContain('匹配律师');
  await primary.trigger('click');
  await flushPromises();

  const current = document.body.querySelector<HTMLElement>(
    '[data-test="lawyer-current-assignment"]',
  );
  expect(current).not.toBeNull();
  expect(current!.textContent).toContain('律师甲');
  expect(current!.textContent).toContain('甲律师事务所');
  // 已指派时仍允许在候选框里改选，且提交按钮默认显示「完成匹配」。
  expect(
    document.body.querySelector('[data-test="lawyer-select"]'),
  ).not.toBeNull();
  const submit = Array.from(document.body.querySelectorAll('button')).find(
    (button) => button.textContent?.trim() === '完成匹配',
  );
  expect(submit).toBeDefined();
});

it('hides the lawyer entry when the server refuses the assignment capability', async () => {
  api.getCase.mockResolvedValue({
    ...structuredClone(detail),
    stage: 'WAITING_COMPLAINT_CONFIRMATION',
    version: 3,
  });
  await clickMoreAction(wrapper!, 'case-refresh');
  await flushPromises();
  expect(assignmentApi.getLawyerAssignmentCapability).toHaveBeenCalledWith(
    'case-1',
  );
  expect(wrapper!.find('[data-test="case-assign-lawyer-open"]').exists()).toBe(
    false,
  );
});

it('labels the entry as reassignment when the case already has a lawyer', async () => {
  assignmentApi.getLawyerAssignmentCapability.mockResolvedValue({
    canAssign: true,
    caseVersion: 2,
    currentAssignment: {
      id: '55555555-5555-4555-8555-555555555555',
      lawyerProfileId: '66666666-6666-4666-8666-666666666666',
      lawyerAccountId: '77777777-7777-4777-8777-777777777777',
      assignedAt: '2026-11-20T02:00:00.000Z',
    },
  });
  api.getCase.mockResolvedValue({
    ...structuredClone(detail),
    stage: 'WAITING_COMPLAINT',
    version: 2,
    lawyers: [
      {
        id: '66666666-6666-4666-8666-666666666666',
        fullName: '顾言',
        lawFirm: null,
        phone: null,
        role: 'PRIMARY',
        assignedAt: '2026-11-20T02:00:00.000Z',
      },
    ],
  });
  await clickMoreAction(wrapper!, 'case-refresh');
  await flushPromises();
  expect(wrapper!.get('[data-test="case-assign-lawyer-open"]').text()).toBe(
    '变更承办律师',
  );
});

it('offers a backfill entry on a case waiting for archive', async () => {
  assignmentApi.getLawyerAssignmentCapability.mockResolvedValue({
    canAssign: true,
    caseVersion: 9,
    currentAssignment: null,
  });
  api.getCase.mockResolvedValue({
    ...structuredClone(detail),
    stage: 'WAITING_ARCHIVE',
    version: 9,
  });
  await clickMoreAction(wrapper!, 'case-refresh');
  await flushPromises();
  expect(wrapper!.get('[data-test="case-assign-lawyer-open"]').text()).toBe(
    '指派律师',
  );
  expect(assignmentApi.getLawyerAssignmentCapability).toHaveBeenCalledWith(
    'case-1',
  );
});

it('opens routine editing from the selected-case toolbar only after the server grants it', async () => {
  api.getCaseRoutineProfile.mockResolvedValue({
    revision: 0,
    canEdit: true,
    shopName: '店铺',
    shopExternalId: null,
    remark: null,
    products: [],
  });
  await router.push('/health');
  await router.push('/cases/case-1?edit=routine');
  await flushPromises();
  expect(wrapper!.find('[data-test="case-routine-editor"]').exists()).toBe(
    true,
  );
  expect(router.currentRoute.value.query.edit).toBeUndefined();
});

it('shows payment history from the case detail when the list toolbar is unavailable', async () => {
  api.getCase.mockResolvedValue({
    ...structuredClone(detail),
    stage: 'WAITING_ARCHIVE',
    canReadClosurePaymentHistory: true,
    canSupplementPaymentProof: true,
  });
  await clickMoreAction(wrapper!, 'case-refresh');
  await flushPromises();
  expect(wrapper!.find('[data-test="case-additional-actions"]').exists()).toBe(
    true,
  );
  expect(
    wrapper!
      .find(
        '[data-test="case-additional-actions"] [data-case-action="payment-proof"]',
      )
      .exists(),
  ).toBe(true);
  expect(
    wrapper!
      .find(
        '[data-test="case-additional-actions"] [data-case-action="settlement-update"]',
      )
      .exists(),
  ).toBe(false);
});

it('does not open routine editing from a direct URL when the server denies it', async () => {
  await router.push('/health');
  await router.push('/cases/case-1?edit=routine');
  await flushPromises();
  expect(wrapper!.find('[data-test="case-routine-editor"]').exists()).toBe(
    false,
  );
  expect(router.currentRoute.value.query.edit).toBeUndefined();
});

it('logout UI clears the case and reaches login without any new unauthenticated case read', async () => {
  await wrapper!.get('[data-test="logout"]').trigger('click');
  await vi.dynamicImportSettled();
  await flushPromises();
  expect(router.currentRoute.value.path).toBe('/login');
  expect(useAuthStore(pinia).session).toBeNull();
  expect(wrapper!.text()).not.toContain(detail.businessNo);
  expect(wrapper!.find('.case-workspace').exists()).toBe(false);
  expect(wrapper!.find('#username').exists()).toBe(true);
  expect(api.getCase).toHaveBeenCalledTimes(1);
  expect(api.getCaseRoutineProfile).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
it('logout UI retains the signed-in case and actionable error on a failed logout then allows retry', async () => {
  fetchMock.mockResolvedValueOnce(
    new Response(
      JSON.stringify({ code: 'HTTP_ERROR', message: '退出暂不可用' }),
      { status: 503, headers: { 'content-type': 'application/json' } },
    ),
  );
  await wrapper!.get('[data-test="logout"]').trigger('click');
  await flushPromises();
  expect(router.currentRoute.value.path).toBe('/cases/case-1');
  expect(useAuthStore(pinia).session?.user.id).toBe(session.user.id);
  expect(wrapper!.text()).toContain(detail.businessNo);
  expect(wrapper!.get('[data-test="logout-error"]').text()).toContain(
    '退出暂不可用',
  );
  await wrapper!.get('[data-test="logout"]').trigger('click');
  await vi.dynamicImportSettled();
  await flushPromises();
  expect(router.currentRoute.value.path).toBe('/login');
  expect(wrapper!.text()).not.toContain(detail.businessNo);
});
it('logout UI handles a real HTTP401 through unauthorized policy without residual case or error overlay', async () => {
  fetchMock.mockResolvedValueOnce(
    new Response(
      JSON.stringify({ code: 'UNAUTHORIZED', message: '会话已失效' }),
      { status: 401, headers: { 'content-type': 'application/json' } },
    ),
  );
  await wrapper!.get('[data-test="logout"]').trigger('click');
  await vi.dynamicImportSettled();
  await flushPromises();
  expect(router.currentRoute.value.path).toBe('/login');
  expect(useAuthStore(pinia).session).toBeNull();
  expect(wrapper!.text()).not.toContain(detail.businessNo);
  expect(wrapper!.find('[data-test="logout-error"]').exists()).toBe(false);
  expect(api.getCase).toHaveBeenCalledTimes(1);
});
it('logout UI protects back and refresh destinations and supports actual LoginPage return navigation', async () => {
  await router.push('/cases/case-1?tab=files');
  await flushPromises();
  await wrapper!.get('[data-test="logout"]').trigger('click');
  await flushPromises();
  const count = api.getCase.mock.calls.length;
  router.back();
  await flushPromises();
  expect(router.currentRoute.value.path).toBe('/login');
  expect(wrapper!.text()).not.toContain(detail.businessNo);
  useAuthStore(pinia).restored = false;
  await router.push('/cases/case-1?tab=details');
  await flushPromises();
  expect(api.getSession).toHaveBeenCalledTimes(1);
  expect(router.currentRoute.value.path).toBe('/login');
  expect(router.currentRoute.value.query.returnTo).toBe(
    '/cases/case-1?tab=details',
  );
  expect(api.getCase).toHaveBeenCalledTimes(count);
  api.getCase.mockResolvedValue({
    ...structuredClone(detail),
    businessNo: 'CA-RELOGIN',
  });
  await wrapper!.get('#username').setValue('reader');
  await wrapper!.get('#password').setValue('synthetic-password-123');
  await wrapper!.get('form').trigger('submit');
  await flushPromises();
  expect(api.login).toHaveBeenCalledTimes(1);
  expect(router.currentRoute.value.path).toBe('/cases/case-1');
  expect(wrapper!.text()).toContain('CA-RELOGIN');
  expect(wrapper!.text()).not.toContain(detail.businessNo);
});
it('logout UI aborts a pending old case read and cannot restore its content after login redirect', async () => {
  let finishRead: ((value: CaseDetail) => void) | undefined;
  let readSignal: AbortSignal | undefined;
  api.getCase.mockImplementationOnce(
    (_id: string, options: { signal: AbortSignal }) => {
      readSignal = options.signal;
      return new Promise<CaseDetail>((resolve) => {
        finishRead = resolve;
      });
    },
  );
  await router.push('/cases/case-1?action=match');
  await flushPromises();
  expect(api.getCase).toHaveBeenCalledTimes(2);
  await wrapper!.get('[data-test="logout"]').trigger('click');
  await vi.dynamicImportSettled();
  await flushPromises();
  expect(router.currentRoute.value.path).toBe('/login');
  expect(readSignal?.aborted).toBe(true);
  finishRead!(structuredClone(detail));
  await flushPromises();
  expect(router.currentRoute.value.path).toBe('/login');
  expect(wrapper!.text()).not.toContain(detail.businessNo);
  expect(api.getCase).toHaveBeenCalledTimes(2);
});

it.each([401, 503])(
  'logout UI ignores late %s from an old request after same-account session replacement',
  async (status) => {
    let finishLogout: ((response: Response) => void) | undefined;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          finishLogout = resolve;
        }),
    );
    await wrapper!.get('[data-test="logout"]').trigger('click');
    const auth = useAuthStore(pinia);
    auth.session = {
      ...structuredClone(session),
      csrfToken: 'new-session-csrf',
    };
    setCsrfToken('new-session-csrf');
    setSessionIdentity(session.user.id);
    const resetIdentity = vi.spyOn(http, 'setSessionIdentity');
    try {
      finishLogout!(
        new Response(
          JSON.stringify({
            code: status === 401 ? 'UNAUTHORIZED' : 'HTTP_ERROR',
            message: 'old-request-error',
          }),
          { status, headers: { 'content-type': 'application/json' } },
        ),
      );
      await flushPromises();
      expect(auth.session?.csrfToken).toBe('new-session-csrf');
      expect(router.currentRoute.value.path).toBe('/cases/case-1');
      expect(wrapper!.text()).toContain(detail.businessNo);
      expect(wrapper!.find('[data-test="logout-error"]').exists()).toBe(false);
      expect(resetIdentity).not.toHaveBeenCalled();
    } finally {
      resetIdentity.mockRestore();
    }
  },
);

const detail: CaseDetail = {
  id: 'case-1',
  businessNo: 'CA-1',
  stage: 'PENDING_MATCH',
  createdAt: '2026-09-28T00:00:00Z',
  version: 1,
  canMatch: false,
  canRecordClosure: false,
  canCorrectClosure: false,
  canArchive: false,
  canCorrectArchive: false,
  closure: null,
  archive: null,
  courtCaseNo: null,
  department: { id: 'department-1', name: '知产部' },
  customer: { id: 'customer-1', name: '客户甲' },
  rightsHolder: { id: 'holder-1', name: '权利人甲' },
  owner: { id: 'user-1', displayName: '负责人' },
  sourceLead: { id: 'lead-1', businessNo: 'LD-1' },
  sourceNotaryMatter: { id: 'matter-1', businessNo: 'NZ-1' },
  certificate: {
    certificateNo: 'Z-100',
    certificateDate: '2026-09-28',
    issuedAt: '2026-09-28T00:00:00Z',
    needDisclose: false,
    files: [],
    disclosureFiles: [],
  },
  fees: [
    {
      category: 'SAMPLE',
      state: 'KNOWN',
      amount: '12.00',
      sourceType: 'NOTARY_MATTER_EVIDENCE',
      sourceId: 'evidence-1',
    },
  ],
  defendants: [],
  lawyers: [],
  matchedAt: null,
  matchedOn: null,
  canSubmitComplaint: false,
  canConfirmComplaint: false,
  canMailComplaint: false,
  canSubmitFiling: false,
  canRegisterAcceptance: false,
  canUploadAcceptanceMaterials: false,
  canScheduleHearing: false,
  canCorrectHearing: false,
  canRegisterJudgment: false,
  canCorrectJudgment: false,
  canSaveSecondInstance: false,
  canRegisterSecondInstanceResult: false,
  canRevokeSecondInstanceResult: false,
  canSubmitExecution: false,
  canChooseJudgmentNextStep: false,
  canRevokeJudgmentNextStep: false,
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
  executionSubmission: { current: null, submissions: [], availableFiles: [] },
  canConfirmExecution: false,
  canMailExecution: false,
  canSubmitExecutionFiling: false,
  canFinishExecution: false,
  executionConfirmation: null,
  executionMailing: null,
  executionFiling: null,
  executionFinish: null,
};

it('shows settlement cards on #fees tab while hiding the legacy fee details and bottom actual section', async () => {
  await router.push('/health');
  api.getCase.mockResolvedValue({ ...detail, stage: 'ARCHIVED' });
  actualWorkspaceRead.mockResolvedValue({
    ...closureWorkspaceFixture,
    caseId: detail.id,
    stage: 'ARCHIVED',
    actualRegistrationLawyers: [],
    actual: {
      connection: 'CONNECTED',
      scope: 'CASE',
      customerReceiptState: 'RECORDED',
      lawyerInvoiceState: 'RECORDED',
      customerReceivedAmount: '12.34',
      lawyerInvoicedAmount: '4.56',
    },
  });
  await router.push('/cases/case-1?tab=fees');
  await flushPromises();
  expect(wrapper!.get('[data-test="case-read-only"]').text()).toContain(
    '案件已归档；普通资料和费用操作可从对应入口办理。',
  );
  expect(wrapper!.get('[data-test="case-read-only"]').text()).not.toContain(
    '当前账号不能办理此案',
  );
  const feesPanel = wrapper!.get('#v-0-panel-fees');
  expect(feesPanel.find('.case-workspace-fees').exists()).toBe(false);
  expect(feesPanel.text()).not.toContain('金额来源与历史');
  expect(feesPanel.text()).not.toContain('案件收付明细');
  expect(feesPanel.text()).not.toContain('实际回款与律师开票');
  const financePanel = wrapper!.getComponent(CaseFinancePanel);
  expect(financePanel.props('actualSummary')).toEqual({
    state: 'READY',
    scope: 'CASE',
    customerReceiptState: 'RECORDED',
    lawyerInvoiceState: 'RECORDED',
    customerReceivedAmount: '12.34',
    lawyerInvoicedAmount: '4.56',
  });
});

it('renders 2-field disclosure card and dialog, shortens product links, and lets defendant kind be edited without reason input', async () => {
  await router.push('/health');
  api.getCase.mockResolvedValue({
    ...structuredClone(detail),
    defendants: [
      {
        id: 'def-1',
        kind: 'PERSON',
        name: '张三',
        idNo: '110101199001010011',
        phone: '13800138000',
        address: '北京市东城区',
        legalRepresentative: null,
      },
    ],
    recordEdits: {
      canUpdateDefendantContact: true,
      canCorrectAcceptance: false,
      canRecordOrCorrectHearing: false,
      canSaveOrCorrectSecondInstance: false,
      canCorrectJudgment: false,
      canCorrectExecution: false,
      canCorrectClosure: false,
      canCorrectArchive: false,
      defendantContacts: [
        { defendantId: 'def-1', contactRevision: 1, history: [] },
      ],
      acceptanceCorrections: [],
      secondInstanceAcceptances: [],
    } as NonNullable<CaseDetail['recordEdits']>,
    legacyProducts: [
      {
        legacyTortId: 'tort-1',
        title: '测试商品',
        url: 'https://mobile.yangkeduo.com/goods.html?goods_id=672930765691&refer_page_name=mall',
        quantity: '10',
        unitPrice: '19.90',
        commentCount: '5',
        estimatedAmount: '199.00',
      },
      {
        legacyTortId: 'tort-2',
        title: '线下门店商品',
        url: '济阳区济北街道富阳街 24 号',
        quantity: '0',
        unitPrice: '40.00',
        commentCount: '0',
        estimatedAmount: '0.00',
      },
    ],
    disclosure: {
      id: 'disc-1',
      license: null,
      entityName: null,
      address: null,
      entityType: null,
      idNumber: null,
      legalPerson: null,
      phone: null,
      emergencyPhone: null,
      extraInfo: '已提交平台披露申请',
      salesAmount: null,
      disclosedOn: null,
    },
  });
  await router.push('/cases/case-1');
  await flushPromises();

  const card = wrapper!.get('[data-test="case-disclosure-card"]');
  const infoField = card.get('[data-test="disclosure-info-field"]');
  expect(infoField.text()).toContain('已提交平台披露申请');
  expect(infoField.get('dd').classes()).toContain('disclosure-info-text');
  expect(card.get('[data-test="disclosure-files-field"]').text()).toContain(
    '披露文件',
  );

  expect(
    wrapper!.get('[data-test="case-legacy-products"] table').classes(),
  ).toContain('case-products-table');
  const link = wrapper!.get('a.product-link-ellipsis');
  expect(link.text().length).toBeLessThanOrEqual(27);
  expect(link.attributes('href')).toContain('goods_id=672930765691');
  // 非 http(s) 的地址文本不能渲染成链接。
  expect(wrapper!.findAll('a.product-link-ellipsis')).toHaveLength(1);
  expect(wrapper!.get('[data-test="product-link-text"]').text()).toContain(
    '济阳区济北街道',
  );

  const editBtn = wrapper!
    .findAll('button')
    .find((btn) => btn.text().trim() === '编辑披露信息');
  expect(editBtn).toBeDefined();
  await editBtn!.trigger('click');
  await flushPromises();

  expect(wrapper!.find('[data-test="disclosure-info-input"]').exists()).toBe(
    true,
  );
  expect(wrapper!.find('[data-test="disclosure-file-input"]').exists()).toBe(
    true,
  );

  const caseInfoSection = wrapper!.get('[data-section="case-info"]');
  await caseInfoSection.get('.case-workspace-section__edit').trigger('click');
  await flushPromises();

  expect(wrapper!.find('[data-test="case-info-reason"]').exists()).toBe(false);
  expect(
    caseInfoSection.find('[data-test="case-legacy-inline-editor"]').exists(),
  ).toBe(false);
  const kindSelect = caseInfoSection.get('[data-test="edit-field-被告类型"]');
  expect(kindSelect.element.tagName).toBe('SELECT');
  expect(kindSelect.findAll('option').map((option) => option.text())).toEqual([
    '自然人',
    '法人/个体',
  ]);
  await kindSelect.setValue('ORGANIZATION');
  await flushPromises();
  expect(
    caseInfoSection.find('[data-test="edit-field-法定代表人姓名"]').exists(),
  ).toBe(true);
});

it('edits 案件进展 inline in case-info and edits current 执行信息 card fields inline without legacy form', async () => {
  await router.push('/health');
  api.getCaseRoutineProfile.mockResolvedValue({
    revision: 0,
    canEdit: true,
    shopName: null,
    shopExternalId: null,
    remark: null,
    products: [],
  });
  api.updateCaseStage.mockResolvedValue({
    id: detail.id,
    stage: 'WAITING_HEARING',
    version: 2,
    auditEventId: 'audit-stage',
  });
  api.updateCaseSectionEdits.mockResolvedValue({
    id: detail.id,
    updatedCount: 2,
    auditEventId: 'audit-exec',
  });
  api.getCase.mockResolvedValue({
    ...structuredClone(detail),
    stage: 'EXECUTING',
  });
  await router.push('/cases/case-1');
  await flushPromises();

  const caseInfoSection = wrapper!.get('[data-section="case-info"]');
  await caseInfoSection.get('.case-workspace-section__edit').trigger('click');
  await flushPromises();
  const stageSelect = caseInfoSection.get('[data-test="edit-field-案件进展"]');
  expect(stageSelect.element.tagName).toBe('SELECT');
  await stageSelect.setValue('WAITING_HEARING');
  await wrapper!.get('[data-test="case-info-save"]').trigger('click');
  await flushPromises();
  expect(api.updateCaseStage).toHaveBeenCalledWith(detail.id, {
    stage: 'WAITING_HEARING',
  });

  const executionSection = wrapper!.get('[data-section="execution"]');
  expect(executionSection.find('[data-test="supplement-menu"]').exists()).toBe(
    false,
  );
  await executionSection.get('.case-workspace-section__edit').trigger('click');
  await flushPromises();
  expect(
    executionSection.find('[data-test="case-legacy-inline-editor"]').exists(),
  ).toBe(false);
  await executionSection
    .get('[data-test="edit-field-执行立案日期"]')
    .setValue('2026-11-12');
  await executionSection
    .get('[data-test="edit-field-执行案号"]')
    .setValue('（2026）粤0304执99号');
  await executionSection
    .get('[data-test="execution-info-save"]')
    .trigger('click');
  await flushPromises();
  expect(api.updateCaseSectionEdits).toHaveBeenCalledWith(detail.id, {
    section: 'execution',
    fields: {
      executionOn: '2026-11-12',
      executionNo: '（2026）粤0304执99号',
    },
  });
});
