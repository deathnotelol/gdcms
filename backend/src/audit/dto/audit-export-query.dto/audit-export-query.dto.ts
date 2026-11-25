import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';

import { UtcQueryDto } from '../utc-query.dto/utc-query.dto';
import {
  AuditExportFormat,
  AuditExportStatus,
} from '../../audit-security.enums';

export class AuditExportQueryDto extends UtcQueryDto {
  @IsOptional()
  @IsEnum(AuditExportFormat)
  format?: AuditExportFormat;

  @IsOptional()
  @IsEnum(AuditExportStatus)
  status?: AuditExportStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  requested_by?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  department_id?: number;
}
