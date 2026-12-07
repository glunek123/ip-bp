import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import CaseLegacyFactsInlineEditor from './CaseLegacyFactsInlineEditor.vue';
import { caseLegacyFactKeys } from './case-legacy-facts-fields';

const leadInitial = {
  notarizationType: '1',
  notarizationPlatform: '9',
  notaryOffice: '明川公证处',
  forensicsCheckOpinion: '2',
  clueSource: '1',
  clueNotes: '原线索备注',
};
const caseInitial = {
  courtFeeOn: '2026-01-05',
  customerSettlement: '1',
  customerSettleNote: '已发账单',
  mediationNo: '',
};

describe('CaseLegacyFactsInlineEditor', () => {
  it('renders lead-info fields as selects and keeps out-of-dictionary values', () => {
    const wrapper = mount(CaseLegacyFactsInlineEditor, {
      props: {
        section: 'lead-info',
        initial: leadInitial,
        saving: false,
        error: '',
        notaryOffices: ['明川公证处', '另一公证处'],
      },
    });

    const typeSelect = wrapper.get(
      '[data-test="legacy-field-notarizationType"]',
    );
    expect(typeSelect.element.tagName).toBe('SELECT');
    expect(typeSelect.text()).toContain('网页公证');
    expect(typeSelect.text()).toContain('未登记');

    // '9' 不在平台字典里，作为兜底选项保留，避免打开编辑就丢原值。
    const platformSelect = wrapper.get(
      '[data-test="legacy-field-notarizationPlatform"]',
    );
    const platformValues = platformSelect
      .findAll('option')
      .map((option) => option.attributes('value'));
    expect(platformValues).toContain('9');

    const officeSelect = wrapper.get('[data-test="legacy-field-notaryOffice"]');
    expect(officeSelect.findAll('option').map((o) => o.text())).toEqual([
      '未登记',
      '明川公证处',
      '另一公证处',
    ]);
  });

  it('submits only the fields owned by its section', async () => {
    const wrapper = mount(CaseLegacyFactsInlineEditor, {
      props: {
        section: 'case-info',
        initial: caseInitial,
        saving: false,
        error: '',
      },
    });

    await wrapper
      .get('[data-test="legacy-field-customerSettleNote"]')
      .setValue(' 已开票 ');
    await wrapper
      .findAll('button')
      .find((button) => button.text() === '保存补充字段')!
      .trigger('click');

    const payload = wrapper.emitted('save')?.[0]?.[0] as {
      values: Record<string, string>;
      reason: string;
    };
    expect(Object.keys(payload.values).sort()).toEqual(
      [...caseLegacyFactKeys('case-info')].sort(),
    );
    expect(payload.values.customerSettleNote).toBe('已开票');
    expect(payload.values.courtFeeOn).toBe('2026-01-05');
    expect(payload.values).not.toHaveProperty('submitRegisterOn');
    expect(payload.values).not.toHaveProperty('pleadingsLawyerOn');
    expect(payload.values).not.toHaveProperty('notarizationType');
    expect(payload.reason).toBe('');
  });

  it('keeps the reason and edits judgment amounts for the judgment card', async () => {
    const wrapper = mount(CaseLegacyFactsInlineEditor, {
      props: {
        section: 'judgment',
        initial: { judgmentAmount: '100.00', judgmentResult: '支持原告诉求' },
        saving: false,
        error: '',
      },
    });

    await wrapper
      .get('[data-test="legacy-field-judgmentAmount"]')
      .setValue('1500.5');
    await wrapper.get('[data-test="legacy-reason"]').setValue('判决书更正');
    await wrapper
      .findAll('button')
      .find((button) => button.text() === '保存补充字段')!
      .trigger('click');

    const payload = wrapper.emitted('save')?.[0]?.[0] as {
      values: Record<string, string>;
      reason: string;
    };
    expect(payload.values.judgmentAmount).toBe('1500.5');
    expect(payload.values.judgmentResult).toBe('支持原告诉求');
    expect(payload.reason).toBe('判决书更正');
    expect(Object.keys(payload.values).sort()).toEqual(
      [...caseLegacyFactKeys('judgment')].sort(),
    );
  });
  it('keeps the operator input when the page refreshes with the same values', async () => {
    const wrapper = mount(CaseLegacyFactsInlineEditor, {
      props: {
        section: 'judgment',
        initial: { judgmentAmount: '100.00' },
        saving: false,
        error: '',
      },
    });
    await wrapper
      .get('[data-test="legacy-field-judgmentAmount"]')
      .setValue('200');
    await wrapper.setProps({ initial: { judgmentAmount: '100.00' } });
    expect(
      (
        wrapper.get('[data-test="legacy-field-judgmentAmount"]')
          .element as HTMLInputElement
      ).value,
    ).toBe('200');
  });

  it('resets the draft when the server value actually changed', async () => {
    const wrapper = mount(CaseLegacyFactsInlineEditor, {
      props: {
        section: 'judgment',
        initial: { judgmentAmount: '100.00' },
        saving: false,
        error: '',
      },
    });
    await wrapper
      .get('[data-test="legacy-field-judgmentAmount"]')
      .setValue('200');
    await wrapper.setProps({ initial: { judgmentAmount: '150.00' } });
    expect(
      (
        wrapper.get('[data-test="legacy-field-judgmentAmount"]')
          .element as HTMLInputElement
      ).value,
    ).toBe('150.00');
  });
});
