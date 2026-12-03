import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../common/environment';

export type AiConfigStatus = Readonly<{
  enabled: boolean;
  reason?: 'DISABLED' | 'MISCONFIGURED';
  enableThinking: boolean;
  maxPages: number;
  timeoutMs: number;
  rateLimitPerMin: number;
  maxConcurrency: number;
  baseUrl?: string;
  apiKey?: string;
  model?: string;
}>;

function parseBoundedInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (!raw || !/^\d+$/.test(raw.trim())) return fallback;
  const parsed = Number(raw.trim());
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    return fallback;
  }
  return parsed;
}

function isValidHttpUrl(raw: string | undefined): raw is string {
  if (!raw?.trim()) return false;
  try {
    const url = new URL(raw.trim());
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

@Injectable()
export class AiConfigService implements OnModuleInit {
  private readonly logger = new Logger(AiConfigService.name);
  private warnedMisconfigured = false;

  constructor(private readonly config: ConfigService<Environment>) {}

  onModuleInit(): void {
    const status = this.getStatus();
    if (status.reason === 'MISCONFIGURED' && !this.warnedMisconfigured) {
      this.warnedMisconfigured = true;
      this.logger.warn(
        'AI_EXTRACTION_ENABLED is true, but AI_API_BASE_URL, AI_API_KEY, or AI_VISION_MODEL is missing/invalid. AI extraction will stay unavailable.',
      );
    }
  }

  getStatus(): AiConfigStatus {
    const timeoutMs = parseBoundedInt(
      this.config.get<string>('AI_TIMEOUT_MS'),
      45000,
      5000,
      90000,
    );
    const maxPages = parseBoundedInt(
      this.config.get<string>('AI_MAX_PAGES'),
      8,
      1,
      12,
    );
    const rateLimitPerMin = parseBoundedInt(
      this.config.get<string>('AI_RATE_LIMIT_PER_MIN'),
      10,
      1,
      120,
    );
    const maxConcurrency = parseBoundedInt(
      this.config.get<string>('AI_MAX_CONCURRENCY'),
      5,
      1,
      30,
    );
    const enableThinking =
      this.config.get<string>('AI_ENABLE_THINKING')?.trim().toLowerCase() ===
      'true';

    const enabledFlag =
      this.config.get<string>('AI_EXTRACTION_ENABLED')?.trim().toLowerCase() ===
      'true';
    if (!enabledFlag) {
      return {
        enabled: false,
        reason: 'DISABLED',
        enableThinking,
        maxPages,
        timeoutMs,
        rateLimitPerMin,
        maxConcurrency,
      };
    }

    const baseUrl = this.config.get<string>('AI_API_BASE_URL')?.trim();
    const apiKey = this.config.get<string>('AI_API_KEY')?.trim();
    const model = this.config.get<string>('AI_VISION_MODEL')?.trim();

    if (!isValidHttpUrl(baseUrl) || !apiKey || !model) {
      return {
        enabled: false,
        reason: 'MISCONFIGURED',
        enableThinking,
        maxPages,
        timeoutMs,
        rateLimitPerMin,
        maxConcurrency,
      };
    }

    return {
      enabled: true,
      enableThinking,
      maxPages,
      timeoutMs,
      rateLimitPerMin,
      maxConcurrency,
      baseUrl: baseUrl.replace(/\/+$/, ''),
      apiKey,
      model,
    };
  }
}
