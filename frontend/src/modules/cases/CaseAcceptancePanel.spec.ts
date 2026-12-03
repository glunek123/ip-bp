import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/http';
import type { CaseWorkflowItem } from '../../api/cases';
import { workflowChangedEvent } from '../../app/workflow-events';
import CaseAcceptancePanel from './CaseAcceptancePanel.vue';

const api = vi.hoisted(() => ({
  registerCaseAcceptance: vi.fn(),
  advanceCaseHearingNow: vi.fn(),
  caseAcceptanceDraft: vi.fn(),
  listFilingCourts: vi.fn(),
  todayShanghai: vi.fn(() => '2026-10-06'),
  uploadMaterialFile: vi.fn(),
  downloadMaterialVersion: vi.fn(),
  createFee: vi.fn(),
}));
vi.mock('../../api/cases', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/cases')>()),
  registerCaseAcceptance: api.registerCaseAcceptance,
  advanceCaseHearingNow: api.advanceCaseHearingNow,
  caseAcceptanceDraft: api.caseAcceptanceDraft,
  listFilingCourts: api.listFilingCourts,
  todayShanghai: api.todayShanghai,
}));
vi.mock('../../api/settlements', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/settlements')>()),
  createFee: api.createFee,
}));
vi.mock('../../api/materials', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/materials')>()),
  uploadMaterialFile: api.uploadMaterialFile,
  downloadMaterialVersion: api.downloadMaterialVersion,
}));
const aiApi = vi.hoisted(() => ({
  getCaseAiExtractionStatus: vi.fn(async () => ({
    enabled: true,
    maxPages: 8,
    supportedScenes: [
      'CASE_HEARING_SUMMONS' as const,
      'CASE_ACCEPTANCE_NOTICE' as const,
    ],
  })),
  extractCaseDocument: vi.fn(),
}));
vi.mock('../../api/case-ai-extraction', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/case-ai-extraction')>()),
  getCaseAiExtractionStatus: aiApi.getCaseAiExtractionStatus,
  extractCaseDocument: aiApi.extractCaseDocument,
}));
vi.mock('../../components/ai/pdf-to-images', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../../components/ai/pdf-to-images')
  >()),
  compressImageToJpeg: vi.fn(async (file: File, page: number) => ({
    page,
    file,
  })),
}));

type TestItem = CaseWorkflowItem & {
  filingSubmission: { submittedAt: string } | null;
  origin?: import('../../api/cases').CaseOrigin;
};
const baseItem: TestItem = {
  id: 'case-1',
  stage: 'WAITING_FORMAL_ACCEPTANCE',
  version: 6,
  canSubmitComplaint: false,
  canConfirmComplaint: false,
  canMailComplaint: false,
  canMailExecution: false,
  canSubmitExecutionFiling: false,
  canFinishExecution: false,
  canSubmitFiling: false,
  canRegisterAcceptance: true,
  canUploadAcceptanceMaterials: true,
  acceptance: null,
  acceptanceMaterials: {
    ACCEPTANCE_NOTICE: { available: [], frozen: [], later: [] },
    PAYMENT_LIST: { available: [], frozen: [], later: [] },
    SERVICE_DOCUMENT: { available: [], frozen: [], later: [] },
  },
  filingSubmission: {
    submittedAt: '2026-10-01',
  },
  complaint: null,
  complaintConfirmation: null,
  complaintMailing: null,
};
const acceptedFact: NonNullable<TestItem['acceptance']> = {
  id: '80000000-0000-4000-8000-000000000031',
  trialRoundId: '80000000-0000-4000-8000-000000000032',
  acceptedAt: '2026-10-05',
  courtCaseNo: '甲0101民初1号',
  court: null,
  recordedAt: '2026-10-06T01:00:00.000Z',
  files: [
    {
      category: 'ACCEPTANCE_NOTICE',
      materialId: 'material-notice',
      contentVersionId: 'version-notice',
      originalFilename: '受理通知书.pdf',
      mimeType: 'application/pdf',
    },
  ],
};

let workflowRefreshCount = 0;
function recordWorkflowRefresh(): void {
  workflowRefreshCount += 1;
}

beforeEach(() => {
  workflowRefreshCount = 0;
  window.addEventListener(workflowChangedEvent, recordWorkflowRefresh);
  vi.resetAllMocks();
  api.todayShanghai.mockReturnValue('2026-10-06');
  api.caseAcceptanceDraft.mockResolvedValue({
    version: baseItem.version,
    draft: null,
  });
  api.listFilingCourts.mockResolvedValue([
    { id: '80000000-0000-4000-8000-000000000041', name: '真实受理法院' },
  ]);
  api.registerCaseAcceptance.mockResolvedValue({
    id: 'case-1',
    stage: 'WAITING_HEARING',
    version: 7,
    acceptedAt: '2026-10-05',
    courtCaseNo: '甲0101民初1号',
    court: null,
    recordedAt: '2026-10-06T01:00:00.000Z',
  });
  api.uploadMaterialFile.mockImplementation(async ({ category, file }) => ({
    materialId: `material-${file.name}`,
    contentVersionId: `version-${file.name}`,
    originalFilename: file.name,
    mimeType: file.type,
    purpose: category,
  }));
});
afterEach(() => {
  window.removeEventListener(workflowChangedEvent, recordWorkflowRefresh);
});

function mountPanel(item = baseItem, contextKey = 'INTERNAL:user-1:1') {
  return mount(CaseAcceptancePanel, {
    props: { item, contextKey },
  });
}

async function chooseFile(
  wrapper: ReturnType<typeof mount>,
  selector: string,
  file: File,
) {
  const input = wrapper.get(selector);
  Object.defineProperty(input.element, 'files', {
    configurable: true,
    value: [file],
  });
  await input.trigger('change');
  await flushPromises();
}

describe('case acceptance panel', () => {
  it('requires the actual date and court case number but allows registration without optional files', async () => {
    const wrapper = mountPanel();
    await flushPromises();
    expect(wrapper.text()).toContain('受理日期');
    expect(wrapper.text()).toContain('法院案号');
    expect(wrapper.text()).toContain('可后补');
    expect(wrapper.text()).toContain('填写日期与案号即进入待开庭');
    expect(
      (
        wrapper.get('[data-test="acceptance-register"]')
          .element as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    await wrapper
      .get('[data-test="acceptance-accepted-at"]')
      .setValue('2026-10-05');
    await wrapper
      .get('[data-test="acceptance-court-case-no"]')
      .setValue(' 甲0101民初1号 ');
    expect(
      (
        wrapper.get('[data-test="acceptance-register"]')
          .element as HTMLButtonElement
      ).disabled,
    ).toBe(false);
    await wrapper.get('[data-test="acceptance-register"]').trigger('click');
    await flushPromises();
    expect(api.registerCaseAcceptance).toHaveBeenCalledWith(
      'case-1',
      expect.objectContaining({
        expectedVersion: 6,
        acceptedAt: '2026-10-05',
        courtCaseNo: '甲0101民初1号',
      }),
      'internal',
    );
    expect(api.registerCaseAcceptance.mock.calls[0]?.[1]).not.toHaveProperty(
      'courtId',
    );
    expect(wrapper.text()).toContain('正式立案登记已完成');
    expect(wrapper.emitted('changed')).toHaveLength(1);
    expect(wrapper.emitted('refresh')).toBeUndefined();
    expect(workflowRefreshCount).toBe(1);
  });

  it('registers the court hearing and disclosure together with the acceptance', async () => {
    const wrapper = mountPanel();
    await flushPromises();
    await wrapper
      .get('[data-test="acceptance-accepted-at"]')
      .setValue('2026-10-05');
    await wrapper
      .get('[data-test="acceptance-court-case-no"]')
      .setValue('甲0101民初1号');
    await wrapper
      .get('[data-test="acceptance-hearing-place"]')
      .setValue(' 第三法庭 ');
    await wrapper
      .get('[data-test="acceptance-judge-name"]')
      .setValue(' 承办法官甲 ');
    await wrapper
      .get('[data-test="acceptance-disclosure-text"]')
      .setValue(' 法院披露的被告经营信息 ');
    await chooseFile(
      wrapper,
      '[data-test="acceptance-disclosure-files"]',
      new File(['pdf'], '披露附件.pdf', { type: 'application/pdf' }),
    );
    expect(api.uploadMaterialFile).toHaveBeenCalledWith(
      expect.objectContaining({
        ownerType: 'CASE',
        ownerId: 'case-1',
        category: 'CASE_COURT_DISCLOSURE_ATTACHMENT',
        purpose: 'CASE_COURT_DISCLOSURE_ATTACHMENT',
      }),
    );
    expect(
      wrapper.get('[data-test="acceptance-disclosure-list"]').text(),
    ).toContain('披露附件.pdf');
    // 开庭日期不得早于受理日期。
    await wrapper
      .get('[data-test="acceptance-hearing-at"]')
      .setValue('2026-10-04');
    expect(
      (
        wrapper.get('[data-test="acceptance-register"]')
          .element as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    await wrapper
      .get('[data-test="acceptance-hearing-at"]')
      .setValue('2026-11-20');
    expect(
      (
        wrapper.get('[data-test="acceptance-register"]')
          .element as HTMLButtonElement
      ).disabled,
    ).toBe(false);
    await wrapper.get('[data-test="acceptance-register"]').trigger('click');
    await flushPromises();
    expect(api.registerCaseAcceptance).toHaveBeenCalledWith(
      'case-1',
      expect.objectContaining({
        acceptedAt: '2026-10-05',
        hearingAt: '2026-11-20',
        hearingPlace: '第三法庭',
        judgeName: '承办法官甲',
        courtDisclosureText: '法院披露的被告经营信息',
        courtDisclosureContentVersionIds: ['version-披露附件.pdf'],
      }),
      'internal',
    );
  });

  it('keeps the same idempotent request after an unknown result and retries it unchanged', async () => {
    api.registerCaseAcceptance
      .mockRejectedValueOnce(new ApiError('timeout', 0, 'TIMEOUT'))
      .mockResolvedValueOnce({
        id: 'case-1',
        stage: 'WAITING_HEARING',
        version: 7,
        acceptedAt: '2026-10-05',
        courtCaseNo: '甲0101民初1号',
        recordedAt: '2026-10-06T01:00:00.000Z',
      });
    const wrapper = mountPanel();
    await wrapper
      .get('[data-test="acceptance-accepted-at"]')
      .setValue('2026-10-05');
    await wrapper
      .get('[data-test="acceptance-court-case-no"]')
      .setValue('甲0101民初1号');
    expect(
      (
        wrapper.get('[data-test="acceptance-register"]')
          .element as HTMLButtonElement
      ).disabled,
    ).toBe(false);
    await wrapper.get('[data-test="acceptance-register"]').trigger('click');
    await flushPromises();
    expect(api.registerCaseAcceptance).toHaveBeenCalledTimes(1);
    expect(wrapper.text()).toContain('登记结果暂时未知');
    const original = api.registerCaseAcceptance.mock.calls[0];
    await wrapper.get('[data-test="acceptance-retry"]').trigger('click');
    await flushPromises();
    expect(api.registerCaseAcceptance).toHaveBeenCalledTimes(2);
    expect(api.registerCaseAcceptance.mock.calls[1]).toEqual(original);
  });

  it('submits external acceptance without rendering a duplicate court field', async () => {
    const item: TestItem = {
      ...baseItem,
      filingSubmission: null,
      origin: {
        kind: 'EXTERNAL_ENTRY',
        entryId: '80000000-0000-4000-8000-000000000042',
        entryKind: 'EXTERNAL_TRANSFER',
        initialStage: 'WAITING_FORMAL_ACCEPTANCE',
        stageReachedOn: '2026-10-02',
        source: '外部系统',
        reason: '迁入在办案件',
        recordedAt: '2026-10-06T01:00:00.000Z',
        recordedByUserId: '80000000-0000-4000-8000-000000000043',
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
    const wrapper = mountPanel(item);
    await flushPromises();
    expect(api.listFilingCourts).not.toHaveBeenCalled();
    expect(wrapper.find('[data-test="acceptance-court-id"]').exists()).toBe(
      false,
    );
    expect(
      (
        wrapper.get('[data-test="acceptance-register"]')
          .element as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    await wrapper
      .get('[data-test="acceptance-accepted-at"]')
      .setValue('2026-10-03');
    await wrapper
      .get('[data-test="acceptance-court-case-no"]')
      .setValue('真实案号');
    expect(
      (
        wrapper.get('[data-test="acceptance-register"]')
          .element as HTMLButtonElement
      ).disabled,
    ).toBe(false);
    await wrapper.get('[data-test="acceptance-register"]').trigger('click');
    await flushPromises();
    expect(api.registerCaseAcceptance).toHaveBeenCalledWith(
      'case-1',
      expect.objectContaining({
        acceptedAt: '2026-10-03',
        courtCaseNo: '真实案号',
      }),
      'internal',
    );
    expect(api.registerCaseAcceptance.mock.calls[0]?.[1]).not.toHaveProperty(
      'courtId',
    );
  });

  it.each(['version-selected', 'version-other'])(
    'keeps an unknown request after a same-value registration with frozen %s is observed',
    async (frozenVersionId) => {
      api.registerCaseAcceptance
        .mockRejectedValueOnce(new ApiError('timeout', 0, 'TIMEOUT'))
        .mockRejectedValueOnce(
          new ApiError('changed', 409, 'VERSION_CONFLICT'),
        );
      const selectedFile = {
        materialId: 'material-selected',
        contentVersionId: 'version-selected',
        originalFilename: '本次选择.pdf',
        mimeType: 'application/pdf',
      };
      const item: TestItem = {
        ...baseItem,
        acceptanceMaterials: {
          ...baseItem.acceptanceMaterials,
          ACCEPTANCE_NOTICE: {
            available: [selectedFile],
            frozen: [],
            later: [],
          },
        },
      };
      const wrapper = mountPanel(item);
      await wrapper
        .get('[data-test="acceptance-accepted-at"]')
        .setValue('2026-10-05');
      await wrapper
        .get('[data-test="acceptance-court-case-no"]')
        .setValue('甲0101民初1号');
      await wrapper.get('input[type="checkbox"]').setValue(true);
      await wrapper.get('[data-test="acceptance-register"]').trigger('click');
      await flushPromises();
      const originalRequest = api.registerCaseAcceptance.mock.calls[0];
      expect(originalRequest?.[1].acceptanceNoticeContentVersionIds).toEqual([
        'version-selected',
      ]);

      const observed: TestItem = {
        ...item,
        stage: 'WAITING_HEARING',
        version: 7,
        canRegisterAcceptance: false,
        acceptance: acceptedFact,
        acceptanceMaterials: {
          ...item.acceptanceMaterials,
          ACCEPTANCE_NOTICE: {
            available: [],
            frozen: [{ ...selectedFile, contentVersionId: frozenVersionId }],
            later: [],
          },
        },
      };
      await wrapper.setProps({ item: observed });
      expect(wrapper.text()).toContain('本次提交结果尚未确认');
      expect(wrapper.text()).not.toContain('正式立案登记已完成');
      expect(wrapper.find('[data-test="acceptance-retry"]').exists()).toBe(
        true,
      );
      expect(wrapper.emitted('changed')).toBeUndefined();
      expect(workflowRefreshCount).toBe(1);
      await wrapper.setProps({ item: { ...observed } });
      expect(workflowRefreshCount).toBe(1);

      await wrapper.get('[data-test="acceptance-retry"]').trigger('click');
      await flushPromises();
      expect(api.registerCaseAcceptance.mock.calls[1]).toEqual(originalRequest);
      expect(wrapper.text()).toContain('案件阶段或版本已变化');
      expect(wrapper.text()).not.toContain('正式立案登记已完成');
      wrapper.unmount();
    },
  );

  it('refreshes workflow counts when a hearing record is observed before the POST becomes unknown', async () => {
    let rejectRegistration!: () => void;
    api.registerCaseAcceptance.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        rejectRegistration = () =>
          reject(new ApiError('timeout', 0, 'TIMEOUT'));
      }),
    );
    const wrapper = mountPanel();
    await wrapper
      .get('[data-test="acceptance-accepted-at"]')
      .setValue('2026-10-05');
    await wrapper
      .get('[data-test="acceptance-court-case-no"]')
      .setValue('甲0101民初1号');
    await wrapper.get('[data-test="acceptance-register"]').trigger('click');
    await wrapper.setProps({
      item: {
        ...baseItem,
        stage: 'WAITING_HEARING',
        version: 7,
        canRegisterAcceptance: false,
        acceptance: acceptedFact,
      },
    });
    rejectRegistration();
    await flushPromises();
    expect(workflowRefreshCount).toBe(1);
    expect(wrapper.find('[data-test="acceptance-retry"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('本次提交结果尚未确认');
    expect(wrapper.emitted('changed')).toBeUndefined();
    wrapper.unmount();
  });

  it('ignores a material upload that completes after the active account changes', async () => {
    let resolveUpload!: (value: {
      materialId: string;
      contentVersionId: string;
      originalFilename: string;
      mimeType: string;
    }) => void;
    api.uploadMaterialFile.mockReturnValueOnce(
      new Promise((resolve) => (resolveUpload = resolve)),
    );
    const wrapper = mountPanel();
    await chooseFile(
      wrapper,
      '[data-test="acceptance-material-input-ACCEPTANCE_NOTICE"]',
      new File(['notice'], '受理通知.pdf', { type: 'application/pdf' }),
    );
    await wrapper.setProps({ contextKey: 'INTERNAL:user-2:1' });
    resolveUpload({
      materialId: 'material-late',
      contentVersionId: 'version-late',
      originalFilename: '迟到.pdf',
      mimeType: 'application/pdf',
    });
    await flushPromises();
    expect(wrapper.text()).not.toContain('迟到.pdf');
  });

  it('moves a just-uploaded local file out of available when the server marks it later', async () => {
    const wrapper = mountPanel();
    await chooseFile(
      wrapper,
      '[data-test="acceptance-material-input-ACCEPTANCE_NOTICE"]',
      new File(['notice'], '后补通知.pdf', { type: 'application/pdf' }),
    );
    const laterFile = {
      materialId: 'material-后补通知.pdf',
      contentVersionId: 'version-后补通知.pdf',
      originalFilename: '后补通知.pdf',
      mimeType: 'application/pdf',
    };
    await wrapper.setProps({
      item: {
        ...baseItem,
        stage: 'WAITING_HEARING',
        canRegisterAcceptance: false,
        acceptance: acceptedFact,
        acceptanceMaterials: {
          ...baseItem.acceptanceMaterials,
          ACCEPTANCE_NOTICE: {
            available: [],
            frozen: [],
            later: [laterFile],
          },
        },
      },
    });

    const later = wrapper
      .findAll('h4')
      .find((heading) => heading.text().includes('受理后补传材料'));
    expect(later).toBeDefined();
    expect(
      wrapper
        .findAll('li')
        .filter((item) => item.text().includes('后补通知.pdf')),
    ).toHaveLength(1);
    expect(later!.element.nextElementSibling?.textContent).toContain(
      '后补通知.pdf',
    );
  });

  it('preserves entered acceptance details and selection when the same case refreshes', async () => {
    const availableFile = {
      materialId: 'material-available',
      contentVersionId: 'version-available',
      originalFilename: '未选通知.pdf',
      mimeType: 'application/pdf',
    };
    const item = {
      ...baseItem,
      acceptanceMaterials: {
        ...baseItem.acceptanceMaterials,
        ACCEPTANCE_NOTICE: {
          available: [availableFile],
          frozen: [],
          later: [],
        },
      },
    } satisfies TestItem;
    const wrapper = mountPanel(item);
    await wrapper
      .get('[data-test="acceptance-accepted-at"]')
      .setValue('2026-10-05');
    await wrapper
      .get('[data-test="acceptance-court-case-no"]')
      .setValue('甲0101民初2号');
    await wrapper.get('input[type="checkbox"]').setValue(true);

    await wrapper.setProps({
      item: {
        ...item,
        acceptanceMaterials: {
          ...item.acceptanceMaterials,
          ACCEPTANCE_NOTICE: {
            available: [availableFile],
            frozen: [],
            later: [],
          },
        },
      },
    });

    expect(
      (
        wrapper.get('[data-test="acceptance-court-case-no"]')
          .element as HTMLInputElement
      ).value,
    ).toBe('甲0101民初2号');
    expect(
      (wrapper.get('input[type="checkbox"]').element as HTMLInputElement)
        .checked,
    ).toBe(true);
  });
  it('issues the litigation fee from the acceptance card', async () => {
    api.createFee.mockResolvedValue({ id: 'fee-1', version: 1 });
    const wrapper = mountPanel();
    await flushPromises();
    await wrapper.get('[data-test="acceptance-fee-issue"]').trigger('click');
    const dialog = wrapper.get('[data-test="acceptance-fee-dialog"]');
    expect(
      (dialog.get('input[readonly]').element as HTMLInputElement).value,
    ).toBe('诉讼费');
    expect(
      (
        wrapper.get('[data-test="acceptance-fee-confirm"]')
          .element as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    await wrapper.get('[data-test="acceptance-fee-amount"]').setValue('6500');
    await wrapper.get('[data-test="acceptance-fee-confirm"]').trigger('click');
    await flushPromises();
    expect(api.createFee).toHaveBeenCalledWith(
      expect.objectContaining({
        caseId: 'case-1',
        type: '诉讼费',
        direction: '支出',
        amount: '6500',
        status: '发起',
        feeDate: '2026-10-06',
      }),
    );
    expect(wrapper.find('[data-test="acceptance-fee-dialog"]').exists()).toBe(
      false,
    );
  });

  it('renders and allows saving hearing info when dockActions is true with delayed or absent drawer footer', async () => {
    const waitingHearingItem = {
      ...baseItem,
      stage: 'WAITING_HEARING' as const,
      canRegisterAcceptance: false,
      canUploadAcceptanceMaterials: true,
      acceptance: acceptedFact,
    };
    const wrapper = mount(CaseAcceptancePanel, {
      props: {
        item: waitingHearingItem as never,
        contextKey: 'INTERNAL:user-1:1',
        dockActions: true,
      },
    });
    await flushPromises();
    expect(wrapper.find('[data-test="acceptance-hearing-save"]').exists()).toBe(
      true,
    );

    wrapper.unmount();
    const host = document.createElement('div');
    host.setAttribute('data-workflow-footer-actions', '');
    document.body.appendChild(host);
    try {
      const docked = mount(CaseAcceptancePanel, {
        props: {
          item: waitingHearingItem as never,
          contextKey: 'INTERNAL:user-1:2',
          dockActions: true,
        },
      });
      await flushPromises();
      expect(
        host.querySelector('[data-test="acceptance-hearing-save"]'),
      ).not.toBeNull();
      docked.unmount();
    } finally {
      host.remove();
    }
  });

  it('allows advancing a due same-day hearing to WAITING_JUDGMENT manually', async () => {
    api.advanceCaseHearingNow.mockResolvedValue({
      id: 'case-1',
      stage: 'WAITING_JUDGMENT',
      version: 7,
      arrangementId: 'arr-1',
      hearingAt: '2026-10-06',
      recordedAt: '2026-10-06T02:00:00.000Z',
    });
    const waitingHearingItem = {
      ...baseItem,
      stage: 'WAITING_HEARING' as const,
      canRegisterAcceptance: false,
      canUploadAcceptanceMaterials: true,
      canScheduleHearing: true,
      acceptance: acceptedFact,
      hearing: {
        currentArrangement: {
          hearingAt: '2026-10-06',
          hearingPlace: '第一法庭',
          judgeName: '张法官',
        },
      },
    };
    const wrapper = mount(CaseAcceptancePanel, {
      props: {
        item: waitingHearingItem as never,
        contextKey: 'INTERNAL:user-1:3',
      },
    });
    await flushPromises();
    const advanceBtn = wrapper.get('[data-test="acceptance-hearing-advance"]');
    await advanceBtn.trigger('click');
    await flushPromises();
    expect(api.advanceCaseHearingNow).toHaveBeenCalledWith('case-1', 6);
    expect(workflowRefreshCount).toBe(1);
    wrapper.unmount();
  });

  it('fills empty acceptance fields from AI candidate without overwriting existing acceptedAt by default or auto-submitting', async () => {
    aiApi.extractCaseDocument.mockResolvedValueOnce({
      logId: 'log-acc-1',
      scene: 'CASE_ACCEPTANCE_NOTICE',
      hasCaseNoMismatch: false,
      caseMismatches: [],
      warnings: [],
      durationMs: 900,
      fields: [
        {
          key: 'courtCaseNo',
          label: '法院案号',
          value: '(2026)浙0102民初6688号',
          sourcePage: 1,
          sourceQuote: '(2026)浙0102民初6688号',
          note: null,
        },
        {
          key: 'acceptedAt',
          label: '立案受理日期',
          value: '2026-10-05',
          sourcePage: 1,
          sourceQuote: '2026年10月5日',
          note: null,
        },
        {
          key: 'judgeName',
          label: '承办法官',
          value: '周法官',
          sourcePage: 1,
          sourceQuote: '承办法官：周法官',
          note: null,
        },
      ],
    });

    const wrapper = mount(CaseAcceptancePanel, {
      props: { item: baseItem, contextKey: 'INTERNAL:user-1:1' },
    });
    await flushPromises();

    const fileInput = wrapper.get('[data-test="ai-file-input"]');
    const img = new File(['abc'], 'notice.jpg', { type: 'image/jpeg' });
    Object.defineProperty(fileInput.element, 'files', {
      value: [img],
      configurable: true,
    });
    await fileInput.trigger('change');
    await flushPromises();

    // acceptedAt 默认已有今日值，不应默认勾选覆盖
    expect(
      (
        wrapper.get('[data-test="ai-candidate-checkbox-acceptedAt"]')
          .element as HTMLInputElement
      ).checked,
    ).toBe(false);
    expect(
      (
        wrapper.get('[data-test="ai-candidate-checkbox-courtCaseNo"]')
          .element as HTMLInputElement
      ).checked,
    ).toBe(true);

    await wrapper.get('[data-test="ai-apply-selected"]').trigger('click');
    expect(api.registerCaseAcceptance).not.toHaveBeenCalled();
    expect(
      (
        wrapper.get('[data-test="acceptance-court-case-no"]')
          .element as HTMLInputElement
      ).value,
    ).toBe('(2026)浙0102民初6688号');
    expect(
      (
        wrapper.get('[data-test="acceptance-judge-name"]')
          .element as HTMLInputElement
      ).value,
    ).toBe('周法官');
    expect(
      (
        wrapper.get('[data-test="acceptance-accepted-at"]')
          .element as HTMLInputElement
      ).value,
    ).toBe('2026-10-06');
    wrapper.unmount();
  });
});
