import { AuditLog } from './audit-log.entity/audit-log.entity';

const REDACTED = '[REDACTED]';

const SENSITIVE_KEY_PATTERN =
  /(password|passwd|pwd|passphrase|hash|sha256|checksum|token|secret|credential|api[_-]?key|access[_-]?key|private[_-]?key|storage[_-]?key|storage[_-]?path|storage[_-]?bucket|file[_-]?path|file[_-]?uri|bucket[_-]?path|storage[_-]?location|authorization|auth[_-]?header|cookie|session|salt|otp|pin|security[_-]?answer|recovery[_-]?code|client[_-]?secret|refresh[_-]?token)/i;

const SENSITIVE_INLINE_PATTERNS: RegExp[] = [
  /\b(?:bearer|basic)\s+[A-Za-z0-9._~+/=-]+/gi,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
  /\b(?:password|passwd|pwd|secret|token|api[_-]?key|authorization)\s*[:=]\s*\S+/gi,
];

/** Generic marker used by every audit/security response projection. */
export const REDACTED_VALUE = REDACTED;

export const TOP_SECRET_CLASSIFICATION = 'top_secret';

/**
 * Keys that can carry raw classified payloads in audit snapshots. They are
 * redacted only when the surrounding snapshot is Top Secret, so ordinary
 * classification metadata stays available for accountability.
 */
const TOP_SECRET_PAYLOAD_KEY_PATTERN =
  /(content|ocr|extracted|text|body|payload|raw|attachment|filename|notes)/i;

export function redactText(value?: string | null): string | null {
  if (value === undefined || value === null) {
    return null;
  }

  let result = value;
  for (const pattern of SENSITIVE_INLINE_PATTERNS) {
    result = result.replace(pattern, (match) => {
      const separator = match.search(/[:=]/);
      if (separator >= 0) {
        return `${match.slice(0, separator + 1)} ${REDACTED}`;
      }
      return REDACTED;
    });
  }

  return result;
}

/**
 * Recursively removes credential-like keys and values from audit payloads.
 * The original object is never mutated.
 */
export function redactSensitive<T>(value: T, depth = 0): T {
  if (value === null || value === undefined || depth > 12) {
    return value;
  }

  if (value instanceof Date) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, depth + 1)) as T;
  }

  if (typeof value === 'string') {
    return redactText(value) as T;
  }

  if (typeof value !== 'object') {
    return value;
  }

  const result: Record<string, any> = {};
  for (const [key, nested] of Object.entries(value as Record<string, any>)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      result[key] = REDACTED;
      continue;
    }
    result[key] = redactSensitive(nested, depth + 1);
  }

  return result as T;
}

/**
 * Audit-export filter allowlist. Only harmless pagination/date/format
 * metadata is retained; every other filter (including identifiers and
 * free-text values) is replaced before an export record is persisted.
 */
const EXPORT_FILTER_ALLOWLIST = new Set([
  'format',
  'from_date',
  'to_date',
  'page',
  'limit',
]);

export function redactExportFilters(
  filters: Record<string, any> | null | undefined,
): Record<string, any> | null {
  if (!filters) {
    return null;
  }

  const result: Record<string, any> = {};
  for (const [key, value] of Object.entries(filters)) {
    if (SENSITIVE_KEY_PATTERN.test(key) || !EXPORT_FILTER_ALLOWLIST.has(key)) {
      result[key] = REDACTED;
      continue;
    }
    result[key] = typeof value === 'string' ? redactText(value) : value;
  }
  return result;
}

/**
 * Generic, non-sensitive summary for failed export records. Raw exception
 * messages can echo SQL, filter values, or file paths, so they are never
 * persisted in the append-only export log or critical audit event.
 */
export function redactedErrorSummary(error: unknown): string {
  const name = error instanceof Error ? error.constructor.name : 'UnknownError';
  return `Export failed (${name}). Details redacted.`;
}

/** Stable canonical form used by audit/export checksums. */
export function stableStringify(value: unknown): string {
  if (value === null || value === undefined) {
    return 'null';
  }

  if (value instanceof Date) {
    return JSON.stringify(value.toISOString());
  }

  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, any>).sort(
      ([left], [right]) => left.localeCompare(right),
    );
    return `{${entries
      .map(
        ([key, nested]) => `${JSON.stringify(key)}:${stableStringify(nested)}`,
      )
      .join(',')}}`;
  }

  return JSON.stringify(value);
}

/** Detects a Top Secret marker anywhere in an audit value snapshot. */
export function containsTopSecret(value: unknown, depth = 0): boolean {
  if (!value || depth > 12) {
    return false;
  }
  if (Array.isArray(value)) {
    return value.some((item) => containsTopSecret(item, depth + 1));
  }
  if (typeof value !== 'object') {
    return String(value) === TOP_SECRET_CLASSIFICATION;
  }
  return Object.values(value as Record<string, any>).some((item) =>
    containsTopSecret(item, depth + 1),
  );
}

/**
 * Redacts classified payload keys (document contents, OCR text, files,
 * attachments, notes) inside Top Secret snapshots. Non-classified metadata
 * and the classification marker itself are preserved.
 */

/**
 * Applies the shared role-based classification policy before audit pagination
 * or export. System Administrators never receive Top Secret audit rows;
 * Executive Officers retain accountability metadata with classified payloads
 * redacted.
 */
export function applyAuditClassificationPolicy(
  scope: { roleCode: string },
  rows: AuditLog[],
): AuditLog[] {
  if (scope.roleCode === 'system_administrator') {
    return rows.filter(
      (row) => ![row.old_values, row.new_values].some(containsTopSecret),
    );
  }
  if (scope.roleCode === 'executive_officer') {
    return rows.map(
      (row) =>
        ({
          ...row,
          old_values: row.old_values
            ? redactTopSecretValues(row.old_values)
            : null,
          new_values: row.new_values
            ? redactTopSecretValues(row.new_values)
            : null,
        }) as AuditLog,
    );
  }
  return rows;
}

export function redactTopSecretValues<T>(value: T, depth = 0): T {
  if (value === null || value === undefined || depth > 12) {
    return value;
  }
  if (value instanceof Date) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactTopSecretValues(item, depth + 1)) as T;
  }
  if (typeof value !== 'object') {
    return value;
  }

  const record = value as Record<string, any>;
  const topSecret = containsTopSecret(record);
  const result: Record<string, any> = {};

  for (const [key, nested] of Object.entries(record)) {
    if (topSecret && TOP_SECRET_PAYLOAD_KEY_PATTERN.test(key)) {
      result[key] = REDACTED;
      continue;
    }
    result[key] = redactTopSecretValues(nested, depth + 1);
  }

  return result as T;
}
