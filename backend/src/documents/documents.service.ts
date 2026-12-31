import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import {
  DataSource,
  EntityManager,
  Repository,
  SelectQueryBuilder,
} from 'typeorm';

import { AuditService } from '../audit/audit.service';
import { FortigateNetworkMetadataService } from './fortigate-network-metadata.service';
import { Case } from '../case-management/case.entity/case.entity';
import { CaseFile } from '../case-management/case-file.entity/case-file.entity';
import { NumberingService } from '../case-management/numbering.service';
import { IncomingLetter } from '../incoming-letters/incoming-letter.entity/incoming-letter.entity';
import {
  DocumentAccessService,
  Step6Actor,
  Step6Scope,
  Step6ScopedResource,
} from '../document-access/document-access.service';
import { CrossSectionDocumentAccessService } from '../document-access/cross-section-document-access.service';
import {
  SENSITIVE_CLASSIFICATIONS,
  SecurityClassification,
} from '../security-classification.enum';
import { assertClassificationAtLeast } from '../security-classification.rules';
import {
  buildEscapedLikePattern,
  LIKE_ESCAPE_CLAUSE,
} from '../query-text-filter.util';
import {
  UploadedDocumentFile,
  validateUploadedFile,
} from '../storage/document-file-validation';
import {
  DocumentStorageService,
  ReadStoredFileResult,
} from '../storage/document-storage.service';
import {
  toDocumentResponse,
  toPaginatedDocumentResponse,
  toPaginatedDocumentVersionResponse,
} from './document.mapper';
import {
  DocumentStatus,
  OcrStatus,
  StorageProvider,
} from './document.enums';
import { Document } from './document.entity/document.entity';
import { DocumentVersion } from './document.entity/document-version.entity/document-version.entity';
import {
  computeStorageKeyHash,
  normalizeStorageKey,
  STORAGE_KEY_COLUMN_LENGTH,
} from './storage-key-hash.util';
import { DocumentQueryDto } from './dto/document-query.dto/document-query.dto';
import { DocumentVersionQueryDto } from './dto/document-version-query.dto/document-version-query.dto';
import {
  DocumentResponseDto,
  PaginatedDocumentResponseDto,
  PaginatedDocumentVersionResponseDto,
} from './dto/document-response.dto/document-response.dto';

const AUDIT_ENTITY_TYPE = 'document';
const VERSION_AUDIT_ENTITY_TYPE = 'document_version';
const SYSTEM_ADMINISTRATOR = 'system_administrator';
const EXECUTIVE_OFFICER = 'executive_officer';
const ASSISTANT_SECRETARY = 'assistant_secretary';
const OFFICER = 'officer';
const STAFF = 'staff';
const SECTION_SCOPED_ROLES = [OFFICER, STAFF];
const SHA256_PATTERN = /^[a-f0-9]{64}$/;
const MAX_SIGNED_BIGINT = 9223372036854775807n;
const MAX_TEXT_BYTE_LENGTH = 65535;

/** Driver codes for races that are safe to report as a client-visible conflict. */
function isConcurrentWriteConflict(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const code = String((error as { code?: unknown }).code ?? '');
  return code === 'ER_DUP_ENTRY' || code === 'ER_LOCK_DEADLOCK';
}

interface VersionFields {
  classification?: SecurityClassification;
  storageProvider: StorageProvider;
  storageBucket?: string;
  storagePath: string;
  storageKey: string;
  mimeType: string;
  fileSize: string;
  sha256Checksum: string;
  originalFilename: string;
  reason: string;
  notes?: string;
  ocrStatus?: OcrStatus;
}

interface CreateDocumentInput extends VersionFields {
  documentNumber: string;
  title: string;
  description?: string;
  classification: SecurityClassification;
  incomingLetterId?: number;
  caseId?: number;
  caseFileId: number;
  departmentId?: number;
  sectionId?: number;
}

interface CreateDocumentVersionInput extends VersionFields {
  documentId: number;
}

interface UpdateDocumentInput {
  documentId: number;
  title?: string;
  description?: string;
  classification?: SecurityClassification;
  reason?: string;
  notes?: string;
}

interface ChangeDocumentStatusInput {
  documentId: number;
  status: DocumentStatus;
  reason: string;
  notes?: string;
}

interface UpdateDocumentOcrInput {
  documentId: number;
  versionId: number;
  ocrStatus: OcrStatus;
  ocrExtractedText?: string;
  ocrCompletedAt?: string;
  ocrError?: string;
  reason: string;
  notes?: string;
}

interface UploadDocumentInput {
  title: string;
  description?: string;
  classification: SecurityClassification;
  incomingLetterId?: number;
  caseId?: number;
  caseFileId: number;
  departmentId?: number;
  sectionId?: number;
  reason: string;
  notes?: string;
}

interface UploadVersionInput {
  documentId: number;
  classification?: SecurityClassification;
  reason: string;
  notes?: string;
}

interface RenameDocumentInput {
  documentId: number;
  title: string;
  reason: string;
}

export interface DocumentFilePayload {
  buffer: Buffer;
  mimeType: string;
  filename: string;
  originalFilename: string;
  contentDisposition: string;
  documentId: number;
  versionId: number;
}

type FileAccessMode = 'download' | 'preview';

interface DocumentTarget {
  departmentId: number;
  sectionId: number | null;
  incomingLetterId: number | null;
  caseId: number | null;
  caseFileId: number;
  caseFile: CaseFile;
  parentCase: Case;
}

@Injectable()
export class DocumentsService {
  constructor(
    @InjectRepository(Document)
    private readonly documentRepository: Repository<Document>,
    @InjectRepository(DocumentVersion)
    private readonly versionRepository: Repository<DocumentVersion>,
    @InjectRepository(IncomingLetter)
    private readonly letterRepository: Repository<IncomingLetter>,
    private readonly access: DocumentAccessService,
    private readonly auditService: AuditService,
    private readonly dataSource: DataSource,
    private readonly storage: DocumentStorageService,
    private readonly numberingService: NumberingService,
    private readonly crossSectionAccess: CrossSectionDocumentAccessService,
    private readonly fortigateMetadata?: FortigateNetworkMetadataService,
  ) {}

  // ---------------------------------------------------------------------------
  // Reads
  // ---------------------------------------------------------------------------

  async findAll(
    actor: Step6Actor,
    query: DocumentQueryDto,
  ): Promise<PaginatedDocumentResponseDto> {
    const scope = await this.access.resolveScope(actor);
    const qb = this.buildDocumentQuery();

    await this.access.applyScopeFilters(
      qb,
      scope,
      {
        department_id: query.department_id,
        section_id: query.section_id,
        created_by: query.created_by,
        classification: query.classification,
      },
      {
        alias: 'document',
        assigneeColumn: 'created_by',
        sectionColumn: 'caseFile.responsible_section_id',
        enforceSectionScope: false,
        allowExecutiveTopSecretAcrossDepartments: true,
      },
    );

    if (query.status !== undefined) {
      qb.andWhere('document.status = :filterStatus', {
        filterStatus: query.status,
      });
    }
    if (query.incoming_letter_id !== undefined) {
      qb.andWhere('document.incoming_letter_id = :filterLetterId', {
        filterLetterId: query.incoming_letter_id,
      });
    }
    if (query.case_id !== undefined) {
      qb.andWhere('document.case_id = :filterCaseId', {
        filterCaseId: query.case_id,
      });
    }
    if (query.case_file_id !== undefined) {
      qb.andWhere('document.case_file_id = :filterCaseFileId', {
        filterCaseFileId: query.case_file_id,
      });
    }

    if (query.case_number !== undefined) {
      qb.andWhere(
        `LOWER(caseRecord.case_number) LIKE :filterCaseNumber ${LIKE_ESCAPE_CLAUSE}`,
        { filterCaseNumber: buildEscapedLikePattern(query.case_number) },
      );
    }
    if (query.case_file_number !== undefined) {
      qb.andWhere(
        `(LOWER(caseFile.file_number) LIKE :filterCaseFileNumber ${LIKE_ESCAPE_CLAUSE}` +
          ` OR LOWER(caseFile.file_reference) LIKE :filterCaseFileNumber ${LIKE_ESCAPE_CLAUSE})`,
        {
          filterCaseFileNumber: buildEscapedLikePattern(
            query.case_file_number,
          ),
        },
      );
    }
    if (query.title !== undefined) {
      qb.andWhere(
        `LOWER(document.title) LIKE :filterDocumentTitle ${LIKE_ESCAPE_CLAUSE}`,
        { filterDocumentTitle: buildEscapedLikePattern(query.title) },
      );
    }
    if (query.original_filename !== undefined) {
      qb.andWhere(
        `LOWER(currentVersion.original_filename) LIKE :filterOriginalFilename ${LIKE_ESCAPE_CLAUSE}`,
        {
          filterOriginalFilename: buildEscapedLikePattern(
            query.original_filename,
          ),
        },
      );
    }

    this.applyVersionVisibilityFilter(
      qb,
      scope,
      'document.department_id',
      'currentVersion',
    );

    this.access.applyDateFilters(qb, query, 'document.created_at');

    const { page, limit } = this.access.normalizePagination(query);
    const result = await this.access.paginate(
      qb,
      page,
      limit,
      'document.created_at',
      'document.id',
    );

    return toPaginatedDocumentResponse(result.items, result.pagination);
  }

  async findOne(
    actor: Step6Actor,
    documentId: number,
  ): Promise<DocumentResponseDto> {
    const scope = await this.access.resolveScope(actor);
    return this.loadDetail(this.documentRepository.manager, scope, documentId);
  }

  async findVersions(
    actor: Step6Actor,
    documentId: number,
    query: DocumentVersionQueryDto,
  ): Promise<PaginatedDocumentVersionResponseDto> {
    const scope = await this.access.resolveScope(actor);
    const document = await this.getDocumentById(
      this.documentRepository.manager,
      documentId,
    );
    this.access.assertReadScope(
      { ...this.documentScopeResource(document), section_id: scope.sectionId },
      scope,
    );

    if (query.classification !== undefined) {
      this.access.assertViewClassification(
        scope,
        query.classification,
        document.department_id,
      );
    }

    const qb = this.buildVersionQuery().andWhere(
      'version.document_id = :documentId',
      { documentId },
    );

    this.applyVersionVisibilityFilter(qb, scope, document.department_id);

    if (query.version_number !== undefined) {
      qb.andWhere('version.version_number = :filterVersionNumber', {
        filterVersionNumber: query.version_number,
      });
    }
    if (query.uploaded_by !== undefined) {
      qb.andWhere('version.uploaded_by = :filterUploaderId', {
        filterUploaderId: query.uploaded_by,
      });
    }
    if (query.classification !== undefined) {
      qb.andWhere('version.classification = :filterClassification', {
        filterClassification: query.classification,
      });
    }

    this.access.applyDateFilters(qb, query, 'version.created_at');

    const { page, limit } = this.access.normalizePagination(query);
    const result = await this.access.paginate(
      qb,
      page,
      limit,
      'version.version_number',
      'version.id',
    );

    return toPaginatedDocumentVersionResponse(result.items, result.pagination);
  }

  // ---------------------------------------------------------------------------
  // Mutations
  // ---------------------------------------------------------------------------

  async create(
    input: CreateDocumentInput,
    actor: Step6Actor,
  ): Promise<DocumentResponseDto> {
    this.access.assertText(input.documentNumber, 'document_number', 2, 100);
    this.access.assertText(input.title, 'title', 1, 255);
    this.access.assertDescription(input.description);
    this.assertCaseFileId(input.caseFileId);
    this.validateVersionFields(input);

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.access.assertOperational(scope);

      await this.ensureDocumentNumberAvailable(manager, input.documentNumber);
      await this.ensureStorageKeyAvailable(manager, input.storageKey);
      const target = await this.resolveDocumentTarget(manager, scope, input);
      this.assertTargetInScope(scope, target);
      this.assertVersionClassification(
        input.classification,
        input.classification,
      );
      this.access.assertViewClassification(
        scope,
        input.classification,
        target.departmentId,
      );

      const document = manager.create(Document, {
        document_number: input.documentNumber.trim(),
        title: input.title.trim(),
        description: this.access.normalizeDescription(input.description),
        classification: input.classification,
        status: DocumentStatus.ACTIVE,
        incoming_letter_id: target.incomingLetterId,
        case_id: target.caseId,
        case_file_id: target.caseFileId,
        department_id: target.departmentId,
        section_id: target.sectionId,
        current_version_id: null,
        created_by: scope.user.id,
        last_actor_id: scope.user.id,
        archived_by: null,
        archived_at: null,
      });

      const savedDocument = await manager.save(Document, document);
      const version = await this.insertVersion(
        manager,
        savedDocument.id,
        1,
        input.classification,
        input,
        scope.user.id,
      );

      savedDocument.current_version_id = version.id;
      const saved = await manager.save(Document, savedDocument);

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: 'DOCUMENT_CREATED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: saved.id,
          description: 'Document created with initial immutable version.',
          old_values: null,
          new_values: this.documentSnapshot(saved),
        },
        manager,
      );

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: 'DOCUMENT_VERSION_CREATED',
          entity_type: VERSION_AUDIT_ENTITY_TYPE,
          entity_id: version.id,
          description: 'Initial document version created.',
          old_values: null,
          new_values: this.versionSnapshot(version),
        },
        manager,
      );

      return this.loadDetail(manager, scope, saved.id);
    });
  }

  async createVersion(
    input: CreateDocumentVersionInput,
    actor: Step6Actor,
  ): Promise<DocumentResponseDto> {
    this.validateVersionFields(input);

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.access.assertOperational(scope);

      const document = await this.getDocumentForMutation(
        manager,
        input.documentId,
      );
      this.access.assertWriteScope(
        {
          ...this.documentScopeResource(document),
          section_id: await this.getCaseFileOwnerSectionId(
            manager,
            document.case_file_id,
          ),
        },
        scope,
      );
      this.assertDocumentMutable(document);

      const classification = input.classification ?? document.classification;
      if (classification !== document.classification) {
        throw new BadRequestException('A new Document version must keep the current Document classification. Use the classification-request workflow to increase it.');
      }
      this.assertVersionClassification(document.classification, classification);
      this.access.assertViewClassification(
        scope,
        classification,
        document.department_id,
      );

      const lastVersion = await manager
        .getRepository(DocumentVersion)
        .createQueryBuilder('version')
        .where('version.document_id = :documentId', {
          documentId: document.id,
        })
        .orderBy('version.version_number', 'DESC')
        .setLock('pessimistic_write')
        .getOne();

      const versionNumber = (lastVersion?.version_number ?? 0) + 1;

      await this.ensureStorageKeyAvailable(manager, input.storageKey);

      const version = await this.insertVersion(
        manager,
        document.id,
        versionNumber,
        classification,
        input,
        scope.user.id,
      );

      document.current_version_id = version.id;
      document.classification = classification;
      document.last_actor_id = scope.user.id;
      const saved = await manager.save(Document, document);

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: 'DOCUMENT_VERSION_CREATED',
          entity_type: VERSION_AUDIT_ENTITY_TYPE,
          entity_id: version.id,
          description: `Immutable document version ${versionNumber} created.`,
          old_values: null,
          new_values: this.versionSnapshot(version),
        },
        manager,
      );

      return this.loadDetail(manager, scope, saved.id);
    });
  }

  /**
   * Validates target scope/classification before any bytes are written so a
   * rejected upload cannot leave an untracked physical file.
   */
  private async prepareDocumentUpload(
    input: UploadDocumentInput,
    actor: Step6Actor,
  ): Promise<string> {
    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.access.assertOperational(scope);

      const target = await this.resolveDocumentTarget(
        manager,
        scope,
        {
          ...input,
          documentNumber: '',
          storageProvider: StorageProvider.LOCAL,
          storagePath: 'preflight',
          storageKey: `preflight-${randomUUID()}`,
          mimeType: 'application/octet-stream',
          fileSize: '0',
          sha256Checksum: '0'.repeat(64),
          originalFilename: 'preflight',
        } as unknown as CreateDocumentInput,
      );

      this.assertTargetInScope(scope, target);
      this.access.assertViewClassification(
        scope,
        input.classification,
        target.departmentId,
      );

      const allocation = await this.numberingService.nextDocumentNumber();
      await this.ensureDocumentNumberAvailable(
        manager,
        allocation.document_number,
      );

      return allocation.document_number;
    });
  }

  private async prepareVersionUpload(
    input: UploadVersionInput,
    actor: Step6Actor,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.access.assertOperational(scope);

      const document = await this.getDocumentForMutation(
        manager,
        input.documentId,
      );
      this.access.assertWriteScope(
        {
          ...this.documentScopeResource(document),
          section_id: await this.getCaseFileOwnerSectionId(manager, document.case_file_id),
        },
        scope,
      );
      this.assertDocumentMutable(document);

      const classification = input.classification ?? document.classification;
      if (classification !== document.classification) {
        throw new BadRequestException('A new Document version must keep the current Document classification. Use the classification-request workflow to increase it.');
      }
      this.assertVersionClassification(document.classification, classification);
      this.access.assertViewClassification(
        scope,
        classification,
        document.department_id,
      );
    });
  }

  /** Upload bytes and create the Document + immutable version atomically. */
  async uploadDocument(
    file: UploadedDocumentFile | undefined,
    input: UploadDocumentInput,
    actor: Step6Actor,
  ): Promise<DocumentResponseDto> {
    let stored: Awaited<ReturnType<DocumentStorageService['store']>> | undefined;

    try {
      const validated = validateUploadedFile(file, this.storage.maxFileBytes);
      const documentNumber = await this.prepareDocumentUpload(input, actor);
      stored = await this.storage.store(validated, 'document');

      const result = await this.create(
        {
          documentNumber,
          title: input.title,
          description: input.description,
          classification: input.classification,
          incomingLetterId: input.incomingLetterId,
          caseId: input.caseId,
          caseFileId: input.caseFileId,
          departmentId: input.departmentId,
          sectionId: input.sectionId,
          storageProvider: stored.storageProvider,
          storageBucket: stored.storageBucket,
          storagePath: stored.storagePath,
          storageKey: stored.storageKey,
          mimeType: stored.mimeType,
          fileSize: stored.fileSize,
          sha256Checksum: stored.sha256Checksum,
          originalFilename: stored.originalFilename,
          reason: input.reason,
          notes: input.notes,
        },
        actor,
      );

      await this.storage.commit(stored.storageKey).catch(() => undefined);
      return result;
    } catch (error) {
      if (stored) {
        await this.storage.rollback(stored).catch(() => undefined);
      }

      if (isConcurrentWriteConflict(error)) {
        throw new ConflictException(
          'Another upload with the same unique value is already in progress. Retry the upload.',
        );
      }
      throw error;
    }
  }

  /** Append a new immutable version backed by a newly stored physical file. */
  async uploadVersion(
    file: UploadedDocumentFile | undefined,
    input: UploadVersionInput,
    actor: Step6Actor,
  ): Promise<DocumentResponseDto> {
    let stored: Awaited<ReturnType<DocumentStorageService['store']>> | undefined;

    try {
      const validated = validateUploadedFile(file, this.storage.maxFileBytes);
      await this.prepareVersionUpload(input, actor);
      stored = await this.storage.store(validated, 'version');

      const result = await this.createVersion(
        {
          documentId: input.documentId,
          classification: input.classification,
          storageProvider: stored.storageProvider,
          storageBucket: stored.storageBucket,
          storagePath: stored.storagePath,
          storageKey: stored.storageKey,
          mimeType: stored.mimeType,
          fileSize: stored.fileSize,
          sha256Checksum: stored.sha256Checksum,
          originalFilename: stored.originalFilename,
          reason: input.reason,
          notes: input.notes,
        },
        actor,
      );

      await this.storage.commit(stored.storageKey).catch(() => undefined);
      return result;
    } catch (error) {
      if (stored) {
        await this.storage.rollback(stored).catch(() => undefined);
      }

      if (isConcurrentWriteConflict(error)) {
        throw new ConflictException(
          'Another version upload is already in progress. Retry the upload.',
        );
      }
      throw error;
    }
  }

  /**
   * Rename the human-facing Document title. Physical storage, storage keys,
   * checksums and immutable original filenames are never changed.
   */
  async rename(
    input: RenameDocumentInput,
    actor: Step6Actor,
  ): Promise<DocumentResponseDto> {
    this.access.assertText(input.title, 'title', 1, 255);
    this.access.validateReason(input.reason, 'A rename reason is required.');

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.access.assertOperational(scope);

      const document = await this.getDocumentForMutation(
        manager,
        input.documentId,
      );
      this.access.assertWriteScope(
        {
          ...this.documentScopeResource(document),
          section_id: await this.getCaseFileOwnerSectionId(manager, document.case_file_id),
        },
        scope,
      );
      this.assertDocumentMutable(document);

      const oldValues = { title: document.title };
      document.title = input.title.trim();
      document.last_actor_id = scope.user.id;
      const saved = await manager.save(Document, document);

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: 'DOCUMENT_RENAMED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: saved.id,
          description: `Document title renamed from "${oldValues.title}" to "${saved.title}". reason=${input.reason.trim()}`,
          old_values: oldValues,
          new_values: {
            ...this.documentSnapshot(saved),
            reason: input.reason.trim(),
          },
        },
        manager,
      );

      return this.loadDetail(manager, scope, saved.id);
    });
  }

  /**
   * Authenticated binary access. Integrity is verified before the critical
   * audit row is written so a failed read never produces a false access log.
   */
  async accessFile(
    actor: Step6Actor,
    documentId: number,
    versionId: number | null,
    reason: string | undefined,
    mode: FileAccessMode,
    requestContext?: { ipAddress?: string | null; userAgent?: string | null },
  ): Promise<DocumentFilePayload> {
    const auditReason = (reason ?? '').trim();
    if (
      mode === 'download' ||
      (auditReason.length > 0 && auditReason.length < 3)
    ) {
      this.access.validateReason(
        auditReason,
        'A download reason is required.',
      );
    }
    const effectiveReason = auditReason || 'Document preview requested.';

    let file: ReadStoredFileResult;
    let resolvedDocumentId = 0;
    let resolvedVersionId = 0;
    let crossSectionGrant: { id: number; reviewed_by: number | null; expires_at: Date | null; granted_days: number } | null = null;

    await this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      const document = await this.getDocumentById(manager, documentId);
      const version = versionId
        ? await this.getVersionById(manager, versionId)
        : document.current_version_id
          ? await this.getVersionById(manager, document.current_version_id)
          : await this.getLatestVersion(manager, document.id);

      if (Number(version.document_id) !== Number(document.id)) {
        throw new NotFoundException(
          'Document version not found for this Document.',
        );
      }

      const ownerSectionId = await this.getCaseFileOwnerSectionId(
        manager,
        document.case_file_id,
        true,
      );
      const documentResource = {
        ...this.documentScopeResource(document),
        section_id: ownerSectionId,
      };
      const versionResource: Step6ScopedResource = {
        department_id: document.department_id,
        section_id: ownerSectionId,
        assigned_to_id: document.created_by,
        classification: version.classification,
        created_by: version.uploaded_by,
      };

      // Classification and Department boundaries are always enforced first.
      // For Staff/Officers, Section ownership is then evaluated against the
      // Case File owner. Do not call assertReadScope with the requester's own
      // Section before checking a grant: that would reject valid cross-Section
      // grants before they can be considered.
      this.access.assertViewClassification(
        scope, document.classification, document.department_id,
      );
      this.access.assertViewClassification(
        scope, version.classification, document.department_id,
      );
      if (!this.access.isDepartmentInScope(scope, document.department_id)) {
        throw new ForbiddenException('The Document is outside your Department scope.');
      }

      if (['officer', 'staff'].includes(scope.roleCode)) {
        const inOwnerSection = scope.sectionId !== null &&
          Number(scope.sectionId) === Number(ownerSectionId);
        if (!inOwnerSection) {
          crossSectionGrant = await this.crossSectionAccess.findActiveGrant(
            manager, document.id, scope.user.id, ownerSectionId,
          );
          if (!crossSectionGrant) {
            throw new ForbiddenException('The Document is outside your Section scope and no active Cross-Section access grant exists.');
          }
        }
      } else {
        // Non-operational oversight roles retain their existing role-specific
        // read policy; a cross-Section grant is not used to elevate them.
        this.access.assertReadScope(documentResource, scope);
        this.access.assertReadScope(versionResource, scope);
      }

      if (mode === 'download') {
        this.access.assertDownloadClassification(
          scope,
          document.classification,
          document.department_id,
        );
        this.access.assertDownloadClassification(
          scope,
          version.classification,
          document.department_id,
        );
      }

      file = await this.storage.read({
        storage_provider: version.storage_provider,
        storage_bucket: version.storage_bucket,
        storage_path: version.storage_path,
        storage_key: version.storage_key,
        sha256_checksum: version.sha256_checksum,
        mime_type: version.mime_type,
        original_filename: version.original_filename,
      });

      const action =
        mode === 'download'
          ? versionId
            ? 'DOCUMENT_VERSION_DOWNLOADED'
            : 'DOCUMENT_DOWNLOADED'
          : versionId
            ? 'DOCUMENT_VERSION_ACCESSED'
            : 'DOCUMENT_ACCESSED';

      const clientIp = requestContext?.ipAddress?.trim() || null;
      const network = this.fortigateMetadata
        ? await this.fortigateMetadata.lookupClient(clientIp)
        : { mac: null, hostname: null, networkInterface: null, vlanId: null, status: 'unavailable' as const };

      await this.auditService.createCritical(
        {
          user_id: scope.user.id,
          ip_address: clientIp,
          user_agent: requestContext?.userAgent?.slice(0, 500) ?? null,
          action,
          entity_type: versionId ? VERSION_AUDIT_ENTITY_TYPE : AUDIT_ENTITY_TYPE,
          entity_id: versionId ? version.id : document.id,
          description: this.fileAccessDescription(
            mode,
            document.classification,
            version.classification,
            effectiveReason,
          ),
          old_values: null,
          new_values: {
            ...this.versionSnapshot(version),
            document_id: document.id,
            document_number: document.document_number,
            access_mode: mode,
            cross_section_access_request_id: crossSectionGrant?.id ?? null,
            cross_section_access_approved_by: crossSectionGrant?.reviewed_by ?? null,
            cross_section_access_duration_days: crossSectionGrant?.granted_days ?? null,
            cross_section_access_expires_at: crossSectionGrant?.expires_at ?? null,
            reason: effectiveReason,
            accessed_at: new Date(),
            client_ip: clientIp,
            client_mac: network.mac ?? 'Unavailable',
            client_hostname: network.hostname ?? 'Unavailable',
            network_interface: network.networkInterface ?? 'Unavailable',
            vlan_id: network.vlanId ?? 'Unavailable',
            network_metadata_status: network.status,
          },
        },
        manager,
      );

      resolvedDocumentId = document.id;
      resolvedVersionId = version.id;
    });

    return {
      buffer: file!.buffer,
      mimeType: file!.mimeType,
      filename: file!.filename,
      originalFilename: file!.originalFilename,
      contentDisposition:
        mode === 'download'
          ? this.storage.attachmentHeader(file!.filename)
          : this.storage.previewHeader(file!.filename, file!.previewable),
      documentId: resolvedDocumentId,
      versionId: resolvedVersionId,
    };
  }

  private fileAccessDescription(
    mode: FileAccessMode,
    documentClassification: SecurityClassification,
    versionClassification: SecurityClassification,
    reason: string,
  ): string {
    const sensitive =
      SENSITIVE_CLASSIFICATIONS.includes(documentClassification) ||
      SENSITIVE_CLASSIFICATIONS.includes(versionClassification);

    return `${mode === 'download' ? 'Document download' : 'Document preview'} ${sensitive ? 'under hard classification rules ' : ''}document_classification=${documentClassification} version_classification=${versionClassification} reason=${reason}`;
  }

  async update(
    input: UpdateDocumentInput,
    actor: Step6Actor,
  ): Promise<DocumentResponseDto> {
    this.access.validateNotes(input.notes);

    if (
      input.title === undefined &&
      input.description === undefined &&
      input.classification === undefined
    ) {
      throw new BadRequestException('At least one Document field is required.');
    }

    if (input.title !== undefined) {
      this.access.assertText(input.title, 'title', 1, 255);
    }
    this.access.assertDescription(input.description);

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.access.assertOperational(scope);

      const document = await this.getDocumentForMutation(
        manager,
        input.documentId,
      );
      this.access.assertWriteScope(
        {
          ...this.documentScopeResource(document),
          section_id: await this.getCaseFileOwnerSectionId(manager, document.case_file_id),
        },
        scope,
      );
      this.assertDocumentMutable(document);

      if (
        input.classification !== undefined &&
        input.classification !== document.classification
      ) {
        throw new BadRequestException(
          'Document classification can only be changed through the Assistant Secretary approval workflow.',
        );
      }

      const oldValues = this.documentSnapshot(document);

      if (input.title !== undefined) {
        document.title = input.title.trim();
      }
      if (input.description !== undefined) {
        document.description = this.access.normalizeDescription(
          input.description,
        );
      }
      document.last_actor_id = scope.user.id;

      const saved = await manager.save(Document, document);

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: 'DOCUMENT_UPDATED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: saved.id,
          description: 'Document metadata updated.',
          old_values: oldValues,
          new_values: this.documentSnapshot(saved),
        },
        manager,
      );

      return this.loadDetail(manager, scope, saved.id);
    });
  }

  async changeStatus(
    input: ChangeDocumentStatusInput,
    actor: Step6Actor,
  ): Promise<DocumentResponseDto> {
    this.access.validateReason(
      input.reason,
      'A status change reason is required.',
    );
    this.access.validateNotes(input.notes);

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.access.assertOperational(scope);

      const document = await this.getDocumentForMutation(
        manager,
        input.documentId,
      );
      this.access.assertWriteScope(
        {
          ...this.documentScopeResource(document),
          section_id: await this.getCaseFileOwnerSectionId(manager, document.case_file_id),
        },
        scope,
      );

      if (document.status === input.status) {
        throw new BadRequestException(
          `The Document is already ${document.status}.`,
        );
      }

      const validTransition =
        (document.status === DocumentStatus.ACTIVE &&
          input.status === DocumentStatus.ARCHIVED) ||
        (document.status === DocumentStatus.ARCHIVED &&
          input.status === DocumentStatus.ACTIVE);

      if (!validTransition) {
        throw new BadRequestException(
          `Cannot change Document status from ${document.status} to ${input.status}.`,
        );
      }

      const oldValues = this.documentSnapshot(document);
      const oldStatus = document.status;

      document.status = input.status;
      document.last_actor_id = scope.user.id;

      if (input.status === DocumentStatus.ARCHIVED) {
        document.archived_by = scope.user.id;
        document.archived_at = new Date();
      } else {
        document.archived_by = null;
        document.archived_at = null;
      }

      const saved = await manager.save(Document, document);

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: 'DOCUMENT_STATUS_CHANGED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: saved.id,
          description: `Document status changed from ${oldStatus} to ${saved.status}.`,
          old_values: oldValues,
          new_values: this.documentSnapshot(saved),
        },
        manager,
      );

      return this.loadDetail(manager, scope, saved.id);
    });
  }

  /**
   * Adds OCR metadata to a version without touching the immutable source
   * fields (checksum, storage coordinates, filename, classification, etc.).
   * OCR can never become the source of truth.
   */
  async updateOcr(
    input: UpdateDocumentOcrInput,
    actor: Step6Actor,
  ): Promise<DocumentResponseDto> {
    this.access.validateReason(input.reason, 'An OCR update reason is required.');
    this.access.validateNotes(input.notes);

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.access.assertOperational(scope);

      const document = await this.getDocumentForMutation(
        manager,
        input.documentId,
      );
      this.access.assertWriteScope(
        {
          ...this.documentScopeResource(document),
          section_id: await this.getCaseFileOwnerSectionId(manager, document.case_file_id),
        },
        scope,
      );
      this.assertDocumentMutable(document);

      const version = await this.getVersionById(manager, input.versionId);
      if (Number(version.document_id) !== Number(document.id)) {
        throw new NotFoundException(
          'Document version not found for this Document.',
        );
      }

      if (version.is_source_of_truth === false) {
        throw new BadRequestException(
          'OCR metadata cannot replace the original version as source of truth.',
        );
      }

      const completedAt = input.ocrCompletedAt
        ? new Date(input.ocrCompletedAt)
        : null;
      if (completedAt && Number.isNaN(completedAt.getTime())) {
        throw new BadRequestException('ocr_completed_at must be a valid date.');
      }

      if (
        input.ocrExtractedText &&
        Buffer.byteLength(input.ocrExtractedText, 'utf8') > MAX_TEXT_BYTE_LENGTH
      ) {
        throw new BadRequestException(
          'ocr_extracted_text exceeds the supported TEXT column capacity.',
        );
      }

      const oldValues = this.versionSnapshot(version);

      version.ocr_status = input.ocrStatus;
      version.ocr_extracted_text = input.ocrExtractedText ?? null;
      version.ocr_completed_at = completedAt;
      version.ocr_error = input.ocrError ?? null;

      // Save through the entity so the column-scoped immutability guard is
      // enforced. OCR is derived metadata; source identity remains unchanged.
      const updated = await manager.save(DocumentVersion, version);

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: 'DOCUMENT_OCR_UPDATED',
          entity_type: VERSION_AUDIT_ENTITY_TYPE,
          entity_id: updated.id,
          description: `OCR metadata updated for document version ${updated.version_number}. reason=${input.reason.trim()}`,
          old_values: oldValues,
          new_values: this.versionSnapshot(updated),
        },
        manager,
      );

      return this.loadDetail(manager, scope, document.id);
    });
  }

  // ---------------------------------------------------------------------------
  // Validation and scope helpers
  // ---------------------------------------------------------------------------

  private validateVersionFields(input: VersionFields): void {
    this.access.validateReason(input.reason, 'A version reason is required.');
    this.access.validateNotes(input.notes);
    this.access.assertText(input.storagePath, 'storage_path', 1, 1000);
    this.access.assertText(
      input.storageKey,
      'storage_key',
      1,
      STORAGE_KEY_COLUMN_LENGTH,
    );
    this.access.assertText(input.mimeType, 'mime_type', 1, 255);
    this.access.assertText(input.originalFilename, 'original_filename', 1, 255);

    if (input.storageBucket !== undefined) {
      this.access.assertText(input.storageBucket, 'storage_bucket', 1, 255);
    }

    if (
      typeof input.fileSize !== 'string' ||
      !/^\d+$/.test(input.fileSize) ||
      BigInt(input.fileSize) > MAX_SIGNED_BIGINT
    ) {
      throw new BadRequestException(
        'file_size must be a non-negative integer within signed BIGINT range.',
      );
    }

    if (
      typeof input.sha256Checksum !== 'string' ||
      !SHA256_PATTERN.test(input.sha256Checksum.toLowerCase())
    ) {
      throw new BadRequestException(
        'sha256_checksum must be a 64-character hexadecimal SHA-256 hash.',
      );
    }
  }

  private async getCaseFileOwnerSectionId(
    manager: EntityManager,
    caseFileId: number | null,
    lockOwner = false,
  ): Promise<number> {
    if (!caseFileId) {
      throw new ForbiddenException(
        'Document access requires a linked Case File owner.',
      );
    }
    const query = manager.getRepository(CaseFile).createQueryBuilder('caseFile')
      .select(['caseFile.id', 'caseFile.responsible_section_id'])
      .where('caseFile.id = :caseFileId', { caseFileId });
    if (lockOwner) query.setLock('pessimistic_read');
    const caseFile = await query.getOne();
    if (!caseFile || !caseFile.responsible_section_id) {
      throw new ForbiddenException(
        'The linked Case File has no Responsible Section.',
      );
    }
    return Number(caseFile.responsible_section_id);
  }

  private documentScopeResource(document: Document): Step6ScopedResource {
    return {
      department_id: document.department_id,
      // Metadata is Department-visible. Binary access and mutations inject
      // the authoritative Case File owner Section explicitly.
      section_id: null,
      assigned_to_id: document.created_by,
      classification: document.classification,
      created_by: document.created_by,
    };
  }

  /**
   * Version metadata carries its own classification snapshot, so it must be
   * filtered independently of the parent Document classification.
   */
  private applyVersionVisibilityFilter<T>(
    qb: SelectQueryBuilder<T>,
    scope: Step6Scope,
    department: number | string,
    alias = 'version',
  ): void {
    const excludeTopSecret = {
      excludedVersionClassification: SecurityClassification.TOP_SECRET,
    };

    if (scope.roleCode === SYSTEM_ADMINISTRATOR) {
      qb.andWhere(
        `${alias}.classification <> :excludedVersionClassification`,
        excludeTopSecret,
      );
      return;
    }

    if (scope.roleCode === EXECUTIVE_OFFICER) {
      return;
    }

    if (scope.roleCode !== ASSISTANT_SECRETARY || !scope.mappedDepartmentId) {
      qb.andWhere(
        `${alias}.classification <> :excludedVersionClassification`,
        excludeTopSecret,
      );
      return;
    }

    if (typeof department === 'number') {
      if (Number(department) !== Number(scope.mappedDepartmentId)) {
        qb.andWhere(
          `${alias}.classification <> :excludedVersionClassification`,
          excludeTopSecret,
        );
      }
      return;
    }

    qb.andWhere(
      `(${alias}.classification <> :excludedVersionClassification OR ${department} = :assistantMappedDepartmentId)`,
      {
        ...excludeTopSecret,
        assistantMappedDepartmentId: scope.mappedDepartmentId,
      },
    );
  }

  private assertTargetInScope(scope: Step6Scope, target: DocumentTarget): void {
    if (scope.unrestricted) {
      return;
    }

    if (!this.access.isDepartmentInScope(scope, target.departmentId)) {
      throw new ForbiddenException(
        'The target Department is outside your permitted scope.',
      );
    }

    if (SECTION_SCOPED_ROLES.includes(scope.roleCode)) {
      if (
        !scope.sectionId ||
        !target.sectionId ||
        Number(target.sectionId) !== Number(scope.sectionId)
      ) {
        throw new ForbiddenException(
          'The target Case File is not owned by your active Section.',
        );
      }
    }
  }

  private assertDocumentMutable(document: Document): void {
    if (document.status !== DocumentStatus.ACTIVE) {
      throw new BadRequestException(
        `An ${document.status} Document cannot be modified.`,
      );
    }
  }

  private assertCaseFileId(caseFileId: number | null | undefined): void {
    if (!Number.isInteger(Number(caseFileId)) || Number(caseFileId) < 1) {
      throw new BadRequestException(
        'case_file_id is required for an operational Document.',
      );
    }
  }

  /** Document -> DocumentVersion downward classification inheritance. */
  private assertVersionClassification(
    documentClassification: SecurityClassification,
    versionClassification: SecurityClassification,
  ): void {
    assertClassificationAtLeast(
      documentClassification,
      versionClassification,
      'Document version classification',
    );
  }

  private async resolveDocumentTarget(
    manager: EntityManager,
    scope: Step6Scope,
    input: CreateDocumentInput,
  ): Promise<DocumentTarget> {
    this.assertCaseFileId(input.caseFileId);
    const incomingLetterId = input.incomingLetterId ?? null;

    // Case File is the authoritative operational target. Incoming Letters are
    // provenance only and cannot create a document on their own.
    const caseFile = await this.access.getCaseFileForDocumentLinking(
      manager,
      input.caseFileId,
    );
    const parentCase = await this.access.getCaseForDocumentLinking(
      manager,
      caseFile.case_id,
    );

    if (
      input.caseId !== undefined &&
      input.caseId !== null &&
      Number(input.caseId) !== Number(caseFile.case_id)
    ) {
      throw new BadRequestException(
        'The target Case does not match the target Case File.',
      );
    }

    if (incomingLetterId !== null) {
      const letter = await manager
        .getRepository(IncomingLetter)
        .findOne({ where: { id: incomingLetterId } });

      if (!letter) {
        throw new NotFoundException('Incoming Letter not found.');
      }

      this.access.assertReadScope(
        {
          department_id: letter.department_id,
          section_id: null,
          assigned_to_id: letter.assigned_to_id,
          classification: letter.classification,
          created_by: letter.created_by,
        },
        scope,
      );

      if (
        letter.case_id !== null &&
        Number(letter.case_id) !== Number(caseFile.case_id)
      ) {
        throw new BadRequestException(
          'The Incoming Letter does not belong to the target Case File.',
        );
      }
    }

    // Cases are Department-shared; the Case File is the authoritative
    // Section owner for every Document created beneath it.
    if (!this.access.isDepartmentInScope(scope, parentCase.department_id)) {
      throw new ForbiddenException(
        'The target Case File is outside your Department scope.',
      );
    }
    if (!caseFile.responsible_section_id) {
      throw new BadRequestException(
        'The target Case File must have a Responsible Section before Documents can be added.',
      );
    }
    const ownerSection = await this.access.getActiveSection(
      manager,
      caseFile.responsible_section_id,
    );
    if (Number(ownerSection.department_id) !== Number(parentCase.department_id)) {
      throw new BadRequestException(
        'The Case File Responsible Section must belong to the parent Case Department.',
      );
    }
    const target = {
      departmentId: parentCase.department_id,
      sectionId: ownerSection.id,
    };

    return {
      departmentId: target.departmentId as number,
      sectionId: target.sectionId,
      incomingLetterId,
      caseId: parentCase.id,
      caseFileId: caseFile.id,
      caseFile,
      parentCase,
    };
  }

  // ---------------------------------------------------------------------------
  // Query builders, loaders, snapshots
  // ---------------------------------------------------------------------------

  private buildDocumentQuery(
    manager?: EntityManager,
  ): SelectQueryBuilder<Document> {
    const repository = manager
      ? manager.getRepository(Document)
      : this.documentRepository;

    return repository
      .createQueryBuilder('document')
      .leftJoin('document.department', 'department')
      .addSelect(this.access.safeDepartmentSelect('department'))
      .leftJoin('document.section', 'section')
      .addSelect(this.access.safeSectionSelect('section'))
      .leftJoin('document.case', 'caseRecord')
      .addSelect([
        'caseRecord.id',
        'caseRecord.case_number',
        'caseRecord.title',
        'caseRecord.status',
        'caseRecord.priority',
        'caseRecord.department_id',
        'caseRecord.section_id',
      ])
      .leftJoin('document.caseFile', 'caseFile')
      .addSelect([
        'caseFile.id',
        'caseFile.case_id',
        'caseFile.file_number',
        'caseFile.file_reference',
        'caseFile.file_name',
        'caseFile.status',
      ])
      .leftJoin('document.currentVersion', 'currentVersion')
      .addSelect(this.versionSelect('currentVersion'))
      .leftJoin('currentVersion.uploader', 'currentUploader')
      .addSelect(this.access.safeUserSelect('currentUploader'))
      .leftJoin('currentUploader.role', 'currentUploaderRole')
      .addSelect(['currentUploaderRole.id', 'currentUploaderRole.code'])
      .leftJoin('document.creator', 'creator')
      .addSelect(this.access.safeUserSelect('creator'))
      .leftJoin('creator.role', 'creatorRole')
      .addSelect(['creatorRole.id', 'creatorRole.code'])
      .leftJoin('document.lastActor', 'lastActor')
      .addSelect(this.access.safeUserSelect('lastActor'))
      .leftJoin('lastActor.role', 'lastActorRole')
      .addSelect(['lastActorRole.id', 'lastActorRole.code'])
      .leftJoin('document.archiver', 'archiver')
      .addSelect(this.access.safeUserSelect('archiver'))
      .leftJoin('archiver.role', 'archiverRole')
      .addSelect(['archiverRole.id', 'archiverRole.code']);
  }

  private buildVersionQuery(
    manager?: EntityManager,
  ): SelectQueryBuilder<DocumentVersion> {
    const repository = manager
      ? manager.getRepository(DocumentVersion)
      : this.versionRepository;

    return repository
      .createQueryBuilder('version')
      .select(this.versionSelect('version'))
      .leftJoin('version.uploader', 'uploader')
      .addSelect(this.access.safeUserSelect('uploader'))
      .leftJoin('uploader.role', 'uploaderRole')
      .addSelect(['uploaderRole.id', 'uploaderRole.code']);
  }

  /**
   * Explicit allow-list: internal storage coordinates and integrity hashes
   * are never hydrated into response entities.
   */
  private versionSelect(alias: string): string[] {
    return [
      `${alias}.id`,
      `${alias}.document_id`,
      `${alias}.version_number`,
      `${alias}.classification`,
      `${alias}.storage_provider`,
      `${alias}.mime_type`,
      `${alias}.file_size`,
      `${alias}.original_filename`,
      `${alias}.reason`,
      `${alias}.notes`,
      `${alias}.ocr_status`,
      `${alias}.ocr_extracted_text`,
      `${alias}.ocr_completed_at`,
      `${alias}.ocr_error`,
      `${alias}.is_source_of_truth`,
      `${alias}.uploaded_by`,
      `${alias}.created_at`,
    ];
  }

  private async loadDetail(
    manager: EntityManager,
    scope: Step6Scope,
    documentId: number,
  ): Promise<DocumentResponseDto> {
    const qb = this.buildDocumentQuery(manager).andWhere(
      'document.id = :documentId',
      { documentId },
    );

    await this.access.applyScopeFilters(
      qb,
      scope,
      {},
      {
        alias: 'document',
        assigneeColumn: 'created_by',
        sectionColumn: 'caseFile.responsible_section_id',
        enforceSectionScope: false,
        allowExecutiveTopSecretAcrossDepartments: true,
      },
    );

    this.applyVersionVisibilityFilter(
      qb,
      scope,
      'document.department_id',
      'currentVersion',
    );

    const document = await qb.getOne();
    if (!document) {
      throw new NotFoundException('Document not found.');
    }

    // Document metadata and content summary are Department-visible. Binary
    // preview/download remain Section-protected in accessFile().
    this.access.assertReadScope({ ...this.documentScopeResource(document), section_id: scope.sectionId }, scope);

    const versionsQb = this.buildVersionQuery(manager).where(
      'version.document_id = :documentId',
      { documentId },
    );

    this.applyVersionVisibilityFilter(
      versionsQb,
      scope,
      document.department_id,
    );

    const versions = await versionsQb
      .orderBy('version.version_number', 'DESC')
      .getMany();

    return toDocumentResponse(document, versions);
  }

  private async insertVersion(
    manager: EntityManager,
    documentId: number,
    versionNumber: number,
    classification: SecurityClassification,
    input: VersionFields,
    uploaderId: number,
  ): Promise<DocumentVersion> {
    const version = manager.create(DocumentVersion, {
      document_id: documentId,
      version_number: versionNumber,
      classification,
      storage_provider: input.storageProvider,
      storage_bucket: input.storageBucket ? input.storageBucket.trim() : null,
      storage_path: input.storagePath.trim(),
      storage_key: normalizeStorageKey(input.storageKey),
      storage_key_sha256: computeStorageKeyHash(input.storageKey),
      mime_type: input.mimeType.trim(),
      file_size: input.fileSize,
      sha256_checksum: input.sha256Checksum.toLowerCase(),
      original_filename: input.originalFilename.trim(),
      reason: input.reason.trim(),
      notes: this.access.normalizeNotes(input.notes),
      ocr_status: input.ocrStatus ?? OcrStatus.NOT_REQUIRED,
      ocr_extracted_text: null,
      ocr_completed_at: null,
      ocr_error: null,
      is_source_of_truth: true,
      uploaded_by: uploaderId,
    });

    try {
      return await manager.save(DocumentVersion, version);
    } catch (error) {
      // A concurrent insert can still win the unique-hash race after the
      // pre-flight check. Distinguish a duplicate key from a real hash
      // collision against the persisted original key before failing.
      if (this.isStorageKeyUniqueViolation(error)) {
        await this.ensureStorageKeyAvailable(manager, input.storageKey);
      }
      throw error;
    }
  }

  private isStorageKeyUniqueViolation(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
      return false;
    }

    const details = error as { code?: string; message?: string };
    return (
      details.code === 'ER_DUP_ENTRY' &&
      typeof details.message === 'string' &&
      details.message.includes('uq_document_versions_storage_key_sha256')
    );
  }

  private documentSnapshot(document: Document): Record<string, any> {
    return {
      document_id: document.id,
      document_number: document.document_number,
      title: document.title,
      description: document.description ?? null,
      classification: document.classification,
      status: document.status,
      incoming_letter_id: document.incoming_letter_id ?? null,
      case_id: document.case_id ?? null,
      case_file_id: document.case_file_id ?? null,
      department_id: document.department_id,
      section_id: document.section_id ?? null,
      current_version_id: document.current_version_id ?? null,
      created_by: document.created_by,
      last_actor_id: document.last_actor_id ?? null,
      archived_by: document.archived_by ?? null,
      archived_at: document.archived_at ?? null,
    };
  }

  /**
   * Audit-safe snapshot; no storage coordinates, checksums, or extracted OCR
   * text. The immutable version keeps its checksum for integrity verification.
   */
  private versionSnapshot(version: DocumentVersion): Record<string, any> {
    return {
      document_version_id: version.id,
      document_id: version.document_id,
      version_number: version.version_number,
      classification: version.classification,
      storage_provider: version.storage_provider,
      mime_type: version.mime_type,
      file_size: version.file_size,
      original_filename: version.original_filename,
      reason: version.reason,
      notes: version.notes ?? null,
      ocr_status: version.ocr_status ?? OcrStatus.NOT_REQUIRED,
      is_source_of_truth: version.is_source_of_truth ?? true,
      uploaded_by: version.uploaded_by,
    };
  }

  private async getDocumentById(
    manager: EntityManager,
    documentId: number,
  ): Promise<Document> {
    const document = await manager.getRepository(Document).findOne({
      where: { id: documentId },
    });

    if (!document) {
      throw new NotFoundException('Document not found.');
    }

    return document;
  }

  private async getDocumentForMutation(
    manager: EntityManager,
    documentId: number,
  ): Promise<Document> {
    const document = await manager
      .getRepository(Document)
      .createQueryBuilder('document')
      .setLock('pessimistic_write')
      .where('document.id = :documentId', { documentId })
      .getOne();

    if (!document) {
      throw new NotFoundException('Document not found.');
    }

    return document;
  }

  private async getVersionById(
    manager: EntityManager,
    versionId: number,
  ): Promise<DocumentVersion> {
    const version = await manager.getRepository(DocumentVersion).findOne({
      where: { id: versionId },
    });

    if (!version) {
      throw new NotFoundException('Document version not found.');
    }

    return version;
  }

  private async getLatestVersion(
    manager: EntityManager,
    documentId: number,
  ): Promise<DocumentVersion> {
    const version = await manager
      .getRepository(DocumentVersion)
      .createQueryBuilder('version')
      .where('version.document_id = :documentId', { documentId })
      .orderBy('version.version_number', 'DESC')
      .getOne();

    if (!version) {
      throw new NotFoundException('Document version not found.');
    }

    return version;
  }

  private async ensureDocumentNumberAvailable(
    manager: EntityManager,
    documentNumber: string,
  ): Promise<void> {
    const existing = await manager
      .getRepository(Document)
      .createQueryBuilder('document')
      .setLock('pessimistic_write')
      .where('document.document_number = :documentNumber', {
        documentNumber: documentNumber.trim(),
      })
      .getOne();

    if (existing) {
      throw new ConflictException(
        'A Document with this document_number already exists.',
      );
    }
  }

  private async ensureStorageKeyAvailable(
    manager: EntityManager,
    storageKey: string,
  ): Promise<void> {
    const normalizedKey = normalizeStorageKey(storageKey);
    const keyHash = computeStorageKeyHash(normalizedKey);
    const repository = manager.getRepository(DocumentVersion);

    // The unique index is on the fixed-length digest, never on a key prefix.
    const byHash = await repository
      .createQueryBuilder('version')
      .setLock('pessimistic_write')
      .where('version.storage_key_sha256 = :storageKeySha256', {
        storageKeySha256: keyHash,
      })
      .getOne();

    if (byHash) {
      if (normalizeStorageKey(byHash.storage_key) === normalizedKey) {
        throw new ConflictException(
          'A Document version with this storage_key already exists.',
        );
      }

      // Never overwrite or attach a version on an ambiguous digest.
      throw new ConflictException(
        'A storage_key hash collision was detected; the Document version was not created.',
      );
    }
  }
}
