import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type, Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { ProductLegacyFieldsInputDto } from '../../common/legacy-input';
import {
  CASE_TYPES,
  INFRINGEMENT_TYPES,
  LeadCaseType,
  LeadStatus,
  InfringementType,
  LeadPlatform,
  LeadSource,
  LEAD_STATUSES,
  PLATFORMS,
  SOURCES,
} from './lead.constants';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;
const moneyPattern = /^(0|[1-9]\d{0,15})(\.\d{1,2})?$/u;

export class LeadProductDto extends ProductLegacyFieldsInputDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: '稳定商品 ID；新建可省略。',
  })
  @IsOptional()
  @IsUUID('4')
  id?: string;

  @ApiPropertyOptional({ type: [String], maxItems: 20 })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  screenshotContentVersionIds?: string[];

  @ApiPropertyOptional({ maxLength: 2048 })
  @Transform(trim)
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MinLength(1)
  @MaxLength(2048)
  @IsUrl({
    protocols: ['http', 'https'],
    require_protocol: true,
    require_valid_protocol: true,
  })
  url?: string;

  @ApiPropertyOptional({ maxLength: 200 })
  @Transform(trim)
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title?: string;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(2147483647)
  quantity!: number;
  @ApiProperty({ pattern: moneyPattern.source })
  @IsString()
  @Matches(moneyPattern)
  unitPrice!: string;
  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(2147483647)
  commentCount!: number;
}

export class LeadBusinessFieldsDto {
  @ApiProperty({ enum: CASE_TYPES }) @IsIn(CASE_TYPES) caseType!: LeadCaseType;
  @ApiProperty({ enum: INFRINGEMENT_TYPES, isArray: true })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @ArrayUnique()
  @IsIn(INFRINGEMENT_TYPES, { each: true })
  infringementTypes!: InfringementType[];
  @ApiProperty({ enum: SOURCES }) @IsIn(SOURCES) source!: LeadSource;
  @ApiProperty({ enum: PLATFORMS }) @IsIn(PLATFORMS) platform!: LeadPlatform;
  @ApiProperty({ format: 'date-time' })
  @IsString()
  @IsDateString({ strict: true })
  foundAt!: string;
  @ApiProperty({ maxLength: 200 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  shopName!: string;
  @ApiPropertyOptional({ maxLength: 100 })
  @Transform(trim)
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  shopExternalId?: string;
  @ApiProperty() @IsBoolean() needDisclose!: boolean;
  @ApiPropertyOptional({ maxLength: 5000 })
  @Transform(trim)
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  remark?: string;
  @ApiProperty({ type: [LeadProductDto], minItems: 1 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => LeadProductDto)
  products!: LeadProductDto[];
  @ApiProperty({
    type: [String],
    maxItems: 20,
    description:
      '历史线索级待关联截图。商品截图应填写在对应商品的 screenshotContentVersionIds 中；创建时版本须属于预留 Lead 草稿，编辑时须属于当前 Lead。',
  })
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  leadScreenshotContentVersionIds!: string[];
}

export class CreateLeadDto extends LeadBusinessFieldsDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  reservedLeadId?: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID('4') customerId!: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID('4') rightsHolderId!: string;
}

export class UpdateLeadDto extends LeadBusinessFieldsDto {
  @ApiProperty({ minimum: 1 }) @IsInt() @Min(1) expectedVersion!: number;
}

export class UpdateLeadProductScreenshotsDto {
  @ApiProperty({ minimum: 1 }) @IsInt() @Min(1) expectedVersion!: number;

  @ApiProperty({ type: [String], maxItems: 20 })
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  screenshotContentVersionIds!: string[];
}

export class PushLeadDto {
  @ApiProperty({ minimum: 1 }) @IsInt() @Min(1) expectedVersion!: number;
}

export class ApplyLeadWithdrawalDto {
  @ApiProperty({
    minLength: 1,
    maxLength: 5000,
    description: 'Trimmed Unicode reason; length is counted in code points',
  })
  @IsString()
  reason!: string;
  @ApiProperty({ minimum: 1 }) @IsInt() @Min(1) expectedVersion!: number;
}

export class DecideLeadEvidenceDto {
  @ApiProperty({ enum: ['NO_EVIDENCE'] })
  @IsIn(['NO_EVIDENCE'])
  result!: 'NO_EVIDENCE';
  @ApiProperty({
    minLength: 1,
    maxLength: 5000,
    description: 'Trimmed Unicode reason; length is counted in code points',
  })
  @IsString()
  reason!: string;
  @ApiPropertyOptional({
    enum: ['LINK_REMOVED', 'NO_INFRINGEMENT_INFORMATION', 'NO_EVIDENCE'],
  })
  @IsOptional()
  @IsIn(['LINK_REMOVED', 'NO_INFRINGEMENT_INFORMATION', 'NO_EVIDENCE'])
  archiveType?: 'LINK_REMOVED' | 'NO_INFRINGEMENT_INFORMATION' | 'NO_EVIDENCE';
  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  archiveDate?: string;
  @ApiProperty({ minimum: 1 }) @IsInt() @Min(1) expectedVersion!: number;
}

export class ReviveLeadDto {
  @ApiProperty({ minimum: 1, maximum: 2147483646 })
  @IsInt()
  @Min(1)
  @Max(2147483646)
  expectedVersion!: number;
}

export class ConfirmProxyLeadEvidenceDto {
  @ApiProperty({ enum: ['EVIDENCE', 'NO_EVIDENCE'] })
  @IsIn(['EVIDENCE', 'NO_EVIDENCE'])
  result!: 'EVIDENCE' | 'NO_EVIDENCE';

  @ApiPropertyOptional({ maxLength: 5000 })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional({
    enum: ['LINK_REMOVED', 'NO_INFRINGEMENT_INFORMATION', 'NO_EVIDENCE'],
  })
  @IsOptional()
  @IsIn(['LINK_REMOVED', 'NO_INFRINGEMENT_INFORMATION', 'NO_EVIDENCE'])
  archiveType?: 'LINK_REMOVED' | 'NO_INFRINGEMENT_INFORMATION' | 'NO_EVIDENCE';

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  archiveDate?: string;

  @ApiProperty({ minimum: 1, maximum: 2147483646 })
  @IsInt()
  @Min(1)
  @Max(2147483646)
  expectedVersion!: number;
}

export class LeadFilterOptionsQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  selectedId?: string;

  @ApiProperty({ enum: ['customer', 'rightsHolder'] })
  @IsIn(['customer', 'rightsHolder'])
  kind!: 'customer' | 'rightsHolder';

  @ApiPropertyOptional({ maxLength: 200 })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(200)
  q = '';

  @ApiPropertyOptional({ enum: ['LIBRARY'] })
  @IsOptional()
  @IsIn(['LIBRARY'])
  view?: 'LIBRARY';

  @ApiPropertyOptional({ enum: ['NOTARY'] })
  @IsOptional()
  @IsIn(['NOTARY'])
  context?: 'NOTARY';

  @ApiPropertyOptional({ enum: LEAD_STATUSES })
  @IsOptional()
  @IsIn(LEAD_STATUSES)
  status?: LeadStatus;

  @ApiPropertyOptional({
    enum: [
      'PENDING_EVIDENCE',
      'WAITING_UNBOX',
      'UNBOX_REVIEW',
      'ISSUANCE_DECISION',
      'WAITING_CERTIFICATE',
      'WAITING_RETURN',
      'ARCHIVED',
    ],
  })
  @IsOptional()
  @IsIn([
    'PENDING_EVIDENCE',
    'WAITING_UNBOX',
    'UNBOX_REVIEW',
    'ISSUANCE_DECISION',
    'WAITING_CERTIFICATE',
    'WAITING_RETURN',
    'ARCHIVED',
  ])
  notaryStage?: string;
}

export class LeadListQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  customerId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  rightsHolderId?: string;

  @ApiPropertyOptional({ maxLength: 200 })
  @Transform(trim)
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(200)
  shopName?: string;

  @ApiPropertyOptional({ maxLength: 200 })
  @Transform(trim)
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(200)
  q?: string;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @IsOptional()
  page = 1;
  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  @IsOptional()
  pageSize = 20;
  @ApiPropertyOptional({ enum: LEAD_STATUSES })
  @IsIn(LEAD_STATUSES)
  @IsOptional()
  status?: LeadStatus;
  @ApiPropertyOptional({ enum: ['LIBRARY'] })
  @IsIn(['LIBRARY'])
  @IsOptional()
  view?: 'LIBRARY';
}

export type CreateLeadCommand = CreateLeadDto;

export class ShopDuplicateItemDto {
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  rowNumber!: number;

  @ApiProperty({ maxLength: 200 })
  @IsString()
  @MaxLength(200)
  shopName!: string;

  @ApiPropertyOptional({ maxLength: 100, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  shopExternalId?: string | null;

  @ApiPropertyOptional({
    type: [String],
    description: '本行已填写的商品链接，用于线索级判重',
    maxItems: 20,
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(2048, { each: true })
  productUrls?: string[];
}

export class ShopDuplicateCheckDto {
  @ApiProperty({ type: [ShopDuplicateItemDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => ShopDuplicateItemDto)
  shops!: ShopDuplicateItemDto[];
}
