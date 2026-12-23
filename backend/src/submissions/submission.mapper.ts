import {
  toSafeStep6CaseFileSummary,
  toSafeStep6CaseSummary,
  toSafeStep6Department,
  toSafeStep6Section,
  toSafeStep6User,
} from '../document-access/step6-shared.mapper';
import { Submission } from './submission.entity/submission.entity';
import { SubmissionRoutingHistory } from './submission.entity/submission-routing-history.entity/submission-routing-history.entity';
import { SubmissionStatusHistory } from './submission.entity/submission-status-history.entity/submission-status-history.entity';
import {
  PaginatedSubmissionResponseDto,
  PaginatedSubmissionRoutingHistoryResponseDto,
  PaginatedSubmissionStatusHistoryResponseDto,
  SubmissionLineageSummaryDto,
  SubmissionResponseDto,
  SubmissionRoutingHistoryResponseDto,
  SubmissionStatusHistoryResponseDto,
} from './dto/submission-response.dto/submission-response.dto';
import { Step6PaginationDto } from '../document-access/dto/step6-shared-response.dto/step6-shared-response.dto';

export function toSubmissionStatusHistoryResponse(
  value: SubmissionStatusHistory,
): SubmissionStatusHistoryResponseDto {
  return {
    id: value.id,
    from_status: value.from_status ?? null,
    to_status: value.to_status,
    actor_id: value.actor_id,
    actor: toSafeStep6User((value as any).actor),
    reason: value.reason,
    notes: value.notes ?? null,
    created_at: value.created_at,
  };
}

export function toSubmissionRoutingHistoryResponse(
  value: SubmissionRoutingHistory,
): SubmissionRoutingHistoryResponseDto {
  return {
    id: value.id,
    from_department_id: value.from_department_id ?? null,
    to_department_id: value.to_department_id,
    from_section_id: value.from_section_id ?? null,
    to_section_id: value.to_section_id ?? null,
    from_assignee_id: value.from_assignee_id ?? null,
    to_assignee_id: value.to_assignee_id ?? null,
    actor_id: value.actor_id,
    actor: toSafeStep6User((value as any).actor),
    reason: value.reason,
    notes: value.notes ?? null,
    created_at: value.created_at,
  };
}

function toSubmissionLineageSummary(
  value: Submission | null | undefined,
): SubmissionLineageSummaryDto | null {
  if (!value) {
    return null;
  }

  return {
    id: value.id,
    submission_number: value.submission_number,
    status: value.status,
    classification: value.classification,
    sequence_no: value.sequence_no,
    version_number: value.version_number,
    submitted_at: value.submitted_at ?? null,
    decided_at: value.decided_at ?? null,
    decision_reason: value.decision_reason ?? null,
    created_at: value.created_at,
  };
}

export function toSubmissionResponse(
  value: Submission,
  statusHistory: SubmissionStatusHistory[] = [],
  routingHistory: SubmissionRoutingHistory[] = [],
): SubmissionResponseDto {
  return {
    id: value.id,
    submission_number: value.submission_number,
    title: value.title,
    description: value.description ?? null,
    notes: value.notes ?? null,
    submission_type: value.submission_type,
    status: value.status,
    classification: value.classification,
    requested_classification: value.requested_classification ?? null,
    case_id: value.case_id ?? null,
    case: toSafeStep6CaseSummary((value as any).case),
    case_file_id: value.case_file_id ?? null,
    case_file: toSafeStep6CaseFileSummary((value as any).caseFile),
    document_id: value.document_id ?? null,
    parent_submission_id: value.parent_submission_id ?? null,
    supersedes_submission_id: value.supersedes_submission_id ?? null,
    sequence_no: value.sequence_no ?? 1,
    version_number: value.version_number ?? 1,
    parent_submission: toSubmissionLineageSummary(
      (value as any).parentSubmission,
    ),
    supersedes_submission: toSubmissionLineageSummary(
      (value as any).supersedesSubmission,
    ),
    department_id: value.department_id,
    department: toSafeStep6Department((value as any).department),
    section_id: value.section_id ?? null,
    section: toSafeStep6Section((value as any).section),
    created_by: value.created_by,
    creator: toSafeStep6User((value as any).creator),
    assigned_to_id: value.assigned_to_id ?? null,
    assignee: toSafeStep6User((value as any).assignee),
    reason: value.reason,
    submitted_at: value.submitted_at ?? null,
    in_review_at: value.in_review_at ?? null,
    decided_at: value.decided_at ?? null,
    decision_reason: value.decision_reason ?? null,
    decision_notes: value.decision_notes ?? null,
    archived_by: value.archived_by ?? null,
    archiver: toSafeStep6User((value as any).archiver),
    archived_at: value.archived_at ?? null,
    last_actor_id: value.last_actor_id ?? null,
    last_actor: toSafeStep6User((value as any).lastActor),
    status_history: statusHistory.map(toSubmissionStatusHistoryResponse),
    routing_history: routingHistory.map(toSubmissionRoutingHistoryResponse),
    created_at: value.created_at,
    updated_at: value.updated_at,
  };
}

export function toPaginatedSubmissionResponse(
  items: Submission[],
  pagination: Step6PaginationDto,
): PaginatedSubmissionResponseDto {
  return {
    data: items.map((item) => toSubmissionResponse(item)),
    pagination,
  };
}

export function toPaginatedSubmissionStatusHistoryResponse(
  items: SubmissionStatusHistory[],
  pagination: Step6PaginationDto,
): PaginatedSubmissionStatusHistoryResponseDto {
  return {
    data: items.map(toSubmissionStatusHistoryResponse),
    pagination,
  };
}

export function toPaginatedSubmissionRoutingHistoryResponse(
  items: SubmissionRoutingHistory[],
  pagination: Step6PaginationDto,
): PaginatedSubmissionRoutingHistoryResponseDto {
  return {
    data: items.map(toSubmissionRoutingHistoryResponse),
    pagination,
  };
}
