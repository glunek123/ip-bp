import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/http';
import type { CaseDetail } from '../../api/cases';
import CaseFilingPanel from './CaseFilingPanel.vue';

const api = vi.hoisted(() => ({
  listFilingCourts: vi.fn(),
  createFilingCourt: vi.fn(),
  submitCaseFiling: vi.fn(),
  uploadMaterialFile: vi.fn(),
  downloadMaterialVersion: vi.fn(),
  todayShanghai: vi.fn(() => '2026-10-03'),
}));
vi.mock('../../api/cases', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/cases')>()),
  listFilingCourts: api.listFilingCourts,
  createFilingCourt: api.createFilingCourt,
  submitCaseFiling: api.submitCaseFiling,
  todayShanghai: api.todayShanghai,
}));
vi.mock('../../api/materials', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/materials')>()),
  uploadMaterialFile: api.uploadMaterialFile,
  downloadMaterialVersion: api.downloadMaterialVersion,
}));

const court = {
  id: '70000000-0000-4000-8000-000000000031',
  name: '甲市中级人民法院',
};
const baseItem = {
  id: 'case-1',
  stage: 'WAITING_FILING',
  version: 5,
  canSubmitFiling: true,
} as unknown as CaseDetail;

beforeEach(() => {
  vi.resetAllMocks();
  setActivePinia(createPinia());
  api.todayShanghai.mockReturnValue('2026-10-03');
  api.listFilingCourts.mockResolvedValue([court]);
  api.createFilingCourt.mockImplementation(async (_id, input) => ({
    id: '70000000-0000-4000-8000-000000000032',
    name: input.name.trim(),
  }));
  api.submitCaseFiling.mockResolvedValue({
    stage: 'WAITING_FORMAL_ACCEPTANCE',
    version: 6,
  });
  api.uploadMaterialFile.mockImplementation(async ({ category, file }) => ({
    materialId: `material-${file.name}`,
    contentVersionId: `version-${file.name}`,
    originalFilename: file.name,
    mimeType: file.type,
    purpose: category,
  }));
});

function mountPanel(item = baseItem, contextKey = 'INTERNAL:user-1:1') {
  return mount(CaseFilingPanel, {
    props: { item, contextKey },
    global: { plugins: [createPinia()] },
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

describe('case filing panel', () => {
  it('prepares an input without submitting in prepareOnly mode', async () => {
    const wrapper = mount(CaseFilingPanel, {
      props: { item: baseItem, contextKey: 'batch:case-1', prepareOnly: true },
      global: { plugins: [createPinia()] },
    });
    await flushPromises();
    await chooseFile(
      wrapper,
      '[data-test="filing-evidence-input"]',
      new File(['evidence'], '起诉状.pdf', { type: 'application/pdf' }),
    );
    await wrapper.get('[data-test="filing-review"]').trigger('click');
    await wrapper.get('[data-test="filing-prepare"]').trigger('click');
    expect(wrapper.emitted('prepared')?.[0]?.[0]).toMatchObject({
      expectedVersion: 5,
      courtId: court.id,
      submittedAt: '2026-10-03',
    });
    expect(api.submitCaseFiling).not.toHaveBeenCalled();
  });

  it('restores a saved preparation when returning to the same case', async () => {
    const wrapper = mount(CaseFilingPanel, {
      props: {
        item: baseItem,
        contextKey: 'batch:return',
        prepareOnly: true,
        preparedInput: {
          expectedVersion: 5,
          idempotencyKey: 'original-key',
          courtId: court.id,
          submittedAt: '2026-10-02',
          mediationNo: '诉调-1',
          filingEvidenceContentVersionIds: [
            '22222222-2222-4222-8222-222222222222',
          ],
        },
        preparedEvidenceFiles: [
          {
            materialId: '11111111-1111-4111-8111-111111111111',
            contentVersionId: '22222222-2222-4222-8222-222222222222',
            originalFilename: '已选诉状.pdf',
            mimeType: 'application/pdf',
          },
        ],
        preparedScreenshotFiles: [],
      },
      global: { plugins: [createPinia()] },
    });
    await flushPromises();
    expect(
      (
        wrapper.get('[data-test="filing-submitted-at"]')
          .element as HTMLInputElement
      ).value,
    ).toBe('2026-10-02');
    expect(
      (
        wrapper.get('[data-test="filing-mediation-no"]')
          .element as HTMLInputElement
      ).value,
    ).toBe('诉调-1');
    expect(wrapper.text()).toContain('已选诉状.pdf');
    await wrapper.get('[data-test="filing-review"]').trigger('click');
    expect(
      (wrapper.get('[data-test="filing-prepare"]').element as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });

  it('aborts a pending evidence download when the case changes', async () => {
    let finishDownload!: () => void;
    api.downloadMaterialVersion.mockReturnValueOnce(
      new Promise<void>((resolve) => {
        finishDownload = resolve;
      }),
    );
    const wrapper = mountPanel();
    await flushPromises();
    await chooseFile(
      wrapper,
      '[data-test="filing-evidence-input"]',
      new File(['evidence'], '证据.pdf', { type: 'application/pdf' }),
    );
    await wrapper
      .findAll('button')
      .find((button) => button.text() === '下载')!
      .trigger('click');
    const signal = api.downloadMaterialVersion.mock
      .calls[0]?.[2] as AbortSignal;
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal.aborted).toBe(false);
    await wrapper.setProps({ item: { ...baseItem, id: 'case-2' } });
    expect(signal.aborted).toBe(true);
    finishDownload();
    await flushPromises();
    expect(wrapper.text()).not.toContain('文件下载失败');
  });

  it('automatically selects a single court and permits optional evidence before review', async () => {
    const wrapper = mountPanel();
    await flushPromises();
    expect(wrapper.get('h2.form-section-title').text()).toBe('提交立案');
    expect(api.listFilingCourts).toHaveBeenCalledWith('case-1');
    expect(
      wrapper.get('[data-test="filing-court-fixed"]').element,
    ).toMatchObject({
      value: court.id,
    });
    const review = wrapper.get('[data-test="filing-review"]');
    expect((review.element as HTMLButtonElement).disabled).toBe(false);
    await chooseFile(
      wrapper,
      '[data-test="filing-evidence-input"]',
      new File(['evidence'], '起诉状.pdf', { type: 'application/pdf' }),
    );
    expect((review.element as HTMLButtonElement).disabled).toBe(false);
    await review.trigger('click');
    await wrapper.get('[data-test="filing-submit"]').trigger('click');
    await flushPromises();
    expect(api.submitCaseFiling.mock.calls[0]?.[1]).toMatchObject({
      courtId: court.id,
    });
  });

  it('requires an explicit choice when multiple courts are returned', async () => {
    api.listFilingCourts.mockResolvedValueOnce([
      court,
      {
        id: '70000000-0000-4000-8000-000000000033',
        name: '乙市中级人民法院',
      },
    ]);
    const wrapper = mountPanel();
    await flushPromises();
    const select = wrapper.get('[data-test="filing-court-select"]');
    expect((select.element as HTMLSelectElement).value).toBe('');
    await select.setValue(court.id);
    expect((select.element as HTMLSelectElement).value).toBe(court.id);
  });

  it('registers a real court through the API and selects the returned stable id', async () => {
    api.listFilingCourts.mockResolvedValueOnce([]);
    const wrapper = mountPanel();
    await flushPromises();
    await wrapper
      .get('[data-test="filing-court-name"]')
      .setValue('  丙市中级人民法院  ');
    await wrapper.get('[data-test="filing-court-create"]').trigger('click');
    await flushPromises();
    expect(api.createFilingCourt).toHaveBeenCalledWith('case-1', {
      name: '  丙市中级人民法院  ',
      province: null,
    });
    expect(
      wrapper.get('[data-test="filing-court-fixed"]').element,
    ).toMatchObject({
      value: '70000000-0000-4000-8000-000000000032',
    });
    await chooseFile(
      wrapper,
      '[data-test="filing-evidence-input"]',
      new File(['evidence'], '起诉状.pdf', { type: 'application/pdf' }),
    );
    await wrapper.get('[data-test="filing-review"]').trigger('click');
    await wrapper.get('[data-test="filing-submit"]').trigger('click');
    await flushPromises();
    expect(api.submitCaseFiling.mock.calls[0]?.[1]).toMatchObject({
      courtId: '70000000-0000-4000-8000-000000000032',
    });
  });

  it('retains the exact unknown request and idempotency key for retry', async () => {
    api.submitCaseFiling
      .mockRejectedValueOnce(new ApiError('timeout', 0, 'TIMEOUT'))
      .mockResolvedValueOnce({
        stage: 'WAITING_FORMAL_ACCEPTANCE',
        version: 6,
      });
    const wrapper = mountPanel();
    await flushPromises();
    await wrapper
      .get('[data-test="filing-submitted-at"]')
      .setValue('2026-10-03');
    await wrapper.get('[data-test="filing-mediation-no"]').setValue('诉调-001');
    await chooseFile(
      wrapper,
      '[data-test="filing-evidence-input"]',
      new File(['evidence'], '起诉状.pdf', { type: 'application/pdf' }),
    );
    await wrapper.get('[data-test="filing-review"]').trigger('click');
    await wrapper.get('[data-test="filing-submit"]').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('提交结果暂时未知');
    const original = api.submitCaseFiling.mock.calls[0];
    await wrapper.setProps({
      item: {
        ...baseItem,
        version: 6,
        stage: 'WAITING_FORMAL_ACCEPTANCE',
        canSubmitFiling: false,
      },
    });
    expect(wrapper.find('[data-test="filing-retry"]').exists()).toBe(true);
    await wrapper.get('[data-test="filing-retry"]').trigger('click');
    await flushPromises();
    expect(api.submitCaseFiling).toHaveBeenCalledTimes(2);
    expect(api.submitCaseFiling.mock.calls[1]).toEqual(original);
  });

  it.each([
    ['server error', new ApiError('server failed', 503, 'INTERNAL_ERROR')],
    ['invalid response', new ApiError('bad response', 201, 'INVALID_RESPONSE')],
    ['unexpected failure', new Error('connection closed')],
  ])(
    'locks and retries the same request after an unknown %s result',
    async (_label, failure) => {
      api.submitCaseFiling
        .mockRejectedValueOnce(failure)
        .mockResolvedValueOnce({
          stage: 'WAITING_FORMAL_ACCEPTANCE',
          version: 6,
        });
      const wrapper = mountPanel();
      await flushPromises();
      await chooseFile(
        wrapper,
        '[data-test="filing-evidence-input"]',
        new File(['evidence'], '起诉状.pdf', { type: 'application/pdf' }),
      );
      await wrapper.get('[data-test="filing-review"]').trigger('click');
      await wrapper.get('[data-test="filing-submit"]').trigger('click');
      await flushPromises();

      expect(wrapper.text()).toContain('提交结果暂时未知');
      expect(
        (
          wrapper.get('[data-test="filing-evidence-input"]')
            .element as HTMLInputElement
        ).disabled,
      ).toBe(true);
      expect(wrapper.find('[data-test="filing-review"]').exists()).toBe(false);
      const original = api.submitCaseFiling.mock.calls[0];
      await wrapper.get('[data-test="filing-retry"]').trigger('click');
      await flushPromises();
      expect(api.submitCaseFiling).toHaveBeenCalledTimes(2);
      expect(api.submitCaseFiling.mock.calls[1]).toEqual(original);
    },
  );

  it('ignores an upload that completes after the case context changes', async () => {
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
    await flushPromises();
    await chooseFile(
      wrapper,
      '[data-test="filing-evidence-input"]',
      new File(['late'], 'late.pdf', { type: 'application/pdf' }),
    );
    await wrapper.setProps({
      item: { ...baseItem, id: 'case-2' },
      contextKey: 'INTERNAL:user-1:2',
    });
    resolveUpload({
      materialId: 'late-material',
      contentVersionId: 'late-version',
      originalFilename: 'late.pdf',
      mimeType: 'application/pdf',
    });
    await flushPromises();
    expect(wrapper.text()).not.toContain('late.pdf');
  });

  it('caps rendered court options at 50 and filters courts by keyword while keeping selection', async () => {
    const manyCourts = Array.from({ length: 120 }, (_, index) => ({
      id: `70000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      name:
        index === 115 ? '七台河市新兴区人民法院' : `示例第${index + 1}人民法院`,
      province: index === 115 ? '黑龙江省' : '浙江省',
    }));
    api.listFilingCourts.mockResolvedValueOnce(manyCourts);
    const wrapper = mountPanel();
    await flushPromises();

    const select = wrapper.get('[data-test="filing-court-select"]');
    expect(select.findAll('option').length).toBe(51);

    await wrapper.get('[data-test="filing-court-search"]').setValue('七台河');
    expect(select.findAll('option').map((o) => o.text())).toContain(
      '七台河市新兴区人民法院 · 黑龙江省',
    );

    const targetId = manyCourts[115]!.id;
    await select.setValue(targetId);
    await wrapper.get('[data-test="filing-court-search"]').setValue('');
    expect(select.findAll('option').map((o) => o.element.value)).toContain(
      targetId,
    );
    expect((select.element as HTMLSelectElement).value).toBe(targetId);
  });
});
