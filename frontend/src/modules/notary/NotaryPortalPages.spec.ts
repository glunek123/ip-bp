import { flushPromises, mount } from '@vue/test-utils';
import { createMemoryHistory, createRouter } from 'vue-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia } from 'pinia';
import NotaryPortalListPage from './NotaryPortalListPage.vue';
import NotaryPortalDetailPage from './NotaryPortalDetailPage.vue';

const api = vi.hoisted(() => ({
  listNotaryPortalMatters: vi.fn(),
  getNotaryPortalMatter: vi.fn(),
  recordNotaryPortalOpening: vi.fn(),
  recordNotaryPortalCertificate: vi.fn(),
  listOwnerMaterials: vi.fn(),
  uploadMaterialFile: vi.fn(),
  downloadMaterialVersion: vi.fn(),
}));
vi.mock('../../api/notary-portal', () => ({
  listNotaryPortalMatters: api.listNotaryPortalMatters,
  getNotaryPortalMatter: api.getNotaryPortalMatter,
  recordNotaryPortalOpening: api.recordNotaryPortalOpening,
  recordNotaryPortalCertificate: api.recordNotaryPortalCertificate,
}));
vi.mock('../../api/materials', () => ({
  listOwnerMaterials: api.listOwnerMaterials,
  uploadMaterialFile: api.uploadMaterialFile,
  downloadMaterialVersion: api.downloadMaterialVersion,
}));

beforeEach(() => {
  globalThis.sessionStorage.clear();
  vi.resetAllMocks();
  api.listNotaryPortalMatters.mockResolvedValue({
    items: [
      {
        id: 'matter-1',
        businessNo: 'NZ-001',
        stage: 'WAITING_UNBOX',
        version: 2,
        createdAt: '2026-09-28T00:00:00Z',
      },
    ],
    total: 1,
    page: 1,
    pageSize: 100,
  });
  api.getNotaryPortalMatter.mockResolvedValue({
    id: 'matter-1',
    businessNo: 'NZ-001',
    stage: 'UNBOX_REVIEW',
    version: 3,
    createdAt: '2026-09-28T00:00:00Z',
    evidence: { evidenceAt: '2026-09-27', logistics: [] },
    opening: {
      senderName: null,
      senderPhone: null,
      senderAddress: null,
      recordedAt: '2026-09-28T00:00:00Z',
      photos: [
        {
          materialId: 'material-1',
          contentVersionId: 'version-1',
          originalFilename: 'box.jpg',
          mimeType: 'image/jpeg',
        },
      ],
    },
    disclosureRequired: false,
    capabilities: { recordOpening: false },
  });
  api.listOwnerMaterials.mockResolvedValue({ items: [], total: 0 });
});
afterEach(() => vi.unstubAllGlobals());

async function mountRoute(
  path: string,
  component: typeof NotaryPortalListPage | typeof NotaryPortalDetailPage,
) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/notary-portal/matters', component: NotaryPortalListPage },
      { path: '/notary-portal/matters/:id', component: NotaryPortalDetailPage },
    ],
  });
  await router.push(path);
  await router.isReady();
  const wrapper = mount(component, {
    global: { plugins: [router, createPinia()] },
  });
  await flushPromises();
  return wrapper;
}

describe('notary portal pages', () => {
  it('returns to the validated filtered portal path from detail', async () => {
    const wrapper = await mountRoute(
      '/notary-portal/matters/matter-1?returnTo=%2Fnotary-portal%2Fmatters%3Fstage%3DARCHIVED%26page%3D2',
      NotaryPortalDetailPage,
    );
    expect(
      wrapper
        .findAll('a')
        .find((link) => link.attributes('aria-label') === '返回公证事项')
        ?.attributes('href'),
    ).toBe('/notary-portal/matters?stage=ARCHIVED&page=2');
  });
  it('opens a matter detail from the row while keeping its link', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/notary-portal/matters', component: NotaryPortalListPage },
        {
          path: '/notary-portal/matters/:id',
          component: { template: '<div />' },
        },
      ],
    });
    await router.push('/notary-portal/matters?stage=ARCHIVED&page=2');
    const wrapper = mount(NotaryPortalListPage, {
      global: { plugins: [router, createPinia()] },
    });
    await flushPromises();
    const href = wrapper
      .get('[data-test="notary-portal-row"]')
      .attributes('href')!;
    expect(new URL(href, 'http://local').searchParams.get('returnTo')).toBe(
      '/notary-portal/matters?stage=ARCHIVED&page=2',
    );
    await wrapper.get('[data-test="notary-portal-row-item"]').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.path).toMatch(
      /^\/notary-portal\/matters\//u,
    );
    expect(router.currentRoute.value.query.returnTo).toBe(
      '/notary-portal/matters?stage=ARCHIVED&page=2',
    );
  });
  it('lists only the current portal queue with a direct detail link', async () => {
    const wrapper = await mountRoute(
      '/notary-portal/matters',
      NotaryPortalListPage,
    );
    expect(wrapper.get('[data-test="notary-portal-row"]').text()).toBe(
      'NZ-001',
    );
    expect(wrapper.get('h1.sr-only').text()).toBe('公证事项');
    expect(
      wrapper
        .get('.notary-portal-segments')
        .element.compareDocumentPosition(
          wrapper.get('.notary-portal-toolbar').element,
        ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(wrapper.text()).not.toContain('客户');
    const href = wrapper
      .get('[data-test="notary-portal-row"]')
      .attributes('href')!;
    expect(new URL(href, 'http://local').pathname).toBe(
      '/notary-portal/matters/matter-1',
    );
    expect(new URL(href, 'http://local').searchParams.get('returnTo')).toBe(
      '/notary-portal/matters',
    );
  });

  it('switches the portal queue to waiting certificate without exposing cases', async () => {
    const wrapper = await mountRoute(
      '/notary-portal/matters',
      NotaryPortalListPage,
    );
    await wrapper
      .get('[data-test="notary-segment-waiting_certificate"]')
      .trigger('click');
    await flushPromises();
    expect(api.listNotaryPortalMatters).toHaveBeenLastCalledWith(
      1,
      20,
      expect.objectContaining({ stage: 'WAITING_CERTIFICATE' }),
    );
    expect(wrapper.text()).not.toContain('案件管理');
  });

  it('shows the saved opening after reload without internal or future actions', async () => {
    const wrapper = await mountRoute(
      '/notary-portal/matters/matter-1',
      NotaryPortalDetailPage,
    );
    expect(wrapper.get('[data-test="notary-saved-opening"]').text()).toContain(
      'box.jpg',
    );
    expect(wrapper.text()).toContain('2026-09-27');
    expect(wrapper.get('[data-test="portal-workflow"]').text()).toContain(
      '下一步由客户或获授权运营审核',
    );
    expect(wrapper.find('a[href^="/client/"]').exists()).toBe(false);
    expect(wrapper.text()).not.toContain('费用');
    expect(wrapper.find('[data-test="notary-opening-submit"]').exists()).toBe(
      false,
    );
    expect(wrapper.text()).not.toContain('出证');
    expect(api.getNotaryPortalMatter).toHaveBeenCalledWith(
      'matter-1',
      expect.any(Object),
    );
  });

  it('submits one selected certificate, keeps sample fee out of the command, and shows the archived result', async () => {
    const waitingCertificate = {
      id: 'matter-1',
      businessNo: 'NZ-001',
      stage: 'WAITING_CERTIFICATE',
      version: 5,
      createdAt: '2026-09-28T00:00:00Z',
      evidence: {
        evidenceAt: '2026-09-27',
        sampleFeeState: 'KNOWN',
        sampleFeeAmount: '12.00',
        logistics: [],
      },
      opening: null,
      issuanceDecision: {
        decision: 'ISSUE',
        actorDisplayName: '审核员',
        decidedAt: '2026-09-28T00:00:00Z',
      },
      certificate: null,
      disclosureRequired: false,
      capabilities: { recordOpening: false, issueCertificate: true },
    };
    const archived = {
      ...waitingCertificate,
      stage: 'ARCHIVED',
      version: 6,
      evidence: null,
      opening: null,
      issuanceDecision: null,
      certificate: {
        certificateNo: 'Z-100',
        certificateDate: '2026-09-28',
        issuedAt: '2026-09-28T00:00:00Z',
        needDisclose: false,
        files: [
          {
            materialId: 'certificate-material',
            contentVersionId: 'certificate-version',
            originalFilename: 'certificate.pdf',
            mimeType: 'application/pdf',
          },
        ],
        disclosureFiles: [],
        caseId: 'case-1',
        caseBusinessNo: 'CA-1',
      },
      capabilities: { recordOpening: false, issueCertificate: false },
    };
    api.getNotaryPortalMatter
      .mockResolvedValueOnce(waitingCertificate)
      .mockResolvedValueOnce(archived);
    api.listOwnerMaterials.mockResolvedValue({
      items: [
        {
          id: 'certificate-material',
          ownerType: 'NOTARY_MATTER',
          ownerId: 'matter-1',
          category: 'NOTARY_CERTIFICATE',
          purpose: 'NOTARY_CERTIFICATE',
          currentVersionId: 'certificate-version',
          status: 'ACTIVE',
          contentVersions: [
            {
              id: 'certificate-version',
              materialId: 'certificate-material',
              originalFilename: 'certificate.pdf',
              mimeType: 'application/pdf',
              sizeBytes: 8,
              sha256: 'a'.repeat(64),
              status: 'AVAILABLE',
              createdAt: '2026-09-28T00:00:00Z',
            },
          ],
        },
      ],
      total: 1,
    });
    api.recordNotaryPortalCertificate.mockResolvedValue({
      case: { businessNo: 'CA-1' },
    });
    vi.stubGlobal('crypto', {
      randomUUID: () => 'certificate-idempotency-key',
    });

    const wrapper = await mountRoute(
      '/notary-portal/matters/matter-1',
      NotaryPortalDetailPage,
    );
    expect(wrapper.get('[data-test="certificate-form"]').text()).toContain(
      '样品费',
    );
    expect(
      (
        wrapper.get('[data-test="certificate-sample-fee"]')
          .element as HTMLInputElement
      ).value,
    ).toBe('12.00');
    await wrapper.get('[data-test="certificate-number"]').setValue('Z-100');
    await wrapper.get('[data-test="certificate-date"]').setValue('2026-09-28');
    await wrapper.get('#certificate-notary-fee').setValue('100.00');
    await wrapper.get('[data-test="certificate-submit"]').trigger('click');
    await flushPromises();

    expect(api.recordNotaryPortalCertificate).toHaveBeenCalledWith(
      'matter-1',
      expect.objectContaining({
        contentVersionIds: ['certificate-version'],
        fees: expect.not.objectContaining({ sample: expect.anything() }),
      }),
      'certificate-idempotency-key',
    );
    expect(wrapper.get('[data-test="certificate-record"]').text()).toContain(
      'CA-1',
    );
    expect(wrapper.find('[data-test="certificate-form"]').exists()).toBe(false);
    expect(wrapper.text()).not.toContain('/cases/case-1');
    expect(wrapper.text()).not.toContain('审核员');
    expect(wrapper.text()).not.toContain('样品费');
  });

  it('explains an archived result without deriving an internal case link from caseId', async () => {
    api.getNotaryPortalMatter.mockResolvedValue({
      id: 'matter-1',
      businessNo: 'NZ-001',
      stage: 'ARCHIVED',
      createdAt: '2026-09-28T00:00:00Z',
      evidence: null,
      opening: null,
      issuanceDecision: null,
      certificate: {
        certificateNo: 'Z-100',
        certificateDate: '2026-09-28',
        issuedAt: '2026-09-28T00:00:00Z',
        files: [],
        disclosureFiles: [],
        caseId: 'internal-secret-id',
        caseBusinessNo: 'CA-1',
      },
      capabilities: { recordOpening: false, issueCertificate: false },
    });
    const wrapper = await mountRoute(
      '/notary-portal/matters/matter-1',
      NotaryPortalDetailPage,
    );
    expect(wrapper.get('[data-test="portal-workflow"]').text()).toContain(
      '下一步由运营',
    );
    expect(wrapper.find('a[href^="/cases/"]').exists()).toBe(false);
    expect(wrapper.html()).not.toContain('internal-secret-id');
    expect(wrapper.find('[data-test="portal-workflow-action"]').exists()).toBe(
      false,
    );
  });

  it('uses a neutral archive explanation when no certificate result is provided', async () => {
    api.getNotaryPortalMatter.mockResolvedValue({
      id: 'matter-1',
      businessNo: 'NZ-001',
      stage: 'ARCHIVED',
      createdAt: '2026-09-28T00:00:00Z',
      evidence: null,
      opening: null,
      certificate: null,
      capabilities: {},
    });
    const wrapper = await mountRoute(
      '/notary-portal/matters/matter-1',
      NotaryPortalDetailPage,
    );
    expect(wrapper.get('[data-test="portal-workflow"]').text()).toContain(
      '当前未提供出证结果',
    );
    expect(wrapper.text()).not.toContain('已出证');
    expect(wrapper.text()).not.toContain('权限不足');
  });

  it('requires disclosure when the source lead requires it and rejects an eleventh file', async () => {
    api.getNotaryPortalMatter.mockResolvedValueOnce({
      id: 'matter-1',
      businessNo: 'NZ-001',
      stage: 'WAITING_CERTIFICATE',
      version: 5,
      createdAt: '2026-09-28T00:00:00Z',
      evidence: null,
      opening: null,
      issuanceDecision: {
        decision: 'ISSUE',
        actorDisplayName: '审核员',
        decidedAt: '2026-09-28T00:00:00Z',
      },
      certificate: null,
      disclosureRequired: true,
      capabilities: { recordOpening: false, issueCertificate: true },
    });
    const materials = Array.from({ length: 10 }, (_, index) => ({
      id: `disclosure-material-${index}`,
      ownerType: 'NOTARY_MATTER',
      ownerId: 'matter-1',
      category: 'NOTARY_DISCLOSURE',
      purpose: 'NOTARY_DISCLOSURE',
      currentVersionId: `disclosure-version-${index}`,
      status: 'ACTIVE',
      contentVersions: [
        {
          id: `disclosure-version-${index}`,
          originalFilename: `disclosure-${index}.pdf`,
          mimeType: 'application/pdf',
          sizeBytes: 8,
          sha256: 'a'.repeat(64),
          status: 'AVAILABLE',
          createdAt: '2026-09-28T00:00:00Z',
        },
      ],
    }));
    api.listOwnerMaterials.mockResolvedValueOnce({
      items: materials,
      total: 10,
    });

    const wrapper = await mountRoute(
      '/notary-portal/matters/matter-1',
      NotaryPortalDetailPage,
    );
    const toggle = wrapper.get('[data-test="disclosure-toggle"]');
    expect((toggle.element as HTMLSelectElement).value).toBe('true');
    expect(toggle.attributes('disabled')).toBeUndefined();
    expect(wrapper.text()).not.toContain('来源线索披露要求：');
    expect(
      wrapper.get('[data-test="certificate-submit"]').attributes('disabled'),
    ).toBeDefined();

    const input = wrapper.get('[data-test="disclosure-file-input"]')
      .element as HTMLInputElement;
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [
        new File(['new disclosure'], 'eleventh.pdf', {
          type: 'application/pdf',
        }),
      ],
    });
    await wrapper.get('[data-test="disclosure-file-input"]').trigger('change');

    expect(api.uploadMaterialFile).not.toHaveBeenCalled();
    expect(wrapper.get('[role="alert"]').text()).toContain('最多 10 个文件');
  });

  it('keeps disclosure disabled and hides its upload control when the source lead does not require it', async () => {
    api.getNotaryPortalMatter.mockResolvedValueOnce({
      id: 'matter-1',
      businessNo: 'NZ-001',
      stage: 'WAITING_CERTIFICATE',
      version: 5,
      createdAt: '2026-09-28T00:00:00Z',
      evidence: null,
      opening: null,
      issuanceDecision: {
        decision: 'ISSUE',
        actorDisplayName: '审核员',
        decidedAt: '2026-09-28T00:00:00Z',
      },
      certificate: null,
      disclosureRequired: false,
      capabilities: { recordOpening: false, issueCertificate: true },
    });

    const wrapper = await mountRoute(
      '/notary-portal/matters/matter-1',
      NotaryPortalDetailPage,
    );
    const toggle = wrapper.get('[data-test="disclosure-toggle"]');

    expect((toggle.element as HTMLSelectElement).value).toBe('false');
    expect(toggle.attributes('disabled')).toBeUndefined();
    expect(wrapper.text()).not.toContain('来源线索披露要求：');
    expect(wrapper.find('[data-test="disclosure-file-input"]').exists()).toBe(
      false,
    );
  });

  it('submits only selected pending photos and prevents an empty selection', async () => {
    const pendingMatter = {
      id: 'matter-1',
      businessNo: 'NZ-001',
      stage: 'WAITING_UNBOX',
      version: 2,
      createdAt: '2026-09-28T00:00:00Z',
      evidence: { evidenceAt: '2026-09-27', logistics: [] },
      opening: null,
      capabilities: { recordOpening: true },
    };
    api.getNotaryPortalMatter.mockResolvedValueOnce(pendingMatter);
    api.listOwnerMaterials.mockResolvedValue({
      items: ['version-1', 'version-2'].map((versionId, index) => ({
        id: `material-${index + 1}`,
        ownerType: 'NOTARY_MATTER',
        ownerId: 'matter-1',
        category: 'NOTARY_OPENING_PHOTO',
        purpose: 'NOTARY_OPENING_PHOTO',
        currentVersionId: versionId,
        status: 'ACTIVE',
        contentVersions: [
          {
            id: versionId,
            originalFilename: `photo-${index + 1}.jpg`,
            mimeType: 'image/jpeg',
          },
        ],
      })),
      total: 2,
    });
    api.recordNotaryPortalOpening.mockResolvedValue({});
    vi.stubGlobal('crypto', { randomUUID: () => 'idempotency-key' });

    const wrapper = await mountRoute(
      '/notary-portal/matters/matter-1',
      NotaryPortalDetailPage,
    );
    const firstPhoto = wrapper.get(
      '[data-test="notary-opening-photo-select-version-1"]',
    );
    const secondPhoto = wrapper.get(
      '[data-test="notary-opening-photo-select-version-2"]',
    );
    expect((firstPhoto.element as HTMLInputElement).checked).toBe(true);
    expect((secondPhoto.element as HTMLInputElement).checked).toBe(true);
    expect(wrapper.text()).toContain('仅勾选照片进入开箱记录');

    await firstPhoto.setValue(false);
    expect(
      wrapper.get('[data-test="notary-opening-submit"]').attributes('disabled'),
    ).toBeUndefined();
    await wrapper.get('[data-test="notary-opening-submit"]').trigger('click');
    await flushPromises();
    expect(api.recordNotaryPortalOpening).toHaveBeenCalledWith(
      'matter-1',
      expect.objectContaining({ contentVersionIds: ['version-2'] }),
      'idempotency-key',
    );

    api.getNotaryPortalMatter.mockResolvedValueOnce(pendingMatter);
    const emptySelection = await mountRoute(
      '/notary-portal/matters/matter-1',
      NotaryPortalDetailPage,
    );
    await emptySelection
      .get('[data-test="notary-opening-photo-select-version-1"]')
      .setValue(false);
    await emptySelection
      .get('[data-test="notary-opening-photo-select-version-2"]')
      .setValue(false);
    expect(
      emptySelection
        .get('[data-test="notary-opening-submit"]')
        .attributes('disabled'),
    ).toBeDefined();
  });
});
