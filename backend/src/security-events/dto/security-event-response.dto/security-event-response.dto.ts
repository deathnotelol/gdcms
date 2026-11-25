import { Step6PaginationDto } from '../../../document-access/dto/step6-shared-response.dto/step6-shared-response.dto';
import {
  SafeStep6DepartmentDto,
  SafeStep6SectionDto,
  SafeStep6UserDto,
} from '../../../document-access/dto/step6-shared-response.dto/step6-shared-response.dto';
import {
  SecurityEventSeverity,
  SecurityEventStatus,
  SecurityEventType,
} from '../../security-event.enums';

export interface SafeSecurityEventDto {
  id: number;
  event_type: SecurityEventType;
  severity: SecurityEventSeverity;
  status: SecurityEventStatus;
  actor_user_id: number | null;
  actor: SafeStep6UserDto | null;
  actor_username: string | null;
  actor_role: string | null;
  target_type: string | null;
  target_id: number | null;
  department_id: number | null;
  department: SafeStep6DepartmentDto | null;
  section_id: number | null;
  section: SafeStep6SectionDto | null;
  reason: string;
  description: string;
  details: Record<string, any> | null;
  ip_address: string | null;
  user_agent: string | null;
  occurrence_count: number;
  first_seen_at: Date;
  last_seen_at: Date;
  resolved_by: number | null;
  resolver: SafeStep6UserDto | null;
  resolved_at: Date | null;
  resolution_notes: string | null;
  created_by: number | null;
  creator: SafeStep6UserDto | null;
  created_at: Date;
}

export interface PaginatedSecurityEventResponseDto {
  data: SafeSecurityEventDto[];
  pagination: Step6PaginationDto;
}

export interface SecurityEventRuleEvaluationDto {
  rule_id: number;
  code: string;
  action: string;
  severity: SecurityEventSeverity;
  matched_count: number;
  threshold_count: number;
  window_minutes: number;
  triggered: boolean;
  security_event_id: number | null;
}
