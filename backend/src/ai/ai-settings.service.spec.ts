import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ActorContext } from '../access-control/actor-context';
import type { Environment } from '../common/environment';
import { AiConfigService } from './ai.config';
import {
  decryptAiSecret,
  encryptAiSecret,
  maskAiSecret,
} from './ai-secret.crypto';
import { AiSettingsService } from './ai-settings.service';

const adminActor: ActorContext = {
  userId: 'user-admin',
  departmentId: 'dept-1',
  role: 'SYSTEM_ADMIN',
  teamIds: [],
} as unknown as ActorContext;

describe('ai-secret.crypto & AiSettingsService', () => {
  const secret = 'a'.repeat(64);

  it('encrypts, decrypts, and masks secrets without leaking plaintext', () => {
    const encrypted = encryptAiSecret('sk-live-abcdef123456', secret);
    expect(encrypted).not.toContain('sk-live-abcdef123456');
    expect(encrypted.startsWith('v1:')).toBe(true);
    expect(decryptAiSecret(encrypted, secret)).toBe('sk-live-abcdef123456');
    expect(decryptAiSecret(encrypted, 'b'.repeat(64))).toBeNull();
    expect(maskAiSecret('sk-live-abcdef123456')).toBe('sk-****3456');
    expect(maskAiSecret('short')).toBe('****');
  });

  it('throws 403 when actor lacks ai.settings.manage department permission', async () => {
    const config = new ConfigService<Environment>({
      AUTH_THROTTLE_SECRET: secret,
    });
    const aiConfig = new AiConfigService(config);
    const authorizeDepartmentAction = jest
      .fn()
      .mockRejectedValue(new ForbiddenException('denied'));
    const service = new AiSettingsService(
      { aiProviderConfig: { findUnique: jest.fn() } } as never,
      { authorizeDepartmentAction } as never,
      aiConfig,
    );

    await expect(service.getSettings(adminActor)).rejects.toThrow(
      ForbiddenException,
    );
    expect(authorizeDepartmentAction).toHaveBeenCalledWith(
      adminActor,
      'ai.settings.manage',
    );
  });

  it('persists encrypted key, preserves existing key when blank, clears to env fallback, and hot-reloads AiConfigService', async () => {
    const config = new ConfigService<Environment>({
      AUTH_THROTTLE_SECRET: secret,
      AI_EXTRACTION_ENABLED: 'false',
      AI_API_KEY: 'sk-env-fallback-9999',
      AI_API_BASE_URL: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      AI_VISION_MODEL: 'qwen3.6-flash',
    });
    const aiConfig = new AiConfigService(config);
    const rowStore: { current: Record<string, unknown> | null } = {
      current: null,
    };
    const db = {
      aiProviderConfig: {
        findUnique: jest.fn(async () => rowStore.current),
        upsert: jest.fn(
          async ({ create }: { create: Record<string, unknown> }) => {
            rowStore.current = {
              ...create,
              updatedAt: new Date('2026-12-03T10:00:00.000Z'),
            };
            return rowStore.current;
          },
        ),
      },
    };
    const access = {
      authorizeDepartmentAction: jest.fn().mockResolvedValue(undefined),
    };
    const service = new AiSettingsService(
      db as never,
      access as never,
      aiConfig,
    );

    // 1. 首次读取无 DB 记录时展示 env 兜底信息
    const initial = await service.getSettings(adminActor);
    expect(initial.enabled).toBe(false);
    expect(initial.apiKeySource).toBe('ENV');
    expect(initial.apiKeyMask).toBe('sk-****9999');

    // 2. 保存新 Key，检查库中仅存密文且内存中立刻生效
    const updated = await service.updateSettings(adminActor, {
      enabled: true,
      providerPreset: 'dashscope',
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1/',
      model: 'qwen3.6-flash',
      apiKey: 'sk-db-custom-8888',
      enableThinking: false,
      maxPages: 8,
      timeoutMs: 30000,
    });
    expect(updated.enabled).toBe(true);
    expect(updated.apiKeySource).toBe('DATABASE');
    expect(updated.apiKeyMask).toBe('sk-****8888');
    expect(String(rowStore.current?.apiKeyEncrypted)).not.toContain(
      'sk-db-custom-8888',
    );
    expect(aiConfig.getStatus()).toMatchObject({
      enabled: true,
      apiKey: 'sk-db-custom-8888',
      model: 'qwen3.6-flash',
    });

    // 3. 留空 apiKey 再次保存时保留已有 DB Key
    const kept = await service.updateSettings(adminActor, {
      enabled: true,
      providerPreset: 'dashscope',
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      model: 'qwen-vl-max-latest',
      apiKey: '',
      enableThinking: false,
      maxPages: 6,
      timeoutMs: 35000,
    });
    expect(kept.apiKeySource).toBe('DATABASE');
    expect(aiConfig.getStatus()).toMatchObject({
      enabled: true,
      apiKey: 'sk-db-custom-8888',
      model: 'qwen-vl-max-latest',
      maxPages: 6,
    });

    // 4. 清空 DB Key 后回退到 env 兜底 Key
    const cleared = await service.updateSettings(adminActor, {
      enabled: true,
      providerPreset: 'dashscope',
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      model: 'qwen3.6-flash',
      clearApiKey: true,
      enableThinking: false,
      maxPages: 8,
      timeoutMs: 45000,
    });
    expect(cleared.apiKeySource).toBe('ENV');
    expect(aiConfig.getStatus()).toMatchObject({
      enabled: true,
      apiKey: 'sk-env-fallback-9999',
    });
  });

  it('rejects enabling AI without API key and tests connection safely without echoing key', async () => {
    const config = new ConfigService<Environment>({
      AUTH_THROTTLE_SECRET: secret,
    });
    const aiConfig = new AiConfigService(config);
    const service = new AiSettingsService(
      {
        aiProviderConfig: {
          findUnique: jest.fn().mockResolvedValue(null),
          upsert: jest.fn(),
        },
      } as never,
      {
        authorizeDepartmentAction: jest.fn().mockResolvedValue(undefined),
      } as never,
      aiConfig,
    );

    await expect(
      service.updateSettings(adminActor, {
        enabled: true,
        providerPreset: 'dashscope',
        baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        model: 'qwen3.6-flash',
        enableThinking: false,
        maxPages: 8,
        timeoutMs: 45000,
      }),
    ).rejects.toThrow(BadRequestException);

    const originalFetch = global.fetch;
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: 'OK' } }] }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({}),
      }) as typeof fetch;

    try {
      const okRes = await service.testConnection(adminActor, {
        baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        model: 'qwen3.6-flash',
        apiKey: 'sk-secret-test-key',
      });
      expect(okRes.ok).toBe(true);
      expect(okRes.message).not.toContain('sk-secret-test-key');

      const failRes = await service.testConnection(adminActor, {
        baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        model: 'qwen3.6-flash',
        apiKey: 'sk-bad-secret-key',
      });
      expect(failRes.ok).toBe(false);
      expect(failRes.message).toContain('鉴权失败');
      expect(failRes.message).not.toContain('sk-bad-secret-key');
    } finally {
      global.fetch = originalFetch;
    }
  });
});
