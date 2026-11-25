import {
  toSafeStep6Department,
  toSafeStep6Section,
  toSafeStep6User,
} from '../document-access/step6-shared.mapper';
import { Step6PaginationDto } from '../document-access/dto/step6-shared-response.dto/step6-shared-response.dto';
import { DocumentDownloadResponseDto } from '../documents/dto/document-response.dto/document-response.dto';
import { Archive } from './archive.entity/archive.entity';
import { ArchiveHistory } from './archive.entity/archive-history.entity/archive-history.entity';
import {
  ArchiveHistoryResponseDto,
  ArchiveResponseDto,
  PaginatedArchiveHistoryResponseDto,
  PaginatedArchiveResponseDto,
} from './dto/archive-response.dto/archive-response.dto';

export function toArchiveHistoryResponse(
  value: ArchiveHistory,
): ArchiveHistoryResponseDto {
  return {
    id: value.id,
    action: value.action,
    from_status: value.from_status ?? null,
    to_status: value.to_status ?? null,
    actor_id: value.actor_id,
    actor: toSafeStep6User((value as any).actor),
    reason: value.reason,
    notes: value.notes ?? null,
    created_at: value.created_at,
  };
}

export function toArchiveResponse(
  value: Archive,
  history: ArchiveHistory[] = [],
  documentDownload: DocumentDownloadResponseDto | null = null,
): ArchiveResponseDto {
  return {
    id: value.id,
    archive_number: value.archive_number,
    source_type: value.source_type,
    source_id: value.source_id,
    title: value.title,
    classification: value.classification,
    status: value.status,
    department_id: value.department_id,
    department: toSafeStep6Department((value as any).department),
    section_id: value.section_id ?? null,
    section: toSafeStep6Section((value as any).section),
    source_created_by: value.source_created_by,
    reason: value.reason,
    notes: value.notes ?? null,
    retention_policy: value.retention_policy,
    retention_until: value.retention_until ?? null,
    previous_status: value.previous_status ?? null,
    source_snapshot: value.source_snapshot ?? null,
    archived_by: value.archived_by,
    archiver: toSafeStep6User((value as any).archiver),
    archived_at: value.archived_at,
    restored_by: value.restored_by ?? null,
    restorer: toSafeStep6User((value as any).restorer),
    restored_at: value.restored_at ?? null,
    last_actor_id: value.last_actor_id ?? null,
    last_actor: toSafeStep6User((value as any).lastActor),
    history: history.map(toArchiveHistoryResponse),
    document_download: documentDownload,
    created_at: value.created_at,
    updated_at: value.updated_at,
  };
}

export function toPaginatedArchiveResponse(
  items: Archive[],
  pagination: Step6PaginationDto,
): PaginatedArchiveResponseDto {
  return {
    data: items.map((item) => toArchiveResponse(item)),
    pagination,
  };
}

export function toPaginatedArchiveHistoryResponse(
  items: ArchiveHistory[],
  pagination: Step6PaginationDto,
): PaginatedArchiveHistoryResponseDto {
  return {
    data: items.map(toArchiveHistoryResponse),
    pagination,
  };
}
