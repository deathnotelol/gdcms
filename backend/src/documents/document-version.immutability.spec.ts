import { SecurityClassification } from '../security-classification.enum';
import {
  toDocumentResponse,
  toDocumentVersionResponse,
} from './document.mapper';
import { OcrStatus, StorageProvider } from './document.enums';
import { Document } from './document.entity/document.entity';
import { DocumentVersion } from './document.entity/document-version.entity/document-version.entity';
import {
  computeStorageKeyHash,
  STORAGE_KEY_COLUMN_LENGTH,
} from './storage-key-hash.util';

function buildVersion(
  storageKey = 's3://bucket/文件/0001.pdf',
): DocumentVersion {
  const version = Object.assign(new DocumentVersion(), {
    id: 11,
    document_id: 7,
    version_number: 2,
    classification: SecurityClassification.INTERNAL,
    storage_provider: StorageProvider.S3,
    storage_bucket: 'bucket',
    storage_path: `secure/${storageKey}`,
    storage_key: storageKey,
    storage_key_sha256: computeStorageKeyHash(storageKey),
    mime_type: 'application/pdf',
    file_size: '1234',
    sha256_checksum: 'a'.repeat(64),
    original_filename: 'document.pdf',
    reason: 'upload',
    notes: null,
    ocr_status: OcrStatus.NOT_REQUIRED,
    ocr_extracted_text: null,
    ocr_completed_at: null,
    ocr_error: null,
    is_source_of_truth: true,
    uploaded_by: 3,
    created_at: new Date('2026-01-01T00:00:00.000Z'),
  });

  version.captureImmutableState();
  return version;
}

describe('DocumentVersion immutability (B2/F18)', () => {
  it('computes a complete fixed-length hash on insert', () => {
    const key = `${'文件/δοκιμή/'.repeat(200)}`.slice(
      0,
      STORAGE_KEY_COLUMN_LENGTH,
    );
    const version = Object.assign(new DocumentVersion(), {
      storage_key: key,
    });

    version.syncStorageKeyHashOnInsert();

    expect(version.storage_key).toBe(key);
    expect(version.storage_key_sha256).toBe(computeStorageKeyHash(key));
  });

  it('allows OCR metadata updates while preserving source identity and hash', () => {
    const version = buildVersion();
    const originalKey = version.storage_key;
    const originalChecksum = version.sha256_checksum;

    version.ocr_status = OcrStatus.COMPLETED;
    version.ocr_extracted_text = 'OCR text for the immutable source.';
    version.ocr_completed_at = new Date('2026-01-02T00:00:00.000Z');
    version.ocr_error = null;

    expect(() => version.assertImmutableSourceUnchanged()).not.toThrow();
    expect(version.storage_key).toBe(originalKey);
    expect(version.sha256_checksum).toBe(originalChecksum);
    expect(version.storage_key_sha256).toBe(computeStorageKeyHash(originalKey));
    expect(version.ocr_extracted_text).toContain('OCR text');
  });

  it('rejects immutable source metadata updates and conflicting hashes', () => {
    const version = buildVersion();
    version.sha256_checksum = 'b'.repeat(64);
    expect(() => version.assertImmutableSourceUnchanged()).toThrow(
      /immutable/i,
    );

    const another = buildVersion();
    another.storage_key_sha256 = 'c'.repeat(64);
    expect(() => another.assertImmutableSourceUnchanged()).toThrow(
      /hash is inconsistent/i,
    );
  });

  it('never allows a version row to be removed', () => {
    expect(() => buildVersion().assertNotRemoved()).toThrow(
      /cannot be removed/i,
    );
  });

  it('retrieves an existing version through the safe response mapper', () => {
    const version = buildVersion();
    const document = Object.assign(new Document(), {
      id: 7,
      document_number: 'DOC-0007',
      title: 'Existing document',
      classification: SecurityClassification.INTERNAL,
      current_version_id: version.id,
      currentVersion: version,
      created_at: new Date('2026-01-01T00:00:00.000Z'),
      updated_at: new Date('2026-01-01T00:00:00.000Z'),
    });

    const response = toDocumentResponse(document, [version]);

    expect(toDocumentVersionResponse(version)).toMatchObject({
      id: version.id,
      document_id: version.document_id,
      version_number: 2,
      ocr_status: OcrStatus.NOT_REQUIRED,
    });
    expect(response.current_version?.version_number).toBe(2);
    expect(response.versions).toHaveLength(1);
    expect((response.versions[0] as any).storage_key).toBeUndefined();
    expect((response.versions[0] as any).storage_key_sha256).toBeUndefined();
    expect((response.versions[0] as any).sha256_checksum).toBeUndefined();
    expect((response.current_version as any).sha256_checksum).toBeUndefined();
  });
});
