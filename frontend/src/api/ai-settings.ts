import { ApiError, getJson, requestJson, type RequestOptions } from './http';

export type AiProviderPresetKey = 'dashscope' | 'zhipu' | 'custom';
export type AiApiKeySource = 'DATABASE' | 'ENV' | 'NONE';

export type AiProviderPresetInfo = {
  key: AiProviderPresetKey;
  label: string;
  description: string;
  defaultBaseUrl: string;
  defaultModel: string;
  recommendedModels: string[];
};

export type AiSettingsView = {
  enabled: boolean;
  providerPreset: AiProviderPresetKey;
  baseUrl: string;
  model: string;
  hasApiKey: boolean;
  apiKeyMask: string;
  apiKeySource: AiApiKeySource;
  enableThinking: boolean;
  maxPages: number;
  timeoutMs: number;
  updatedAt: string | null;
  presets: AiProviderPresetInfo[];
};

export type UpdateAiSettingsPayload = {
  enabled: boolean;
  providerPreset: AiProviderPresetKey;
  baseUrl: string;
  model: string;
  apiKey?: string;
  clearApiKey?: boolean;
  enableThinking: boolean;
  maxPages: number;
  timeoutMs: number;
};

export type TestAiSettingsPayload = {
  baseUrl: string;
  model: string;
  apiKey?: string;
  clearApiKey?: boolean;
};

export type TestAiSettingsResult = {
  ok: boolean;
  latencyMs: number;
  model: string;
  message: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validPreset(value: unknown): value is AiProviderPresetInfo {
  return (
    isRecord(value) &&
    (value.key === 'dashscope' ||
      value.key === 'zhipu' ||
      value.key === 'custom') &&
    typeof value.label === 'string' &&
    typeof value.description === 'string' &&
    typeof value.defaultBaseUrl === 'string' &&
    typeof value.defaultModel === 'string' &&
    Array.isArray(value.recommendedModels) &&
    value.recommendedModels.every((item) => typeof item === 'string')
  );
}

function parseSettingsView(value: unknown): AiSettingsView {
  if (
    !isRecord(value) ||
    typeof value.enabled !== 'boolean' ||
    (value.providerPreset !== 'dashscope' &&
      value.providerPreset !== 'zhipu' &&
      value.providerPreset !== 'custom') ||
    typeof value.baseUrl !== 'string' ||
    typeof value.model !== 'string' ||
    typeof value.hasApiKey !== 'boolean' ||
    typeof value.apiKeyMask !== 'string' ||
    (value.apiKeySource !== 'DATABASE' &&
      value.apiKeySource !== 'ENV' &&
      value.apiKeySource !== 'NONE') ||
    typeof value.enableThinking !== 'boolean' ||
    typeof value.maxPages !== 'number' ||
    typeof value.timeoutMs !== 'number' ||
    (value.updatedAt !== null && typeof value.updatedAt !== 'string') ||
    !Array.isArray(value.presets) ||
    !value.presets.every(validPreset)
  ) {
    throw new ApiError(
      '服务返回了无效的大模型配置数据',
      200,
      'INVALID_RESPONSE',
    );
  }
  return {
    enabled: value.enabled,
    providerPreset: value.providerPreset,
    baseUrl: value.baseUrl,
    model: value.model,
    hasApiKey: value.hasApiKey,
    apiKeyMask: value.apiKeyMask,
    apiKeySource: value.apiKeySource,
    enableThinking: value.enableThinking,
    maxPages: value.maxPages,
    timeoutMs: value.timeoutMs,
    updatedAt: value.updatedAt,
    presets: value.presets,
  };
}

export async function getAiSettings(
  options: RequestOptions = {},
): Promise<AiSettingsView> {
  const response = await getJson('/ai-settings', options);
  return parseSettingsView(response);
}

export async function updateAiSettings(
  payload: UpdateAiSettingsPayload,
  options: RequestOptions = {},
): Promise<AiSettingsView> {
  const response = await requestJson('/ai-settings', {
    ...options,
    method: 'PUT',
    body: payload,
  });
  return parseSettingsView(response);
}

export async function testAiSettings(
  payload: TestAiSettingsPayload,
  options: RequestOptions = {},
): Promise<TestAiSettingsResult> {
  const response = await requestJson('/ai-settings/test', {
    ...options,
    method: 'POST',
    body: payload,
  });
  if (
    !isRecord(response) ||
    typeof response.ok !== 'boolean' ||
    typeof response.latencyMs !== 'number' ||
    typeof response.model !== 'string' ||
    typeof response.message !== 'string'
  ) {
    throw new ApiError('服务返回了无效的连接测试结果', 200, 'INVALID_RESPONSE');
  }
  return {
    ok: response.ok,
    latencyMs: response.latencyMs,
    model: response.model,
    message: response.message,
  };
}
