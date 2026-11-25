import {
  SafeStep6DepartmentDto,
  SafeStep6UserDto,
  Step6PaginationDto,
} from '../../../document-access/dto/step6-shared-response.dto/step6-shared-response.dto';
import {
  AuditExportFormat,
  AuditExportStatus,
  AuditIntegrityStatus,
  AuditIntegrityTrigger,
} from '../../audit-security.enums';

export interface SafeAuditLogDto {
  id: number;
  user_id: number | null;
  action: string;
  entity_type: string;
  entity_id: number | null;
  description: string | null;
  old_values: Record<string, any> | null;
  new_values: Record<string, any> | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: Date;
}

export interface SafeAuditIntegrityCheckDto {
  id: number;
  trigger: AuditIntegrityTrigger;
  status: AuditIntegrityStatus;
  from_date: string | null;
  to_date: string | null;
  records_checked: number;
  mismatch_count: number;
  expected_hash: string | null;
  actual_hash: string;
  started_at: Date;
  completed_at: Date;
  actor_user_id: number | null;
  actor: SafeStep6UserDto | null;
  actor_role: string | null;
  error_message: string | null;
  details: Record<string, any> | null;
  created_at: Date;
}

export interface PaginatedAuditIntegrityCheckResponseDto {
  data: SafeAuditIntegrityCheckDto[];
  pagination: Step6PaginationDto;
}

export interface SafeAuditExportLogDto {
  id: number;
  export_number: string;
  requested_by: number;
  requester: SafeStep6UserDto | null;
  actor_role: string | null;
  department_id: number | null;
  department: SafeStep6DepartmentDto | null;
  format: AuditExportFormat;
  status: AuditExportStatus;
  reason: string;
  filters: Record<string, any> | null;
  record_count: number;
  checksum: string;
  exported_at: Date;
  error_message: string | null;
  details: Record<string, any> | null;
  created_at: Date;
}

export interface PaginatedAuditExportLogResponseDto {
  data: SafeAuditExportLogDto[];
  pagination: Step6PaginationDto;
}

export interface AuditExportResponseDto {
  log: SafeAuditExportLogDto;
  records: SafeAuditLogDto[];
  checksum: string;
  content?: string;
}
