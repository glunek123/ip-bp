const CLICK_PICKER_INPUT_TYPES = new Set([
  'date',
  'datetime-local',
  'month',
  'time',
]);

type PickerCapableInput = globalThis.HTMLInputElement & {
  showPicker?: () => void;
};

export function installDateInputClickPicker(
  target: globalThis.Document = globalThis.document,
): () => void {
  const onClick = (event: globalThis.Event) => {
    const node = event.target;
    if (!(node instanceof globalThis.HTMLInputElement)) return;
    if (!CLICK_PICKER_INPUT_TYPES.has(node.type)) return;
    if (node.disabled || node.readOnly) return;
    const pickerInput = node as PickerCapableInput;
    if (typeof pickerInput.showPicker !== 'function') return;
    try {
      pickerInput.showPicker();
    } catch {
      // 部分浏览器或非用户手势场景下忽略 showPicker 异常，保留原生聚焦输入能力。
    }
  };

  target.addEventListener('click', onClick);
  return () => {
    target.removeEventListener('click', onClick);
  };
}
