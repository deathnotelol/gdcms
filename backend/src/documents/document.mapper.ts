import { Step6PaginationDto } from '../document-access/dto/step6-shared-response.dto/step6-shared-response.dto';
import {
  toSafeStep6CaseFileSummary,
  toSafeStep6CaseSummary,
  toSafeStep6Department,
  toSafeStep6Section,
  toSafeStep6User,
} from '../document-access/step6-shared.mapper';

import { OcrStatus } from './document.enums';
import { Document } from './document.entity/document.entity';
import { DocumentVersion } from './document.entity/document-version.entity/document-version.entity';
import {
  DocumentResponseDto,
  DocumentVersionResponseDto,
  PaginatedDocumentResponseDto,
  PaginatedDocumentVersionResponseDto,
} from './dto/document-response.dto/document-response.dto';

export function toDocumentVersionResponse(
  value: DocumentVersion,
): DocumentVersionResponseDto {
  return {
    id: value.id,
    document_id: value.document_id,
    version_number: value.version_number,
    classification: value.classification,
    storage_provider: value.storage_provider,
    mime_type: value.mime_type,
    file_size: value.file_size,
    original_filename: value.original_filename,
    reason: value.reason,
    notes: value.notes ?? null,
    ocr_status: value.ocr_status ?? OcrStatus.NOT_REQUIRED,
    ocr_extracted_text: value.ocr_extracted_text ?? null,
    ocr_completed_at: value.ocr_completed_at ?? null,
    ocr_error: value.ocr_error ?? null,
    is_source_of_truth: value.is_source_of_truth ?? true,
    uploaded_by: value.uploaded_by,
    uploader: toSafeStep6User((value as any).uploader),
    created_at: value.created_at,
  };
}

export function toDocumentResponse(
  value: Document,
  versions: DocumentVersion[] = [],
): DocumentResponseDto {
  return {
    id: value.id,
    document_number: value.document_number,
    title: value.title,
    description: value.description ?? null,
    classification: value.classification,
    status: value.status,
    incoming_letter_id: value.incoming_letter_id ?? null,
    case_id: value.case_id ?? null,
    case: toSafeStep6CaseSummary((value as any).case),
    case_file_id: value.case_file_id ?? null,
    case_file: toSafeStep6CaseFileSummary((value as any).caseFile),
    department_id: value.department_id,
    department: toSafeStep6Department((value as any).department),
    section_id: value.section_id ?? null,
    section: toSafeStep6Section((value as any).section),
    current_version_id: value.current_version_id ?? null,
    current_version: (value as any).currentVersion
      ? toDocumentVersionResponse((value as any).currentVersion)
      : null,
    created_by: value.created_by,
    creator: toSafeStep6User((value as any).creator),
    last_actor_id: value.last_actor_id ?? null,
    last_actor: toSafeStep6User((value as any).lastActor),
    archived_by: value.archived_by ?? null,
    archiver: toSafeStep6User((value as any).archiver),
    archived_at: value.archived_at ?? null,
    versions: versions.map(toDocumentVersionResponse),
    created_at: value.created_at,
    updated_at: value.updated_at,
  };
}

export function toPaginatedDocumentResponse(
  data: Document[],
  pagination: Step6PaginationDto,
): PaginatedDocumentResponseDto {
  return {
    data: data.map((value) => toDocumentResponse(value)),
    pagination,
  };
}

export function toPaginatedDocumentVersionResponse(
  data: DocumentVersion[],
  pagination: Step6PaginationDto,
): PaginatedDocumentVersionResponseDto {
  return {
    data: data.map(toDocumentVersionResponse),
    pagination,
  };
}
