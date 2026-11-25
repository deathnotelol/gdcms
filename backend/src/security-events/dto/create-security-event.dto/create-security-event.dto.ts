import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsISO8601,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

import {
  SecurityEventSeverity,
  SecurityEventType,
} from '../../security-event.enums';

export class CreateSecurityEventDto {
  @IsEnum(SecurityEventType)
  event_type: SecurityEventType;

  @IsEnum(SecurityEventSeverity)
  severity: SecurityEventSeverity;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;

  @IsString()
  @MinLength(3)
  @MaxLength(5000)
  description: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  target_type?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  target_id?: number;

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
  @IsObject()
  details?: Record<string, any>;

  @IsOptional()
  @IsISO8601({ strict: true })
  occurred_at?: string;

  @IsOptional()
  @IsString()
  @MaxLength(45)
  ip_address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  user_agent?: string;
}
