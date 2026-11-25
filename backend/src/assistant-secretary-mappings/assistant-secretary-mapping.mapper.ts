import { AssistantSecretaryMapping } from './assistant-secretary-mapping.entity/assistant-secretary-mapping.entity';
import {
  AssistantSecretaryMappingResponseDto,
  PaginatedMappingResponseDto,
  SafeMappingUserDto,
} from './dto/mapping-response.dto/mapping-response.dto';

/**
 * Maps a User to a fixed, non-sensitive projection.
 *
 * Even if a query accidentally loads extra User columns, only the fields
 * listed here can reach an API response.
 */
export function toSafeMappingUser(user: any): SafeMappingUserDto | null {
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
 * Maps a mapping (with relations loaded by buildHistoryQuery) to the
 * public response shape.
 */
export function toMappingResponse(
  mapping: AssistantSecretaryMapping,
): AssistantSecretaryMappingResponseDto {
  const department = mapping.department;

  return {
    id: mapping.id,
    user_id: mapping.user_id,
    user: toSafeMappingUser(mapping.user),
    department_id: mapping.department_id,
    department: department
      ? {
          id: department.id,
          name: department.name,
          code: department.code,
          unitType: department.unitType,
          isActive: department.isActive,
        }
      : null,
    start_date: mapping.start_date,
    end_date: mapping.end_date ?? null,
    is_active: mapping.end_date == null,
    mapping_source: mapping.mapping_source,
    change_reason: mapping.change_reason,
    notes: mapping.notes ?? null,
    assignment_request_id: mapping.assignment_request_id ?? null,
    assigned_by: mapping.assigned_by,
    assigner: toSafeMappingUser(mapping.assigner),
    created_at: mapping.created_at,
    updated_at: mapping.updated_at,
  };
}

export function toPaginatedMappingResponse(
  data: AssistantSecretaryMapping[],
  pagination: PaginatedMappingResponseDto['pagination'],
): PaginatedMappingResponseDto {
  return {
    data: data.map(toMappingResponse),
    pagination,
  };
}
