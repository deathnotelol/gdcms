import * as path from 'path';

/**
 * Server-side document storage configuration.
 *
 * All values come from environment variables so the same interface can be
 * backed by a local development directory or a mounted NAS share in other
 * environments. No production path is hardcoded here.
 */
export interface DocumentStorageConfig {
  provider: 'local';
  root: string;
  bucket: string;
  directoryPattern: string;
  maxFileBytes: number;
}

const DEFAULT_MAX_FILE_BYTES = 25 * 1024 * 1024;
const ABSOLUTE_MAX_FILE_BYTES = 500 * 1024 * 1024;

function readPositiveInteger(value: string | undefined, fallback: number, maximum: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error('DOCUMENT_STORAGE_MAX_FILE_BYTES must be a positive integer.');
  }
  if (parsed > maximum) {
    throw new Error(`DOCUMENT_STORAGE_MAX_FILE_BYTES cannot exceed ${maximum}.`);
  }
  return parsed;
}

export function loadDocumentStorageConfig(): DocumentStorageConfig {
  const configuredProvider = process.env.DOCUMENT_STORAGE_PROVIDER?.trim().toLowerCase() || 'local';
  if (configuredProvider !== 'local') {
    throw new Error(
      'Only the local storage adapter is available in this environment. Mount the NAS share as DOCUMENT_STORAGE_ROOT.',
    );
  }

  const configuredRoot = process.env.DOCUMENT_STORAGE_ROOT?.trim();
  const root = path.resolve(
    configuredRoot && configuredRoot.length > 0
      ? configuredRoot
      : path.join(process.cwd(), 'storage', 'documents'),
  );

  return {
    provider: 'local',
    root,
    bucket: process.env.DOCUMENT_STORAGE_BUCKET?.trim() || 'gdcms-local',
    directoryPattern:
      process.env.DOCUMENT_STORAGE_DIRECTORY_PATTERN?.trim() || 'yyyy/MM',
    maxFileBytes: readPositiveInteger(
      process.env.DOCUMENT_STORAGE_MAX_FILE_BYTES,
      DEFAULT_MAX_FILE_BYTES,
      ABSOLUTE_MAX_FILE_BYTES,
    ),
  };
}
