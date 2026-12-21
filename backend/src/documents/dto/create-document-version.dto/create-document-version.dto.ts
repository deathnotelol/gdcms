import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

import { SecurityClassification } from '../../../security-classification.enum';
import { normalizeClassification } from '../../../security-classification.rules';
import { OcrStatus, StorageProvider } from '../../document.enums';
import { STORAGE_KEY_COLUMN_LENGTH } from '../../storage-key-hash.util';

export class CreateDocumentVersionDto {
  @IsOptional()
  @Transform(({ value }) => normalizeClassification(value) ?? value)
  @IsEnum(SecurityClassification)
  classification?: SecurityClassification;

  @IsEnum(StorageProvider)
  storage_provider: StorageProvider;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(255)
  storage_bucket?: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  @Matches(/\S/, { message: 'storage_path must not be empty.' })
  storage_path: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(STORAGE_KEY_COLUMN_LENGTH)
  @Matches(/\S/, { message: 'storage_key must not be empty.' })
  storage_key: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  @Matches(/\S/, { message: 'mime_type must not be empty.' })
  mime_type: string;

  @IsString()
  @Matches(/^\d+$/, { message: 'file_size must be a non-negative integer.' })
  @MaxLength(20)
  file_size: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.toLowerCase().trim() : value,
  )
  @IsString()
  @Matches(/^[a-f0-9]{64}$/, {
    message: 'sha256_checksum must be a 64-character hexadecimal SHA-256 hash.',
  })
  sha256_checksum: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  @Matches(/\S/, { message: 'original_filename must not be empty.' })
  original_filename: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(1)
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

  @IsOptional()
  @IsEnum(OcrStatus)
  ocr_status?: OcrStatus;
}
