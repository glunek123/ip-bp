import { Module } from '@nestjs/common';
import { AccessControlModule } from '../access-control/access-control.module';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { AiConfigService } from './ai.config';
import { AiExtractionLogService } from './ai-extraction-log.service';
import { AiGuardService } from './ai-guard.service';
import { AiSettingsController } from './ai-settings.controller';
import { AiSettingsService } from './ai-settings.service';
import { AI_VISION_PROVIDER } from './ai.types';
import { OpenAiCompatibleVisionProvider } from './openai-compatible-vision.provider';

@Module({
  imports: [DatabaseModule, AccessControlModule, AuthModule],
  controllers: [AiSettingsController],
  providers: [
    AiConfigService,
    AiGuardService,
    AiExtractionLogService,
    AiSettingsService,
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
    AiSettingsService,
    AI_VISION_PROVIDER,
  ],
})
export class AiModule {}
