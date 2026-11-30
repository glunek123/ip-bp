import { BadRequestException } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { Prisma } from '../generated/prisma/client';

export const MONEY_PATTERN = /^(0|[1-9]\d{0,15})(\.\d{1,2})?$/u;

export function parseStrictDateOnly(
  value: string | null | undefined,
): Date | null {
  if (value === undefined || value === null || value.trim() === '')
    return null;
  const normalized = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(normalized)) {
    throw new BadRequestException({ code: 'DATE_INVALID' });
  }
  const parsed = new Date(`${normalized}T00:00:00.000Z`);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== normalized
  ) {
    throw new BadRequestException({ code: 'DATE_INVALID' });
  }
  return parsed;
}

export function normalizeTrimmedText(
  value: string | null | undefined,
): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function normalizeMoneyOrNull(
  value: string | null | undefined,
): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!MONEY_PATTERN.test(trimmed)) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: '金额格式无效，应为最多两位小数的非负数字',
    });
  }
  return new Prisma.Decimal(trimmed).toFixed(2);
}

export class ProductLegacyFieldsInputDto {
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 2000 })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MaxLength(2000)
  tortNotes?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 500 })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MaxLength(500)
  orderSpecs?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null && value !== '')
  @IsString()
  @Matches(MONEY_PATTERN)
  orderAmount?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 100 })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MaxLength(100)
  orderExpress?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 200 })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MaxLength(200)
  orderTracking?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 100 })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MaxLength(100)
  orderStatus?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 200 })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MaxLength(200)
  exhibitNumber?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 200 })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MaxLength(200)
  exhibitShelf?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 200 })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MaxLength(200)
  exhibitOutbound?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null && value !== '')
  @IsString()
  @Matches(MONEY_PATTERN)
  returnAmount?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null && value !== '')
  @IsString()
  @Matches(MONEY_PATTERN)
  returnShipping?: string | null;
}

export type ProductLegacyFieldsInput = {
  tortNotes?: string | null;
  orderSpecs?: string | null;
  orderAmount?: string | null;
  orderExpress?: string | null;
  orderTracking?: string | null;
  orderStatus?: string | null;
  exhibitNumber?: string | null;
  exhibitShelf?: string | null;
  exhibitOutbound?: string | null;
  returnAmount?: string | null;
  returnShipping?: string | null;
};

export function extractProductLegacyData(
  input: ProductLegacyFieldsInput,
): Record<string, string | null> {
  const data: Record<string, string | null> = {};
  if (input.tortNotes !== undefined)
    data.tortNotes = normalizeTrimmedText(input.tortNotes);
  if (input.orderSpecs !== undefined)
    data.orderSpecs = normalizeTrimmedText(input.orderSpecs);
  if (input.orderAmount !== undefined)
    data.orderAmount = normalizeMoneyOrNull(input.orderAmount);
  if (input.orderExpress !== undefined)
    data.orderExpress = normalizeTrimmedText(input.orderExpress);
  if (input.orderTracking !== undefined)
    data.orderTracking = normalizeTrimmedText(input.orderTracking);
  if (input.orderStatus !== undefined)
    data.orderStatus = normalizeTrimmedText(input.orderStatus);
  if (input.exhibitNumber !== undefined)
    data.exhibitNumber = normalizeTrimmedText(input.exhibitNumber);
  if (input.exhibitShelf !== undefined)
    data.exhibitShelf = normalizeTrimmedText(input.exhibitShelf);
  if (input.exhibitOutbound !== undefined)
    data.exhibitOutbound = normalizeTrimmedText(input.exhibitOutbound);
  if (input.returnAmount !== undefined)
    data.returnAmount = normalizeMoneyOrNull(input.returnAmount);
  if (input.returnShipping !== undefined)
    data.returnShipping = normalizeMoneyOrNull(input.returnShipping);
  return data;
}
