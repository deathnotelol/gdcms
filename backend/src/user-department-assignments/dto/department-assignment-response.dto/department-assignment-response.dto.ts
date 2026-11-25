import { DepartmentAssignmentSource } from '../../user-department-assignment.entity/user-department-assignment.entity';

/**
 * Explicitly allow-listed user projection.
 *
 * Never add password/password_hash/token/secret/internal security flags here.
 * These interfaces are the only shape in which user data leaves this module.
 */
export interface SafeDepartmentAssignmentUserDto {
  id: number;
  username: string;
  fullName: string;
  email: string | null;
  departmentId: number | null;
  roleCode: string | null;
}

export interface SafeDepartmentDto {
  id: number;
  name: string;
  code: string;
  unitType: 'department' | 'office';
  isActive: boolean;
}

export interface UserDepartmentAssignmentResponseDto {
  id: number;
  user_id: number;
  user: SafeDepartmentAssignmentUserDto | null;
  department_id: number;
  department: SafeDepartmentDto | null;
  start_date: Date;
  end_date: Date | null;
  /** Derived from end_date; active assignments have no end date. */
  is_active: boolean;
  assignment_source: DepartmentAssignmentSource;
  change_reason: string;
  assignment_request_id: number | null;
  assigned_by: number;
  /** Safe projection of the assigner, never the raw User entity. */
  assigner: SafeDepartmentAssignmentUserDto | null;
  created_at: Date;
  updated_at: Date;
}

export interface DepartmentAssignmentPaginationDto {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedDepartmentAssignmentResponseDto {
  data: UserDepartmentAssignmentResponseDto[];
  pagination: DepartmentAssignmentPaginationDto;
}
