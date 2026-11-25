import { Step6PaginationDto } from '../../../document-access/dto/step6-shared-response.dto/step6-shared-response.dto';
import { SafeStep6UserDto } from '../../../document-access/dto/step6-shared-response.dto/step6-shared-response.dto';
import {
  SecurityEventSeverity,
  SecurityEventType,
  SecurityRuleAction,
} from '../../security-event.enums';

export interface SafeSecurityEventRuleDto {
  id: number;
  code: string;
  name: string;
  description: string | null;
  event_type: SecurityEventType;
  severity: SecurityEventSeverity;
  action: SecurityRuleAction;
  threshold_count: number;
  window_minutes: number;
  is_active: boolean;
  conditions: Record<string, any> | null;
  trigger_count: number;
  last_triggered_at: Date | null;
  created_by: number;
  creator: SafeStep6UserDto | null;
  updated_by: number | null;
  updater: SafeStep6UserDto | null;
  created_at: Date;
  updated_at: Date;
}

export interface PaginatedSecurityEventRuleResponseDto {
  data: SafeSecurityEventRuleDto[];
  pagination: Step6PaginationDto;
}
