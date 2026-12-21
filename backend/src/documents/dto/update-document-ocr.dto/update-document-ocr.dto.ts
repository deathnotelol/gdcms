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

import { OcrStatus } from '../../document.enums';

/** OCR metadata is additive only; it never replaces the immutable version. */
export class UpdateDocumentOcrDto {
  @IsEnum(OcrStatus)
  ocr_status: OcrStatus;

  @IsOptional()
  @IsString()
  @MaxLength(1000000)
  ocr_extracted_text?: string;

  @IsOptional()
  @IsDateString()
  ocr_completed_at?: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(4000)
  ocr_error?: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  @Matches(/\S/, { message: 'reason must not be empty.' })
  reason: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
