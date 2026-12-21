import { AssignmentSource } from '../../user-section-assignment.entity/user-section-assignment.entity';

/**
 * Explicitly allow-listed user projection.
 *
 * Never add password/password_hash/token/secret/internal security flags here.
 * These interfaces are the only shape in which user data leaves this module.
 */
export interface SafeAssignmentUserDto {
  id: number;
  username: string;
  fullName: string;
  email: string | null;
  departmentId: number | null;
  roleCode: string | null;
  /** Safe active-status flag used by Case assignee eligibility UIs. */
  is_active: boolean;
}

export interface SafeAssignmentSectionDto {
  id: number;
  name: string;
  code: string;
  is_active: boolean;
  department: {
    id: number;
    name: string;
    code: string;
  } | null;
}

export interface UserSectionAssignmentResponseDto {
  id: number;
  user_id: number;
  user: SafeAssignmentUserDto | null;
  section_id: number;
  section: SafeAssignmentSectionDto | null;
  start_date: Date;
  end_date: Date | null;
  /** Derived from end_date; active assignments have no end date. */
  is_active: boolean;
  is_responsible_officer: boolean;
  assignment_source: AssignmentSource;
  change_reason: string;
  assignment_request_id: number | null;
  assigned_by: number;
  /** Safe projection of the assigner, never the raw User entity. */
  assigner: SafeAssignmentUserDto | null;
  created_at: Date;
  updated_at: Date;
}

export interface AssignmentPaginationDto {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedAssignmentResponseDto {
  data: UserSectionAssignmentResponseDto[];
  pagination: AssignmentPaginationDto;
}
