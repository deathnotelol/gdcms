import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

import { SecurityClassification } from '../../../security-classification.enum';
import { normalizeClassification } from '../../../security-classification.rules';
import { CasePriority } from '../../case-management.enums';

export class CreateCaseDto {
  @IsInt()
  @Min(1)
  case_type_id: number;

  @IsOptional()
  @Transform(({ value }) => normalizeClassification(value) ?? value)
  @IsEnum(SecurityClassification)
  classification?: SecurityClassification;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  @Matches(/\S/, { message: 'title must not be empty.' })
  title: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsEnum(CasePriority)
  priority?: CasePriority;

  @IsOptional()
  @IsInt()
  @Min(1)
  department_id?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  section_id?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  assignee_id?: number;

  @IsOptional()
  @IsDateString()
  due_date?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(2000)
  due_date_notes?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
