import { flushPromises, mount } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/http';
import GlobalSearchDialog from './GlobalSearchDialog.vue';

const apiMocks = vi.hoisted(() => ({
  listCases: vi.fn(),
  listNotaryMatters: vi.fn(),
  listLeads: vi.fn(),
  listCustomers: vi.fn(),
}));

vi.mock('../api/cases', () => ({ listCases: apiMocks.listCases }));
vi.mock('../api/notary', () => ({
  listNotaryMatters: apiMocks.listNotaryMatters,
}));
vi.mock('../api/leads', () => ({ listLeads: apiMocks.listLeads }));
vi.mock('../api/customers', () => ({ listCustomers: apiMocks.listCustomers }));

function createTestRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<div />' } },
      { path: '/cases', component: { template: '<div />' } },
      { path: '/cases/:id', component: { template: '<div />' } },
      { path: '/notary-matters', component: { template: '<div />' } },
      { path: '/notary-matters/:id', component: { template: '<div />' } },
      { path: '/leads', component: { template: '<div />' } },
      { path: '/leads/:id', component: { template: '<div />' } },
      { path: '/customers', component: { template: '<div />' } },
      { path: '/customers/:id', component: { template: '<div />' } },
    ],
  });
}

describe('GlobalSearchDialog', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounces parallel searches across modules and navigates on ArrowDown + Enter', async () => {
    apiMocks.listCases.mockResolvedValue({
      items: [
        {
          id: 'case-1',
          businessNo: '00120261128001',
          stage: 'WAITING_HEARING',
          displaySummary: {
            customerName: '百事通',
            rightsHolderName: '百事通',
            source: {
              platform: 'TAOBAO',
              shopName: '开心购',
              shopExternalId: null,
            },
            defendants: [{ id: 'd1', name: '张三' }],
            lawyers: [],
            court: null,
            courtCaseNo: '(2026)沪0104民初20368号',
            claimAmount: { state: 'PENDING', amount: null, source: null },
            judgmentAmount: { state: 'PENDING', amount: null, source: null },
            closureAmount: { state: 'PENDING', amount: null, source: null },
          },
        },
      ],
      total: 8,
    });
    apiMocks.listNotaryMatters.mockResolvedValue({
      items: [
        {
          id: 'notary-1',
          businessNo: 'NT-20261128-001',
          stage: 'ARCHIVED',
          sourceSummary: {
            customer: { id: 'c1', name: '百事通' },
            rightsHolder: { id: 'r1', name: '百事通' },
            platform: 'TAOBAO',
            shopName: '开心购',
            shopExternalId: null,
          },
          certificateSummary: {
            id: 'cert-1',
            certificateNo: '公证001号',
            certificateDate: '2026-11-28',
            issuedAt: '2026-11-28T00:00:00.000Z',
            needDisclose: false,
          },
          notaryOffice: { id: 'no-1', name: '明川公证处' },
        },
      ],
      total: 1,
    });
    apiMocks.listLeads.mockResolvedValue({ items: [], total: 0 });
    apiMocks.listCustomers.mockResolvedValue({
      items: [
        {
          id: 'cust-1',
          name: '澄禾生活用品有限公司',
          businessId: '880',
          region: '浙江',
          customerManagerName: '徐梦梦',
          profileStatus: 'admitted',
        },
      ],
      total: 1,
    });

    const router = createTestRouter();
    await router.push('/');
    await router.isReady();
    const wrapper = mount(GlobalSearchDialog, {
      props: { open: true },
      global: { plugins: [router] },
    });

    await wrapper.get('[data-test="global-search-input"]').setValue('开心购');
    expect(apiMocks.listCases).not.toHaveBeenCalled();

    vi.advanceTimersByTime(250);
    await flushPromises();

    expect(apiMocks.listCases).toHaveBeenCalledWith(1, 5, {
      q: '开心购',
      view: 'department',
      signal: expect.any(AbortSignal),
    });
    expect(
      wrapper.get('[data-test="global-search-group-cases"]').text(),
    ).toContain('00120261128001');
    expect(
      wrapper.get('[data-test="global-search-group-cases"]').text(),
    ).toContain('查看全部 8 条');
    expect(
      wrapper.get('[data-test="global-search-group-notary"]').text(),
    ).toContain('NT-20261128-001');
    expect(
      wrapper.find('[data-test="global-search-group-leads"]').exists(),
    ).toBe(false);
    expect(
      wrapper.get('[data-test="global-search-group-customers"]').text(),
    ).toContain('澄禾生活用品有限公司');

    await wrapper
      .get('[data-test="global-search-dialog"]')
      .trigger('keydown', { key: 'ArrowDown' });
    await wrapper
      .get('[data-test="global-search-dialog"]')
      .trigger('keydown', { key: 'Enter' });
    await flushPromises();

    expect(router.currentRoute.value.path).toBe('/notary-matters/notary-1');
    expect(wrapper.emitted('close')).toBeTruthy();
  });

  it('falls back to mine cases and tolerates 403 on other modules', async () => {
    apiMocks.listCases
      .mockRejectedValueOnce(new ApiError('无权查看部门案件', 403, 'FORBIDDEN'))
      .mockResolvedValueOnce({
        items: [
          {
            id: 'case-mine',
            businessNo: 'CA-MINE-1',
            stage: 'PENDING_MATCH',
            displaySummary: {
              customerName: '测试客户',
              rightsHolderName: '测试主体',
              source: { platform: null, shopName: null, shopExternalId: null },
              defendants: [],
              lawyers: [],
              court: null,
              courtCaseNo: null,
              claimAmount: { state: 'PENDING', amount: null, source: null },
              judgmentAmount: { state: 'PENDING', amount: null, source: null },
              closureAmount: { state: 'PENDING', amount: null, source: null },
            },
          },
        ],
        total: 1,
      });
    apiMocks.listNotaryMatters.mockRejectedValue(
      new ApiError('无权查看公证', 403, 'FORBIDDEN'),
    );
    apiMocks.listLeads.mockRejectedValue(
      new ApiError('无权查看线索', 403, 'FORBIDDEN'),
    );
    apiMocks.listCustomers.mockRejectedValue(
      new ApiError('无权查看客户', 403, 'FORBIDDEN'),
    );

    const router = createTestRouter();
    await router.push('/');
    await router.isReady();
    const wrapper = mount(GlobalSearchDialog, {
      props: { open: true },
      global: { plugins: [router] },
    });

    await wrapper.get('[data-test="global-search-input"]').setValue('CA-MINE');
    vi.advanceTimersByTime(250);
    await flushPromises();

    expect(apiMocks.listCases).toHaveBeenCalledTimes(2);
    expect(apiMocks.listCases).toHaveBeenLastCalledWith(1, 5, {
      q: 'CA-MINE',
      view: 'mine',
      signal: expect.any(AbortSignal),
    });
    expect(
      wrapper.get('[data-test="global-search-group-cases"]').text(),
    ).toContain('CA-MINE-1');
    expect(wrapper.find('[data-test="global-search-error"]').exists()).toBe(
      false,
    );
  });
});
