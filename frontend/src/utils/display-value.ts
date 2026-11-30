/**
 * 空值展示口径：只读态的「没有数据」统一显示为浅灰短横线，
 * 让有真实内容的字段立刻形成视觉焦点。
 * 业务语义文案（待确认、暂不可读取、权限不足等）不在此列，保持原样。
 */
const EMPTY_DISPLAY_VALUES = new Set([
  '未登记',
  '未记录',
  '未填写',
  '未提供',
  '暂无',
  '无',
  '—',
]);

export function isEmptyDisplay(value: string | null | undefined): boolean {
  if (value === null || value === undefined) return true;
  const text = value.trim();
  if (text.length === 0) return true;
  return EMPTY_DISPLAY_VALUES.has(text);
}

export function displayValue(value: string | null | undefined): string {
  return isEmptyDisplay(value) ? '—' : (value as string);
}
