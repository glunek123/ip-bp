import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiSettingsView } from '../../api/ai-settings';
import { useAuthStore } from '../../stores/auth';
import AiSettingsPage from './AiSettingsPage.vue';

const apiMocks = vi.hoisted(() => ({
  getAiSettings: vi.fn(),
  updateAiSettings: vi.fn(),
  testAiSettings: vi.fn(),
}));

vi.mock('../../api/ai-settings', () => ({
  getAiSettings: apiMocks.getAiSettings,
  updateAiSettings: apiMocks.updateAiSettings,
  testAiSettings: apiMocks.testAiSettings,
}));

const sampleView: AiSettingsView = {
  enabled: true,
  providerPreset: 'dashscope',
  baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
  model: 'qwen3.6-flash',
  hasApiKey: true,
  apiKeyMask: 'sk-****1234',
  apiKeySource: 'DATABASE',
  enableThinking: false,
  maxPages: 8,
  timeoutMs: 45000,
  updatedAt: '2026-12-03T06:00:00.000Z',
  presets: [
    {
      key: 'dashscope',
      label: '阿里云百炼（通义千问，推荐）',
      description: '支持 qwen3.6-flash',
      defaultBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      defaultModel: 'qwen3.6-flash',
      recommendedModels: ['qwen3.6-flash', 'qwen-vl-max-latest'],
    },
    {
      key: 'zhipu',
      label: '智谱清言（GLM 视觉）',
      description: '支持 glm-4.6v-flash',
      defaultBaseUrl: 'https://open.bigmodel.cn/api/paas/v4',
      defaultModel: 'glm-4.6v-flash',
      recommendedModels: ['glm-4.6v-flash'],
    },
    {
      key: 'custom',
      label: '自定义 OpenAI 兼容模型',
      description: '自定义接口',
      defaultBaseUrl: '',
      defaultModel: '',
      recommendedModels: [],
    },
  ],
};

describe('AiSettingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const pinia = createPinia();
    setActivePinia(pinia);
    const auth = useAuthStore();
    auth.session = {
      principalType: 'INTERNAL',
      user: { id: 'admin-1', displayName: '管理员', username: 'admin' },
      department: { id: 'dept-1', name: '运营部' },
      departments: [{ id: 'dept-1', name: '运营部' }],
      customer: null,
      notaryOffice: null,
      authorizationRevision: 1,
      expiresAt: '2026-12-31T00:00:00.000Z',
      csrfToken: 'csrf-1',
    };
    apiMocks.getAiSettings.mockResolvedValue(sampleView);
  });

  it('loads masked settings without exposing plaintext key, supports preset switch, test connection, and save', async () => {
    apiMocks.testAiSettings.mockResolvedValue({
      ok: true,
      latencyMs: 320,
      model: 'glm-4.6v-flash',
      message: '连接成功（模型 glm-4.6v-flash，耗时 320 ms）',
    });
    apiMocks.updateAiSettings.mockResolvedValue({
      ...sampleView,
      providerPreset: 'zhipu',
      baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
      model: 'glm-4.6v-flash',
      apiKeyMask: 'sk-****9999',
    });

    const wrapper = mount(AiSettingsPage);
    await flushPromises();

    expect(wrapper.get('[data-test="ai-api-key-status"]').text()).toContain(
      'sk-****1234',
    );
    expect(
      (
        wrapper.get('[data-test="ai-settings-api-key"]')
          .element as HTMLInputElement
      ).value,
    ).toBe('');

    await wrapper.get('[data-test="ai-preset-zhipu"]').trigger('click');
    expect(
      (
        wrapper.get('[data-test="ai-settings-base-url"]')
          .element as HTMLInputElement
      ).value,
    ).toBe('https://open.bigmodel.cn/api/paas/v4');
    expect(
      (
        wrapper.get('[data-test="ai-settings-model"]')
          .element as HTMLInputElement
      ).value,
    ).toBe('glm-4.6v-flash');

    await wrapper
      .get('[data-test="ai-settings-api-key"]')
      .setValue('sk-new-secret-9999');
    await wrapper.get('[data-test="ai-settings-test"]').trigger('click');
    await flushPromises();

    expect(
      wrapper.get('[data-test="ai-settings-test-result"]').text(),
    ).toContain('连接成功');

    await wrapper.get('[data-test="ai-settings-form"]').trigger('submit');
    await flushPromises();

    expect(apiMocks.updateAiSettings).toHaveBeenCalledWith(
      expect.objectContaining({
        enabled: true,
        providerPreset: 'zhipu',
        baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
        model: 'glm-4.6v-flash',
        apiKey: 'sk-new-secret-9999',
      }),
    );
    expect(wrapper.get('[data-test="ai-settings-success"]').text()).toContain(
      '立即生效',
    );
  });
});
