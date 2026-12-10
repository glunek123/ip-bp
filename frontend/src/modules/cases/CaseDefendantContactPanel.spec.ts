import { mount, flushPromises } from '@vue/test-utils';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { CaseDetail } from '../../api/cases';
import CaseDefendantContactPanel from './CaseDefendantContactPanel.vue';

const addDefendant = vi.hoisted(() => vi.fn());
const updateContact = vi.hoisted(() => vi.fn());
const setDisabled = vi.hoisted(() => vi.fn());

vi.mock('../../api/cases', async () => {
  const actual =
    await vi.importActual<typeof import('../../api/cases')>('../../api/cases');
  return {
    ...actual,
    addCaseDefendant: addDefendant,
    setCaseDefendantDisabled: setDisabled,
    updateCaseDefendantContact: updateContact,
  };
});

const item = {
  id: '33333333-3333-4333-8333-333333333333',
  version: 1,
  stage: 'PENDING_MATCH',
  defendants: [
    {
      id: '44444444-4444-4444-8444-444444444444',
      kind: 'PERSON',
      name: '张三',
      idNo: null,
      phone: '111',
      address: '地址',
      legalRepresentative: null,
    },
  ],
  recordEdits: {
    canUpdateDefendantContact: true,
    defendantContacts: [
      {
        defendantId: '44444444-4444-4444-8444-444444444444',
        contactRevision: 0,
        history: [],
      },
    ],
  },
} as unknown as CaseDetail;

describe('CaseDefendantContactPanel add defendant', () => {
  beforeEach(() => {
    addDefendant.mockReset();
    updateContact.mockReset();
    setDisabled.mockReset();
    vi.stubGlobal('crypto', { randomUUID: () => 'key-1' });
  });

  it('requires a name before calling the api', async () => {
    const wrapper = mount(CaseDefendantContactPanel, {
      props: { item, contextKey: 'ctx' },
    });
    await wrapper.get('[data-test="defendant-add-toggle"]').trigger('click');
    await wrapper.get('[data-test="defendant-add-save"]').trigger('click');
    await flushPromises();
    expect(addDefendant).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain('被告名称不能为空');
  });

  it('posts the trimmed defendant and asks the host to refresh', async () => {
    addDefendant.mockResolvedValue({
      caseId: item.id,
      defendantId: '55555555-5555-4555-8555-555555555555',
      contactRevision: 0,
      recordedAt: '2026-11-16T00:00:00Z',
    });
    const wrapper = mount(CaseDefendantContactPanel, {
      props: { item, contextKey: 'ctx' },
    });
    await wrapper.get('[data-test="defendant-add-toggle"]').trigger('click');
    const kindSelect = wrapper.get('[data-test="defendant-add-kind"]');
    expect(kindSelect.findAll('option').map((option) => option.text())).toEqual(
      ['自然人', '法人/个体'],
    );
    const form = wrapper.get('[data-test="defendant-add-form"]');
    expect(form.text()).toContain('姓名');
    expect(form.text()).toContain('户籍地址');
    expect(
      wrapper.find('[data-test="defendant-add-legal-representative"]').exists(),
    ).toBe(false);
    await kindSelect.setValue('ORGANIZATION');
    expect(form.text()).toContain('单位名称');
    expect(form.text()).toContain('住所地');
    expect(form.text()).toContain('法定代表人姓名');
    expect(
      wrapper.find('[data-test="defendant-add-legal-representative"]').exists(),
    ).toBe(true);
    await kindSelect.setValue('PERSON');
    await wrapper.get('[data-test="defendant-add-name"]').setValue(' 李四 ');
    await wrapper.get('[data-test="defendant-add-phone"]').setValue(' 139 ');
    await wrapper.get('[data-test="defendant-add-save"]').trigger('click');
    await flushPromises();
    expect(addDefendant).toHaveBeenCalledWith(
      item.id,
      expect.objectContaining({
        kind: 'PERSON',
        name: '李四',
        phone: '139',
        idNo: null,
        legalRepresentative: null,
        idempotencyKey: 'key-1',
      }),
    );
    expect(wrapper.emitted('changed')).toHaveLength(1);
  });

  it('does not render the retired disable defendant button', () => {
    const wrapper = mount(CaseDefendantContactPanel, {
      props: { item, contextKey: 'ctx' },
    });
    expect(wrapper.find('[data-test="defendant-disable"]').exists()).toBe(
      false,
    );
    expect(setDisabled).not.toHaveBeenCalled();
  });

  it('lists disabled defendants and restores one', async () => {
    setDisabled.mockResolvedValue({
      caseId: item.id,
      defendantId: '66666666-6666-4666-8666-666666666666',
      disabledAt: null,
    });
    const withDisabled = {
      ...item,
      disabledDefendants: [
        {
          id: '66666666-6666-4666-8666-666666666666',
          name: '王五',
          disabledAt: '2026-11-15T00:00:00Z',
        },
      ],
    } as unknown as CaseDetail;
    const wrapper = mount(CaseDefendantContactPanel, {
      props: { item: withDisabled, contextKey: 'ctx' },
    });
    expect(wrapper.get('[data-test="disabled-defendants"]').text()).toContain(
      '王五',
    );
    await wrapper.get('[data-test="defendant-enable"]').trigger('click');
    await flushPromises();
    expect(setDisabled).toHaveBeenCalledWith(
      item.id,
      '66666666-6666-4666-8666-666666666666',
      false,
    );
    expect(wrapper.emitted('changed')).toHaveLength(1);
  });
});
