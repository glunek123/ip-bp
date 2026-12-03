import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { AccessControlService } from '../access-control/access-control.service';
import type { ActorContext } from '../access-control/actor-context';
import { DatabaseService } from '../database/database.service';
import { AiConfigService, type DbAiConfigRecord } from './ai.config';
import {
  decryptAiSecret,
  encryptAiSecret,
  maskAiSecret,
} from './ai-secret.crypto';

export type AiProviderPresetKey = 'dashscope' | 'zhipu' | 'custom';

export type AiProviderPresetInfo = Readonly<{
  key: AiProviderPresetKey;
  label: string;
  description: string;
  defaultBaseUrl: string;
  defaultModel: string;
  recommendedModels: readonly string[];
}>;

export const AI_PROVIDER_PRESETS: readonly AiProviderPresetInfo[] = [
  {
    key: 'dashscope',
    label: '阿里云百炼（通义千问，推荐）',
    description: 'OpenAI 兼容接口，支持 qwen3.6-flash 等极速视觉模型',
    defaultBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen3.6-flash',
    recommendedModels: ['qwen3.6-flash', 'qwen-vl-max-latest'],
  },
  {
    key: 'zhipu',
    label: '智谱清言（GLM 视觉）',
    description: 'OpenAI 兼容接口，支持 glm-4.6v-flash / glm-4v-plus',
    defaultBaseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-4.6v-flash',
    recommendedModels: ['glm-4.6v-flash', 'glm-4v-plus-0111'],
  },
  {
    key: 'custom',
    label: '自定义 OpenAI 兼容模型',
    description: '对接私有部署或第三方兼容 OpenAI Chat Completions 接口',
    defaultBaseUrl: '',
    defaultModel: '',
    recommendedModels: [],
  },
];

export type AiApiKeySource = 'DATABASE' | 'ENV' | 'NONE';

export type AiSettingsView = Readonly<{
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
  presets: readonly AiProviderPresetInfo[];
}>;

export type UpdateAiSettingsInput = Readonly<{
  enabled: boolean;
  providerPreset: string;
  baseUrl: string;
  model: string;
  apiKey?: string;
  clearApiKey?: boolean;
  enableThinking: boolean;
  maxPages: number;
  timeoutMs: number;
}>;

export type TestAiSettingsInput = Readonly<{
  baseUrl: string;
  model: string;
  apiKey?: string;
  clearApiKey?: boolean;
}>;

export type TestAiSettingsResult = Readonly<{
  ok: boolean;
  latencyMs: number;
  model: string;
  message: string;
}>;

const DEFAULT_CONFIG_KEY = 'default';
const TEST_TIMEOUT_MS = 15_000;

function isValidHttpUrl(raw: string): boolean {
  if (!raw.trim()) return false;
  try {
    const url = new URL(raw.trim());
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function normalizePresetKey(
  raw: string | undefined,
  baseUrl: string,
): AiProviderPresetKey {
  if (raw === 'dashscope' || raw === 'zhipu' || raw === 'custom') {
    return raw;
  }
  const lower = baseUrl.toLowerCase();
  if (!lower || lower.includes('dashscope')) return 'dashscope';
  if (lower.includes('bigmodel.cn')) return 'zhipu';
  return 'custom';
}

function clampBoundedInt(
  raw: number,
  fallback: number,
  min: number,
  max: number,
): number {
  if (!Number.isFinite(raw)) return fallback;
  const rounded = Math.trunc(raw);
  if (rounded < min) return min;
  if (rounded > max) return max;
  return rounded;
}

/**
 * 系统设置中的多模态大模型无代码配置服务：加密存储 API Key，热更新运行时配置，并提供连接测试。
 */
@Injectable()
export class AiSettingsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly access: AccessControlService,
    private readonly aiConfig: AiConfigService,
  ) {}

  private async assertCanManage(actor: ActorContext): Promise<void> {
    try {
      await this.access.authorizeDepartmentAction(actor, 'ai.settings.manage');
    } catch (error) {
      if (error instanceof ForbiddenException) {
        throw new ForbiddenException({
          code: 'AI_SETTINGS_FORBIDDEN',
          message: '无权查看或修改大模型配置',
        });
      }
      throw error;
    }
  }

  private buildView(row: DbAiConfigRecord | null): AiSettingsView {
    const envSnapshot = this.aiConfig.getEnvFallbackSnapshot();
    const secret = this.aiConfig.getSecretKey();

    if (!row) {
      const preset = normalizePresetKey(undefined, envSnapshot.baseUrl);
      return {
        enabled: envSnapshot.enabled,
        providerPreset: preset,
        baseUrl:
          envSnapshot.baseUrl ||
          'https://dashscope.aliyuncs.com/compatible-mode/v1',
        model: envSnapshot.model || 'qwen3.6-flash',
        hasApiKey: envSnapshot.hasApiKey,
        apiKeyMask: envSnapshot.apiKeyMask,
        apiKeySource: envSnapshot.hasApiKey ? 'ENV' : 'NONE',
        enableThinking: envSnapshot.enableThinking,
        maxPages: envSnapshot.maxPages,
        timeoutMs: envSnapshot.timeoutMs,
        updatedAt: null,
        presets: AI_PROVIDER_PRESETS,
      };
    }

    const decryptedDbKey = decryptAiSecret(row.apiKeyEncrypted, secret);
    const hasDbKey = Boolean(decryptedDbKey);
    const apiKeySource: AiApiKeySource = hasDbKey
      ? 'DATABASE'
      : envSnapshot.hasApiKey
        ? 'ENV'
        : 'NONE';
    const apiKeyMask = hasDbKey
      ? row.apiKeyMask || maskAiSecret(decryptedDbKey)
      : envSnapshot.hasApiKey
        ? envSnapshot.apiKeyMask
        : '';

    return {
      enabled: row.enabled,
      providerPreset: normalizePresetKey(row.providerPreset, row.baseUrl),
      baseUrl: row.baseUrl,
      model: row.model,
      hasApiKey: apiKeySource !== 'NONE',
      apiKeyMask,
      apiKeySource,
      enableThinking: row.enableThinking,
      maxPages: row.maxPages,
      timeoutMs: row.timeoutMs,
      updatedAt: row.updatedAt.toISOString(),
      presets: AI_PROVIDER_PRESETS,
    };
  }

  async getSettings(actor: ActorContext): Promise<AiSettingsView> {
    await this.assertCanManage(actor);
    const row = await this.db.aiProviderConfig.findUnique({
      where: { key: DEFAULT_CONFIG_KEY },
    });
    return this.buildView(row);
  }

  async updateSettings(
    actor: ActorContext,
    input: UpdateAiSettingsInput,
  ): Promise<AiSettingsView> {
    await this.assertCanManage(actor);

    const existing = await this.db.aiProviderConfig.findUnique({
      where: { key: DEFAULT_CONFIG_KEY },
    });
    const baseUrl = input.baseUrl.trim().replace(/\/+$/, '');
    const model = input.model.trim();
    const providerPreset = normalizePresetKey(input.providerPreset, baseUrl);
    const maxPages = clampBoundedInt(input.maxPages, 8, 1, 12);
    const timeoutMs = clampBoundedInt(input.timeoutMs, 45_000, 5_000, 90_000);

    if (baseUrl && !isValidHttpUrl(baseUrl)) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'API Base URL 必须是以 http:// 或 https:// 开头的合法地址',
      });
    }

    let apiKeyEncrypted = existing?.apiKeyEncrypted ?? null;
    let apiKeyMask = existing?.apiKeyMask ?? null;
    const rawNewKey = input.apiKey?.trim() ?? '';

    if (input.clearApiKey) {
      apiKeyEncrypted = null;
      apiKeyMask = null;
    } else if (rawNewKey) {
      if (rawNewKey.length < 6) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: 'API Key 长度过短，请粘贴完整的密钥',
        });
      }
      const secret = this.aiConfig.getSecretKey();
      apiKeyEncrypted = encryptAiSecret(rawNewKey, secret);
      apiKeyMask = maskAiSecret(rawNewKey);
    }

    const envSnapshot = this.aiConfig.getEnvFallbackSnapshot();
    const hasEffectiveKey = Boolean(
      decryptAiSecret(apiKeyEncrypted, this.aiConfig.getSecretKey()) ||
      envSnapshot.hasApiKey,
    );

    if (input.enabled) {
      if (!isValidHttpUrl(baseUrl)) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: '启用 AI 识别前请填写合法的 API Base URL',
        });
      }
      if (!model) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: '启用 AI 识别前请填写模型名称（例如 qwen3.6-flash）',
        });
      }
      if (!hasEffectiveKey) {
        throw new BadRequestException({
          code: 'VALIDATION_ERROR',
          message: '启用 AI 识别前请填写有效的 API Key',
        });
      }
    }

    const saved = await this.db.aiProviderConfig.upsert({
      where: { key: DEFAULT_CONFIG_KEY },
      create: {
        key: DEFAULT_CONFIG_KEY,
        enabled: input.enabled,
        providerPreset,
        baseUrl,
        model,
        apiKeyEncrypted,
        apiKeyMask,
        enableThinking: Boolean(input.enableThinking),
        maxPages,
        timeoutMs,
        updatedByUserId: actor.userId,
      },
      update: {
        enabled: input.enabled,
        providerPreset,
        baseUrl,
        model,
        apiKeyEncrypted,
        apiKeyMask,
        enableThinking: Boolean(input.enableThinking),
        maxPages,
        timeoutMs,
        updatedByUserId: actor.userId,
      },
    });

    this.aiConfig.setRuntimeOverride({
      enabled: saved.enabled,
      providerPreset: saved.providerPreset,
      baseUrl: saved.baseUrl,
      model: saved.model,
      apiKeyEncrypted: saved.apiKeyEncrypted,
      apiKeyMask: saved.apiKeyMask,
      enableThinking: saved.enableThinking,
      maxPages: saved.maxPages,
      timeoutMs: saved.timeoutMs,
      updatedAt: saved.updatedAt,
    });

    return this.buildView(saved);
  }

  async testConnection(
    actor: ActorContext,
    input: TestAiSettingsInput,
  ): Promise<TestAiSettingsResult> {
    await this.assertCanManage(actor);

    const baseUrl = input.baseUrl.trim().replace(/\/+$/, '');
    const model = input.model.trim();
    if (!isValidHttpUrl(baseUrl)) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: '请先填写合法的 API Base URL',
      });
    }
    if (!model) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: '请先填写模型名称（例如 qwen3.6-flash）',
      });
    }

    let apiKey = input.apiKey?.trim() ?? '';
    if (!apiKey) {
      const existing = input.clearApiKey
        ? null
        : await this.db.aiProviderConfig.findUnique({
            where: { key: DEFAULT_CONFIG_KEY },
          });
      apiKey =
        decryptAiSecret(
          existing?.apiKeyEncrypted,
          this.aiConfig.getSecretKey(),
        ) ??
        (input.clearApiKey
          ? this.aiConfig.getEnvFallbackSnapshot().hasApiKey
            ? this.aiConfig.getEffectiveApiKey()
            : ''
          : this.aiConfig.getEffectiveApiKey());
    }
    if (!apiKey) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: '尚未检测到可用的 API Key，请先输入 API Key 再测试',
      });
    }

    const start = Date.now();
    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: '请仅回复OK' }],
          max_tokens: 8,
          temperature: 0,
          enable_thinking: false,
        }),
        signal: AbortSignal.timeout(TEST_TIMEOUT_MS),
      });
      const latencyMs = Date.now() - start;

      if (response.status === 401 || response.status === 403) {
        return {
          ok: false,
          latencyMs,
          model,
          message: '鉴权失败，请检查 API Key 是否正确或已欠费/失效',
        };
      }
      if (response.status === 404) {
        return {
          ok: false,
          latencyMs,
          model,
          message:
            '接口地址或模型不存在（HTTP 404），请核对 API Base URL 与模型名称',
        };
      }
      if (!response.ok) {
        return {
          ok: false,
          latencyMs,
          model,
          message: `模型服务返回异常（HTTP ${response.status}），请检查服务地址或模型配额`,
        };
      }

      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: unknown } }>;
      };
      if (!payload?.choices?.length) {
        return {
          ok: false,
          latencyMs,
          model,
          message: '接口已连通，但响应结构不符合 OpenAI Chat Completions 标准',
        };
      }

      return {
        ok: true,
        latencyMs,
        model,
        message: `连接成功（模型 ${model}，耗时 ${latencyMs} ms）`,
      };
    } catch (error) {
      const latencyMs = Date.now() - start;
      const isTimeout =
        error instanceof Error &&
        (error.name === 'TimeoutError' || error.name === 'AbortError');
      return {
        ok: false,
        latencyMs,
        model,
        message: isTimeout
          ? '连接模型服务超时（15 秒），请检查服务器网络出站是否可达目标地址'
          : '无法连接到目标模型服务，请检查 API Base URL 与服务器网络配置',
      };
    }
  }
}
