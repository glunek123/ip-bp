import { describe, expect, it, vi } from 'vitest';
import { installDateInputClickPicker } from './date-input-picker';

describe('installDateInputClickPicker', () => {
  it('calls showPicker when clicking enabled date or datetime-local inputs, and skips disabled/readonly/text inputs', () => {
    const cleanup = installDateInputClickPicker(document);
    try {
      const dateInput = document.createElement('input');
      dateInput.type = 'date';
      const dateShowPicker = vi.fn();
      Object.assign(dateInput, { showPicker: dateShowPicker });

      const datetimeInput = document.createElement('input');
      datetimeInput.type = 'datetime-local';
      const datetimeShowPicker = vi.fn();
      Object.assign(datetimeInput, { showPicker: datetimeShowPicker });

      const disabledDate = document.createElement('input');
      disabledDate.type = 'date';
      disabledDate.disabled = true;
      const disabledShowPicker = vi.fn();
      Object.assign(disabledDate, { showPicker: disabledShowPicker });

      const readonlyDate = document.createElement('input');
      readonlyDate.type = 'date';
      readonlyDate.readOnly = true;
      const readonlyShowPicker = vi.fn();
      Object.assign(readonlyDate, { showPicker: readonlyShowPicker });

      const textInput = document.createElement('input');
      textInput.type = 'text';
      const textShowPicker = vi.fn();
      Object.assign(textInput, { showPicker: textShowPicker });

      document.body.append(
        dateInput,
        datetimeInput,
        disabledDate,
        readonlyDate,
        textInput,
      );

      dateInput.click();
      datetimeInput.click();
      disabledDate.click();
      readonlyDate.click();
      textInput.click();

      expect(dateShowPicker).toHaveBeenCalledTimes(1);
      expect(datetimeShowPicker).toHaveBeenCalledTimes(1);
      expect(disabledShowPicker).not.toHaveBeenCalled();
      expect(readonlyShowPicker).not.toHaveBeenCalled();
      expect(textShowPicker).not.toHaveBeenCalled();
    } finally {
      cleanup();
      document.body.innerHTML = '';
    }
  });
});
