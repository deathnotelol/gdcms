import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

import { CasePriority, CaseStatus } from '../../case-management.enums';
import { SecurityClassification } from '../../../security-classification.enum';
import { CaseHistoryQueryDto } from '../case-history-query.dto/case-history-query.dto';

export class CaseQueryDto extends CaseHistoryQueryDto {
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(100)
  case_number?: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(255)
  title?: string;

  @IsOptional()
  @IsEnum(CaseStatus)
  status?: CaseStatus;

  @IsOptional()
  @IsEnum(CasePriority)
  priority?: CasePriority;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  case_type_id?: number;

  @IsOptional()
  @IsEnum(SecurityClassification)
  classification?: SecurityClassification;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  numbering_year?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  sequence_no?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  department_id?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  section_id?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  assignee_id?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  created_by?: number;
}
