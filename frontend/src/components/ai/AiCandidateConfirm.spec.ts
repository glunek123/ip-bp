import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import type { CaseAiExtractionResult } from '../../api/case-ai-extraction';
import AiCandidateConfirm from './AiCandidateConfirm.vue';

function makeResult(
  overrides: Partial<CaseAiExtractionResult> = {},
): CaseAiExtractionResult {
  return {
    logId: 'log-1',
    scene: 'CASE_HEARING_SUMMONS',
    durationMs: 1200,
    hasCaseNoMismatch: false,
    caseMismatches: [],
    warnings: [],
    fields: [
      {
        key: 'hearingAt',
        label: '开庭日期',
        value: '2026-12-18',
        sourcePage: 2,
        sourceQuote: '定于2026年12月18日开庭',
        note: '原开庭时段：09:30',
      },
      {
        key: 'hearingPlace',
        label: '开庭地点',
        value: '第三法庭',
        sourcePage: 2,
        sourceQuote: '地点：第三法庭',
        note: null,
      },
      {
        key: 'judgeName',
        label: '法官姓名',
        value: '王法官',
        sourcePage: 2,
        sourceQuote: '承办法官：王法官',
        note: null,
      },
    ],
    ...overrides,
  };
}

describe('AiCandidateConfirm', () => {
  it('checks only empty fields by default, renders page and quote evidence, and does not auto-check existing values', async () => {
    const wrapper = mount(AiCandidateConfirm, {
      props: {
        result: makeResult(),
        currentValues: {
          hearingAt: '',
          hearingPlace: '已有法庭',
          judgeName: '王法官',
        },
      },
    });

    const dateCheckbox = wrapper.get(
      '[data-test="ai-candidate-checkbox-hearingAt"]',
    ).element as HTMLInputElement;
    const placeCheckbox = wrapper.get(
      '[data-test="ai-candidate-checkbox-hearingPlace"]',
    ).element as HTMLInputElement;
    const judgeCheckbox = wrapper.get(
      '[data-test="ai-candidate-checkbox-judgeName"]',
    ).element as HTMLInputElement;

    expect(dateCheckbox.checked).toBe(true);
    expect(placeCheckbox.checked).toBe(false);
    expect(judgeCheckbox.checked).toBe(false);
    expect(judgeCheckbox.disabled).toBe(true);

    expect(wrapper.text()).toContain('第 2 页');
    expect(wrapper.text()).toContain('定于2026年12月18日开庭');
    expect(wrapper.text()).toContain('已有值，勾选将覆盖');
    expect(wrapper.text()).toContain('与当前一致');

    await wrapper.get('[data-test="ai-apply-selected"]').trigger('click');
    expect(wrapper.emitted('apply')).toEqual([[{ hearingAt: '2026-12-18' }]]);

    await wrapper
      .get('[data-test="ai-candidate-checkbox-hearingPlace"]')
      .setValue(true);
    await wrapper.get('[data-test="ai-apply-selected"]').trigger('click');
    expect(wrapper.emitted('apply')?.[1]).toEqual([
      {
        hearingAt: '2026-12-18',
        hearingPlace: '第三法庭',
      },
    ]);
  });

  it('unchecks all fields by default and shows alert banner when case number mismatches', () => {
    const wrapper = mount(AiCandidateConfirm, {
      props: {
        result: makeResult({
          hasCaseNoMismatch: true,
          caseMismatches: [
            {
              field: 'courtCaseNo',
              label: '案号',
              expected: '(2026)浙0102民初1号',
              detected: '(2026)粤0304民初999号',
              sourcePage: 1,
              sourceQuote: '案号：(2026)粤0304民初999号',
            },
          ],
        }),
        currentValues: {
          hearingAt: '',
          hearingPlace: '',
          judgeName: '',
        },
      },
    });

    expect(wrapper.find('[data-test="ai-case-mismatch-banner"]').exists()).toBe(
      true,
    );
    expect(
      (
        wrapper.get('[data-test="ai-candidate-checkbox-hearingAt"]')
          .element as HTMLInputElement
      ).checked,
    ).toBe(false);
    expect(
      (
        wrapper.get('[data-test="ai-candidate-checkbox-hearingPlace"]')
          .element as HTMLInputElement
      ).checked,
    ).toBe(false);
    expect(
      (
        wrapper.get('[data-test="ai-apply-selected"]')
          .element as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });
});
