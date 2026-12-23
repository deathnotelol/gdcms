import { SecurityClassification } from '../../../security-classification.enum';
import {
  SafeStep6CaseFileSummaryDto,
  SafeStep6CaseSummaryDto,
  SafeStep6DepartmentDto,
  SafeStep6SectionDto,
  SafeStep6UserDto,
  Step6PaginationDto,
} from '../../../document-access/dto/step6-shared-response.dto/step6-shared-response.dto';
import { SubmissionStatus, SubmissionType } from '../../submission.enums';

export interface SubmissionStatusHistoryResponseDto {
  id: number;
  from_status: SubmissionStatus | null;
  to_status: SubmissionStatus;
  actor_id: number;
  actor: SafeStep6UserDto | null;
  reason: string;
  notes: string | null;
  created_at: Date;
}

export interface SubmissionRoutingHistoryResponseDto {
  id: number;
  from_department_id: number | null;
  to_department_id: number;
  from_section_id: number | null;
  to_section_id: number | null;
  from_assignee_id: number | null;
  to_assignee_id: number | null;
  actor_id: number;
  actor: SafeStep6UserDto | null;
  reason: string;
  notes: string | null;
  created_at: Date;
}

/** Safe, read-only view of an earlier record in a resubmission lineage. */
export interface SubmissionLineageSummaryDto {
  id: number;
  submission_number: string;
  status: SubmissionStatus;
  classification: SecurityClassification;
  sequence_no: number;
  version_number: number;
  submitted_at: Date | null;
  decided_at: Date | null;
  decision_reason: string | null;
  created_at: Date;
}

export interface SubmissionResponseDto {
  id: number;
  submission_number: string;
  title: string;
  description: string | null;
  notes: string | null;
  submission_type: SubmissionType;
  status: SubmissionStatus;
  classification: SecurityClassification;
  requested_classification: SecurityClassification | null;
  case_id: number | null;
  case: SafeStep6CaseSummaryDto | null;
  case_file_id: number | null;
  case_file: SafeStep6CaseFileSummaryDto | null;
  document_id: number | null;
  parent_submission_id: number | null;
  supersedes_submission_id: number | null;
  sequence_no: number;
  version_number: number;
  parent_submission: SubmissionLineageSummaryDto | null;
  supersedes_submission: SubmissionLineageSummaryDto | null;
  department_id: number;
  department: SafeStep6DepartmentDto | null;
  section_id: number | null;
  section: SafeStep6SectionDto | null;
  created_by: number;
  creator: SafeStep6UserDto | null;
  assigned_to_id: number | null;
  assignee: SafeStep6UserDto | null;
  reason: string;
  submitted_at: Date | null;
  in_review_at: Date | null;
  decided_at: Date | null;
  decision_reason: string | null;
  decision_notes: string | null;
  archived_by: number | null;
  archiver: SafeStep6UserDto | null;
  archived_at: Date | null;
  last_actor_id: number | null;
  last_actor: SafeStep6UserDto | null;
  status_history: SubmissionStatusHistoryResponseDto[];
  routing_history: SubmissionRoutingHistoryResponseDto[];
  created_at: Date;
  updated_at: Date;
}

export interface PaginatedSubmissionResponseDto {
  data: SubmissionResponseDto[];
  pagination: Step6PaginationDto;
}

export interface PaginatedSubmissionStatusHistoryResponseDto {
  data: SubmissionStatusHistoryResponseDto[];
  pagination: Step6PaginationDto;
}

export interface PaginatedSubmissionRoutingHistoryResponseDto {
  data: SubmissionRoutingHistoryResponseDto[];
  pagination: Step6PaginationDto;
}
