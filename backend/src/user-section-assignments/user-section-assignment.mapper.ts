import { UserSectionAssignment } from './user-section-assignment.entity/user-section-assignment.entity';
import {
  PaginatedAssignmentResponseDto,
  SafeAssignmentUserDto,
  UserSectionAssignmentResponseDto,
} from './dto/assignment-response.dto/assignment-response.dto';

/**
 * Maps a User to a fixed, non-sensitive projection.
 *
 * Even if a query accidentally loads extra User columns, only the fields
 * listed here can reach an API response.
 */
export function toSafeAssignmentUser(user: any): SafeAssignmentUserDto | null {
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
    is_active: user.isActive ?? user.is_active ?? false,
  };
}

/**
 * Maps an assignment (with the relations loaded by buildHistoryQuery) to the
 * public response shape.
 */
export function toAssignmentResponse(
  assignment: UserSectionAssignment,
): UserSectionAssignmentResponseDto {
  const section = assignment.section;
  const department = section?.department;

  return {
    id: assignment.id,
    user_id: assignment.user_id,
    user: toSafeAssignmentUser(assignment.user),
    section_id: assignment.section_id,
    section: section
      ? {
          id: section.id,
          name: section.name,
          code: section.code,
          is_active: section.is_active,
          department: department
            ? {
                id: department.id,
                name: department.name,
                code: department.code,
              }
            : null,
        }
      : null,
    start_date: assignment.start_date,
    end_date: assignment.end_date ?? null,
    is_active: assignment.end_date == null,
    is_responsible_officer: assignment.is_responsible_officer,
    assignment_source: assignment.assignment_source,
    change_reason: assignment.change_reason,
    assignment_request_id: assignment.assignment_request_id ?? null,
    assigned_by: assignment.assigned_by,
    assigner: toSafeAssignmentUser(assignment.assigner),
    created_at: assignment.created_at,
    updated_at: assignment.updated_at,
  };
}

export function toPaginatedAssignmentResponse(
  data: UserSectionAssignment[],
  pagination: PaginatedAssignmentResponseDto['pagination'],
): PaginatedAssignmentResponseDto {
  return {
    data: data.map(toAssignmentResponse),
    pagination,
  };
}
