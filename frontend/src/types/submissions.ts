/**
 * Frontend mirrors of the Submissions Step 10 contracts.
 *
 * Lineage summaries are allow-listed projections: no passwords, tokens,
 * secrets, or internal security flags are present.
 */
import type {
  SafeStep6CaseFileSummary,
  SafeStep6CaseSummary,
  SafeStep6Department,
  SafeStep6Section,
  SafeStep6User,
  SecurityClassification,
} from './documents';

export const SUBMISSION_STATUSES = [
  'draft',
  'submitted',
  'in_review',
  'returned',
  'approved',
  'rejected',
  'archived',
  'cancelled',
] as const;

export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export const SUBMISSION_TYPES = ['case', 'case_file', 'document', 'general'] as const;

export type SubmissionType = (typeof SUBMISSION_TYPES)[number];

export interface SubmissionLineageSummary {
  id: number;
  submission_number: string;
  status: SubmissionStatus;
  classification: SecurityClassification;
  sequence_no: number;
  version_number: number;
  submitted_at: string | null;
  decided_at: string | null;
  decision_reason: string | null;
  created_at: string;
}

export interface SubmissionStatusHistory {
  id: number;
  from_status: SubmissionStatus | null;
  to_status: SubmissionStatus;
  actor_id: number;
  actor: SafeStep6User | null;
  reason: string;
  notes: string | null;
  created_at: string;
}

export interface SubmissionRoutingHistory {
  id: number;
  from_department_id: number | null;
  to_department_id: number;
  from_section_id: number | null;
  to_section_id: number | null;
  from_assignee_id: number | null;
  to_assignee_id: number | null;
  actor_id: number;
  actor: SafeStep6User | null;
  from_department: SafeStep6Department | null;
  to_department: SafeStep6Department | null;
  from_section: SafeStep6Section | null;
  to_section: SafeStep6Section | null;
  from_assignee: SafeStep6User | null;
  to_assignee: SafeStep6User | null;
  reason: string;
  notes: string | null;
  created_at: string;
}

export interface SubmissionRecord {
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
  case: SafeStep6CaseSummary | null;
  case_file_id: number | null;
  case_file: SafeStep6CaseFileSummary | null;
  document_id: number | null;
  parent_submission_id: number | null;
  supersedes_submission_id: number | null;
  sequence_no: number;
  version_number: number;
  parent_submission: SubmissionLineageSummary | null;
  supersedes_submission: SubmissionLineageSummary | null;
  department_id: number;
  department: SafeStep6Department | null;
  section_id: number | null;
  section: SafeStep6Section | null;
  created_by: number;
  creator: SafeStep6User | null;
  assigned_to_id: number | null;
  assignee: SafeStep6User | null;
  reason: string;
  submitted_at: string | null;
  in_review_at: string | null;
  decided_at: string | null;
  decision_reason: string | null;
  decision_notes: string | null;
  archived_by: number | null;
  archiver: SafeStep6User | null;
  archived_at: string | null;
  last_actor_id: number | null;
  last_actor: SafeStep6User | null;
  status_history: SubmissionStatusHistory[];
  routing_history: SubmissionRoutingHistory[];
  created_at: string;
  updated_at: string;
}

export interface SubmissionListQuery {
  search?: string;
  status?: SubmissionStatus | '';
  submission_type?: SubmissionType | '';
  classification?: SecurityClassification | '';
  case_id?: number | '';
  case_file_id?: number | '';
  document_id?: number | '';
  department_id?: number | '';
  section_id?: number | '';
  fromDate?: string;
  toDate?: string;
  page: number;
  limit: number;
}

export interface SubmissionHistoryQuery {
  status?: SubmissionStatus | '';
  actor_id?: number | '';
  to_department_id?: number | '';
  to_section_id?: number | '';
  to_assignee_id?: number | '';
  fromDate?: string;
  toDate?: string;
  page: number;
  limit: number;
}

export interface CreateDocumentClassificationRequestBody {
  document_id: number;
  requested_classification: SecurityClassification;
  reason: string;
  notes?: string;
}

export interface CreateSubmissionBody {
  submission_number: string;
  title: string;
  description?: string;
  notes?: string;
  submission_type: SubmissionType;
  classification: SecurityClassification;
  case_id?: number;
  case_file_id?: number;
  document_id?: number;
  department_id?: number;
  section_id?: number;
  assignee_id?: number;
  reason: string;
}

export interface ResubmitSubmissionDto {
  submission_number?: string;
  title?: string;
  description?: string;
  notes?: string;
  classification?: SecurityClassification;
  section_id?: number;
  assignee_id?: number;
  reason: string;
}

export interface SubmissionDecisionBody {
  reason: string;
  notes?: string;
}

export interface RouteSubmissionBody {
  to_department_id?: number;
  to_section_id?: number;
  to_assignee_id?: number;
  reason: string;
  notes?: string;
}
