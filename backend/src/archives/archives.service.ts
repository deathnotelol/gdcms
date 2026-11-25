import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  Repository,
  SelectQueryBuilder,
} from 'typeorm';

import { AuditService } from '../audit/audit.service';
import {
  DocumentAccessService,
  Step6Actor,
  Step6Scope,
  Step6ScopedResource,
} from '../document-access/document-access.service';
import { DocumentDownloadResponseDto } from '../documents/dto/document-response.dto/document-response.dto';
import { DocumentStatus } from '../documents/document.enums';
import { Document } from '../documents/document.entity/document.entity';
import { DocumentVersion } from '../documents/document.entity/document-version.entity/document-version.entity';
import {
  SENSITIVE_CLASSIFICATIONS,
  SecurityClassification,
} from '../security-classification.enum';
import { isClassificationAtLeast } from '../security-classification.rules';
import { Submission } from '../submissions/submission.entity/submission.entity';
import { SubmissionStatus } from '../submissions/submission.enums';
import { User } from '../users/user.entity';
import {
  ArchiveAction,
  ArchiveSourceType,
  ArchiveStatus,
  RetentionPolicy,
} from './archive.enums';
import { Archive } from './archive.entity/archive.entity';
import { ArchiveHistory } from './archive.entity/archive-history.entity/archive-history.entity';
import { ArchiveQueryDto } from './dto/archive-query.dto/archive-query.dto';
import { ArchiveRecordHistoryQueryDto } from './dto/archive-record-history-query.dto/archive-record-history-query.dto';
import {
  PaginatedArchiveHistoryResponseDto,
  PaginatedArchiveResponseDto,
  ArchiveResponseDto,
} from './dto/archive-response.dto/archive-response.dto';
import {
  toArchiveResponse,
  toPaginatedArchiveHistoryResponse,
  toPaginatedArchiveResponse,
} from './archive.mapper';

const AUDIT_ENTITY_TYPE = 'archive';
const DOCUMENT_AUDIT_ENTITY_TYPE = 'document';
const SUBMISSION_AUDIT_ENTITY_TYPE = 'submission';
const SYSTEM_ADMINISTRATOR = 'system_administrator';
const EXECUTIVE_OFFICER = 'executive_officer';
const STAFF = 'staff';
const SECTION_SCOPED_ROLES = ['officer', STAFF];
const RESTORABLE_SUBMISSION_STATUSES = [
  SubmissionStatus.APPROVED,
  SubmissionStatus.REJECTED,
  SubmissionStatus.CANCELLED,
];

interface CreateArchiveInput {
  archiveNumber: string;
  sourceType: ArchiveSourceType;
  sourceId: number;
  title?: string;
  classification?: SecurityClassification;
  departmentId?: number;
  sectionId?: number;
  retentionPolicy?: RetentionPolicy;
  retentionUntil?: string;
  reason: string;
  notes?: string;
}

interface ArchiveActionInput {
  archiveId: number;
  reason: string;
  notes?: string;
}

interface ArchiveSource {
  title: string;
  classification: SecurityClassification;
  departmentId: number;
  sectionId: number | null;
  sourceCreatedBy: number;
  previousStatus: SubmissionStatus | null;
  snapshot: Record<string, any>;
}

@Injectable()
export class ArchivesService {
  constructor(
    @InjectRepository(Archive)
    private readonly archiveRepository: Repository<Archive>,
    @InjectRepository(ArchiveHistory)
    private readonly historyRepository: Repository<ArchiveHistory>,
    @InjectRepository(Document)
    private readonly documentRepository: Repository<Document>,
    @InjectRepository(DocumentVersion)
    private readonly versionRepository: Repository<DocumentVersion>,
    @InjectRepository(Submission)
    private readonly submissionRepository: Repository<Submission>,
    private readonly access: DocumentAccessService,
    private readonly auditService: AuditService,
    private readonly dataSource: DataSource,
  ) {}

  // ---------------------------------------------------------------------------
  // Reads
  // ---------------------------------------------------------------------------

  async findAll(
    actor: Step6Actor,
    query: ArchiveQueryDto,
  ): Promise<PaginatedArchiveResponseDto> {
    const scope = await this.access.resolveScope(actor);
    const qb = this.buildArchiveQuery();

    await this.access.applyScopeFilters(
      qb,
      scope,
      {
        department_id: query.department_id,
        section_id: query.section_id,
        assignee_id: query.archived_by,
        classification: query.classification,
      },
      {
        alias: 'archive',
        assigneeColumn: 'archived_by',
        allowExecutiveTopSecretAcrossDepartments: true,
      },
    );

    if (query.status !== undefined) {
      qb.andWhere('archive.status = :filterStatus', {
        filterStatus: query.status,
      });
    }
    if (query.source_type !== undefined) {
      qb.andWhere('archive.source_type = :filterSourceType', {
        filterSourceType: query.source_type,
      });
    }
    if (query.source_id !== undefined) {
      qb.andWhere('archive.source_id = :filterSourceId', {
        filterSourceId: query.source_id,
      });
    }
    if (query.source_created_by !== undefined) {
      const creator = await this.getActiveUser(
        this.archiveRepository.manager,
        query.source_created_by,
      );

      if (
        !scope.unrestricted &&
        !this.access.isDepartmentInScope(scope, creator.departmentId ?? 0)
      ) {
        throw new ForbiddenException(
          'The requested source creator is outside your permitted scope.',
        );
      }

      qb.andWhere('archive.source_created_by = :filterCreatorId', {
        filterCreatorId: query.source_created_by,
      });
    }

    this.access.applyDateFilters(qb, query, 'archive.archived_at');

    const { page, limit } = this.access.normalizePagination(query);
    const result = await this.access.paginate(
      qb,
      page,
      limit,
      'archive.archived_at',
      'archive.id',
    );

    return toPaginatedArchiveResponse(result.items, result.pagination);
  }

  async findOne(
    actor: Step6Actor,
    archiveId: number,
  ): Promise<ArchiveResponseDto> {
    const scope = await this.access.resolveScope(actor);
    return this.loadDetail(this.archiveRepository.manager, scope, archiveId);
  }

  async findHistory(
    actor: Step6Actor,
    archiveId: number,
    query: ArchiveRecordHistoryQueryDto,
  ): Promise<PaginatedArchiveHistoryResponseDto> {
    const scope = await this.access.resolveScope(actor);
    const archive = await this.getArchiveById(
      this.archiveRepository.manager,
      archiveId,
    );
    this.access.assertReadScope(this.archiveScopeResource(archive), scope);

    const qb = this.buildHistoryQuery().andWhere(
      'history.archive_id = :archiveId',
      { archiveId },
    );

    if (query.action !== undefined) {
      qb.andWhere('history.action = :filterAction', {
        filterAction: query.action,
      });
    }
    if (query.actor_id !== undefined) {
      qb.andWhere('history.actor_id = :filterActorId', {
        filterActorId: query.actor_id,
      });
    }

    this.access.applyDateFilters(qb, query, 'history.created_at');

    const { page, limit } = this.access.normalizePagination(query);
    const result = await this.access.paginate(
      qb,
      page,
      limit,
      'history.created_at',
      'history.id',
    );

    return toPaginatedArchiveHistoryResponse(result.items, result.pagination);
  }

  // ---------------------------------------------------------------------------
  // Mutations
  // ---------------------------------------------------------------------------

  async create(
    input: CreateArchiveInput,
    actor: Step6Actor,
  ): Promise<ArchiveResponseDto> {
    this.access.assertText(input.archiveNumber, 'archive_number', 2, 100);
    this.access.validateReason(input.reason, 'An archive reason is required.');
    this.access.validateNotes(input.notes);
    if (input.title !== undefined) {
      this.access.assertText(input.title, 'title', 1, 255);
    }

    const retentionUntil = this.access.parseUtcDateTime(
      input.retentionUntil,
      'retention_until',
    );
    if (retentionUntil && retentionUntil.getTime() <= Date.now()) {
      throw new BadRequestException('retention_until must be in the future.');
    }

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.assertRoutineOperational(scope);

      await this.ensureArchiveNumberAvailable(manager, input.archiveNumber);
      const source = await this.loadSourceForArchive(manager, scope, input);
      this.assertTargetInScope(scope, {
        departmentId: source.departmentId,
        sectionId: source.sectionId,
      });
      this.access.assertViewClassification(
        scope,
        source.classification,
        source.departmentId,
      );
      await this.ensureNoActiveArchive(
        manager,
        input.sourceType,
        input.sourceId,
      );

      const now = new Date();
      const archive = manager.create(Archive, {
        archive_number: input.archiveNumber.trim(),
        source_type: input.sourceType,
        source_id: input.sourceId,
        title: input.title?.trim() ?? source.title,
        classification: source.classification,
        status: ArchiveStatus.ARCHIVED,
        department_id: source.departmentId,
        section_id: source.sectionId,
        source_created_by: source.sourceCreatedBy,
        reason: input.reason.trim(),
        notes: this.access.normalizeNotes(input.notes),
        retention_policy: input.retentionPolicy ?? RetentionPolicy.STANDARD,
        retention_until: retentionUntil,
        previous_status: source.previousStatus,
        source_snapshot: source.snapshot,
        archived_by: scope.user.id,
        archived_at: now,
        restored_by: null,
        restored_at: null,
        last_actor_id: scope.user.id,
      });

      const saved = await manager.save(Archive, archive);

      await this.recordHistory(
        manager,
        saved.id,
        ArchiveAction.ARCHIVED,
        null,
        ArchiveStatus.ARCHIVED,
        scope.user.id,
        input.reason,
        input.notes,
      );

      await this.auditService.createCritical(
        {
          user_id: scope.user.id,
          action: 'ARCHIVE_CREATED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: saved.id,
          description: 'Archive record created with immutable source snapshot.',
          old_values: null,
          new_values: this.archiveSnapshot(saved),
        },
        manager,
      );

      await this.markSourceArchived(manager, scope, input, input.reason);

      return this.loadDetail(manager, scope, saved.id);
    });
  }

  async restore(
    input: ArchiveActionInput,
    actor: Step6Actor,
  ): Promise<ArchiveResponseDto> {
    this.access.validateReason(input.reason, 'A restore reason is required.');
    this.access.validateNotes(input.notes);

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.assertRoutineOperational(scope);

      const archive = await this.getArchiveForMutation(
        manager,
        input.archiveId,
      );
      this.access.assertWriteScope(this.archiveScopeResource(archive), scope);

      if (archive.status !== ArchiveStatus.ARCHIVED) {
        throw new BadRequestException(
          `An ${archive.status} archive cannot be restored.`,
        );
      }

      const oldValues = this.archiveSnapshot(archive);
      const now = new Date();

      archive.status = ArchiveStatus.RESTORED;
      archive.restored_by = scope.user.id;
      archive.restored_at = now;
      archive.last_actor_id = scope.user.id;

      const saved = await manager.save(Archive, archive);

      await this.restoreSource(manager, scope, saved, input.reason);

      await this.recordHistory(
        manager,
        saved.id,
        ArchiveAction.RESTORED,
        ArchiveStatus.ARCHIVED,
        ArchiveStatus.RESTORED,
        scope.user.id,
        input.reason,
        input.notes,
      );

      await this.auditService.createCritical(
        {
          user_id: scope.user.id,
          action: 'ARCHIVE_RESTORED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: saved.id,
          description: 'Archive record restored.',
          old_values: oldValues,
          new_values: this.archiveSnapshot(saved),
        },
        manager,
      );

      return this.loadDetail(manager, scope, saved.id);
    });
  }

  /** Metadata-only archive retrieval; never returns storage locations. */
  async retrieve(
    input: ArchiveActionInput,
    actor: Step6Actor,
  ): Promise<ArchiveResponseDto> {
    this.access.validateReason(input.reason, 'A retrieval reason is required.');
    this.access.validateNotes(input.notes);

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.assertRoutineOperational(scope);

      const archive = await this.getArchiveForMutation(
        manager,
        input.archiveId,
      );
      this.access.assertReadScope(this.archiveScopeResource(archive), scope);
      this.assertArchiveRetrievable(archive);
      this.assertSensitiveReason(archive.classification, input.reason);

      await this.recordHistory(
        manager,
        archive.id,
        ArchiveAction.RETRIEVED,
        archive.status,
        archive.status,
        scope.user.id,
        input.reason,
        input.notes,
      );

      await this.auditService.createCritical(
        {
          user_id: scope.user.id,
          action: 'ARCHIVE_RETRIEVED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: archive.id,
          description: this.sensitiveDescription(
            'Archive metadata retrieved.',
            archive.classification,
          ),
          old_values: null,
          new_values: {
            ...this.archiveSnapshot(archive),
            retrieved_at: new Date(),
          },
        },
        manager,
      );

      return this.loadDetail(manager, scope, archive.id);
    });
  }

  /** Download descriptor for an archived Document only, with strict checks. */
  async download(
    input: ArchiveActionInput,
    actor: Step6Actor,
  ): Promise<ArchiveResponseDto> {
    this.access.validateReason(input.reason, 'A download reason is required.');
    this.access.validateNotes(input.notes);

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.assertRoutineOperational(scope);

      const archive = await this.getArchiveForMutation(
        manager,
        input.archiveId,
      );
      this.access.assertReadScope(this.archiveScopeResource(archive), scope);
      this.assertArchiveRetrievable(archive);

      if (archive.source_type !== ArchiveSourceType.DOCUMENT) {
        throw new BadRequestException(
          'Only archived Documents can be downloaded from an archive.',
        );
      }

      this.access.assertDownloadClassification(
        scope,
        archive.classification,
        archive.department_id,
      );
      this.assertSensitiveReason(archive.classification, input.reason);

      const document = await this.getDocumentForMutation(
        manager,
        archive.source_id,
      );

      if (document.status !== DocumentStatus.ARCHIVED) {
        throw new ConflictException(
          'The archived Document is no longer in an archived state.',
        );
      }

      this.access.assertReadScope(this.documentScopeResource(document), scope);
      this.access.assertDownloadClassification(
        scope,
        document.classification,
        document.department_id,
      );

      const version = document.current_version_id
        ? await this.getVersionById(manager, document.current_version_id)
        : await this.getLatestVersion(manager, document.id);

      if (Number(version.document_id) !== Number(document.id)) {
        throw new NotFoundException(
          'Document version not found for this archived Document.',
        );
      }

      this.access.assertDownloadClassification(
        scope,
        version.classification,
        document.department_id,
      );

      const downloadedAt = new Date();
      const download: DocumentDownloadResponseDto = {
        document_id: document.id,
        version_id: version.id,
        version_number: version.version_number,
        classification: version.classification,
        storage_provider: version.storage_provider,
        mime_type: version.mime_type,
        file_size: version.file_size,
        sha256_checksum: version.sha256_checksum,
        original_filename: version.original_filename,
        downloaded_by: scope.user.id,
        downloaded_at: downloadedAt,
      };

      await this.recordHistory(
        manager,
        archive.id,
        ArchiveAction.DOWNLOADED,
        archive.status,
        archive.status,
        scope.user.id,
        input.reason,
        input.notes,
      );

      await this.auditService.createCritical(
        {
          user_id: scope.user.id,
          action: 'ARCHIVE_DOWNLOADED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: archive.id,
          description: this.sensitiveDescription(
            'Archived Document download recorded.',
            archive.classification,
            input.reason,
          ),
          old_values: null,
          new_values: {
            ...this.archiveSnapshot(archive),
            document_version_id: version.id,
            reason: input.reason.trim(),
            downloaded_at: downloadedAt,
          },
        },
        manager,
      );

      await this.auditService.createCritical(
        {
          user_id: scope.user.id,
          action: 'DOCUMENT_DOWNLOADED',
          entity_type: DOCUMENT_AUDIT_ENTITY_TYPE,
          entity_id: document.id,
          description: this.sensitiveDescription(
            'Archived Document download recorded.',
            version.classification,
            input.reason,
          ),
          old_values: null,
          new_values: {
            ...this.versionSnapshot(version),
            reason: input.reason.trim(),
            version_classification: version.classification,
            downloaded_at: downloadedAt,
          },
        },
        manager,
      );

      return this.loadDetail(manager, scope, archive.id, download);
    });
  }

  // ---------------------------------------------------------------------------
  // Source handling
  // ---------------------------------------------------------------------------

  private async loadSourceForArchive(
    manager: EntityManager,
    scope: Step6Scope,
    input: CreateArchiveInput,
  ): Promise<ArchiveSource> {
    if (input.sourceType === ArchiveSourceType.DOCUMENT) {
      const document = await this.getDocumentForMutation(
        manager,
        input.sourceId,
      );

      if (document.status !== DocumentStatus.ACTIVE) {
        throw new BadRequestException(
          'Only an active Document can be archived.',
        );
      }

      this.access.assertWriteScope(this.documentScopeResource(document), scope);

      const classification = input.classification ?? document.classification;
      assertClassificationAtLeast(
        document.classification,
        classification,
        'The archive classification must cover the Document classification.',
      );

      return {
        title: document.title,
        classification,
        departmentId: document.department_id,
        sectionId: document.section_id,
        sourceCreatedBy: document.created_by,
        previousStatus: null,
        snapshot: this.documentSnapshot(document),
      };
    }

    const submission = await this.getSubmissionForMutation(
      manager,
      input.sourceId,
    );

    if (!RESTORABLE_SUBMISSION_STATUSES.includes(submission.status)) {
      throw new BadRequestException(
        'Only an approved, rejected, or cancelled Submission can be archived.',
      );
    }

    this.access.assertWriteScope(
      this.submissionScopeResource(submission),
      scope,
    );

    const classification = input.classification ?? submission.classification;
    assertClassificationAtLeast(
      submission.classification,
      classification,
      'The archive classification must cover the Submission classification.',
    );

    return {
      title: submission.title,
      classification,
      departmentId: submission.department_id,
      sectionId: submission.section_id,
      sourceCreatedBy: submission.created_by,
      previousStatus: submission.status,
      snapshot: this.submissionSnapshot(submission),
    };
  }

  private async markSourceArchived(
    manager: EntityManager,
    scope: Step6Scope,
    input: CreateArchiveInput,
    reason: string,
  ): Promise<void> {
    if (input.sourceType === ArchiveSourceType.DOCUMENT) {
      const document = await this.getDocumentForMutation(
        manager,
        input.sourceId,
      );
      const oldValues = this.documentSnapshot(document);
      const now = new Date();

      document.status = DocumentStatus.ARCHIVED;
      document.archived_by = scope.user.id;
      document.archived_at = now;

      const saved = await manager.save(Document, document);
      await this.auditService.createCritical(
        {
          user_id: scope.user.id,
          action: 'DOCUMENT_STATUS_CHANGED',
          entity_type: DOCUMENT_AUDIT_ENTITY_TYPE,
          entity_id: saved.id,
          description: `Document status changed to ${saved.status} by archive action. Reason: ${reason.trim()}`,
          old_values: oldValues,
          new_values: this.documentSnapshot(saved),
        },
        manager,
      );
      return;
    }

    const submission = await this.getSubmissionForMutation(
      manager,
      input.sourceId,
    );
    const oldValues = this.submissionSnapshot(submission);

    submission.status = SubmissionStatus.ARCHIVED;
    submission.archived_by = scope.user.id;
    submission.archived_at = new Date();

    const saved = await manager.save(Submission, submission);
    await this.auditService.createCritical(
      {
        user_id: scope.user.id,
        action: 'SUBMISSION_STATUS_CHANGED',
        entity_type: SUBMISSION_AUDIT_ENTITY_TYPE,
        entity_id: saved.id,
        description: `Submission status changed to ${saved.status} by archive action. Reason: ${reason.trim()}`,
        old_values: oldValues,
        new_values: this.submissionSnapshot(saved),
      },
      manager,
    );
  }

  private async restoreSource(
    manager: EntityManager,
    scope: Step6Scope,
    archive: Archive,
    reason: string,
  ): Promise<void> {
    if (archive.source_type === ArchiveSourceType.DOCUMENT) {
      const document = await this.getDocumentForMutation(
        manager,
        archive.source_id,
      );

      if (document.status !== DocumentStatus.ARCHIVED) {
        throw new ConflictException(
          'The linked Document is not in an archived state.',
        );
      }

      const oldValues = this.documentSnapshot(document);
      document.status = DocumentStatus.ACTIVE;
      document.archived_by = null;
      document.archived_at = null;

      const saved = await manager.save(Document, document);
      await this.auditService.createCritical(
        {
          user_id: scope.user.id,
          action: 'DOCUMENT_STATUS_CHANGED',
          entity_type: DOCUMENT_AUDIT_ENTITY_TYPE,
          entity_id: saved.id,
          description: `Document status changed to ${saved.status} by archive restore. Reason: ${reason.trim()}`,
          old_values: oldValues,
          new_values: this.documentSnapshot(saved),
        },
        manager,
      );
      return;
    }

    const submission = await this.getSubmissionForMutation(
      manager,
      archive.source_id,
    );

    if (submission.status !== SubmissionStatus.ARCHIVED) {
      throw new ConflictException(
        'The linked Submission is not in an archived state.',
      );
    }

    const restoredStatus = archive.previous_status;
    if (
      !restoredStatus ||
      !RESTORABLE_SUBMISSION_STATUSES.includes(restoredStatus)
    ) {
      throw new ConflictException(
        'The archive has no valid previous Submission status to restore.',
      );
    }

    const oldValues = this.submissionSnapshot(submission);
    submission.status = restoredStatus;
    submission.archived_by = null;
    submission.archived_at = null;

    const saved = await manager.save(Submission, submission);
    await this.auditService.createCritical(
      {
        user_id: scope.user.id,
        action: 'SUBMISSION_STATUS_CHANGED',
        entity_type: SUBMISSION_AUDIT_ENTITY_TYPE,
        entity_id: saved.id,
        description: `Submission status restored to ${saved.status}. Reason: ${reason.trim()}`,
        old_values: oldValues,
        new_values: this.submissionSnapshot(saved),
      },
      manager,
    );
  }

  // ---------------------------------------------------------------------------
  // Shared guards and helpers
  // ---------------------------------------------------------------------------

  private assertRoutineOperational(scope: Step6Scope): void {
    if (
      scope.roleCode === SYSTEM_ADMINISTRATOR ||
      scope.roleCode === EXECUTIVE_OFFICER
    ) {
      throw new ForbiddenException(
        `${scope.roleCode} cannot participate in routine Archive workflows.`,
      );
    }
  }

  private assertTargetInScope(
    scope: Step6Scope,
    target: { departmentId: number; sectionId: number | null },
  ): void {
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
          'The target Section is outside your active Section scope.',
        );
      }
    }
  }

  private assertArchiveRetrievable(archive: Archive): void {
    if (archive.status !== ArchiveStatus.ARCHIVED) {
      throw new BadRequestException(
        `A ${archive.status} archive cannot be retrieved or downloaded.`,
      );
    }
  }

  private assertSensitiveReason(
    classification: SecurityClassification,
    reason: string,
  ): void {
    if (!SENSITIVE_CLASSIFICATIONS.includes(classification)) {
      return;
    }

    this.access.validateReason(
      reason,
      'A reason is required to retrieve or download a sensitive archive.',
    );
  }

  private sensitiveDescription(
    base: string,
    classification: SecurityClassification,
    reason?: string,
  ): string {
    const classificationDetail = ` Sensitive classification: ${classification}.`;
    const reasonDetail = reason?.trim() ? ` Reason: ${reason.trim()}` : '';

    return SENSITIVE_CLASSIFICATIONS.includes(classification)
      ? `${base}${classificationDetail}${reasonDetail}`
      : `${base}${reasonDetail}`;
  }

  private archiveScopeResource(archive: Archive): Step6ScopedResource {
    return {
      department_id: archive.department_id,
      section_id: archive.section_id,
      assigned_to_id: archive.archived_by ?? archive.source_created_by,
      classification: archive.classification,
      created_by: archive.source_created_by,
    };
  }

  private documentScopeResource(document: Document): Step6ScopedResource {
    return {
      department_id: document.department_id,
      section_id: document.section_id,
      assigned_to_id: document.created_by,
      classification: document.classification,
      created_by: document.created_by,
    };
  }

  private submissionScopeResource(submission: Submission): Step6ScopedResource {
    return {
      department_id: submission.department_id,
      section_id: submission.section_id,
      assigned_to_id: submission.assigned_to_id ?? submission.created_by,
      classification: submission.classification,
      created_by: submission.created_by,
    };
  }

  // ---------------------------------------------------------------------------
  // Query builders, loaders, and snapshots
  // ---------------------------------------------------------------------------

  private buildArchiveQuery(
    manager?: EntityManager,
  ): SelectQueryBuilder<Archive> {
    const repository = manager
      ? manager.getRepository(Archive)
      : this.archiveRepository;

    return repository
      .createQueryBuilder('archive')
      .leftJoin('archive.department', 'department')
      .addSelect(this.access.safeDepartmentSelect('department'))
      .leftJoin('archive.section', 'section')
      .addSelect(this.access.safeSectionSelect('section'))
      .leftJoin('archive.archiver', 'archiver')
      .addSelect(this.access.safeUserSelect('archiver'))
      .leftJoin('archiver.role', 'archiverRole')
      .addSelect(['archiverRole.id', 'archiverRole.code'])
      .leftJoin('archive.restorer', 'restorer')
      .addSelect(this.access.safeUserSelect('restorer'))
      .leftJoin('restorer.role', 'restorerRole')
      .addSelect(['restorerRole.id', 'restorerRole.code'])
      .leftJoin('archive.lastActor', 'lastActor')
      .addSelect(this.access.safeUserSelect('lastActor'))
      .leftJoin('lastActor.role', 'lastActorRole')
      .addSelect(['lastActorRole.id', 'lastActorRole.code']);
  }

  private buildHistoryQuery(
    manager?: EntityManager,
  ): SelectQueryBuilder<ArchiveHistory> {
    const repository = manager
      ? manager.getRepository(ArchiveHistory)
      : this.historyRepository;

    return repository
      .createQueryBuilder('history')
      .leftJoin('history.actor', 'actor')
      .addSelect(this.access.safeUserSelect('actor'))
      .leftJoin('actor.role', 'actorRole')
      .addSelect(['actorRole.id', 'actorRole.code']);
  }

  private async loadDetail(
    manager: EntityManager,
    scope: Step6Scope,
    archiveId: number,
    documentDownload: DocumentDownloadResponseDto | null = null,
  ): Promise<ArchiveResponseDto> {
    const qb = this.buildArchiveQuery(manager).andWhere(
      'archive.id = :archiveId',
      { archiveId },
    );

    await this.access.applyScopeFilters(
      qb,
      scope,
      {},
      {
        alias: 'archive',
        assigneeColumn: 'archived_by',
        allowExecutiveTopSecretAcrossDepartments: true,
      },
    );

    const archive = await qb.getOne();
    if (!archive) {
      throw new NotFoundException('Archive not found.');
    }

    this.access.assertReadScope(this.archiveScopeResource(archive), scope);

    const history = await this.buildHistoryQuery(manager)
      .where('history.archive_id = :archiveId', { archiveId })
      .orderBy('history.created_at', 'ASC')
      .addOrderBy('history.id', 'ASC')
      .getMany();

    return toArchiveResponse(archive, history, documentDownload);
  }

  private async getActiveUser(
    manager: EntityManager,
    userId: number,
  ): Promise<User> {
    return this.access.getActiveUser(manager, userId);
  }

  private async getArchiveById(
    manager: EntityManager,
    archiveId: number,
  ): Promise<Archive> {
    const archive = await manager.getRepository(Archive).findOne({
      where: { id: archiveId },
    });

    if (!archive) {
      throw new NotFoundException('Archive not found.');
    }

    return archive;
  }

  private async getArchiveForMutation(
    manager: EntityManager,
    archiveId: number,
  ): Promise<Archive> {
    const archive = await manager
      .getRepository(Archive)
      .createQueryBuilder('archive')
      .setLock('pessimistic_write')
      .where('archive.id = :archiveId', { archiveId })
      .getOne();

    if (!archive) {
      throw new NotFoundException('Archive not found.');
    }

    return archive;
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

  private async getSubmissionForMutation(
    manager: EntityManager,
    submissionId: number,
  ): Promise<Submission> {
    const submission = await manager
      .getRepository(Submission)
      .createQueryBuilder('submission')
      .setLock('pessimistic_write')
      .where('submission.id = :submissionId', { submissionId })
      .getOne();

    if (!submission) {
      throw new NotFoundException('Submission not found.');
    }

    return submission;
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

  private async ensureArchiveNumberAvailable(
    manager: EntityManager,
    archiveNumber: string,
  ): Promise<void> {
    const existing = await manager
      .getRepository(Archive)
      .createQueryBuilder('archive')
      .setLock('pessimistic_write')
      .where('archive.archive_number = :archiveNumber', {
        archiveNumber: archiveNumber.trim(),
      })
      .getOne();

    if (existing) {
      throw new ConflictException(
        'An Archive with this archive_number already exists.',
      );
    }
  }

  private async ensureNoActiveArchive(
    manager: EntityManager,
    sourceType: ArchiveSourceType,
    sourceId: number,
  ): Promise<void> {
    const existing = await manager
      .getRepository(Archive)
      .createQueryBuilder('archive')
      .setLock('pessimistic_write')
      .where('archive.source_type = :sourceType', { sourceType })
      .andWhere('archive.source_id = :sourceId', { sourceId })
      .andWhere('archive.status = :status', {
        status: ArchiveStatus.ARCHIVED,
      })
      .getOne();

    if (existing) {
      throw new ConflictException(
        'This source record is already under an active archive.',
      );
    }
  }

  private async recordHistory(
    manager: EntityManager,
    archiveId: number,
    action: ArchiveAction,
    fromStatus: ArchiveStatus | null,
    toStatus: ArchiveStatus | null,
    actorId: number,
    reason: string,
    notes?: string,
  ): Promise<void> {
    const history = manager.create(ArchiveHistory, {
      archive_id: archiveId,
      action,
      from_status: fromStatus,
      to_status: toStatus,
      actor_id: actorId,
      reason: reason.trim(),
      notes: this.access.normalizeNotes(notes),
    });

    await manager.save(ArchiveHistory, history);
  }

  private archiveSnapshot(archive: Archive): Record<string, any> {
    return {
      archive_id: archive.id,
      archive_number: archive.archive_number,
      source_type: archive.source_type,
      source_id: archive.source_id,
      title: archive.title,
      classification: archive.classification,
      status: archive.status,
      department_id: archive.department_id,
      section_id: archive.section_id ?? null,
      source_created_by: archive.source_created_by,
      retention_policy: archive.retention_policy,
      retention_until: archive.retention_until ?? null,
      previous_status: archive.previous_status ?? null,
      archived_by: archive.archived_by,
      archived_at: archive.archived_at,
      restored_by: archive.restored_by ?? null,
      restored_at: archive.restored_at ?? null,
      last_actor_id: archive.last_actor_id ?? null,
    };
  }

  private documentSnapshot(document: Document): Record<string, any> {
    const version = (document as any).currentVersion as DocumentVersion | null;

    return {
      source_type: ArchiveSourceType.DOCUMENT,
      id: document.id,
      document_number: document.document_number,
      title: document.title,
      description: document.description ?? null,
      classification: document.classification,
      status: document.status,
      case_id: document.case_id ?? null,
      case_file_id: document.case_file_id ?? null,
      incoming_letter_id: document.incoming_letter_id ?? null,
      department_id: document.department_id,
      section_id: document.section_id ?? null,
      created_by: document.created_by,
      current_version: version
        ? {
            id: version.id,
            version_number: version.version_number,
            classification: version.classification,
            mime_type: version.mime_type,
            file_size: version.file_size,
            sha256_checksum: version.sha256_checksum,
            original_filename: version.original_filename,
            uploaded_by: version.uploaded_by,
            created_at: version.created_at,
          }
        : null,
    };
  }

  private submissionSnapshot(submission: Submission): Record<string, any> {
    return {
      source_type: ArchiveSourceType.SUBMISSION,
      id: submission.id,
      submission_number: submission.submission_number,
      title: submission.title,
      description: submission.description ?? null,
      submission_type: submission.submission_type,
      status: submission.status,
      classification: submission.classification,
      case_id: submission.case_id ?? null,
      case_file_id: submission.case_file_id ?? null,
      document_id: submission.document_id ?? null,
      department_id: submission.department_id,
      section_id: submission.section_id ?? null,
      created_by: submission.created_by,
      assigned_to_id: submission.assigned_to_id ?? null,
      submitted_at: submission.submitted_at ?? null,
      decided_at: submission.decided_at ?? null,
    };
  }

  private versionSnapshot(version: DocumentVersion): Record<string, any> {
    return {
      document_version_id: version.id,
      document_id: version.document_id,
      version_number: version.version_number,
      classification: version.classification,
      storage_provider: version.storage_provider,
      storage_bucket: version.storage_bucket ?? null,
      storage_path: version.storage_path,
      storage_key: version.storage_key,
      mime_type: version.mime_type,
      file_size: version.file_size,
      sha256_checksum: version.sha256_checksum,
      original_filename: version.original_filename,
      uploaded_by: version.uploaded_by,
    };
  }
}

/**
 * Domain-specific message wrapper. Ranking/comparison itself lives in the
 * centralized classification rules so it cannot drift from other modules.
 */
function assertClassificationAtLeast(
  source: SecurityClassification,
  requested: SecurityClassification,
  message: string,
): void {
  if (!isClassificationAtLeast(source, requested)) {
    throw new BadRequestException(message);
  }
}
