import { describe, expect, it } from 'vitest';
import {
  legacyEnumOptions,
  legacyNotarizationPlatformLabels,
  legacyNotarizationTypeLabels,
  translateLegacy,
} from './legacy-enums';

describe('legacyEnumOptions', () => {
  it('offers the dictionary values with an explicit empty choice', () => {
    expect(legacyEnumOptions(legacyNotarizationTypeLabels, '1')).toEqual([
      { value: '', label: '未登记' },
      { value: '1', label: '网页公证' },
      { value: '2', label: '实物公证' },
    ]);
  });

  it('keeps a migrated free-text value as the first fallback option', () => {
    const options = legacyEnumOptions(
      legacyNotarizationPlatformLabels,
      '法信云',
    );
    expect(options[0]).toEqual({ value: '', label: '未登记' });
    expect(options[1]).toEqual({ value: '法信云', label: '法信云' });
    expect(options).toHaveLength(6);
  });

  it('does not duplicate a value that is already in the dictionary', () => {
    const options = legacyEnumOptions(legacyNotarizationPlatformLabels, '2');
    expect(options.filter((option) => option.value === '2')).toHaveLength(1);
  });

  it('translates codes but returns unknown text unchanged', () => {
    expect(translateLegacy(legacyNotarizationTypeLabels, '2')).toBe('实物公证');
    expect(translateLegacy(legacyNotarizationTypeLabels, '历史文本')).toBe(
      '历史文本',
    );
    expect(translateLegacy(legacyNotarizationTypeLabels, '')).toBeNull();
  });
});
