import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CaseSummary } from '../../api/cases';
import CaseComplaintConfirmBatchPanel from './CaseComplaintConfirmBatchPanel.vue';

const casesApi = vi.hoisted(() => ({
  getCase: vi.fn(),
}));

vi.mock('../../api/cases', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/cases')>()),
  getCase: casesApi.getCase,
}));

vi.mock('./CaseComplaintConfirmationPanel.vue', () => ({
  default: {
    props: ['item', 'readRevision'],
    emits: ['changed', 'refresh'],
    template:
      '<div :data-test="`stub-confirm-panel-${item.id}`"><button :data-test="`stub-confirm-submit-${item.id}`" @click="$emit(\'changed\')">提交确认</button></div>',
  },
}));

function makeSummary(
  id: string,
  businessNo: string,
  stage: CaseSummary['stage'] = 'WAITING_COMPLAINT_CONFIRMATION',
  canConfirmComplaint = true,
): CaseSummary {
  return {
    id,
    businessNo,
    stage,
    canConfirmComplaint,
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

describe('CaseComplaintConfirmBatchPanel', () => {
  beforeEach(() => {
    casesApi.getCase.mockReset();
  });

  it('loads and stacks eligible confirmation cards in a single vertical column and updates completion', async () => {
    casesApi.getCase.mockImplementation(async (caseId: string) => ({
      id: caseId,
      businessNo: caseId === 'case-1' ? 'CA-1' : 'CA-2',
      stage: 'WAITING_COMPLAINT_CONFIRMATION',
      version: 2,
      canConfirmComplaint: true,
    }));

    const wrapper = mount(CaseComplaintConfirmBatchPanel, {
      props: {
        actorKey: 'actor-1',
        selectedCases: [
          makeSummary('case-1', 'CA-1'),
          makeSummary('case-2', 'CA-2'),
          makeSummary('case-3', 'CA-3', 'WAITING_COMPLAINT', false),
        ],
      },
    });
    await flushPromises();

    expect(
      wrapper.find('[data-test="stub-confirm-panel-case-1"]').exists(),
    ).toBe(true);
    expect(
      wrapper.find('[data-test="stub-confirm-panel-case-2"]').exists(),
    ).toBe(true);
    expect(
      wrapper.get('[data-test="confirm-batch-card-case-3"]').text(),
    ).toContain('不处于「待确认诉状」阶段');

    await wrapper
      .get('[data-test="stub-confirm-submit-case-1"]')
      .trigger('click');
    expect(
      wrapper.get('[data-test="confirm-batch-card-case-1"]').text(),
    ).toContain('已确认');
    expect(wrapper.emitted('changed')).toHaveLength(1);
  });
});
