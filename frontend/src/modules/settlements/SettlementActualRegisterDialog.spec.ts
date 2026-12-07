import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const casesApi = vi.hoisted(() => ({
  listCases: vi.fn(),
  listLawyerMatchCandidates: vi.fn(),
}));

const actualApi = vi.hoisted(() => ({
  registerCaseSettlementActual: vi.fn(),
}));

vi.mock('../../api/cases', () => casesApi);
vi.mock('../../api/settlement-actual-registration', () => actualApi);

import SettlementActualRegisterDialog from './SettlementActualRegisterDialog.vue';

function renderDialog() {
  return mount(SettlementActualRegisterDialog, {
    props: {
      side: 'CUSTOMER',
      open: true,
    },
    global: {
      stubs: {
        ElDialog: {
          props: ['modelValue', 'title'],
          template:
            '<div v-if="modelValue"><slot /><slot name="footer" /></div>',
        },
      },
    },
  });
}

describe('SettlementActualRegisterDialog', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    casesApi.listCases.mockReset();
    casesApi.listLawyerMatchCandidates.mockReset();
    actualApi.registerCaseSettlementActual.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('displays businessNo and customerName instead of raw stage in dropdown and picked summary', async () => {
    casesApi.listCases.mockResolvedValue({
      items: [
        {
          id: 'case-1',
          businessNo: '02520261111001',
          stage: 'WAITING_ARCHIVE',
          displaySummary: {
            customerName: '华测试客户有限公司',
          },
        },
      ],
      total: 1,
      page: 1,
      pageSize: 20,
    });

    const wrapper = renderDialog();
    const input = wrapper.get('input[data-test="actual-case-search"]');
    await input.setValue('华');
    vi.advanceTimersByTime(250);
    await flushPromises();

    expect(casesApi.listCases).toHaveBeenCalledWith(1, 20, {
      q: '华',
      view: 'department',
    });

    const optionBtn = wrapper.get('.actual-register__options button');
    expect(optionBtn.text()).toBe('02520261111001 · 华测试客户有限公司');
    expect(wrapper.text()).not.toContain('WAITING_ARCHIVE');

    await optionBtn.trigger('click');
    await flushPromises();

    expect(wrapper.get('.actual-register__picked').text()).toBe(
      '已选案件：02520261111001 · 华测试客户有限公司',
    );
  });

  it('renders only businessNo when customerName is blank', async () => {
    casesApi.listCases.mockResolvedValue({
      items: [
        {
          id: 'case-2',
          businessNo: '25202608217',
          stage: 'WAITING_FORMAL_ACCEPTANCE',
          displaySummary: {
            customerName: '   ',
          },
        },
      ],
      total: 1,
      page: 1,
      pageSize: 20,
    });

    const wrapper = renderDialog();
    const input = wrapper.get('input[data-test="actual-case-search"]');
    await input.setValue('25202608217');
    vi.advanceTimersByTime(250);
    await flushPromises();

    const optionBtn = wrapper.get('.actual-register__options button');
    expect(optionBtn.text()).toBe('25202608217');
    expect(wrapper.text()).not.toContain('WAITING_FORMAL_ACCEPTANCE');

    await optionBtn.trigger('click');
    await flushPromises();

    expect(wrapper.get('.actual-register__picked').text()).toBe(
      '已选案件：25202608217',
    );
  });
});
