import { apiRequest } from '../lib/api';
import { buildDateRangeQuery } from '../lib/date';
import type {
  PaginatedResponse,
  QueryParamValue,
  QueryParams,
} from '../types/api';
import type {
  CreateDocumentClassificationRequestBody,
  CreateSubmissionBody,
  ResubmitSubmissionDto,
  RouteSubmissionBody,
  SubmissionDecisionBody,
  SubmissionHistoryQuery,
  SubmissionLineageSummary,
  SubmissionListQuery,
  SubmissionRecord,
  SubmissionRoutingHistory,
  SubmissionStatusHistory,
} from '../types/submissions';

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

function dateQuery(query: { fromDate?: string; toDate?: string }): QueryParams {
  return buildDateRangeQuery({
    fromDate: query.fromDate ?? '',
    toDate: query.toDate ?? '',
  });
}

function stringValue(value: QueryParamValue | undefined): string {
  return typeof value === 'string'
    ? value
    : value === undefined
      ? ''
      : String(value);
}

function queryId(value: QueryParamValue | undefined): number | '' {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : '';
}

function positiveNumber(
  value: QueryParamValue | undefined,
  fallback: number,
): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

export function normalizeSubmissionListQuery(
  query: QueryParams,
): SubmissionListQuery {
  return {
    search: stringValue(query.search),
    status: stringValue(query.status) as SubmissionListQuery['status'],
    submission_type: stringValue(
      query.submission_type,
    ) as SubmissionListQuery['submission_type'],
    classification: stringValue(
      query.classification,
    ) as SubmissionListQuery['classification'],
    case_id: queryId(query.case_id),
    case_file_id: queryId(query.case_file_id),
    document_id: queryId(query.document_id),
    department_id: queryId(query.department_id),
    section_id: queryId(query.section_id),
    fromDate: stringValue(query.fromDate),
    toDate: stringValue(query.toDate),
    page: positiveNumber(query.page, 1),
    limit: positiveNumber(query.limit, 20),
  };
}

export function normalizeSubmissionHistoryQuery(
  query: QueryParams,
): SubmissionHistoryQuery {
  return {
    status: stringValue(query.status) as SubmissionHistoryQuery['status'],
    actor_id: queryId(query.actor_id),
    to_department_id: queryId(query.to_department_id),
    to_section_id: queryId(query.to_section_id),
    to_assignee_id: queryId(query.to_assignee_id),
    fromDate: stringValue(query.fromDate),
    toDate: stringValue(query.toDate),
    page: positiveNumber(query.page, 1),
    limit: positiveNumber(query.limit, 20),
  };
}

export const submissionsApi = {
  /** POST /api/submissions/document-classification-requests */
  createDocumentClassificationRequest(
    body: CreateDocumentClassificationRequestBody,
  ): Promise<SubmissionRecord> {
    return apiRequest<SubmissionRecord>('/submissions/document-classification-requests', {
      method: 'POST',
      body,
    });
  },

  /** POST /api/submissions */
  create(body: CreateSubmissionBody): Promise<SubmissionRecord> {
    return apiRequest<SubmissionRecord>('/submissions', {
      method: 'POST',
      body,
    });
  },

  /** GET /api/submissions */
  list(
    query: SubmissionListQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<SubmissionRecord>> {
    return apiRequest<PaginatedResponse<SubmissionRecord>>('/submissions', {
      query: compact({
        ...pageQuery(query),
        ...dateQuery(query),
        status: query.status || undefined,
        submission_type: query.submission_type || undefined,
        classification: query.classification || undefined,
        case_id: optionalId(query.case_id),
        case_file_id: optionalId(query.case_file_id),
        document_id: optionalId(query.document_id),
        department_id: optionalId(query.department_id),
        section_id: optionalId(query.section_id),
      }),
      signal,
    });
  },

  /** GET /api/submissions/:id */
  get(id: number, signal?: AbortSignal): Promise<SubmissionRecord> {
    return apiRequest<SubmissionRecord>(`/submissions/${id}`, { signal });
  },

  /** Alias for statusHistory; supports generic history panels. */
  history(
    id: number,
    query: SubmissionHistoryQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<SubmissionStatusHistory>> {
    return apiRequest<PaginatedResponse<SubmissionStatusHistory>>(
      `/submissions/${id}/status-history`,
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

  /** GET /api/submissions/:id/status-history */
  statusHistory(
    id: number,
    query: SubmissionHistoryQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<SubmissionStatusHistory>> {
    return apiRequest<PaginatedResponse<SubmissionStatusHistory>>(
      `/submissions/${id}/status-history`,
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

  /** GET /api/submissions/:id/routing-history */
  routingHistory(
    id: number,
    query: SubmissionHistoryQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<SubmissionRoutingHistory>> {
    return apiRequest<PaginatedResponse<SubmissionRoutingHistory>>(
      `/submissions/${id}/routing-history`,
      {
        query: compact({
          ...pageQuery(query),
          ...dateQuery(query),
          actor_id: optionalId(query.actor_id),
          to_department_id: optionalId(query.to_department_id),
          to_section_id: optionalId(query.to_section_id),
          to_assignee_id: optionalId(query.to_assignee_id),
        }),
        signal,
      },
    );
  },

  /** GET /api/submissions/:id/lineage — safe parent/supersedes summaries. */
  lineage(
    id: number,
    query: SubmissionHistoryQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<SubmissionLineageSummary>> {
    return apiRequest<PaginatedResponse<SubmissionLineageSummary>>(
      `/submissions/${id}/lineage`,
      {
        query: compact({ ...pageQuery(query), ...dateQuery(query) }),
        signal,
      },
    );
  },

  /** POST /api/submissions/:id/resubmit — new immutable version. */
  resubmit(
    id: number,
    body: ResubmitSubmissionDto,
  ): Promise<SubmissionRecord> {
    return apiRequest<SubmissionRecord>(`/submissions/${id}/resubmit`, {
      method: 'POST',
      body,
    });
  },

  /** POST /api/submissions/:id/submit */
  submit(id: number, body: SubmissionDecisionBody): Promise<SubmissionRecord> {
    return apiRequest<SubmissionRecord>(`/submissions/${id}/submit`, {
      method: 'POST',
      body,
    });
  },

  /** PATCH /api/submissions/:id/route */
  route(id: number, body: RouteSubmissionBody): Promise<SubmissionRecord> {
    return apiRequest<SubmissionRecord>(`/submissions/${id}/route`, {
      method: 'PATCH',
      body,
    });
  },

  /** Decision endpoints: approve / reject / return / cancel. */
  approve(
    id: number,
    body: SubmissionDecisionBody,
  ): Promise<SubmissionRecord> {
    return apiRequest<SubmissionRecord>(`/submissions/${id}/approve`, {
      method: 'PATCH',
      body,
    });
  },

  reject(id: number, body: SubmissionDecisionBody): Promise<SubmissionRecord> {
    return apiRequest<SubmissionRecord>(`/submissions/${id}/reject`, {
      method: 'PATCH',
      body,
    });
  },

  returnToSubmitter(
    id: number,
    body: SubmissionDecisionBody,
  ): Promise<SubmissionRecord> {
    return apiRequest<SubmissionRecord>(`/submissions/${id}/return`, {
      method: 'PATCH',
      body,
    });
  },

  cancel(id: number, body: SubmissionDecisionBody): Promise<SubmissionRecord> {
    return apiRequest<SubmissionRecord>(`/submissions/${id}/cancel`, {
      method: 'PATCH',
      body,
    });
  },
};
