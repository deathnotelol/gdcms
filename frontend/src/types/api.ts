/** Exact pagination metadata returned by every paginated GDCMS endpoint. */
export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

/** Universal paginated envelope used across the backend modules. */
export interface PaginatedResponse<T> {
  data: T[];
  pagination: PaginationMeta;
}

/** Nest 10 default error body (message may be a string or validation array). */
export interface ApiErrorPayload {
  statusCode?: number;
  message?: string | string[];
  error?: string;
}

export type QueryParamValue = string | number | boolean | null | undefined;
export type QueryParams = Record<string, QueryParamValue>;
