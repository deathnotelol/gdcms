import {
  buildDateRangeQuery,
  type DateRangeInput,
} from '../lib/date';
import { apiRequest } from '../lib/api';
import type {
  PaginatedResponse,
  QueryParamValue,
  QueryParams,
} from '../types/api';
import type {
  AssignCaseBody,
  CaseAssignmentHistory,
  CaseDueDateHistory,
  CaseFileDueDateHistory,
  CaseFileOwnershipHistory,
  CaseFileTransferTarget,
  TransferCaseFileBody,
  CaseFileListQuery,
  CaseFileRecord,
  CaseFileStatus,
  CaseFileStatusHistory,
  CaseListQuery,
  CasePriority,
  CaseRecord,
  CaseCancellationRequest,
  CaseStatus,
  CaseStatusHistory,
  CaseTypeListQuery,
  CaseTypeResponseDto,
  CaseTypeStatusBody,
  ChangeCaseFileStatusBody,
  ChangeCaseStatusBody,
  CreateCaseBody,
  CreateCaseFileBody,
  CreateCaseTypeBody,
  DueDateHistoryQuery,
  HistoryListQuery,
  UnassignCaseBody,
  UpdateCaseBody,
  UpdateCaseFileBody,
  UpdateCaseTypeBody,
} from '../types/case-management';

function compact(query: QueryParams): QueryParams {
  const result: QueryParams = {};
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') {
      result[key] = value;
    }
  }
  return result;
}

function optionalId(value: number | '' | undefined): number | undefined {
  return typeof value === 'number' && value > 0 ? value : undefined;
}

function pageQuery(query: { page: number; limit: number }): QueryParams {
  return { page: query.page, limit: query.limit };
}

function dateQuery(range: DateRangeInput): QueryParams {
  return buildDateRangeQuery(range);
}

/* -------------------------------------------------------------------------- */
/* Query normalizers                                                          */
/* -------------------------------------------------------------------------- */

function stringValue(value: QueryParamValue | undefined): string {
  return typeof value === 'string' ? value : value === undefined ? '' : String(value);
}

function positiveNumber(value: QueryParamValue | undefined, fallback: number): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function queryId(value: QueryParamValue | undefined): number | '' {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : '';
}

/** Restore the exact UI query shape after usePaginatedList serializes it. */
export function normalizeCaseListQuery(query: QueryParams): CaseListQuery {
  return {
    case_number: stringValue(query.case_number),
    title: stringValue(query.title),
    status: stringValue(query.status) as CaseStatus | '',
    case_type_id: queryId(query.case_type_id),
    numbering_year: queryId(query.numbering_year),
    sequence_no: queryId(query.sequence_no),
    department_id: queryId(query.department_id),
    section_id: queryId(query.section_id),
    assignee_id: queryId(query.assignee_id),
    fromDate: stringValue(query.fromDate),
    toDate: stringValue(query.toDate),
    page: positiveNumber(query.page, 1),
    limit: positiveNumber(query.limit, 20),
  };
}

export function normalizeCaseFileListQuery(query: QueryParams): CaseFileListQuery {
  return {
    file_number: stringValue(query.file_number),
    file_name: stringValue(query.file_name),
    case_id: queryId(query.case_id),
    department_id: queryId(query.department_id),
    section_id: queryId(query.section_id),
    created_by: queryId(query.created_by),
    status: stringValue(query.status) as CaseFileStatus | '',
    priority: stringValue(query.priority) as CasePriority | '',
    fromDate: stringValue(query.fromDate),
    toDate: stringValue(query.toDate),
    page: positiveNumber(query.page, 1),
    limit: positiveNumber(query.limit, 20),
  };
}

export function normalizeHistoryListQuery(query: QueryParams): HistoryListQuery {
  return {
    status: stringValue(query.status) as CaseStatus | CaseFileStatus | '',
    actor_id: queryId(query.actor_id),
    assignee_id: queryId(query.assignee_id),
    fromDate: stringValue(query.fromDate),
    toDate: stringValue(query.toDate),
    page: positiveNumber(query.page, 1),
    limit: positiveNumber(query.limit, 20),
  };
}

export function normalizeCaseTypeListQuery(query: QueryParams): CaseTypeListQuery {
  const active = query.is_active;
  return {
    department_id: queryId(query.department_id),
    is_active:
      active === undefined || active === '' || active === null
        ? ''
        : active === true || active === 'true' || active === 1 || active === '1',
    search: stringValue(query.search),
    page: positiveNumber(query.page, 1),
    limit: positiveNumber(query.limit, 20),
  };
}

export function normalizeDueDateHistoryQuery(query: QueryParams): DueDateHistoryQuery {
  return {
    fromDate: stringValue(query.fromDate),
    toDate: stringValue(query.toDate),
    page: positiveNumber(query.page, 1),
    limit: positiveNumber(query.limit, 20),
  };
}

/** Case Type workspace and Case registration lookups. */
export const caseTypesApi = {
  list(
    query: CaseTypeListQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<CaseTypeResponseDto>> {
    return apiRequest<PaginatedResponse<CaseTypeResponseDto>>('/case-types', {
      query: compact({
        ...pageQuery(query),
        department_id: optionalId(query.department_id),
        is_active: query.is_active === '' ? undefined : query.is_active,
        search: query.search || undefined,
      }),
      signal,
    });
  },

  get(
    id: number,
    signal?: AbortSignal,
  ): Promise<CaseTypeResponseDto> {
    return apiRequest<CaseTypeResponseDto>(`/case-types/${id}`, { signal });
  },

  create(body: CreateCaseTypeBody): Promise<CaseTypeResponseDto> {
    return apiRequest<CaseTypeResponseDto>('/case-types', {
      method: 'POST',
      body,
    });
  },

  update(
    id: number,
    body: UpdateCaseTypeBody,
  ): Promise<CaseTypeResponseDto> {
    return apiRequest<CaseTypeResponseDto>(`/case-types/${id}`, {
      method: 'PATCH',
      body,
    });
  },

  activate(id: number, body: CaseTypeStatusBody): Promise<CaseTypeResponseDto> {
    return apiRequest<CaseTypeResponseDto>(`/case-types/${id}/activate`, {
      method: 'PATCH',
      body,
    });
  },

  deactivate(
    id: number,
    body: CaseTypeStatusBody,
  ): Promise<CaseTypeResponseDto> {
    return apiRequest<CaseTypeResponseDto>(`/case-types/${id}/deactivate`, {
      method: 'PATCH',
      body,
    });
  },
};

export const casesApi = {
  /** GET /api/cases — scope-filtered, paginated case ledger. */
  list(
    query: CaseListQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<CaseRecord>> {
    return apiRequest<PaginatedResponse<CaseRecord>>('/cases', {
      query: compact({
        ...pageQuery(query),
        ...dateQuery(query),
        case_number: query.case_number || undefined,
        title: query.title || undefined,
        status: query.status || undefined,
        case_type_id: optionalId(query.case_type_id),
        numbering_year: optionalId(query.numbering_year),
        sequence_no: optionalId(query.sequence_no),
        department_id: optionalId(query.department_id),
        section_id: optionalId(query.section_id),
        assignee_id: optionalId(query.assignee_id),
      }),
      signal,
    });
  },

  /** GET /api/cases/:id */
  get(id: number, signal?: AbortSignal): Promise<CaseRecord> {
    return apiRequest<CaseRecord>(`/cases/${id}`, { signal });
  },

  /** GET /api/cases/:id/history — status transitions, newest first. */
  history(
    id: number,
    query: HistoryListQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<CaseStatusHistory>> {
    return apiRequest<PaginatedResponse<CaseStatusHistory>>(
      `/cases/${id}/history`,
      {
        query: compact({
          ...pageQuery(query),
          ...dateQuery(query),
          status: query.status || undefined,
          actor_id: optionalId(query.actor_id),
        }),
        signal,
      },
    );
  },

  /** GET /api/cases/:id/due-date-history — UTC due-date changes, newest first. */
  dueDateHistory(
    id: number,
    query: DueDateHistoryQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<CaseDueDateHistory>> {
    return apiRequest<PaginatedResponse<CaseDueDateHistory>>(
      `/cases/${id}/due-date-history`,
      {
        query: compact({ ...pageQuery(query), ...dateQuery(query) }),
        signal,
      },
    );
  },

  /** GET /api/cases/:id/assignments — assignment history, newest first. */
  assignments(
    id: number,
    query: HistoryListQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<CaseAssignmentHistory>> {
    return apiRequest<PaginatedResponse<CaseAssignmentHistory>>(
      `/cases/${id}/assignments`,
      {
        query: compact({
          ...pageQuery(query),
          ...dateQuery(query),
          actor_id: optionalId(query.actor_id),
          assignee_id: optionalId(query.assignee_id),
        }),
        signal,
      },
    );
  },

  /** GET /api/cases/:id/files — case files for one case. */
  files(
    id: number,
    query: CaseFileListQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<CaseFileRecord>> {
    return apiRequest<PaginatedResponse<CaseFileRecord>>(`/cases/${id}/files`, {
      query: compact({
        ...pageQuery(query),
        ...dateQuery(query),
        file_number: query.file_number || undefined,
        file_name: query.file_name || undefined,
        status: query.status || undefined,
      }),
      signal,
    });
  },

  /** POST /api/cases — Staff, Officer, and Assistant Secretary; server resolves Staff scope. */
  create(body: CreateCaseBody): Promise<CaseRecord> {
    return apiRequest<CaseRecord>('/cases', { method: 'POST', body });
  },

  /** PATCH /api/cases/:id */
  update(id: number, body: UpdateCaseBody): Promise<CaseRecord> {
    return apiRequest<CaseRecord>(`/cases/${id}`, { method: 'PATCH', body });
  },

  /** PATCH /api/cases/:id/assign */
  assign(id: number, body: AssignCaseBody): Promise<CaseRecord> {
    return apiRequest<CaseRecord>(`/cases/${id}/assign`, {
      method: 'PATCH',
      body,
    });
  },

  /** PATCH /api/cases/:id/unassign */
  unassign(id: number, body: UnassignCaseBody): Promise<CaseRecord> {
    return apiRequest<CaseRecord>(`/cases/${id}/unassign`, {
      method: 'PATCH',
      body,
    });
  },

  /** PATCH /api/cases/:id/status — rejects terminal/illegal transitions. */
  changeStatus(
    id: number,
    body: ChangeCaseStatusBody,
  ): Promise<CaseRecord> {
    return apiRequest<CaseRecord>(`/cases/${id}/status`, {
      method: 'PATCH',
      body,
    });
  },

  /** POST /api/cases/:id/cancellation-requests — Staff requests cancellation. */
  requestCancellation(id: number, reason: string): Promise<CaseCancellationRequest> {
    return apiRequest<CaseCancellationRequest>(`/cases/${id}/cancellation-requests`, {
      method: 'POST',
      body: { reason },
    });
  },

  /** GET /api/cases/cancellation-requests — pending requests for the Officer's Section. */
  cancellationRequests(signal?: AbortSignal): Promise<CaseCancellationRequest[]> {
    return apiRequest<CaseCancellationRequest[]>('/cases/cancellation-requests', { signal });
  },

  /** PATCH /api/cases/cancellation-requests/:requestId — Officer decision. */
  reviewCancellationRequest(
    requestId: number,
    decision: 'approved' | 'rejected',
    decisionReason: string,
  ): Promise<CaseCancellationRequest> {
    return apiRequest<CaseCancellationRequest>(`/cases/cancellation-requests/${requestId}`, {
      method: 'PATCH',
      body: { decision, decision_reason: decisionReason },
    });
  },
};

export const caseFilesApi = {
  /** GET /api/case-files — scope-filtered, paginated metadata ledger. */
  list(
    query: CaseFileListQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<CaseFileRecord>> {
    return apiRequest<PaginatedResponse<CaseFileRecord>>('/case-files', {
      query: compact({
        ...pageQuery(query),
        ...dateQuery(query),
        file_number: query.file_number || undefined,
        file_name: query.file_name || undefined,
        case_id: optionalId(query.case_id),
        department_id: optionalId(query.department_id),
        section_id: optionalId(query.section_id),
        created_by: optionalId(query.created_by),
        status: query.status || undefined,
        priority: query.priority || undefined,
      }),
      signal,
    });
  },

  /** GET /api/case-files/:id */
  get(id: number, signal?: AbortSignal): Promise<CaseFileRecord> {
    return apiRequest<CaseFileRecord>(`/case-files/${id}`, { signal });
  },

  /** GET /api/case-files/:id/history */
  history(
    id: number,
    query: HistoryListQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<CaseFileStatusHistory>> {
    return apiRequest<PaginatedResponse<CaseFileStatusHistory>>(
      `/case-files/${id}/history`,
      {
        query: compact({
          ...pageQuery(query),
          ...dateQuery(query),
          status: query.status || undefined,
          actor_id: optionalId(query.actor_id),
        }),
        signal,
      },
    );
  },

  /** GET /api/case-files/:id/due-date-history — UTC due-date changes. */
  dueDateHistory(
    id: number,
    query: DueDateHistoryQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<CaseFileDueDateHistory>> {
    return apiRequest<PaginatedResponse<CaseFileDueDateHistory>>(
      `/case-files/${id}/due-date-history`,
      {
        query: compact({ ...pageQuery(query), ...dateQuery(query) }),
        signal,
      },
    );
  },

  /** GET /api/case-files/:id/ownership-history */
  ownershipHistory(id: number, signal?: AbortSignal): Promise<CaseFileOwnershipHistory[]> {
    return apiRequest<CaseFileOwnershipHistory[]>(`/case-files/${id}/ownership-history`, { signal });
  },

  /** GET /api/case-files/:id/transfer-targets — active Sections in the same Department. */
  transferTargets(id: number, signal?: AbortSignal): Promise<CaseFileTransferTarget[]> {
    return apiRequest<CaseFileTransferTarget[]>(`/case-files/${id}/transfer-targets`, { signal });
  },

  /** POST /api/case-files/:id/transfer — Officer only. */
  transfer(id: number, body: TransferCaseFileBody): Promise<CaseFileRecord> {
    return apiRequest<CaseFileRecord>(`/case-files/${id}/transfer`, { method: 'POST', body });
  },

  /** POST /api/case-files — metadata only; no binary upload yet. */
  create(body: CreateCaseFileBody): Promise<CaseFileRecord> {
    return apiRequest<CaseFileRecord>('/case-files', { method: 'POST', body });
  },

  /** PATCH /api/case-files/:id — creator or case manager only. */
  update(
    id: number,
    body: UpdateCaseFileBody,
  ): Promise<CaseFileRecord> {
    return apiRequest<CaseFileRecord>(`/case-files/${id}`, {
      method: 'PATCH',
      body,
    });
  },

  /** PATCH /api/case-files/:id/status — advisory workflow targets only. */
  changeStatus(
    id: number,
    body: ChangeCaseFileStatusBody,
  ): Promise<CaseFileRecord> {
    return apiRequest<CaseFileRecord>(`/case-files/${id}/status`, {
      method: 'PATCH',
      body,
    });
  },
};
