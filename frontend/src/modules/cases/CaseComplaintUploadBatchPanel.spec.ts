import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CaseComplaintUploadBatchPanel from './CaseComplaintUploadBatchPanel.vue';

const batchUploadApi = vi.hoisted(() => ({
  parse: vi.fn(),
  commit: vi.fn(),
}));

vi.mock('../../api/case-complaint-batch-upload', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../../api/case-complaint-batch-upload')
  >()),
  parseComplaintBatchZip: batchUploadApi.parse,
  commitComplaintBatchUpload: batchUploadApi.commit,
}));

describe('CaseComplaintUploadBatchPanel', () => {
  beforeEach(() => {
    batchUploadApi.parse.mockReset();
    batchUploadApi.commit.mockReset();
  });

  it('parses zip, assigns unmatched files manually, commits matched cases, and supports cancel', async () => {
    batchUploadApi.parse.mockResolvedValue({
      candidates: [
        {
          id: 'case-1',
          businessNo: 'CA-001',
          version: 2,
          plaintiffName: '原告甲公司',
          customerName: '客户甲',
          defendantNames: ['被告张三'],
          shopName: '甲潮玩店',
        },
        {
          id: 'case-2',
          businessNo: 'CA-002',
          version: 3,
          plaintiffName: '原告乙公司',
          customerName: '客户乙',
          defendantNames: ['被告李四'],
          shopName: '乙百货店',
        },
      ],
      files: [
        {
          pathInZip: '张三起诉状.docx',
          filename: '张三起诉状.docx',
          mimeType:
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          sizeBytes: 2048,
          matchedCaseId: 'case-1',
          matchedFields: ['被告', '店铺名'],
          extractedPreview: '原告甲公司诉被告张三...',
        },
        {
          pathInZip: '图片诉状.png',
          filename: '图片诉状.png',
          mimeType: 'image/png',
          sizeBytes: 1024,
          matchedCaseId: null,
          matchedFields: [],
          extractedPreview: '',
        },
      ],
      skippedFiles: [],
    });
    batchUploadApi.commit.mockResolvedValue({
      results: [
        { caseId: 'case-1', businessNo: 'CA-001', ok: true, version: 3 },
        { caseId: 'case-2', businessNo: 'CA-002', ok: true, version: 4 },
      ],
    });

    const wrapper = mount(CaseComplaintUploadBatchPanel, {
      props: { actorKey: 'actor-1' },
    });

    const fileInput = wrapper.get('[data-test="complaint-batch-zip-input"]');
    const zipFile = new File(['dummy'], 'complaints.zip', {
      type: 'application/zip',
    });
    Object.defineProperty(fileInput.element, 'files', {
      value: [zipFile],
      configurable: true,
    });
    await fileInput.trigger('change');
    await flushPromises();

    expect(batchUploadApi.parse).toHaveBeenCalledTimes(1);
    expect(
      wrapper.get('[data-test="matched-case-card-case-1"]').text(),
    ).toContain('CA-001');
    expect(
      wrapper.get('[data-test="unmatched-file-图片诉状.png"]').text(),
    ).toContain('图片诉状.png');

    await wrapper
      .get('[data-test="manual-case-select-图片诉状.png"]')
      .setValue('case-2');
    await wrapper
      .get('[data-test="assign-unmatched-图片诉状.png"]')
      .trigger('click');

    expect(
      wrapper.find('[data-test="unmatched-file-图片诉状.png"]').exists(),
    ).toBe(false);
    expect(
      wrapper.get('[data-test="matched-case-card-case-2"]').text(),
    ).toContain('图片诉状.png');

    await wrapper
      .get('[data-test="commit-complaint-batch-upload"]')
      .trigger('click');
    await flushPromises();

    expect(batchUploadApi.commit).toHaveBeenCalledTimes(1);
    expect(wrapper.get('[data-test="commit-status-case-1"]').text()).toContain(
      '已提交',
    );
    expect(wrapper.emitted('changed')).toBeTruthy();

    await wrapper
      .get('[data-test="cancel-complaint-batch-upload"]')
      .trigger('click');
    expect(wrapper.emitted('close')).toBeTruthy();
  });
});
