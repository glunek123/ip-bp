import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiMocks = vi.hoisted(() => ({
  getCaseAiExtractionStatus: vi.fn(),
  extractCaseDocument: vi.fn(),
}));

const pdfMocks = vi.hoisted(() => ({
  inspectPdfPages: vi.fn(),
  renderPdfPagesToJpegs: vi.fn(),
  compressImageToJpeg: vi.fn(),
}));

vi.mock('../../api/case-ai-extraction', () => ({
  getCaseAiExtractionStatus: apiMocks.getCaseAiExtractionStatus,
  extractCaseDocument: apiMocks.extractCaseDocument,
}));

vi.mock('./pdf-to-images', () => ({
  HD_MAX_PAGES: 4,
  HD_RENDER_OPTIONS: { maxDimension: 2400, quality: 0.92 },
  STANDARD_RENDER_OPTIONS: { maxDimension: 1600, quality: 0.82 },
  inspectPdfPages: pdfMocks.inspectPdfPages,
  renderPdfPagesToJpegs: pdfMocks.renderPdfPagesToJpegs,
  compressImageToJpeg: pdfMocks.compressImageToJpeg,
}));

import AiExtractTrigger from './AiExtractTrigger.vue';

function triggerFileChange(input: HTMLInputElement, files: File[]): void {
  Object.defineProperty(input, 'files', {
    configurable: true,
    value: files,
  });
  input.dispatchEvent(new Event('change'));
}

describe('AiExtractTrigger', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.getCaseAiExtractionStatus.mockResolvedValue({
      enabled: true,
      supportedScenes: [
        'CASE_HEARING_SUMMONS',
        'CASE_JUDGMENT_DOCUMENT',
        'CASE_PAYMENT_RECEIPT',
      ],
      maxPages: 8,
    });
    pdfMocks.compressImageToJpeg.mockImplementation(
      async (file: File, page: number) => ({
        file,
        page,
      }),
    );
    pdfMocks.renderPdfPagesToJpegs.mockImplementation(
      async (_file: File, pages: readonly number[]) =>
        pages.map((page) => ({
          file: new File(['jpg'], `page-${page}.jpg`, { type: 'image/jpeg' }),
          page,
        })),
    );
  });

  it('emits clear before a new extraction runs or when file validation fails', async () => {
    apiMocks.extractCaseDocument
      .mockResolvedValueOnce({
        logId: 'log-1',
        scene: 'CASE_HEARING_SUMMONS',
        durationMs: 300,
        hasCaseNoMismatch: false,
        caseMismatches: [],
        warnings: [],
        fields: [],
      })
      .mockRejectedValueOnce(new Error('检测到多笔交易记录'));

    const wrapper = mount(AiExtractTrigger, {
      props: {
        caseId: 'case-1',
        scene: 'CASE_HEARING_SUMMONS',
        contextKey: 'ctx-1',
      },
    });
    await flushPromises();

    const input = wrapper.get('[data-test="ai-file-input"]')
      .element as HTMLInputElement;
    triggerFileChange(input, [
      new File(['png'], 'ok.png', { type: 'image/png' }),
    ]);
    await flushPromises();

    expect(wrapper.emitted('clear')).toHaveLength(1);
    expect(wrapper.emitted('result')).toHaveLength(1);

    triggerFileChange(input, [
      new File(['png'], 'fail.png', { type: 'image/png' }),
    ]);
    await flushPromises();

    expect(wrapper.emitted('clear')).toHaveLength(2);
    expect(wrapper.get('[data-test="ai-trigger-error"]').text()).toContain(
      '检测到多笔交易记录',
    );
  });

  it('preserves head plus last tail pages instead of dropping the final page when capping HD retry to 4 pages', async () => {
    pdfMocks.inspectPdfPages.mockResolvedValue(10);
    apiMocks.extractCaseDocument.mockResolvedValue({
      logId: 'log-long',
      scene: 'CASE_JUDGMENT_DOCUMENT',
      durationMs: 500,
      hasCaseNoMismatch: false,
      caseMismatches: [],
      warnings: [],
      fields: [],
    });

    const wrapper = mount(AiExtractTrigger, {
      props: {
        caseId: 'case-long',
        scene: 'CASE_JUDGMENT_DOCUMENT',
        contextKey: 'ctx-long',
      },
    });
    await flushPromises();

    const input = wrapper.get('[data-test="ai-file-input"]')
      .element as HTMLInputElement;
    triggerFileChange(input, [
      new File(['pdf'], 'long-10.pdf', { type: 'application/pdf' }),
    ]);
    await flushPromises();

    await wrapper
      .get(
        '[data-test="ai-page-picker"] button:not([data-test="ai-picker-confirm"])',
      )
      .trigger('click');
    await wrapper.get('[data-test="ai-picker-confirm"]').trigger('click');
    await flushPromises();

    expect(pdfMocks.renderPdfPagesToJpegs).toHaveBeenCalledWith(
      expect.any(File),
      [1, 2, 8, 9, 10],
      expect.any(Object),
      expect.any(AbortSignal),
    );

    (wrapper.vm as unknown as { retryHd: () => void }).retryHd();
    await flushPromises();

    expect(wrapper.find('[data-test="ai-page-picker"]').exists()).toBe(true);
    await wrapper.get('[data-test="ai-picker-confirm"]').trigger('click');
    await flushPromises();

    expect(pdfMocks.renderPdfPagesToJpegs).toHaveBeenLastCalledWith(
      expect.any(File),
      [1, 8, 9, 10],
      expect.objectContaining({ maxDimension: 2400 }),
      expect.any(AbortSignal),
    );
  });

  it('toggles ultra-concise usage guide with scene-specific boundary text', async () => {
    const wrapper = mount(AiExtractTrigger, {
      props: {
        caseId: 'case-pay',
        scene: 'CASE_PAYMENT_RECEIPT',
        contextKey: 'ctx-pay',
      },
    });
    await flushPromises();

    expect(wrapper.find('[data-test="ai-usage-help-panel"]').exists()).toBe(
      false,
    );

    await wrapper.get('[data-test="ai-usage-help-toggle"]').trigger('click');
    const panel = wrapper.get('[data-test="ai-usage-help-panel"]');
    expect(panel.text()).toContain('单笔');
    expect(panel.text()).toContain('多笔明细流水直接拒识且不合计');
    expect(panel.text()).toContain('不自动保存');

    await wrapper.get('[data-test="ai-usage-help-toggle"]').trigger('click');
    expect(wrapper.find('[data-test="ai-usage-help-panel"]').exists()).toBe(
      false,
    );
  });
});
