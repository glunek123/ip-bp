import { flushPromises, mount } from '@vue/test-utils';
import { createMemoryHistory, createRouter, RouterView } from 'vue-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useAuthStore } from '../../stores/auth';
import { defineComponent, h, type PropType } from 'vue';
import { ApiError } from '../../api/http';
import type { LeadDetail } from '../../api/leads';
import LeadDetailPage from './LeadDetailPage.vue';

const leadApi = vi.hoisted(() => ({
  getLead: vi.fn(),
  getLeadEditContext: vi.fn(),
  updateLead: vi.fn(),
  updateLeadRoutine: vi.fn(),
  pushLead: vi.fn(),
  applyLeadWithdrawal: vi.fn(),
  decideLeadNoEvidence: vi.fn(),
  updateLeadProductScreenshots: vi.fn(),
}));
const customerApi = vi.hoisted(() => ({ getCustomer: vi.fn() }));
const holderApi = vi.hoisted(() => ({ getCustomerRightsHolder: vi.fn() }));
const materialApi = vi.hoisted(() => ({
  listOwnerMaterials: vi.fn(),
  downloadMaterialVersion: vi.fn(),
  uploadMaterialFile: vi.fn(),
}));
const previewDialogStub = {
  props: ['materialId', 'contentVersionId', 'filename', 'scopeKey'],
  emits: ['close', 'unavailable'],
  template:
    '<div data-test="preview-dialog-stub" :data-material-id="materialId" :data-version-id="contentVersionId" />',
};
const decisionPanelStub = defineComponent({
  props: ['kind'],
  emits: ['close', 'completed'],
  template:
    '<section data-test="decision-panel-stub" :data-kind="kind"><button data-test="decision-panel-close" @click="$emit(\'close\')">关闭</button></section>',
});
const notaryApi = vi.hoisted(() => ({
  listNotaryOffices: vi.fn(),
  createNotaryOffice: vi.fn(),
  createNotaryMatter: vi.fn(),
}));
const leadDecisionApi = vi.hoisted(() => ({
  leadArchiveTypeLabels: {
    LINK_REMOVED: '链接下架',
    NO_INFRINGEMENT_INFORMATION: '无侵权信息',
    NO_EVIDENCE: '不取证',
  },
  leadBusinessDate: (value: string | null) => value?.slice(0, 10) ?? '—',
  postLeadDecision: vi.fn(),
  reviveLead: vi.fn(),
}));
vi.mock('../../api/leads', () => leadApi);
vi.mock('../../api/customers', () => customerApi);
vi.mock('../../api/rights-holders', () => holderApi);
vi.mock('../../api/materials', () => materialApi);
vi.mock('../../api/notary', () => notaryApi);
vi.mock('../../api/lead-decisions', () => leadDecisionApi);

const lead = {
  id: 'lead-1',
  businessNo: 'LD-20260921-001',
  customerId: 'customer-1',
  rightsHolderId: 'holder-1',
  displayNames: {
    customerName: '客户甲',
    rightsHolderName: '主体甲',
    responsibleUserName: '运营甲',
  },
  status: 'WAITING_PUSH',
  caseType: 'CIVIL',
  infringementTypes: ['TRADEMARK'],
  source: 'ONLINE',
  platform: 'TAOBAO',
  foundAt: '2026-09-21T04:00:00Z',
  shopName: '测试店铺',
  shopExternalId: null,
  needDisclose: true,
  remark: '备注',
  products: [
    {
      id: 'p',
      position: 1,
      title: '商品甲',
      url: null,
      quantity: 2,
      unitPrice: '3.00',
      commentCount: 0,
      estimatedAmount: '6.00',
      screenshotContentVersionIds: [],
    },
  ],
  leadScreenshotContentVersionIds: ['version-1'],
  version: 1,
  pushedAt: null,
  pushedByUserId: null,
  pushedByDisplayName: null,
  reviewDecision: null,
  createdAt: '2026-09-21T04:00:00Z',
  updatedAt: '2026-09-21T04:00:00Z',
  capabilities: {
    edit: true,
    push: true,
    withdrawApply: false,
    evidenceDecide: false,
    transferToNotary: false,
    createEvidenceBatch: false,
    proxyConfirmEvidence: false,
    productScreenshotsEdit: false,
  },
  notaryMatters: [],
  pendingWithdrawalApplication: null,
  evidenceDecision: null,
  customerEvidenceConfirmation: null,
  history: [],
  departmentId: 'd',
  responsibleUserId: 'u',
  teamId: null,
  creationChannel: 'MANUAL',
  externalSourceRef: null,
} satisfies LeadDetail;

const formContext = {
  customers: [],
  operators: [],
  dictionaries: {
    caseTypes: [
      { value: 'CIVIL', label: '民事' },
      { value: 'CRIMINAL', label: '刑事' },
    ],
    infringementTypes: [
      { value: 'TRADEMARK', label: '商标权' },
      { value: 'SOFTWARE_COPYRIGHT', label: '软件著作权' },
    ],
    sources: [
      { value: 'ONLINE', label: '线上' },
      { value: 'OFFLINE', label: '线下' },
    ],
    platforms: {
      ONLINE: [
        { value: 'TAOBAO', label: '淘宝' },
        { value: 'TMALL', label: '天猫' },
      ],
      OFFLINE: [{ value: 'MEITUAN', label: '美团' }],
    },
  },
};

const DrawerStub = defineComponent({
  props: {
    modelValue: Boolean,
    beforeClose: Function as PropType<(done: () => void) => void>,
  },
  setup(props, { slots }) {
    return () =>
      props.modelValue
        ? h('section', { role: 'dialog' }, [
            h(
              'button',
              {
                'data-test': 'close-drawer',
                onClick: () => props.beforeClose?.(() => {}),
              },
              '关闭',
            ),
            slots.default?.(),
            slots.footer?.(),
          ])
        : null;
  },
});

const cleanups: Array<() => void> = [];
async function mountPage(path = '/leads/lead-1') {
  const pinia = createPinia();
  setActivePinia(pinia);
  useAuthStore().session = {
    principalType: 'INTERNAL',
    user: { id: 'operator-1', displayName: '运营甲', username: 'operator' },
    department: { id: 'department-1', name: '知产部' },
    departments: [{ id: 'department-1', name: '知产部' }],
    customer: null,
    notaryOffice: null,
    authorizationRevision: 1,
    expiresAt: '2099-01-01T00:00:00.000Z',
    csrfToken: 'test-csrf',
  };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/leads/:id', component: LeadDetailPage },
      { path: '/leads/:id/edit', component: { template: '<div />' } },
      { path: '/leads', component: { template: '<div />' } },
    ],
  });
  await router.push(path);
  await router.isReady();
  const wrapper = mount(
    { components: { RouterView }, template: '<RouterView />' },
    {
      global: {
        plugins: [pinia, router],
        stubs: {
          ElDrawer: DrawerStub,
          MaterialPreviewDialog: previewDialogStub,
          LeadDecisionPanel: decisionPanelStub,
        },
      },
    },
  );
  cleanups.push(() => wrapper.unmount());
  await flushPromises();
  return wrapper;
}

beforeEach(() => {
  vi.resetAllMocks();
  sessionStorage.clear();
  leadApi.getLead.mockResolvedValue(lead);
  leadApi.getLeadEditContext.mockResolvedValue(formContext);
  leadApi.updateLead.mockResolvedValue(lead);
  notaryApi.listNotaryOffices.mockResolvedValue({
    items: [{ id: 'office-1', name: '广州市南方公证处', status: 'ACTIVE' }],
    capabilities: { create: false },
  });
  notaryApi.createNotaryMatter.mockResolvedValue({
    id: 'matter-1',
    businessNo: 'NT-20260924-001',
    leadId: 'lead-1',
    leadStatus: 'TRANSFERRED_TO_NOTARY',
    leadVersion: 4,
    stage: 'PENDING_EVIDENCE',
    notaryOffice: { id: 'office-1', name: '广州市南方公证处' },
    selectedProductIds: ['p'],
    selectedContentVersionIds: ['version-1'],
    evidenceMode: 'ONLINE_PURCHASE',
    batchPurpose: '首批线上取证',
    createdAt: '2026-09-24T01:00:00.000Z',
  });
  customerApi.getCustomer.mockResolvedValue({
    id: 'customer-1',
    name: '客户甲',
  });
  holderApi.getCustomerRightsHolder.mockResolvedValue({
    id: 'holder-1',
    name: '主体甲',
  });
  materialApi.listOwnerMaterials.mockResolvedValue({
    items: [
      {
        id: 'material-1',
        status: 'ACTIVE',
        currentVersionId: 'version-1',
        contentVersions: [
          { id: 'version-1', originalFilename: '侵权截图.png' },
        ],
      },
    ],
    total: 1,
  });
  materialApi.downloadMaterialVersion.mockResolvedValue(undefined);
  leadApi.pushLead.mockResolvedValue({
    id: lead.id,
    businessNo: lead.businessNo,
    status: 'WAITING_REVIEW',
    version: 2,
    pushedAt: '2026-09-22T02:00:00.000Z',
    pushedByUserId: 'u',
    pushedByDisplayName: '运营甲',
  });
});

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  vi.restoreAllMocks();
  sessionStorage.clear();
});
const waiting: LeadDetail = {
  ...lead,
  status: 'WAITING_EVIDENCE_DECISION',
  version: 3,
  capabilities: {
    ...lead.capabilities,
    edit: false,
    push: false,
    evidenceDecide: true,
    transferToNotary: true,
  },
};
async function openTransfer(wrapper: Awaited<ReturnType<typeof mountPage>>) {
  await wrapper.get('[data-test="open-lead-workflow"]').trigger('click');
  await flushPromises();
  await wrapper.get('[data-test="choose-transfer"]').setValue();
  await wrapper.get('[data-test="select-product-p"]').setValue(true);
  await wrapper.get('[data-test="select-evidence-version-1"]').setValue(true);
  await wrapper.get('[data-test="notary-office"]').setValue('office-1');
  await wrapper.get('[data-test="batch-purpose"]').setValue('首批线上取证');
}
describe('LeadDetailPage', () => {
  it('returns to the validated filtered lead list path', async () => {
    const wrapper = await mountPage(
      '/leads/lead-1?returnTo=%2Fleads%3Fstatus%3DARCHIVED%26page%3D2',
    );
    expect(wrapper.get('.back-link').attributes('href')).toBe(
      '/leads?status=ARCHIVED&page=2',
    );
  });
  it('opens review and confirmation cards only in their workflow states', async () => {
    leadApi.getLead
      .mockResolvedValueOnce({
        ...lead,
        status: 'WAITING_REVIEW',
        capabilities: { ...lead.capabilities, proxyReview: true },
      })
      .mockResolvedValueOnce({
        ...lead,
        status: 'WAITING_EVIDENCE_DECISION',
        capabilities: { ...lead.capabilities, transferToNotary: true },
      });
    const reviewPage = await mountPage();
    expect(reviewPage.find('[data-test="confirm-lead"]').exists()).toBe(false);
    await reviewPage.get('[data-test="review-lead"]').trigger('click');
    expect(
      reviewPage
        .get('[data-test="decision-panel-stub"]')
        .attributes('data-kind'),
    ).toBe('review');
    await reviewPage.get('[data-test="decision-panel-close"]').trigger('click');

    const confirmPage = await mountPage();
    expect(confirmPage.find('[data-test="review-lead"]').exists()).toBe(false);
    await confirmPage.get('[data-test="confirm-lead"]').trigger('click');
    expect(
      confirmPage
        .get('[data-test="decision-panel-stub"]')
        .attributes('data-kind'),
    ).toBe('confirm');
  });
  it('edits archived ordinary fields and cancels without advancing the workflow', async () => {
    const original = {
      ...lead,
      status: 'ARCHIVED',
      capabilities: {
        ...lead.capabilities,
        edit: false,
        push: false,
        routineEdit: true,
      },
    };
    const updated = { ...original, version: 2, shopName: '线索新店铺' };
    leadApi.getLead.mockResolvedValueOnce(original).mockResolvedValue(updated);
    leadApi.updateLeadRoutine.mockResolvedValue(undefined);
    const wrapper = await mountPage();
    await wrapper.get('[data-test="edit-lead-base-card"]').trigger('click');
    await flushPromises();
    await wrapper.get('input[name="shopName"]').setValue('取消内容');
    await wrapper.get('[data-test="facts-cancel"]').trigger('click');
    expect(leadApi.updateLeadRoutine).not.toHaveBeenCalled();
    await wrapper.get('[data-test="edit-lead-base-card"]').trigger('click');
    await flushPromises();
    await wrapper.get('input[name="shopName"]').setValue('线索新店铺');
    await wrapper.get('[data-test="lead-facts-form"]').trigger('submit');
    await flushPromises();
    expect(leadApi.updateLeadRoutine).toHaveBeenCalledWith(
      'lead-1',
      expect.objectContaining({
        expectedRevision: 1,
        shopName: '线索新店铺',
        remark: '备注',
      }),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(wrapper.text()).toContain('线索新店铺');
    expect(leadApi.pushLead).not.toHaveBeenCalled();
    expect(leadApi.decideLeadNoEvidence).not.toHaveBeenCalled();
  });
  it('edits business fields inside the base card without leaving the page', async () => {
    const wrapper = await mountPage();
    expect(wrapper.find('[data-test="edit-lead"]').exists()).toBe(false);
    await wrapper.get('[data-test="edit-lead-base-card"]').trigger('click');
    await flushPromises();
    expect(leadApi.getLeadEditContext).toHaveBeenCalledWith('lead-1');
    expect(wrapper.find('[data-test="lead-facts"]').exists()).toBe(false);
    const locked = wrapper.get('[data-test="lead-facts-locked"]');
    expect(locked.text()).toContain('客户甲');
    expect(locked.text()).toContain('主体甲');
    expect(locked.text()).toContain('运营甲');
    await wrapper.get('select[name="caseType"]').setValue('CRIMINAL');
    await wrapper.get('select[name="platform"]').setValue('TMALL');
    await wrapper.get('[data-test="lead-facts-form"]').trigger('submit');
    await flushPromises();
    expect(leadApi.updateLead).toHaveBeenCalledWith(
      'lead-1',
      expect.objectContaining({
        caseType: 'CRIMINAL',
        platform: 'TMALL',
        shopName: '测试店铺',
        expectedVersion: 1,
        products: [
          expect.objectContaining({ id: 'p', title: '商品甲', quantity: 2 }),
        ],
      }),
    );
    expect(leadApi.updateLeadRoutine).not.toHaveBeenCalled();
  });
  it('adds a product and saves the product card in place', async () => {
    leadApi.updateLead.mockResolvedValue({ ...lead, version: 2 });
    const wrapper = await mountPage();
    await wrapper.get('[data-test="add-lead-product"]').trigger('click');
    await flushPromises();
    const rows = wrapper.findAll('[data-test="lead-product-row"]');
    expect(rows).toHaveLength(2);
    await rows[1]!.get('[data-test="lead-product-title"]').setValue('新增商品');
    await rows[1]!.get('[data-test="lead-product-price"]').setValue('5.00');
    await wrapper.get('[data-test="lead-products-save"]').trigger('click');
    await flushPromises();
    const [id, payload] = leadApi.updateLead.mock.calls.at(-1)!;
    expect(id).toBe('lead-1');
    expect(payload.expectedVersion).toBe(1);
    expect(payload.products).toHaveLength(2);
    expect(payload.products[0]).toMatchObject({ id: 'p', title: '商品甲' });
    expect(payload.products[1]).toMatchObject({
      title: '新增商品',
      unitPrice: '5.00',
      quantity: 0,
      commentCount: 0,
    });
    expect(payload.products[1].id).toMatch(/^[0-9a-f-]{36}$/u);
  });
  it('routes post-push edits through updateLeadRoutine with full card fields', async () => {
    leadApi.getLead.mockResolvedValue({
      ...lead,
      status: 'TRANSFERRED_TO_NOTARY',
      capabilities: { ...lead.capabilities, edit: false, routineEdit: true },
    });
    leadApi.updateLeadRoutine.mockResolvedValue(undefined);
    const wrapper = await mountPage();
    expect(wrapper.find('[data-test="add-lead-product"]').exists()).toBe(true);
    await wrapper.get('[data-test="edit-lead-products-card"]').trigger('click');
    await wrapper.get('[data-test="lead-product-title"]').setValue('新商品');
    await wrapper.get('[data-test="lead-products-save"]').trigger('click');
    await flushPromises();
    expect(leadApi.updateLead).not.toHaveBeenCalled();
    expect(leadApi.updateLeadRoutine).toHaveBeenCalledWith(
      'lead-1',
      expect.objectContaining({
        shopName: '测试店铺',
        remark: '备注',
        allowProductListEdit: true,
        products: [
          expect.objectContaining({ id: 'p', title: '新商品', quantity: 2 }),
        ],
      }),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });
  it('reopens a pending push after the server advanced and the drawer fresh read failed', async () => {
    const identity = 'operator-1:INTERNAL:department-1:1';
    sessionStorage.setItem(
      'dev-cor:lead-workflow:pending',
      JSON.stringify({
        [identity]: {
          identity,
          leadId: lead.id,
          expectedVersion: 1,
          idempotencyKey: 'detail-original-recovery',
          action: 'push',
          body: { expectedVersion: 1 },
        },
      }),
    );
    const current: LeadDetail = {
      ...lead,
      status: 'WAITING_REVIEW',
      version: 2,
      capabilities: { ...lead.capabilities, push: false, edit: false },
    };
    leadApi.getLead
      .mockResolvedValueOnce(current)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(current);
    const wrapper = await mountPage();
    expect(wrapper.find('[data-test="push-lead"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('资料加载失败');
    await wrapper.get('[data-test="close-drawer"]').trigger('click');
    await flushPromises();
    await wrapper.get('[data-test="reopen-pending-lead"]').trigger('click');
    await flushPromises();
    await wrapper.get('[data-test="retry-unknown-lead"]').trigger('click');
    await flushPromises();
    expect(leadApi.pushLead).toHaveBeenCalledExactlyOnceWith(
      lead.id,
      1,
      'detail-original-recovery',
    );
    expect(wrapper.find('[data-test="reopen-pending-lead"]').exists()).toBe(
      false,
    );
  });
  it.each(['user', 'department', 'revision'] as const)(
    'clears sensitive detail and ignores late reads after %s changes',
    async (change) => {
      let resolveOld!: (value: LeadDetail) => void;
      leadApi.getLead
        .mockResolvedValueOnce(lead)
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              resolveOld = resolve;
            }),
        )
        .mockRejectedValueOnce(
          new ApiError('forbidden', 403, 'ACTION_FORBIDDEN'),
        );
      const wrapper = await mountPage();
      expect(wrapper.text()).toContain('客户甲');
      await wrapper.get('[data-test="refresh"]').trigger('click');
      const oldSignal = leadApi.getLead.mock.calls[1]![1].signal as AbortSignal;
      const auth = useAuthStore();
      auth.session = {
        ...auth.session!,
        ...(change === 'revision'
          ? { authorizationRevision: 2 }
          : change === 'user'
            ? { user: { ...auth.session!.user, id: 'operator-2' } }
            : { department: { id: 'department-2', name: '另一部门' } }),
      };
      await flushPromises();
      expect(oldSignal.aborted).toBe(true);
      resolveOld(lead);
      await flushPromises();
      expect(wrapper.text()).not.toContain('客户甲');
      expect(wrapper.text()).not.toContain('测试店铺');
      expect(wrapper.find('[data-test="push-lead"]').exists()).toBe(false);
      expect(
        wrapper.find('[data-test="download-screenshot-version-1"]').exists(),
      ).toBe(false);
      wrapper.unmount();
    },
  );

  it('reloads a reused detail route without keeping the prior source', async () => {
    const wrapper = await mountPage();
    leadApi.getLead.mockResolvedValueOnce({
      ...lead,
      id: 'lead-2',
      shopName: '另一来源店铺',
    });
    await wrapper.vm.$router.push('/leads/lead-2');
    await flushPromises();
    expect(leadApi.getLead).toHaveBeenLastCalledWith(
      'lead-2',
      expect.any(Object),
    );
    expect(wrapper.text()).toContain('另一来源店铺');
    expect(wrapper.text()).not.toContain('测试店铺');
    wrapper.unmount();
  });

  it('assigns waiting review to the client without an internal confirmation action', async () => {
    leadApi.getLead.mockResolvedValue({
      ...lead,
      status: 'WAITING_REVIEW',
      capabilities: { ...lead.capabilities, push: false, edit: false },
    });
    const wrapper = await mountPage();
    expect(wrapper.get('[data-test="lead-workflow-status"]').text()).toContain(
      '等待客户审核',
    );
    expect(wrapper.get('[data-test="lead-workflow-status"]').text()).toContain(
      '不能代客户确认',
    );
    expect(wrapper.find('[data-test="handoff-form-link"]').exists()).toBe(
      false,
    );
    expect(notaryApi.createNotaryMatter).not.toHaveBeenCalled();
  });

  it('uses the Demo detail grid, product table and attachment section', async () => {
    const wrapper = await mountPage();

    expect(wrapper.get('[data-test="lead-facts"]').classes()).toContain(
      'demo-detail-grid',
    );
    expect(
      wrapper.get('[data-test="lead-products-table"]').find('table').exists(),
    ).toBe(true);
    expect(wrapper.get('[data-test="lead-attachments"]').text()).toContain(
      '侵权截图.png',
    );
    expect(wrapper.find('[data-test="lead-workflow"]').exists()).toBe(false);
    expect(wrapper.get('[data-test="lead-attachments"]').text()).toContain(
      '历史截图',
    );
    await wrapper
      .get('[data-test="preview-screenshot-version-1"]')
      .trigger('click');
    expect(
      wrapper.get('[data-test="preview-dialog-stub"]').attributes(),
    ).toMatchObject({
      'data-material-id': 'material-1',
      'data-version-id': 'version-1',
    });
  });

  it('does not expose material version ids when screenshot reading fails', async () => {
    materialApi.listOwnerMaterials.mockRejectedValue(new Error('unavailable'));
    const wrapper = await mountPage();
    expect(wrapper.get('[data-test="lead-attachments"]').text()).toContain(
      '截图暂时无法读取',
    );
    expect(wrapper.get('[data-test="lead-attachments"]').text()).not.toContain(
      'version-1',
    );
  });

  it('renders real detail fields, record information and push action', async () => {
    leadApi.getLead.mockResolvedValueOnce({
      ...lead,
      shopExternalId: 'SHOP-42',
      pushedAt: '2026-09-22T04:00:00Z',
      pushedByDisplayName: '运营甲',
    });
    const wrapper = await mountPage();
    expect(wrapper.text()).toContain('权利主体');
    expect(wrapper.text()).toContain('案件类型');
    expect(wrapper.text()).toContain('运营甲');
    expect(customerApi.getCustomer).not.toHaveBeenCalled();
    expect(holderApi.getCustomerRightsHolder).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain('客户甲');
    expect(wrapper.text()).toContain('主体甲');
    expect(wrapper.text()).toContain('测试店铺');
    const facts = wrapper.get('[data-test="lead-facts"]');
    expect(facts.text()).toContain('来源');
    expect(facts.text()).toContain('平台');
    expect(facts.text()).toContain('店铺名');
    expect(facts.text()).toContain('店铺 ID');
    expect(facts.text()).toContain('SHOP-42');
    expect(wrapper.get('[data-test="push-record"]').text()).toContain('推送于');
    expect(wrapper.text()).toContain('商品甲');
    expect(wrapper.text()).toContain('6.00');
    expect(wrapper.text()).toContain('侵权截图.png');
    expect(wrapper.text()).toContain('版本 1');
    expect(wrapper.find('[data-test="push-lead"]').exists()).toBe(true);
    expect(materialApi.listOwnerMaterials).toHaveBeenCalledWith(
      'LEAD',
      'lead-1',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    await wrapper
      .get('[data-test="download-screenshot-version-1"]')
      .trigger('click');
    expect(materialApi.downloadMaterialVersion).toHaveBeenCalledWith(
      'material-1',
      'version-1',
      expect.any(AbortSignal),
    );
  });

  it('shows edit only from the server capability and supports refresh', async () => {
    const wrapper = await mountPage();
    expect(wrapper.find('[data-test="edit-lead-base-card"]').exists()).toBe(
      true,
    );
    leadApi.getLead.mockResolvedValueOnce({
      ...lead,
      capabilities: { edit: false, push: false },
    });
    await wrapper.get('[data-test="refresh"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-test="edit-lead-base-card"]').exists()).toBe(
      false,
    );
    expect(wrapper.find('[data-test="push-lead"]').exists()).toBe(false);
  });

  it('shows the proxy customer choice panel only when the server grants it', async () => {
    const wrapper = await mountPage();
    expect(wrapper.find('[data-test="proxy-evidence-open"]').exists()).toBe(
      false,
    );
    leadApi.getLead.mockResolvedValueOnce({
      ...lead,
      capabilities: { ...lead.capabilities, proxyConfirmEvidence: true },
    });
    await wrapper.get('[data-test="refresh"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-test="proxy-evidence-open"]').exists()).toBe(
      true,
    );
  });

  it('shows only authorized names even when master data cannot be read', async () => {
    customerApi.getCustomer.mockRejectedValue(
      new ApiError('禁止读取', 403, 'FORBIDDEN'),
    );
    holderApi.getCustomerRightsHolder.mockRejectedValue(
      new ApiError('禁止读取', 403, 'FORBIDDEN'),
    );
    leadApi.getLead.mockResolvedValue({
      ...lead,
      displayNames: {
        customerName: '客户名称不可见',
        rightsHolderName: '权利主体名称不可见',
        responsibleUserName: '负责人名称不可见',
      },
    });
    const wrapper = await mountPage();
    expect(wrapper.text()).toContain('客户名称不可见');
    expect(wrapper.text()).toContain('权利主体名称不可见');
    expect(wrapper.text()).toContain('负责人名称不可见');
    expect(wrapper.get('[data-test="lead-facts"]').text()).not.toContain(
      'customer-1',
    );
    expect(wrapper.get('[data-test="lead-facts"]').text()).not.toContain(
      'holder-1',
    );
    expect(customerApi.getCustomer).not.toHaveBeenCalled();
    expect(holderApi.getCustomerRightsHolder).not.toHaveBeenCalled();
  });

  it('labels proxy evidence choice as an operations proxy and keeps it separate from review', async () => {
    leadApi.getLead.mockResolvedValueOnce({
      ...lead,
      customerEvidenceConfirmation: {
        id: 'evidence-choice-1',
        result: 'EVIDENCE',
        actorKind: 'INTERNAL_PROXY',
        actorDisplayName: '运营甲',
        decidedAt: '2026-09-22T04:00:00Z',
        reason: null,
      },
      reviewDecision: null,
    });
    const wrapper = await mountPage();
    const record = wrapper.get('[data-test="customer-evidence-confirmation"]');
    expect(record.text()).toContain('同意取证');
    expect(record.text()).toContain('运营代办（客户决定）');
    expect(record.text()).toContain('运营甲');
    expect(record.text()).toContain('决定时间');
    expect(wrapper.find('[data-test="client-review-record"]').exists()).toBe(
      false,
    );
    expect(notaryApi.createNotaryMatter).not.toHaveBeenCalled();
  });

  it('does not infer a customer choice or date from an old operator archive', async () => {
    leadApi.getLead.mockResolvedValueOnce({
      ...lead,
      status: 'ARCHIVED',
      evidenceDecision: {
        result: 'NO_EVIDENCE',
        reason: '旧运营归档',
        decidedAt: '2026-09-22T04:00:00Z',
        decidedByDisplayName: '运营甲',
        archiveType: 'NO_EVIDENCE',
        archivedAt: '2026-09-22T04:00:00Z',
      },
      customerEvidenceConfirmation: null,
    });
    const wrapper = await mountPage();
    const record = wrapper.get('[data-test="customer-evidence-confirmation"]');
    expect(record.text()).toContain('未记录客户决定；决定日期未记录。');
    expect(record.text()).not.toContain('2026-09-22');
    expect(
      wrapper.get('[data-test="evidence-decision-record"]').text(),
    ).toContain('运营不取证归档记录');
  });

  it('renders proxy evidence choices in history without relabeling withdrawal confirmation', async () => {
    leadApi.getLead.mockResolvedValueOnce({
      ...lead,
      history: [
        {
          kind: 'CUSTOMER_EVIDENCE_CONFIRMATION',
          id: 'proxy-evidence-1',
          fromVersion: 3,
          toVersion: 4,
          result: 'EVIDENCE',
          reason: null,
          actorKind: 'INTERNAL_PROXY',
          actorDisplayName: '运营代办人',
          occurredAt: '2026-10-15T00:00:00Z',
        },
        {
          kind: 'CUSTOMER_EVIDENCE_CONFIRMATION',
          id: 'proxy-evidence-2',
          fromVersion: 4,
          toVersion: 5,
          result: 'NO_EVIDENCE',
          reason: '客户确认暂不取证',
          actorKind: 'INTERNAL_PROXY',
          actorDisplayName: '运营代办人',
          occurredAt: '2026-10-16T00:00:00Z',
        },
        {
          kind: 'WITHDRAWAL_CONFIRMATION',
          id: 'withdrawal-confirmation-1',
          applicationId: 'withdrawal-1',
          fromVersion: 5,
          toVersion: 6,
          occurredAt: '2026-10-17T00:00:00Z',
        },
      ],
    });
    const wrapper = await mountPage();
    const history = wrapper.get('[data-test="withdrawal-history"]');
    expect(history.text()).toContain('客户取证选择（运营代办）');
    expect(history.text()).toContain('同意取证');
    expect(history.text()).toContain('不取证');
    expect(history.text()).toContain('运营代办人');
    expect(history.text()).toContain('客户确认暂不取证');
    expect(history.text()).toContain('08:00:00');
    expect(history.text()).toContain('客户确认撤回');
  });

  it('shows an unrecorded customer choice while a newly reviewed lead awaits its evidence decision', async () => {
    leadApi.getLead.mockResolvedValueOnce({
      ...waiting,
      customerEvidenceConfirmation: null,
      evidenceDecision: null,
      notaryMatters: [],
    });
    const wrapper = await mountPage();
    const record = wrapper.get('[data-test="customer-evidence-confirmation"]');
    expect(record.text()).toContain('未记录客户决定；决定日期未记录。');
    expect(record.text()).not.toContain('运营甲');
    expect(record.text()).not.toContain('2026-09-22');
  });

  it('keeps transferred source read-only and displays exact product totals and safe links', async () => {
    const longTitle = '完整商品名称'.repeat(50);
    leadApi.getLead.mockResolvedValue({
      ...lead,
      status: 'TRANSFERRED_TO_NOTARY',
      capabilities: {
        edit: false,
        push: false,
        withdrawApply: false,
        evidenceDecide: false,
        transferToNotary: false,
        createEvidenceBatch: true,
        productScreenshotsEdit: false,
      },
      products: [
        {
          ...lead.products[0],
          id: 'p2',
          position: 2,
          title: longTitle,
          url: 'https://example.com/product',
          quantity: 2,
          commentCount: 7,
          unitPrice: '4503599627370496.51',
          estimatedAmount: '9007199254740993.02',
          screenshotContentVersionIds: [],
        },
        {
          ...lead.products[0],
          position: 1,
          title: '评论估算商品',
          quantity: 0,
          commentCount: 3,
          unitPrice: '0.10',
          estimatedAmount: '0.30',
          screenshotContentVersionIds: [],
          url: 'javascript:alert(1)',
        },
      ],
    });
    const wrapper = await mountPage();
    expect(wrapper.find('[data-test="edit-lead-base-card"]').exists()).toBe(
      false,
    );
    expect(wrapper.find('[data-test="add-lead-product"]').exists()).toBe(false);
    expect(wrapper.find('[data-test="push-lead"]').exists()).toBe(false);
    expect(wrapper.find('[data-test="open-lead-workflow"]').exists()).toBe(
      true,
    );
    const table = wrapper.get('[data-test="lead-products-table"]');
    expect(table.findAll('thead th').map((cell) => cell.text())).toEqual([
      '商品名称',
      '商品链接',
      '销量',
      '单价（元）',
      '评论数',
      '销售额（元）',
      '商品截图',
    ]);
    expect(table.get('tbody tr').text()).toContain('评论估算商品');
    expect(table.text()).toContain(longTitle);
    expect(table.findAll('a')).toHaveLength(1);
    expect(table.get('a').attributes('href')).toBe(
      'https://example.com/product',
    );
    expect(table.text()).toContain('无有效商品链接');
    expect(table.text()).not.toContain('javascript:');
    expect(
      table
        .get('[data-test="lead-product-summary"]')
        .findAll('td')
        .map((cell) => cell.text()),
    ).toEqual(['9007199254740993.32', '']);
  });

  it('extracts douyin share links and shows kuaishou tokens as copyable plain text', async () => {
    const douyinRaw =
      '4.84 11/13 E@h.oQ CUL:/ 【抖音商城】https://v.douyin.com/pHdTCR3w0aw/ 【奥特曼卡片】';
    const kuaishouToken = '【艳姨臻选】##X7iCjIgBblcw1hA##';
    leadApi.getLead.mockResolvedValue({
      ...lead,
      products: [
        {
          ...lead.products[0],
          id: 'p-douyin',
          position: 1,
          title: '抖音商品',
          url: douyinRaw,
        },
        {
          ...lead.products[0],
          id: 'p-kuaishou',
          position: 2,
          title: '快手商品',
          url: kuaishouToken,
        },
      ],
    });
    const wrapper = await mountPage();
    const table = wrapper.get('[data-test="lead-products-table"]');
    const links = table.findAll('a');
    expect(links).toHaveLength(1);
    expect(links[0]!.attributes('href')).toBe(
      'https://v.douyin.com/pHdTCR3w0aw/',
    );
    expect(links[0]!.text()).toBe('https://v.douyin.com/pHdTCR3w0aw/');
    expect(table.text()).toContain(kuaishouToken);
    expect(table.text()).not.toContain('无有效商品链接');

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(globalThis.navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    await table.get('[aria-label="复制商品链接：抖音商品"]').trigger('click');
    await table.get('[aria-label="复制商品链接：快手商品"]').trigger('click');
    expect(writeText).toHaveBeenNthCalledWith(
      1,
      'https://v.douyin.com/pHdTCR3w0aw/',
    );
    expect(writeText).toHaveBeenNthCalledWith(2, kuaishouToken);
    Reflect.deleteProperty(globalThis.navigator, 'clipboard');
  });

  it('uploads and associates a product screenshot only when the server capability is true', async () => {
    const editableScreenshots = {
      ...lead,
      capabilities: { ...lead.capabilities, productScreenshotsEdit: true },
    };
    leadApi.getLead.mockResolvedValue(editableScreenshots);
    materialApi.listOwnerMaterials.mockResolvedValue({ items: [] });
    materialApi.uploadMaterialFile.mockResolvedValue({
      materialId: 'material-new',
      contentVersionId: 'version-new',
      originalFilename: 'new.png',
      purpose: 'LEAD_SCREENSHOT',
      mimeType: 'image/png',
      sizeBytes: 5,
      sha256: 'a'.repeat(64),
    });
    leadApi.updateLeadProductScreenshots.mockResolvedValue(lead);
    const wrapper = await mountPage();
    const input = wrapper.get('input[type="file"][aria-label="替换商品截图"]');
    const file = new File(['image'], 'new.png', { type: 'image/png' });
    Object.defineProperty(input.element, 'files', {
      configurable: true,
      value: [file],
    });
    await input.trigger('change');
    await flushPromises();
    expect(materialApi.uploadMaterialFile).toHaveBeenCalledWith(
      expect.objectContaining({ ownerType: 'LEAD', ownerId: 'lead-1' }),
    );
    expect(leadApi.updateLeadProductScreenshots).toHaveBeenCalledWith(
      'lead-1',
      'p',
      { expectedVersion: 1, screenshotContentVersionIds: ['version-new'] },
    );
    wrapper.unmount();
  });

  it('aborts pending detail reads when the account context unmounts the page', async () => {
    let resolveOld!: (value: unknown) => void;
    leadApi.getLead.mockReturnValue(
      new Promise((resolve) => {
        resolveOld = resolve;
      }),
    );
    const wrapper = await mountPage();
    const signal = leadApi.getLead.mock.calls[0]?.[1].signal as AbortSignal;
    wrapper.unmount();
    expect(signal.aborted).toBe(true);
    resolveOld(lead);
    await flushPromises();
    expect(materialApi.listOwnerMaterials).not.toHaveBeenCalled();
    expect(notaryApi.listNotaryOffices).not.toHaveBeenCalled();
  });

  it('shows a human operator name in the push record', async () => {
    leadApi.getLead.mockResolvedValue({
      ...lead,
      status: 'WAITING_REVIEW',
      pushedAt: '2026-09-22T02:00:00.000Z',
      pushedByUserId: 'user-uuid',
      pushedByDisplayName: '运营甲',
      capabilities: { edit: false, push: false },
    });

    const wrapper = await mountPage();

    expect(wrapper.get('[data-test="push-record"]').text()).toContain('运营甲');
    expect(wrapper.get('[data-test="push-record"]').text()).not.toContain(
      'user-uuid',
    );
  });

  it('shows the formal client decision read-only using the reviewer snapshot', async () => {
    leadApi.getLead.mockResolvedValue({
      ...lead,
      status: 'WAITING_EVIDENCE_DECISION',
      version: 3,
      pushedAt: '2026-09-22T02:00:00.000Z',
      pushedByUserId: 'operator-uuid',
      pushedByDisplayName: '运营甲',
      reviewDecision: {
        result: 'INFRINGEMENT',
        reviewerDisplayName: '企业审核员',
        decidedAt: '2026-09-22T03:00:00.000Z',
      },
      capabilities: { edit: false, push: false },
    });
    const wrapper = await mountPage();
    expect(wrapper.text()).toContain('线索待确认');
    const record = wrapper.get('[data-test="client-review-record"]');
    expect(record.text()).toContain('客户审核记录');
    expect(record.text()).toContain('审核结果侵权');
    expect(record.text()).toContain('企业审核员');
    expect(record.text()).toContain('2026');
    expect(record.text()).not.toContain('reviewer-uuid');
    expect(wrapper.text()).not.toContain('确认取证');
    expect(wrapper.text()).not.toContain('不取证');
    expect(wrapper.text()).not.toContain('移交公证');
    expect(wrapper.find('[data-test="push-lead"]').exists()).toBe(false);
  });

  it('shows archived no-infringement reason and archive date without an operator review action', async () => {
    leadApi.getLead.mockResolvedValue({
      ...lead,
      status: 'ARCHIVED',
      version: 3,
      pushedAt: '2026-09-22T02:00:00.000Z',
      pushedByUserId: 'operator-uuid',
      pushedByDisplayName: '运营甲',
      reviewDecision: {
        result: 'NO_INFRINGEMENT',
        reason: '经核对未使用我司标识',
        reviewerDisplayName: '企业审核员',
        decidedAt: '2026-09-22T03:00:00.000Z',
        archiveType: 'NO_INFRINGEMENT',
        archivedAt: '2026-09-22T03:00:00.000Z',
      },
      capabilities: { edit: false, push: false },
    });
    const wrapper = await mountPage();
    const record = wrapper.get('[data-test="client-review-record"]');
    expect(record.text()).toContain('审核结果不侵权');
    expect(record.text()).toContain('经核对未使用我司标识');
    expect(record.text()).toContain('归档日期');
    expect(wrapper.find('[data-test="push-lead"]').exists()).toBe(false);
    expect(wrapper.find('[data-test="push-lead"]').exists()).toBe(false);
  });

  it('does not infer a client decision from the lead status alone', async () => {
    leadApi.getLead.mockResolvedValue({
      ...lead,
      status: 'WAITING_EVIDENCE_DECISION',
      reviewDecision: null,
      capabilities: { edit: false, push: false },
    });
    const wrapper = await mountPage();
    expect(wrapper.find('[data-test="client-review-record"]').exists()).toBe(
      false,
    );
  });

  it('shows only the exact screenshot versions referenced by the Lead', async () => {
    leadApi.getLead.mockResolvedValue({
      ...lead,
      leadScreenshotContentVersionIds: ['version-b'],
    });
    materialApi.listOwnerMaterials.mockResolvedValue({
      items: [
        {
          id: 'material-a',
          status: 'ACTIVE',
          currentVersionId: 'version-a',
          contentVersions: [
            { id: 'version-a', originalFilename: '旧截图.png' },
          ],
        },
        {
          id: 'material-b',
          status: 'ACTIVE',
          currentVersionId: 'version-b',
          contentVersions: [
            { id: 'version-b', originalFilename: '当前截图.png' },
          ],
        },
      ],
      total: 2,
    });

    const wrapper = await mountPage();
    expect(wrapper.text()).toContain('当前截图.png');
    expect(wrapper.text()).not.toContain('旧截图.png');
    expect(
      wrapper.find('[data-test="download-screenshot-version-a"]').exists(),
    ).toBe(false);
    expect(
      wrapper.find('[data-test="download-screenshot-version-b"]').exists(),
    ).toBe(true);
  });
  it('reuses the exact transfer form and shows only its verified receipt, clearing a stale direct link on refresh', async () => {
    leadApi.getLead.mockResolvedValue(waiting);
    const transferred: LeadDetail = {
      ...waiting,
      status: 'TRANSFERRED_TO_NOTARY',
      version: 4,
      capabilities: {
        ...waiting.capabilities,
        transferToNotary: false,
        evidenceDecide: false,
      },
      notaryMatters: [
        {
          id: 'matter-1',
          businessNo: 'NT-20260924-001',
          stage: 'PENDING_EVIDENCE',
          notaryOfficeName: '公证处',
          batchPurpose: '首批线上取证',
          createdAt: '2026-10-15T00:00:00Z',
        },
      ],
    };
    notaryApi.createNotaryMatter.mockImplementationOnce(async () => {
      leadApi.getLead.mockResolvedValue(transferred);
      return { id: 'matter-1', businessNo: 'NT-20260924-001' };
    });
    const wrapper = await mountPage();
    await openTransfer(wrapper);
    await wrapper.get('[data-test="submit-lead-workflow"]').trigger('click');
    await flushPromises();
    expect(notaryApi.createNotaryMatter).toHaveBeenCalledExactlyOnceWith(
      lead.id,
      {
        selectedProductIds: ['p'],
        selectedContentVersionIds: ['version-1'],
        notaryOfficeId: 'office-1',
        evidenceMode: 'ONLINE_PURCHASE',
        batchPurpose: '首批线上取证',
        expectedVersion: 3,
      },
      expect.any(String),
    );
    expect(
      wrapper.get('[data-test="handoff-matter-link"]').attributes('href'),
    ).toBe('/notary-matters/matter-1');
    leadApi.getLead.mockResolvedValue({ ...transferred, notaryMatters: [] });
    await wrapper.get('[data-test="refresh"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-test="handoff-matter-link"]').exists()).toBe(
      false,
    );
    expect(wrapper.find('[data-test="matter-link-matter-1"]').exists()).toBe(
      false,
    );
  });
  it.each([503, 403, 404])(
    'does not retain a receipt link when formal read returns %s',
    async (status) => {
      leadApi.getLead.mockResolvedValue(waiting);
      notaryApi.createNotaryMatter.mockImplementationOnce(async () => {
        leadApi.getLead.mockRejectedValue(
          new ApiError(
            'unavailable',
            status,
            status === 404 ? 'RESOURCE_NOT_FOUND' : 'ACTION_FORBIDDEN',
          ),
        );
        return { id: 'matter-1', businessNo: 'NT-1' };
      });
      const wrapper = await mountPage();
      await openTransfer(wrapper);
      await wrapper.get('[data-test="submit-lead-workflow"]').trigger('click');
      await flushPromises();
      expect(wrapper.find('[data-test="handoff-matter-link"]').exists()).toBe(
        false,
      );
      expect(wrapper.find('[data-test="lead-workflow-form"]').exists()).toBe(
        false,
      );
    },
  );
  it('reuses no-evidence form and reloads the real immutable decision instead of guessing the new stage', async () => {
    leadApi.getLead.mockResolvedValue(waiting);
    leadApi.decideLeadNoEvidence.mockImplementationOnce(async () => {
      leadApi.getLead.mockResolvedValue({
        ...waiting,
        status: 'ARCHIVED',
        version: 4,
        capabilities: {
          ...waiting.capabilities,
          evidenceDecide: false,
          transferToNotary: false,
        },
        evidenceDecision: {
          result: 'NO_EVIDENCE',
          reason: '现阶段不取证',
          decidedAt: '2026-10-15T00:00:00Z',
          decidedByDisplayName: '运营甲',
          archiveType: 'NO_EVIDENCE',
          archivedAt: '2026-10-15T00:00:00Z',
        },
        history: [
          {
            kind: 'EVIDENCE_DECISION',
            id: 'evidence-decision-1',
            fromVersion: 3,
            toVersion: 4,
            result: 'NO_EVIDENCE',
            reason: '现阶段不取证',
            archiveType: 'NO_EVIDENCE',
            archivedAt: '2026-10-15T00:00:00Z',
            decidedByDisplayName: '运营甲',
            occurredAt: '2026-10-15T00:00:00Z',
          },
        ],
      });
      return { status: 'ARCHIVED' };
    });
    const wrapper = await mountPage();
    await wrapper.get('[data-test="open-lead-workflow"]').trigger('click');
    await flushPromises();
    await wrapper.get('[data-test="choose-no-evidence"]').setValue();
    await wrapper
      .get('[data-test="no-evidence-reason"]')
      .setValue('  现阶段不取证  ');
    await wrapper.get('[data-test="submit-lead-workflow"]').trigger('click');
    await flushPromises();
    expect(leadApi.decideLeadNoEvidence).toHaveBeenCalledExactlyOnceWith(
      lead.id,
      '现阶段不取证',
      3,
      expect.any(String),
    );
    const record = wrapper.get('[data-test="evidence-decision-record"]');
    expect(record.text()).toContain('现阶段不取证');
    expect(record.text()).toContain('运营甲');
    const history = wrapper.get('[data-test="withdrawal-history"]');
    expect(history.text()).toContain('运营不取证归档');
    expect(history.text()).toContain('不取证并归档');
    expect(history.text()).not.toContain('客户确认撤回');
    expect(wrapper.find('[data-test="lead-workflow-form"]').exists()).toBe(
      false,
    );
  });
  it('revives an archived lead directly and refreshes its workflow state', async () => {
    const archived: LeadDetail = {
      ...lead,
      status: 'ARCHIVED',
      capabilities: {
        ...lead.capabilities,
        edit: false,
        push: false,
        withdrawApply: true,
        revive: true,
      },
    };
    leadApi.getLead
      .mockResolvedValueOnce(archived)
      .mockResolvedValueOnce(archived)
      .mockResolvedValue({
        ...archived,
        status: 'WAITING_PUSH',
        version: 2,
        capabilities: {
          ...archived.capabilities,
          revive: false,
          withdrawApply: false,
          push: true,
        },
        history: [
          {
            kind: 'REVIEW_DECISION',
            id: 'review-1',
            fromVersion: 1,
            toVersion: 2,
            occurredAt: '2026-10-15T00:00:00Z',
          },
        ],
      });
    leadDecisionApi.reviveLead.mockResolvedValue(undefined);
    const wrapper = await mountPage();
    await wrapper.get('[data-test="revive-lead"]').trigger('click');
    await flushPromises();
    expect(leadDecisionApi.reviveLead).toHaveBeenCalledExactlyOnceWith(
      lead.id,
      1,
      expect.any(String),
    );
    expect(wrapper.text()).toContain('待推送');
    expect(wrapper.find('[data-test="withdrawal-history"]').exists()).toBe(
      true,
    );
  });
  it('cancels a push drawer without a command and uses the shared form for a confirmed push', async () => {
    const wrapper = await mountPage();
    await wrapper.get('[data-test="push-lead"]').trigger('click');
    await flushPromises();
    await wrapper.get('[data-test="close-drawer"]').trigger('click');
    await flushPromises();
    expect(leadApi.pushLead).not.toHaveBeenCalled();
    await wrapper.get('[data-test="push-lead"]').trigger('click');
    await flushPromises();
    leadApi.pushLead.mockImplementationOnce(async () => {
      leadApi.getLead.mockResolvedValue({
        ...lead,
        version: 2,
        status: 'WAITING_REVIEW',
        capabilities: { ...lead.capabilities, push: false, edit: false },
      });
      return { id: 'receipt' };
    });
    await wrapper.get('[data-test="submit-lead-workflow"]').trigger('click');
    await flushPromises();
    expect(leadApi.pushLead).toHaveBeenCalledExactlyOnceWith(
      lead.id,
      1,
      expect.any(String),
    );
    expect(wrapper.find('[data-test="push-lead"]').exists()).toBe(false);
  });
  it('aborts downloads and hides late shared-form success after identity change', async () => {
    let resolvePush!: () => void, rejectDownload!: (error: Error) => void;
    leadApi.pushLead.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolvePush = resolve;
        }),
    );
    materialApi.downloadMaterialVersion.mockImplementationOnce(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectDownload = reject;
        }),
    );
    const wrapper = await mountPage();
    await wrapper
      .get('[data-test="download-screenshot-version-1"]')
      .trigger('click');
    const signal = materialApi.downloadMaterialVersion.mock
      .calls[0]![2] as AbortSignal;
    await wrapper.get('[data-test="push-lead"]').trigger('click');
    await flushPromises();
    await wrapper.get('[data-test="submit-lead-workflow"]').trigger('click');
    await flushPromises();
    leadApi.getLead.mockRejectedValue(
      new ApiError('denied', 403, 'ACTION_FORBIDDEN'),
    );
    const auth = useAuthStore();
    auth.session = { ...auth.session!, authorizationRevision: 2 };
    await flushPromises();
    resolvePush();
    rejectDownload(new Error('late'));
    await flushPromises();
    expect(signal.aborted).toBe(true);
    expect(wrapper.text()).not.toContain('截图下载失败');
    expect(wrapper.find('[data-test="handoff-success"]').exists()).toBe(false);
  });

  it('hides 原始来源 and 买样日期 in read-only and edit modes and hides empty legacy attachments card', async () => {
    const wrapper = await mountPage();
    expect(wrapper.text()).not.toContain('原始来源');
    expect(wrapper.text()).not.toContain('买样日期');
    expect(wrapper.find('.legacy-attachments-section').exists()).toBe(false);

    await wrapper.get('[data-test="edit-lead-base-card"]').trigger('click');
    await flushPromises();
    expect(wrapper.text()).not.toContain('原始来源');
    expect(wrapper.text()).not.toContain('买样日期');
  });

  it('places status pill inside detail actions and flows basic info fields inline without wide span', async () => {
    const wrapper = await mountPage();
    expect(wrapper.find('.detail-actions .pill').exists()).toBe(true);
    expect(
      wrapper.find('[data-test="lead-facts"] .detail-grid__wide').exists(),
    ).toBe(false);
  });
});
