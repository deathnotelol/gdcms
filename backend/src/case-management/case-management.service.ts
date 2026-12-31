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
import { Department } from '../departments/department.entity/department.entity';
import { Section } from '../sections/section.entity/section.entity';
import { User } from '../users/user.entity';
import { AssistantSecretaryMapping } from '../assistant-secretary-mappings/assistant-secretary-mapping.entity/assistant-secretary-mapping.entity';
import { UserDepartmentAssignment } from '../user-department-assignments/user-department-assignment.entity/user-department-assignment.entity';
import { UserSectionAssignment } from '../user-section-assignments/user-section-assignment.entity/user-section-assignment.entity';
import { CaseTypesService } from '../case-types/case-types.service';
import { Notification } from '../notifications/notification.entity';
import {
  buildEscapedLikePattern,
  LIKE_ESCAPE_CLAUSE,
} from '../query-text-filter.util';

import {
  CaseFileStatus,
  CasePriority,
  CaseStatus,
} from './case-management.enums';
import {
  CASE_FILE_APPROVAL_STATUSES,
  CASE_FILE_METADATA_MUTABLE_STATUSES,
  CASE_FILE_TRANSITIONS,
} from './case-management.workflow-rules';
import { Case } from './case.entity/case.entity';
import { CaseCancellationRequest } from './case-cancellation-request.entity';
import { CaseAssignmentHistory } from './case.entity/case-assignment-history.entity/case-assignment-history.entity';
import { CaseDueDateHistory } from './case.entity/case-due-date-history.entity/case-due-date-history.entity';
import { CaseStatusHistory } from './case.entity/case-status-history.entity/case-status-history.entity';
import { CaseFile } from './case-file.entity/case-file.entity';
import { CaseFileOwnershipHistory } from './case-file.entity/case-file-ownership-history.entity';
import { Document } from '../documents/document.entity/document.entity';
import { CaseFileDueDateHistory } from './case-file.entity/case-file-due-date-history.entity/case-file-due-date-history.entity';
import { CaseFileStatusHistory } from './case-file.entity/case-file-status-history.entity/case-file-status-history.entity';
import { NumberingService } from './numbering.service';
import {
  CaseFileResponseDto,
  CaseManagementPaginationDto,
  CaseResponseDto,
  PaginatedCaseAssignmentHistoryResponseDto,
  PaginatedCaseDueDateHistoryResponseDto,
  PaginatedCaseFileDueDateHistoryResponseDto,
  PaginatedCaseFileResponseDto,
  PaginatedCaseFileStatusHistoryResponseDto,
  PaginatedCaseResponseDto,
  PaginatedCaseStatusHistoryResponseDto,
} from './dto/case-management-response.dto/case-management-response.dto';
import { CaseAssignmentHistoryQueryDto } from './dto/case-assignment-history-query.dto/case-assignment-history-query.dto';
import { CaseDueDateHistoryQueryDto } from './dto/case-due-date-history-query.dto/case-due-date-history-query.dto';
import { CaseFileDueDateHistoryQueryDto } from './dto/case-file-due-date-history-query.dto/case-file-due-date-history-query.dto';
import { CaseFileHistoryQueryDto } from './dto/case-file-history-query.dto/case-file-history-query.dto';
import { CaseFileQueryDto } from './dto/case-file-query.dto/case-file-query.dto';
import { CaseHistoryQueryDto } from './dto/case-history-query.dto/case-history-query.dto';
import { CaseQueryDto } from './dto/case-query.dto/case-query.dto';
import { CaseStatusHistoryQueryDto } from './dto/case-status-history-query.dto/case-status-history-query.dto';
import {
  toCaseFileResponse,
  toCaseResponse,
  toPaginatedCaseAssignmentHistoryResponse,
  toPaginatedCaseDueDateHistoryResponse,
  toPaginatedCaseFileDueDateHistoryResponse,
  toPaginatedCaseFileResponse,
  toPaginatedCaseFileStatusHistoryResponse,
  toPaginatedCaseResponse,
  toPaginatedCaseStatusHistoryResponse,
} from './case-management.mapper';

const SYSTEM_ADMINISTRATOR = 'system_administrator';
const EXECUTIVE_OFFICER = 'executive_officer';
const ASSISTANT_SECRETARY = 'assistant_secretary';
const OFFICER = 'officer';
const STAFF = 'staff';
const SECTION_SCOPED_ROLES = [OFFICER, STAFF];
const CASE_MANAGEMENT_ROLES = [ASSISTANT_SECRETARY, OFFICER];
/** System and executive roles are never routine case/case-file actors. */
const ROUTINE_MUTATION_ROLES = [ASSISTANT_SECRETARY, OFFICER, STAFF];
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const MAX_REASON_LENGTH = 500;
const MAX_NOTES_LENGTH = 2000;
const MAX_DESCRIPTION_LENGTH = 5000;
const CASE_AUDIT_ENTITY = 'case';
const CASE_FILE_AUDIT_ENTITY = 'case_file';

const CASE_TRANSITIONS: Record<CaseStatus, CaseStatus[]> = {
  [CaseStatus.OPEN]: [
    CaseStatus.IN_PROGRESS,
    CaseStatus.ON_HOLD,
    CaseStatus.CLOSED,
    CaseStatus.CANCELLED,
  ],
  [CaseStatus.IN_PROGRESS]: [
    CaseStatus.ON_HOLD,
    CaseStatus.CLOSED,
    CaseStatus.CANCELLED,
  ],
  [CaseStatus.ON_HOLD]: [
    CaseStatus.IN_PROGRESS,
    CaseStatus.CLOSED,
    CaseStatus.CANCELLED,
  ],
  [CaseStatus.CLOSED]: [CaseStatus.REOPENED],
  [CaseStatus.REOPENED]: [
    CaseStatus.IN_PROGRESS,
    CaseStatus.ON_HOLD,
    CaseStatus.CLOSED,
    CaseStatus.CANCELLED,
  ],
  [CaseStatus.CANCELLED]: [],
};

/** Minimal actor context supplied by the authenticated request. */
export interface CaseManagementActor {
  userId: number;
  roleCode: string;
  departmentId: number | null;
}

interface DateRange {
  dayStartUtc: string;
  dayEndExclusiveUtc: string;
}

interface CaseScope {
  user: User;
  roleCode: string;
  departmentId: number | null;
  sectionId: number | null;
  unrestricted: boolean;
  /** Read-only cross-department oversight; never grants mutation access. */
  executiveReadOversight: boolean;
  /** Active mapping Department used for Assistant Secretary Top Secret scope. */
  mappedDepartmentId: number | null;
}

interface CreateCaseInput {
  title: string;
  description?: string;
  caseTypeId: number;
  departmentId?: number;
  sectionId?: number;
  assigneeId?: number;
  notes?: string;
}

interface UpdateCaseInput {
  title?: string;
  description?: string;
  priority?: CasePriority;
  caseTypeId?: number;
  dueDate?: string | null;
  dueDateNotes?: string;
  notes?: string;
}

interface AssignCaseInput {
  caseId: number;
  assigneeId: number;
  departmentId?: number;
  sectionId?: number;
  reason: string;
  notes?: string;
}

interface UnassignCaseInput {
  caseId: number;
  reason: string;
  notes?: string;
}

interface ChangeCaseStatusInput {
  caseId: number;
  status: CaseStatus;
  reason: string;
  notes?: string;
}

interface CreateCaseFileInput {
  caseId: number;
  /** Legacy caller value; accepted but never used for the stored number. */
  fileReference?: string;
  fileName: string;
  description?: string;
  priority?: CasePriority;
  dueDate?: string;
  /** Bounded note describing the current due date. */
  dueDateNotes?: string;
  notes?: string;
}

interface UpdateCaseFileInput {
  caseFileId: number;
  fileName?: string;
  description?: string;
  priority?: CasePriority;
  dueDate?: string | null;
  dueDateNotes?: string;
  notes?: string;
}

interface ChangeCaseFileStatusInput {
  caseFileId: number;
  status: CaseFileStatus;
  reason: string;
  notes?: string;
}

interface ValidatedCaseTarget {
  assigneeId: number | null;
  departmentId: number;
  sectionId: number | null;
}

interface PaginatedResult<T> {
  items: T[];
  pagination: CaseManagementPaginationDto;
}

@Injectable()
export class CaseManagementService {
  constructor(
    @InjectRepository(Case)
    private readonly caseRepository: Repository<Case>,
    @InjectRepository(CaseFile)
    private readonly caseFileRepository: Repository<CaseFile>,
    @InjectRepository(CaseStatusHistory)
    private readonly caseStatusHistoryRepository: Repository<CaseStatusHistory>,
    @InjectRepository(CaseDueDateHistory)
    private readonly caseDueDateHistoryRepository: Repository<CaseDueDateHistory>,
    @InjectRepository(CaseAssignmentHistory)
    private readonly caseAssignmentHistoryRepository: Repository<CaseAssignmentHistory>,
    @InjectRepository(CaseFileStatusHistory)
    private readonly caseFileStatusHistoryRepository: Repository<CaseFileStatusHistory>,
    @InjectRepository(CaseFileDueDateHistory)
    private readonly caseFileDueDateHistoryRepository: Repository<CaseFileDueDateHistory>,
    @InjectRepository(UserDepartmentAssignment)
    private readonly departmentAssignmentRepository: Repository<UserDepartmentAssignment>,
    @InjectRepository(UserSectionAssignment)
    private readonly sectionAssignmentRepository: Repository<UserSectionAssignment>,
    @InjectRepository(AssistantSecretaryMapping)
    private readonly mappingRepository: Repository<AssistantSecretaryMapping>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly numberingService: NumberingService,
    private readonly caseTypesService: CaseTypesService,
  ) {}

  // ---------------------------------------------------------------------------
  // Reads
  // ---------------------------------------------------------------------------

  async findAll(
    actor: CaseManagementActor,
    query: CaseQueryDto,
  ): Promise<PaginatedCaseResponseDto> {
    const scope = await this.resolveScope(actor);
    const qb = this.buildCaseQuery();

    await this.applyCaseScopeFilters(qb, scope, query);
    this.applyCaseDomainFilters(qb, query);
    this.applyDateFilters(qb, query, 'caseRecord.opened_at');

    const { page, limit } = this.normalizePagination(query);
    const result = await this.paginate(
      qb,
      page,
      limit,
      'caseRecord.opened_at',
      'caseRecord.id',
    );

    return toPaginatedCaseResponse(result.items, result.pagination);
  }

  async findOne(
    actor: CaseManagementActor,
    caseId: number,
  ): Promise<CaseResponseDto> {
    const scope = await this.resolveScope(actor);
    return this.loadCaseDetail(this.caseRepository.manager, scope, caseId);
  }

  async findStatusHistory(
    actor: CaseManagementActor,
    caseId: number,
    query: CaseStatusHistoryQueryDto,
  ): Promise<PaginatedCaseStatusHistoryResponseDto> {
    const scope = await this.resolveScope(actor);
    await this.assertCaseReadScope(this.caseRepository.manager, scope, caseId);

    const qb = this.buildCaseStatusHistoryQuery().andWhere(
      'history.case_id = :caseId',
      { caseId },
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

    this.applyDateFilters(qb, query, 'history.created_at');

    const { page, limit } = this.normalizePagination(query);
    const result = await this.paginate(
      qb,
      page,
      limit,
      'history.created_at',
      'history.id',
    );

    return toPaginatedCaseStatusHistoryResponse(
      result.items,
      result.pagination,
    );
  }

  async findDueDateHistory(
    actor: CaseManagementActor,
    caseId: number,
    query: CaseDueDateHistoryQueryDto,
  ): Promise<PaginatedCaseDueDateHistoryResponseDto> {
    const scope = await this.resolveScope(actor);
    await this.assertCaseReadScope(this.caseRepository.manager, scope, caseId);

    const qb = this.buildCaseDueDateHistoryQuery().andWhere(
      'history.case_id = :caseId',
      { caseId },
    );

    if (query.changed_by !== undefined) {
      qb.andWhere('history.changed_by = :filterChangedBy', {
        filterChangedBy: query.changed_by,
      });
    }

    this.applyDateFilters(qb, query, 'history.changed_at');

    const { page, limit } = this.normalizePagination(query);
    const result = await this.paginate(
      qb,
      page,
      limit,
      'history.changed_at',
      'history.id',
    );

    return toPaginatedCaseDueDateHistoryResponse(
      result.items,
      result.pagination,
    );
  }

  async findAssignmentHistory(
    actor: CaseManagementActor,
    caseId: number,
    query: CaseAssignmentHistoryQueryDto,
  ): Promise<PaginatedCaseAssignmentHistoryResponseDto> {
    const scope = await this.resolveScope(actor);
    await this.assertCaseReadScope(this.caseRepository.manager, scope, caseId);

    const qb = this.buildCaseAssignmentHistoryQuery().andWhere(
      'history.case_id = :caseId',
      { caseId },
    );

    if (query.actor_id !== undefined) {
      qb.andWhere('history.actor_id = :filterActorId', {
        filterActorId: query.actor_id,
      });
    }

    if (query.assignee_id !== undefined) {
      qb.andWhere('history.to_assignee_id = :filterAssigneeId', {
        filterAssigneeId: query.assignee_id,
      });
    }

    this.applyDateFilters(qb, query, 'history.created_at');

    const { page, limit } = this.normalizePagination(query);
    const result = await this.paginate(
      qb,
      page,
      limit,
      'history.created_at',
      'history.id',
    );

    return toPaginatedCaseAssignmentHistoryResponse(
      result.items,
      result.pagination,
    );
  }

  async findFiles(
    actor: CaseManagementActor,
    query: CaseFileQueryDto,
  ): Promise<PaginatedCaseFileResponseDto> {
    const scope = await this.resolveScope(actor);
    const qb = this.buildCaseFileQuery();

    await this.applyCaseFileScopeFilters(
      qb,
      scope,
      query,
      this.caseRepository.manager,
    );
    this.applyCaseFileDomainFilters(qb, query);
    this.applyDateFilters(qb, query, 'file.created_at');

    const { page, limit } = this.normalizePagination(query);
    const result = await this.paginate(
      qb,
      page,
      limit,
      'file.created_at',
      'file.id',
    );

    return toPaginatedCaseFileResponse(result.items, result.pagination);
  }

  async findFilesByCase(
    actor: CaseManagementActor,
    caseId: number,
    query: CaseFileQueryDto,
  ): Promise<PaginatedCaseFileResponseDto> {
    if (query.case_id !== undefined && Number(query.case_id) !== caseId) {
      throw new BadRequestException(
        'case_id in the query must match the case in the route.',
      );
    }

    return this.findFiles(actor, { ...query, case_id: caseId });
  }

  async findFile(
    actor: CaseManagementActor,
    caseFileId: number,
  ): Promise<CaseFileResponseDto> {
    const scope = await this.resolveScope(actor);
    return this.loadCaseFileDetail(
      this.caseRepository.manager,
      scope,
      caseFileId,
    );
  }

  async findFileStatusHistory(
    actor: CaseManagementActor,
    caseFileId: number,
    query: CaseFileHistoryQueryDto,
  ): Promise<PaginatedCaseFileStatusHistoryResponseDto> {
    const scope = await this.resolveScope(actor);
    await this.assertCaseFileReadScope(
      this.caseRepository.manager,
      scope,
      caseFileId,
    );

    const qb = this.buildCaseFileStatusHistoryQuery().andWhere(
      'history.case_file_id = :caseFileId',
      { caseFileId },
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

    this.applyDateFilters(qb, query, 'history.created_at');

    const { page, limit } = this.normalizePagination(query);
    const result = await this.paginate(
      qb,
      page,
      limit,
      'history.created_at',
      'history.id',
    );

    return toPaginatedCaseFileStatusHistoryResponse(
      result.items,
      result.pagination,
    );
  }

  async findFileOwnershipHistory(
    actor: CaseManagementActor,
    caseFileId: number,
  ): Promise<Array<{
    id: number;
    from_section_id: number;
    from_section_name: string;
    to_section_id: number;
    to_section_name: string;
    actor_id: number;
    actor_name: string;
    reason: string;
    created_at: Date;
  }>> {
    const scope = await this.resolveScope(actor);
    await this.assertCaseFileReadScope(this.caseRepository.manager, scope, caseFileId);

    return this.caseRepository.manager
      .getRepository(CaseFileOwnershipHistory)
      .createQueryBuilder('history')
      .innerJoin('history.fromSection', 'fromSection')
      .innerJoin('history.toSection', 'toSection')
      .innerJoin('history.actor', 'actor')
      .select([
        'history.id AS id',
        'history.from_section_id AS from_section_id',
        'fromSection.name AS from_section_name',
        'history.to_section_id AS to_section_id',
        'toSection.name AS to_section_name',
        'history.actor_id AS actor_id',
        'actor.fullName AS actor_name',
        'history.reason AS reason',
        'history.created_at AS created_at',
      ])
      .where('history.case_file_id = :caseFileId', { caseFileId })
      .orderBy('history.created_at', 'DESC')
      .addOrderBy('history.id', 'DESC')
      .getRawMany();
  }

  async findFileDueDateHistory(
    actor: CaseManagementActor,
    caseFileId: number,
    query: CaseFileDueDateHistoryQueryDto,
  ): Promise<PaginatedCaseFileDueDateHistoryResponseDto> {
    const scope = await this.resolveScope(actor);
    await this.assertCaseFileReadScope(
      this.caseRepository.manager,
      scope,
      caseFileId,
    );

    const qb = this.buildCaseFileDueDateHistoryQuery().andWhere(
      'history.case_file_id = :caseFileId',
      { caseFileId },
    );

    if (query.changed_by !== undefined) {
      qb.andWhere('history.changed_by = :filterChangedBy', {
        filterChangedBy: query.changed_by,
      });
    }

    this.applyDateFilters(qb, query, 'history.changed_at');

    const { page, limit } = this.normalizePagination(query);
    const result = await this.paginate(
      qb,
      page,
      limit,
      'history.changed_at',
      'history.id',
    );

    return toPaginatedCaseFileDueDateHistoryResponse(
      result.items,
      result.pagination,
    );
  }

  // ---------------------------------------------------------------------------
  // Case mutations
  // ---------------------------------------------------------------------------

  async create(
    input: CreateCaseInput,
    actor: CaseManagementActor,
  ): Promise<CaseResponseDto> {
    this.assertText(input.title, 'title', 2, 255);
    this.assertDescription(input.description);
    this.validateNotes(input.notes);
    return this.dataSource.transaction(async (manager) => {
      const scope = await this.resolveScope(actor, manager);
      this.assertRoutineMutationRole(scope);
      this.assertCanCreateCases(scope);

      const now = new Date();
      const numbering = await this.numberingService.nextCaseNumber(now);

      const target = await this.resolveCaseTarget(
        manager,
        scope,
        input.departmentId,
        input.sectionId,
        input.assigneeId,
      );

      await this.caseTypesService.assertActiveForAssignment(
        input.caseTypeId,
        target.departmentId,
        manager,
      );

      const caseRecord = manager.create(Case, {
        case_number: numbering.case_number,
        numbering_year: numbering.numbering_year,
        sequence_no: numbering.sequence_no,
        case_type_id: input.caseTypeId,
        title: input.title.trim(),
        description: this.normalizeDescription(input.description),
        status: CaseStatus.OPEN,
        department_id: target.departmentId,
        section_id: target.sectionId,
        created_by: scope.user.id,
        assigned_to_id: target.assigneeId,
        assigned_by_id: target.assigneeId ? scope.user.id : null,
        assigned_at: target.assigneeId ? now : null,
        opened_at: now,
        closed_at: null,
        reopened_at: null,
      });

      const saved = await manager.save(Case, caseRecord);

      await this.recordCaseStatusChange(
        manager,
        saved.id,
        null,
        CaseStatus.OPEN,
        scope.user.id,
        'SYSTEM_INITIAL_STATUS',
        input.notes,
      );

      if (target.assigneeId) {
        await this.recordCaseAssignmentChange(
          manager,
          saved.id,
          null,
          null,
          null,
          target.assigneeId,
          target.departmentId,
          target.sectionId,
          scope.user.id,
          'Case created with an assignee.',
          input.notes,
        );
      }

      if (input.caseTypeId !== undefined) {
        await this.auditService.createCritical(
          {
            user_id: scope.user.id,
            action: 'CASE_TYPE_CHANGED',
            entity_type: CASE_AUDIT_ENTITY,
            entity_id: saved.id,
            description: 'Case type assigned at creation.',
            old_values: { case_type_id: null },
            new_values: { case_type_id: saved.case_type_id },
          },
          manager,
        );
      }

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: 'CASE_CREATED',
          entity_type: CASE_AUDIT_ENTITY,
          entity_id: saved.id,
          description: 'Case created.',
          old_values: null,
          new_values: this.caseSnapshot(saved),
        },
        manager,
      );

      return this.loadCaseDetail(manager, scope, saved.id);
    });
  }

  async update(
    caseId: number,
    input: UpdateCaseInput,
    actor: CaseManagementActor,
  ): Promise<CaseResponseDto> {
    this.validateNotes(input.notes);
    this.validateNotes(input.dueDateNotes);
    this.assertDescription(input.description);

    if (
      input.title === undefined &&
      input.description === undefined &&
      input.priority === undefined &&
      input.caseTypeId === undefined &&
      input.dueDate === undefined &&
      input.dueDateNotes === undefined
    ) {
      throw new BadRequestException('At least one Case field is required.');
    }

    if (input.title !== undefined) {
      this.assertText(input.title, 'title', 2, 255);
    }

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.resolveScope(actor, manager);
      this.assertRoutineMutationRole(scope);
      this.assertCanEditCases(scope);

      const caseRecord = await this.getCaseForMutation(manager, caseId);
      this.assertCaseWriteScope(caseRecord, scope);
      this.assertCaseMutable(caseRecord);

      const oldValues = this.caseSnapshot(caseRecord);
      const oldCaseTypeId = caseRecord.case_type_id ?? null;
      const oldDueDate = caseRecord.due_date;
      const oldDueDateNotes = this.normalizeNotes(caseRecord.due_date_notes);

      if (input.title !== undefined) {
        caseRecord.title = input.title.trim();
      }
      if (input.description !== undefined) {
        caseRecord.description = this.normalizeDescription(input.description);
      }
      if (input.priority !== undefined) {
        caseRecord.priority = input.priority;
      }

      if (input.caseTypeId !== undefined) {
        await this.caseTypesService.assertActiveForAssignment(
          input.caseTypeId,
          caseRecord.department_id,
          manager,
        );
        caseRecord.case_type_id = input.caseTypeId;
      }

      let newDueDate = oldDueDate;
      if (input.dueDate !== undefined) {
        newDueDate = input.dueDate === null ? null : this.parseUtcDateTime(input.dueDate, 'due_date');
        caseRecord.due_date = newDueDate;
        if (newDueDate === null && input.dueDateNotes === undefined) caseRecord.due_date_notes = null;
      }
      if (input.dueDateNotes !== undefined) caseRecord.due_date_notes = this.normalizeNotes(input.dueDateNotes);

      const saved = await manager.save(Case, caseRecord);

      const savedDueDate = saved.due_date ?? null;
      const savedDueDateNotes = this.normalizeNotes(saved.due_date_notes);
      const dueDateChanged = !this.sameDate(oldDueDate, savedDueDate);
      const dueDateNotesChanged = savedDueDateNotes !== oldDueDateNotes;
      if (dueDateChanged || dueDateNotesChanged) {
        await this.recordCaseDueDateChange(manager, saved.id, oldDueDate, savedDueDate, scope.user.id, 'Case due date updated.', savedDueDateNotes ?? undefined);
      }
      if (dueDateChanged) {
        await this.auditService.createCritical({
          user_id: scope.user.id,
          action: 'CASE_DUE_DATE_CHANGED',
          entity_type: CASE_AUDIT_ENTITY,
          entity_id: saved.id,
          description: 'Case due date changed.',
          old_values: { due_date: oldDueDate ?? null },
          new_values: { due_date: savedDueDate },
        }, manager);
      }

      if (Number(oldCaseTypeId ?? 0) !== Number(saved.case_type_id ?? 0)) {
        await this.auditService.createCritical(
          {
            user_id: scope.user.id,
            action: 'CASE_TYPE_CHANGED',
            entity_type: CASE_AUDIT_ENTITY,
            entity_id: saved.id,
            description: `Case type changed from ${oldCaseTypeId ?? 'none'} to ${
              saved.case_type_id ?? 'none'
            }.`,
            old_values: { case_type_id: oldCaseTypeId },
            new_values: { case_type_id: saved.case_type_id ?? null },
          },
          manager,
        );
      }

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: 'CASE_UPDATED',
          entity_type: CASE_AUDIT_ENTITY,
          entity_id: saved.id,
          description: 'Case details updated.',
          old_values: oldValues,
          new_values: this.caseSnapshot(saved),
        },
        manager,
      );

      return this.loadCaseDetail(manager, scope, saved.id);
    });
  }

  async assign(
    input: AssignCaseInput,
    actor: CaseManagementActor,
  ): Promise<CaseResponseDto> {
    this.validateReason(input.reason, 'An assignment reason is required.');
    this.validateNotes(input.notes);

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.resolveScope(actor, manager);
      this.assertRoutineMutationRole(scope);
      this.assertCanManageCases(scope);

      const caseRecord = await this.getCaseForMutation(manager, input.caseId);
      this.assertCaseDepartmentWriteScope(caseRecord, scope);
      this.assertCaseMutable(caseRecord);

      const departmentChanged =
        input.departmentId !== undefined &&
        Number(input.departmentId) !== Number(caseRecord.department_id);
      const effectiveSectionId =
        input.sectionId ??
        (departmentChanged ? undefined : (caseRecord.section_id ?? undefined));

      const target = await this.resolveCaseTarget(
        manager,
        scope,
        input.departmentId ?? caseRecord.department_id,
        effectiveSectionId,
        input.assigneeId,
      );

      if (
        Number(target.assigneeId) === Number(caseRecord.assigned_to_id) &&
        Number(target.departmentId) === Number(caseRecord.department_id) &&
        Number(target.sectionId ?? 0) === Number(caseRecord.section_id ?? 0)
      ) {
        throw new BadRequestException(
          'The Case is already assigned to this User, Department, and Section.',
        );
      }

      const oldValues = this.caseSnapshot(caseRecord);
      const oldAssigneeId = caseRecord.assigned_to_id;
      const oldDepartmentId = caseRecord.department_id;
      const oldSectionId = caseRecord.section_id;

      caseRecord.assigned_to_id = target.assigneeId;
      caseRecord.assigned_by_id = scope.user.id;
      caseRecord.assigned_at = new Date();
      caseRecord.department_id = target.departmentId;
      caseRecord.section_id = target.sectionId;
      // case_type_id is intentionally preserved when the Department changes.
      if (departmentChanged && caseRecord.case_type_id) {
        await this.caseTypesService.assertActiveForAssignment(
          caseRecord.case_type_id,
          target.departmentId,
          manager,
        );
      }

      const saved = await manager.save(Case, caseRecord);

      await this.recordCaseAssignmentChange(
        manager,
        saved.id,
        oldAssigneeId,
        oldDepartmentId,
        oldSectionId,
        target.assigneeId,
        target.departmentId,
        target.sectionId,
        scope.user.id,
        input.reason,
        input.notes,
      );

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: 'CASE_ASSIGNED',
          entity_type: CASE_AUDIT_ENTITY,
          entity_id: saved.id,
          description: 'Case assignment changed.',
          old_values: oldValues,
          new_values: this.caseSnapshot(saved),
        },
        manager,
      );

      return this.loadCaseDetail(manager, scope, saved.id);
    });
  }

  async unassign(
    input: UnassignCaseInput,
    actor: CaseManagementActor,
  ): Promise<CaseResponseDto> {
    this.validateReason(input.reason, 'An unassignment reason is required.');
    this.validateNotes(input.notes);

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.resolveScope(actor, manager);
      this.assertRoutineMutationRole(scope);
      this.assertCanManageCases(scope);

      const caseRecord = await this.getCaseForMutation(manager, input.caseId);
      this.assertCaseWriteScope(caseRecord, scope);
      this.assertCaseMutable(caseRecord);

      if (caseRecord.assigned_to_id === null) {
        throw new BadRequestException('The Case has no active Assignee.');
      }

      const oldValues = this.caseSnapshot(caseRecord);
      const oldAssigneeId = caseRecord.assigned_to_id;

      caseRecord.assigned_to_id = null;
      caseRecord.assigned_by_id = scope.user.id;
      caseRecord.assigned_at = new Date();

      const saved = await manager.save(Case, caseRecord);

      await this.recordCaseAssignmentChange(
        manager,
        saved.id,
        oldAssigneeId,
        saved.department_id,
        saved.section_id,
        null,
        saved.department_id,
        saved.section_id,
        scope.user.id,
        input.reason,
        input.notes,
      );

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: 'CASE_UNASSIGNED',
          entity_type: CASE_AUDIT_ENTITY,
          entity_id: saved.id,
          description: 'Case assignment ended.',
          old_values: oldValues,
          new_values: this.caseSnapshot(saved),
        },
        manager,
      );

      return this.loadCaseDetail(manager, scope, saved.id);
    });
  }

  async createCancellationRequest(
    caseId: number,
    reason: string,
    actor: CaseManagementActor,
  ): Promise<CaseCancellationRequest> {
    this.validateReason(reason, 'A cancellation reason is required.');
    return this.dataSource.transaction(async (manager) => {
      const scope = await this.resolveScope(actor, manager);
      if (scope.roleCode !== STAFF) {
        throw new ForbiddenException('Only Staff may submit a Case cancellation request.');
      }
      const caseRecord = await this.getCaseForMutation(manager, caseId);
      this.assertCaseWriteScope(caseRecord, scope);
      this.assertCaseMutable(caseRecord);
      const requests = manager.getRepository(CaseCancellationRequest);
      const pending = await requests.findOne({
        where: { case_id: caseId, status: 'pending' },
        lock: { mode: 'pessimistic_write' },
      });
      if (pending) {
        throw new ConflictException('A pending cancellation request already exists for this Case.');
      }
      const request = requests.create({
        case_id: caseId,
        department_id: caseRecord.department_id,
        section_id: caseRecord.section_id,
        requested_by: scope.user.id,
        reason: reason.trim(),
        status: 'pending',
      });
      const saved = await requests.save(request);
      if (caseRecord.section_id) {
        const officers = await manager.query(
          'SELECT usa.user_id FROM user_section_assignments usa INNER JOIN users u ON u.id = usa.user_id INNER JOIN roles r ON r.id = u.role_id WHERE usa.section_id = ? AND usa.end_date IS NULL AND usa.is_responsible_officer = 1 AND u.is_active = 1 AND r.code = ?',
          [caseRecord.section_id, OFFICER],
        );
        const notified = new Set<number>();
        for (const officer of officers) {
          const officerId = Number(officer.user_id);
          if (!officerId || officerId === Number(scope.user.id) || notified.has(officerId)) continue;
          notified.add(officerId);
          await manager.save(Notification, manager.create(Notification, {
            user_id: officerId,
            event_type: 'case_cancellation_requested',
            title: 'Case cancellation request',
            message: `A Staff member requested cancellation of Case ${caseRecord.case_number}.`,
            target_path: `/cases/${caseId}`,
            is_read: false,
            read_at: null,
          }));
        }
      }
      await this.auditService.createCritical({
        user_id: scope.user.id,
        action: 'CASE_CANCELLATION_REQUESTED',
        entity_type: CASE_AUDIT_ENTITY,
        entity_id: caseId,
        description: 'A Case cancellation request was submitted.',
        new_values: { request_id: saved.id, reason: saved.reason },
      }, manager);
      return saved;
    });
  }

  async listCancellationRequests(actor: CaseManagementActor): Promise<CaseCancellationRequest[]> {
    const scope = await this.resolveScope(actor);
    if (scope.roleCode !== OFFICER || !scope.sectionId) {
      throw new ForbiddenException('Only the responsible Section Officer may review cancellation requests.');
    }
    const result = await this.caseStatusHistoryRepository.manager
      .getRepository(CaseCancellationRequest)
      .createQueryBuilder('request')
      .innerJoin(Case, 'caseRecord', 'caseRecord.id = request.case_id')
      .addSelect('caseRecord.case_number', 'case_number')
      .addSelect('caseRecord.title', 'case_title')
      .where('request.section_id = :sectionId', { sectionId: scope.sectionId })
      .andWhere('request.status = :status', { status: 'pending' })
      .orderBy('request.created_at', 'ASC')
      .getRawAndEntities();
    return result.entities.map((request, index) => ({
      ...request,
      case_number: result.raw[index]?.case_number ?? '',
      case_title: result.raw[index]?.case_title ?? '',
    }));
  }

  async reviewCancellationRequest(
    requestId: number,
    decision: 'approved' | 'rejected',
    decisionReason: string,
    actor: CaseManagementActor,
  ): Promise<CaseCancellationRequest> {
    this.validateReason(decisionReason, 'A decision reason is required.');
    return this.dataSource.transaction(async (manager) => {
      const scope = await this.resolveScope(actor, manager);
      if (scope.roleCode !== OFFICER || !scope.sectionId) {
        throw new ForbiddenException('Only the responsible Section Officer may review cancellation requests.');
      }
      const requests = manager.getRepository(CaseCancellationRequest);
      const request = await requests.createQueryBuilder('request')
        .setLock('pessimistic_write')
        .where('request.id = :requestId', { requestId })
        .getOne();
      if (!request) throw new NotFoundException('Cancellation request not found.');
      if (request.status !== 'pending') throw new ConflictException('This cancellation request has already been decided.');
      if (Number(request.section_id) !== Number(scope.sectionId)) {
        throw new ForbiddenException('This request belongs to another Section.');
      }
      const caseRecord = await this.getCaseForMutation(manager, request.case_id);
      if (Number(caseRecord.section_id ?? 0) !== Number(request.section_id ?? 0)) {
        throw new ConflictException('The Case Section changed after this cancellation request was submitted.');
      }
      if (caseRecord.status === CaseStatus.CANCELLED) {
        throw new ConflictException('This Case is already cancelled.');
      }
      if (decision === 'approved') {
        const allowed = CASE_TRANSITIONS[caseRecord.status] ?? [];
        if (!allowed.includes(CaseStatus.CANCELLED)) {
          throw new BadRequestException('This Case cannot be cancelled from its current status.');
        }
        const oldStatus = caseRecord.status;
        const oldValues = this.caseSnapshot(caseRecord);
        caseRecord.status = CaseStatus.CANCELLED;
        const savedCase = await manager.save(Case, caseRecord);
        await this.recordCaseStatusChange(
          manager, savedCase.id, oldStatus, CaseStatus.CANCELLED,
          scope.user.id, request.reason, decisionReason.trim(),
        );
        await this.auditService.createCritical({
          user_id: scope.user.id,
          action: 'CASE_STATUS_CHANGED',
          entity_type: CASE_AUDIT_ENTITY,
          entity_id: savedCase.id,
          description: 'Case cancellation approved and applied.',
          old_values: oldValues,
          new_values: this.caseSnapshot(savedCase),
        }, manager);
      }
      request.status = decision;
      request.reviewed_by = scope.user.id;
      request.reviewed_at = new Date();
      request.decision_reason = decisionReason.trim();
      const saved = await requests.save(request);
      await manager.save(Notification, manager.create(Notification, {
        user_id: request.requested_by,
        event_type: decision === 'approved' ? 'case_cancellation_approved' : 'case_cancellation_rejected',
        title: decision === 'approved' ? 'Case cancellation approved' : 'Case cancellation rejected',
        message: `Your cancellation request for Case ${caseRecord.case_number} was ${decision}. ${decisionReason.trim()}`,
        target_path: `/cases/${caseRecord.id}`,
        is_read: false,
        read_at: null,
      }));
      await this.auditService.createCritical({
        user_id: scope.user.id,
        action: decision === 'approved' ? 'CASE_CANCELLATION_APPROVED' : 'CASE_CANCELLATION_REJECTED',
        entity_type: CASE_AUDIT_ENTITY,
        entity_id: request.case_id,
        description: `Case cancellation request ${decision}.`,
        new_values: { request_id: request.id, decision_reason: request.decision_reason },
      }, manager);
      return saved;
    });
  }

  async changeStatus(
    input: ChangeCaseStatusInput,
    actor: CaseManagementActor,
  ): Promise<CaseResponseDto> {
    this.validateReason(input.reason, 'A status change reason is required.');
    this.validateNotes(input.notes);
    if (input.status === CaseStatus.CANCELLED) {
      throw new ForbiddenException('Cases must be cancelled through an approved cancellation request.');
    }

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.resolveScope(actor, manager);
      this.assertRoutineMutationRole(scope);
      this.assertCanManageCases(scope);

      const caseRecord = await this.getCaseForMutation(manager, input.caseId);
      this.assertCaseWriteScope(caseRecord, scope);

      if (caseRecord.status === input.status) {
        throw new BadRequestException(
          `The Case is already ${caseRecord.status}.`,
        );
      }

      const allowed = CASE_TRANSITIONS[caseRecord.status] ?? [];
      if (!allowed.includes(input.status)) {
        throw new BadRequestException(
          `Cannot change Case status from ${caseRecord.status} to ${input.status}.`,
        );
      }

      const oldStatus = caseRecord.status;
      const oldValues = this.caseSnapshot(caseRecord);
      const now = new Date();

      caseRecord.status = input.status;

      if (input.status === CaseStatus.CLOSED) {
        caseRecord.closed_at = now;
      } else if (input.status === CaseStatus.REOPENED) {
        caseRecord.closed_at = null;
        caseRecord.reopened_at = now;
      }

      const saved = await manager.save(Case, caseRecord);

      await this.recordCaseStatusChange(
        manager,
        saved.id,
        oldStatus,
        input.status,
        scope.user.id,
        input.reason,
        input.notes,
      );

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: 'CASE_STATUS_CHANGED',
          entity_type: CASE_AUDIT_ENTITY,
          entity_id: saved.id,
          description: `Case status changed from ${oldStatus} to ${input.status}.`,
          old_values: oldValues,
          new_values: this.caseSnapshot(saved),
        },
        manager,
      );

      return this.loadCaseDetail(manager, scope, saved.id);
    });
  }

  // ---------------------------------------------------------------------------
  // Case file mutations
  // ---------------------------------------------------------------------------

  async createCaseFile(
    input: CreateCaseFileInput,
    actor: CaseManagementActor,
  ): Promise<CaseFileResponseDto> {
    this.assertText(input.fileName, 'file_name', 1, 255);
    this.assertDescription(input.description);
    this.validateNotes(input.notes);
    this.validateNotes(input.dueDateNotes);

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.resolveScope(actor, manager);
      this.assertRoutineMutationRole(scope);
      if (scope.sectionId === null) {
        throw new ForbiddenException(
          'An active Section assignment is required to create a Case File.',
        );
      }

      const caseRecord = await this.getCaseForMutation(manager, input.caseId);
      this.assertCaseWriteScope(caseRecord, scope);
      // A Case is a permanent parent. Closed Cases still accept Case Files;
      // Cancelled Cases do not. assertCaseMutable would also block Closed,
      // so only the Cancelled-specific guard is applied here.
      this.assertCaseAcceptsCaseFileChanges(caseRecord);

      const numbering = await this.numberingService.nextCaseFileNumber(
        caseRecord.numbering_year,
        caseRecord.sequence_no,
      );
      const dueDate = this.parseUtcDateTime(input.dueDate, 'due_date');
      // H2: only NEW Case Files receive a generated canonical number. The
      // caller's legacy `file_reference` is deliberately ignored here, and no
      // update path in this service rewrites file_number/file_reference.
      // Historical (official) values copied by the Step 10 backfill remain
      // untouched; the forward numbering migration only reports anomalies.
      const caseFile = manager.create(CaseFile, {
        case_id: caseRecord.id,
        // Case Files are Section-owned; the Case itself remains Department-wide.
        // The actor's active Section is resolved from the authenticated scope,
        // never accepted from a client-supplied ownership field.
        responsible_section_id: scope.sectionId,
        file_reference: numbering.file_number,
        sequence_no: numbering.sequence_no,
        file_number: numbering.file_number,
        file_name: input.fileName.trim(),
        description: this.normalizeDescription(input.description),
        priority: input.priority ?? CasePriority.MEDIUM,
        due_date: dueDate,
        due_date_notes: this.normalizeNotes(input.dueDateNotes),
        status: CaseFileStatus.DRAFT,
        created_by: scope.user.id,
        updated_by: scope.user.id,
        archived_by: null,
        archived_at: null,
      });

      const saved = await manager.save(CaseFile, caseFile);

      await this.recordCaseFileStatusChange(
        manager,
        saved.id,
        null,
        CaseFileStatus.DRAFT,
        scope.user.id,
        'SYSTEM_INITIAL_STATUS',
        input.notes,
      );

      // F15: only a real initial due date creates a due-date event.
      // A null-to-null history/audit entry is not a meaningful change.
      if (dueDate !== null) {
        await this.recordCaseFileDueDateChange(
          manager,
          saved.id,
          null,
          dueDate,
          scope.user.id,
          'Case File created.',
          saved.due_date_notes ?? undefined,
        );

        await this.auditService.createCritical(
          {
            user_id: scope.user.id,
            action: 'CASE_FILE_DUE_DATE_CHANGED',
            entity_type: CASE_FILE_AUDIT_ENTITY,
            entity_id: saved.id,
            description: 'Case File due date set at creation.',
            old_values: { due_date: null },
            new_values: { due_date: dueDate },
          },
          manager,
        );
      }

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: 'CASE_FILE_CREATED',
          entity_type: CASE_FILE_AUDIT_ENTITY,
          entity_id: saved.id,
          description: 'Case file added.',
          old_values: null,
          new_values: this.caseFileSnapshot(saved),
        },
        manager,
      );

      return this.loadCaseFileDetail(manager, scope, saved.id);
    });
  }

  async findCaseFileTransferTargets(
    caseFileId: number,
    actor: CaseManagementActor,
  ): Promise<Array<{ id: number; name: string; code: string }>> {
    const scope = await this.resolveScope(actor);
    if (scope.roleCode !== OFFICER || scope.sectionId === null || scope.departmentId === null) {
      throw new ForbiddenException('Only an Officer with an active Section assignment may transfer Case File ownership.');
    }
    const caseFile = await this.getCaseFileById(this.caseRepository.manager, caseFileId);
    if (Number(caseFile.responsible_section_id) !== Number(scope.sectionId)) {
      throw new ForbiddenException('Only the current Responsible Section Officer may transfer this Case File.');
    }
    const caseRecord = await this.getCaseById(this.caseRepository.manager, caseFile.case_id);
    if (Number(caseRecord.department_id) !== Number(scope.departmentId)) {
      throw new ForbiddenException('The Case File is outside your Department scope.');
    }
    return this.caseRepository.manager.getRepository(Section)
      .createQueryBuilder('section')
      .select(['section.id AS id', 'section.name AS name', 'section.code AS code'])
      .where('section.department_id = :departmentId', { departmentId: scope.departmentId })
      .andWhere('section.is_active = :active', { active: true })
      .andWhere('section.id != :currentSectionId', { currentSectionId: scope.sectionId })
      .orderBy('section.name', 'ASC')
      .getRawMany();
  }

  async transferCaseFileOwnership(
    caseFileId: number,
    targetSectionId: number,
    reason: string,
    actor: CaseManagementActor,
  ): Promise<CaseFileResponseDto> {
    this.validateReason(reason, 'A Case File transfer reason is required.');

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.resolveScope(actor, manager);
      const { caseRecord, caseFile } = await this.lockCaseFileMutationTargets(
        manager,
        caseFileId,
      );
      this.assertCaseFileTransferPermission(scope, caseRecord, caseFile);
      if (Number(caseFile.responsible_section_id) === Number(targetSectionId)) {
        throw new BadRequestException('The target Section is already responsible for this Case File.');
      }

      const targetSection = await manager.getRepository(Section)
        .createQueryBuilder('section')
        .setLock('pessimistic_write')
        .where('section.id = :targetSectionId', { targetSectionId })
        .andWhere('section.department_id = :departmentId', { departmentId: caseRecord.department_id })
        .andWhere('section.is_active = :active', { active: true })
        .getOne();
      if (!targetSection) {
        throw new BadRequestException('The target Section must be active and belong to the same Department.');
      }

      // Lock every linked Document before changing the authoritative Case File
      // owner. The Case File row is locked first, matching the parent-first
      // mutation lock order used elsewhere in this service.
      const documents = await manager.getRepository(Document)
        .createQueryBuilder('document')
        .setLock('pessimistic_write')
        .where('document.case_file_id = :caseFileId', { caseFileId })
        .getMany();

      const fromSectionId = caseFile.responsible_section_id;
      caseFile.responsible_section_id = targetSection.id;
      caseFile.updated_by = scope.user.id;
      await manager.save(CaseFile, caseFile);

      // Keep the legacy denormalized Document.section_id aligned while all
      // authorization decisions use CaseFile.responsible_section_id.
      if (documents.length > 0) {
        await manager.getRepository(Document).update(
          { case_file_id: caseFileId },
          { section_id: targetSection.id },
        );
      }

      await manager.save(CaseFileOwnershipHistory, manager.create(CaseFileOwnershipHistory, {
        case_file_id: caseFileId,
        from_section_id: fromSectionId,
        to_section_id: targetSection.id,
        actor_id: scope.user.id,
        reason: reason.trim(),
      }));

      const sectionOfficers: Array<{ user_id: number }> = await manager.query(
        'SELECT usa.user_id FROM user_section_assignments usa INNER JOIN users u ON u.id = usa.user_id INNER JOIN roles r ON r.id = u.role_id WHERE usa.section_id IN (?, ?) AND usa.end_date IS NULL AND usa.is_responsible_officer = 1 AND u.is_active = 1 AND r.code = ?',
        [fromSectionId, targetSection.id, OFFICER],
      );
      const notifiedUsers = new Set<number>();
      for (const reviewer of sectionOfficers) {
        const userId = Number(reviewer.user_id);
        if (userId === Number(scope.user.id) || notifiedUsers.has(userId)) continue;
        notifiedUsers.add(userId);
        await manager.save(Notification, manager.create(Notification, {
          user_id: userId,
          event_type: 'case_file_ownership_transferred',
          title: 'Case File responsibility transferred',
          message: 'A Case File responsibility transfer affects your Section. Open the Case File ownership history for details.',
          target_path: `/case-files/${caseFileId}?tab=history`,
          is_read: false,
          read_at: null,
        }));
      }

      await this.auditService.createCritical({
        user_id: scope.user.id,
        action: 'CASE_FILE_OWNERSHIP_TRANSFERRED',
        entity_type: CASE_FILE_AUDIT_ENTITY,
        entity_id: caseFileId,
        description: 'Case File and its linked Documents transferred to another Section.',
        old_values: {
          responsible_section_id: fromSectionId,
          document_count: documents.length,
        },
        new_values: {
          responsible_section_id: targetSection.id,
          document_count: documents.length,
          reason: reason.trim(),
        },
      }, manager);

      return this.loadCaseFileDetail(manager, scope, caseFileId);
    });
  }

  async updateCaseFile(
    input: UpdateCaseFileInput,
    actor: CaseManagementActor,
  ): Promise<CaseFileResponseDto> {
    this.validateNotes(input.notes);
    this.validateNotes(input.dueDateNotes);
    this.assertDescription(input.description);

    if (
      input.fileName === undefined &&
      input.description === undefined &&
      input.priority === undefined &&
      input.dueDate === undefined &&
      input.dueDateNotes === undefined
    ) {
      throw new BadRequestException(
        'At least one Case File field is required.',
      );
    }

    if (input.fileName !== undefined) {
      this.assertText(input.fileName, 'file_name', 1, 255);
    }

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.resolveScope(actor, manager);
      this.assertRoutineMutationRole(scope);

      const { caseRecord, caseFile } = await this.lockCaseFileMutationTargets(
        manager,
        input.caseFileId,
      );

      this.assertCaseFileWriteScope(caseRecord, caseFile, scope);
      this.assertCaseAcceptsCaseFileChanges(caseRecord);

      const canManage = CASE_MANAGEMENT_ROLES.includes(scope.roleCode);
      if (!canManage && Number(caseFile.created_by) !== Number(scope.user.id)) {
        throw new ForbiddenException(
          'Only the creator or a Case Manager can update this Case File.',
        );
      }

      if (!CASE_FILE_METADATA_MUTABLE_STATUSES.includes(caseFile.status)) {
        throw new BadRequestException(
          `A ${caseFile.status} Case File cannot be updated.`,
        );
      }

      const oldValues = this.caseFileSnapshot(caseFile);
      const oldDueDate = caseFile.due_date;
      const oldDueDateNotes = this.normalizeNotes(caseFile.due_date_notes);
      if (input.fileName !== undefined) {
        caseFile.file_name = input.fileName.trim();
      }
      if (input.description !== undefined) {
        caseFile.description = this.normalizeDescription(input.description);
      }
      if (input.priority !== undefined) {
        caseFile.priority = input.priority;
      }
      let newDueDate = oldDueDate;
      if (input.dueDate !== undefined) {
        newDueDate =
          input.dueDate === null
            ? null
            : this.parseUtcDateTime(input.dueDate, 'due_date');
        caseFile.due_date = newDueDate;
        if (newDueDate === null && input.dueDateNotes === undefined) {
          caseFile.due_date_notes = null;
        }
      }
      if (input.dueDateNotes !== undefined) {
        caseFile.due_date_notes = this.normalizeNotes(input.dueDateNotes);
      }

      caseFile.updated_by = scope.user.id;

      const saved = await manager.save(CaseFile, caseFile);

      const savedDueDate = saved.due_date ?? null;
      const savedDueDateNotes = this.normalizeNotes(saved.due_date_notes);
      const dueDateChanged = !this.sameDate(oldDueDate, savedDueDate);
      const dueDateNotesChanged = savedDueDateNotes !== oldDueDateNotes;

      // F15: append a history row when either the date or its notes changed.
      // History notes mirror the notes persisted on the Case File itself.
      if (dueDateChanged || dueDateNotesChanged) {
        await this.recordCaseFileDueDateChange(
          manager,
          saved.id,
          oldDueDate,
          savedDueDate,
          scope.user.id,
          'Case File due date updated.',
          savedDueDateNotes ?? undefined,
        );
      }

      // Existing critical audit behaviour is unchanged: it remains scoped to
      // an actual due-date value change (notes-only edits do not emit it).
      if (dueDateChanged) {
        await this.auditService.createCritical(
          {
            user_id: scope.user.id,
            action: 'CASE_FILE_DUE_DATE_CHANGED',
            entity_type: CASE_FILE_AUDIT_ENTITY,
            entity_id: saved.id,
            description: 'Case File due date changed.',
            old_values: { due_date: oldDueDate ?? null },
            new_values: { due_date: savedDueDate },
          },
          manager,
        );
      }

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: 'CASE_FILE_UPDATED',
          entity_type: CASE_FILE_AUDIT_ENTITY,
          entity_id: saved.id,
          description: 'Case file metadata updated.',
          old_values: oldValues,
          new_values: this.caseFileSnapshot(saved),
        },
        manager,
      );

      return this.loadCaseFileDetail(manager, scope, saved.id);
    });
  }

  async changeCaseFileStatus(
    input: ChangeCaseFileStatusInput,
    actor: CaseManagementActor,
  ): Promise<CaseFileResponseDto> {
    this.validateReason(input.reason, 'A Case File status reason is required.');
    this.validateNotes(input.notes);

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.resolveScope(actor, manager);
      this.assertRoutineMutationRole(scope);

      const { caseRecord, caseFile } = await this.lockCaseFileMutationTargets(
        manager,
        input.caseFileId,
      );

      this.assertCaseFileWriteScope(caseRecord, caseFile, scope);
      this.assertCaseAcceptsCaseFileChanges(caseRecord);

      if (caseFile.status === input.status) {
        throw new BadRequestException(
          `The Case File is already ${caseFile.status}.`,
        );
      }

      const allowed = CASE_FILE_TRANSITIONS[caseFile.status] ?? [];
      if (!allowed.includes(input.status)) {
        throw new BadRequestException(
          `Cannot change Case File status from ${caseFile.status} to ${input.status}.`,
        );
      }

      this.assertCaseFileStatusPermission(input.status, scope);

      const oldStatus = caseFile.status;
      const oldValues = this.caseFileSnapshot(caseFile);

      caseFile.status = input.status;
      caseFile.updated_by = scope.user.id;

      if (input.status === CaseFileStatus.ARCHIVED) {
        caseFile.archived_by = scope.user.id;
        caseFile.archived_at = new Date();
      } else {
        caseFile.archived_by = null;
        caseFile.archived_at = null;
      }

      const saved = await manager.save(CaseFile, caseFile);

      await this.recordCaseFileStatusChange(
        manager,
        saved.id,
        oldStatus,
        input.status,
        scope.user.id,
        input.reason,
        input.notes,
      );

      const auditAction =
        input.status === CaseFileStatus.ARCHIVED
          ? 'CASE_FILE_ARCHIVED'
          : input.status === CaseFileStatus.ACTIVE
            ? 'CASE_FILE_RESTORED'
            : 'CASE_FILE_STATUS_CHANGED';

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: auditAction,
          entity_type: CASE_FILE_AUDIT_ENTITY,
          entity_id: saved.id,
          description: `Case File status changed from ${oldStatus} to ${input.status}.`,
          old_values: oldValues,
          new_values: this.caseFileSnapshot(saved),
        },
        manager,
      );

      return this.loadCaseFileDetail(manager, scope, saved.id);
    });
  }

  // ---------------------------------------------------------------------------
  // Scope resolution and access control
  // ---------------------------------------------------------------------------

  private async resolveScope(
    actor: CaseManagementActor,
    manager?: EntityManager,
  ): Promise<CaseScope> {
    const entityManager = manager ?? this.caseRepository.manager;
    const user = await this.getActiveUser(entityManager, actor.userId);

    if (user.role?.code !== actor.roleCode) {
      throw new ForbiddenException(
        'The authenticated role does not match the current user record.',
      );
    }

    const roleCode = user.role.code;
    const unrestricted = roleCode === SYSTEM_ADMINISTRATOR;

    if (unrestricted) {
      return {
        user,
        roleCode,
        departmentId: actor.departmentId ?? null,
        sectionId: null,
        unrestricted,
        executiveReadOversight: false,
        mappedDepartmentId: null,
      };
    }

    // Executive Officers provide global read-only oversight. They may have no
    // Department assignment, and their approved access spans Departments.
    // Routine mutations remain blocked by assertRoutineMutationRole in every
    // public write method.
    if (roleCode === EXECUTIVE_OFFICER) {
      return {
        user,
        roleCode,
        departmentId: actor.departmentId ?? null,
        sectionId: null,
        unrestricted: false,
        executiveReadOversight: true,
        mappedDepartmentId: null,
      };
    }

    if (!actor.departmentId) {
      throw new ForbiddenException(
        'Your account has no Department scope for case management.',
      );
    }

    const departmentIds: number[] = [];
    let mappedDepartmentId: number | null = null;
    const activeDepartmentAssignment =
      await this.findActiveDepartmentAssignment(entityManager, user.id);

    if (activeDepartmentAssignment) {
      departmentIds.push(Number(activeDepartmentAssignment.department_id));
    }

    if (roleCode === ASSISTANT_SECRETARY) {
      const activeMapping = await this.findActiveMapping(
        entityManager,
        user.id,
      );

      if (activeMapping) {
        mappedDepartmentId = Number(activeMapping.department_id);
        departmentIds.push(mappedDepartmentId);
      }
    } else if (user.departmentId) {
      departmentIds.push(Number(user.departmentId));
    }

    if (!departmentIds.includes(Number(actor.departmentId))) {
      throw new ForbiddenException(
        'Your active assignment does not match your Department scope.',
      );
    }

    let sectionId: number | null = null;

    if (SECTION_SCOPED_ROLES.includes(roleCode)) {
      const activeSection = await this.findActiveSectionAssignment(
        entityManager,
        user.id,
      );

      if (!activeSection) {
        throw new ForbiddenException(
          'Your account has no active Section assignment for case management.',
        );
      }

      const section = await this.getSectionById(
        entityManager,
        activeSection.section_id,
      );

      if (
        !section.is_active ||
        Number(section.department_id) !== Number(actor.departmentId)
      ) {
        throw new ForbiddenException(
          'Your active Section is outside your Department scope.',
        );
      }

      sectionId = section.id;
    }

    return {
      user,
      roleCode,
      departmentId: Number(actor.departmentId),
      sectionId,
      unrestricted,
      executiveReadOversight: false,
      mappedDepartmentId,
    };
  }

  /** System Administrator and Executive Officer read scope spans Departments. */
  private hasGlobalReadScope(scope: CaseScope): boolean {
    return scope.unrestricted || scope.executiveReadOversight;
  }

  private async applyCaseScopeFilters(
    qb: SelectQueryBuilder<Case>,
    scope: CaseScope,
    filters: CaseQueryDto,
    manager?: EntityManager,
  ): Promise<void> {
    // Cases are Department-owned shared records. Section membership and
    // individual assignment do not limit metadata/read visibility.
    if (!this.hasGlobalReadScope(scope)) {
      qb.andWhere('caseRecord.department_id = :scopeDepartmentId', {
        scopeDepartmentId: scope.departmentId,
      });
    }

    if (filters.department_id !== undefined) {
      if (
        !this.hasGlobalReadScope(scope) &&
        Number(filters.department_id) !== Number(scope.departmentId)
      ) {
        throw new ForbiddenException(
          'The requested Department is outside your permitted scope.',
        );
      }

      await this.getActiveDepartment(
        manager ?? this.caseRepository.manager,
        filters.department_id,
      );
      qb.andWhere('caseRecord.department_id = :filterDepartmentId', {
        filterDepartmentId: filters.department_id,
      });
    }

    if (filters.section_id !== undefined) {
      const section = await this.getActiveSection(
        manager ?? this.caseRepository.manager,
        filters.section_id,
      );

      if (
        !this.hasGlobalReadScope(scope) &&
        Number(section.department_id) !== Number(scope.departmentId)
      ) {
        throw new ForbiddenException(
          'The requested Section is outside your permitted scope.',
        );
      }

      qb.andWhere('caseRecord.section_id = :filterSectionId', {
        filterSectionId: filters.section_id,
      });
    }

    if (filters.assignee_id !== undefined) {
      const assignee = await this.getActiveUser(
        manager ?? this.caseRepository.manager,
        filters.assignee_id,
      );

      if (
        scope.roleCode === STAFF &&
        Number(assignee.id) !== Number(scope.user.id)
      ) {
        throw new ForbiddenException(
          'Staff members may only view Cases assigned to themselves.',
        );
      }

      if (
        !this.hasGlobalReadScope(scope) &&
        Number(assignee.departmentId) !== Number(scope.departmentId)
      ) {
        throw new ForbiddenException(
          'The requested Assignee is outside your permitted scope.',
        );
      }

      qb.andWhere('caseRecord.assigned_to_id = :filterAssigneeId', {
        filterAssigneeId: filters.assignee_id,
      });
    }

    if (filters.created_by !== undefined) {
      const creator = await this.getActiveUser(
        manager ?? this.caseRepository.manager,
        filters.created_by,
      );

      if (
        !this.hasGlobalReadScope(scope) &&
        Number(creator.departmentId) !== Number(scope.departmentId)
      ) {
        throw new ForbiddenException(
          'The requested Creator is outside your permitted scope.',
        );
      }

      qb.andWhere('caseRecord.created_by = :filterCreatorId', {
        filterCreatorId: filters.created_by,
      });
    }

    if (filters.case_number !== undefined) {
      qb.andWhere(
        `LOWER(caseRecord.case_number) LIKE :filterCaseNumber ${LIKE_ESCAPE_CLAUSE}`,
        { filterCaseNumber: buildEscapedLikePattern(filters.case_number) },
      );
    }

    if (filters.title !== undefined) {
      qb.andWhere(
        `LOWER(caseRecord.title) LIKE :filterCaseTitle ${LIKE_ESCAPE_CLAUSE}`,
        { filterCaseTitle: buildEscapedLikePattern(filters.title) },
      );
    }
  }

  private async applyCaseFileScopeFilters(
    qb: SelectQueryBuilder<CaseFile>,
    scope: CaseScope,
    filters: CaseFileQueryDto,
    manager?: EntityManager,
  ): Promise<void> {
    // Case File metadata is shared across the parent Case Department.
    // Document content permissions are enforced separately by DocumentAccess.
    if (!this.hasGlobalReadScope(scope)) {
      qb.andWhere('fileCase.department_id = :scopeDepartmentId', {
        scopeDepartmentId: scope.departmentId,
      });
    }

    if (filters.case_id !== undefined) {
      await this.getCaseById(
        manager ?? this.caseRepository.manager,
        filters.case_id,
      );
      qb.andWhere('file.case_id = :filterCaseId', {
        filterCaseId: filters.case_id,
      });
    }

    if (filters.department_id !== undefined) {
      if (
        !this.hasGlobalReadScope(scope) &&
        Number(filters.department_id) !== Number(scope.departmentId)
      ) {
        throw new ForbiddenException(
          'The requested Department is outside your permitted scope.',
        );
      }

      qb.andWhere('fileCase.department_id = :filterDepartmentId', {
        filterDepartmentId: filters.department_id,
      });
    }

    if (filters.section_id !== undefined) {
      const section = await this.getActiveSection(
        manager ?? this.caseRepository.manager,
        filters.section_id,
      );

      if (
        !this.hasGlobalReadScope(scope) &&
        Number(section.department_id) !== Number(scope.departmentId)
      ) {
        throw new ForbiddenException(
          'The requested Section is outside your permitted scope.',
        );
      }

      qb.andWhere('file.responsible_section_id = :filterSectionId', {
        filterSectionId: filters.section_id,
      });
    }

    if (filters.created_by !== undefined) {
      const creator = await this.getActiveUser(
        manager ?? this.caseRepository.manager,
        filters.created_by,
      );

      if (
        !this.hasGlobalReadScope(scope) &&
        Number(creator.departmentId) !== Number(scope.departmentId)
      ) {
        throw new ForbiddenException(
          'The requested Creator is outside your permitted scope.',
        );
      }

      qb.andWhere('file.created_by = :filterCreatorId', {
        filterCreatorId: filters.created_by,
      });
    }

    if (filters.file_number !== undefined) {
      qb.andWhere(
        `LOWER(file.file_number) LIKE :filterFileNumber ${LIKE_ESCAPE_CLAUSE}`,
        { filterFileNumber: buildEscapedLikePattern(filters.file_number) },
      );
    }

    if (filters.file_name !== undefined) {
      qb.andWhere(
        `LOWER(file.file_name) LIKE :filterFileName ${LIKE_ESCAPE_CLAUSE}`,
        { filterFileName: buildEscapedLikePattern(filters.file_name) },
      );
    }

  }

  private assertCaseWriteScope(caseRecord: Case, scope: CaseScope): void {
    if (scope.unrestricted) {
      return;
    }

    if (Number(caseRecord.department_id) !== Number(scope.departmentId)) {
      throw new ForbiddenException(
        'The Case is outside your Department scope.',
      );
    }

    const assignedToSelf =
      caseRecord.assigned_to_id !== null &&
      Number(caseRecord.assigned_to_id) === Number(scope.user.id);

    if (scope.roleCode === STAFF) {
      if (!assignedToSelf) {
        throw new ForbiddenException(
          'Staff may access only Cases assigned to them.',
        );
      }
      return;
    }

    if (SECTION_SCOPED_ROLES.includes(scope.roleCode)) {
      const inOwnSection =
        caseRecord.section_id !== null &&
        scope.sectionId !== null &&
        Number(caseRecord.section_id) === Number(scope.sectionId);

      if (!assignedToSelf && !inOwnSection) {
        throw new ForbiddenException(
          'The Case is outside your assignment scope.',
        );
      }
    }
  }

  private assertCaseDepartmentWriteScope(
    caseRecord: Case,
    scope: CaseScope,
  ): void {
    if (!scope.unrestricted && Number(caseRecord.department_id) !== Number(scope.departmentId)) {
      throw new ForbiddenException('The Case is outside your Department scope.');
    }
  }

  private assertCaseFileWriteScope(
    caseRecord: Case,
    caseFile: CaseFile,
    scope: CaseScope,
  ): void {
    this.assertCaseDepartmentWriteScope(caseRecord, scope);
    if (
      scope.roleCode === STAFF &&
      Number(caseRecord.assigned_to_id) !== Number(scope.user.id)
    ) {
      throw new ForbiddenException(
        'Staff may access only Cases assigned to them.',
      );
    }
    if (scope.unrestricted || scope.roleCode === ASSISTANT_SECRETARY) {
      return;
    }
    if (SECTION_SCOPED_ROLES.includes(scope.roleCode)) {
      if (
        scope.sectionId === null ||
        caseFile.responsible_section_id === null ||
        Number(caseFile.responsible_section_id) !== Number(scope.sectionId)
      ) {
        throw new ForbiddenException('The Case File is outside your Responsible Section scope.');
      }
    }
  }

  private assertCaseFileTransferPermission(
    scope: CaseScope,
    caseRecord: Case,
    caseFile: CaseFile,
  ): void {
    if (scope.roleCode !== OFFICER) {
      throw new ForbiddenException('Only an Officer may transfer Case File ownership.');
    }
    if (scope.sectionId === null || scope.departmentId === null) {
      throw new ForbiddenException('An active Department and Section assignment is required.');
    }
    if (Number(caseRecord.department_id) !== Number(scope.departmentId)) {
      throw new ForbiddenException('The Case File is outside your Department scope.');
    }
    if (caseFile.responsible_section_id === null) {
      throw new ConflictException('The Case File has no current Responsible Section.');
    }
    if (Number(caseFile.responsible_section_id) !== Number(scope.sectionId)) {
      throw new ForbiddenException('Only the current Responsible Section Officer may transfer this Case File.');
    }
  }

  private assertCanCreateCases(scope: CaseScope): void {
    if (
      scope.roleCode !== ASSISTANT_SECRETARY &&
      scope.roleCode !== OFFICER &&
      scope.roleCode !== STAFF
    ) {
      throw new ForbiddenException('Your role cannot create Cases.');
    }
  }

  private assertCanEditCases(scope: CaseScope): void {
    if (![ASSISTANT_SECRETARY, OFFICER, STAFF].includes(scope.roleCode)) {
      throw new ForbiddenException('Your role cannot edit Cases.');
    }
  }

  private assertCanManageCases(scope: CaseScope): void {
    if (!CASE_MANAGEMENT_ROLES.includes(scope.roleCode)) {
      throw new ForbiddenException(
        'Your role cannot manage Cases or Case File lifecycles.',
      );
    }
  }

  private assertCaseMutable(caseRecord: Case): void {
    if (
      caseRecord.status === CaseStatus.CLOSED ||
      caseRecord.status === CaseStatus.CANCELLED
    ) {
      throw new BadRequestException(
        `A ${caseRecord.status} Case cannot be modified.`,
      );
    }
  }

  /**
   * A Case File belongs to a permanent Case parent. Closed parents remain
   * usable, while Cancelled parents reject Case File creation and mutation.
   */
  private assertCaseAcceptsCaseFileChanges(caseRecord: Case): void {
    if (caseRecord.status === CaseStatus.CANCELLED) {
      throw new BadRequestException(
        `A ${caseRecord.status} Case cannot accept Case File changes.`,
      );
    }
  }

  /** Block system/executive roles from all routine case management mutations. */
  private assertRoutineMutationRole(scope: CaseScope): void {
    if (
      scope.roleCode === SYSTEM_ADMINISTRATOR ||
      scope.roleCode === EXECUTIVE_OFFICER
    ) {
      throw new ForbiddenException(
        'System and Executive roles cannot perform routine Case or Case File mutations.',
      );
    }

    if (!ROUTINE_MUTATION_ROLES.includes(scope.roleCode)) {
      throw new ForbiddenException(
        'Your role cannot perform Case or Case File mutations.',
      );
    }
  }

  private assertCaseFileStatusPermission(
    status: CaseFileStatus,
    scope: CaseScope,
  ): void {
    if (
      CASE_FILE_APPROVAL_STATUSES.includes(status) &&
      !CASE_MANAGEMENT_ROLES.includes(scope.roleCode)
    ) {
      throw new ForbiddenException(
        `Only an Officer or Assistant Secretary may move a Case File to ${status}.`,
      );
    }
  }

  private sameDate(left: Date | null, right: Date | null): boolean {
    if (left === null || right === null) {
      return left === right;
    }

    return left.getTime() === right.getTime();
  }

  private async assertCaseReadScope(
    manager: EntityManager,
    scope: CaseScope,
    caseId: number,
  ): Promise<void> {
    const caseRecord = await this.getCaseById(manager, caseId);
    if (
      !this.hasGlobalReadScope(scope) &&
      Number(caseRecord.department_id) !== Number(scope.departmentId)
    ) {
      throw new ForbiddenException('The Case is outside your Department scope.');
    }
  }

  private async assertCaseFileReadScope(
    manager: EntityManager,
    scope: CaseScope,
    caseFileId: number,
  ): Promise<void> {
    const caseFile = await this.getCaseFileById(manager, caseFileId);
    const caseRecord = await this.getCaseById(manager, caseFile.case_id);
    if (
      !this.hasGlobalReadScope(scope) &&
      Number(caseRecord.department_id) !== Number(scope.departmentId)
    ) {
      throw new ForbiddenException('The Case File is outside your Department scope.');
    }
  }

  // ---------------------------------------------------------------------------
  // Case target validation
  // ---------------------------------------------------------------------------

  private async resolveCaseTarget(
    manager: EntityManager,
    scope: CaseScope,
    departmentIdInput?: number,
    sectionIdInput?: number,
    assigneeIdInput?: number,
  ): Promise<ValidatedCaseTarget> {
    // Staff create a Department-shared Case in their own Section and are
    // automatically assigned to it. Client-supplied scope/assignee values
    // cannot redirect the Case to another user or Section.
    if (scope.roleCode === STAFF) {
      if (scope.departmentId === null || scope.sectionId === null) {
        throw new ForbiddenException(
          'An active Department and Section assignment is required to create a Case.',
        );
      }
      if (
        departmentIdInput !== undefined &&
        Number(departmentIdInput) !== Number(scope.departmentId)
      ) {
        throw new ForbiddenException('Staff may create Cases only in their assigned Department.');
      }
      if (
        sectionIdInput !== undefined &&
        Number(sectionIdInput) !== Number(scope.sectionId)
      ) {
        throw new ForbiddenException('Staff may create Cases only in their assigned Section.');
      }
      if (
        assigneeIdInput !== undefined &&
        Number(assigneeIdInput) !== Number(scope.user.id)
      ) {
        throw new ForbiddenException('Staff-created Cases must remain assigned to the creating Staff member.');
      }
      departmentIdInput = scope.departmentId;
      sectionIdInput = scope.sectionId;
      assigneeIdInput = scope.user.id;
    }

    if (
      scope.roleCode === ASSISTANT_SECRETARY &&
      !scope.mappedDepartmentId
    ) {
      throw new ForbiddenException(
        'No active Assistant Secretary mapping was found for Case assignment.',
      );
    }

    let assigneeDepartmentAssignment: UserDepartmentAssignment | null = null;
    let departmentId: number;

    if (departmentIdInput !== undefined) {
      departmentId = Number(departmentIdInput);
    } else if (assigneeIdInput !== undefined) {
      assigneeDepartmentAssignment = await this.findActiveDepartmentAssignment(
        manager,
        assigneeIdInput,
      );

      if (!assigneeDepartmentAssignment) {
        throw new BadRequestException(
          'A Department is required to create or assign a Case.',
        );
      }

      departmentId = Number(assigneeDepartmentAssignment.department_id);
    } else if (
      scope.roleCode === ASSISTANT_SECRETARY &&
      scope.mappedDepartmentId
    ) {
      departmentId = Number(scope.mappedDepartmentId);
    } else if (scope.departmentId) {
      departmentId = Number(scope.departmentId);
    } else {
      throw new BadRequestException(
        'A Department is required to create or assign a Case.',
      );
    }

    if (scope.roleCode === OFFICER) {
      if (!scope.sectionId) {
        throw new ForbiddenException(
          'Your account has no active Section assignment for Case assignment.',
        );
      }

      if (sectionIdInput === undefined) {
        throw new BadRequestException(
          'A Section is required for Officer Case assignment.',
        );
      }

      if (Number(sectionIdInput) !== Number(scope.sectionId)) {
        throw new ForbiddenException(
          'The target Section is outside your authorized Section.',
        );
      }
    }

    if (scope.roleCode === ASSISTANT_SECRETARY) {
      if (Number(departmentId) !== Number(scope.mappedDepartmentId)) {
        throw new ForbiddenException(
          'The target Department is outside your active Assistant Secretary mapping.',
        );
      }
    } else if (
      !scope.unrestricted &&
      Number(departmentId) !== Number(scope.departmentId)
    ) {
      throw new ForbiddenException(
        'The target Department is outside your permitted scope.',
      );
    }

    const department = await this.getActiveDepartment(manager, departmentId);
    let sectionId: number | null = null;

    if (sectionIdInput !== undefined) {
      const section = await this.getActiveSection(
        manager,
        Number(sectionIdInput),
      );

      if (Number(section.department_id) !== Number(department.id)) {
        throw new BadRequestException(
          'The target Section must belong to the target Department.',
        );
      }

      sectionId = section.id;
    }

    let assigneeId: number | null = null;

    if (assigneeIdInput !== undefined) {
      const assignee = await this.getActiveUser(manager, assigneeIdInput);

      if (assignee.role?.code !== STAFF) {
        throw new ForbiddenException(
          'Only active Staff members may be assigned to a Case.',
        );
      }

      if (sectionId === null) {
        throw new BadRequestException(
          'A Section is required when a Case Assignee is selected.',
        );
      }

      const activeDepartmentAssignment =
        assigneeDepartmentAssignment ??
        (await this.findActiveDepartmentAssignment(manager, assignee.id));

      if (
        !activeDepartmentAssignment ||
        Number(activeDepartmentAssignment.department_id) !==
          Number(department.id)
      ) {
        throw new BadRequestException(
          'The target User has no active assignment to the target Department.',
        );
      }

      const activeSectionAssignment = await this.findActiveSectionAssignment(
        manager,
        assignee.id,
      );

      if (
        !activeSectionAssignment ||
        Number(activeSectionAssignment.section_id) !== Number(sectionId)
      ) {
        throw new BadRequestException(
          'The target User has no active assignment to the target Section.',
        );
      }

      assigneeId = assignee.id;
    }

    return {
      assigneeId,
      departmentId: department.id,
      sectionId,
    };
  }

  // ---------------------------------------------------------------------------
  // Query builders and detail loading
  // ---------------------------------------------------------------------------

  private buildCaseQuery(manager?: EntityManager): SelectQueryBuilder<Case> {
    const repository = manager
      ? manager.getRepository(Case)
      : this.caseRepository;

    return repository
      .createQueryBuilder('caseRecord')
      .leftJoin('caseRecord.caseType', 'caseType')
      .addSelect([
        'caseType.id',
        'caseType.code',
        'caseType.name',
        'caseType.is_active',
      ])
      .leftJoin('caseRecord.department', 'department')
      .addSelect(this.safeDepartmentSelect('department'))
      .leftJoin('caseRecord.section', 'section')
      .addSelect(this.safeSectionSelect('section'))
      .leftJoin('caseRecord.creator', 'creator')
      .addSelect(this.safeUserSelect('creator'))
      .leftJoin('creator.role', 'creatorRole')
      .addSelect(['creatorRole.id', 'creatorRole.code'])
      .leftJoin('caseRecord.assignee', 'assignee')
      .addSelect(this.safeUserSelect('assignee'))
      .leftJoin('assignee.role', 'assigneeRole')
      .addSelect(['assigneeRole.id', 'assigneeRole.code'])
      .leftJoin('caseRecord.assigner', 'assigner')
      .addSelect(this.safeUserSelect('assigner'))
      .leftJoin('assigner.role', 'assignerRole')
      .addSelect(['assignerRole.id', 'assignerRole.code']);
  }

  private buildCaseFileQuery(
    manager?: EntityManager,
  ): SelectQueryBuilder<CaseFile> {
    const repository = manager
      ? manager.getRepository(CaseFile)
      : this.caseFileRepository;

    return repository
      .createQueryBuilder('file')
      .leftJoin('file.case', 'fileCase')
      .addSelect([
        'fileCase.id',
        'fileCase.case_number',
        'fileCase.numbering_year',
        'fileCase.sequence_no',
        'fileCase.case_type_id',
        'fileCase.title',
        'fileCase.status',
        'fileCase.department_id',
        'fileCase.section_id',
      ])
      .leftJoin('file.responsibleSection', 'responsibleSection')
      .addSelect(this.safeSectionSelect('responsibleSection'))
      .leftJoin('file.creator', 'creator')
      .addSelect(this.safeUserSelect('creator'))
      .leftJoin('creator.role', 'creatorRole')
      .addSelect(['creatorRole.id', 'creatorRole.code'])
      .leftJoin('file.updater', 'updater')
      .addSelect(this.safeUserSelect('updater'))
      .leftJoin('updater.role', 'updaterRole')
      .addSelect(['updaterRole.id', 'updaterRole.code'])
      .leftJoin('file.archiver', 'archiver')
      .addSelect(this.safeUserSelect('archiver'))
      .leftJoin('archiver.role', 'archiverRole')
      .addSelect(['archiverRole.id', 'archiverRole.code']);
  }

  private buildCaseStatusHistoryQuery(
    manager?: EntityManager,
  ): SelectQueryBuilder<CaseStatusHistory> {
    const repository = manager
      ? manager.getRepository(CaseStatusHistory)
      : this.caseStatusHistoryRepository;

    return repository
      .createQueryBuilder('history')
      .leftJoin('history.actor', 'actor')
      .addSelect(this.safeUserSelect('actor'))
      .leftJoin('actor.role', 'actorRole')
      .addSelect(['actorRole.id', 'actorRole.code']);
  }

  private buildCaseAssignmentHistoryQuery(
    manager?: EntityManager,
  ): SelectQueryBuilder<CaseAssignmentHistory> {
    const repository = manager
      ? manager.getRepository(CaseAssignmentHistory)
      : this.caseAssignmentHistoryRepository;

    return repository
      .createQueryBuilder('history')
      .leftJoin('history.actor', 'actor')
      .addSelect(this.safeUserSelect('actor'))
      .leftJoin('actor.role', 'actorRole')
      .addSelect(['actorRole.id', 'actorRole.code'])
      .leftJoin('history.fromAssignee', 'fromAssignee')
      .addSelect(this.safeUserSelect('fromAssignee'))
      .leftJoin('fromAssignee.role', 'fromAssigneeRole')
      .addSelect(['fromAssigneeRole.id', 'fromAssigneeRole.code'])
      .leftJoin('history.toAssignee', 'toAssignee')
      .addSelect(this.safeUserSelect('toAssignee'))
      .leftJoin('toAssignee.role', 'toAssigneeRole')
      .addSelect(['toAssigneeRole.id', 'toAssigneeRole.code'])
      .leftJoin('history.fromDepartment', 'fromDepartment')
      .addSelect(this.safeDepartmentSelect('fromDepartment'))
      .leftJoin('history.toDepartment', 'toDepartment')
      .addSelect(this.safeDepartmentSelect('toDepartment'))
      .leftJoin('history.fromSection', 'fromSection')
      .addSelect(this.safeSectionSelect('fromSection'))
      .leftJoin('history.toSection', 'toSection')
      .addSelect(this.safeSectionSelect('toSection'));
  }

  private buildCaseFileStatusHistoryQuery(
    manager?: EntityManager,
  ): SelectQueryBuilder<CaseFileStatusHistory> {
    const repository = manager
      ? manager.getRepository(CaseFileStatusHistory)
      : this.caseFileStatusHistoryRepository;

    return repository
      .createQueryBuilder('history')
      .leftJoin('history.actor', 'actor')
      .addSelect(this.safeUserSelect('actor'))
      .leftJoin('actor.role', 'actorRole')
      .addSelect(['actorRole.id', 'actorRole.code']);
  }

  private buildCaseDueDateHistoryQuery(
    manager?: EntityManager,
  ): SelectQueryBuilder<CaseDueDateHistory> {
    const repository = manager
      ? manager.getRepository(CaseDueDateHistory)
      : this.caseDueDateHistoryRepository;

    return repository
      .createQueryBuilder('history')
      .leftJoin('history.changer', 'changer')
      .addSelect(this.safeUserSelect('changer'))
      .leftJoin('changer.role', 'changerRole')
      .addSelect(['changerRole.id', 'changerRole.code']);
  }

  private buildCaseFileDueDateHistoryQuery(
    manager?: EntityManager,
  ): SelectQueryBuilder<CaseFileDueDateHistory> {
    const repository = manager
      ? manager.getRepository(CaseFileDueDateHistory)
      : this.caseFileDueDateHistoryRepository;

    return repository
      .createQueryBuilder('history')
      .leftJoin('history.changer', 'changer')
      .addSelect(this.safeUserSelect('changer'))
      .leftJoin('changer.role', 'changerRole')
      .addSelect(['changerRole.id', 'changerRole.code']);
  }

  private safeUserSelect(alias: string): string[] {
    return [
      `${alias}.id`,
      `${alias}.username`,
      `${alias}.fullName`,
      `${alias}.email`,
      `${alias}.departmentId`,
    ];
  }

  private safeDepartmentSelect(alias: string): string[] {
    return [
      `${alias}.id`,
      `${alias}.name`,
      `${alias}.code`,
      `${alias}.unitType`,
      `${alias}.isActive`,
    ];
  }

  private safeSectionSelect(alias: string): string[] {
    return [
      `${alias}.id`,
      `${alias}.department_id`,
      `${alias}.name`,
      `${alias}.code`,
      `${alias}.is_active`,
    ];
  }

  private async loadCaseDetail(
    manager: EntityManager,
    scope: CaseScope,
    caseId: number,
  ): Promise<CaseResponseDto> {
    const qb = this.buildCaseQuery(manager).andWhere(
      'caseRecord.id = :caseId',
      {
        caseId,
      },
    );

    await this.applyCaseScopeFilters(qb, scope, {}, manager);

    const caseRecord = await qb.getOne();
    if (!caseRecord) {
      throw new NotFoundException('Case not found.');
    }

    const statusHistory = await manager
      .getRepository(CaseStatusHistory)
      .createQueryBuilder('history')
      .leftJoin('history.actor', 'actor')
      .addSelect(this.safeUserSelect('actor'))
      .leftJoin('actor.role', 'actorRole')
      .addSelect(['actorRole.id', 'actorRole.code'])
      .where('history.case_id = :caseId', { caseId })
      .orderBy('history.created_at', 'ASC')
      .addOrderBy('history.id', 'ASC')
      .getMany();

    const assignmentHistory = await manager
      .getRepository(CaseAssignmentHistory)
      .createQueryBuilder('history')
      .leftJoin('history.actor', 'actor')
      .addSelect(this.safeUserSelect('actor'))
      .leftJoin('actor.role', 'actorRole')
      .addSelect(['actorRole.id', 'actorRole.code'])
      .leftJoin('history.fromAssignee', 'fromAssignee')
      .addSelect(this.safeUserSelect('fromAssignee'))
      .leftJoin('fromAssignee.role', 'fromAssigneeRole')
      .addSelect(['fromAssigneeRole.id', 'fromAssigneeRole.code'])
      .leftJoin('history.toAssignee', 'toAssignee')
      .addSelect(this.safeUserSelect('toAssignee'))
      .leftJoin('toAssignee.role', 'toAssigneeRole')
      .addSelect(['toAssigneeRole.id', 'toAssigneeRole.code'])
      .leftJoin('history.fromDepartment', 'fromDepartment')
      .addSelect(this.safeDepartmentSelect('fromDepartment'))
      .leftJoin('history.toDepartment', 'toDepartment')
      .addSelect(this.safeDepartmentSelect('toDepartment'))
      .leftJoin('history.fromSection', 'fromSection')
      .addSelect(this.safeSectionSelect('fromSection'))
      .leftJoin('history.toSection', 'toSection')
      .addSelect(this.safeSectionSelect('toSection'))
      .where('history.case_id = :caseId', { caseId })
      .orderBy('history.created_at', 'ASC')
      .addOrderBy('history.id', 'ASC')
      .getMany();

    return toCaseResponse(caseRecord, statusHistory, assignmentHistory);
  }

  private async loadCaseFileDetail(
    manager: EntityManager,
    scope: CaseScope,
    caseFileId: number,
  ): Promise<CaseFileResponseDto> {
    const qb = this.buildCaseFileQuery(manager).andWhere('file.id = :fileId', {
      fileId: caseFileId,
    });

    await this.applyCaseFileScopeFilters(qb, scope, {}, manager);

    const caseFile = await qb.getOne();
    if (!caseFile) {
      throw new NotFoundException('Case File not found.');
    }

    const statusHistory = await manager
      .getRepository(CaseFileStatusHistory)
      .createQueryBuilder('history')
      .leftJoin('history.actor', 'actor')
      .addSelect(this.safeUserSelect('actor'))
      .leftJoin('actor.role', 'actorRole')
      .addSelect(['actorRole.id', 'actorRole.code'])
      .where('history.case_file_id = :caseFileId', { caseFileId })
      .orderBy('history.created_at', 'ASC')
      .addOrderBy('history.id', 'ASC')
      .getMany();

    return toCaseFileResponse(caseFile, statusHistory);
  }

  // ---------------------------------------------------------------------------
  // Domain filters and pagination
  // ---------------------------------------------------------------------------

  private applyCaseDomainFilters(
    qb: SelectQueryBuilder<Case>,
    query: CaseQueryDto,
  ): void {
    if (query.status !== undefined) {
      qb.andWhere('caseRecord.status = :filterStatus', {
        filterStatus: query.status,
      });
    }

    if (query.case_type_id !== undefined) {
      qb.andWhere('caseRecord.case_type_id = :filterCaseTypeId', {
        filterCaseTypeId: query.case_type_id,
      });
    }

    if (query.numbering_year !== undefined) {
      qb.andWhere('caseRecord.numbering_year = :filterCaseNumberingYear', {
        filterCaseNumberingYear: query.numbering_year,
      });
    }

    if (query.sequence_no !== undefined) {
      qb.andWhere('caseRecord.sequence_no = :filterCaseSequenceNo', {
        filterCaseSequenceNo: query.sequence_no,
      });
    }
  }

  private applyCaseFileDomainFilters(
    qb: SelectQueryBuilder<CaseFile>,
    query: CaseFileQueryDto,
  ): void {
    if (query.status !== undefined) {
      qb.andWhere('file.status = :filterStatus', {
        filterStatus: query.status,
      });
    }

    if (query.priority !== undefined) {
      qb.andWhere('file.priority = :filterPriority', {
        filterPriority: query.priority,
      });
    }
  }

  private async paginate(
    qb: SelectQueryBuilder<any>,
    page: number,
    limit: number,
    orderColumn: string,
    idColumn: string,
  ): Promise<PaginatedResult<any>> {
    qb.orderBy(orderColumn, 'DESC')
      .addOrderBy(idColumn, 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    const totalPages = Math.ceil(total / limit);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }

  // ---------------------------------------------------------------------------
  // History recording and audit snapshots
  // ---------------------------------------------------------------------------

  private async recordCaseStatusChange(
    manager: EntityManager,
    caseId: number,
    fromStatus: CaseStatus | null,
    toStatus: CaseStatus,
    actorId: number,
    reason?: string,
    notes?: string,
  ): Promise<void> {
    const history = manager.create(CaseStatusHistory, {
      case_id: caseId,
      from_status: fromStatus,
      to_status: toStatus,
      actor_id: actorId,
      reason: reason ? reason.trim() : null,
      notes: this.normalizeNotes(notes),
    });

    await manager.save(CaseStatusHistory, history);
  }

  private async recordCaseAssignmentChange(
    manager: EntityManager,
    caseId: number,
    fromAssigneeId: number | null,
    fromDepartmentId: number | null,
    fromSectionId: number | null,
    toAssigneeId: number | null,
    toDepartmentId: number,
    toSectionId: number | null,
    actorId: number,
    reason: string,
    notes?: string,
  ): Promise<void> {
    const history = manager.create(CaseAssignmentHistory, {
      case_id: caseId,
      from_assignee_id: fromAssigneeId,
      to_assignee_id: toAssigneeId,
      from_department_id: fromDepartmentId,
      to_department_id: toDepartmentId,
      from_section_id: fromSectionId,
      to_section_id: toSectionId,
      actor_id: actorId,
      reason: reason.trim(),
      notes: this.normalizeNotes(notes),
    });

    await manager.save(CaseAssignmentHistory, history);
  }

  private async recordCaseFileStatusChange(
    manager: EntityManager,
    caseFileId: number,
    fromStatus: CaseFileStatus | null,
    toStatus: CaseFileStatus,
    actorId: number,
    reason?: string,
    notes?: string,
  ): Promise<void> {
    const history = manager.create(CaseFileStatusHistory, {
      case_file_id: caseFileId,
      from_status: fromStatus,
      to_status: toStatus,
      actor_id: actorId,
      reason: reason ? reason.trim() : null,
      notes: this.normalizeNotes(notes),
    });

    await manager.save(CaseFileStatusHistory, history);
  }

  /**
   * F15: append-only. Always create a new history entity; never update or
   * delete an existing row. The caller supplies the exact notes value that was
   * persisted on the parent Case's due_date_notes column.
   */
  private async recordCaseDueDateChange(
    manager: EntityManager,
    caseId: number,
    oldDueDate: Date | null,
    newDueDate: Date | null,
    actorId: number,
    reason?: string,
    notes?: string,
  ): Promise<void> {
    const history = manager.create(CaseDueDateHistory, {
      case_id: caseId,
      old_due_date: oldDueDate,
      new_due_date: newDueDate,
      changed_by: actorId,
      reason: reason ? reason.trim() : null,
      notes: this.normalizeNotes(notes),
    });

    await manager.save(CaseDueDateHistory, history);
  }

  /**
   * F15: append-only. Always create a new history entity; never update or
   * delete an existing row. The caller supplies the exact notes value that was
   * persisted on the parent Case File's due_date_notes column.
   */
  private async recordCaseFileDueDateChange(
    manager: EntityManager,
    caseFileId: number,
    oldDueDate: Date | null,
    newDueDate: Date | null,
    actorId: number,
    reason?: string,
    notes?: string,
  ): Promise<void> {
    const history = manager.create(CaseFileDueDateHistory, {
      case_file_id: caseFileId,
      old_due_date: oldDueDate,
      new_due_date: newDueDate,
      changed_by: actorId,
      reason: reason ? reason.trim() : null,
      notes: this.normalizeNotes(notes),
    });

    await manager.save(CaseFileDueDateHistory, history);
  }

  private caseSnapshot(value: Case): Record<string, any> {
    return {
      case_id: value.id,
      case_number: value.case_number,
      numbering_year: value.numbering_year,
      sequence_no: value.sequence_no,
      case_type_id: value.case_type_id ?? null,
      title: value.title,
      description: value.description ?? null,
      status: value.status,
      department_id: value.department_id,
      section_id: value.section_id ?? null,
      created_by: value.created_by,
      assigned_to_id: value.assigned_to_id ?? null,
      assigned_by_id: value.assigned_by_id ?? null,
      assigned_at: value.assigned_at ?? null,
      opened_at: value.opened_at,
      closed_at: value.closed_at ?? null,
      reopened_at: value.reopened_at ?? null,
    };
  }

  /** H2: read-only audit projection; it never regenerates legacy numbers. */
  private caseFileSnapshot(value: CaseFile): Record<string, any> {
    return {
      case_file_id: value.id,
      case_id: value.case_id,
      responsible_section_id: value.responsible_section_id ?? null,
      file_reference: value.file_reference,
      sequence_no: value.sequence_no,
      file_number: value.file_number,
      file_name: value.file_name,
      description: value.description ?? null,
      priority: value.priority,
      due_date: value.due_date ?? null,
      status: value.status,
      created_by: value.created_by,
      updated_by: value.updated_by ?? null,
      archived_by: value.archived_by ?? null,
      archived_at: value.archived_at ?? null,
    };
  }

  // ---------------------------------------------------------------------------
  // Loaders and uniqueness guards
  // ---------------------------------------------------------------------------

  private async getActiveUser(
    manager: EntityManager,
    userId: number,
  ): Promise<User> {
    const user = await manager
      .getRepository(User)
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.role', 'role')
      .where('user.id = :userId', { userId })
      .andWhere('user.isActive = :active', { active: true })
      .getOne();

    if (!user) {
      throw new NotFoundException('Active user not found.');
    }

    return user;
  }

  private async getActiveDepartment(
    manager: EntityManager,
    departmentId: number,
  ): Promise<Department> {
    const department = await manager
      .getRepository(Department)
      .createQueryBuilder('department')
      .where('department.id = :departmentId', { departmentId })
      .andWhere('department.isActive = :active', { active: true })
      .getOne();

    if (!department) {
      throw new NotFoundException('Active Department not found.');
    }

    return department;
  }

  private async getActiveSection(
    manager: EntityManager,
    sectionId: number,
  ): Promise<Section> {
    const section = await manager
      .getRepository(Section)
      .createQueryBuilder('section')
      .where('section.id = :sectionId', { sectionId })
      .andWhere('section.is_active = :active', { active: true })
      .getOne();

    if (!section) {
      throw new NotFoundException('Active Section not found.');
    }

    return section;
  }

  private async getSectionById(
    manager: EntityManager,
    sectionId: number,
  ): Promise<Section> {
    const section = await manager.getRepository(Section).findOne({
      where: { id: sectionId },
    });

    if (!section) {
      throw new NotFoundException('Section not found.');
    }

    return section;
  }

  private async findActiveDepartmentAssignment(
    manager: EntityManager,
    userId: number,
  ): Promise<UserDepartmentAssignment | null> {
    const rows = await manager
      .getRepository(UserDepartmentAssignment)
      .createQueryBuilder('assignment')
      .where('assignment.user_id = :userId', { userId })
      .andWhere('assignment.end_date IS NULL')
      .getMany();

    if (rows.length > 1) {
      throw new ConflictException(
        'Multiple active Department assignments found for this user.',
      );
    }

    return rows[0] ?? null;
  }

  private async findActiveSectionAssignment(
    manager: EntityManager,
    userId: number,
  ): Promise<UserSectionAssignment | null> {
    // Fail closed on ambiguous membership ledgers. Assignment eligibility must
    // never be resolved from an arbitrary row when more than one active row
    // exists for the same user.
    const rows = await manager
      .getRepository(UserSectionAssignment)
      .createQueryBuilder('assignment')
      .where('assignment.user_id = :userId', { userId })
      .andWhere('assignment.end_date IS NULL')
      .getMany();

    if (rows.length > 1) {
      throw new ConflictException(
        'Multiple active Section assignments found for this user.',
      );
    }

    return rows[0] ?? null;
  }

  private async findActiveMapping(
    manager: EntityManager,
    userId: number,
  ): Promise<AssistantSecretaryMapping | null> {
    const rows = await manager
      .getRepository(AssistantSecretaryMapping)
      .createQueryBuilder('mapping')
      .where('mapping.user_id = :userId', { userId })
      .andWhere('mapping.end_date IS NULL')
      .getMany();

    if (rows.length > 1) {
      throw new ConflictException(
        'Multiple active Assistant Secretary mappings found for this user.',
      );
    }

    return rows[0] ?? null;
  }

  private async getCaseById(
    manager: EntityManager,
    caseId: number,
  ): Promise<Case> {
    const caseRecord = await manager.getRepository(Case).findOne({
      where: { id: caseId },
    });

    if (!caseRecord) {
      throw new NotFoundException('Case not found.');
    }

    return caseRecord;
  }

  private async getCaseForMutation(
    manager: EntityManager,
    caseId: number,
  ): Promise<Case> {
    const caseRecord = await manager
      .getRepository(Case)
      .createQueryBuilder('caseRecord')
      .setLock('pessimistic_write')
      .where('caseRecord.id = :caseId', { caseId })
      .getOne();

    if (!caseRecord) {
      throw new NotFoundException('Case not found.');
    }

    return caseRecord;
  }

  private async getCaseFileById(
    manager: EntityManager,
    caseFileId: number,
  ): Promise<CaseFile> {
    const caseFile = await manager.getRepository(CaseFile).findOne({
      where: { id: caseFileId },
    });

    if (!caseFile) {
      throw new NotFoundException('Case File not found.');
    }

    return caseFile;
  }

  private async getCaseFileForMutation(
    manager: EntityManager,
    caseFileId: number,
  ): Promise<CaseFile> {
    const caseFile = await manager
      .getRepository(CaseFile)
      .createQueryBuilder('file')
      .setLock('pessimistic_write')
      .where('file.id = :caseFileId', { caseFileId })
      .getOne();

    if (!caseFile) {
      throw new NotFoundException('Case File not found.');
    }

    return caseFile;
  }

  /**
   * Lock the permanent parent Case before the Case File row, then re-check
   * both inside the same transaction. The unlocked parent lookup is only used
   * to discover the id to lock; all authorization and status checks use the
   * locked rows. Case/Case File creation already takes the same parent-first
   * order, so no path locks the Case File before its parent.
   */
  private async lockCaseFileMutationTargets(
    manager: EntityManager,
    caseFileId: number,
  ): Promise<{ caseRecord: Case; caseFile: CaseFile }> {
    const parentHint = await this.getCaseFileById(manager, caseFileId);
    const caseRecord = await this.getCaseForMutation(
      manager,
      parentHint.case_id,
    );
    const caseFile = await this.getCaseFileForMutation(manager, caseFileId);

    if (Number(caseFile.case_id) !== Number(caseRecord.id)) {
      throw new ConflictException(
        'The Case File parent changed during this mutation.',
      );
    }

    return { caseRecord, caseFile };
  }

  // ---------------------------------------------------------------------------
  // Validation helpers
  // ---------------------------------------------------------------------------

  private assertText(
    value: string | undefined,
    fieldName: string,
    minLength: number,
    maxLength: number,
  ): void {
    if (typeof value !== 'string' || !value.trim()) {
      throw new BadRequestException(`${fieldName} is required.`);
    }

    const trimmed = value.trim();
    if (trimmed.length < minLength || trimmed.length > maxLength) {
      throw new BadRequestException(
        `${fieldName} must be between ${minLength} and ${maxLength} characters.`,
      );
    }
  }

  private assertDescription(value?: string): void {
    if (value !== undefined && typeof value !== 'string') {
      throw new BadRequestException('description must be a string.');
    }

    if (value && value.trim().length > MAX_DESCRIPTION_LENGTH) {
      throw new BadRequestException(
        `description must not exceed ${MAX_DESCRIPTION_LENGTH} characters.`,
      );
    }
  }

  private normalizeDescription(value?: string): string | null {
    if (!value || !value.trim()) {
      return null;
    }

    return value.trim();
  }

  private validateReason(reason: string, message: string): void {
    if (typeof reason !== 'string' || !reason.trim()) {
      throw new BadRequestException(message);
    }

    if (reason.trim().length > MAX_REASON_LENGTH) {
      throw new BadRequestException(
        `The reason must not exceed ${MAX_REASON_LENGTH} characters.`,
      );
    }
  }

  private validateNotes(notes?: string): void {
    if (notes !== undefined && typeof notes !== 'string') {
      throw new BadRequestException('notes must be a string.');
    }

    if (notes && notes.trim().length > MAX_NOTES_LENGTH) {
      throw new BadRequestException(
        `notes must not exceed ${MAX_NOTES_LENGTH} characters.`,
      );
    }
  }

  private normalizeNotes(notes?: string): string | null {
    if (!notes || !notes.trim()) {
      return null;
    }

    return notes.trim();
  }

  private parseUtcDateTime(
    value: string | undefined,
    fieldName: string,
  ): Date | null {
    if (value === undefined) {
      return null;
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return new Date(
        this.parseUtcDay(value, fieldName).dayStartUtc.replace(' ', 'T') + 'Z',
      );
    }

    const hasTimeZone = /[zZ]$/.test(value) || /[+-]\d{2}:?\d{2}$/.test(value);
    const normalized =
      /^\d{4}-\d{2}-\d{2}[T ]/.test(value) && !hasTimeZone
        ? `${value}Z`
        : value;
    const parsed = new Date(normalized);
    if (Number.isNaN(parsed.getTime())) {
      throw new BadRequestException(`${fieldName} is not a valid date.`);
    }

    return parsed;
  }

  private normalizePagination(query: { page?: number; limit?: number }): {
    page: number;
    limit: number;
  } {
    const page = query.page ?? 1;
    const limit = query.limit ?? DEFAULT_PAGE_SIZE;

    if (!Number.isInteger(page) || page < 1) {
      throw new BadRequestException('page must be a positive integer.');
    }

    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
      throw new BadRequestException(
        `limit must be an integer between 1 and ${MAX_PAGE_SIZE}.`,
      );
    }

    return { page, limit };
  }

  private resolveDateAlias(
    snakeCaseValue: string | undefined,
    camelCaseValue: string | undefined,
    snakeCaseName: string,
    camelCaseName: string,
  ): string | undefined {
    if (
      snakeCaseValue !== undefined &&
      camelCaseValue !== undefined &&
      snakeCaseValue !== camelCaseValue
    ) {
      throw new BadRequestException(
        `Conflicting values provided for ${snakeCaseName} and ${camelCaseName}.`,
      );
    }

    return snakeCaseValue ?? camelCaseValue;
  }

  private applyDateFilters(
    qb: SelectQueryBuilder<any>,
    query: CaseHistoryQueryDto,
    column: string,
  ): void {
    const fromRaw = this.resolveDateAlias(
      query.from_date,
      query.fromDate,
      'from_date',
      'fromDate',
    );
    const toRaw = this.resolveDateAlias(
      query.to_date,
      query.toDate,
      'to_date',
      'toDate',
    );

    const from = fromRaw ? this.parseUtcDay(fromRaw, 'from_date') : null;
    const to = toRaw ? this.parseUtcDay(toRaw, 'to_date') : null;

    if (from && to && from.dayStartUtc > to.dayStartUtc) {
      throw new BadRequestException(
        'from_date must not be later than to_date.',
      );
    }

    if (from) {
      qb.andWhere(`${column} >= :fromUtc`, {
        fromUtc: from.dayStartUtc,
      });
    }

    if (to) {
      qb.andWhere(`${column} < :toUtcExclusive`, {
        toUtcExclusive: to.dayEndExclusiveUtc,
      });
    }
  }

  private parseUtcDay(value: string, fieldName: string): DateRange {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new BadRequestException(`${fieldName} must use YYYY-MM-DD format.`);
    }

    const [year, month, day] = value.split('-').map(Number);
    const timestamp = Date.UTC(year, month - 1, day);
    const parsed = new Date(timestamp);

    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) {
      throw new BadRequestException(
        `${fieldName} is not a valid calendar date.`,
      );
    }

    return {
      dayStartUtc: this.formatUtcDateTime(parsed),
      dayEndExclusiveUtc: this.formatUtcDateTime(
        new Date(timestamp + 24 * 60 * 60 * 1000),
      ),
    };
  }

  private formatUtcDateTime(date: Date): string {
    return date.toISOString().slice(0, 19).replace('T', ' ');
  }
}
