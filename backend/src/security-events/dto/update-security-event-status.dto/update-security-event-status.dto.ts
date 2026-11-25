import {
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

import { SecurityEventStatus } from '../../security-event.enums';

export class UpdateSecurityEventStatusDto {
  @IsEnum(SecurityEventStatus)
  status: SecurityEventStatus;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
