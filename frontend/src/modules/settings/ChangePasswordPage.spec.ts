import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/http';
import { useAuthStore } from '../../stores/auth';
import ChangePasswordPage from './ChangePasswordPage.vue';

const apiMocks = vi.hoisted(() => ({
  changeOwnPassword: vi.fn(),
}));

vi.mock('../../api/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/auth')>()),
  changeOwnPassword: apiMocks.changeOwnPassword,
}));

describe('ChangePasswordPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const pinia = createPinia();
    setActivePinia(pinia);
    const auth = useAuthStore();
    auth.session = {
      principalType: 'INTERNAL',
      user: { id: 'user-1', displayName: '张三', username: 'zhangsan' },
      department: { id: 'dept-1', name: '知产部' },
      departments: [{ id: 'dept-1', name: '知产部' }],
      customer: null,
      notaryOffice: null,
      authorizationRevision: 1,
      expiresAt: '2026-12-31T00:00:00.000Z',
      csrfToken: 'csrf-1',
    };
  });

  it('validates password length, unchanged password, and confirmation before calling API', async () => {
    const wrapper = mount(ChangePasswordPage);

    await wrapper
      .get('[data-test="current-password-input"]')
      .setValue('old-password-123');
    await wrapper.get('[data-test="new-password-input"]').setValue('short');
    await wrapper.get('[data-test="confirm-password-input"]').setValue('short');
    await wrapper.get('[data-test="change-password-form"]').trigger('submit');
    expect(wrapper.get('[data-test="password-error"]').text()).toContain(
      '12 至 128 位',
    );
    expect(apiMocks.changeOwnPassword).not.toHaveBeenCalled();

    await wrapper
      .get('[data-test="new-password-input"]')
      .setValue('old-password-123');
    await wrapper
      .get('[data-test="confirm-password-input"]')
      .setValue('old-password-123');
    await wrapper.get('[data-test="change-password-form"]').trigger('submit');
    expect(wrapper.get('[data-test="password-error"]').text()).toContain(
      '不能与当前密码相同',
    );
    expect(apiMocks.changeOwnPassword).not.toHaveBeenCalled();

    await wrapper
      .get('[data-test="new-password-input"]')
      .setValue('new-password-2026');
    await wrapper
      .get('[data-test="confirm-password-input"]')
      .setValue('mismatch-password-2026');
    await wrapper.get('[data-test="change-password-form"]').trigger('submit');
    expect(wrapper.get('[data-test="password-error"]').text()).toContain(
      '两次输入的新密码不一致',
    );
    expect(apiMocks.changeOwnPassword).not.toHaveBeenCalled();
  });

  it('submits valid password change, resets fields, and displays success banner', async () => {
    apiMocks.changeOwnPassword.mockResolvedValueOnce(undefined);
    const wrapper = mount(ChangePasswordPage);

    expect(wrapper.text()).toContain('张三（zhangsan）');
    await wrapper
      .get('[data-test="current-password-input"]')
      .setValue('old-password-123');
    await wrapper
      .get('[data-test="new-password-input"]')
      .setValue('new-password-2026');
    await wrapper
      .get('[data-test="confirm-password-input"]')
      .setValue('new-password-2026');
    await wrapper.get('[data-test="change-password-form"]').trigger('submit');
    await flushPromises();

    expect(apiMocks.changeOwnPassword).toHaveBeenCalledWith(
      'old-password-123',
      'new-password-2026',
    );
    expect(wrapper.get('[data-test="password-success"]').text()).toContain(
      '密码已更新',
    );
    expect(
      (
        wrapper.get('[data-test="current-password-input"]')
          .element as HTMLInputElement
      ).value,
    ).toBe('');
    expect(
      (
        wrapper.get('[data-test="new-password-input"]')
          .element as HTMLInputElement
      ).value,
    ).toBe('');
    expect(
      (
        wrapper.get('[data-test="confirm-password-input"]')
          .element as HTMLInputElement
      ).value,
    ).toBe('');
  });

  it('displays server error message without clearing entered values on failure', async () => {
    apiMocks.changeOwnPassword.mockRejectedValueOnce(
      new ApiError('当前密码不正确', 400, 'CURRENT_PASSWORD_INVALID'),
    );
    const wrapper = mount(ChangePasswordPage);

    await wrapper
      .get('[data-test="current-password-input"]')
      .setValue('wrong-password-123');
    await wrapper
      .get('[data-test="new-password-input"]')
      .setValue('new-password-2026');
    await wrapper
      .get('[data-test="confirm-password-input"]')
      .setValue('new-password-2026');
    await wrapper.get('[data-test="change-password-form"]').trigger('submit');
    await flushPromises();

    expect(wrapper.get('[data-test="password-error"]').text()).toBe(
      '当前密码不正确',
    );
    expect(
      (
        wrapper.get('[data-test="new-password-input"]')
          .element as HTMLInputElement
      ).value,
    ).toBe('new-password-2026');
  });
});
