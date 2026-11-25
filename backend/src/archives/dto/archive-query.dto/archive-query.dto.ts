import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';

import { SecurityClassification } from '../../../security-classification.enum';
import { ArchiveSourceType, ArchiveStatus } from '../../archive.enums';
import { ArchiveHistoryQueryDto } from '../archive-history-query.dto/archive-history-query.dto';

export class ArchiveQueryDto extends ArchiveHistoryQueryDto {
  @IsOptional()
  @IsEnum(ArchiveStatus)
  status?: ArchiveStatus;

  @IsOptional()
  @IsEnum(ArchiveSourceType)
  source_type?: ArchiveSourceType;

  @IsOptional()
  @IsEnum(SecurityClassification)
  classification?: SecurityClassification;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  source_id?: number;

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
  archived_by?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  source_created_by?: number;
}
