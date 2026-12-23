import { Transform, Type } from 'class-transformer';
import {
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

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateDocumentClassificationRequestDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  document_id: number;

  @Transform(({ value }) => normalizeClassification(value) ?? value)
  @IsEnum(SecurityClassification)
  requested_classification: SecurityClassification;

  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  @Matches(/\S/, { message: 'reason must not be empty.' })
  reason: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
