import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class SaveCaseHearingDto {
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  hearingPlace?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  judgeName?: string | null;

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  expectedVersion!: number;
  @ApiProperty({ minLength: 1, maxLength: 128 })
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  idempotencyKey!: string;
  @ApiProperty({ type: String, nullable: true, format: 'date' })
  @ValidateIf((_object, value: unknown) => value !== null)
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/u)
  hearingAt!: string | null;
}

export class CorrectCaseHearingDto extends SaveCaseHearingDto {
  @ApiProperty({ minLength: 1, maxLength: 500 })
  @IsString()
  reason!: string;
}

export class AdvanceCaseHearingDto {
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  expectedVersion!: number;
}

export class CaseHearingCommandResultDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ['WAITING_HEARING', 'WAITING_JUDGMENT'] })
  stage!: 'WAITING_HEARING' | 'WAITING_JUDGMENT';
  @ApiProperty() version!: number;
  @ApiProperty({ format: 'uuid' }) arrangementId!: string;
  @ApiProperty({ type: String, nullable: true, format: 'date' }) hearingAt!:
    string | null;
  @ApiProperty({ format: 'date-time' }) recordedAt!: string;
}
