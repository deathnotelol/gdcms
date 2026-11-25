import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

import { SecurityClassification } from '../../../security-classification.enum';
import { normalizeClassification } from '../../../security-classification.rules';
import { CaseFileCategory } from '../../case-management.enums';

export class UpdateCaseFileDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  @Matches(/\S/, { message: 'file_name must not be empty.' })
  file_name?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsEnum(CaseFileCategory)
  category?: CaseFileCategory;

  @IsOptional()
  @IsDateString()
  due_date?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(2000)
  due_date_notes?: string;

  @IsOptional()
  @Transform(({ value }) => normalizeClassification(value) ?? value)
  @IsEnum(SecurityClassification)
  classification?: SecurityClassification;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
