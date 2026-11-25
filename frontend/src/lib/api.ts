import { t } from './i18n';
import type {
  ApiErrorPayload,
  PaginatedResponse,
  PaginationMeta,
  QueryParams,
} from '../types/api';
import type { LoginResponse } from '../types/auth';
import { localizeMap } from './i18n';

/**
 * Central API client for the Nest backend.
 *
 * Default base is same-origin `/api`. In development, Vite proxies `/api` to
 * `http://localhost:3100`. Deployments behind `/gdcms` can override the base
 * with VITE_API_BASE_URL (see .env.example).
 */
const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
export const API_BASE_URL = (
  configuredBaseUrl && configuredBaseUrl.length > 0
    ? configuredBaseUrl
    : '/api'
).replace(/\/+$/, '');

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiRequestOptions {
  method?: HttpMethod;
  body?: unknown;
  query?: QueryParams;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Login is public; do not attach or react to an expired bearer token. */
  skipAuth?: boolean;
  /** Used when the server supplies no usable message. */
  fallbackErrorMessage?: string;
}

export interface ApiUploadOptions {
  query?: QueryParams;
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
  fallbackErrorMessage?: string;
}

export interface ApiBlobResponse {
  blob: Blob;
  filename: string;
  mimeType: string;
}

export class ApiError extends Error {
  readonly status: number | null;
  readonly payload: ApiErrorPayload | null;
  readonly messages: string[];

  constructor(
    message: string,
    status: number | null = null,
    payload: ApiErrorPayload | null = null,
    messages: string[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
    this.messages = messages;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

let getAccessToken: () => string | null = () => null;
let handleUnauthorized: (() => void) | null = null;

/** Wired once by AuthProvider so every request uses the current session. */
export function configureApi(options: {
  getToken?: () => string | null;
  onUnauthorized?: (() => void) | null;
}): void {
  if (options.getToken) {
    getAccessToken = options.getToken;
  }
  if (options.onUnauthorized !== undefined) {
    handleUnauthorized = options.onUnauthorized;
  }
}

const STATUS_FALLBACKS: Record<number, string> = localizeMap({
  400: 'တောင်းဆိုချက် မမှန်ကန်ပါ။ အချက်အလက်များကို ပြန်လည်စစ်ဆေးပါ။',
  401: 'အစည်းအဝေး သက်တမ်းကုန်ပါသည်။ ထပ်မံဝင်ရောက်ပါ။',
  403: 'ဤလုပ်ဆောင်ချက်အတွက် ခွင့်ပြုချက် မရှိပါ။',
  404: 'တောင်းဆိုထားသော အချက်အလက် မတွေ့ပါ။',
  409: 'ဤလုပ်ဆောင်ချက်သည် ရှိပြီးသား အချက်အလက်နှင့် ကွဲလွဲနေပါသည်။',
  422: 'တောင်းဆိုချက်ကို လုပ်ဆောင်၍ မရပါ။',
  500: 'ဆာဗာတွင် ချို့ယွင်းချက် ဖြစ်ပွားနေသည်။ နောက်မှ ထပ်ကြိုးစားပါ။',
});

function fallbackForStatus(status: number): string {
  return STATUS_FALLBACKS[status] ?? t("တောင်းဆိုချက် မအောင်မြင်ပါ။ ထပ်ကြိုးစားပါ။");
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : null;
}

function extractMessages(payload: unknown, fallback: string): string[] {
  if (typeof payload === 'string' && payload.trim()) {
    return [payload.trim()];
  }

  const record = asRecord(payload);
  if (record && 'message' in record) {
    const message = record.message;
    if (typeof message === 'string' && message.trim()) {
      return [message.trim()];
    }
    if (Array.isArray(message)) {
      const messages = message
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean);
      if (messages.length > 0) {
        return messages;
      }
    }
  }

  return [fallback];
}

function buildUrl(path: string, query?: QueryParams): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(
    `${API_BASE_URL}${normalizedPath}`,
    window.location.origin,
  );

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === null || value === undefined) {
        continue;
      }
      url.searchParams.set(key, String(value));
    }
  }

  return url.toString();
}

function parsePayloadText(text: string): unknown {
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

async function readPayload(response: Response): Promise<unknown> {
  return parsePayloadText(await response.text());
}

function authorizationHeaders(): Record<string, string> {
  const token = getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function rejectApiResponse(status: number, payload: unknown, fallback: string): never {
  const messages = extractMessages(payload, fallback);
  if (status === 401) {
    handleUnauthorized?.();
  }
  throw new ApiError(
    messages.join(' '),
    status,
    asRecord(payload) as ApiErrorPayload | null,
    messages,
  );
}

/** Send a request and consistently normalise network, auth, and API errors. */
export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const {
    method = 'GET',
    body,
    query,
    headers: customHeaders,
    signal,
    skipAuth = false,
    fallbackErrorMessage,
  } = options;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...customHeaders,
  };

  if (body !== undefined && !(typeof FormData !== 'undefined' && body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  if (!skipAuth) {
    const token = getAccessToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers,
      body:
        body === undefined
          ? undefined
          : typeof FormData !== 'undefined' && body instanceof FormData
            ? body
            : JSON.stringify(body),
      signal,
    });
  } catch (caught) {
    if (caught instanceof DOMException && caught.name === 'AbortError') {
      throw caught;
    }
    throw new ApiError(
      t("ဆာဗာသို့ မရောက်နိုင်ပါ။ ချိတ်ဆက်မှုကို စစ်ဆေးပြီး ထပ်ကြိုးစားပါ။"),
    );
  }

  const payload = await readPayload(response);

  if (!response.ok) {
    const messages = extractMessages(
      payload,
      fallbackErrorMessage ?? fallbackForStatus(response.status),
    );

    if (response.status === 401 && !skipAuth) {
      handleUnauthorized?.();
    }

    throw new ApiError(
      messages.join(' '),
      response.status,
      asRecord(payload) as ApiErrorPayload | null,
      messages,
    );
  }

  return payload as T;
}

/**
 * Multipart upload with real progress reporting. FormData must not receive a
 * manual Content-Type header; the browser supplies the boundary.
 */
export function apiUpload<T>(
  path: string,
  formData: FormData,
  options: ApiUploadOptions = {},
): Promise<T> {
  const { query, signal, onProgress, fallbackErrorMessage } = options;

  return new Promise<T>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open('POST', buildUrl(path, query), true);
    xhr.setRequestHeader('Accept', 'application/json');

    const auth = authorizationHeaders();
    if (auth.Authorization) {
      xhr.setRequestHeader('Authorization', auth.Authorization);
    }

    xhr.upload.onprogress = (event) => {
      if (onProgress && event.lengthComputable && event.total > 0) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };

    xhr.onload = () => {
      const payload = parsePayloadText(xhr.responseText || '');
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(payload as T);
        return;
      }
      try {
        rejectApiResponse(
          xhr.status,
          payload,
          fallbackErrorMessage ?? fallbackForStatus(xhr.status),
        );
      } catch (error) {
        reject(error);
      }
    };

    xhr.onerror = () => {
      reject(
        new ApiError(
          t('ဆာဗာသို့ မရောက်နိုင်ပါ။ ချိတ်ဆက်မှုကို စစ်ဆေးပြီး ထပ်ကြိုးစားပါ။'),
        ),
      );
    };

    xhr.onabort = () => reject(new DOMException('Aborted', 'AbortError'));

    if (signal) {
      signal.addEventListener('abort', () => xhr.abort(), { once: true });
    }

    xhr.send(formData);
  });
}

/** Fetch authenticated binary content without exposing storage coordinates. */
export async function apiRequestBlob(
  path: string,
  options: {
    query?: QueryParams;
    signal?: AbortSignal;
    fallbackErrorMessage?: string;
  } = {},
): Promise<ApiBlobResponse> {
  const { query, signal, fallbackErrorMessage } = options;
  let response: Response;

  try {
    response = await fetch(buildUrl(path, query), {
      method: 'GET',
      headers: { Accept: '*/*', ...authorizationHeaders() },
      signal,
    });
  } catch (caught) {
    if (caught instanceof DOMException && caught.name === 'AbortError') {
      throw caught;
    }
    throw new ApiError(
      t('ဆာဗာသို့ မရောက်နိုင်ပါ။ ချိတ်ဆက်မှုကို စစ်ဆေးပြီး ထပ်ကြိုးစားပါ။'),
    );
  }

  if (!response.ok) {
    const payload = await readPayload(response);
    rejectApiResponse(
      response.status,
      payload,
      fallbackErrorMessage ?? fallbackForStatus(response.status),
    );
  }

  const disposition = response.headers.get('Content-Disposition') ?? '';
  const encoded = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const plain = disposition.match(/filename="([^"]*)"/i)?.[1];
  let filename = 'document';

  if (encoded) {
    try {
      filename = decodeURIComponent(encoded.trim());
    } catch {
      filename = encoded.trim();
    }
  } else if (plain) {
    filename = plain;
  }

  return {
    blob: await response.blob(),
    filename: filename.replace(/[\\/]/g, '_') || 'document',
    mimeType: (response.headers.get('Content-Type') ?? 'application/octet-stream').split(';')[0],
  };
}

/** Persist an authenticated file response using the server's display name. */
export function saveBinaryFile(payload: ApiBlobResponse): void {
  const url = URL.createObjectURL(payload.blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = payload.filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function getErrorMessage(
  error: unknown,
  fallback = t("တစ်ခုခု မှားယွင်းနေသည်။ ထပ်ကြိုးစားပါ။"),
): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return fallback;
}

/**
 * Call POST /api/auth/login. The backend authenticates by username only, so
 * the identifier field is sent under that exact key.
 */
export async function loginRequest(
  identifier: string,
  password: string,
): Promise<LoginResponse> {
  return apiRequest<LoginResponse>('/auth/login', {
    method: 'POST',
    skipAuth: true,
    fallbackErrorMessage: 'Invalid username or password.',
    body: {
      username: identifier.trim(),
      password,
    },
  });
}

export function createPagination(
  overrides: Partial<PaginationMeta> = {},
): PaginationMeta {
  return {
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPreviousPage: false,
    ...overrides,
  };
}

export function emptyPaginatedResponse<T>(): PaginatedResponse<T> {
  return { data: [], pagination: createPagination() };
}
