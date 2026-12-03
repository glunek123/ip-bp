import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CaseWorkflowItem } from '../../api/cases';
import CaseComplaintMailingPanel from './CaseComplaintMailingPanel.vue';
import CaseFilingPanel from './CaseFilingPanel.vue';

const apiMocks = vi.hoisted(() => ({
  listFilingCourts: vi.fn(),
  getCaseConsolidation: vi.fn(),
}));

vi.mock('../../api/cases', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/cases')>()),
  listFilingCourts: apiMocks.listFilingCourts,
}));

vi.mock('../../api/case-consolidation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/case-consolidation')>()),
  getCaseConsolidation: apiMocks.getCaseConsolidation,
}));

describe('CaseFormSubmitBlockers', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    apiMocks.listFilingCourts.mockReset();
    apiMocks.getCaseConsolidation.mockReset();
  });

  it('shows explicit inline red blocker hints above submit in CaseFilingPanel until required fields are satisfied', async () => {
    apiMocks.listFilingCourts.mockResolvedValue([
      { id: 'court-1', name: '杭州互联网法院', province: '浙江省' },
      { id: 'court-2', name: '上海浦东新区人民法院', province: '上海市' },
    ]);
    apiMocks.getCaseConsolidation.mockResolvedValue(null);

    const item = {
      id: 'case-1',
      businessNo: 'CA-1',
      stage: 'WAITING_FILING',
      version: 2,
      canSubmitFiling: true,
      complaint: null,
      complaintConfirmation: null,
      complaintMailing: null,
      filingSubmission: null,
      acceptance: null,
      hearing: null,
      judgment: null,
      secondInstance: null,
      executionSubmission: null,
      executionConfirmation: null,
      executionMailing: null,
      executionFiling: null,
      executionFinish: null,
      closure: null,
      origin: { kind: 'NOTARY' },
    } as unknown as CaseWorkflowItem;

    const wrapper = mount(CaseFilingPanel, {
      props: { item, contextKey: 'ctx-1' },
    });
    await flushPromises();

    const blockers = wrapper.get('[data-test="filing-submit-blockers"]');
    expect(blockers.text()).toContain('立案法院');
    expect(blockers.text()).toContain('证据材料（至少 1 份）');
    expect(blockers.text()).toContain('立案截图（至少 1 份）');
  });

  it('shows and clears inline blocker hint in CaseComplaintMailingPanel when mailedAt becomes valid', async () => {
    const wrapper = mount(CaseComplaintMailingPanel, {
      props: {
        item: {
          id: 'case-mail-1',
          stage: 'WAITING_COMPLAINT_STAMP',
          version: 1,
          canMailComplaint: true,
          complaintMailing: null,
        },
      },
    });
    await flushPromises();

    expect(wrapper.find('[data-test="mailing-submit-blockers"]').exists()).toBe(
      false,
    );

    const dateInput = wrapper.get('input[type="date"]');
    await dateInput.setValue('');
    expect(
      wrapper.get('[data-test="mailing-submit-blockers"]').text(),
    ).toContain('邮寄日期');

    await dateInput.setValue('2026-12-02');
    expect(wrapper.find('[data-test="mailing-submit-blockers"]').exists()).toBe(
      false,
    );
  });
});
