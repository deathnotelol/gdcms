/**
 * Frontend mirrors of the CaseManagement backend contracts.
 *
 * Casing intentionally follows the API responses: case columns and nested
 * section/summary projections are snake_case, while safe user and department
 * projections are camelCase. Unknown body/query fields are rejected by the
 * backend ValidationPipe, so these interfaces stay exact.
 */

export const CASE_FILE_STATUSES = [
  'draft',
  'in_progress',
  'pending',
  'pending_external',
  'completed',
  'closed',
  'reopened',
  'archived',
  'active',
] as const;

export type CaseFileStatus = (typeof CASE_FILE_STATUSES)[number];

export const CASE_FILE_OPERATIONAL_STATUSES = ['in_progress', 'completed'] as const;
export type CaseFileOperationalStatus = (typeof CASE_FILE_OPERATIONAL_STATUSES)[number];

export const CASE_FILE_WORKFLOW_STATUSES = [
  'draft',
  'in_progress',
  'pending',
  'pending_external',
] as const;

export type CaseFileWorkflowStatus = (typeof CASE_FILE_WORKFLOW_STATUSES)[number];

/** Status-level workflow hints supplied by the backend for UX gating only. */
export interface CaseFileWorkflowHints {
  allowed_status_transitions?: CaseFileStatus[] | null;
  metadata_editable?: boolean | null;
}

export type CaseStatus =
  | 'open'
  | 'in_progress'
  | 'on_hold'
  | 'closed'
  | 'reopened'
  | 'cancelled';

export type CasePriority = 'low' | 'medium' | 'high' | 'urgent';

/** Explicit allow-listed user projection — never contains secrets or flags. */
export interface SafeCaseUser {
  id: number;
  username: string;
  fullName: string;
  email: string | null;
  departmentId: number | null;
  roleCode: string | null;
}

export interface SafeCaseDepartment {
  id: number;
  name: string;
  code: string;
  unitType: 'department' | 'office';
  isActive: boolean;
}

export interface SafeCaseSection {
  id: number;
  department_id: number;
  name: string;
  code: string;
  is_active: boolean;
}

/** Safe case-type projection; no users or sensitive flags are joined. */
export interface SafeCaseTypeSummary {
  id: number;
  code: string;
  name: string;
  is_active: boolean;
}

export interface CaseTypeResponseDto {
  id: number;
  department_id: number;
  code: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_by: number;
  updated_by: number | null;
  created_at: string;
  updated_at: string;
}

export interface CaseTypeListQuery {
  department_id?: number | '';
  is_active?: boolean | '';
  search?: string;
  page: number;
  limit: number;
}

export interface SafeCaseSummary {
  id: number;
  case_number: string;
  title: string;
  status: CaseStatus;
  department_id: number;
  section_id: number | null;
  case_type_id: number | null;
  case_type: SafeCaseTypeSummary | null;
  numbering_year: number;
  sequence_no: number;
}

export interface CaseStatusHistory {
  id: number;
  case_id: number;
  from_status: CaseStatus | null;
  to_status: CaseStatus;
  actor_id: number;
  actor: SafeCaseUser | null;
  reason: string | null;
  notes: string | null;
  created_at: string;
}

export interface CaseDueDateHistory {
  id: number;
  case_id: number;
  old_due_date: string | null;
  new_due_date: string | null;
  changed_by: number;
  changer: SafeCaseUser | null;
  changed_at: string;
  reason: string | null;
  notes: string | null;
}

export interface CaseAssignmentHistory {
  id: number;
  case_id: number;
  from_assignee_id: number | null;
  from_assignee: SafeCaseUser | null;
  to_assignee_id: number | null;
  to_assignee: SafeCaseUser | null;
  from_department_id: number | null;
  from_department: SafeCaseDepartment | null;
  to_department_id: number | null;
  to_department: SafeCaseDepartment | null;
  from_section_id: number | null;
  from_section: SafeCaseSection | null;
  to_section_id: number | null;
  to_section: SafeCaseSection | null;
  actor_id: number;
  actor: SafeCaseUser | null;
  reason: string;
  notes: string | null;
  created_at: string;
}

/** List items carry empty history arrays; only detail populates them. */
export interface CaseRecord {
  id: number;
  case_number: string;
  numbering_year: number;
  sequence_no: number;
  case_type_id: number | null;
  case_type: SafeCaseTypeSummary | null;
  title: string;
  description: string | null;
  status: CaseStatus;
  department_id: number;
  department: SafeCaseDepartment | null;
  section_id: number | null;
  section: SafeCaseSection | null;
  created_by: number;
  creator: SafeCaseUser | null;
  assigned_to_id: number | null;
  assignee: SafeCaseUser | null;
  assigned_by_id: number | null;
  assigner: SafeCaseUser | null;
  assigned_at: string | null;
  opened_at: string;
  closed_at: string | null;
  reopened_at: string | null;
  status_history: CaseStatusHistory[];
  assignment_history: CaseAssignmentHistory[];
  created_at: string;
  updated_at: string;
}

export interface CaseFileStatusHistory {
  id: number;
  case_file_id: number;
  from_status: CaseFileStatus | null;
  to_status: CaseFileStatus;
  actor_id: number;
  actor: SafeCaseUser | null;
  reason: string | null;
  notes: string | null;
  created_at: string;
}

export interface CaseFileDueDateHistory {
  id: number;
  case_file_id: number;
  old_due_date: string | null;
  new_due_date: string | null;
  changed_by: number;
  changer: SafeCaseUser | null;
  changed_at: string;
  reason: string | null;
  notes: string | null;
}

export interface CaseFileOwnershipHistory {
  id: number;
  from_section_id: number;
  from_section_name: string;
  to_section_id: number;
  to_section_name: string;
  actor_id: number;
  actor_name: string;
  reason: string;
  created_at: string;
}

export interface CaseFileTransferTarget {
  id: number;
  name: string;
  code: string;
}

export interface TransferCaseFileBody {
  to_section_id: number;
  reason: string;
}

/** List items carry an empty status_history array; only detail populates it. */
export interface CaseFileRecord {
  id: number;
  case_id: number;
  case: SafeCaseSummary | null;
  responsible_section_id: number | null;
  responsible_section: SafeCaseSection | null;
  file_reference: string;
  sequence_no: number;
  file_number: string;
  file_name: string;
  description: string | null;
  priority: CasePriority;
  due_date: string | null;
  due_date_notes: string | null;
  status: CaseFileStatus;
  created_by: number;
  creator: SafeCaseUser | null;
  updated_by: number | null;
  updater: SafeCaseUser | null;
  archived_by: number | null;
  archiver: SafeCaseUser | null;
  archived_at: string | null;
  status_history: CaseFileStatusHistory[];
  workflow?: CaseFileWorkflowHints | null;
  created_at: string;
  updated_at: string;
}

/* -------------------------------------------------------------------------- */
/* Request bodies                                                             */
/* -------------------------------------------------------------------------- */

/** The server generates `case_number` from year, sequence and case type. */
export interface CreateCaseBody {
  title: string;
  description?: string;
  case_type_id: number;
  department_id?: number;
  section_id?: number;
  assignee_id?: number;
  notes?: string;
}

export interface CreateCaseTypeBody {
  department_id: number;
  code: string;
  name: string;
  description?: string;
  notes?: string;
}

export interface UpdateCaseTypeBody {
  name?: string;
  description?: string;
  notes?: string;
}

export interface CaseTypeStatusBody {
  reason: string;
  notes?: string;
}

export interface UpdateCaseBody {
  title?: string;
  description?: string;
  case_type_id?: number;
  notes?: string;
}

export interface AssignCaseBody {
  assignee_id: number;
  department_id?: number;
  section_id?: number;
  reason: string;
  notes?: string;
}

export interface UnassignCaseBody {
  reason: string;
  notes?: string;
}

export interface ChangeCaseStatusBody {
  status: CaseStatus;
  reason: string;
  notes?: string;
}

/** The server generates `file_reference` and `file_number`. */
export interface CreateCaseFileBody {
  case_id: number;
  file_name: string;
  status: CaseFileOperationalStatus;
  description?: string;
  priority?: CasePriority;
  due_date?: string;
  due_date_notes?: string;
  notes?: string;
}

export interface UpdateCaseFileBody {
  file_name?: string;
  description?: string;
  priority?: CasePriority;
  due_date?: string | null;
  due_date_notes?: string;
  notes?: string;
}

export interface ChangeCaseFileStatusBody {
  status: CaseFileStatus;
  reason: string;
  notes?: string;
}

/* -------------------------------------------------------------------------- */
/* Query shapes (UI form state; the service converts to backend query keys)  */
/* -------------------------------------------------------------------------- */

export interface CaseListQuery {
  case_number?: string;
  title?: string;
  status?: CaseStatus | '';
  case_type_id?: number | '';
  numbering_year?: number | '';
  sequence_no?: number | '';
  department_id?: number | '';
  section_id?: number | '';
  assignee_id?: number | '';
  fromDate?: string;
  toDate?: string;
  page: number;
  limit: number;
}

export interface CaseFileListQuery {
  file_number?: string;
  file_name?: string;
  case_id?: number | '';
  department_id?: number | '';
  section_id?: number | '';
  created_by?: number | '';
  status?: CaseFileStatus | '';
  priority?: CasePriority | '';
  fromDate?: string;
  toDate?: string;
  page: number;
  limit: number;
}

export interface HistoryListQuery {
  status?: CaseStatus | CaseFileStatus | '';
  actor_id?: number | '';
  assignee_id?: number | '';
  fromDate?: string;
  toDate?: string;
  page: number;
  limit: number;
}

export interface DueDateHistoryQuery {
  fromDate?: string;
  toDate?: string;
  page: number;
  limit: number;
}

export interface CaseCancellationRequest {
  id: number;
  case_id: number;
  case_number?: string;
  case_title?: string;
  department_id: number;
  section_id: number | null;
  requested_by: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewed_by: number | null;
  reviewed_at: string | null;
  decision_reason: string | null;
  created_at: string;
}
