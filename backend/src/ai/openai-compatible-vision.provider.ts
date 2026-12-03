import { Injectable, Logger } from '@nestjs/common';
import { AiConfigService } from './ai.config';
import {
  AiAbortedError,
  AiTimeoutError,
  AiUnavailableError,
  AiUpstreamError,
  type VisionExtractRequest,
  type VisionExtractResponse,
  type VisionExtractionProvider,
} from './ai.types';

type ChatCompletionPayload = {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }>;
    };
  }>;
  usage?: {
    prompt_tokens?: unknown;
    completion_tokens?: unknown;
  };
  model?: unknown;
};

export function stripMarkdownCodeFence(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1]!.trim() : trimmed;
}

function extractMessageText(payload: ChatCompletionPayload): string | null {
  const content = payload.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    const joined = content
      .filter((part) => typeof part?.text === 'string')
      .map((part) => part.text as string)
      .join('\n');
    return joined.trim() ? joined : null;
  }
  return null;
}

@Injectable()
export class OpenAiCompatibleVisionProvider implements VisionExtractionProvider {
  private readonly logger = new Logger(OpenAiCompatibleVisionProvider.name);

  constructor(private readonly config: AiConfigService) {}

  async extract(request: VisionExtractRequest): Promise<VisionExtractResponse> {
    const status = this.config.getStatus();
    if (!status.enabled || !status.baseUrl || !status.apiKey || !status.model) {
      throw new AiUnavailableError(
        status.reason === 'MISCONFIGURED'
          ? 'AI_EXTRACTION_UNAVAILABLE'
          : 'AI_EXTRACTION_DISABLED',
        status.reason === 'MISCONFIGURED'
          ? 'AI 识别服务配置不完整，请联系管理员或手动录入'
          : '当前环境未启用 AI 辅助录入，请手动录入',
      );
    }

    if (request.signal?.aborted) {
      throw new AiAbortedError();
    }

    const endpoint = `${status.baseUrl}/chat/completions`;
    const timeoutController = new AbortController();
    const timer = setTimeout(() => timeoutController.abort(), status.timeoutMs);

    const onExternalAbort = () => timeoutController.abort();
    request.signal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${status.apiKey}`,
        },
        signal: timeoutController.signal,
        body: JSON.stringify({
          model: status.model,
          temperature: 0,
          enable_thinking: status.enableThinking,
          max_tokens: request.maxTokens ?? 700,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: request.systemPrompt },
            {
              role: 'user',
              content: [
                { type: 'text', text: request.userPrompt },
                ...request.images.map((image) => ({
                  type: 'image_url',
                  image_url: {
                    url: `data:${image.mimeType};base64,${image.buffer.toString('base64')}`,
                  },
                })),
              ],
            },
          ],
        }),
      });

      if (!response.ok) {
        this.logger.warn(
          `Vision provider returned HTTP ${response.status} for model ${status.model}`,
        );
        throw new AiUpstreamError(
          `模型服务暂时不可用（HTTP ${response.status}），请手动录入`,
          response.status,
        );
      }

      let payload: ChatCompletionPayload;
      try {
        payload = (await response.json()) as ChatCompletionPayload;
      } catch {
        throw new AiUpstreamError('模型返回格式无法解析，请手动录入');
      }

      const rawText = extractMessageText(payload);
      if (!rawText) {
        throw new AiUpstreamError('模型未返回有效识别内容，请重试或手动录入');
      }

      return {
        rawJsonText: stripMarkdownCodeFence(rawText),
        model: typeof payload.model === 'string' ? payload.model : status.model,
        promptTokens:
          typeof payload.usage?.prompt_tokens === 'number'
            ? payload.usage.prompt_tokens
            : null,
        completionTokens:
          typeof payload.usage?.completion_tokens === 'number'
            ? payload.usage.completion_tokens
            : null,
      };
    } catch (error) {
      if (
        error instanceof AiAbortedError ||
        error instanceof AiTimeoutError ||
        error instanceof AiUpstreamError ||
        error instanceof AiUnavailableError
      ) {
        throw error;
      }
      if (request.signal?.aborted) {
        throw new AiAbortedError();
      }
      if (
        error instanceof Error &&
        (error.name === 'AbortError' || error.name === 'TimeoutError')
      ) {
        throw new AiTimeoutError();
      }
      this.logger.warn(
        `Vision provider request failed (${error instanceof Error ? error.name : 'UnknownError'})`,
      );
      throw new AiUpstreamError('连接模型服务失败，请检查网络或手动录入');
    } finally {
      clearTimeout(timer);
      request.signal?.removeEventListener('abort', onExternalAbort);
    }
  }
}
