/** Document lifecycle state; version history is maintained separately. */
export enum DocumentStatus {
  ACTIVE = 'active',
  ARCHIVED = 'archived',
}

/** Supported storage backends for document version payloads. */
export enum StorageProvider {
  LOCAL = 'local',
  S3 = 's3',
  AZURE_BLOB = 'azure_blob',
  GCS = 'gcs',
  OTHER = 'other',
}

/** OCR processing state for an immutable document version. */
export enum OcrStatus {
  NOT_REQUIRED = 'not_required',
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
}
