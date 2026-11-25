import { IsEnum, IsOptional } from 'class-validator';

import { UtcQueryDto } from '../utc-query.dto/utc-query.dto';
import {
  AuditIntegrityStatus,
  AuditIntegrityTrigger,
} from '../../audit-security.enums';

export class AuditIntegrityQueryDto extends UtcQueryDto {
  @IsOptional()
  @IsEnum(AuditIntegrityStatus)
  status?: AuditIntegrityStatus;

  @IsOptional()
  @IsEnum(AuditIntegrityTrigger)
  trigger?: AuditIntegrityTrigger;
}
