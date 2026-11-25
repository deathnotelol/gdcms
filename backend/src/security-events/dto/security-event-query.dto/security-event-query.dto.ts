import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';

import { UtcQueryDto } from '../../../audit/dto/utc-query.dto/utc-query.dto';
import {
  SecurityEventSeverity,
  SecurityEventStatus,
  SecurityEventType,
} from '../../security-event.enums';

export class SecurityEventQueryDto extends UtcQueryDto {
  @IsOptional()
  @IsEnum(SecurityEventType)
  event_type?: SecurityEventType;

  @IsOptional()
  @IsEnum(SecurityEventSeverity)
  severity?: SecurityEventSeverity;

  @IsOptional()
  @IsEnum(SecurityEventStatus)
  status?: SecurityEventStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  actor_user_id?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  department_id?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  target_id?: number;
}
