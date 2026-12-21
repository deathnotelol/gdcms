import { createHash } from 'crypto';

/** Character capacity of the persisted `document_versions.storage_key` column. */
export const STORAGE_KEY_COLUMN_LENGTH = 1000;

/** Length of a lowercase hexadecimal SHA-256 digest. */
export const STORAGE_KEY_HASH_LENGTH = 64;

/**
 * Storage keys are opaque strings; the application normalizes only outer
 * whitespace and never assumes an ASCII-only key or an ASCII-only prefix.
 */
export function normalizeStorageKey(storageKey: string): string {
  return storageKey.trim();
}

/**
 * Hash the exact UTF-8 bytes of the normalized storage key. The forward
 * migration backfills existing rows with MySQL `SHA2(storage_key, 256)`, which
 * produces the same lowercase digest for utf8mb4 text.
 */
export function computeStorageKeyHash(storageKey: string): string {
  return createHash('sha256')
    .update(normalizeStorageKey(storageKey), 'utf8')
    .digest('hex');
}
