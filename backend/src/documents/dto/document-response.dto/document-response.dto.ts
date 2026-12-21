import { SecurityClassification } from '../../../security-classification.enum';
import { Step6PaginationDto } from '../../../document-access/dto/step6-shared-response.dto/step6-shared-response.dto';
import {
  SafeStep6CaseFileSummaryDto,
  SafeStep6CaseSummaryDto,
  SafeStep6DepartmentDto,
  SafeStep6SectionDto,
  SafeStep6UserDto,
} from '../../../document-access/dto/step6-shared-response.dto/step6-shared-response.dto';
import {
  DocumentStatus,
  OcrStatus,
  StorageProvider,
} from '../../document.enums';

export interface DocumentVersionResponseDto {
  id: number;
  document_id: number;
  version_number: number;
  classification: SecurityClassification;
  storage_provider: StorageProvider;
  mime_type: string;
  file_size: string;
  original_filename: string;
  reason: string;
  notes: string | null;
  ocr_status: OcrStatus;
  ocr_extracted_text: string | null;
  ocr_completed_at: Date | null;
  ocr_error: string | null;
  is_source_of_truth: boolean;
  uploaded_by: number;
  uploader: SafeStep6UserDto | null;
  created_at: Date;
}

export interface DocumentResponseDto {
  id: number;
  document_number: string;
  title: string;
  description: string | null;
  classification: SecurityClassification;
  status: DocumentStatus;
  incoming_letter_id: number | null;
  case_id: number | null;
  case: SafeStep6CaseSummaryDto | null;
  case_file_id: number | null;
  case_file: SafeStep6CaseFileSummaryDto | null;
  department_id: number;
  department: SafeStep6DepartmentDto | null;
  section_id: number | null;
  section: SafeStep6SectionDto | null;
  current_version_id: number | null;
  current_version: DocumentVersionResponseDto | null;
  created_by: number;
  creator: SafeStep6UserDto | null;
  last_actor_id: number | null;
  last_actor: SafeStep6UserDto | null;
  archived_by: number | null;
  archiver: SafeStep6UserDto | null;
  archived_at: Date | null;
  versions: DocumentVersionResponseDto[];
  created_at: Date;
  updated_at: Date;
}

/** Safe metadata-only receipt returned by the Documents download endpoints. */
export interface DocumentDownloadReceiptDto {
  document_id: number;
  document_number: string;
  title: string;
  version_id: number;
  version_number: number;
  classification: SecurityClassification;
  mime_type: string;
  file_size: string;
  original_filename: string;
  reason: string;
  downloaded_at: Date;
}

/**
 * Legacy shape kept only so other modules still compile. New document
 * downloads return DocumentDownloadReceiptDto; storage coordinates are never
 * part of either shape.
 */
export interface DocumentDownloadResponseDto {
  document_id: number;
  version_id: number;
  version_number: number;
  classification: SecurityClassification;
  mime_type: string;
  file_size: string;
  original_filename: string;
  downloaded_at: Date;
  storage_provider?: StorageProvider;
  downloaded_by?: number;
  document_number?: string;
  title?: string;
  reason?: string;
}

export interface PaginatedDocumentResponseDto {
  data: DocumentResponseDto[];
  pagination: Step6PaginationDto;
}

export interface PaginatedDocumentVersionResponseDto {
  data: DocumentVersionResponseDto[];
  pagination: Step6PaginationDto;
}
