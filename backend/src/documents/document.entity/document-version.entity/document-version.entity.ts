import {
  AfterLoad,
  BeforeInsert,
  BeforeRemove,
  BeforeUpdate,
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';

import { User } from '../../../users/user.entity';
import { SecurityClassification } from '../../../security-classification.enum';
import { OcrStatus, StorageProvider } from '../../document.enums';
import { computeStorageKeyHash } from '../../storage-key-hash.util';
import { Document } from '../document.entity';

/**
 * OCR-derived metadata is explicitly excluded from the immutable source
 * fingerprint. These fields are the only ones `updateOcr` may change.
 */
export const OCR_METADATA_FIELDS = [
  'ocr_status',
  'ocr_extracted_text',
  'ocr_completed_at',
  'ocr_error',
] as const;

/**
 * Immutable document version source record.
 *
 * The original payload identity and integrity metadata (checksum, storage
 * coordinates, filename, classification, uploader, etc.) are frozen at
 * creation time. OCR fields are derived metadata and may be updated on the
 * same row, but only while the immutable source fingerprint remains unchanged.
 * Version rows are never deleted.
 */
@Entity('document_versions')
@Index('uq_document_versions_document_version', ['document_id', 'version_number'], {
  unique: true,
})
// The full storage key is kept for retrieval. Uniqueness is enforced on a
// fixed-length digest because a prefix index is unsafe for multibyte keys.
@Index('uq_document_versions_storage_key_sha256', ['storage_key_sha256'], {
  unique: true,
})
@Index('idx_document_versions_document', ['document_id'])
@Index('idx_document_versions_uploaded_by', ['uploaded_by'])
export class DocumentVersion {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  document_id: number;

  @ManyToOne(() => Document, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'document_id' })
  document: Document;

  @Column({ type: 'int' })
  version_number: number;

  /** Classification snapshot for this immutable version. */
  @Column({
    type: 'enum',
    enum: SecurityClassification,
  })
  classification: SecurityClassification;

  @Column({ type: 'enum', enum: StorageProvider })
  storage_provider: StorageProvider;

  @Column({ type: 'varchar', length: 255, nullable: true })
  storage_bucket: string | null;

  @Column({ type: 'varchar', length: 1000 })
  storage_path: string;

  @Column({ type: 'varchar', length: 1000 })
  storage_key: string;

  /** Fixed-length hash used for the unique index; derived from `storage_key`. */
  @Column({ type: 'char', length: 64 })
  storage_key_sha256: string;

  @Column({ type: 'varchar', length: 255 })
  mime_type: string;

  @Column({ type: 'bigint' })
  file_size: string;

  @Column({ type: 'char', length: 64 })
  sha256_checksum: string;

  @Column({ type: 'varchar', length: 255 })
  original_filename: string;

  @Column({ type: 'varchar', length: 500 })
  reason: string;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  /** OCR state is metadata only; it never changes the original source file. */
  @Column({
    type: 'enum',
    enum: OcrStatus,
    default: OcrStatus.NOT_REQUIRED,
  })
  ocr_status: OcrStatus;

  @Column({ type: 'text', nullable: true })
  ocr_extracted_text: string | null;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  ocr_completed_at: Date | null;

  @Column({ type: 'text', nullable: true })
  ocr_error: string | null;

  /** The immutable upload remains the source of truth; OCR never replaces it. */
  @Column({ type: 'boolean', default: true })
  is_source_of_truth: boolean;

  @Column({ type: 'int' })
  uploaded_by: number;

  @ManyToOne(() => User, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'uploaded_by' })
  uploader: User;

  @CreateDateColumn({
    type: 'datetime',
    precision: 6,
    name: 'created_at',
  })
  created_at: Date;

  private immutableStateAtLoad?: string;

  @AfterLoad()
  captureImmutableState(): void {
    this.immutableStateAtLoad = this.immutableFingerprint();
  }

  @BeforeInsert()
  syncStorageKeyHashOnInsert(): void {
    this.storage_key_sha256 = computeStorageKeyHash(this.storage_key);
  }

  @BeforeUpdate()
  assertImmutableSourceUnchanged(): void {
    if (!this.immutableStateAtLoad) {
      throw new Error('Document version must be loaded before it is updated.');
    }

    if (this.immutableStateAtLoad !== this.immutableFingerprint()) {
      throw new Error(
        'Document version source payload is immutable; only OCR metadata may be updated.',
      );
    }

    // The digest is derived metadata. Recompute it on every update path so a
    // stale or missing value can never survive an OCR-only save, but reject a
    // conflicting pre-existing digest instead of silently rewriting history.
    const expectedHash = computeStorageKeyHash(this.storage_key);
    if (this.storage_key_sha256 && this.storage_key_sha256 !== expectedHash) {
      throw new Error(
        'Document version storage key hash is inconsistent; the version was not updated.',
      );
    }
    this.storage_key_sha256 = expectedHash;
  }

  @BeforeRemove()
  assertNotRemoved(): never {
    throw new Error('Document versions cannot be removed.');
  }

  private immutableFingerprint(): string {
    // Allow-list of source identity/integrity fields. OCR_METADATA_FIELDS are
    // deliberately absent; the assertion below makes that exclusion explicit
    // and guards against a future field being added to the wrong side.
    const immutableFields: Record<string, unknown> = {
      document_id: this.document_id,
      version_number: this.version_number,
      classification: this.classification,
      storage_provider: this.storage_provider,
      storage_bucket: this.storage_bucket ?? null,
      storage_path: this.storage_path,
      storage_key: this.storage_key,
      mime_type: this.mime_type,
      file_size: this.file_size,
      sha256_checksum: this.sha256_checksum,
      original_filename: this.original_filename,
      reason: this.reason,
      notes: this.notes ?? null,
      uploaded_by: this.uploaded_by,
      created_at:
        this.created_at instanceof Date
          ? this.created_at.toISOString()
          : this.created_at,
      is_source_of_truth: this.is_source_of_truth,
    };

    for (const ocrField of OCR_METADATA_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(immutableFields, ocrField)) {
        throw new Error(
          `OCR field ${ocrField} must not be part of the immutable source fingerprint.`,
        );
      }
    }

    return JSON.stringify(immutableFields);
  }
}
