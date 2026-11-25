import { AssistantSecretaryMappingSource } from '../../assistant-secretary-mapping.entity/assistant-secretary-mapping.entity';

/**
 * Explicitly allow-listed user projection.
 *
 * Never add password/password_hash/token/secret/internal security flags here.
 * These interfaces are the only shape in which user data leaves this module.
 */
export interface SafeMappingUserDto {
  id: number;
  username: string;
  fullName: string;
  email: string | null;
  departmentId: number | null;
  roleCode: string | null;
}

export interface SafeMappingDepartmentDto {
  id: number;
  name: string;
  code: string;
  unitType: 'department' | 'office';
  isActive: boolean;
}

export interface AssistantSecretaryMappingResponseDto {
  id: number;
  user_id: number;
  user: SafeMappingUserDto | null;
  department_id: number;
  department: SafeMappingDepartmentDto | null;
  start_date: Date;
  end_date: Date | null;
  /** Derived from end_date; active mappings have no end date. */
  is_active: boolean;
  mapping_source: AssistantSecretaryMappingSource;
  change_reason: string;
  notes: string | null;
  assignment_request_id: number | null;
  assigned_by: number;
  /** Safe projection of the actor, never the raw User entity. */
  assigner: SafeMappingUserDto | null;
  created_at: Date;
  updated_at: Date;
}

export interface MappingPaginationDto {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedMappingResponseDto {
  data: AssistantSecretaryMappingResponseDto[];
  pagination: MappingPaginationDto;
}
