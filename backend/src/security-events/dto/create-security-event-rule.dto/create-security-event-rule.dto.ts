import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

import {
  SecurityEventSeverity,
  SecurityEventType,
  SecurityRuleAction,
} from '../../security-event.enums';

export class CreateSecurityEventRuleDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  code: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsEnum(SecurityEventType)
  event_type: SecurityEventType;

  @IsEnum(SecurityEventSeverity)
  severity: SecurityEventSeverity;

  @IsEnum(SecurityRuleAction)
  action: SecurityRuleAction;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  threshold_count: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10080)
  window_minutes: number;

  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @IsOptional()
  @IsObject()
  conditions?: Record<string, any>;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}
