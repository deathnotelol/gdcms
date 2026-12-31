import { Case } from './case.entity/case.entity';
import { CaseAssignmentHistory } from './case.entity/case-assignment-history.entity/case-assignment-history.entity';
import { CaseDueDateHistory } from './case.entity/case-due-date-history.entity/case-due-date-history.entity';
import { CaseStatusHistory } from './case.entity/case-status-history.entity/case-status-history.entity';
import { CaseFile } from './case-file.entity/case-file.entity';
import { CaseFileDueDateHistory } from './case-file.entity/case-file-due-date-history.entity/case-file-due-date-history.entity';
import { CaseFileStatusHistory } from './case-file.entity/case-file-status-history.entity/case-file-status-history.entity';
import {
  CASE_FILE_METADATA_MUTABLE_STATUSES,
  CASE_FILE_TRANSITIONS,
} from './case-management.workflow-rules';
import {
  CaseAssignmentHistoryResponseDto,
  CaseDueDateHistoryResponseDto,
  CaseFileDueDateHistoryResponseDto,
  CaseFileResponseDto,
  CaseFileStatusHistoryResponseDto,
  CaseManagementPaginationDto,
  CaseResponseDto,
  CaseStatusHistoryResponseDto,
  PaginatedCaseAssignmentHistoryResponseDto,
  PaginatedCaseDueDateHistoryResponseDto,
  PaginatedCaseFileDueDateHistoryResponseDto,
  PaginatedCaseFileResponseDto,
  PaginatedCaseFileStatusHistoryResponseDto,
  PaginatedCaseResponseDto,
  PaginatedCaseStatusHistoryResponseDto,
  SafeCaseDepartmentDto,
  SafeCaseSectionDto,
  SafeCaseSummaryDto,
  SafeCaseTypeDto,
  SafeCaseUserDto,
} from './dto/case-management-response.dto/case-management-response.dto';

/** Explicit user projection; untrusted entities cannot leak extra fields. */
export function toSafeCaseUser(user: any): SafeCaseUserDto | null {
  if (!user) {
    return null;
  }

  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    email: user.email ?? null,
    departmentId: user.departmentId ?? null,
    roleCode: user.role?.code ?? null,
  };
}

function toSafeCaseDepartment(department: any): SafeCaseDepartmentDto | null {
  if (!department) {
    return null;
  }

  return {
    id: department.id,
    name: department.name,
    code: department.code,
    unitType: department.unitType,
    isActive: department.isActive,
  };
}

function toSafeCaseSection(section: any): SafeCaseSectionDto | null {
  if (!section) {
    return null;
  }

  return {
    id: section.id,
    department_id: section.department_id,
    name: section.name,
    code: section.code,
    is_active: section.is_active,
  };
}

function toSafeCaseType(value: any): SafeCaseTypeDto | null {
  if (!value) {
    return null;
  }

  return {
    id: value.id,
    code: value.code,
    name: value.name,
    is_active: value.is_active,
  };
}

function toSafeCaseSummary(value: any): SafeCaseSummaryDto | null {
  if (!value) {
    return null;
  }

  return {
    id: value.id,
    case_number: value.case_number,
    title: value.title,
    status: value.status,
    priority: value.priority,
    department_id: value.department_id,
    section_id: value.section_id ?? null,
    case_type_id: value.case_type_id ?? null,
    numbering_year: value.numbering_year,
    sequence_no: value.sequence_no,
  };
}

export function toCaseStatusHistoryResponse(
  history: CaseStatusHistory,
): CaseStatusHistoryResponseDto {
  return {
    id: history.id,
    case_id: history.case_id,
    from_status: history.from_status ?? null,
    to_status: history.to_status,
    actor_id: history.actor_id,
    actor: toSafeCaseUser((history as any).actor),
    reason: history.reason ?? null,
    notes: history.notes ?? null,
    created_at: history.created_at,
  };
}

export function toCaseDueDateHistoryResponse(
  history: CaseDueDateHistory,
): CaseDueDateHistoryResponseDto {
  return {
    id: history.id,
    case_id: history.case_id,
    old_due_date: history.old_due_date ?? null,
    new_due_date: history.new_due_date ?? null,
    changed_by: history.changed_by,
    changer: toSafeCaseUser((history as any).changer),
    changed_at: history.changed_at,
    reason: history.reason ?? null,
    notes: history.notes ?? null,
  };
}

export function toCaseAssignmentHistoryResponse(
  history: CaseAssignmentHistory,
): CaseAssignmentHistoryResponseDto {
  return {
    id: history.id,
    case_id: history.case_id,
    from_assignee_id: history.from_assignee_id ?? null,
    from_assignee: toSafeCaseUser((history as any).fromAssignee),
    to_assignee_id: history.to_assignee_id ?? null,
    to_assignee: toSafeCaseUser((history as any).toAssignee),
    from_department_id: history.from_department_id ?? null,
    from_department: toSafeCaseDepartment((history as any).fromDepartment),
    to_department_id: history.to_department_id ?? null,
    to_department: toSafeCaseDepartment((history as any).toDepartment),
    from_section_id: history.from_section_id ?? null,
    from_section: toSafeCaseSection((history as any).fromSection),
    to_section_id: history.to_section_id ?? null,
    to_section: toSafeCaseSection((history as any).toSection),
    actor_id: history.actor_id,
    actor: toSafeCaseUser((history as any).actor),
    reason: history.reason,
    notes: history.notes ?? null,
    created_at: history.created_at,
  };
}

export function toCaseFileStatusHistoryResponse(
  history: CaseFileStatusHistory,
): CaseFileStatusHistoryResponseDto {
  return {
    id: history.id,
    case_file_id: history.case_file_id,
    from_status: history.from_status ?? null,
    to_status: history.to_status,
    actor_id: history.actor_id,
    actor: toSafeCaseUser((history as any).actor),
    reason: history.reason ?? null,
    notes: history.notes ?? null,
    created_at: history.created_at,
  };
}

export function toCaseFileDueDateHistoryResponse(
  history: CaseFileDueDateHistory,
): CaseFileDueDateHistoryResponseDto {
  return {
    id: history.id,
    case_file_id: history.case_file_id,
    old_due_date: history.old_due_date ?? null,
    new_due_date: history.new_due_date ?? null,
    changed_by: history.changed_by,
    changer: toSafeCaseUser((history as any).changer),
    changed_at: history.changed_at,
    reason: history.reason ?? null,
    notes: history.notes ?? null,
  };
}

export function toCaseResponse(
  value: Case,
  statusHistory: CaseStatusHistory[] = [],
  assignmentHistory: CaseAssignmentHistory[] = [],
): CaseResponseDto {
  return {
    id: value.id,
    case_number: value.case_number,
    numbering_year: value.numbering_year,
    sequence_no: value.sequence_no,
    case_type_id: value.case_type_id ?? null,
    case_type: toSafeCaseType((value as any).caseType),
    title: value.title,
    description: value.description ?? null,
    status: value.status,
    priority: value.priority,
    department_id: value.department_id,
    department: toSafeCaseDepartment((value as any).department),
    section_id: value.section_id ?? null,
    section: toSafeCaseSection((value as any).section),
    created_by: value.created_by,
    creator: toSafeCaseUser((value as any).creator),
    assigned_to_id: value.assigned_to_id ?? null,
    assignee: toSafeCaseUser((value as any).assignee),
    assigned_by_id: value.assigned_by_id ?? null,
    assigner: toSafeCaseUser((value as any).assigner),
    assigned_at: value.assigned_at ?? null,
    opened_at: value.opened_at,
    due_date: value.due_date ?? null,
    due_date_notes: value.due_date_notes ?? null,
    closed_at: value.closed_at ?? null,
    reopened_at: value.reopened_at ?? null,
    status_history: statusHistory.map(toCaseStatusHistoryResponse),
    assignment_history: assignmentHistory.map(toCaseAssignmentHistoryResponse),
    created_at: value.created_at,
    updated_at: value.updated_at,
  };
}

export function toCaseFileResponse(
  value: CaseFile,
  statusHistory: CaseFileStatusHistory[] = [],
): CaseFileResponseDto {
  return {
    id: value.id,
    case_id: value.case_id,
    case: toSafeCaseSummary((value as any).case),
    responsible_section_id: value.responsible_section_id ?? null,
    responsible_section: toSafeCaseSection((value as any).responsibleSection),
    file_reference: value.file_reference,
    sequence_no: value.sequence_no,
    file_number: value.file_number,
    file_name: value.file_name,
    description: value.description ?? null,
    priority: value.priority,
    due_date: value.due_date ?? null,
    due_date_notes: value.due_date_notes ?? null,
    status: value.status,
    created_by: value.created_by,
    creator: toSafeCaseUser((value as any).creator),
    updated_by: value.updated_by ?? null,
    updater: toSafeCaseUser((value as any).updater),
    archived_by: value.archived_by ?? null,
    archiver: toSafeCaseUser((value as any).archiver),
    archived_at: value.archived_at ?? null,
    status_history: statusHistory.map(toCaseFileStatusHistoryResponse),
    workflow: {
      allowed_status_transitions: [
        ...(CASE_FILE_TRANSITIONS[value.status] ?? []),
      ],
      metadata_editable: CASE_FILE_METADATA_MUTABLE_STATUSES.includes(
        value.status,
      ),
    },
    created_at: value.created_at,
    updated_at: value.updated_at,
  };
}

export function toPaginatedCaseResponse(
  data: Case[],
  pagination: CaseManagementPaginationDto,
): PaginatedCaseResponseDto {
  return {
    data: data.map((value) => toCaseResponse(value)),
    pagination,
  };
}

export function toPaginatedCaseFileResponse(
  data: CaseFile[],
  pagination: CaseManagementPaginationDto,
): PaginatedCaseFileResponseDto {
  return {
    data: data.map((value) => toCaseFileResponse(value)),
    pagination,
  };
}

export function toPaginatedCaseStatusHistoryResponse(
  data: CaseStatusHistory[],
  pagination: CaseManagementPaginationDto,
): PaginatedCaseStatusHistoryResponseDto {
  return {
    data: data.map(toCaseStatusHistoryResponse),
    pagination,
  };
}

export function toPaginatedCaseAssignmentHistoryResponse(
  data: CaseAssignmentHistory[],
  pagination: CaseManagementPaginationDto,
): PaginatedCaseAssignmentHistoryResponseDto {
  return {
    data: data.map(toCaseAssignmentHistoryResponse),
    pagination,
  };
}

export function toPaginatedCaseFileStatusHistoryResponse(
  data: CaseFileStatusHistory[],
  pagination: CaseManagementPaginationDto,
): PaginatedCaseFileStatusHistoryResponseDto {
  return {
    data: data.map(toCaseFileStatusHistoryResponse),
    pagination,
  };
}

export function toPaginatedCaseDueDateHistoryResponse(
  data: CaseDueDateHistory[],
  pagination: CaseManagementPaginationDto,
): PaginatedCaseDueDateHistoryResponseDto {
  return {
    data: data.map(toCaseDueDateHistoryResponse),
    pagination,
  };
}

export function toPaginatedCaseFileDueDateHistoryResponse(
  data: CaseFileDueDateHistory[],
  pagination: CaseManagementPaginationDto,
): PaginatedCaseFileDueDateHistoryResponseDto {
  return {
    data: data.map(toCaseFileDueDateHistoryResponse),
    pagination,
  };
}
