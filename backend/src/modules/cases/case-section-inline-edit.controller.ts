import {
  ApiBearerAuth,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import {
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ActorContext } from '../../access-control/actor-context';
import { CurrentActor } from '../../access-control/actor-context.decorator';
import { ActorContextGuard } from '../../access-control/actor-context.guard';
import { CsrfGuard } from '../../auth/csrf.guard';
import {
  CASE_SECTION_FACT_KEYS,
  type CaseSectionKey,
} from './case-legacy-fact-fields';
import {
  CaseSectionInlineEditService,
  EDITABLE_CASE_STAGES,
  type EditableCaseStage,
} from './case-section-inline-edit.service';

const SECTION_KEYS = Object.keys(CASE_SECTION_FACT_KEYS) as CaseSectionKey[];

class UpdateCaseStageDto {
  @ApiProperty({ enum: EDITABLE_CASE_STAGES })
  @IsIn(EDITABLE_CASE_STAGES)
  stage!: EditableCaseStage;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string | null;
}

class UpdateCaseSectionEditDto {
  @ApiProperty({ enum: SECTION_KEYS })
  @IsIn(SECTION_KEYS)
  section!: CaseSectionKey;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string | null;

  @ApiProperty({
    description: '卡片负责的字段键值对；值为 null 表示清空该字段',
    additionalProperties: { type: 'string', nullable: true },
  })
  @IsObject()
  fields!: Record<string, string | null>;
}

@ApiTags('cases')
@ApiBearerAuth()
@Controller('cases')
@UseGuards(ActorContextGuard, CsrfGuard)
export class CaseSectionInlineEditController {
  constructor(private readonly sections: CaseSectionInlineEditService) {}

  @Get(':id/section-edits')
  list(
    @CurrentActor() actor: ActorContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.sections.list(actor, id);
  }

  @Patch(':id/section-edits')
  update(
    @CurrentActor() actor: ActorContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() input: UpdateCaseSectionEditDto,
  ) {
    return this.sections.update(actor, id, input);
  }

  @Patch(':id/stage')
  updateStage(
    @CurrentActor() actor: ActorContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() input: UpdateCaseStageDto,
  ) {
    return this.sections.updateStage(actor, id, input);
  }
}
