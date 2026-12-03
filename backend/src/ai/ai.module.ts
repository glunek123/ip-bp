import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { AiConfigService } from './ai.config';
import { AiExtractionLogService } from './ai-extraction-log.service';
import { AiGuardService } from './ai-guard.service';
import { AI_VISION_PROVIDER } from './ai.types';
import { OpenAiCompatibleVisionProvider } from './openai-compatible-vision.provider';

@Module({
  imports: [DatabaseModule],
  providers: [
    AiConfigService,
    AiGuardService,
    AiExtractionLogService,
    OpenAiCompatibleVisionProvider,
    {
      provide: AI_VISION_PROVIDER,
      useExisting: OpenAiCompatibleVisionProvider,
    },
  ],
  exports: [
    AiConfigService,
    AiGuardService,
    AiExtractionLogService,
    AI_VISION_PROVIDER,
  ],
})
export class AiModule {}
