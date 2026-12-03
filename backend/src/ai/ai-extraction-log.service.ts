import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import type { AiExtractionLogStatus } from './ai.types';

export type RecordAiExtractionLogInput = Readonly<{
  departmentId: string;
  actorUserId: string;
  targetType: 'CASE';
  targetId: string;
  sceneKey: string;
  providerModel: string;
  pageCount: number;
  status: AiExtractionLogStatus;
  errorCode?: string | null;
  durationMs: number;
  promptTokens?: number | null;
  completionTokens?: number | null;
  extractedKeys?: readonly string[];
  hasCaseMismatch?: boolean;
}>;

@Injectable()
export class AiExtractionLogService {
  private readonly logger = new Logger(AiExtractionLogService.name);

  constructor(private readonly database: DatabaseService) {}

  async record(input: RecordAiExtractionLogInput): Promise<string> {
    const id = randomUUID();
    try {
      await this.database.aiExtractionLog.create({
        data: {
          id,
          departmentId: input.departmentId,
          actorUserId: input.actorUserId,
          targetType: input.targetType,
          targetId: input.targetId,
          sceneKey: input.sceneKey,
          providerModel: input.providerModel,
          pageCount: input.pageCount,
          status: input.status,
          errorCode: input.errorCode ?? null,
          durationMs: Math.max(0, Math.round(input.durationMs)),
          promptTokens: input.promptTokens ?? null,
          completionTokens: input.completionTokens ?? null,
          extractedKeys: input.extractedKeys ? [...input.extractedKeys] : [],
          hasCaseMismatch: Boolean(input.hasCaseMismatch),
        },
      });
    } catch (error) {
      this.logger.warn(
        `Failed to persist ai_extraction_logs entry (${error instanceof Error ? error.name : 'UnknownError'})`,
      );
    }
    return id;
  }
}
