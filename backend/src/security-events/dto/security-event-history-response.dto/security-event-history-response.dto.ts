import { Step6PaginationDto } from '../../../document-access/dto/step6-shared-response.dto/step6-shared-response.dto';
import { SafeStep6UserDto } from '../../../document-access/dto/step6-shared-response.dto/step6-shared-response.dto';
import {
  SecurityEventSeverity,
  SecurityEventStatus,
  SecurityEventType,
  SecurityRuleAction,
} from '../../security-event.enums';

export interface SafeSecurityEventOccurrenceDto {
  id: number;
  event_id: number;
  occurred_at: Date;
  reason: string | null;
  description: string | null;
  details: Record<string, any> | null;
  ip_address: string | null;
  user_agent: string | null;
  source: string;
  recorded_by: number | null;
  recorder: SafeStep6UserDto | null;
  created_at: Date;
}

export interface PaginatedSecurityEventOccurrenceResponseDto {
  data: SafeSecurityEventOccurrenceDto[];
  pagination: Step6PaginationDto;
}

export interface SafeSecurityEventTransitionDto {
  id: number;
  event_id: number;
  from_status: SecurityEventStatus | null;
  to_status: SecurityEventStatus;
  actor_user_id: number | null;
  actor: SafeStep6UserDto | null;
  actor_role: string | null;
  reason: string;
  notes: string | null;
  change_type: string;
  created_at: Date;
}

export interface PaginatedSecurityEventTransitionResponseDto {
  data: SafeSecurityEventTransitionDto[];
  pagination: Step6PaginationDto;
}

export interface SafeSecurityEventRuleVersionDto {
  id: number;
  rule_id: number;
  version: number;
  previous_version_id: number | null;
  name: string;
  description: string | null;
  event_type: SecurityEventType;
  severity: SecurityEventSeverity;
  action: SecurityRuleAction;
  threshold_count: number;
  window_minutes: number;
  is_active: boolean;
  conditions: Record<string, any> | null;
  change_reason: string;
  created_by: number;
  creator: SafeStep6UserDto | null;
  created_at: Date;
}

export interface PaginatedSecurityEventRuleVersionResponseDto {
  data: SafeSecurityEventRuleVersionDto[];
  pagination: Step6PaginationDto;
}
