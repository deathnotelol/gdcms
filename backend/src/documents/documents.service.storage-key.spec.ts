import { SecurityClassification } from '../security-classification.enum';
import { StorageProvider } from './document.enums';
import { DocumentsService } from './documents.service';
import {
  computeStorageKeyHash,
  normalizeStorageKey,
  STORAGE_KEY_COLUMN_LENGTH,
} from './storage-key-hash.util';

function buildService() {
  const access = {
    assertText: jest.fn(
      (value: unknown, field: string, min: number, max: number) => {
        if (
          typeof value !== 'string' ||
          value.trim().length < min ||
          value.trim().length > max
        ) {
          throw new Error(`${field} must be ${min}-${max} characters.`);
        }
      },
    ),
    validateReason: jest.fn(),
    validateNotes: jest.fn(),
    normalizeNotes: jest.fn((value?: string) => value ?? null),
  };

  const service = new DocumentsService(
    {} as any,
    {} as any,
    {} as any,
    access as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
  );

  return { service, access };
}

function buildLookupManager(existingByHash: any, existingByKey: any): any {
  const qb: any = {
    lookup: null,
    setLock: jest.fn(() => qb),
    where: jest.fn((clause: string, params: any) => {
      void params;
      qb.lookup = clause.includes('storage_key_sha256')
        ? existingByHash
        : existingByKey;
      return qb;
    }),
    getOne: jest.fn(async () => qb.lookup),
  };

  return {
    getRepository: jest.fn(() => ({
      createQueryBuilder: jest.fn(() => qb),
    })),
  };
}

describe('DocumentsService storage key handling (B2)', () => {
  const maxLengthKey = `${'文档/'.repeat(STORAGE_KEY_COLUMN_LENGTH)}`.slice(
    0,
    STORAGE_KEY_COLUMN_LENGTH,
  );

  it('accepts the maximum supported multibyte storage key length', () => {
    const { service, access } = buildService();

    expect(() =>
      (service as any).validateVersionFields({
        storageProvider: StorageProvider.S3,
        storagePath: 'secure/path',
        storageKey: maxLengthKey,
        mimeType: 'application/pdf',
        originalFilename: 'document.pdf',
        fileSize: '100',
        sha256Checksum: 'a'.repeat(64),
        reason: 'upload',
      }),
    ).not.toThrow();
    expect(access.assertText).toHaveBeenCalledWith(
      maxLengthKey,
      'storage_key',
      1,
      STORAGE_KEY_COLUMN_LENGTH,
    );
  });

  it('stores the complete key together with its hash on insert', async () => {
    const { service } = buildService();
    const saved: any[] = [];
    const manager = {
      create: jest.fn((_entity: unknown, value: any) => ({ ...value })),
      save: jest.fn(async (_entity: unknown, value: any) => {
        saved.push(value);
        return value;
      }),
    } as any;

    await (service as any).insertVersion(
      manager,
      7,
      1,
      SecurityClassification.INTERNAL,
      {
        storageProvider: StorageProvider.S3,
        storageBucket: 'bucket',
        storagePath: 'secure/path',
        storageKey: `  ${maxLengthKey}  `,
        mimeType: 'application/pdf',
        fileSize: '100',
        sha256Checksum: 'A'.repeat(64),
        originalFilename: 'document.pdf',
        reason: 'upload',
      },
      3,
    );

    expect(saved).toHaveLength(1);
    expect(saved[0].storage_key).toBe(normalizeStorageKey(maxLengthKey));
    expect(saved[0].storage_key).toHaveLength(STORAGE_KEY_COLUMN_LENGTH);
    expect(saved[0].storage_key_sha256).toBe(
      computeStorageKeyHash(maxLengthKey),
    );
  });

  it('rejects a duplicate key even when the key is multibyte', async () => {
    const { service } = buildService();
    const key = 's3://bucket/文档/0001.pdf';
    const manager = buildLookupManager(
      { storage_key: key, storage_key_sha256: computeStorageKeyHash(key) },
      null,
    );

    await expect(
      (service as any).ensureStorageKeyAvailable(manager, ` ${key} `),
    ).rejects.toThrow(/already exists/);
  });

  it('allows a distinct key that merely shares a similar prefix', async () => {
    const { service } = buildService();
    const existingKey = 's3://bucket/文档/0001.pdf';
    const requestedKey = 's3://bucket/文档/0002.pdf';
    const manager = buildLookupManager(null, null);

    await expect(
      (service as any).ensureStorageKeyAvailable(manager, requestedKey),
    ).resolves.toBeUndefined();
    expect(computeStorageKeyHash(existingKey)).not.toBe(
      computeStorageKeyHash(requestedKey),
    );
  });

  it('fails safely on a hash collision after validating the original key', async () => {
    const { service } = buildService();
    const requestedKey = 's3://bucket/文档/0001.pdf';
    const otherKey = 'totally/different/key.bin';
    const manager = buildLookupManager(
      {
        storage_key: otherKey,
        storage_key_sha256: computeStorageKeyHash(requestedKey),
      },
      null,
    );

    await expect(
      (service as any).ensureStorageKeyAvailable(manager, requestedKey),
    ).rejects.toThrow(/collision/i);
  });
});
