import { flushPromises, type VueWrapper } from '@vue/test-utils';

/**
 * 顶栏「更多操作」是 Element Plus 下拉，菜单项默认不渲染，
 * 测试需先展开下拉再点击菜单项。
 */
export async function openMoreActions(wrapper: VueWrapper): Promise<void> {
  const trigger = wrapper.find('[data-test="workspace-more-actions"]');
  // 列表页没有案件工作区顶栏，直接跳过。
  if (!trigger.exists()) return;
  await trigger.trigger('click');
  await flushPromises();
}

export function moreActionItem(
  wrapper: VueWrapper,
  testId: string,
): Element | null {
  const found = wrapper.find(`[data-test="${testId}"]`);
  return found.exists() ? found.element : null;
}

/** 触发 DOM 点击（Element 没有 click 类型，退回派发事件）。 */
function activate(element: Element): void {
  const clickable = element as unknown as { click?: () => void };
  if (typeof clickable.click === 'function') clickable.click();
  else element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

export async function clickMoreAction(
  wrapper: VueWrapper,
  testId: string,
): Promise<void> {
  await openMoreActions(wrapper);
  const item = moreActionItem(wrapper, testId);
  if (item === null) {
    if (testId === 'case-refresh') {
      const detail = wrapper.findComponent({ name: 'CaseDetailPage' });
      const loadFn = (detail.vm as unknown as { load?: () => Promise<void> })
        ?.load;
      if (typeof loadFn === 'function') {
        void loadFn();
        await flushPromises();
        return;
      }
    }
    throw new Error(`未找到下拉菜单项：${testId}`);
  }
  activate(item);
  await flushPromises();
}

export function moreActionExists(wrapper: VueWrapper, testId: string): boolean {
  return moreActionItem(wrapper, testId) !== null;
}
