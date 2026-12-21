import { createHash } from 'crypto';

import {
  computeStorageKeyHash,
  normalizeStorageKey,
  STORAGE_KEY_COLUMN_LENGTH,
  STORAGE_KEY_HASH_LENGTH,
} from './storage-key-hash.util';

describe('storage key hashing (B2)', () => {
  const maxLengthUnicodeKey = `${'文件/δοκιμή/🔒-'.repeat(
    STORAGE_KEY_COLUMN_LENGTH,
  )}`.slice(0, STORAGE_KEY_COLUMN_LENGTH);

  it('hashes the complete maximum-length multibyte key', () => {
    expect(maxLengthUnicodeKey).toHaveLength(STORAGE_KEY_COLUMN_LENGTH);
    expect(Array.from(maxLengthUnicodeKey).length).toBeLessThan(
      STORAGE_KEY_COLUMN_LENGTH,
    );

    const hash = computeStorageKeyHash(maxLengthUnicodeKey);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).toHaveLength(STORAGE_KEY_HASH_LENGTH);
    expect(hash).toBe(
      createHash('sha256').update(maxLengthUnicodeKey, 'utf8').digest('hex'),
    );
  });

  it('produces identical hashes for identical keys regardless of outer whitespace', () => {
    const key = 's3://bucket/δοκιμή/文档.pdf';
    expect(normalizeStorageKey(`  ${key}\t`)).toBe(key);
    expect(computeStorageKeyHash(`  ${key}\t`)).toBe(
      computeStorageKeyHash(key),
    );
  });

  it('distinguishes duplicate-looking keys and similar prefixes', () => {
    const first = 'tenant/документ/0001';
    const duplicate = `  ${first} `;
    const similarPrefix = 'tenant/документ/0002';
    const shortPrefixOnly = 'tenant/документ/00';

    expect(computeStorageKeyHash(first)).toBe(computeStorageKeyHash(duplicate));
    expect(computeStorageKeyHash(first)).not.toBe(
      computeStorageKeyHash(similarPrefix),
    );
    expect(computeStorageKeyHash(first)).not.toBe(
      computeStorageKeyHash(shortPrefixOnly),
    );
  });

  it('does not treat an ASCII prefix as the whole key', () => {
    const asciiPrefix = 'shared/path/';
    const unicodeSuffixA = `${asciiPrefix}文件-a`;
    const unicodeSuffixB = `${asciiPrefix}文件-b`;

    expect(computeStorageKeyHash(asciiPrefix)).not.toBe(
      computeStorageKeyHash(unicodeSuffixA),
    );
    expect(computeStorageKeyHash(unicodeSuffixA)).not.toBe(
      computeStorageKeyHash(unicodeSuffixB),
    );
  });
});
