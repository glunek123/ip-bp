import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../common/environment';
import { DatabaseService } from '../database/database.service';
import { decryptAiSecret, maskAiSecret } from './ai-secret.crypto';

export type DbAiConfigRecord = Readonly<{
  enabled: boolean;
  providerPreset: string;
  baseUrl: string;
  model: string;
  apiKeyEncrypted: string | null;
  apiKeyMask: string | null;
  enableThinking: boolean;
  maxPages: number;
  timeoutMs: number;
  updatedAt: Date;
}>;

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
  private dbOverride: DbAiConfigRecord | null = null;

  constructor(
    private readonly config: ConfigService<Environment>,
    @Optional() private readonly db?: DatabaseService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (this.db) {
      await this.reloadFromDatabase();
    }
    const status = this.getStatus();
    if (status.reason === 'MISCONFIGURED' && !this.warnedMisconfigured) {
      this.warnedMisconfigured = true;
      this.logger.warn(
        'AI_EXTRACTION_ENABLED is true, but AI_API_BASE_URL, AI_API_KEY, or AI_VISION_MODEL is missing/invalid. AI extraction will stay unavailable.',
      );
    }
  }

  getSecretKey(): string {
    return this.config.get<string>('AUTH_THROTTLE_SECRET')?.trim() ?? '';
  }

  setRuntimeOverride(record: DbAiConfigRecord | null): void {
    this.dbOverride = record;
  }

  getRuntimeOverride(): DbAiConfigRecord | null {
    return this.dbOverride;
  }

  async reloadFromDatabase(): Promise<void> {
    if (!this.db) return;
    try {
      const row = await this.db.aiProviderConfig.findUnique({
        where: { key: 'default' },
      });
      if (!row) {
        this.dbOverride = null;
        return;
      }
      this.dbOverride = {
        enabled: row.enabled,
        providerPreset: row.providerPreset,
        baseUrl: row.baseUrl,
        model: row.model,
        apiKeyEncrypted: row.apiKeyEncrypted,
        apiKeyMask: row.apiKeyMask,
        enableThinking: row.enableThinking,
        maxPages: row.maxPages,
        timeoutMs: row.timeoutMs,
        updatedAt: row.updatedAt,
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `Failed to load AI provider config from database, using env fallback: ${msg}`,
      );
    }
  }

  getEnvFallbackSnapshot(): {
    enabled: boolean;
    baseUrl: string;
    model: string;
    hasApiKey: boolean;
    apiKeyMask: string;
    enableThinking: boolean;
    maxPages: number;
    timeoutMs: number;
  } {
    const rawKey = this.config.get<string>('AI_API_KEY')?.trim() ?? '';
    return {
      enabled:
        this.config
          .get<string>('AI_EXTRACTION_ENABLED')
          ?.trim()
          .toLowerCase() === 'true',
      baseUrl: this.config.get<string>('AI_API_BASE_URL')?.trim() ?? '',
      model: this.config.get<string>('AI_VISION_MODEL')?.trim() ?? '',
      hasApiKey: Boolean(rawKey),
      apiKeyMask: maskAiSecret(rawKey),
      enableThinking:
        this.config.get<string>('AI_ENABLE_THINKING')?.trim().toLowerCase() ===
        'true',
      maxPages: parseBoundedInt(
        this.config.get<string>('AI_MAX_PAGES'),
        8,
        1,
        12,
      ),
      timeoutMs: parseBoundedInt(
        this.config.get<string>('AI_TIMEOUT_MS'),
        45000,
        5000,
        90000,
      ),
    };
  }

  getEffectiveApiKey(): string {
    if (this.dbOverride?.apiKeyEncrypted) {
      const decrypted = decryptAiSecret(
        this.dbOverride.apiKeyEncrypted,
        this.getSecretKey(),
      );
      if (decrypted) return decrypted;
    }
    return this.config.get<string>('AI_API_KEY')?.trim() ?? '';
  }

  getStatus(): AiConfigStatus {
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

    if (this.dbOverride) {
      const ov = this.dbOverride;
      const maxPages = parseBoundedInt(String(ov.maxPages), 8, 1, 12);
      const timeoutMs = parseBoundedInt(
        String(ov.timeoutMs),
        45000,
        5000,
        90000,
      );
      if (!ov.enabled) {
        return {
          enabled: false,
          reason: 'DISABLED',
          enableThinking: ov.enableThinking,
          maxPages,
          timeoutMs,
          rateLimitPerMin,
          maxConcurrency,
        };
      }
      const baseUrl = ov.baseUrl.trim();
      const model = ov.model.trim();
      const apiKey = this.getEffectiveApiKey();
      if (!isValidHttpUrl(baseUrl) || !apiKey || !model) {
        return {
          enabled: false,
          reason: 'MISCONFIGURED',
          enableThinking: ov.enableThinking,
          maxPages,
          timeoutMs,
          rateLimitPerMin,
          maxConcurrency,
        };
      }
      return {
        enabled: true,
        enableThinking: ov.enableThinking,
        maxPages,
        timeoutMs,
        rateLimitPerMin,
        maxConcurrency,
        baseUrl: baseUrl.replace(/\/+$/, ''),
        apiKey,
        model,
      };
    }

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
