import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CaseSummary } from '../../api/cases';
import CaseComplaintMailBatchPanel from './CaseComplaintMailBatchPanel.vue';

const casesApi = vi.hoisted(() => ({
  getCase: vi.fn(),
}));

vi.mock('../../api/cases', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/cases')>()),
  getCase: casesApi.getCase,
}));

vi.mock('./CaseComplaintMailingPanel.vue', () => ({
  default: {
    props: ['item', 'batchDefaults'],
    emits: ['changed', 'refresh'],
    template:
      '<div :data-test="`stub-mail-panel-${item.id}`"><span>{{ batchDefaults?.remark }}</span><button :data-test="`stub-mail-submit-${item.id}`" @click="$emit(\'changed\')">提交邮寄</button></div>',
  },
}));

function makeSummary(
  id: string,
  businessNo: string,
  stage: CaseSummary['stage'] = 'WAITING_COMPLAINT_STAMP',
  canMailComplaint = true,
): CaseSummary {
  return {
    id,
    businessNo,
    stage,
    canMailComplaint,
    displaySummary: {
      customerName: '客户A',
      rightsHolderName: '原告A',
      source: {
        platform: 'TAOBAO',
        shopName: '测试店铺',
        shopExternalId: null,
      },
      defendants: [{ name: '被告张三' }],
      lawyerName: null,
      courtName: null,
      courtCaseNo: null,
      claimAmount: { state: 'UNRECORDED', amount: null },
      judgmentAmount: { state: 'UNRECORDED', amount: null },
      closureAmount: { state: 'UNRECORDED', amount: null },
    },
  } as unknown as CaseSummary;
}

describe('CaseComplaintMailBatchPanel', () => {
  beforeEach(() => {
    casesApi.getCase.mockReset();
  });

  it('loads selected cases into a single column of mailing cards and applies shared defaults', async () => {
    casesApi.getCase.mockImplementation(async (caseId: string) => ({
      id: caseId,
      businessNo: caseId === 'case-1' ? 'CA-1' : 'CA-2',
      stage: 'WAITING_COMPLAINT_STAMP',
      version: 3,
      canMailComplaint: true,
      complaintMailing: null,
    }));

    const wrapper = mount(CaseComplaintMailBatchPanel, {
      props: {
        actorKey: 'actor-1',
        selectedCases: [
          makeSummary('case-1', 'CA-1'),
          makeSummary('case-2', 'CA-2', 'WAITING_COMPLAINT', false),
        ],
      },
    });
    await flushPromises();

    expect(wrapper.find('[data-test="stub-mail-panel-case-1"]').exists()).toBe(
      true,
    );
    expect(wrapper.find('[data-test="mail-batch-card-case-2"]').exists()).toBe(
      false,
    );
    expect(
      wrapper.get('[data-test="complaint-mail-batch-panel"]').text(),
    ).toContain('已自动过滤 1 件非待邮寄案件');

    await wrapper
      .get('[data-test="batch-mail-remark"]')
      .setValue('顺丰统一寄出');
    await wrapper
      .get('[data-test="apply-batch-mail-defaults"]')
      .trigger('click');
    await flushPromises();

    expect(
      wrapper.get('[data-test="stub-mail-panel-case-1"]').text(),
    ).toContain('顺丰统一寄出');

    await wrapper.get('[data-test="stub-mail-submit-case-1"]').trigger('click');
    expect(
      wrapper.get('[data-test="mail-batch-card-case-1"]').text(),
    ).toContain('已登记');
    expect(wrapper.emitted('changed')).toHaveLength(1);
  });
});
