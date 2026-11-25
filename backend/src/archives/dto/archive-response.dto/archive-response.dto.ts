import { SecurityClassification } from '../../../security-classification.enum';
import {
  SafeStep6DepartmentDto,
  SafeStep6SectionDto,
  SafeStep6UserDto,
  Step6PaginationDto,
} from '../../../document-access/dto/step6-shared-response.dto/step6-shared-response.dto';
import { DocumentDownloadResponseDto } from '../../../documents/dto/document-response.dto/document-response.dto';
import {
  ArchiveAction,
  ArchiveSourceType,
  ArchiveStatus,
  RetentionPolicy,
} from '../../archive.enums';
import { SubmissionStatus } from '../../../submissions/submission.enums';

export interface ArchiveHistoryResponseDto {
  id: number;
  action: ArchiveAction;
  from_status: ArchiveStatus | null;
  to_status: ArchiveStatus | null;
  actor_id: number;
  actor: SafeStep6UserDto | null;
  reason: string;
  notes: string | null;
  created_at: Date;
}

export interface ArchiveResponseDto {
  id: number;
  archive_number: string;
  source_type: ArchiveSourceType;
  source_id: number;
  title: string;
  classification: SecurityClassification;
  status: ArchiveStatus;
  department_id: number;
  department: SafeStep6DepartmentDto | null;
  section_id: number | null;
  section: SafeStep6SectionDto | null;
  source_created_by: number;
  reason: string;
  notes: string | null;
  retention_policy: RetentionPolicy;
  retention_until: Date | null;
  previous_status: SubmissionStatus | null;
  source_snapshot: Record<string, any> | null;
  archived_by: number;
  archiver: SafeStep6UserDto | null;
  archived_at: Date;
  restored_by: number | null;
  restorer: SafeStep6UserDto | null;
  restored_at: Date | null;
  last_actor_id: number | null;
  last_actor: SafeStep6UserDto | null;
  history: ArchiveHistoryResponseDto[];
  document_download?: DocumentDownloadResponseDto | null;
  created_at: Date;
  updated_at: Date;
}

export interface PaginatedArchiveResponseDto {
  data: ArchiveResponseDto[];
  pagination: Step6PaginationDto;
}

export interface PaginatedArchiveHistoryResponseDto {
  data: ArchiveHistoryResponseDto[];
  pagination: Step6PaginationDto;
}
