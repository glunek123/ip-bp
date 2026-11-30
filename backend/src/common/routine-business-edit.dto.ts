import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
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
import { ProductLegacyFieldsInputDto } from './legacy-input';
import {
  CASE_TYPES,
  INFRINGEMENT_TYPES,
  PLATFORMS,
  SOURCES,
  type InfringementType,
  type LeadCaseType,
  type LeadPlatform,
  type LeadSource,
} from '../modules/leads/lead.constants';

/** Only editable values. Product identities and their order stay unchanged. */
export class RoutineBusinessProductDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  id!: string;

  @ApiProperty({ type: String, nullable: true, maxLength: 200 })
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title!: string | null;

  @ApiProperty({ type: String, nullable: true, maxLength: 2048 })
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MaxLength(2048)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  url!: string | null;

  @ApiProperty({ minimum: 0, maximum: 2147483647 })
  @IsInt()
  @Min(0)
  @Max(2147483647)
  quantity!: number;

  @ApiProperty({ pattern: '^(0|[1-9]\\d{0,15})(\\.\\d{1,2})?$' })
  @IsString()
  @Matches(/^(0|[1-9]\d{0,15})(\.\d{1,2})?$/u)
  unitPrice!: string;
}

export class ExtendedRoutineProductDto extends ProductLegacyFieldsInputDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  id?: string;

  @ApiProperty({ type: String, nullable: true, maxLength: 200 })
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title!: string | null;

  @ApiProperty({ type: String, nullable: true, maxLength: 2048 })
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MaxLength(2048)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  url!: string | null;

  @ApiProperty({ minimum: 0, maximum: 2147483647 })
  @IsInt()
  @Min(0)
  @Max(2147483647)
  quantity!: number;

  @ApiProperty({ pattern: '^(0|[1-9]\\d{0,15})(\\.\\d{1,2})?$' })
  @IsString()
  @Matches(/^(0|[1-9]\d{0,15})(\.\d{1,2})?$/u)
  unitPrice!: string;

  @ApiPropertyOptional({ minimum: 0, maximum: 2147483647 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2147483647)
  commentCount?: number;
}

export class LeadRoutineEditDto {
  @ApiProperty({ minimum: 0, maximum: 2147483646 })
  @IsInt()
  @Min(0)
  @Max(2147483646)
  expectedRevision!: number;

  @ApiProperty({ maxLength: 200 })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  @Matches(/\S/u)
  shopName!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 5000 })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MaxLength(5000)
  remark?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 100 })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MaxLength(100)
  shopExternalId?: string | null;

  @ApiPropertyOptional({ enum: CASE_TYPES })
  @IsOptional()
  @IsIn(CASE_TYPES)
  caseType?: LeadCaseType;

  @ApiPropertyOptional({ enum: SOURCES })
  @IsOptional()
  @IsIn(SOURCES)
  source?: LeadSource;

  @ApiPropertyOptional({ enum: PLATFORMS })
  @IsOptional()
  @IsIn(PLATFORMS)
  platform?: LeadPlatform;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  responsibleUserId?: string;

  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  foundAt?: string;

  @ApiPropertyOptional({ enum: INFRINGEMENT_TYPES, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @ArrayUnique()
  @IsIn(INFRINGEMENT_TYPES, { each: true })
  infringementTypes?: InfringementType[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  needDisclose?: boolean;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 50 })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MaxLength(50)
  legacyClueSource?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 10 })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MaxLength(10)
  legacyApprovedOn?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 10 })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MaxLength(10)
  legacyConfirmedOn?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 10 })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MaxLength(10)
  legacyPurchasedOn?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 500 })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MaxLength(500)
  legacyReviewOpinion?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 500 })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MaxLength(500)
  legacyReviewNote?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowProductListEdit?: boolean;

  @ApiProperty({ type: [ExtendedRoutineProductDto], maxItems: 100 })
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ExtendedRoutineProductDto)
  products!: ExtendedRoutineProductDto[];
}

export class NotaryRoutineEditDto {
  @ApiProperty({ minimum: 0, maximum: 2147483646 })
  @IsInt()
  @Min(0)
  @Max(2147483646)
  expectedRevision!: number;

  @ApiProperty({ maxLength: 200 })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  @Matches(/\S/u)
  shopName!: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 5000 })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MaxLength(5000)
  remark?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 500 })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MaxLength(500)
  batchPurpose?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    enum: ['ONLINE_PURCHASE'],
  })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsIn(['ONLINE_PURCHASE'])
  evidenceMode?: 'ONLINE_PURCHASE' | null;

  @ApiProperty({ type: [ExtendedRoutineProductDto], maxItems: 100 })
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ExtendedRoutineProductDto)
  products!: ExtendedRoutineProductDto[];
}

export class RoutineBusinessEditDto {
  @ApiProperty({ minimum: 0, maximum: 2147483646 })
  @IsInt()
  @Min(0)
  @Max(2147483646)
  expectedRevision!: number;

  @ApiProperty({ maxLength: 200 })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  @Matches(/\S/u)
  shopName!: string;

  @ApiProperty({ type: [RoutineBusinessProductDto], maxItems: 100 })
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique((product: unknown) =>
    product !== null && typeof product === 'object' && 'id' in product
      ? product.id
      : product,
  )
  @ValidateNested({ each: true })
  @Type(() => RoutineBusinessProductDto)
  products!: RoutineBusinessProductDto[];
}

export class RoutineBusinessEditWithRemarkDto extends RoutineBusinessEditDto {
  @ApiProperty({ type: String, nullable: true, maxLength: 5000 })
  @ValidateIf((_object, value) => value !== null)
  @IsString()
  @MaxLength(5000)
  remark!: string | null;
}
