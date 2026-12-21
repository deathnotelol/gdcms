import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import * as path from 'path';

import { StorageProvider } from '../documents/document.enums';
import {
  loadDocumentStorageConfig,
  DocumentStorageConfig,
} from './document-storage.config';
import { ValidatedUpload } from './document-file-validation';

export interface StoredDocumentFile {
  storageProvider: StorageProvider;
  storageBucket: string;
  storagePath: string;
  storageKey: string;
  mimeType: string;
  fileSize: string;
  sha256Checksum: string;
  originalFilename: string;
}

export interface StoredFileReference {
  storage_provider: string;
  storage_bucket: string | null;
  storage_path: string;
  storage_key: string;
  sha256_checksum: string;
  mime_type: string;
  original_filename?: string;
}

export interface ReadStoredFileResult {
  buffer: Buffer;
  mimeType: string;
  filename: string;
  originalFilename: string;
  previewable: boolean;
}

interface RecoveryMarker {
  status: 'pending' | 'orphan' | 'committed';
  key: string;
  relativePath: string;
  size: number;
  mimeType: string;
  sha256Checksum: string;
  originalFilename: string;
  createdAt: string;
  error?: string;
}

/**
 * Application-level storage abstraction.
 *
 * The local adapter is suitable for development and for a NAS share mounted
 * at DOCUMENT_STORAGE_ROOT. Swap this implementation to add another backend;
 * document records only persist opaque storage coordinates returned here.
 */
@Injectable()
export class DocumentStorageService implements OnModuleInit {
  private readonly config: DocumentStorageConfig = loadDocumentStorageConfig();
  private readonly rootPath: string;
  private readonly recoveryPath: string;

  constructor() {
    this.rootPath = path.resolve(this.config.root);
    this.recoveryPath = path.join(this.rootPath, '.recovery');
  }

  async onModuleInit(): Promise<void> {
    await fs.mkdir(this.rootPath, { recursive: true });
    await fs.mkdir(this.recoveryPath, { recursive: true });
  }

  /** Configured per-upload byte limit, enforced before any file is written. */
  get maxFileBytes(): number {
    return this.config.maxFileBytes;
  }

  /** Validate every untrusted path before touching the filesystem. */
  private resolveSafePath(relativePath: string): string {
    if (typeof relativePath !== 'string' || !relativePath.trim()) {
      throw new BadRequestException('A storage path is required.');
    }

    const normalized = relativePath.trim().replace(/\\/g, '/');
    if (path.posix.isAbsolute(normalized) || normalized.includes(':')) {
      throw new BadRequestException('Unsafe storage path rejected.');
    }

    const segments = normalized.split('/').filter(Boolean);
    if (segments.some((segment) => segment === '..' || segment === '.')) {
      throw new BadRequestException('Unsafe storage path rejected.');
    }

    const resolved = path.resolve(this.rootPath, ...segments);
    if (
      resolved !== this.rootPath &&
      !resolved.startsWith(this.rootPath + path.sep)
    ) {
      throw new BadRequestException('Unsafe storage path rejected.');
    }

    return resolved;
  }

  private buildRelativePath(key: string): string {
    const now = new Date();
    const year = String(now.getUTCFullYear());
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    const day = String(now.getUTCDate()).padStart(2, '0');

    const directory = this.config.directoryPattern
      .replace(/yyyy/g, year)
      .replace(/MM/g, month)
      .replace(/dd/g, day)
      .split('/')
      .map((segment) => segment.replace(/[^A-Za-z0-9_-]/g, ''))
      .filter(Boolean)
      .join('/') || 'unsorted';

    return `${directory}/${key}`;
  }

  private markerPath(key: string): string {
    if (!/^[A-Za-z0-9._-]+$/.test(key)) {
      throw new BadRequestException('Unsafe storage key rejected.');
    }
    return path.join(this.recoveryPath, `${key}.json`);
  }

  private sha256(buffer: Buffer): string {
    return createHash('sha256').update(buffer).digest('hex');
  }

  async store(
    upload: ValidatedUpload,
    purpose: 'document' | 'version',
  ): Promise<StoredDocumentFile> {
    const sha256Checksum = this.sha256(upload.buffer);
    const key = `${purpose}-${randomUUID()}.${upload.extension}`;
    const relativePath = this.buildRelativePath(key);
    const finalPath = this.resolveSafePath(relativePath);
    const tempPath = `${finalPath}.${randomUUID()}.tmp`;
    const markerPath = this.markerPath(key);

    const marker: RecoveryMarker = {
      status: 'pending',
      key,
      relativePath,
      size: upload.size,
      mimeType: upload.mimeType,
      sha256Checksum,
      originalFilename: upload.originalFilename,
      createdAt: new Date().toISOString(),
    };

    await fs.mkdir(path.dirname(finalPath), { recursive: true });
    await fs.writeFile(markerPath, JSON.stringify(marker, null, 2), {
      flag: 'wx',
    });

    try {
      await fs.writeFile(tempPath, upload.buffer, { flag: 'wx' });
      await fs.rename(tempPath, finalPath);
    } catch (error) {
      await fs.rm(tempPath, { force: true }).catch(() => undefined);
      await this.writeOrphanMarker(markerPath, marker, error);
      throw new ServiceUnavailableException(
        'The document file could not be stored. No document record was created.',
      );
    }

    return {
      storageProvider: StorageProvider.LOCAL,
      storageBucket: this.config.bucket,
      storagePath: relativePath,
      storageKey: key,
      mimeType: upload.mimeType,
      fileSize: String(upload.size),
      sha256Checksum,
      originalFilename: upload.originalFilename,
    };
  }

  /** Called only after the metadata transaction commits successfully. */
  async commit(key: string): Promise<void> {
    await fs.rm(this.markerPath(key), { force: true });
  }

  /**
   * Compensating action for a failed metadata transaction. If physical removal
   * also fails, the .recovery marker is retained as an orphan tracking record
   * instead of silently leaving an untracked file.
   */
  async rollback(stored: StoredDocumentFile): Promise<void> {
    const marker = await this.readMarker(stored.storageKey);
    try {
      await fs.rm(this.resolveSafePath(stored.storagePath), { force: true });
      await fs.rm(this.markerPath(stored.storageKey), { force: true });
    } catch (error) {
      if (marker) {
        await this.writeOrphanMarker(
          this.markerPath(stored.storageKey),
          marker,
          error,
        );
      }
    }
  }

  private async readMarker(key: string): Promise<RecoveryMarker | null> {
    try {
      const raw = await fs.readFile(this.markerPath(key), 'utf8');
      return JSON.parse(raw) as RecoveryMarker;
    } catch {
      return null;
    }
  }

  private async writeOrphanMarker(
    markerPath: string,
    marker: RecoveryMarker,
    error: unknown,
  ): Promise<void> {
    const message = error instanceof Error ? error.message : 'storage failure';
    const orphan: RecoveryMarker = {
      ...marker,
      status: 'orphan',
      error: message.replace(/[\r\n]+/g, ' ').slice(0, 500),
    };

    await fs
      .writeFile(markerPath, JSON.stringify(orphan, null, 2), {
        flag: 'w',
      })
      .catch(() => undefined);
  }

  async read(stored: StoredFileReference): Promise<ReadStoredFileResult> {
    if (stored.storage_provider !== StorageProvider.LOCAL) {
      throw new InternalServerErrorException(
        'The stored document uses an unsupported storage provider.',
      );
    }

    const absolutePath = this.resolveSafePath(stored.storage_path);
    let buffer: Buffer;
    try {
      buffer = await fs.readFile(absolutePath);
    } catch (error) {
      const code =
        error && typeof error === 'object'
          ? String((error as NodeJS.ErrnoException).code ?? '')
          : '';
      if (code === 'ENOENT') {
        throw new NotFoundException('The stored document file is unavailable.');
      }
      throw new ServiceUnavailableException(
        'Document storage is temporarily unavailable.',
      );
    }

    if (this.sha256(buffer) !== stored.sha256_checksum.toLowerCase()) {
      throw new InternalServerErrorException(
        'Stored document integrity verification failed.',
      );
    }

    const filename = this.safeDispositionFilename(
      stored.original_filename || 'document',
    );

    return {
      buffer,
      mimeType: stored.mime_type,
      filename,
      originalFilename: stored.original_filename || filename,
      previewable:
        stored.mime_type === 'application/pdf' ||
        stored.mime_type === 'text/plain' ||
        stored.mime_type === 'image/jpeg' ||
        stored.mime_type === 'image/png',
    };
  }

  private safeDispositionFilename(value: string): string {
    const cleaned = value
      .replace(/\\/g, '/')
      .split('/')
      .pop()
      ?.replace(/[\u0000-\u001f\u007f]/g, '')
      .trim();

    if (!cleaned || cleaned === '.' || cleaned === '..') {
      return 'document';
    }

    // ASCII fallback keeps Content-Disposition broadly compatible; RFC 5987
    // filename* is added by the controller for Unicode names.
    return cleaned.replace(/[^\x20-\x7e]/g, '_').slice(0, 200) || 'document';
  }

  attachmentHeader(filename: string): string {
    return `attachment; filename="${filename.replace(/["\\]/g, '_')}"`;
  }

  previewHeader(filename: string, previewable: boolean): string {
    return previewable
      ? `inline; filename="${filename.replace(/["\\]/g, '_')}"`
      : this.attachmentHeader(filename);
  }

  /**
   * Backward-compatible read for metadata-only legacy records. Returns null
   * rather than exposing storage coordinates to callers or responses.
   */
  async hasStoredFile(stored: StoredFileReference): Promise<boolean> {
    try {
      await fs.access(this.resolveSafePath(stored.storage_path));
      return true;
    } catch {
      return false;
    }
  }
}
