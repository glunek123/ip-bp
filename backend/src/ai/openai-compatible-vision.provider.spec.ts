import { ConfigService } from '@nestjs/config';
import type { Environment } from '../common/environment';
import { AiConfigService } from './ai.config';
import {
  AiAbortedError,
  AiTimeoutError,
  AiUnavailableError,
  AiUpstreamError,
} from './ai.types';
import {
  OpenAiCompatibleVisionProvider,
  stripMarkdownCodeFence,
} from './openai-compatible-vision.provider';

function buildProvider(overrides: Partial<Record<keyof Environment, string>>) {
  const config = new ConfigService<Environment>({
    NODE_ENV: 'test',
    PORT: 3101,
    DATABASE_URL: 'postgresql://test:test@127.0.0.1:55433/test',
    AUTH_THROTTLE_SECRET: 'a'.repeat(64),
    TRUST_PROXY_HOPS: 0,
    AI_EXTRACTION_ENABLED: 'true',
    AI_API_BASE_URL: 'https://dashscope.aliyuncs.com/compatible-mode/v1/',
    AI_API_KEY: 'sk-secret-value-never-log',
    AI_VISION_MODEL: 'qwen-vl-max',
    AI_TIMEOUT_MS: '15000',
    ...overrides,
  });
  return new OpenAiCompatibleVisionProvider(new AiConfigService(config));
}

describe('OpenAiCompatibleVisionProvider', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('strips markdown code fences cleanly', () => {
    expect(stripMarkdownCodeFence('```json\n{"a":1}\n```')).toBe('{"a":1}');
    expect(stripMarkdownCodeFence('{"a":2}')).toBe('{"a":2}');
  });

  it('throws AiUnavailableError when disabled or misconfigured', async () => {
    const disabled = buildProvider({ AI_EXTRACTION_ENABLED: 'false' });
    await expect(
      disabled.extract({
        systemPrompt: 'sys',
        userPrompt: 'usr',
        images: [{ page: 1, mimeType: 'image/jpeg', buffer: Buffer.from('a') }],
      }),
    ).rejects.toBeInstanceOf(AiUnavailableError);

    const misconfigured = buildProvider({ AI_API_KEY: '' });
    await expect(
      misconfigured.extract({
        systemPrompt: 'sys',
        userPrompt: 'usr',
        images: [{ page: 1, mimeType: 'image/jpeg', buffer: Buffer.from('a') }],
      }),
    ).rejects.toThrow(/配置不完整/);
  });

  it('posts OpenAI-compatible vision payload and parses JSON fence response', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        model: 'qwen-vl-max',
        usage: { prompt_tokens: 120, completion_tokens: 45 },
        choices: [
          {
            message: {
              content:
                '```json\n{"fields":{"hearingAt":{"value":"2026-12-10"}}}\n```',
            },
          },
        ],
      }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const provider = buildProvider({});
    const result = await provider.extract({
      systemPrompt: 'sys prompt',
      userPrompt: 'user prompt',
      images: [
        { page: 1, mimeType: 'image/jpeg', buffer: Buffer.from('img-bytes') },
      ],
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
    );
    expect((init.headers as Record<string, string>).Authorization).toBe(
      'Bearer sk-secret-value-never-log',
    );
    const parsedBody = JSON.parse(String(init.body)) as {
      model: string;
      temperature: number;
      response_format: { type: string };
      messages: Array<{ role: string; content: unknown }>;
    };
    expect(parsedBody.model).toBe('qwen-vl-max');
    expect(parsedBody.temperature).toBe(0);
    expect(parsedBody.response_format).toEqual({ type: 'json_object' });
    expect(result.rawJsonText).toBe(
      '{"fields":{"hearingAt":{"value":"2026-12-10"}}}',
    );
    expect(result.promptTokens).toBe(120);
    expect(result.completionTokens).toBe(45);
  });

  it('maps HTTP 500 to AiUpstreamError without leaking secrets', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 500,
    }) as unknown as typeof fetch;

    const provider = buildProvider({});
    await expect(
      provider.extract({
        systemPrompt: 'sys',
        userPrompt: 'usr',
        images: [{ page: 1, mimeType: 'image/png', buffer: Buffer.from('x') }],
      }),
    ).rejects.toBeInstanceOf(AiUpstreamError);
  });

  it('maps external AbortSignal to AiAbortedError and TimeoutError to AiTimeoutError', async () => {
    const controller = new AbortController();
    controller.abort();
    const provider = buildProvider({});

    await expect(
      provider.extract({
        systemPrompt: 'sys',
        userPrompt: 'usr',
        images: [{ page: 1, mimeType: 'image/jpeg', buffer: Buffer.from('x') }],
        signal: controller.signal,
      }),
    ).rejects.toBeInstanceOf(AiAbortedError);

    globalThis.fetch = jest.fn().mockImplementation(async () => {
      const err = new Error('timed out');
      err.name = 'TimeoutError';
      throw err;
    }) as unknown as typeof fetch;

    await expect(
      provider.extract({
        systemPrompt: 'sys',
        userPrompt: 'usr',
        images: [{ page: 1, mimeType: 'image/jpeg', buffer: Buffer.from('x') }],
      }),
    ).rejects.toBeInstanceOf(AiTimeoutError);
  });
});
