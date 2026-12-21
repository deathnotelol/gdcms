/**
 * Internal-only metadata keys. These values are required for integrity checks
 * and storage operations, but must never reach an external API response —
 * including nested DTOs and generic audit payloads.
 *
 * Matching is case-insensitive and deliberately broader than any single DTO
 * allow-list so a future nested projection cannot silently reintroduce a leak.
 */
const INTERNAL_METADATA_KEY_PATTERN =
  /(checksum|sha256|hash|storage[_-]?key|storage[_-]?path|storage[_-]?bucket|bucket[_-]?name|storage[_-]?location|nas[_-]?|physical[_-]?(path|location)|file[_-]?(path|uri))/i;

const MAX_SANITIZER_DEPTH = 12;

/**
 * Returns a response-safe copy with internal metadata keys removed. The input
 * object is never mutated, so persisted entities and internal verification
 * logic keep their original values.
 */
export function sanitizeInternalResponseMetadata<T>(
  value: T,
  depth = 0,
): T {
  if (value === null || value === undefined || depth > MAX_SANITIZER_DEPTH) {
    return value;
  }

  if (value instanceof Date) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) =>
      sanitizeInternalResponseMetadata(item, depth + 1),
    ) as T;
  }

  if (typeof value !== 'object') {
    return value;
  }

  const result: Record<string, any> = {};
  for (const [key, nested] of Object.entries(value as Record<string, any>)) {
    if (INTERNAL_METADATA_KEY_PATTERN.test(key)) {
      continue;
    }
    result[key] = sanitizeInternalResponseMetadata(nested, depth + 1);
  }

  return result as T;
}
