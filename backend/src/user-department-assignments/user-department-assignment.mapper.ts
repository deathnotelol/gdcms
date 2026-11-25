import { UserDepartmentAssignment } from './user-department-assignment.entity/user-department-assignment.entity';
import {
  PaginatedDepartmentAssignmentResponseDto,
  SafeDepartmentAssignmentUserDto,
  UserDepartmentAssignmentResponseDto,
} from './dto/department-assignment-response.dto/department-assignment-response.dto';

/**
 * Maps a User to a fixed, non-sensitive projection.
 *
 * Even if a query accidentally loads extra User columns, only the fields
 * listed here can reach an API response.
 */
export function toSafeDepartmentAssignmentUser(
  user: any,
): SafeDepartmentAssignmentUserDto | null {
  if (!user) {
    return null;
  }

  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    email: user.email ?? null,
    departmentId: user.departmentId ?? null,
    roleCode: user.role?.code ?? null,
  };
}

/**
 * Maps an assignment (with relations loaded by buildHistoryQuery) to the
 * public response shape.
 */
export function toDepartmentAssignmentResponse(
  assignment: UserDepartmentAssignment,
): UserDepartmentAssignmentResponseDto {
  const department = assignment.department;

  return {
    id: assignment.id,
    user_id: assignment.user_id,
    user: toSafeDepartmentAssignmentUser(assignment.user),
    department_id: assignment.department_id,
    department: department
      ? {
          id: department.id,
          name: department.name,
          code: department.code,
          unitType: department.unitType,
          isActive: department.isActive,
        }
      : null,
    start_date: assignment.start_date,
    end_date: assignment.end_date ?? null,
    is_active: assignment.end_date == null,
    assignment_source: assignment.assignment_source,
    change_reason: assignment.change_reason,
    assignment_request_id: assignment.assignment_request_id ?? null,
    assigned_by: assignment.assigned_by,
    assigner: toSafeDepartmentAssignmentUser(assignment.assigner),
    created_at: assignment.created_at,
    updated_at: assignment.updated_at,
  };
}

export function toPaginatedDepartmentAssignmentResponse(
  data: UserDepartmentAssignment[],
  pagination: PaginatedDepartmentAssignmentResponseDto['pagination'],
): PaginatedDepartmentAssignmentResponseDto {
  return {
    data: data.map(toDepartmentAssignmentResponse),
    pagination,
  };
}
