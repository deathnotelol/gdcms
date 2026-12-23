import {
  toSafeStep6Department,
  toSafeStep6User,
} from '../document-access/step6-shared.mapper';
import { Step6PaginationDto } from '../document-access/dto/step6-shared-response.dto/step6-shared-response.dto';
import { sanitizeInternalResponseMetadata } from '../internal-response-sanitizer.util';

import { AuditLog } from './audit-log.entity/audit-log.entity';
import { AuditLogIntegrityCheck } from './audit-log-integrity-check.entity/audit-log-integrity-check.entity';
import { AuditExportLog } from './audit-export-log.entity/audit-export-log.entity';
import {
  PaginatedAuditExportLogResponseDto,
  PaginatedAuditIntegrityCheckResponseDto,
  SafeAuditExportLogDto,
  SafeAuditIntegrityCheckDto,
  SafeAuditLogDto,
} from './dto/audit-security-response.dto/audit-security-response.dto';

export function toSafeAuditLog(value: AuditLog): SafeAuditLogDto {
  return {
    id: value.id,
    user_id: value.user_id ?? null,
    actor: toSafeStep6User((value as any).user),
    action: value.action,
    entity_type: value.entity_type,
    entity_id: value.entity_id ?? null,
    description: value.description ?? null,
    old_values: sanitizeInternalResponseMetadata(value.old_values ?? null),
    new_values: sanitizeInternalResponseMetadata(value.new_values ?? null),
    ip_address: value.ip_address ?? null,
    user_agent: value.user_agent ?? null,
    created_at: value.created_at,
  };
}

export function toSafeAuditIntegrityCheck(
  value: AuditLogIntegrityCheck,
): SafeAuditIntegrityCheckDto {
  return {
    id: value.id,
    trigger: value.trigger,
    status: value.status,
    from_date: value.from_date ?? null,
    to_date: value.to_date ?? null,
    records_checked: value.records_checked,
    mismatch_count: value.mismatch_count,
    started_at: value.started_at,
    completed_at: value.completed_at,
    actor_user_id: value.actor_user_id ?? null,
    actor: toSafeStep6User((value as any).actor),
    actor_role: value.actor_role ?? null,
    error_message: value.error_message ?? null,
    details: sanitizeInternalResponseMetadata(value.details ?? null),
    created_at: value.created_at,
  };
}

export function toPaginatedAuditIntegrityCheckResponse(
  items: AuditLogIntegrityCheck[],
  pagination: Step6PaginationDto,
): PaginatedAuditIntegrityCheckResponseDto {
  return {
    data: items.map(toSafeAuditIntegrityCheck),
    pagination,
  };
}

export function toSafeAuditExportLog(
  value: AuditExportLog,
): SafeAuditExportLogDto {
  return {
    id: value.id,
    export_number: value.export_number,
    requested_by: value.requested_by,
    requester: toSafeStep6User((value as any).requester),
    actor_role: value.actor_role ?? null,
    department_id: value.department_id ?? null,
    department: toSafeStep6Department((value as any).department),
    format: value.format,
    status: value.status,
    reason: value.reason,
    filters: sanitizeInternalResponseMetadata(value.filters ?? null),
    record_count: value.record_count,
    exported_at: value.exported_at,
    error_message: value.error_message ?? null,
    details: sanitizeInternalResponseMetadata(value.details ?? null),
    created_at: value.created_at,
  };
}

export function toPaginatedAuditExportLogResponse(
  items: AuditExportLog[],
  pagination: Step6PaginationDto,
): PaginatedAuditExportLogResponseDto {
  return {
    data: items.map(toSafeAuditExportLog),
    pagination,
  };
}
