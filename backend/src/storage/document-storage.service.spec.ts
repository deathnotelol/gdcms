import { BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';

import { validateUploadedFile } from './document-file-validation';
import { DocumentStorageService } from './document-storage.service';

const PDF = Buffer.from('%PDF-1.7\nQA document\n%%EOF');

describe('DocumentStorageService', () => {
  const originalRoot = process.env.DOCUMENT_STORAGE_ROOT;
  let testRoot: string;
  let service: DocumentStorageService;

  beforeEach(async () => {
    testRoot = path.join(os.tmpdir(), `gdcms-storage-${randomUUID()}`);
    process.env.DOCUMENT_STORAGE_ROOT = testRoot;
    service = new DocumentStorageService();
    await service.onModuleInit();
  });

  afterEach(async () => {
    await fs.rm(testRoot, { recursive: true, force: true });
    if (originalRoot === undefined) {
      delete process.env.DOCUMENT_STORAGE_ROOT;
    } else {
      process.env.DOCUMENT_STORAGE_ROOT = originalRoot;
    }
  });

  it('stores, verifies and reads a file using opaque storage coordinates', async () => {
    const upload = validateUploadedFile(
      {
        originalname: '../../sensitive name.pdf',
        mimetype: 'application/pdf',
        size: PDF.length,
        buffer: PDF,
      },
      1024,
    );

    const stored = await service.store(upload, 'document');
    expect(stored.storageKey).toMatch(/^document-[0-9a-f-]+\.pdf$/);
    expect(stored.storagePath).not.toContain('sensitive');
    expect(stored.originalFilename).toBe('sensitive name.pdf');

    const read = await service.read({
      storage_provider: stored.storageProvider,
      storage_bucket: stored.storageBucket,
      storage_path: stored.storagePath,
      storage_key: stored.storageKey,
      sha256_checksum: stored.sha256Checksum,
      mime_type: stored.mimeType,
    });

    expect(read.buffer.equals(PDF)).toBe(true);
    expect(read.previewable).toBe(true);
    await service.commit(stored.storageKey);
  });

  it('rejects storage paths that escape the configured root', async () => {
    await expect(
      service.read({
        storage_provider: 'local',
        storage_bucket: 'test',
        storage_path: '../outside.pdf',
        storage_key: 'x',
        sha256_checksum: createHash('sha256').update(PDF).digest('hex'),
        mime_type: 'application/pdf',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('fails closed when a stored file checksum has changed', async () => {
    const upload = validateUploadedFile(
      {
        originalname: 'integrity.pdf',
        mimetype: 'application/pdf',
        size: PDF.length,
        buffer: PDF,
      },
      1024,
    );
    const stored = await service.store(upload, 'version');

    await expect(
      service.read({
        storage_provider: stored.storageProvider,
        storage_bucket: stored.storageBucket,
        storage_path: stored.storagePath,
        storage_key: stored.storageKey,
        sha256_checksum: '0'.repeat(64),
        mime_type: stored.mimeType,
      }),
    ).rejects.toThrow(InternalServerErrorException);

    await service.rollback(stored);
  });

  it('removes physical files during compensating rollback', async () => {
    const upload = validateUploadedFile(
      {
        originalname: 'rollback.pdf',
        mimetype: 'application/pdf',
        size: PDF.length,
        buffer: PDF,
      },
      1024,
    );
    const stored = await service.store(upload, 'document');
    const absolute = path.join(testRoot, ...stored.storagePath.split('/'));
    await expect(fs.access(absolute)).resolves.toBeUndefined();

    await service.rollback(stored);
    await expect(fs.access(absolute)).rejects.toThrow();
  });
});
