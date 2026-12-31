import { randomUUID } from 'crypto';
import * as path from 'path';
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
import { Notification } from '../notifications/notification.entity';
import {
  DocumentAccessService,
  Step6Actor,
  Step6Scope,
  Step6ScopedResource,
} from '../document-access/document-access.service';
import { Document } from '../documents/document.entity/document.entity';
import { DocumentVersion } from '../documents/document.entity/document-version.entity/document-version.entity';
import { DocumentStatus, OcrStatus } from '../documents/document.enums';
import { SecurityClassification } from '../security-classification.enum';
import {
  classificationRank,
  isClassificationAtLeast,
} from '../security-classification.rules';
import { DocumentStorageService } from '../storage/document-storage.service';
import type { StoredDocumentFile } from '../storage/document-storage.service';
import type { ValidatedUpload } from '../storage/document-file-validation';
import { computeStorageKeyHash } from '../documents/storage-key-hash.util';
import { isHistoricalSubmission } from './submission-history.rules';
import { SubmissionStatus, SubmissionType } from './submission.enums';
import { Submission } from './submission.entity/submission.entity';
import { SubmissionRoutingHistory } from './submission.entity/submission-routing-history.entity/submission-routing-history.entity';
import { SubmissionStatusHistory } from './submission.entity/submission-status-history.entity/submission-status-history.entity';
import { SubmissionHistoryQueryDto } from './dto/submission-history-query.dto/submission-history-query.dto';
import { SubmissionQueryDto } from './dto/submission-query.dto/submission-query.dto';
import { SubmissionRoutingHistoryQueryDto } from './dto/submission-routing-history-query.dto/submission-routing-history-query.dto';
import { SubmissionStatusHistoryQueryDto } from './dto/submission-status-history-query.dto/submission-status-history-query.dto';
import {
  PaginatedSubmissionResponseDto,
  PaginatedSubmissionRoutingHistoryResponseDto,
  PaginatedSubmissionStatusHistoryResponseDto,
  SubmissionResponseDto,
} from './dto/submission-response.dto/submission-response.dto';
import {
  toPaginatedSubmissionResponse,
  toPaginatedSubmissionRoutingHistoryResponse,
  toPaginatedSubmissionStatusHistoryResponse,
  toSubmissionResponse,
} from './submission.mapper';

const AUDIT_ENTITY_TYPE = 'submission';
const SYSTEM_ADMINISTRATOR = 'system_administrator';
const EXECUTIVE_OFFICER = 'executive_officer';
const ASSISTANT_SECRETARY = 'assistant_secretary';
const OFFICER = 'officer';
const STAFF = 'staff';
const SECTION_SCOPED_ROLES = [OFFICER, STAFF];
const DECISION_ROLES = [ASSISTANT_SECRETARY, OFFICER];

/** Finalized states cannot be edited; ARCHIVED is terminal in this module. */
const SUBMISSION_TRANSITIONS: Record<SubmissionStatus, SubmissionStatus[]> = {
  [SubmissionStatus.DRAFT]: [
    SubmissionStatus.SUBMITTED,
    SubmissionStatus.CANCELLED,
  ],
  [SubmissionStatus.SUBMITTED]: [
    SubmissionStatus.IN_REVIEW,
    SubmissionStatus.RETURNED,
    SubmissionStatus.CANCELLED,
  ],
  [SubmissionStatus.IN_REVIEW]: [
    SubmissionStatus.APPROVED,
    SubmissionStatus.REJECTED,
    SubmissionStatus.RETURNED,
    SubmissionStatus.CANCELLED,
  ],
  // RETURNED records are immutable. Resubmission creates a new linked record.
  [SubmissionStatus.RETURNED]: [],
  [SubmissionStatus.APPROVED]: [
    SubmissionStatus.ARCHIVED,
    SubmissionStatus.CANCELLED,
  ],
  [SubmissionStatus.REJECTED]: [SubmissionStatus.ARCHIVED],
  [SubmissionStatus.ARCHIVED]: [],
  [SubmissionStatus.CANCELLED]: [],
};

const ROUTABLE_STATUSES = [
  SubmissionStatus.SUBMITTED,
  SubmissionStatus.IN_REVIEW,
];

interface CreateSubmissionInput {
  submissionNumber: string;
  title: string;
  description?: string;
  notes?: string;
  submissionType: SubmissionType;
  classification?: SecurityClassification;
  caseId?: number;
  caseFileId?: number;
  documentId?: number;
  departmentId?: number;
  sectionId?: number;
  assigneeId?: number;
  reason: string;
}

interface UpdateSubmissionInput {
  submissionId: number;
  title?: string;
  description?: string;
  classification?: SecurityClassification;
  reason: string;
  notes?: string;
}

interface ResubmitSubmissionInput {
  submissionId: number;
  submissionNumber?: string;
  title?: string;
  description?: string;
  notes?: string;
  classification?: SecurityClassification;
  sectionId?: number;
  assigneeId?: number;
  reason: string;
}

interface RouteSubmissionInput {
  submissionId: number;
  toDepartmentId?: number;
  toSectionId?: number;
  toAssigneeId?: number;
  reason: string;
  notes?: string;
}

interface SubmissionDecisionInput {
  submissionId: number;
  reason: string;
  notes?: string;
}

interface CreateDocumentClassificationRequestInput {
  documentId: number;
  requestedClassification: SecurityClassification;
  reason: string;
  notes?: string;
}

interface SubmissionTarget {
  departmentId: number;
  sectionId: number | null;
  caseId: number | null;
  caseFileId: number | null;
  documentId: number | null;
  assigneeId: number | null;
  classification: SecurityClassification;
}

@Injectable()
export class SubmissionsService {
  constructor(
    @InjectRepository(Submission)
    private readonly submissionRepository: Repository<Submission>,
    @InjectRepository(SubmissionStatusHistory)
    private readonly statusHistoryRepository: Repository<SubmissionStatusHistory>,
    @InjectRepository(SubmissionRoutingHistory)
    private readonly routingHistoryRepository: Repository<SubmissionRoutingHistory>,
    @InjectRepository(Document)
    private readonly documentRepository: Repository<Document>,
    private readonly access: DocumentAccessService,
    private readonly auditService: AuditService,
    private readonly dataSource: DataSource,
    private readonly storage: DocumentStorageService,
  ) {}

  // ---------------------------------------------------------------------------
  // Reads
  // ---------------------------------------------------------------------------

  async findAll(
    actor: Step6Actor,
    query: SubmissionQueryDto,
  ): Promise<PaginatedSubmissionResponseDto> {
    const scope = this.submissionQueryScope(await this.access.resolveScope(actor));
    const qb = this.buildSubmissionQuery();

    await this.access.applyScopeFilters(
      qb,
      scope,
      {
        department_id: query.department_id,
        section_id: query.section_id,
        assignee_id: query.assignee_id,
        created_by: query.created_by,
        classification: undefined,
      },
      {
        alias: 'submission',
        assigneeColumn: 'assigned_to_id',
        allowExecutiveTopSecretAcrossDepartments: true,
      },
    );
    this.applyClassificationRequestVisibility(qb, scope);

    if (query.classification !== undefined) {
      this.access.assertViewClassification(
        scope,
        query.classification,
        query.department_id ?? this.access.getClassificationDepartmentId(scope),
      );
      qb.andWhere(
        '(submission.classification = :filterClassification OR submission.requested_classification = :filterClassification)',
        { filterClassification: query.classification },
      );
    }

    if (query.status !== undefined) {
      qb.andWhere('submission.status = :filterStatus', {
        filterStatus: query.status,
      });
    }
    if (query.submission_type !== undefined) {
      qb.andWhere('submission.submission_type = :filterType', {
        filterType: query.submission_type,
      });
    }
    if (query.case_id !== undefined) {
      qb.andWhere('submission.case_id = :filterCaseId', {
        filterCaseId: query.case_id,
      });
    }
    if (query.case_file_id !== undefined) {
      qb.andWhere('submission.case_file_id = :filterCaseFileId', {
        filterCaseFileId: query.case_file_id,
      });
    }
    if (query.document_id !== undefined) {
      qb.andWhere('submission.document_id = :filterDocumentId', {
        filterDocumentId: query.document_id,
      });
    }

    this.access.applyDateFilters(qb, query, 'submission.created_at');

    const { page, limit } = this.access.normalizePagination(query);
    const result = await this.access.paginate(
      qb,
      page,
      limit,
      'submission.created_at',
      'submission.id',
    );

    return toPaginatedSubmissionResponse(result.items, result.pagination);
  }

  async findOne(
    actor: Step6Actor,
    submissionId: number,
  ): Promise<SubmissionResponseDto> {
    const scope = this.submissionQueryScope(await this.access.resolveScope(actor));
    return this.loadDetail(
      this.submissionRepository.manager,
      scope,
      submissionId,
    );
  }

  async findStatusHistory(
    actor: Step6Actor,
    submissionId: number,
    query: SubmissionStatusHistoryQueryDto,
  ): Promise<PaginatedSubmissionStatusHistoryResponseDto> {
    const scope = this.submissionQueryScope(await this.access.resolveScope(actor));
    const submission = await this.getSubmissionById(
      this.submissionRepository.manager,
      submissionId,
    );
    this.assertSubmissionReadScope(submission, scope);

    const qb = this.buildStatusHistoryQuery().andWhere(
      'history.submission_id = :submissionId',
      { submissionId },
    );

    if (query.status !== undefined) {
      qb.andWhere('history.to_status = :filterStatus', {
        filterStatus: query.status,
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

    return toPaginatedSubmissionStatusHistoryResponse(
      result.items,
      result.pagination,
    );
  }

  async findRoutingHistory(
    actor: Step6Actor,
    submissionId: number,
    query: SubmissionRoutingHistoryQueryDto,
  ): Promise<PaginatedSubmissionRoutingHistoryResponseDto> {
    const scope = this.submissionQueryScope(await this.access.resolveScope(actor));
    const submission = await this.getSubmissionById(
      this.submissionRepository.manager,
      submissionId,
    );
    this.assertSubmissionReadScope(submission, scope);

    const qb = this.buildRoutingHistoryQuery().andWhere(
      'history.submission_id = :submissionId',
      { submissionId },
    );

    if (query.actor_id !== undefined) {
      qb.andWhere('history.actor_id = :filterActorId', {
        filterActorId: query.actor_id,
      });
    }
    if (query.to_department_id !== undefined) {
      qb.andWhere('history.to_department_id = :filterDepartmentId', {
        filterDepartmentId: query.to_department_id,
      });
    }
    if (query.to_section_id !== undefined) {
      qb.andWhere('history.to_section_id = :filterSectionId', {
        filterSectionId: query.to_section_id,
      });
    }
    if (query.to_assignee_id !== undefined) {
      qb.andWhere('history.to_assignee_id = :filterAssigneeId', {
        filterAssigneeId: query.to_assignee_id,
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

    return toPaginatedSubmissionRoutingHistoryResponse(
      result.items,
      result.pagination,
    );
  }

  async findLineage(
    actor: Step6Actor,
    submissionId: number,
    query: SubmissionHistoryQueryDto,
  ): Promise<PaginatedSubmissionResponseDto> {
    const scope = this.submissionQueryScope(await this.access.resolveScope(actor));
    const submission = await this.getSubmissionById(
      this.submissionRepository.manager,
      submissionId,
    );
    this.assertSubmissionReadScope(submission, scope);

    const rootId = submission.parent_submission_id ?? submission.id;
    const qb = this.buildSubmissionQuery().andWhere(
      'submission.parent_submission_id = :rootId',
      { rootId },
    );

    await this.access.applyScopeFilters(
      qb,
      scope,
      {},
      {
        alias: 'submission',
        assigneeColumn: 'assigned_to_id',
        allowExecutiveTopSecretAcrossDepartments: true,
      },
    );
    this.applyClassificationRequestVisibility(qb, scope);

    this.access.applyDateFilters(qb, query, 'submission.created_at');

    const { page, limit } = this.access.normalizePagination(query);
    const result = await this.access.paginate(
      qb,
      page,
      limit,
      'submission.sequence_no',
      'submission.id',
    );

    return toPaginatedSubmissionResponse(result.items, result.pagination);
  }

  // ---------------------------------------------------------------------------
  // Mutations
  // ---------------------------------------------------------------------------

  async createDocumentClassificationRequest(
    input: CreateDocumentClassificationRequestInput,
    actor: Step6Actor,
  ): Promise<SubmissionResponseDto> {
    this.access.validateReason(input.reason, 'A classification-change reason is required.');
    this.access.validateNotes(input.notes);

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.assertRoutineOperational(scope);
      this.assertClassificationRequestSubmitterRole(scope);

      const document = await manager.getRepository(Document)
        .createQueryBuilder('document')
        .setLock('pessimistic_write')
        .where('document.id = :documentId', { documentId: input.documentId })
        .getOne();
      if (!document || document.status !== DocumentStatus.ACTIVE) {
        throw new NotFoundException('Active Document not found.');
      }
      const ownerCaseFile = document.case_file_id !== null
        ? await this.access.getCaseFileForDocumentLinking(manager, document.case_file_id)
        : null;
      if (ownerCaseFile && ownerCaseFile.responsible_section_id === null) {
        throw new ConflictException('The linked Case File has no Responsible Section.');
      }
      const ownerSectionId = ownerCaseFile
        ? ownerCaseFile.responsible_section_id
        : document.section_id;
      this.access.assertWriteScope({
        department_id: document.department_id,
        section_id: ownerSectionId,
        assigned_to_id: document.created_by,
        classification: document.classification,
        created_by: document.created_by,
      }, scope);

      if (classificationRank(input.requestedClassification) <= classificationRank(document.classification)) {
        throw new BadRequestException('The requested classification must be stricter than the current Document classification.');
      }
      this.access.assertViewClassification(scope, document.classification, document.department_id);

      if (!document.current_version_id) {
        throw new ConflictException('The Document has no current version to classify.');
      }
      const currentVersion = await manager.getRepository(DocumentVersion).findOne({
        where: {
          id: document.current_version_id,
          document_id: document.id,
        },
      });
      if (!currentVersion) {
        throw new ConflictException('The current Document version could not be found.');
      }
      if (currentVersion.classification !== document.classification) {
        throw new ConflictException('The Document and its current version have inconsistent classifications.');
      }

      if (document.case_file_id !== null) {
        const caseFile = await this.access.getCaseFileForDocumentLinking(manager, document.case_file_id);
        await this.access.getCaseForDocumentLinking(manager, caseFile.case_id);
      } else if (document.case_id !== null) {
        await this.access.getCaseForDocumentLinking(manager, document.case_id);
      }

      const duplicate = await manager.getRepository(Submission)
        .createQueryBuilder('submission')
        .where('submission.document_id = :documentId', { documentId: document.id })
        .andWhere('submission.status IN (:...pendingStatuses)', { pendingStatuses: [SubmissionStatus.SUBMITTED, SubmissionStatus.IN_REVIEW] })
        .getOne();
      if (duplicate) {
        throw new ConflictException('A classification-change request for this Document is already awaiting review.');
      }

      const now = new Date();
      const submissionNumber = `DCR-${document.document_number.slice(0, 70)}-${randomUUID().slice(0, 8).toUpperCase()}`;
      const submission = manager.create(Submission, {
        submission_number: submissionNumber,
        title: `Classification change — ${document.document_number}`,
        description: null,
        notes: this.access.normalizeNotes(input.notes),
        submission_type: SubmissionType.DOCUMENT,
        status: SubmissionStatus.IN_REVIEW,
        classification: document.classification,
        requested_classification: input.requestedClassification,
        source_document_version_id: currentVersion.id,
        case_id: document.case_id,
        case_file_id: document.case_file_id,
        document_id: document.id,
        department_id: document.department_id,
        section_id: ownerSectionId,
        created_by: scope.user.id,
        assigned_to_id: null,
        reason: input.reason.trim(),
        submitted_at: now,
        in_review_at: now,
        decided_at: null,
        decision_reason: null,
        decision_notes: null,
        archived_by: null,
        archived_at: null,
        last_actor_id: scope.user.id,
      });
      const saved = await manager.save(Submission, submission);
      saved.parent_submission_id = saved.id;
      const rooted = await manager.save(Submission, saved);

      // Ordinary classification requests go to the Case File's active
      // Responsible Officer. Top Secret requests go only to the mapped AS.
      // Notification copy intentionally omits document identifiers and classification.
      const reviewers: Array<{ user_id: number }> =
        input.requestedClassification === SecurityClassification.TOP_SECRET
          ? await manager.query(
              'SELECT asm.user_id FROM assistant_secretary_mappings asm INNER JOIN users u ON u.id = asm.user_id WHERE asm.department_id = ? AND asm.end_date IS NULL AND u.is_active = 1',
              [rooted.department_id],
            )
          : ownerSectionId !== null
            ? await manager.query(
                'SELECT usa.user_id FROM user_section_assignments usa INNER JOIN users u ON u.id = usa.user_id INNER JOIN roles r ON r.id = u.role_id WHERE usa.section_id = ? AND usa.end_date IS NULL AND usa.is_responsible_officer = 1 AND u.is_active = 1 AND r.code = ?',
                [ownerSectionId, OFFICER],
              )
            : [];
      for (const reviewer of reviewers) {
        if (Number(reviewer.user_id) === Number(rooted.created_by)) continue;
        await manager.save(Notification, manager.create(Notification, {
          user_id: Number(reviewer.user_id),
          event_type: 'classification_request_submitted',
          title: 'Classification request awaiting review',
          message: 'A document classification request requires your department review.',
          target_path: `/submissions?open=${rooted.id}`,
          is_read: false,
          read_at: null,
        }));
      }

      await this.recordStatusChange(manager, rooted.id, null, SubmissionStatus.IN_REVIEW, scope.user.id, input.reason, input.notes);
      await this.auditService.createCritical({
        user_id: scope.user.id,
        action: 'DOCUMENT_CLASSIFICATION_REQUESTED',
        entity_type: AUDIT_ENTITY_TYPE,
        entity_id: rooted.id,
        description: `Document ${document.document_number} classification increase requested: ${document.classification} to ${input.requestedClassification}.`,
        old_values: null,
        new_values: this.submissionSnapshot(rooted),
      }, manager);
      return this.loadDetail(manager, scope, rooted.id);
    });
  }

  async create(
    input: CreateSubmissionInput,
    actor: Step6Actor,
  ): Promise<SubmissionResponseDto> {
    this.access.assertText(input.submissionNumber, 'submission_number', 2, 100);
    this.access.assertText(input.title, 'title', 1, 255);
    this.access.assertDescription(input.description);
    this.access.validateNotes(input.notes);
    this.access.validateReason(
      input.reason,
      'A submission reason is required.',
    );

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.assertRoutineOperational(scope);

      await this.ensureSubmissionNumberAvailable(
        manager,
        input.submissionNumber,
      );
      const target = await this.resolveTarget(manager, scope, input);
      this.assertTargetInScope(scope, target);
      this.access.assertViewClassification(
        scope,
        target.classification,
        target.departmentId,
      );

      const submission = manager.create(Submission, {
        submission_number: input.submissionNumber.trim(),
        title: input.title.trim(),
        description: this.access.normalizeDescription(input.description),
        notes: this.access.normalizeNotes(input.notes),
        submission_type: input.submissionType,
        status: SubmissionStatus.DRAFT,
        classification: target.classification,
        case_id: target.caseId,
        case_file_id: target.caseFileId,
        document_id: target.documentId,
        department_id: target.departmentId,
        section_id: target.sectionId,
        created_by: scope.user.id,
        assigned_to_id: target.assigneeId,
        reason: input.reason.trim(),
        submitted_at: null,
        in_review_at: null,
        decided_at: null,
        decision_reason: null,
        decision_notes: null,
        archived_by: null,
        archived_at: null,
        last_actor_id: scope.user.id,
      });

      const saved = await manager.save(Submission, submission);

      // Root records point at themselves so the lineage version index also
      // protects the original record from duplicate versions.
      saved.parent_submission_id = saved.id;
      const rooted = await manager.save(Submission, saved);

      await this.recordStatusChange(
        manager,
        rooted.id,
        null,
        SubmissionStatus.DRAFT,
        scope.user.id,
        input.reason,
        input.notes,
      );

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: 'SUBMISSION_CREATED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: rooted.id,
          description: 'Submission created as draft.',
          old_values: null,
          new_values: this.submissionSnapshot(rooted),
        },
        manager,
      );

      return this.loadDetail(manager, scope, rooted.id);
    });
  }

  async update(
    input: UpdateSubmissionInput,
    actor: Step6Actor,
  ): Promise<SubmissionResponseDto> {
    this.access.validateReason(
      input.reason,
      'A reason is required when updating a submission.',
    );
    this.access.validateNotes(input.notes);

    if (
      input.title === undefined &&
      input.description === undefined &&
      input.classification === undefined
    ) {
      throw new BadRequestException(
        'At least one Submission field is required.',
      );
    }
    if (input.title !== undefined) {
      this.access.assertText(input.title, 'title', 1, 255);
    }
    this.access.assertDescription(input.description);

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.assertRoutineOperational(scope);

      const submission = await this.getSubmissionForMutation(
        manager,
        input.submissionId,
      );
      this.access.assertWriteScope(
        this.submissionScopeResource(submission),
        scope,
      );
      this.assertSubmissionNotHistorical(submission);
      this.assertSubmissionMutable(submission);
      if (submission.requested_classification !== null && submission.requested_classification !== undefined) {
        throw new ForbiddenException('Document classification requests cannot be edited directly. Submit a new request from the Document record.');
      }

      const classificationChanged =
        input.classification !== undefined &&
        input.classification !== submission.classification;

      if (classificationChanged) {
        this.access.assertViewClassification(
          scope,
          input.classification as SecurityClassification,
          submission.department_id,
        );
        assertClassificationAtLeast(
          submission.classification,
          input.classification as SecurityClassification,
          'A submission classification cannot be lowered below its current level.',
        );
      }

      const oldValues = this.submissionSnapshot(submission);

      if (input.title !== undefined) {
        submission.title = input.title.trim();
      }
      if (input.description !== undefined) {
        submission.description = this.access.normalizeDescription(
          input.description,
        );
      }
      if (input.classification !== undefined) {
        submission.classification = input.classification;
      }
      if (input.notes !== undefined) {
        submission.notes = this.access.normalizeNotes(input.notes);
      }
      submission.last_actor_id = scope.user.id;

      const saved = await manager.save(Submission, submission);

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: 'SUBMISSION_UPDATED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: saved.id,
          description: 'Submission metadata updated.',
          old_values: oldValues,
          new_values: this.submissionSnapshot(saved),
        },
        manager,
      );

      if (classificationChanged) {
        await this.auditService.create(
          {
            user_id: scope.user.id,
            action: 'SUBMISSION_CLASSIFICATION_CHANGED',
            entity_type: AUDIT_ENTITY_TYPE,
            entity_id: saved.id,
            description: `Submission classification changed from ${oldValues.classification} to ${saved.classification}.`,
            old_values: oldValues,
            new_values: this.submissionSnapshot(saved),
          },
          manager,
        );
      }

      return this.loadDetail(manager, scope, saved.id);
    });
  }

  async submit(
    input: SubmissionDecisionInput,
    actor: Step6Actor,
  ): Promise<SubmissionResponseDto> {
    this.access.validateReason(
      input.reason,
      'A submission reason is required.',
    );
    this.access.validateNotes(input.notes);

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.assertRoutineOperational(scope);

      const submission = await this.getSubmissionForMutation(
        manager,
        input.submissionId,
      );
      this.access.assertWriteScope(
        this.submissionScopeResource(submission),
        scope,
      );
      this.assertSubmissionNotHistorical(submission);
      this.assertTransition(submission.status, SubmissionStatus.SUBMITTED);

      const oldValues = this.submissionSnapshot(submission);
      const now = new Date();

      submission.status = SubmissionStatus.SUBMITTED;
      submission.submitted_at = now;
      submission.in_review_at = null;
      submission.decided_at = null;
      submission.decision_reason = null;
      submission.decision_notes = null;
      submission.last_actor_id = scope.user.id;

      const saved = await manager.save(Submission, submission);

      await this.recordStatusChange(
        manager,
        saved.id,
        oldValues.status,
        SubmissionStatus.SUBMITTED,
        scope.user.id,
        input.reason,
        input.notes,
      );

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: 'SUBMISSION_SUBMITTED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: saved.id,
          description: 'Submission submitted for review.',
          old_values: oldValues,
          new_values: this.submissionSnapshot(saved),
        },
        manager,
      );

      return this.loadDetail(manager, scope, saved.id);
    });
  }

  /**
   * Resubmit a RETURNED record by creating a new immutable version. The
   * predecessor (including its return decision and all history) is never
   * mutated.
   */
  async resubmit(
    input: ResubmitSubmissionInput,
    actor: Step6Actor,
  ): Promise<SubmissionResponseDto> {
    this.access.validateReason(
      input.reason,
      'A resubmission reason is required.',
    );
    this.access.validateNotes(input.notes);
    if (input.title !== undefined) {
      this.access.assertText(input.title, 'title', 1, 255);
    }
    this.access.assertDescription(input.description);
    if (input.submissionNumber !== undefined) {
      this.access.assertText(
        input.submissionNumber,
        'submission_number',
        2,
        100,
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.assertRoutineOperational(scope);

      const predecessor = await this.getSubmissionForMutation(
        manager,
        input.submissionId,
      );
      this.access.assertWriteScope(
        this.submissionScopeResource(predecessor),
        scope,
      );

      // A RETURNED predecessor is historical; it is read for lineage only and
      // the resubmission below appends a new row instead of mutating it.
      if (predecessor.status !== SubmissionStatus.RETURNED) {
        throw new BadRequestException(
          'Only a returned submission can be resubmitted as a new version.',
        );
      }
      if (predecessor.requested_classification !== null && predecessor.requested_classification !== undefined) {
        throw new BadRequestException('Returned Document classification requests must be submitted again from the current Document record.');
      }

      const isRequester =
        Number(predecessor.created_by) === Number(scope.user.id);
      if (!isRequester && !DECISION_ROLES.includes(scope.roleCode)) {
        throw new ForbiddenException(
          'Only the submitter or an authorized reviewer can resubmit this submission.',
        );
      }

      const rootId = predecessor.parent_submission_id ?? predecessor.id;
      const root =
        Number(rootId) === Number(predecessor.id)
          ? predecessor
          : await this.getSubmissionById(manager, rootId);

      const latest = await manager
        .getRepository(Submission)
        .createQueryBuilder('lineage')
        .select('MAX(lineage.sequence_no)', 'maxSequence')
        .addSelect('MAX(lineage.version_number)', 'maxVersion')
        .where('lineage.parent_submission_id = :rootId', { rootId })
        .getRawOne<{ maxSequence?: string | number; maxVersion?: string | number }>();

      const baseSequence = Math.max(
        root.sequence_no ?? 1,
        predecessor.sequence_no ?? 1,
        Number(latest?.maxSequence) || 0,
      );
      const baseVersion = Math.max(
        root.version_number ?? 1,
        predecessor.version_number ?? 1,
        Number(latest?.maxVersion) || 0,
      );
      const sequenceNo = baseSequence + 1;
      const versionNo = baseVersion + 1;
      const submissionNumber =
        input.submissionNumber?.trim() ||
        this.buildResubmissionNumber(root.submission_number, sequenceNo);

      await this.ensureSubmissionNumberAvailable(manager, submissionNumber);

      let departmentId = predecessor.department_id;
      let sectionId = predecessor.section_id;
      let assigneeId = predecessor.assigned_to_id;
      let classification = predecessor.classification;

      if (input.classification !== undefined) {
        this.access.assertViewClassification(
          scope,
          input.classification,
          departmentId,
        );
        assertClassificationAtLeast(
          predecessor.classification,
          input.classification,
          'A resubmission cannot lower the classification of the returned submission.',
        );
        classification = input.classification;
      }

      if (
        input.sectionId !== undefined ||
        input.assigneeId !== undefined
      ) {
        const routingTarget = await this.access.validateRoutingTarget(manager, {
          departmentId,
          sectionId: input.sectionId ?? sectionId,
          caseId: predecessor.case_id,
          assigneeId: input.assigneeId ?? assigneeId,
        });
        departmentId = routingTarget.departmentId as number;
        sectionId = routingTarget.sectionId;
        assigneeId = routingTarget.assigneeId;
      }

      const target: SubmissionTarget = {
        departmentId,
        sectionId,
        caseId: predecessor.case_id,
        caseFileId: predecessor.case_file_id,
        documentId: predecessor.document_id,
        assigneeId,
        classification,
      };
      this.assertTargetInScope(scope, target);
      this.access.assertViewClassification(scope, classification, departmentId);

      const submission = manager.create(Submission, {
        submission_number: submissionNumber,
        title: input.title?.trim() ?? predecessor.title,
        description:
          input.description !== undefined
            ? this.access.normalizeDescription(input.description)
            : predecessor.description,
        notes:
          input.notes !== undefined
            ? this.access.normalizeNotes(input.notes)
            : predecessor.notes,
        submission_type: predecessor.submission_type,
        status: SubmissionStatus.SUBMITTED,
        classification,
        case_id: predecessor.case_id,
        case_file_id: predecessor.case_file_id,
        document_id: predecessor.document_id,
        parent_submission_id: root.id,
        supersedes_submission_id: predecessor.id,
        sequence_no: sequenceNo,
        version_number: versionNo,
        department_id: departmentId,
        section_id: sectionId,
        created_by: scope.user.id,
        assigned_to_id: assigneeId,
        reason: input.reason.trim(),
        submitted_at: new Date(),
        in_review_at: null,
        decided_at: null,
        decision_reason: null,
        decision_notes: null,
        archived_by: null,
        archived_at: null,
        last_actor_id: scope.user.id,
      });

      const saved = await manager.save(Submission, submission);

      const historyReason = `Resubmission of ${predecessor.submission_number}: ${input.reason.trim()}`.slice(
        0,
        500,
      );
      await this.recordStatusChange(
        manager,
        saved.id,
        null,
        SubmissionStatus.SUBMITTED,
        scope.user.id,
        historyReason,
        input.notes,
      );

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: 'SUBMISSION_RESUBMITTED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: saved.id,
          description: `Resubmission ${sequenceNo} supersedes ${predecessor.submission_number}; the previous record was preserved.`,
          old_values: this.submissionSnapshot(predecessor),
          new_values: this.submissionSnapshot(saved),
        },
        manager,
      );

      return this.loadDetail(manager, scope, saved.id);
    });
  }

  async route(
    input: RouteSubmissionInput,
    actor: Step6Actor,
  ): Promise<SubmissionResponseDto> {
    this.access.validateReason(input.reason, 'A routing reason is required.');
    this.access.validateNotes(input.notes);

    if (
      input.toDepartmentId === undefined &&
      input.toSectionId === undefined &&
      input.toAssigneeId === undefined
    ) {
      throw new BadRequestException('At least one routing target is required.');
    }

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.assertRoutineOperational(scope);

      const submission = await this.getSubmissionForMutation(
        manager,
        input.submissionId,
      );
      this.access.assertWriteScope(
        this.submissionScopeResource(submission),
        scope,
      );
      this.assertSubmissionNotHistorical(submission);
      if (submission.requested_classification !== null && submission.requested_classification !== undefined) {
        throw new ForbiddenException('Document classification requests are reviewed by the mapped Assistant Secretary and cannot be routed.');
      }

      if (!ROUTABLE_STATUSES.includes(submission.status)) {
        throw new BadRequestException(
          `A ${submission.status} submission cannot be routed.`,
        );
      }

      const fromDepartmentId = submission.department_id;
      const fromSectionId = submission.section_id;
      const fromAssigneeId = submission.assigned_to_id;

      const target = await this.access.validateRoutingTarget(manager, {
        departmentId: input.toDepartmentId ?? fromDepartmentId,
        sectionId: input.toSectionId ?? fromSectionId,
        caseId: submission.case_id,
        assigneeId: input.toAssigneeId ?? fromAssigneeId,
      });
      this.assertTargetInScope(scope, {
        ...target,
        departmentId: target.departmentId as number,
        caseFileId: submission.case_file_id,
        documentId: submission.document_id,
        classification: submission.classification,
      });
      this.access.assertViewClassification(
        scope,
        submission.classification,
        target.departmentId as number,
      );

      const oldValues = this.submissionSnapshot(submission);
      const shouldStartReview =
        submission.status === SubmissionStatus.SUBMITTED &&
        target.assigneeId !== null;

      if (shouldStartReview) {
        this.assertTransition(submission.status, SubmissionStatus.IN_REVIEW);
        submission.status = SubmissionStatus.IN_REVIEW;
        submission.in_review_at = new Date();
      }

      submission.department_id = target.departmentId as number;
      submission.section_id = target.sectionId;
      submission.assigned_to_id = target.assigneeId;
      submission.last_actor_id = scope.user.id;

      const saved = await manager.save(Submission, submission);

      await this.recordRoutingChange(
        manager,
        saved.id,
        {
          departmentId: fromDepartmentId,
          sectionId: fromSectionId,
          assigneeId: fromAssigneeId,
        },
        {
          departmentId: saved.department_id,
          sectionId: saved.section_id,
          assigneeId: saved.assigned_to_id,
        },
        scope.user.id,
        input.reason,
        input.notes,
      );

      if (shouldStartReview) {
        await this.recordStatusChange(
          manager,
          saved.id,
          oldValues.status,
          SubmissionStatus.IN_REVIEW,
          scope.user.id,
          input.reason,
          input.notes,
        );
      }

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: 'SUBMISSION_ROUTED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: saved.id,
          description: 'Submission routing updated.',
          old_values: oldValues,
          new_values: this.submissionSnapshot(saved),
        },
        manager,
      );

      if (shouldStartReview) {
        await this.auditService.create(
          {
            user_id: scope.user.id,
            action: 'SUBMISSION_STATUS_CHANGED',
            entity_type: AUDIT_ENTITY_TYPE,
            entity_id: saved.id,
            description: `Submission status changed from ${oldValues.status} to ${saved.status}.`,
            old_values: oldValues,
            new_values: this.submissionSnapshot(saved),
          },
          manager,
        );
      }

      return this.loadDetail(manager, scope, saved.id);
    });
  }

  async approve(
    input: SubmissionDecisionInput,
    actor: Step6Actor,
  ): Promise<SubmissionResponseDto> {
    return this.decide(
      input,
      actor,
      SubmissionStatus.APPROVED,
      'SUBMISSION_APPROVED',
      'Submission approved.',
    );
  }

  async reject(
    input: SubmissionDecisionInput,
    actor: Step6Actor,
  ): Promise<SubmissionResponseDto> {
    return this.decide(
      input,
      actor,
      SubmissionStatus.REJECTED,
      'SUBMISSION_REJECTED',
      'Submission rejected.',
    );
  }

  async returnToSubmitter(
    input: SubmissionDecisionInput,
    actor: Step6Actor,
  ): Promise<SubmissionResponseDto> {
    return this.decide(
      input,
      actor,
      SubmissionStatus.RETURNED,
      'SUBMISSION_RETURNED',
      'Submission returned to submitter.',
    );
  }

  async cancel(
    input: SubmissionDecisionInput,
    actor: Step6Actor,
  ): Promise<SubmissionResponseDto> {
    this.access.validateReason(
      input.reason,
      'A cancellation reason is required.',
    );
    this.access.validateNotes(input.notes);

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.assertRoutineOperational(scope);

      const submission = await this.getSubmissionForMutation(
        manager,
        input.submissionId,
      );
      this.access.assertWriteScope(
        this.submissionScopeResource(submission),
        scope,
      );
      this.assertSubmissionNotHistorical(submission);
      this.assertTransition(submission.status, SubmissionStatus.CANCELLED);

      const isRequester =
        Number(submission.created_by) === Number(scope.user.id);
      const isClassificationReviewer = scope.roleCode === ASSISTANT_SECRETARY;
      if (!isRequester && !(submission.requested_classification ? isClassificationReviewer : DECISION_ROLES.includes(scope.roleCode))) {
        throw new ForbiddenException(
          'Only the submitter or an authorized reviewer can cancel this submission.',
        );
      }

      return this.applyDecision(
        manager,
        scope,
        submission,
        SubmissionStatus.CANCELLED,
        input,
        'SUBMISSION_CANCELLED',
        'Submission cancelled.',
      );
    });
  }

  // ---------------------------------------------------------------------------
  // Decision helpers
  // ---------------------------------------------------------------------------

  private async decide(
    input: SubmissionDecisionInput,
    actor: Step6Actor,
    targetStatus: SubmissionStatus,
    action: string,
    description: string,
  ): Promise<SubmissionResponseDto> {
    this.access.validateReason(input.reason, 'A decision reason is required.');
    this.access.validateNotes(input.notes);

    let storedFile: StoredDocumentFile | undefined;
    try {
      const result = await this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.assertRoutineOperational(scope);

      const submission = await this.getSubmissionForMutation(
        manager,
        input.submissionId,
      );
      this.access.assertWriteScope(
        this.submissionScopeResource(submission),
        scope,
      );
      this.assertSubmissionNotHistorical(submission);
      const isClassificationRequest = submission.requested_classification !== null && submission.requested_classification !== undefined;
      if (isClassificationRequest) {
        this.assertClassificationRequestDecisionRole(
          scope,
          submission.requested_classification,
        );
      } else {
        this.assertDecisionRole(scope);
      }

      if (
        submission.assigned_to_id !== null &&
        scope.roleCode === OFFICER &&
        Number(submission.assigned_to_id) !== Number(scope.user.id)
      ) {
        throw new ForbiddenException(
          'Only the assigned Officer can decide this submission.',
        );
      }

      this.assertTransition(submission.status, targetStatus);

      if (isClassificationRequest && targetStatus === SubmissionStatus.APPROVED) {
        storedFile = await this.applyDocumentClassificationApproval(manager, scope, submission, input);
      }

      return this.applyDecision(
        manager,
        scope,
        submission,
        targetStatus,
        input,
        action,
        description,
      );
      });
      if (storedFile) {
        await this.storage.commit(storedFile.storageKey).catch(() => undefined);
      }
      return result;
    } catch (error) {
      if (storedFile) {
        await this.storage.rollback(storedFile).catch(() => undefined);
      }
      throw error;
    }
  }

  private async applyDecision(
    manager: EntityManager,
    scope: Step6Scope,
    submission: Submission,
    targetStatus: SubmissionStatus,
    input: SubmissionDecisionInput,
    action: string,
    description: string,
  ): Promise<SubmissionResponseDto> {
    const oldValues = this.submissionSnapshot(submission);
    const now = new Date();

    submission.status = targetStatus;
    submission.decided_at = now;
    submission.decision_reason = input.reason.trim();
    submission.decision_notes = this.access.normalizeNotes(input.notes);
    submission.last_actor_id = scope.user.id;

    if (targetStatus === SubmissionStatus.RETURNED) {
      submission.in_review_at = null;
    }

    const saved = await manager.save(Submission, submission);

    // A reviewer decision completes the pending review notification for this
    // Assistant Secretary. Keep the notification record for history, but clear
    // its unread state so the bell badge updates on the next refresh.
    if (submission.requested_classification !== null && submission.requested_classification !== undefined) {
      await manager.getRepository(Notification)
        .createQueryBuilder()
        .update(Notification)
        .set({ is_read: true, read_at: () => 'UTC_TIMESTAMP(6)' })
        .where('user_id = :userId AND event_type = :eventType AND target_path = :targetPath AND is_read = 0', {
          userId: scope.user.id,
          eventType: 'classification_request_submitted',
          targetPath: `/submissions?open=${saved.id}`,
        })
        .execute();
    }

    // Decision notifications go only to the original requester.
    if (submission.requested_classification !== null && submission.requested_classification !== undefined && Number(saved.created_by) !== Number(scope.user.id)) {
      const eventType = targetStatus === SubmissionStatus.APPROVED
        ? 'classification_request_approved'
        : targetStatus === SubmissionStatus.REJECTED
          ? 'classification_request_rejected'
          : targetStatus === SubmissionStatus.RETURNED
            ? 'classification_request_returned'
            : 'submission_decision';
      await manager.save(Notification, manager.create(Notification, {
        user_id: Number(saved.created_by),
        event_type: eventType,
        title: targetStatus === SubmissionStatus.APPROVED
          ? 'Your classification request was approved'
          : targetStatus === SubmissionStatus.REJECTED
            ? 'Your classification request was rejected'
            : targetStatus === SubmissionStatus.RETURNED
              ? 'Your classification request was returned'
              : 'Your submission was updated',
        message: 'There is an update to a request you submitted. Open Submissions to review it.',
        target_path: `/submissions?open=${saved.id}`,
        is_read: false,
        read_at: null,
      }));
    }

    await this.recordStatusChange(
      manager,
      saved.id,
      oldValues.status,
      targetStatus,
      scope.user.id,
      input.reason,
      input.notes,
    );

    await this.auditService.create(
      {
        user_id: scope.user.id,
        action,
        entity_type: AUDIT_ENTITY_TYPE,
        entity_id: saved.id,
        description,
        old_values: oldValues,
        new_values: this.submissionSnapshot(saved),
      },
      manager,
    );

    return this.loadDetail(manager, scope, saved.id);
  }

  // ---------------------------------------------------------------------------
  // Validation and target resolution
  // ---------------------------------------------------------------------------

  private assertRoutineOperational(scope: Step6Scope): void {
    if (
      scope.roleCode === SYSTEM_ADMINISTRATOR ||
      scope.roleCode === EXECUTIVE_OFFICER
    ) {
      throw new ForbiddenException(
        `${scope.roleCode} cannot participate in routine Submission workflows.`,
      );
    }
  }

  private assertDecisionRole(scope: Step6Scope): void {
    if (!DECISION_ROLES.includes(scope.roleCode)) {
      throw new ForbiddenException(
        'Only authorized Officers or Assistant Secretaries can decide submissions.',
      );
    }
  }

  private assertClassificationRequestSubmitterRole(scope: Step6Scope): void {
    if (!SECTION_SCOPED_ROLES.includes(scope.roleCode)) {
      throw new ForbiddenException(
        'Only Officers and Staff can request a Document classification change.',
      );
    }
  }

  private assertClassificationRequestDecisionRole(
    scope: Step6Scope,
    requestedClassification: SecurityClassification | null,
  ): void {
    const requiredRole = requestedClassification === SecurityClassification.TOP_SECRET
      ? ASSISTANT_SECRETARY
      : OFFICER;
    if (scope.roleCode !== requiredRole) {
      throw new ForbiddenException(
        requestedClassification === SecurityClassification.TOP_SECRET
          ? 'Only the mapped Assistant Secretary can decide a Top Secret classification request.'
          : 'Only an Officer can decide a non-Top-Secret classification request.',
      );
    }
  }

  private async applyDocumentClassificationApproval(
    manager: EntityManager,
    scope: Step6Scope,
    submission: Submission,
    decision: SubmissionDecisionInput,
  ): Promise<StoredDocumentFile> {
    const requestedClassification = submission.requested_classification;
    if (!requestedClassification || !submission.document_id || !submission.source_document_version_id) {
      throw new ConflictException('The Document classification request is missing its immutable target snapshot.');
    }

    const document = await manager.getRepository(Document)
      .createQueryBuilder('document')
      .setLock('pessimistic_write')
      .where('document.id = :documentId', { documentId: submission.document_id })
      .getOne();
    if (!document || document.status !== DocumentStatus.ACTIVE) {
      throw new NotFoundException('The linked Document is no longer active.');
    }
    const ownerCaseFile = document.case_file_id !== null
      ? await this.access.getCaseFileForDocumentLinking(manager, document.case_file_id)
      : null;
    if (ownerCaseFile && ownerCaseFile.responsible_section_id === null) {
      throw new ConflictException('The linked Case File has no Responsible Section.');
    }
    const ownerSectionId = ownerCaseFile
      ? ownerCaseFile.responsible_section_id
      : document.section_id;
    this.access.assertWriteScope({
      department_id: document.department_id,
      section_id: ownerSectionId,
      assigned_to_id: document.created_by,
      classification: document.classification,
      created_by: document.created_by,
    }, scope);
    this.access.assertViewClassification(scope, requestedClassification, document.department_id);

    if (document.classification !== submission.classification || Number(document.current_version_id) !== Number(submission.source_document_version_id)) {
      throw new ConflictException('The Document changed after this request was submitted. Review the current Document and create a new request.');
    }
    if (classificationRank(requestedClassification) <= classificationRank(document.classification)) {
      throw new ConflictException('The requested classification is no longer an increase over the current Document classification.');
    }

    if (document.case_file_id !== null) {
      const caseFile = await this.access.getCaseFileForDocumentLinking(manager, document.case_file_id);
      await this.access.getCaseForDocumentLinking(manager, caseFile.case_id);
    } else if (document.case_id !== null) {
      await this.access.getCaseForDocumentLinking(manager, document.case_id);
    }

    const sourceVersion = await manager.getRepository(DocumentVersion)
      .createQueryBuilder('version')
      .setLock('pessimistic_write')
      .where('version.id = :versionId', { versionId: submission.source_document_version_id })
      .andWhere('version.document_id = :documentId', { documentId: document.id })
      .getOne();
    if (!sourceVersion || sourceVersion.classification !== document.classification) {
      throw new ConflictException('The source Document version no longer matches the requested classification snapshot.');
    }

    const sourceFile = await this.storage.read({
      storage_provider: sourceVersion.storage_provider,
      storage_bucket: sourceVersion.storage_bucket,
      storage_path: sourceVersion.storage_path,
      storage_key: sourceVersion.storage_key,
      sha256_checksum: sourceVersion.sha256_checksum,
      mime_type: sourceVersion.mime_type,
      original_filename: sourceVersion.original_filename,
    });
    const extension = path.extname(sourceVersion.original_filename).replace(/^\./, '').toLowerCase();
    if (!extension) {
      throw new ConflictException('The source Document filename has no valid extension.');
    }
    const validatedUpload: ValidatedUpload = {
      originalFilename: sourceVersion.original_filename,
      extension,
      mimeType: sourceVersion.mime_type,
      size: sourceFile.buffer.length,
      buffer: sourceFile.buffer,
      previewable: sourceFile.previewable,
    };
    const stored = await this.storage.store(validatedUpload, 'version');
    try {
      if (stored.sha256Checksum !== sourceVersion.sha256_checksum) {
        throw new ConflictException(
          'The newly stored classification version does not match the source Document bytes.',
        );
      }

      const lastVersion = await manager.getRepository(DocumentVersion)
      .createQueryBuilder('version')
      .setLock('pessimistic_write')
      .where('version.document_id = :documentId', { documentId: document.id })
      .orderBy('version.version_number', 'DESC')
      .getOne();
    const versionNumber = (lastVersion?.version_number ?? 0) + 1;
    const newVersion = manager.create(DocumentVersion, {
      document_id: document.id,
      version_number: versionNumber,
      classification: requestedClassification,
      storage_provider: stored.storageProvider,
      storage_bucket: stored.storageBucket,
      storage_path: stored.storagePath,
      storage_key: stored.storageKey,
      storage_key_sha256: computeStorageKeyHash(stored.storageKey),
      mime_type: stored.mimeType,
      file_size: stored.fileSize,
      sha256_checksum: stored.sha256Checksum,
      original_filename: stored.originalFilename,
      reason: decision.reason.trim().slice(0, 500),
      notes: this.access.normalizeNotes(decision.notes),
      ocr_status: sourceVersion.ocr_status ?? OcrStatus.NOT_REQUIRED,
      ocr_extracted_text: sourceVersion.ocr_extracted_text ?? null,
      ocr_completed_at: sourceVersion.ocr_completed_at ?? null,
      ocr_error: sourceVersion.ocr_error ?? null,
      is_source_of_truth: true,
      uploaded_by: scope.user.id,
    });
    const savedVersion = await manager.save(DocumentVersion, newVersion);

    const oldDocument = {
      document_id: document.id,
      document_number: document.document_number,
      classification: document.classification,
      current_version_id: document.current_version_id,
    };
    document.classification = requestedClassification;
    document.current_version_id = savedVersion.id;
    document.last_actor_id = scope.user.id;
    await manager.save(Document, document);

    await this.auditService.createCritical({
      user_id: scope.user.id,
      action: 'DOCUMENT_VERSION_CREATED',
      entity_type: 'document_version',
      entity_id: savedVersion.id,
      description: `Document version ${versionNumber} created after approved classification increase.`,
      old_values: null,
      new_values: {
        document_id: document.id,
        version_id: savedVersion.id,
        version_number: versionNumber,
        classification: savedVersion.classification,
        original_filename: savedVersion.original_filename,
        uploaded_by: savedVersion.uploaded_by,
        source_document_version_id: sourceVersion.id,
      },
    }, manager);
    await this.auditService.createCritical({
      user_id: scope.user.id,
      action: 'DOCUMENT_CLASSIFICATION_CHANGED',
      entity_type: 'document',
      entity_id: document.id,
      description: `Document classification changed from ${oldDocument.classification} to ${requestedClassification} after Assistant Secretary approval.`,
      old_values: oldDocument,
      new_values: {
        document_id: document.id,
        document_number: document.document_number,
        classification: requestedClassification,
        current_version_id: savedVersion.id,
      },
    }, manager);
      return stored;
    } catch (error) {
      await this.storage.rollback(stored).catch(() => undefined);
      throw error;
    }
  }

  private assertTransition(from: SubmissionStatus, to: SubmissionStatus): void {
    if (from === to) {
      throw new BadRequestException(`The submission is already ${to}.`);
    }

    if (!SUBMISSION_TRANSITIONS[from].includes(to)) {
      throw new BadRequestException(
        `Cannot change Submission status from ${from} to ${to}.`,
      );
    }
  }

  private assertSubmissionNotHistorical(submission: Submission): void {
    if (isHistoricalSubmission(submission)) {
      throw new ConflictException(
        'This submission version is historical and cannot be modified in place; resubmit it as a new version.',
      );
    }
  }

  private assertSubmissionMutable(submission: Submission): void {
    if (submission.status !== SubmissionStatus.DRAFT) {
      throw new BadRequestException(
        `A ${submission.status} submission cannot be modified. Returned submissions must be resubmitted as a new version.`,
      );
    }
  }

  private assertTargetInScope(
    scope: Step6Scope,
    target: SubmissionTarget,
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

  private async resolveTarget(
    manager: EntityManager,
    scope: Step6Scope,
    input: CreateSubmissionInput,
  ): Promise<SubmissionTarget> {
    let caseId = input.caseId ?? null;
    let caseFileId = input.caseFileId ?? null;
    const documentId = input.documentId ?? null;
    let departmentId = input.departmentId ?? null;
    let sectionId = input.sectionId ?? null;
    let classification =
      input.classification ?? SecurityClassification.INTERNAL;

    if (input.submissionType === SubmissionType.CASE) {
      if (!caseId) {
        throw new BadRequestException(
          'case_id is required for a case submission.',
        );
      }
      if (caseFileId !== null || documentId !== null) {
        throw new BadRequestException(
          'case_file_id and document_id are not valid for a case submission.',
        );
      }

      await this.access.getActiveCase(manager, caseId);
      // The Case is Department-shared. A section-scoped Submission records
      // the submitter's active Section, not an obsolete Case ownership field.
      if (sectionId === null) {
        sectionId = scope.sectionId;
      }
    } else if (input.submissionType === SubmissionType.CASE_FILE) {
      if (!caseFileId) {
        throw new BadRequestException(
          'case_file_id is required for a case-file submission.',
        );
      }
      if (documentId !== null) {
        throw new BadRequestException(
          'document_id is not valid for a case-file submission.',
        );
      }

      const caseFile = await this.access.getActiveCaseFile(manager, caseFileId);
      if (caseFile.responsible_section_id === null) {
        throw new ConflictException('The target Case File has no Responsible Section.');
      }
      if (sectionId !== null && Number(sectionId) !== Number(caseFile.responsible_section_id)) {
        throw new BadRequestException('The target Section must match the Case File Responsible Section.');
      }
      sectionId = caseFile.responsible_section_id;
      if (caseId !== null && Number(caseId) !== Number(caseFile.case_id)) {
        throw new BadRequestException(
          'The target Case does not match the target Case File.',
        );
      }
      caseId = caseFile.case_id;

      await this.access.getActiveCase(manager, caseId);
      // Case and Case File are containers; the Submission's own
      // classification remains independent of both parent records.
    } else if (input.submissionType === SubmissionType.DOCUMENT) {
      if (!documentId) {
        throw new BadRequestException(
          'document_id is required for a document submission.',
        );
      }

      const document = await manager.getRepository(Document).findOne({
        where: { id: documentId },
      });

      if (!document || document.status !== DocumentStatus.ACTIVE) {
        throw new NotFoundException('Active Document not found.');
      }

      const linkedCaseFile = document.case_file_id !== null
        ? await this.access.getCaseFileForDocumentLinking(manager, document.case_file_id)
        : null;
      if (linkedCaseFile && linkedCaseFile.responsible_section_id === null) {
        throw new ConflictException('The linked Case File has no Responsible Section.');
      }
      const documentOwnerSectionId = linkedCaseFile
        ? linkedCaseFile.responsible_section_id
        : document.section_id;
      this.access.assertReadScope(
        {
          department_id: document.department_id,
          section_id: documentOwnerSectionId,
          assigned_to_id: document.created_by,
          classification: document.classification,
          created_by: document.created_by,
        },
        scope,
      );

      if (caseId !== null && document.case_id !== null) {
        if (Number(caseId) !== Number(document.case_id)) {
          throw new BadRequestException(
            'The target Case does not match the target Document.',
          );
        }
      } else if (caseId === null) {
        caseId = document.case_id;
      }

      if (caseFileId !== null && document.case_file_id !== null) {
        if (Number(caseFileId) !== Number(document.case_file_id)) {
          throw new BadRequestException(
            'The target Case File does not match the target Document.',
          );
        }
      } else if (caseFileId === null) {
        caseFileId = document.case_file_id;
      }

      if (departmentId === null) {
        departmentId = document.department_id;
      }
      if (sectionId === null) {
        sectionId = documentOwnerSectionId;
      }
      if (input.classification === undefined) {
        classification = document.classification;
      } else {
        assertClassificationAtLeast(
          document.classification,
          classification,
          'The submission classification must cover the linked Document classification.',
        );
      }

      if (caseId !== null) {
        await this.access.getActiveCase(manager, caseId);
      }

      if (caseFileId !== null) {
        await this.access.getActiveCaseFile(manager, caseFileId);
      }
    } else {
      if (caseId !== null || caseFileId !== null || documentId !== null) {
        throw new BadRequestException(
          'Case, Case File, and Document links are not valid for a general submission.',
        );
      }
    }

    if (departmentId === null) {
      departmentId =
        scope.departmentId ?? this.access.getClassificationDepartmentId(scope);
    }

    const target = await this.access.validateRoutingTarget(manager, {
      departmentId,
      sectionId,
      caseId,
      assigneeId: input.assigneeId ?? null,
    });

    return {
      departmentId: target.departmentId as number,
      sectionId: target.sectionId,
      caseId: target.caseId,
      caseFileId,
      documentId,
      assigneeId: target.assigneeId,
      classification,
    };
  }

  // ---------------------------------------------------------------------------
  // Query builders, loaders, snapshots, history
  // ---------------------------------------------------------------------------

  private buildSubmissionQuery(
    manager?: EntityManager,
  ): SelectQueryBuilder<Submission> {
    const repository = manager
      ? manager.getRepository(Submission)
      : this.submissionRepository;

    return repository
      .createQueryBuilder('submission')
      .leftJoin('submission.department', 'department')
      .addSelect(this.access.safeDepartmentSelect('department'))
      .leftJoin('submission.section', 'section')
      .addSelect(this.access.safeSectionSelect('section'))
      .leftJoin('submission.case', 'caseRecord')
      .addSelect([
        'caseRecord.id',
        'caseRecord.case_number',
        'caseRecord.title',
        'caseRecord.status',
        'caseRecord.priority',
        'caseRecord.department_id',
      ])
      .leftJoin('submission.caseFile', 'caseFile')
      .addSelect([
        'caseFile.id',
        'caseFile.case_id',
        'caseFile.file_reference',
        'caseFile.file_name',
        'caseFile.status',
        'caseFile.responsible_section_id',
      ])
      .leftJoin('submission.parentSubmission', 'parentSubmission')
      .addSelect([
        'parentSubmission.id',
        'parentSubmission.submission_number',
        'parentSubmission.status',
        'parentSubmission.classification',
        'parentSubmission.sequence_no',
        'parentSubmission.version_number',
        'parentSubmission.submitted_at',
        'parentSubmission.decided_at',
        'parentSubmission.decision_reason',
        'parentSubmission.created_at',
      ])
      .leftJoin('submission.supersedesSubmission', 'supersedesSubmission')
      .addSelect([
        'supersedesSubmission.id',
        'supersedesSubmission.submission_number',
        'supersedesSubmission.status',
        'supersedesSubmission.classification',
        'supersedesSubmission.sequence_no',
        'supersedesSubmission.version_number',
        'supersedesSubmission.submitted_at',
        'supersedesSubmission.decided_at',
        'supersedesSubmission.decision_reason',
        'supersedesSubmission.created_at',
      ])
      .leftJoin('submission.creator', 'creator')
      .addSelect(this.access.safeUserSelect('creator'))
      .leftJoin('creator.role', 'creatorRole')
      .addSelect(['creatorRole.id', 'creatorRole.code'])
      .leftJoin('submission.assignee', 'assignee')
      .addSelect(this.access.safeUserSelect('assignee'))
      .leftJoin('assignee.role', 'assigneeRole')
      .addSelect(['assigneeRole.id', 'assigneeRole.code'])
      .leftJoin('submission.archiver', 'archiver')
      .addSelect(this.access.safeUserSelect('archiver'))
      .leftJoin('archiver.role', 'archiverRole')
      .addSelect(['archiverRole.id', 'archiverRole.code'])
      .leftJoin('submission.lastActor', 'lastActor')
      .addSelect(this.access.safeUserSelect('lastActor'))
      .leftJoin('lastActor.role', 'lastActorRole')
      .addSelect(['lastActorRole.id', 'lastActorRole.code']);
  }

  private buildStatusHistoryQuery(
    manager?: EntityManager,
  ): SelectQueryBuilder<SubmissionStatusHistory> {
    const repository = manager
      ? manager.getRepository(SubmissionStatusHistory)
      : this.statusHistoryRepository;

    return repository
      .createQueryBuilder('history')
      .leftJoin('history.actor', 'actor')
      .addSelect(this.access.safeUserSelect('actor'))
      .leftJoin('actor.role', 'actorRole')
      .addSelect(['actorRole.id', 'actorRole.code']);
  }

  private buildRoutingHistoryQuery(
    manager?: EntityManager,
  ): SelectQueryBuilder<SubmissionRoutingHistory> {
    const repository = manager
      ? manager.getRepository(SubmissionRoutingHistory)
      : this.routingHistoryRepository;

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
    submissionId: number,
  ): Promise<SubmissionResponseDto> {
    const qb = this.buildSubmissionQuery(manager).andWhere(
      'submission.id = :submissionId',
      { submissionId },
    );

    await this.access.applyScopeFilters(
      qb,
      scope,
      {},
      {
        alias: 'submission',
        assigneeColumn: 'assigned_to_id',
        allowExecutiveTopSecretAcrossDepartments: true,
      },
    );
    this.applyClassificationRequestVisibility(qb, scope);

    const submission = await qb.getOne();
    if (!submission) {
      throw new NotFoundException('Submission not found.');
    }

    this.assertSubmissionReadScope(submission, scope);

    const statusHistory = await this.buildStatusHistoryQuery(manager)
      .where('history.submission_id = :submissionId', { submissionId })
      .orderBy('history.created_at', 'ASC')
      .addOrderBy('history.id', 'ASC')
      .getMany();
    const routingHistory = await this.buildRoutingHistoryQuery(manager)
      .where('history.submission_id = :submissionId', { submissionId })
      .orderBy('history.created_at', 'ASC')
      .addOrderBy('history.id', 'ASC')
      .getMany();

    return toSubmissionResponse(submission, statusHistory, routingHistory);
  }

  private submissionQueryScope(scope: Step6Scope): Step6Scope {
    if (
      scope.roleCode === ASSISTANT_SECRETARY &&
      scope.mappedDepartmentId
    ) {
      // Classification approvals belong to the mapped Department, even when
      // the Assistant Secretary also has another active Department ledger.
      return {
        ...scope,
        departmentId: Number(scope.mappedDepartmentId),
      };
    }

    return scope;
  }

  private applyClassificationRequestVisibility(
    qb: SelectQueryBuilder<Submission>,
    scope: Step6Scope,
    alias = 'submission',
  ): void {
    if (scope.roleCode === SYSTEM_ADMINISTRATOR) {
      qb.andWhere(
        `(${alias}.requested_classification IS NULL OR ${alias}.requested_classification <> :adminHiddenRequestClassification)`,
        { adminHiddenRequestClassification: SecurityClassification.TOP_SECRET },
      );
      return;
    }

    if (scope.roleCode === EXECUTIVE_OFFICER) {
      qb.andWhere(
        `(${alias}.requested_classification IS NULL OR ${alias}.requested_classification <> :executivePendingClassification OR ${alias}.status = :executiveApprovedStatus)`,
        {
          executivePendingClassification: SecurityClassification.TOP_SECRET,
          executiveApprovedStatus: SubmissionStatus.APPROVED,
        },
      );
    }
  }

  private assertSubmissionReadScope(
    submission: Submission,
    scope: Step6Scope,
  ): void {
    this.access.assertReadScope(this.submissionScopeResource(submission), scope);

    if (submission.requested_classification !== SecurityClassification.TOP_SECRET) {
      return;
    }

    if (scope.roleCode === SYSTEM_ADMINISTRATOR) {
      throw new ForbiddenException(
        'System administrators cannot view top_secret classification requests.',
      );
    }

    if (
      scope.roleCode === EXECUTIVE_OFFICER &&
      submission.status !== SubmissionStatus.APPROVED
    ) {
      throw new ForbiddenException(
        'Executive Officers may view top_secret classification requests only after approval.',
      );
    }

    if (
      scope.roleCode === ASSISTANT_SECRETARY ||
      scope.roleCode === EXECUTIVE_OFFICER
    ) {
      this.access.assertViewClassification(
        scope,
        SecurityClassification.TOP_SECRET,
        submission.department_id,
      );
    }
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

  private async getSubmissionById(
    manager: EntityManager,
    submissionId: number,
  ): Promise<Submission> {
    const submission = await manager.getRepository(Submission).findOne({
      where: { id: submissionId },
    });

    if (!submission) {
      throw new NotFoundException('Submission not found.');
    }

    return submission;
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

  private buildResubmissionNumber(
    rootNumber: string,
    sequenceNo: number,
  ): string {
    const suffix = `-R${sequenceNo}`;
    const prefix = rootNumber.trim().slice(0, Math.max(1, 100 - suffix.length));
    return `${prefix}${suffix}`;
  }

  private async ensureSubmissionNumberAvailable(
    manager: EntityManager,
    submissionNumber: string,
  ): Promise<void> {
    const existing = await manager
      .getRepository(Submission)
      .createQueryBuilder('submission')
      .setLock('pessimistic_write')
      .where('submission.submission_number = :submissionNumber', {
        submissionNumber: submissionNumber.trim(),
      })
      .getOne();

    if (existing) {
      throw new ConflictException(
        'A Submission with this submission_number already exists.',
      );
    }
  }

  private async recordStatusChange(
    manager: EntityManager,
    submissionId: number,
    fromStatus: SubmissionStatus | null,
    toStatus: SubmissionStatus,
    actorId: number,
    reason?: string,
    notes?: string,
  ): Promise<void> {
    const history = manager.create(SubmissionStatusHistory, {
      submission_id: submissionId,
      from_status: fromStatus,
      to_status: toStatus,
      actor_id: actorId,
      reason: reason.trim(),
      notes: this.access.normalizeNotes(notes),
    });

    await manager.save(SubmissionStatusHistory, history);
  }

  private async recordRoutingChange(
    manager: EntityManager,
    submissionId: number,
    from: {
      departmentId: number;
      sectionId: number | null;
      assigneeId: number | null;
    },
    to: {
      departmentId: number;
      sectionId: number | null;
      assigneeId: number | null;
    },
    actorId: number,
    reason: string,
    notes?: string,
  ): Promise<void> {
    const history = manager.create(SubmissionRoutingHistory, {
      submission_id: submissionId,
      from_department_id: from.departmentId,
      to_department_id: to.departmentId,
      from_section_id: from.sectionId,
      to_section_id: to.sectionId,
      from_assignee_id: from.assigneeId,
      to_assignee_id: to.assigneeId,
      actor_id: actorId,
      reason: reason.trim(),
      notes: this.access.normalizeNotes(notes),
    });

    await manager.save(SubmissionRoutingHistory, history);
  }

  private submissionSnapshot(submission: Submission): Record<string, any> {
    return {
      submission_id: submission.id,
      submission_number: submission.submission_number,
      title: submission.title,
      submission_type: submission.submission_type,
      status: submission.status,
      classification: submission.classification,
      case_id: submission.case_id ?? null,
      case_file_id: submission.case_file_id ?? null,
      document_id: submission.document_id ?? null,
      requested_classification: submission.requested_classification ?? null,
      source_document_version_id: submission.source_document_version_id ?? null,
      parent_submission_id: submission.parent_submission_id ?? null,
      supersedes_submission_id: submission.supersedes_submission_id ?? null,
      sequence_no: submission.sequence_no ?? 1,
      version_number: submission.version_number ?? 1,
      department_id: submission.department_id,
      section_id: submission.section_id ?? null,
      created_by: submission.created_by,
      assigned_to_id: submission.assigned_to_id ?? null,
      submitted_at: submission.submitted_at ?? null,
      in_review_at: submission.in_review_at ?? null,
      decided_at: submission.decided_at ?? null,
      archived_by: submission.archived_by ?? null,
      archived_at: submission.archived_at ?? null,
      last_actor_id: submission.last_actor_id ?? null,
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
