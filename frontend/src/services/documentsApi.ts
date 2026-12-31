import {
  apiRequest,
  apiRequestBlob,
  apiUpload,
  type ApiBlobResponse,
} from '../lib/api';
import { buildDateRangeQuery } from '../lib/date';
import type {
  PaginatedResponse,
  QueryParamValue,
  QueryParams,
} from '../types/api';
import type {
  ChangeDocumentStatusBody,
  ChangeIncomingLetterStatusBody,
  CreateIncomingLetterBody,
  DocumentListQuery,
  DocumentRecord,
  DocumentVersion,
  DocumentVersionQuery,
  IncomingLetter,
  IncomingLetterHistoryQuery,
  IncomingLetterListQuery,
  IncomingLetterRoutingQuery,
  RenameDocumentBody,
  RouteIncomingLetterBody,
  UpdateDocumentBody,
  UpdateDocumentVersionOcrBody,
  UpdateIncomingLetterBody,
  UploadDocumentBody,
  UploadDocumentVersionBody,
} from '../types/documents';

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

function dateQuery(range: {
  fromDate: string;
  toDate: string;
}): QueryParams {
  return buildDateRangeQuery(range);
}

function stringValue(value: QueryParamValue | undefined): string {
  return typeof value === 'string'
    ? value
    : value === undefined
      ? ''
      : String(value);
}

function positiveNumber(
  value: QueryParamValue | undefined,
  fallback: number,
): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function queryId(value: QueryParamValue | undefined): number | '' {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : '';
}

function toFormData(
  body: UploadDocumentBody | UploadDocumentVersionBody,
  file: File,
): FormData {
  const form = new FormData();
  form.append('file', file);
  for (const [key, value] of Object.entries(body)) {
    if (value === undefined || value === null || value === '') {
      continue;
    }
    form.append(key, String(value));
  }
  return form;
}

/* -------------------------------------------------------------------------- */
/* Query normalizers                                                          */
/* -------------------------------------------------------------------------- */

export function normalizeIncomingLetterListQuery(
  query: QueryParams,
): IncomingLetterListQuery {
  return {
    search: stringValue(query.search),
    status: stringValue(query.status) as IncomingLetterListQuery['status'],
    classification: stringValue(
      query.classification,
    ) as IncomingLetterListQuery['classification'],
    department_id: queryId(query.department_id),
    section_id: queryId(query.section_id),
    case_id: queryId(query.case_id),
    fromDate: stringValue(query.fromDate),
    toDate: stringValue(query.toDate),
    page: positiveNumber(query.page, 1),
    limit: positiveNumber(query.limit, 20),
  };
}

export function normalizeIncomingLetterHistoryQuery(
  query: QueryParams,
): IncomingLetterHistoryQuery {
  return {
    status: stringValue(query.status) as IncomingLetterHistoryQuery['status'],
    actor_id: queryId(query.actor_id),
    fromDate: stringValue(query.fromDate),
    toDate: stringValue(query.toDate),
    page: positiveNumber(query.page, 1),
    limit: positiveNumber(query.limit, 20),
  };
}

export function normalizeIncomingLetterRoutingQuery(
  query: QueryParams,
): IncomingLetterRoutingQuery {
  return {
    actor_id: queryId(query.actor_id),
    department_id: queryId(query.department_id),
    section_id: queryId(query.section_id),
    case_id: queryId(query.case_id),
    fromDate: stringValue(query.fromDate),
    toDate: stringValue(query.toDate),
    page: positiveNumber(query.page, 1),
    limit: positiveNumber(query.limit, 20),
  };
}

export function normalizeDocumentListQuery(
  query: QueryParams,
): DocumentListQuery {
  return {
    case_number: stringValue(query.case_number),
    case_file_number: stringValue(query.case_file_number),
    title: stringValue(query.title),
    original_filename: stringValue(query.original_filename),
    status: stringValue(query.status) as DocumentListQuery['status'],
    classification: stringValue(
      query.classification,
    ) as DocumentListQuery['classification'],
    incoming_letter_id: queryId(query.incoming_letter_id),
    case_id: queryId(query.case_id),
    case_file_id: queryId(query.case_file_id),
    department_id: queryId(query.department_id),
    section_id: queryId(query.section_id),
    fromDate: stringValue(query.fromDate),
    toDate: stringValue(query.toDate),
    page: positiveNumber(query.page, 1),
    limit: positiveNumber(query.limit, 20),
  };
}

export function normalizeDocumentVersionQuery(
  query: QueryParams,
): DocumentVersionQuery {
  return {
    classification: stringValue(
      query.classification,
    ) as DocumentVersionQuery['classification'],
    version_number: queryId(query.version_number),
    uploaded_by: queryId(query.uploaded_by),
    fromDate: stringValue(query.fromDate),
    toDate: stringValue(query.toDate),
    page: positiveNumber(query.page, 1),
    limit: positiveNumber(query.limit, 20),
  };
}

/* -------------------------------------------------------------------------- */
/* Incoming letters                                                           */
/* -------------------------------------------------------------------------- */

export const incomingLettersApi = {
  /** GET /api/incoming-letters — scope-filtered, paginated letter ledger. */
  list(
    query: IncomingLetterListQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<IncomingLetter>> {
    return apiRequest<PaginatedResponse<IncomingLetter>>(
      '/incoming-letters',
      {
        query: compact({
          ...pageQuery(query),
          ...dateQuery(query),
          status: query.status || undefined,
          classification: query.classification || undefined,
          department_id: optionalId(query.department_id),
          section_id: optionalId(query.section_id),
          case_id: optionalId(query.case_id),
        }),
        signal,
      },
    );
  },

  /** GET /api/incoming-letters/:id — includes populated history arrays. */
  get(id: number, signal?: AbortSignal): Promise<IncomingLetter> {
    return apiRequest<IncomingLetter>(`/incoming-letters/${id}`, { signal });
  },

  /** GET /api/incoming-letters/:id/status-history */
  statusHistory(
    id: number,
    query: IncomingLetterHistoryQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<IncomingLetter['status_history'][number]>> {
    return apiRequest<
      PaginatedResponse<IncomingLetter['status_history'][number]>
    >(`/incoming-letters/${id}/status-history`, {
      query: compact({
        ...pageQuery(query),
        ...dateQuery(query),
        status: query.status || undefined,
        actor_id: optionalId(query.actor_id),
      }),
      signal,
    });
  },

  /** GET /api/incoming-letters/:id/routing-history */
  routingHistory(
    id: number,
    query: IncomingLetterRoutingQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<IncomingLetter['routing_history'][number]>> {
    return apiRequest<
      PaginatedResponse<IncomingLetter['routing_history'][number]>
    >(`/incoming-letters/${id}/routing-history`, {
      query: compact({
        ...pageQuery(query),
        ...dateQuery(query),
        actor_id: optionalId(query.actor_id),
        department_id: optionalId(query.department_id),
        section_id: optionalId(query.section_id),
        case_id: optionalId(query.case_id),
      }),
      signal,
    });
  },

  /** POST /api/incoming-letters — routine roles only, enforced server-side. */
  create(body: CreateIncomingLetterBody): Promise<IncomingLetter> {
    return apiRequest<IncomingLetter>('/incoming-letters', {
      method: 'POST',
      body,
    });
  },

  /** PATCH /api/incoming-letters/:id */
  update(
    id: number,
    body: UpdateIncomingLetterBody,
  ): Promise<IncomingLetter> {
    return apiRequest<IncomingLetter>(`/incoming-letters/${id}`, {
      method: 'PATCH',
      body,
    });
  },

  /** PATCH /api/incoming-letters/:id/route */
  route(id: number, body: RouteIncomingLetterBody): Promise<IncomingLetter> {
    return apiRequest<IncomingLetter>(`/incoming-letters/${id}/route`, {
      method: 'PATCH',
      body,
    });
  },

  /** PATCH /api/incoming-letters/:id/status */
  changeStatus(
    id: number,
    body: ChangeIncomingLetterStatusBody,
  ): Promise<IncomingLetter> {
    return apiRequest<IncomingLetter>(`/incoming-letters/${id}/status`, {
      method: 'PATCH',
      body,
    });
  },
};

/* -------------------------------------------------------------------------- */
/* Documents                                                                  */
/* -------------------------------------------------------------------------- */

export interface CrossSectionAccessRequest {
  id: number;
  document_id: number;
  department_id: number;
  owner_section_id: number;
  requester_section_id: number;
  requested_by: number;
  is_requester?: boolean;
  is_owner_section_request?: boolean;
  status: 'pending' | 'approved' | 'rejected' | 'revoked';
  granted_days: number;
  reason: string;
  reviewed_by: number | null;
  reviewed_at: string | null;
  decision_reason: string | null;
  expires_at: string | null;
  renewal_of_id: number | null;
  revoked_at: string | null;
  revocation_reason: string | null;
  created_at: string;
  document?: { id: number; document_number: string; title: string; classification: string };
  ownerSection?: { id: number; name: string };
  requesterSection?: { id: number; name: string };
}

export const crossSectionDocumentAccessApi = {
  list(documentId: number): Promise<CrossSectionAccessRequest[]> {
    return apiRequest<CrossSectionAccessRequest[]>('/documents/access-requests', { query: { document_id: documentId } });
  },
  request(documentId: number, reason: string): Promise<CrossSectionAccessRequest> {
    return apiRequest<CrossSectionAccessRequest>(`/documents/${documentId}/access-requests`, { method: 'POST', body: { reason } });
  },
  approve(requestId: number, duration_days: number, reason: string): Promise<CrossSectionAccessRequest> {
    return apiRequest<CrossSectionAccessRequest>(`/documents/access-requests/${requestId}/approve`, { method: 'PATCH', body: { duration_days, reason } });
  },
  reject(requestId: number, reason: string): Promise<CrossSectionAccessRequest> {
    return apiRequest<CrossSectionAccessRequest>(`/documents/access-requests/${requestId}/reject`, { method: 'PATCH', body: { reason } });
  },
  renew(requestId: number, reason: string): Promise<CrossSectionAccessRequest> {
    return apiRequest<CrossSectionAccessRequest>(`/documents/access-requests/${requestId}/renew`, { method: 'PATCH', body: { reason } });
  },
  revoke(requestId: number, reason: string): Promise<CrossSectionAccessRequest> {
    return apiRequest<CrossSectionAccessRequest>(`/documents/access-requests/${requestId}/revoke`, { method: 'PATCH', body: { reason } });
  },
};

export const documentsApi = {
  /** GET /api/documents — scope-filtered document ledger. */
  list(
    query: DocumentListQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<DocumentRecord>> {
    return apiRequest<PaginatedResponse<DocumentRecord>>('/documents', {
      query: compact({
        ...pageQuery(query),
        ...dateQuery(query),
        case_number: query.case_number || undefined,
        case_file_number: query.case_file_number || undefined,
        title: query.title || undefined,
        original_filename: query.original_filename || undefined,
        status: query.status || undefined,
        classification: query.classification || undefined,
        incoming_letter_id: optionalId(query.incoming_letter_id),
        case_id: optionalId(query.case_id),
        case_file_id: optionalId(query.case_file_id),
        department_id: optionalId(query.department_id),
        section_id: optionalId(query.section_id),
      }),
      signal,
    });
  },

  /** GET /api/documents/:id — includes immutable versions. */
  get(id: number, signal?: AbortSignal): Promise<DocumentRecord> {
    return apiRequest<DocumentRecord>(`/documents/${id}`, { signal });
  },

  /** GET /api/documents/:id/versions — newest version first. */
  versions(
    id: number,
    query: DocumentVersionQuery,
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<DocumentVersion>> {
    return apiRequest<PaginatedResponse<DocumentVersion>>(
      `/documents/${id}/versions`,
      {
        query: compact({
          ...pageQuery(query),
          ...dateQuery(query),
          classification: query.classification || undefined,
          version_number: optionalId(query.version_number),
          uploaded_by: optionalId(query.uploaded_by),
        }),
        signal,
      },
    );
  },

  /** GET /api/documents/:id/file — authenticated file bytes. */
  downloadFile(
    id: number,
    reason: string,
    signal?: AbortSignal,
  ): Promise<ApiBlobResponse> {
    return apiRequestBlob(`/documents/${id}/file`, {
      query: compact({ reason }),
      signal,
    });
  },

  /** GET /api/documents/:id/versions/:versionId/file */
  downloadVersionFile(
    id: number,
    versionId: number,
    reason: string,
    signal?: AbortSignal,
  ): Promise<ApiBlobResponse> {
    return apiRequestBlob(`/documents/${id}/versions/${versionId}/file`, {
      query: compact({ reason }),
      signal,
    });
  },

  /** GET /api/documents/:id/preview — authenticated inline preview bytes. */
  previewFile(
    id: number,
    reason?: string,
    signal?: AbortSignal,
  ): Promise<ApiBlobResponse> {
    return apiRequestBlob(`/documents/${id}/preview`, {
      query: compact({ reason }),
      signal,
    });
  },

  /** GET /api/documents/:id/versions/:versionId/preview */
  previewVersionFile(
    id: number,
    versionId: number,
    reason?: string,
    signal?: AbortSignal,
  ): Promise<ApiBlobResponse> {
    return apiRequestBlob(`/documents/${id}/versions/${versionId}/preview`, {
      query: compact({ reason }),
      signal,
    });
  },

  /** POST /api/documents/upload — multipart upload with real file bytes. */
  upload(
    body: UploadDocumentBody,
    file: File,
    onProgress?: (percent: number) => void,
    signal?: AbortSignal,
  ): Promise<DocumentRecord> {
    return apiUpload<DocumentRecord>('/documents/upload', toFormData(body, file), {
      onProgress,
      signal,
    });
  },

  /** POST /api/documents/:id/versions/upload — immutable new version. */
  uploadVersion(
    id: number,
    body: UploadDocumentVersionBody,
    file: File,
    onProgress?: (percent: number) => void,
    signal?: AbortSignal,
  ): Promise<DocumentRecord> {
    return apiUpload<DocumentRecord>(
      `/documents/${id}/versions/upload`,
      toFormData(body, file),
      { onProgress, signal },
    );
  },

  /** PATCH /api/documents/:id/rename — human-facing title only. */
  rename(id: number, body: RenameDocumentBody): Promise<DocumentRecord> {
    return apiRequest<DocumentRecord>(`/documents/${id}/rename`, {
      method: 'PATCH',
      body,
    });
  },

  /**
   * PATCH /api/documents/:id/versions/:versionId/ocr
   * Server-side OCR metadata only. Normal user UI must stay read-only.
   */
  updateVersionOcr(
    id: number,
    versionId: number,
    body: UpdateDocumentVersionOcrBody,
  ): Promise<DocumentVersion> {
    return apiRequest<DocumentVersion>(
      `/documents/${id}/versions/${versionId}/ocr`,
      { method: 'PATCH', body },
    );
  },

  /** PATCH /api/documents/:id */
  update(id: number, body: UpdateDocumentBody): Promise<DocumentRecord> {
    return apiRequest<DocumentRecord>(`/documents/${id}`, {
      method: 'PATCH',
      body,
    });
  },

  /** PATCH /api/documents/:id/status */
  changeStatus(
    id: number,
    body: ChangeDocumentStatusBody,
  ): Promise<DocumentRecord> {
    return apiRequest<DocumentRecord>(`/documents/${id}/status`, {
      method: 'PATCH',
      body,
    });
  },
};
