import { Body, Controller, Get, Post, Put, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ActorContext } from '../access-control/actor-context';
import { CurrentActor } from '../access-control/actor-context.decorator';
import { ActorContextGuard } from '../access-control/actor-context.guard';
import { CsrfGuard } from '../auth/csrf.guard';
import { AiSettingsService } from './ai-settings.service';

export class UpdateAiSettingsDto {
  @ApiProperty()
  @IsBoolean()
  enabled!: boolean;

  @ApiProperty({ enum: ['dashscope', 'zhipu', 'custom'] })
  @IsString()
  @IsIn(['dashscope', 'zhipu', 'custom'])
  providerPreset!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(500)
  baseUrl!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(120)
  model!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  apiKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  clearApiKey?: boolean;

  @ApiProperty()
  @IsBoolean()
  enableThinking!: boolean;

  @ApiProperty({ minimum: 1, maximum: 12 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  maxPages!: number;

  @ApiProperty({ minimum: 5000, maximum: 90000 })
  @Type(() => Number)
  @IsInt()
  @Min(5000)
  @Max(90000)
  timeoutMs!: number;
}

export class TestAiSettingsDto {
  @ApiProperty()
  @IsString()
  @MaxLength(500)
  baseUrl!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(120)
  model!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  apiKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  clearApiKey?: boolean;
}

@ApiTags('ai-settings')
@ApiBearerAuth()
@Controller('ai-settings')
@UseGuards(ActorContextGuard, CsrfGuard)
export class AiSettingsController {
  constructor(private readonly settings: AiSettingsService) {}

  @Get()
  getSettings(@CurrentActor() actor: ActorContext) {
    return this.settings.getSettings(actor);
  }

  @Put()
  updateSettings(
    @CurrentActor() actor: ActorContext,
    @Body() body: UpdateAiSettingsDto,
  ) {
    return this.settings.updateSettings(actor, body);
  }

  @Post('test')
  testConnection(
    @CurrentActor() actor: ActorContext,
    @Body() body: TestAiSettingsDto,
  ) {
    return this.settings.testConnection(actor, body);
  }
}
