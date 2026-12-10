import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CaseDetail } from '../../api/cases';
import { ApiError } from '../../api/http';
import * as http from '../../api/http';
import type { OwnerMaterial } from '../../api/materials';
import CaseWorkspaceFiles from './CaseWorkspaceFiles.vue';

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

function file(version = 'v1', materialId = 'm1') {
  return {
    materialId,
    contentVersionId: version,
    originalFilename: `${materialId}-${version}.pdf`,
    mimeType: 'application/pdf',
  };
}
function material(ownerId = 'case-1'): OwnerMaterial {
  return {
    id: 'm1',
    ownerType: 'CASE',
    ownerId,
    category: 'COMPLAINT',
    purpose: 'COMPLAINT',
    currentVersionId: 'v2',
    status: 'ACTIVE',
    version: 2,
    deletedAt: null,
    createdAt: '2026-10-14T00:00:00Z',
    updatedAt: '2026-10-14T00:00:00Z',
    contentVersions: ['v1', 'v2'].map((id) => ({
      id,
      materialId: 'm1',
      originalFilename: `m1-${id}.pdf`,
      mimeType: 'application/pdf',
      sizeBytes: 10,
      sha256: 'a'.repeat(64),
      status: 'AVAILABLE',
      createdAt: '2026-10-14T00:00:00Z',
    })),
  };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}
const wrappers: Array<ReturnType<typeof mount>> = [];
function render(
  item = structuredClone(baseItem),
  list = vi.fn().mockResolvedValue({ items: [], total: 0 }),
  download = vi.fn().mockResolvedValue(undefined),
) {
  const wrapper = mount(CaseWorkspaceFiles, {
    props: {
      item,
      contextKey: `${item.id}:actor-1:revision-1`,
      listCaseMaterials: list,
      downloadVersion: download,
    },
  });
  wrappers.push(wrapper);
  return { wrapper, list, download };
}
afterEach(() => {
  for (const wrapper of wrappers.splice(0)) wrapper.unmount();
});

describe('CaseWorkspaceFiles', () => {
  it('exports an expanded other-material selection once', async () => {
    const extra = {
      materialId: 'extra',
      contentVersionId: 'old',
      originalFilename: '历史.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1,
      groupId: 'OTHER',
      isCurrent: false,
      labels: ['历史版本'],
    };
    const exportSelected = vi.fn().mockResolvedValue({
      blob: new Blob(['zip']),
      filename: 'files.zip',
      results: [
        { materialId: 'extra', contentVersionId: 'old', status: 'SUCCESS' },
      ],
    });
    const wrapper = mount(CaseWorkspaceFiles, {
      props: {
        item: structuredClone(baseItem),
        contextKey: 'case-1:actor',
        listCaseMaterials: vi.fn(),
        downloadVersion: vi.fn(),
        listFileCatalog: vi.fn().mockResolvedValue({
          caseId: baseItem.id,
          businessNo: 'CA-1',
          groups: Array.from({ length: 16 }, (_, i) => ({
            id: `g${i}`,
            name: `类别${i}`,
            files: [],
          })),
          otherFiles: [extra],
          limits: { maxFiles: 100, maxBytes: 1000 },
        }),
        exportSelected,
      },
    });
    wrappers.push(wrapper);
    await flushPromises();
    expect(
      wrapper.get('[data-test="case-file-version-count"]').text(),
    ).toContain('共 1 份文件');
    await wrapper.get('.case-file-other summary').trigger('click');
    await wrapper.get('.case-file-other input[type="checkbox"]').setValue(true);
    const createUrl = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:test');
    const revokeUrl = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => undefined);
    await wrapper.get('[data-test="export-selected-files"]').trigger('click');
    await flushPromises();
    expect(exportSelected).toHaveBeenCalledWith(baseItem.id, [
      { materialId: 'extra', contentVersionId: 'old' },
    ]);
    createUrl.mockRestore();
    revokeUrl.mockRestore();
  });

  it('does not open a stale preview after changing identity', async () => {
    const pending = deferred<{
      blob: Blob;
      filename: string;
      mimeType: string;
    }>();
    const getBlob = vi.spyOn(http, 'getBlob').mockReturnValue(pending.promise);
    const tab = { opener: null, location: { href: '' }, close: vi.fn() };
    const open = vi
      .spyOn(window, 'open')
      .mockReturnValue(tab as unknown as Window);
    const createUrl = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:stale');
    const file = {
      materialId: 'm1',
      contentVersionId: 'v1',
      originalFilename: 'a.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 1,
      groupId: 'COMPLAINT',
      isCurrent: true,
      labels: [],
    };
    const wrapper = mount(CaseWorkspaceFiles, {
      props: {
        item: structuredClone(baseItem),
        contextKey: 'case-1:actor-old',
        listCaseMaterials: vi.fn(),
        downloadVersion: vi.fn(),
        listFileCatalog: vi.fn().mockResolvedValue({
          caseId: baseItem.id,
          businessNo: 'CA-1',
          groups: [
            { id: 'COMPLAINT', name: '起诉状', files: [file] },
            ...Array.from({ length: 15 }, (_, i) => ({
              id: `g${i}`,
              name: `类别${i}`,
              files: [],
            })),
          ],
          otherFiles: [],
          limits: { maxFiles: 100, maxBytes: 1000 },
        }),
      },
    });
    wrappers.push(wrapper);
    await flushPromises();
    await wrapper
      .get('[data-test="file-group-COMPLAINT"] button')
      .trigger('click');
    expect(getBlob).toHaveBeenCalled();
    await wrapper.setProps({ contextKey: 'case-1:actor-new' });
    pending.resolve({
      blob: new Blob(['old']),
      filename: 'a.pdf',
      mimeType: 'application/pdf',
    });
    await flushPromises();
    expect(createUrl).not.toHaveBeenCalled();
    getBlob.mockRestore();
    open.mockRestore();
    createUrl.mockRestore();
  });
  it('shows the fixed groups and exports only explicitly selected versions', async () => {
    const first = {
      materialId: 'm1',
      contentVersionId: 'v1',
      originalFilename: '同名.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 10,
      groupId: 'COMPLAINT',
      isCurrent: false,
      labels: ['已确认诉状'],
    };
    const second = {
      ...first,
      contentVersionId: 'v2',
      isCurrent: true,
      labels: ['当前版本'],
    };
    const listFileCatalog = vi.fn().mockResolvedValue({
      caseId: baseItem.id,
      businessNo: baseItem.businessNo,
      groups: Array.from({ length: 16 }, (_, index) => ({
        id: index === 2 ? 'COMPLAINT' : `GROUP_${index}`,
        name: index === 2 ? '起诉状' : `类别${index}`,
        files: index === 2 ? [first, second] : [],
      })),
      otherFiles: [],
      limits: { maxFiles: 100, maxBytes: 104857600 },
    });
    const exportSelected = vi.fn().mockResolvedValue({
      blob: new Blob(['zip']),
      filename: 'case-files.zip',
      results: [
        { materialId: 'm1', contentVersionId: 'v1', status: 'SUCCESS' },
      ],
    });
    const wrapper = mount(CaseWorkspaceFiles, {
      props: {
        item: structuredClone(baseItem),
        contextKey: 'case-1:actor-1',
        listCaseMaterials: vi.fn(),
        downloadVersion: vi.fn(),
        listFileCatalog,
        exportSelected,
      },
    });
    wrappers.push(wrapper);
    await flushPromises();
    expect(wrapper.findAll('.case-file-group')).toHaveLength(1);
    expect(wrapper.find('[data-test="file-group-GROUP_0"]').exists()).toBe(
      false,
    );
    expect(wrapper.find('h2').exists()).toBe(false);
    expect(wrapper.find('[data-test="open-upload"]').exists()).toBe(false);
    expect(
      wrapper.get('[data-test="export-selected-files"]').attributes('disabled'),
    ).toBeDefined();
    const checks = wrapper.findAll(
      '[data-test="file-group-COMPLAINT"] input[type="checkbox"]',
    );
    await checks[0]!.setValue(true);
    expect(wrapper.get('[data-test="export-selected-files"]').text()).toContain(
      '1',
    );
    const createUrl = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:test');
    const revokeUrl = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => undefined);
    await wrapper.get('[data-test="export-selected-files"]').trigger('click');
    await flushPromises();
    expect(exportSelected).toHaveBeenCalledWith(baseItem.id, [
      { materialId: 'm1', contentVersionId: 'v1' },
    ]);
    createUrl.mockRestore();
    revokeUrl.mockRestore();
  });

  it('allows multi-selecting legacy attachments and exporting them into a zip', async () => {
    const legacyId = '66666666-6666-4666-8666-666666666666';
    const exportSelected = vi.fn().mockResolvedValue({
      blob: new Blob(['zip']),
      filename: 'case-files.zip',
      results: [{ legacyAttachmentId: legacyId, status: 'SUCCESS' }],
    });
    const wrapper = mount(CaseWorkspaceFiles, {
      props: {
        item: structuredClone(baseItem),
        contextKey: 'case-1:actor-legacy',
        listCaseMaterials: vi.fn(),
        downloadVersion: vi.fn(),
        listFileCatalog: vi.fn().mockResolvedValue({
          caseId: baseItem.id,
          businessNo: 'CA-1',
          groups: [
            {
              id: 'COMPLAINT',
              name: '起诉状',
              files: [],
              legacyFiles: [
                {
                  id: legacyId,
                  categoryCode: 'CASE_CASE_PLEADINGS_FILE',
                  categoryLabel: '起诉状材料',
                  title: '旧起诉状',
                  originalFilename: '历史诉状.pdf',
                  extname: '.pdf',
                  mimeType: 'application/pdf',
                  sizeBytes: 1024,
                  createdAt: '2026-01-01T00:00:00.000Z',
                },
              ],
            },
            ...Array.from({ length: 15 }, (_, i) => ({
              id: `g${i}`,
              name: `类别${i}`,
              files: [],
              legacyFiles: [],
            })),
          ],
          otherFiles: [],
          otherLegacyFiles: [],
          limits: { maxFiles: 100, maxBytes: 104857600 },
        }),
        exportSelected,
      },
    });
    wrappers.push(wrapper);
    await flushPromises();
    const selectAll = wrapper.get('[data-test="select-all-files"] input');
    expect(wrapper.find('[data-test="select-all-files"]').exists()).toBe(true);
    await wrapper
      .get('[data-test="legacy-file"] input[type="checkbox"]')
      .setValue(true);
    expect((selectAll.element as HTMLInputElement).checked).toBe(true);
    await selectAll.setValue(false);
    expect(wrapper.get('[data-test="export-selected-files"]').text()).toContain(
      '0',
    );
    await selectAll.setValue(true);
    expect(wrapper.get('[data-test="export-selected-files"]').text()).toContain(
      '1',
    );
    const createUrl = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:test-legacy');
    const revokeUrl = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => undefined);
    await wrapper.get('[data-test="export-selected-files"]').trigger('click');
    await flushPromises();
    expect(exportSelected).toHaveBeenCalledWith(baseItem.id, [], undefined, [
      legacyId,
    ]);
    createUrl.mockRestore();
    revokeUrl.mockRestore();
  });
  it('deduplicates exact versions while retaining source and history, and downloads the frozen version', async () => {
    const item = structuredClone(baseItem);
    item.certificate.files = [file()];
    item.judgment.history = [
      {
        id: 'j-old',
        trialRoundId: 'round',
        kind: 'REGISTER',
        priorFactId: null,
        judgmentReceivedAt: '2026-10-12',
        judgmentAmountState: 'KNOWN',
        judgmentAmount: '0.00',
        paidLitigationFeeState: 'PENDING',
        paidLitigationFee: null,
        fromVersion: 1,
        toVersion: 2,
        recordedAt: '2026-10-12T00:00:00Z',
        files: [file()],
      },
    ];
    const { wrapper, list, download } = render(
      item,
      vi.fn().mockResolvedValue({ items: [material()], total: 1 }),
    );
    await flushPromises();
    const rows = wrapper.findAll('[data-test="workspace-file"]');
    expect(rows).toHaveLength(2);
    expect(rows[0]!.findAll('p')[0]!.text()).toBe('用途：历史一审判决');
    expect(rows[0]!.findAll('p')[1]!.text()).toBe('版本：历史版本');
    expect(rows[0]!.findAll('p')[0]!.text()).not.toContain('application/pdf');
    const details = rows[0]!.get('[data-test="workspace-file-details"]');
    expect(details.attributes('open')).toBeUndefined();
    expect(details.findAll('p').every((entry) => !entry.isVisible())).toBe(
      true,
    );
    details.element.setAttribute('open', '');
    expect(details.findAll('p').every((entry) => entry.isVisible())).toBe(true);
    expect(details.text()).toContain(
      '关联用途：来源公证书；历史一审判决；起诉状',
    );
    // 技术标识不再出现在业务界面。
    expect(details.text()).not.toContain('版本标识');
    expect(details.text()).not.toContain('材料标识');
    expect(details.text()).not.toContain('关联记录标识');
    expect(details.text()).toContain('文件类型：application/pdf');
    expect(list).toHaveBeenCalledWith('case-1', {
      signal: expect.any(AbortSignal),
    });
    await rows[0]!.get('button').trigger('click');
    expect(download).toHaveBeenCalledWith('m1', 'v1', expect.any(AbortSignal));
  });

  it('prefers current business use when one exact version is linked to current and history', async () => {
    const item = structuredClone(baseItem);
    const judgment = {
      trialRoundId: 'round',
      kind: 'REGISTER' as const,
      priorFactId: null,
      judgmentReceivedAt: '2026-10-12',
      judgmentAmountState: 'KNOWN' as const,
      judgmentAmount: '0.00',
      paidLitigationFeeState: 'PENDING' as const,
      paidLitigationFee: null,
      fromVersion: 1,
      toVersion: 2,
      recordedAt: '2026-10-12T00:00:00Z',
      files: [file()],
    };
    item.judgment.current = { ...judgment, id: 'j-current' };
    item.judgment.history = [{ ...judgment, id: 'j-old' }];
    const currentPoolMaterial = { ...material(), currentVersionId: 'v1' };
    const { wrapper } = render(
      item,
      vi.fn().mockResolvedValue({ items: [currentPoolMaterial], total: 1 }),
    );
    await flushPromises();
    const row = wrapper.findAll('[data-test="workspace-file"]')[0]!;
    expect(row.findAll('p')[0]!.text()).toBe('用途：一审判决');
    expect(row.findAll('p')[1]!.text()).toBe('版本：当前版本');
    expect(row.get('[data-test="workspace-file-details"]').text()).toContain(
      '关联用途：一审判决；历史一审判决',
    );
  });

  it('keeps different materials with the same version key, excludes foreign and deleted pool entries', async () => {
    const item = structuredClone(baseItem);
    item.certificate.files = [file('v1', 'notary')];
    const deleted = {
      ...material(),
      id: 'deleted',
      status: 'DELETED' as const,
    };
    const foreignType = { ...material(), ownerType: 'NOTARY_MATTER' as const };
    const { wrapper } = render(
      item,
      vi.fn().mockResolvedValue({
        items: [material(), material('other-case'), deleted, foreignType],
        total: 4,
      }),
    );
    await flushPromises();
    expect(wrapper.findAll('[data-test="workspace-file"]')).toHaveLength(3);
    expect(wrapper.text()).not.toContain('deleted');
  });

  it('projects authorized file groups from every module and preserves exact history references', async () => {
    const item = structuredClone(baseItem);
    item.certificate.disclosureFiles = [file('disclosure')];
    item.complaint = {
      amountState: 'PENDING',
      amount: null,
      pendingReason: '待确认',
      submittedAt: '2026-10-01T00:00:00Z',
      submittedByUserId: 'u',
      complaintFiles: [file('complaint')],
      authorizationFiles: [file('auth')],
    };
    item.complaintConfirmation = {
      confirmedComplaintContentVersionId: 'complaint',
      amountState: 'KNOWN',
      amount: '0.00',
      pendingReason: null,
      changeNote: null,
      confirmDisclose: true,
      confirmedAt: '2026-10-02T00:00:00Z',
      confirmedByUserId: 'u',
      complaintFile: file('complaint'),
    };
    item.complaintMailing = {
      mailedAt: '2026-10-03',
      remark: null,
      recordedAt: '2026-10-03T00:00:00Z',
      recordedByUserId: 'u',
      actorType: 'INTERNAL',
      receiptFiles: [file('mail')],
    };
    item.filingSubmission = {
      court: { id: 'court', name: '法院' },
      submittedAt: '2026-10-04',
      recordedAt: '2026-10-04T00:00:00Z',
      recordedByUserId: 'u',
      mediationNo: null,
      claimAmount: null,
      evidenceFiles: [file('filing')],
      screenshotFiles: [file('shot')],
    };
    item.acceptanceMaterials.PAYMENT_LIST = {
      available: [file('pay')],
      frozen: [file('frozen')],
      later: [file('later')],
    };
    const progress = {
      id: 'p',
      trialRoundId: 'r',
      choiceId: 'c',
      priorProgressId: null,
      hearingAt: null,
      hearingPlace: null,
      judgeName: null,
      fromVersion: 1,
      toVersion: 2,
      recordedAt: '2026-10-04T00:00:00Z',
      documentFiles: [file('second-doc')],
      serviceFiles: [file('second-service')],
    };
    item.secondInstance.currentProgress = progress;
    item.secondInstance.progresses = [progress];
    item.secondInstance.results = [
      {
        id: 's',
        trialRoundId: 'r',
        choiceId: 'c',
        judgmentId: 'j',
        progressId: 'p',
        resultReceivedAt: '2026-10-05',
        result: 'REMAND',
        judgmentAmountState: null,
        judgmentAmount: null,
        paidLitigationFeeState: 'PENDING',
        paidLitigationFee: null,
        fromVersion: 2,
        toVersion: 3,
        recordedAt: '2026-10-05T00:00:00Z',
        files: [file('second-result')],
        childTrialRoundId: 'child',
        revocationId: 'revoked',
      },
    ];
    const submission = {
      id: 'e',
      trialRoundId: 'r',
      judgmentNextStepId: 'n',
      secondInstanceResultId: null,
      priorSubmissionId: null,
      changeReason: null,
      fromVersion: 3,
      toVersion: 4,
      submittedAt: '2026-10-06T00:00:00Z',
      files: [{ ...file('execution'), uploadedAt: '2026-10-06T00:00:00Z' }],
    };
    item.executionSubmission = {
      current: submission,
      submissions: [submission],
      availableFiles: [],
    };
    item.executionConfirmation = {
      id: 'confirm',
      submissionId: 'e',
      confirmedAt: '2026-10-06T00:00:00Z',
      confirmedByUserId: 'u',
      files: submission.files,
    };
    item.executionMailing = {
      id: 'mail',
      confirmationId: 'confirm',
      mailedAt: '2026-10-07',
      recordedAt: '2026-10-07T00:00:00Z',
      files: [file('execution-mail')],
    };
    item.executionFiling = {
      id: 'filing',
      mailingId: 'mail',
      submittedAt: '2026-10-08',
      recordedAt: '2026-10-08T00:00:00Z',
      files: [file('execution-filing')],
    };
    item.executionFinish = {
      id: 'finish',
      filingId: 'filing',
      finishedAt: '2026-10-09',
      reason: '终结',
      basisNote: null,
      recordedAt: '2026-10-09T00:00:00Z',
      files: [file('finish')],
    };
    const closure = {
      id: 'close',
      kind: 'REGISTER' as const,
      priorVersionId: null,
      finishId: 'finish',
      fromVersion: 4,
      toVersion: 5,
      closeAt: null,
      closeAmountState: 'PENDING' as const,
      closeAmt: null,
      note: null,
      correctionReason: null,
      recordedAt: '2026-10-10T00:00:00Z',
      recordedByUserId: 'u',
      files: [file('closure')],
    };
    item.closure = {
      id: 'closure',
      finishId: 'finish',
      current: closure,
      history: [closure],
    };
    const { wrapper } = render(item);
    await flushPromises();
    expect(wrapper.findAll('[data-test="workspace-file"]')).toHaveLength(17);
    for (const label of [
      '来源披露',
      '已确认诉状',
      '授权材料',
      '立案证据',
      '冻结材料',
      '后续材料',
      '历史二审送达材料',
      '历史二审裁判',
      '已确认执行',
      '执行立案凭证',
      '执行结束依据',
      '历史结案材料',
    ])
      expect(wrapper.text()).toContain(label);
  });

  it('distinguishes empty, failed, and forbidden pool reads without removing authorized references', async () => {
    const { wrapper, list } = render();
    await flushPromises();
    expect(wrapper.text()).toContain('尚未登记文件');
    list.mockRejectedValueOnce(new ApiError('error', 500, 'ERROR'));
    await wrapper.setProps({
      contextKey: 'case-1:revision-2',
      item: {
        ...baseItem,
        certificate: { ...baseItem.certificate, files: [file()] },
      },
    });
    await flushPromises();
    expect(wrapper.text()).toContain('加载失败');
    expect(wrapper.text()).not.toContain('尚未登记文件');
    expect(wrapper.findAll('[data-test="workspace-file"]')).toHaveLength(1);
    list.mockRejectedValueOnce(new ApiError('denied', 403, 'FORBIDDEN'));
    await wrapper.get('[data-test="retry-files"]').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('无访问权限');
    expect(wrapper.findAll('[data-test="workspace-file"]')).toHaveLength(1);
  });

  it.each([403, 404])(
    'removes only an inaccessible exact file on %i',
    async (status) => {
      const item = structuredClone(baseItem);
      item.certificate.files = [file(), file('v2')];
      const { wrapper } = render(
        item,
        undefined,
        vi.fn().mockRejectedValue(new ApiError('gone', status, 'GONE')),
      );
      await flushPromises();
      await wrapper
        .findAll('[data-test="workspace-file"]')[0]!
        .get('button')
        .trigger('click');
      await flushPromises();
      expect(wrapper.findAll('[data-test="workspace-file"]')).toHaveLength(1);
      expect(wrapper.text()).toContain('m1-v2.pdf');
      expect(wrapper.text()).toContain('已移除失效引用');
    },
  );

  it('retains a file after transient download failure and retries the same version', async () => {
    const item = structuredClone(baseItem);
    item.certificate.files = [file()];
    const download = vi
      .fn()
      .mockRejectedValueOnce(new ApiError('failed', 500, 'ERROR'))
      .mockResolvedValueOnce(undefined);
    const { wrapper } = render(item, undefined, download);
    await flushPromises();
    await wrapper.get('[data-test="workspace-file"] button').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('文件下载失败');
    expect(wrapper.findAll('[data-test="workspace-file"]')).toHaveLength(1);
    await wrapper.get('[data-test="workspace-file"] button').trigger('click');
    await flushPromises();
    expect(download).toHaveBeenCalledTimes(2);
    expect(download.mock.calls[1]?.slice(0, 2)).toEqual(['m1', 'v1']);
  });

  it.each(['case', 'identity'])(
    'aborts loads and downloads and ignores late results on %s change',
    async (change) => {
      const pendingList = deferred<{ items: OwnerMaterial[]; total: number }>();
      const pendingDownload = deferred<void>();
      const list = vi
        .fn()
        .mockReturnValueOnce(pendingList.promise)
        .mockResolvedValueOnce({ items: [], total: 0 });
      const item = structuredClone(baseItem);
      item.certificate.files = [file()];
      const { wrapper, download } = render(
        item,
        list,
        vi.fn().mockReturnValue(pendingDownload.promise),
      );
      await wrapper.get('[data-test="workspace-file"] button').trigger('click');
      const listSignal: AbortSignal = list.mock.calls[0]![1].signal;
      const downloadSignal: AbortSignal = download.mock.calls[0]![2];
      await wrapper.setProps({
        item: { ...baseItem, id: change === 'case' ? 'case-2' : 'case-1' },
        contextKey: `${change}:new-actor`,
      });
      await flushPromises();
      expect(listSignal.aborted).toBe(true);
      expect(downloadSignal.aborted).toBe(true);
      pendingList.resolve({ items: [material()], total: 1 });
      pendingDownload.reject(new ApiError('old', 403, 'DENIED'));
      await flushPromises();
      expect(wrapper.findAll('[data-test="workspace-file"]')).toHaveLength(0);
      expect(wrapper.text()).not.toContain('失效引用');
      expect(wrapper.text()).toContain('尚未登记文件');
    },
  );

  it('does not reload the pool on same-context detail refresh and cancels on unmount', async () => {
    const pending = deferred<{ items: OwnerMaterial[]; total: number }>();
    const { wrapper, list } = render(
      undefined,
      vi.fn().mockReturnValue(pending.promise),
    );
    await wrapper.setProps({
      item: {
        ...baseItem,
        version: 8,
        certificate: { ...baseItem.certificate, files: [file('refreshed')] },
      },
    });
    expect(list).toHaveBeenCalledTimes(1);
    expect(wrapper.text()).toContain('m1-refreshed.pdf');
    const signal: AbortSignal = list.mock.calls[0]![1].signal;
    wrapper.unmount();
    expect(signal.aborted).toBe(true);
    pending.resolve({ items: [material()], total: 1 });
    await flushPromises();
  });

  it('omits the 案件文件 header and 进入本阶段材料表单 button even when workflow actions exist', async () => {
    const { wrapper } = render();
    await flushPromises();
    expect(wrapper.find('[data-test="open-upload"]').exists()).toBe(false);
    expect(wrapper.text()).not.toContain('进入本阶段材料表单');
    await wrapper.setProps({
      item: {
        ...baseItem,
        stage: 'WAITING_COMPLAINT',
        canSubmitComplaint: true,
      },
    });
    expect(wrapper.find('[data-test="open-upload"]').exists()).toBe(false);
    expect(wrapper.find('h2').exists()).toBe(false);
  });

  it('shows migrated attachments inside the matching card instead of 暂无文件', async () => {
    const legacy = {
      id: 'legacy-1',
      categoryCode: 'CASE_NOTARIZATION_CERTIFICATE',
      categoryLabel: '公证书材料',
      title: '旧公证书',
      originalFilename: '旧公证书.pdf',
      extname: '.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 2048,
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const listFileCatalog = vi.fn().mockResolvedValue({
      caseId: baseItem.id,
      businessNo: baseItem.businessNo,
      groups: [
        {
          id: 'NOTARY_CERTIFICATE',
          name: '公证书',
          files: [],
          legacyFiles: [legacy],
        },
        ...Array.from({ length: 15 }, (_, index) => ({
          id: `GROUP_${index}`,
          name: `分类${index}`,
          files: [],
          legacyFiles: [],
        })),
      ],
      otherFiles: [],
      otherLegacyFiles: [],
      summary: { materialCount: 0, legacyCount: 1, totalCount: 1 },
      limits: { maxFiles: 100, maxBytes: 104857600 },
    });
    const wrapper = mount(CaseWorkspaceFiles, {
      props: {
        item: structuredClone(baseItem),
        contextKey: 'case-1:actor-legacy',
        listCaseMaterials: vi.fn(),
        downloadVersion: vi.fn(),
        listFileCatalog,
      },
    });
    wrappers.push(wrapper);
    await flushPromises();
    const group = wrapper.get('[data-test="file-group-NOTARY_CERTIFICATE"]');
    expect(group.text()).not.toContain('暂无文件');
    expect(group.findAll('[data-test="legacy-file"]')).toHaveLength(1);
    expect(group.text()).toContain('旧公证书.pdf');
    expect(group.text()).toContain('公证书材料');
    expect(
      group.find('[data-test="legacy-file-preview"]').attributes('href'),
    ).toBe('/api/v1/legacy-attachments/legacy-1/content');
    expect(
      group.find('[data-test="legacy-file-download"]').attributes('href'),
    ).toContain('download=1');
    expect(
      wrapper.get('[data-test="case-file-version-count"]').text(),
    ).toContain('历史');
  });

  it('hides empty group cards and shows 暂无文件 when all groups are empty', async () => {
    const listFileCatalog = vi.fn().mockResolvedValue({
      caseId: baseItem.id,
      businessNo: baseItem.businessNo,
      groups: Array.from({ length: 16 }, (_, index) => ({
        id: `GROUP_${index}`,
        name: `分类${index}`,
        files: [],
        legacyFiles: [],
      })),
      otherFiles: [],
      otherLegacyFiles: [],
      summary: { materialCount: 0, legacyCount: 0, totalCount: 0 },
      limits: { maxFiles: 100, maxBytes: 104857600 },
    });
    const wrapper = mount(CaseWorkspaceFiles, {
      props: {
        item: structuredClone(baseItem),
        contextKey: 'case-1:actor-empty',
        listCaseMaterials: vi.fn(),
        downloadVersion: vi.fn(),
        listFileCatalog,
      },
    });
    wrappers.push(wrapper);
    await flushPromises();
    expect(wrapper.findAll('.case-file-group')).toHaveLength(0);
    expect(wrapper.get('[data-test="no-case-files"]').text()).toBe('暂无文件');
  });

  it('lists unmapped migrated attachments under the other materials section', async () => {
    const listFileCatalog = vi.fn().mockResolvedValue({
      caseId: baseItem.id,
      businessNo: baseItem.businessNo,
      groups: Array.from({ length: 16 }, (_, index) => ({
        id: `GROUP_${index}`,
        name: `分类${index}`,
        files: [],
        legacyFiles: [],
      })),
      otherFiles: [],
      otherLegacyFiles: [
        {
          id: 'legacy-2',
          categoryCode: 'CASE_UNPACK_PHOTO',
          categoryLabel: '拆箱照片',
          title: '拆箱照片1',
          originalFilename: '拆箱照片1.jpg',
          extname: '.jpg',
          mimeType: 'image/jpeg',
          sizeBytes: null,
          createdAt: '2026-01-02T00:00:00.000Z',
        },
      ],
      summary: { materialCount: 0, legacyCount: 1, totalCount: 1 },
      limits: { maxFiles: 100, maxBytes: 104857600 },
    });
    const wrapper = mount(CaseWorkspaceFiles, {
      props: {
        item: structuredClone(baseItem),
        contextKey: 'case-1:actor-other',
        listCaseMaterials: vi.fn(),
        downloadVersion: vi.fn(),
        listFileCatalog,
      },
    });
    wrappers.push(wrapper);
    await flushPromises();
    const other = wrapper.get('[data-test="legacy-other-group"]');
    expect(other.text()).toContain('拆箱照片');
    expect(other.findAll('[data-test="legacy-file"]')).toHaveLength(1);
    const groupSelectAll = other.get(
      '[data-test="select-all-legacy-group-拆箱照片"] input',
    );
    await groupSelectAll.setValue(true);
    expect(wrapper.get('[data-test="export-selected-files"]').text()).toContain(
      '1',
    );
    await groupSelectAll.setValue(false);
    expect(wrapper.get('[data-test="export-selected-files"]').text()).toContain(
      '0',
    );
  });

  it('offers material upload for a direct execution-confirmation entry only with capability', async () => {
    const { wrapper } = render();
    const directItem = (
      canUploadDirectExecutionMaterials: boolean | undefined,
    ): CaseDetail & { canUploadDirectExecutionMaterials?: boolean } => ({
      ...baseItem,
      stage: 'WAITING_EXECUTION_CONFIRMATION',
      sourceLead: null,
      sourceNotaryMatter: null,
      certificate: null,
      fees: [],
      canSubmitExecution: false,
      ...(canUploadDirectExecutionMaterials === undefined
        ? {}
        : { canUploadDirectExecutionMaterials }),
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
    });
    await wrapper.setProps({ item: directItem(true) });
    await flushPromises();

    expect(wrapper.find('[data-test="open-upload"]').exists()).toBe(false);
  });

  it('displays concise Chinese file labels without UUIDs or technical action keys', async () => {
    const contentVersionId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
    const wrapper = mount(CaseWorkspaceFiles, {
      props: {
        item: structuredClone(baseItem),
        contextKey: 'case-1:actor-concise',
        listCaseMaterials: vi.fn(),
        downloadVersion: vi.fn(),
        listFileCatalog: vi.fn().mockResolvedValue({
          caseId: baseItem.id,
          businessNo: baseItem.businessNo,
          groups: [
            {
              id: 'COMPLAINT',
              name: '起诉状',
              files: [
                {
                  materialId: 'm1',
                  contentVersionId,
                  originalFilename: '起诉状正文.pdf',
                  mimeType: 'application/pdf',
                  sizeBytes: 100,
                  groupId: 'COMPLAINT',
                  isCurrent: true,
                  labels: ['当前版本', '业务来源：case.complaint.submitted'],
                },
              ],
            },
          ],
          otherFiles: [],
          limits: { maxFiles: 100, maxBytes: 104857600 },
        }),
      },
    });
    wrappers.push(wrapper);
    await flushPromises();
    const text = wrapper.get('[data-test="file-group-COMPLAINT"]').text();
    expect(text).toContain('起诉状正文.pdf · 当前版本');
    expect(text).not.toContain(contentVersionId);
    expect(text).not.toContain('case.complaint.submitted');
  });
});
