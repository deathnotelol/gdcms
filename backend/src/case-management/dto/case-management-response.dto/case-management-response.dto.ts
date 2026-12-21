import { SecurityClassification } from '../../../security-classification.enum';
import {
  CaseFileStatus,
  CasePriority,
  CaseStatus,
} from '../../case-management.enums';

/** Allow-listed user projection; never expose password/hash/token/security flags. */
export interface SafeCaseUserDto {
  id: number;
  username: string;
  fullName: string;
  email: string | null;
  departmentId: number | null;
  roleCode: string | null;
}

export interface SafeCaseDepartmentDto {
  id: number;
  name: string;
  code: string;
  unitType: 'department' | 'office';
  isActive: boolean;
}

export interface SafeCaseSectionDto {
  id: number;
  department_id: number;
  name: string;
  code: string;
  is_active: boolean;
}

/** Allow-listed Case Type projection; no users or sensitive flags are joined. */
export interface SafeCaseTypeDto {
  id: number;
  code: string;
  name: string;
  is_active: boolean;
}

export interface SafeCaseSummaryDto {
  id: number;
  case_number: string;
  title: string;
  status: CaseStatus;
  priority: CasePriority;
  department_id: number;
  section_id: number | null;
  case_type_id: number | null;
  classification: SecurityClassification;
  numbering_year: number;
  sequence_no: number;
}

export interface CaseStatusHistoryResponseDto {
  id: number;
  case_id: number;
  from_status: CaseStatus | null;
  to_status: CaseStatus;
  actor_id: number;
  actor: SafeCaseUserDto | null;
  reason: string | null;
  notes: string | null;
  created_at: Date;
}

export interface CaseDueDateHistoryResponseDto {
  id: number;
  case_id: number;
  old_due_date: Date | null;
  new_due_date: Date | null;
  changed_by: number;
  changer: SafeCaseUserDto | null;
  changed_at: Date;
  reason: string | null;
  notes: string | null;
}

export interface CaseAssignmentHistoryResponseDto {
  id: number;
  case_id: number;
  from_assignee_id: number | null;
  from_assignee: SafeCaseUserDto | null;
  to_assignee_id: number | null;
  to_assignee: SafeCaseUserDto | null;
  from_department_id: number | null;
  from_department: SafeCaseDepartmentDto | null;
  to_department_id: number | null;
  to_department: SafeCaseDepartmentDto | null;
  from_section_id: number | null;
  from_section: SafeCaseSectionDto | null;
  to_section_id: number | null;
  to_section: SafeCaseSectionDto | null;
  actor_id: number;
  actor: SafeCaseUserDto | null;
  reason: string;
  notes: string | null;
  created_at: Date;
}

export interface CaseResponseDto {
  id: number;
  case_number: string;
  numbering_year: number;
  sequence_no: number;
  case_type_id: number | null;
  case_type: SafeCaseTypeDto | null;
  classification: SecurityClassification;
  title: string;
  description: string | null;
  status: CaseStatus;
  priority: CasePriority;
  department_id: number;
  department: SafeCaseDepartmentDto | null;
  section_id: number | null;
  section: SafeCaseSectionDto | null;
  created_by: number;
  creator: SafeCaseUserDto | null;
  assigned_to_id: number | null;
  assignee: SafeCaseUserDto | null;
  assigned_by_id: number | null;
  assigner: SafeCaseUserDto | null;
  assigned_at: Date | null;
  opened_at: Date;
  due_date: Date | null;
  due_date_notes: string | null;
  closed_at: Date | null;
  reopened_at: Date | null;
  status_history: CaseStatusHistoryResponseDto[];
  assignment_history: CaseAssignmentHistoryResponseDto[];
  created_at: Date;
  updated_at: Date;
}

export interface CaseFileStatusHistoryResponseDto {
  id: number;
  case_file_id: number;
  from_status: CaseFileStatus | null;
  to_status: CaseFileStatus;
  actor_id: number;
  actor: SafeCaseUserDto | null;
  reason: string | null;
  notes: string | null;
  created_at: Date;
}

export interface CaseFileDueDateHistoryResponseDto {
  id: number;
  case_file_id: number;
  old_due_date: Date | null;
  new_due_date: Date | null;
  changed_by: number;
  changer: SafeCaseUserDto | null;
  changed_at: Date;
  reason: string | null;
  notes: string | null;
}

/** Status-level UX hints. Authorization is always rechecked by the service. */
export interface CaseFileWorkflowHintsDto {
  allowed_status_transitions: CaseFileStatus[];
  metadata_editable: boolean;
}

export interface CaseFileResponseDto {
  id: number;
  case_id: number;
  case: SafeCaseSummaryDto | null;
  file_reference: string;
  sequence_no: number;
  file_number: string;
  file_name: string;
  description: string | null;
  due_date: Date | null;
  due_date_notes: string | null;
  classification: SecurityClassification;
  status: CaseFileStatus;
  created_by: number;
  creator: SafeCaseUserDto | null;
  updated_by: number | null;
  updater: SafeCaseUserDto | null;
  archived_by: number | null;
  archiver: SafeCaseUserDto | null;
  archived_at: Date | null;
  status_history: CaseFileStatusHistoryResponseDto[];
  workflow: CaseFileWorkflowHintsDto;
  created_at: Date;
  updated_at: Date;
}

export interface CaseManagementPaginationDto {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedCaseResponseDto {
  data: CaseResponseDto[];
  pagination: CaseManagementPaginationDto;
}

export interface PaginatedCaseFileResponseDto {
  data: CaseFileResponseDto[];
  pagination: CaseManagementPaginationDto;
}

export interface PaginatedCaseStatusHistoryResponseDto {
  data: CaseStatusHistoryResponseDto[];
  pagination: CaseManagementPaginationDto;
}

export interface PaginatedCaseAssignmentHistoryResponseDto {
  data: CaseAssignmentHistoryResponseDto[];
  pagination: CaseManagementPaginationDto;
}

export interface PaginatedCaseFileStatusHistoryResponseDto {
  data: CaseFileStatusHistoryResponseDto[];
  pagination: CaseManagementPaginationDto;
}

export interface PaginatedCaseDueDateHistoryResponseDto {
  data: CaseDueDateHistoryResponseDto[];
  pagination: CaseManagementPaginationDto;
}

export interface PaginatedCaseFileDueDateHistoryResponseDto {
  data: CaseFileDueDateHistoryResponseDto[];
  pagination: CaseManagementPaginationDto;
}
