import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class SubmitCaseFilingDto {
  @ApiProperty({ minimum: 1 }) @IsInt() @Min(1) expectedVersion!: number;
  @ApiProperty({ minLength: 1, maxLength: 128 })
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  idempotencyKey!: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID('4') courtId!: string;
  @ApiProperty({ format: 'date' }) @IsString() submittedAt!: string;
  @ApiPropertyOptional({
    type: String,
    description: '本次更新的标的额（万元）；不传则沿用当前金额',
  })
  @IsOptional()
  @IsString()
  claimAmount?: string;
  @ApiProperty({ type: [String], format: 'uuid', minItems: 0, maxItems: 50 })
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('4', { each: true })
  filingEvidenceContentVersionIds!: string[];
  @ApiPropertyOptional({ type: [String], format: 'uuid', maxItems: 10 })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUUID('4', { each: true })
  filingScreenshotContentVersionIds?: string[];
  @ApiPropertyOptional({
    type: [String],
    format: 'uuid',
    maxItems: 50,
    description: '已合案从案来源的精确材料版本，仅建立立案引用',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('4', { each: true })
  consolidationSourceContentVersionIds?: string[];
  @ApiPropertyOptional({ minLength: 1, maxLength: 100 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  mediationNo?: string;
}

export class SubmitCaseFilingResponseDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ['WAITING_FORMAL_ACCEPTANCE'] })
  stage!: 'WAITING_FORMAL_ACCEPTANCE';
  @ApiProperty() version!: number;
  @ApiProperty({ format: 'date' }) submittedAt!: string;
  @ApiProperty({ format: 'date-time' }) recordedAt!: string;
}

export class CreateFilingCourtDto {
  @ApiProperty({ minLength: 1, maxLength: 200 })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  name!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    maxLength: 100,
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  province?: string | null;
}

export class FilingCourtDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) province!: string | null;
}

export class FilingCourtListDto {
  @ApiProperty({ type: [FilingCourtDto] }) items!: FilingCourtDto[];
}
