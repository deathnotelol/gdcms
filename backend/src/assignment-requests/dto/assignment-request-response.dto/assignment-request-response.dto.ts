import {
  AssignmentRequestAction,
  AssignmentRequestStatus,
  AssignmentRequestType,
} from '../../assignment-request.enums';

/**
 * Allow-listed user projection. Never expose password/password_hash/tokens or
 * internal security flags through request responses or status history.
 */
export interface SafeAssignmentRequestUserDto {
  id: number;
  username: string;
  fullName: string;
  email: string | null;
  departmentId: number | null;
  roleCode: string | null;
}

export interface SafeAssignmentRequestDepartmentDto {
  id: number;
  name: string;
  code: string;
  unitType: 'department' | 'office';
  isActive: boolean;
}

export interface SafeAssignmentRequestSectionDto {
  id: number;
  department_id: number;
  name: string;
  code: string;
  is_active: boolean;
}

export interface SafeAssignmentRequestStatusHistoryDto {
  id: number;
  request_id: number;
  from_status: AssignmentRequestStatus | null;
  to_status: AssignmentRequestStatus;
  actor_id: number;
  actor: SafeAssignmentRequestUserDto | null;
  reason: string | null;
  notes: string | null;
  created_at: Date;
}

export interface AssignmentRequestResponseDto {
  id: number;
  request_type: AssignmentRequestType;
  action: AssignmentRequestAction;
  status: AssignmentRequestStatus;
  user_id: number | null;
  user: SafeAssignmentRequestUserDto | null;
  external_officer_full_name: string | null;
  external_officer_email: string | null;
  external_officer_username: string | null;
  source_department_id: number | null;
  source_department: SafeAssignmentRequestDepartmentDto | null;
  target_department_id: number | null;
  target_department: SafeAssignmentRequestDepartmentDto | null;
  source_section_id: number | null;
  source_section: SafeAssignmentRequestSectionDto | null;
  target_section_id: number | null;
  target_section: SafeAssignmentRequestSectionDto | null;
  assignment_id: number | null;
  mapping_id: number | null;
  is_responsible_officer: boolean | null;
  reason: string;
  notes: string | null;
  // approval_evidence is intentionally excluded from generic responses.
  // It is only returned by the dedicated evidence detail endpoint via
  // AssignmentRequestDetailedResponseDto.
  evidence_verified_by: number | null;
  evidenceVerifier: SafeAssignmentRequestUserDto | null;
  evidence_verified_at: Date | null;
  decision_reason: string | null;
  decision_notes: string | null;
  requested_by: number;
  requester: SafeAssignmentRequestUserDto | null;
  requested_at: Date;
  reviewed_by: number | null;
  reviewer: SafeAssignmentRequestUserDto | null;
  reviewed_at: Date | null;
  cancelled_by: number | null;
  cancelledBy: SafeAssignmentRequestUserDto | null;
  cancelled_at: Date | null;
  applied_by: number | null;
  appliedBy: SafeAssignmentRequestUserDto | null;
  applied_at: Date | null;
  applied_record_id: number | null;
  last_actor_id: number | null;
  lastActor: SafeAssignmentRequestUserDto | null;
  status_history: SafeAssignmentRequestStatusHistoryDto[];
  created_at: Date;
  updated_at: Date;
}

export interface AssignmentRequestPaginationDto {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedAssignmentRequestResponseDto {
  data: AssignmentRequestResponseDto[];
  pagination: AssignmentRequestPaginationDto;
}
