import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional } from 'class-validator';

import { UtcQueryDto } from '../../../audit/dto/utc-query.dto/utc-query.dto';
import {
  SecurityEventSeverity,
  SecurityEventType,
  SecurityRuleAction,
} from '../../security-event.enums';

function toBoolean({ value }: { value: unknown }): unknown {
  if (value === 'true' || value === true) {
    return true;
  }
  if (value === 'false' || value === false) {
    return false;
  }
  return value;
}

export class SecurityEventRuleQueryDto extends UtcQueryDto {
  @IsOptional()
  @IsEnum(SecurityRuleAction)
  action?: SecurityRuleAction;

  @IsOptional()
  @IsEnum(SecurityEventType)
  event_type?: SecurityEventType;

  @IsOptional()
  @IsEnum(SecurityEventSeverity)
  severity?: SecurityEventSeverity;

  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  is_active?: boolean;
}
