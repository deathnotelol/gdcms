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
} from '../document-access/document-access.service';
import { SecurityClassification } from '../security-classification.enum';
import {
  toPaginatedIncomingLetterResponse,
  toPaginatedIncomingLetterRoutingHistoryResponse,
  toPaginatedIncomingLetterStatusHistoryResponse,
  toIncomingLetterResponse,
} from './incoming-letter.mapper';
import { IncomingLetterStatus } from './incoming-letter.enums';
import { IncomingLetter } from './incoming-letter.entity/incoming-letter.entity';
import { IncomingLetterRoutingHistory } from './incoming-letter.entity/incoming-letter-routing-history.entity/incoming-letter-routing-history.entity';
import { IncomingLetterStatusHistory } from './incoming-letter.entity/incoming-letter-status-history.entity/incoming-letter-status-history.entity';
import { IncomingLetterQueryDto } from './dto/incoming-letter-query.dto/incoming-letter-query.dto';
import { IncomingLetterRoutingHistoryQueryDto } from './dto/incoming-letter-routing-history-query.dto/incoming-letter-routing-history-query.dto';
import { IncomingLetterStatusHistoryQueryDto } from './dto/incoming-letter-status-history-query.dto/incoming-letter-status-history-query.dto';
import {
  IncomingLetterResponseDto,
  PaginatedIncomingLetterResponseDto,
  PaginatedIncomingLetterRoutingHistoryResponseDto,
  PaginatedIncomingLetterStatusHistoryResponseDto,
} from './dto/incoming-letter-response.dto/incoming-letter-response.dto';

const AUDIT_ENTITY_TYPE = 'incoming_letter';
const OFFICER = 'officer';
const STAFF = 'staff';
const SECTION_SCOPED_ROLES = [OFFICER, STAFF];

const LETTER_TRANSITIONS: Record<
  IncomingLetterStatus,
  IncomingLetterStatus[]
> = {
  [IncomingLetterStatus.REGISTERED]: [
    IncomingLetterStatus.ROUTED,
    IncomingLetterStatus.IN_PROGRESS,
    IncomingLetterStatus.CANCELLED,
  ],
  [IncomingLetterStatus.ROUTED]: [
    IncomingLetterStatus.IN_PROGRESS,
    IncomingLetterStatus.RESOLVED,
    IncomingLetterStatus.CANCELLED,
  ],
  [IncomingLetterStatus.IN_PROGRESS]: [
    IncomingLetterStatus.RESOLVED,
    IncomingLetterStatus.CANCELLED,
  ],
  [IncomingLetterStatus.RESOLVED]: [IncomingLetterStatus.CLOSED],
  [IncomingLetterStatus.CLOSED]: [IncomingLetterStatus.REOPENED],
  [IncomingLetterStatus.REOPENED]: [
    IncomingLetterStatus.IN_PROGRESS,
    IncomingLetterStatus.RESOLVED,
    IncomingLetterStatus.CLOSED,
    IncomingLetterStatus.CANCELLED,
  ],
  [IncomingLetterStatus.CANCELLED]: [],
};

interface CreateIncomingLetterInput {
  registryNumber: string;
  referenceNumber?: string;
  sender: string;
  subject: string;
  description?: string;
  receivedDate: string;
  classification: SecurityClassification;
  departmentId?: number;
  sectionId?: number;
  caseId?: number;
  assigneeId?: number;
  notes?: string;
}

interface UpdateIncomingLetterInput {
  letterId: number;
  sender?: string;
  subject?: string;
  description?: string;
  receivedDate?: string;
  classification?: SecurityClassification;
  reason?: string;
  notes?: string;
}

interface RouteIncomingLetterInput {
  letterId: number;
  departmentId?: number;
  sectionId?: number;
  caseId?: number;
  assigneeId?: number;
  reason: string;
  notes?: string;
}

interface ChangeLetterStatusInput {
  letterId: number;
  status: IncomingLetterStatus;
  reason: string;
  notes?: string;
}

interface RoutingTarget {
  departmentId: number;
  sectionId: number | null;
  caseId: number | null;
  assigneeId: number | null;
}

@Injectable()
export class IncomingLettersService {
  constructor(
    @InjectRepository(IncomingLetter)
    private readonly letterRepository: Repository<IncomingLetter>,
    @InjectRepository(IncomingLetterStatusHistory)
    private readonly statusHistoryRepository: Repository<IncomingLetterStatusHistory>,
    @InjectRepository(IncomingLetterRoutingHistory)
    private readonly routingHistoryRepository: Repository<IncomingLetterRoutingHistory>,
    private readonly access: DocumentAccessService,
    private readonly auditService: AuditService,
    private readonly dataSource: DataSource,
  ) {}

  // ---------------------------------------------------------------------------
  // Reads
  // ---------------------------------------------------------------------------

  async findAll(
    actor: Step6Actor,
    query: IncomingLetterQueryDto,
  ): Promise<PaginatedIncomingLetterResponseDto> {
    const scope = await this.access.resolveScope(actor);
    const qb = this.buildLetterQuery();

    await this.access.applyScopeFilters(
      qb,
      scope,
      {
        department_id: query.department_id,
        section_id: query.section_id,
        assignee_id: query.assignee_id,
        created_by: query.created_by,
        classification: query.classification,
      },
      {
        alias: 'letter',
        assigneeColumn: 'assigned_to_id',
        allowExecutiveTopSecretAcrossDepartments: true,
      },
    );

    if (query.status !== undefined) {
      qb.andWhere('letter.status = :filterStatus', {
        filterStatus: query.status,
      });
    }
    if (query.case_id !== undefined) {
      qb.andWhere('letter.case_id = :filterCaseId', {
        filterCaseId: query.case_id,
      });
    }

    this.access.applyDateFilters(qb, query, 'letter.received_at');

    const { page, limit } = this.access.normalizePagination(query);
    const result = await this.access.paginate(
      qb,
      page,
      limit,
      'letter.received_at',
      'letter.id',
    );

    return toPaginatedIncomingLetterResponse(result.items, result.pagination);
  }

  async findOne(
    actor: Step6Actor,
    letterId: number,
  ): Promise<IncomingLetterResponseDto> {
    const scope = await this.access.resolveScope(actor);
    return this.loadDetail(this.letterRepository.manager, scope, letterId);
  }

  async findStatusHistory(
    actor: Step6Actor,
    letterId: number,
    query: IncomingLetterStatusHistoryQueryDto,
  ): Promise<PaginatedIncomingLetterStatusHistoryResponseDto> {
    const scope = await this.access.resolveScope(actor);
    await this.assertLetterReadScope(
      this.letterRepository.manager,
      scope,
      letterId,
    );

    const qb = this.buildStatusHistoryQuery().andWhere(
      'history.letter_id = :letterId',
      { letterId },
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

    return toPaginatedIncomingLetterStatusHistoryResponse(
      result.items,
      result.pagination,
    );
  }

  async findRoutingHistory(
    actor: Step6Actor,
    letterId: number,
    query: IncomingLetterRoutingHistoryQueryDto,
  ): Promise<PaginatedIncomingLetterRoutingHistoryResponseDto> {
    const scope = await this.access.resolveScope(actor);
    await this.assertLetterReadScope(
      this.letterRepository.manager,
      scope,
      letterId,
    );

    const qb = this.buildRoutingHistoryQuery().andWhere(
      'history.letter_id = :letterId',
      { letterId },
    );

    if (query.actor_id !== undefined) {
      qb.andWhere('history.actor_id = :filterActorId', {
        filterActorId: query.actor_id,
      });
    }

    if (query.department_id !== undefined) {
      qb.andWhere('history.to_department_id = :filterDepartmentId', {
        filterDepartmentId: query.department_id,
      });
    }

    if (query.section_id !== undefined) {
      qb.andWhere('history.to_section_id = :filterSectionId', {
        filterSectionId: query.section_id,
      });
    }

    if (query.case_id !== undefined) {
      qb.andWhere('history.to_case_id = :filterCaseId', {
        filterCaseId: query.case_id,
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

    return toPaginatedIncomingLetterRoutingHistoryResponse(
      result.items,
      result.pagination,
    );
  }

  // ---------------------------------------------------------------------------
  // Mutations
  // ---------------------------------------------------------------------------

  async create(
    input: CreateIncomingLetterInput,
    actor: Step6Actor,
  ): Promise<IncomingLetterResponseDto> {
    this.access.assertText(input.registryNumber, 'registry_number', 2, 100);
    if (input.referenceNumber !== undefined) {
      this.access.assertText(
        input.referenceNumber,
        'reference_number',
        2,
        100,
      );
    }
    this.access.assertText(input.sender, 'sender', 2, 255);
    this.access.assertText(input.subject, 'subject', 2, 255);
    this.access.assertDescription(input.description);
    this.access.validateNotes(input.notes);

    const receivedAt = this.access.parseUtcDateTime(
      input.receivedDate,
      'received_date',
    );
    if (!receivedAt) {
      throw new BadRequestException('received_date is required.');
    }

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.access.assertOperational(scope);
      this.assertClassificationWritable(
        scope,
        input.classification,
        input.departmentId ?? this.access.getClassificationDepartmentId(scope),
      );

      await this.ensureRegistryNumberAvailable(
        manager,
        input.registryNumber,
      );
      await this.ensureReferenceNumberAvailable(
        manager,
        input.referenceNumber,
      );

      const target = await this.access.validateRoutingTarget(manager, {
        departmentId: input.departmentId ?? scope.departmentId ?? undefined,
        sectionId: input.sectionId,
        caseId: input.caseId,
        assigneeId: input.assigneeId,
      });
      this.assertTargetInScope(scope, target);
      this.assertClassificationWritable(
        scope,
        input.classification,
        target.departmentId,
      );

      const now = new Date();
      const letter = manager.create(IncomingLetter, {
        registry_number: input.registryNumber.trim(),
        reference_number: input.referenceNumber
          ? input.referenceNumber.trim()
          : null,
        sender: input.sender.trim(),
        subject: input.subject.trim(),
        description: this.access.normalizeDescription(input.description),
        received_at: receivedAt,
        classification: input.classification,
        status: IncomingLetterStatus.REGISTERED,
        department_id: target.departmentId,
        section_id: target.sectionId,
        case_id: target.caseId,
        assigned_to_id: target.assigneeId,
        created_by: scope.user.id,
        last_actor_id: scope.user.id,
        routed_at: null,
        resolved_at: null,
        closed_at: null,
      });

      const saved = await manager.save(IncomingLetter, letter);

      await this.recordStatusChange(
        manager,
        saved.id,
        null,
        IncomingLetterStatus.REGISTERED,
        scope.user.id,
        'Incoming letter registered.',
        input.notes,
      );

      if (target.sectionId || target.caseId || target.assigneeId) {
        await this.recordRoutingChange(
          manager,
          saved.id,
          null,
          null,
          null,
          null,
          target.departmentId,
          target.sectionId,
          target.caseId,
          target.assigneeId,
          scope.user.id,
          'Initial routing set at registration.',
          input.notes,
        );
      }

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: 'INCOMING_LETTER_REGISTERED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: saved.id,
          description: 'Incoming letter registered.',
          old_values: null,
          new_values: this.letterSnapshot(saved),
        },
        manager,
      );

      return this.loadDetail(manager, scope, saved.id);
    });
  }

  async update(
    input: UpdateIncomingLetterInput,
    actor: Step6Actor,
  ): Promise<IncomingLetterResponseDto> {
    this.access.validateNotes(input.notes);

    if (
      input.sender === undefined &&
      input.subject === undefined &&
      input.description === undefined &&
      input.receivedDate === undefined &&
      input.classification === undefined
    ) {
      throw new BadRequestException(
        'At least one Incoming Letter field is required.',
      );
    }

    if (input.sender !== undefined) {
      this.access.assertText(input.sender, 'sender', 2, 255);
    }
    if (input.subject !== undefined) {
      this.access.assertText(input.subject, 'subject', 2, 255);
    }
    this.access.assertDescription(input.description);

    const receivedAt = this.access.parseUtcDateTime(
      input.receivedDate,
      'received_date',
    );

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.access.assertOperational(scope);

      const letter = await this.getLetterForMutation(manager, input.letterId);
      this.access.assertWriteScope(letter, scope);
      this.assertLetterMutable(letter);

      const classificationChanged =
        input.classification !== undefined &&
        input.classification !== letter.classification;

      if (classificationChanged) {
        this.access.validateReason(
          input.reason ?? '',
          'A reason is required when changing classification.',
        );
        this.access.assertViewClassification(
          scope,
          input.classification as SecurityClassification,
          letter.department_id,
        );
      }

      const oldValues = this.letterSnapshot(letter);

      if (input.sender !== undefined) {
        letter.sender = input.sender.trim();
      }
      if (input.subject !== undefined) {
        letter.subject = input.subject.trim();
      }
      if (input.description !== undefined) {
        letter.description = this.access.normalizeDescription(
          input.description,
        );
      }
      if (receivedAt) {
        letter.received_at = receivedAt;
      }
      if (input.classification !== undefined) {
        letter.classification = input.classification;
      }
      letter.last_actor_id = scope.user.id;

      const saved = await manager.save(IncomingLetter, letter);

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: 'INCOMING_LETTER_UPDATED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: saved.id,
          description: 'Incoming letter updated.',
          old_values: oldValues,
          new_values: this.letterSnapshot(saved),
        },
        manager,
      );

      if (classificationChanged) {
        await this.auditService.create(
          {
            user_id: scope.user.id,
            action: 'INCOMING_LETTER_CLASSIFICATION_CHANGED',
            entity_type: AUDIT_ENTITY_TYPE,
            entity_id: saved.id,
            description: `Incoming letter classification changed from ${oldValues.classification} to ${saved.classification}.`,
            old_values: oldValues,
            new_values: this.letterSnapshot(saved),
          },
          manager,
        );
      }

      return this.loadDetail(manager, scope, saved.id);
    });
  }

  async route(
    input: RouteIncomingLetterInput,
    actor: Step6Actor,
  ): Promise<IncomingLetterResponseDto> {
    this.access.validateReason(
      input.reason,
      'A routing reason is required.',
    );
    this.access.validateNotes(input.notes);

    if (
      input.departmentId === undefined &&
      input.sectionId === undefined &&
      input.caseId === undefined &&
      input.assigneeId === undefined
    ) {
      throw new BadRequestException(
        'At least one routing target is required.',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.access.assertOperational(scope);

      const letter = await this.getLetterForMutation(manager, input.letterId);
      this.access.assertWriteScope(letter, scope);
      this.assertLetterMutable(letter);

      const target = await this.access.validateRoutingTarget(manager, {
        departmentId: input.departmentId ?? letter.department_id,
        sectionId: input.sectionId ?? letter.section_id,
        caseId: input.caseId ?? letter.case_id,
        assigneeId: input.assigneeId ?? letter.assigned_to_id,
      });
      this.assertTargetInScope(scope, target);

      const departmentChanged =
        Number(target.departmentId) !== Number(letter.department_id);
      const sectionChanged =
        Number(target.sectionId ?? 0) !== Number(letter.section_id ?? 0);
      const caseChanged =
        Number(target.caseId ?? 0) !== Number(letter.case_id ?? 0);
      const assigneeChanged =
        Number(target.assigneeId ?? 0) !== Number(letter.assigned_to_id ?? 0);

      if (
        !departmentChanged &&
        !sectionChanged &&
        !caseChanged &&
        !assigneeChanged
      ) {
        throw new BadRequestException(
          'The Incoming Letter is already routed to this target.',
        );
      }

      const oldValues = this.letterSnapshot(letter);
      const oldDepartmentId = letter.department_id;
      const oldSectionId = letter.section_id;
      const oldCaseId = letter.case_id;
      const oldAssigneeId = letter.assigned_to_id;
      const oldStatus = letter.status;

      letter.department_id = target.departmentId;
      letter.section_id = target.sectionId;
      letter.case_id = target.caseId;
      letter.assigned_to_id = target.assigneeId;
      letter.last_actor_id = scope.user.id;
      letter.routed_at = new Date();

      if (letter.status === IncomingLetterStatus.REGISTERED) {
        letter.status = IncomingLetterStatus.ROUTED;
      }

      const saved = await manager.save(IncomingLetter, letter);

      if (saved.status !== oldStatus) {
        await this.recordStatusChange(
          manager,
          saved.id,
          oldStatus,
          saved.status,
          scope.user.id,
          'Incoming letter routed.',
          input.notes,
        );
      }

      await this.recordRoutingChange(
        manager,
        saved.id,
        oldDepartmentId,
        oldSectionId,
        oldCaseId,
        oldAssigneeId,
        saved.department_id,
        saved.section_id,
        saved.case_id,
        saved.assigned_to_id,
        scope.user.id,
        input.reason,
        input.notes,
      );

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: 'INCOMING_LETTER_ROUTED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: saved.id,
          description: 'Incoming letter routing changed.',
          old_values: oldValues,
          new_values: this.letterSnapshot(saved),
        },
        manager,
      );

      return this.loadDetail(manager, scope, saved.id);
    });
  }

  async changeStatus(
    input: ChangeLetterStatusInput,
    actor: Step6Actor,
  ): Promise<IncomingLetterResponseDto> {
    this.access.validateReason(
      input.reason,
      'A status change reason is required.',
    );
    this.access.validateNotes(input.notes);

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.access.assertOperational(scope);

      const letter = await this.getLetterForMutation(manager, input.letterId);
      this.access.assertWriteScope(letter, scope);

      if (letter.status === input.status) {
        throw new BadRequestException(
          `The Incoming Letter is already ${letter.status}.`,
        );
      }

      const allowed = LETTER_TRANSITIONS[letter.status] ?? [];
      if (!allowed.includes(input.status)) {
        throw new BadRequestException(
          `Cannot change Incoming Letter status from ${letter.status} to ${input.status}.`,
        );
      }

      const oldValues = this.letterSnapshot(letter);
      const oldStatus = letter.status;
      const now = new Date();

      letter.status = input.status;
      letter.last_actor_id = scope.user.id;

      if (input.status === IncomingLetterStatus.ROUTED && !letter.routed_at) {
        letter.routed_at = now;
      }
      if (input.status === IncomingLetterStatus.RESOLVED) {
        letter.resolved_at = now;
      }
      if (input.status === IncomingLetterStatus.CLOSED) {
        letter.closed_at = now;
      }
      if (
        input.status === IncomingLetterStatus.REOPENED ||
        input.status === IncomingLetterStatus.IN_PROGRESS
      ) {
        letter.closed_at = null;
      }
      if (input.status === IncomingLetterStatus.REOPENED) {
        letter.resolved_at = null;
      }

      const saved = await manager.save(IncomingLetter, letter);

      await this.recordStatusChange(
        manager,
        saved.id,
        oldStatus,
        saved.status,
        scope.user.id,
        input.reason,
        input.notes,
      );

      await this.auditService.create(
        {
          user_id: scope.user.id,
          action: 'INCOMING_LETTER_STATUS_CHANGED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: saved.id,
          description: `Incoming Letter status changed from ${oldStatus} to ${saved.status}.`,
          old_values: oldValues,
          new_values: this.letterSnapshot(saved),
        },
        manager,
      );

      return this.loadDetail(manager, scope, saved.id);
    });
  }

  // ---------------------------------------------------------------------------
  // Scope helpers
  // ---------------------------------------------------------------------------

  private assertClassificationWritable(
    scope: Step6Scope,
    classification: SecurityClassification,
    departmentId: number,
  ): void {
    this.access.assertOperational(scope);
    this.access.assertViewClassification(scope, classification, departmentId);
  }

  private assertTargetInScope(scope: Step6Scope, target: RoutingTarget): void {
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
          'The target Section is outside your active Section scope.',
        );
      }
    }
  }

  private async assertLetterReadScope(
    manager: EntityManager,
    scope: Step6Scope,
    letterId: number,
  ): Promise<void> {
    const letter = await this.getLetterById(manager, letterId);
    this.access.assertReadScope(letter, scope);
  }

  private assertLetterMutable(letter: IncomingLetter): void {
    if (
      letter.status === IncomingLetterStatus.CLOSED ||
      letter.status === IncomingLetterStatus.CANCELLED
    ) {
      throw new BadRequestException(
        `A ${letter.status} Incoming Letter cannot be modified.`,
      );
    }
  }

  // ---------------------------------------------------------------------------
  // Query builders and detail loading
  // ---------------------------------------------------------------------------

  private buildLetterQuery(
    manager?: EntityManager,
  ): SelectQueryBuilder<IncomingLetter> {
    const repository = manager
      ? manager.getRepository(IncomingLetter)
      : this.letterRepository;

    return repository
      .createQueryBuilder('letter')
      .leftJoin('letter.department', 'department')
      .addSelect(this.access.safeDepartmentSelect('department'))
      .leftJoin('letter.section', 'section')
      .addSelect(this.access.safeSectionSelect('section'))
      .leftJoin('letter.case', 'caseRecord')
      .addSelect([
        'caseRecord.id',
        'caseRecord.case_number',
        'caseRecord.title',
        'caseRecord.status',
        'caseRecord.priority',
        'caseRecord.department_id',
        'caseRecord.section_id',
      ])
      .leftJoin('letter.assignee', 'assignee')
      .addSelect(this.access.safeUserSelect('assignee'))
      .leftJoin('assignee.role', 'assigneeRole')
      .addSelect(['assigneeRole.id', 'assigneeRole.code'])
      .leftJoin('letter.creator', 'creator')
      .addSelect(this.access.safeUserSelect('creator'))
      .leftJoin('creator.role', 'creatorRole')
      .addSelect(['creatorRole.id', 'creatorRole.code'])
      .leftJoin('letter.lastActor', 'lastActor')
      .addSelect(this.access.safeUserSelect('lastActor'))
      .leftJoin('lastActor.role', 'lastActorRole')
      .addSelect(['lastActorRole.id', 'lastActorRole.code']);
  }

  private buildStatusHistoryQuery(
    manager?: EntityManager,
  ): SelectQueryBuilder<IncomingLetterStatusHistory> {
    const repository = manager
      ? manager.getRepository(IncomingLetterStatusHistory)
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
  ): SelectQueryBuilder<IncomingLetterRoutingHistory> {
    const repository = manager
      ? manager.getRepository(IncomingLetterRoutingHistory)
      : this.routingHistoryRepository;

    return repository
      .createQueryBuilder('history')
      .leftJoin('history.actor', 'actor')
      .addSelect(this.access.safeUserSelect('actor'))
      .leftJoin('actor.role', 'actorRole')
      .addSelect(['actorRole.id', 'actorRole.code'])
      .leftJoin('history.fromDepartment', 'fromDepartment')
      .addSelect(this.access.safeDepartmentSelect('fromDepartment'))
      .leftJoin('history.toDepartment', 'toDepartment')
      .addSelect(this.access.safeDepartmentSelect('toDepartment'))
      .leftJoin('history.fromSection', 'fromSection')
      .addSelect(this.access.safeSectionSelect('fromSection'))
      .leftJoin('history.toSection', 'toSection')
      .addSelect(this.access.safeSectionSelect('toSection'))
      .leftJoin('history.fromCase', 'fromCase')
      .addSelect([
        'fromCase.id',
        'fromCase.case_number',
        'fromCase.title',
        'fromCase.status',
        'fromCase.priority',
        'fromCase.department_id',
        'fromCase.section_id',
      ])
      .leftJoin('history.toCase', 'toCase')
      .addSelect([
        'toCase.id',
        'toCase.case_number',
        'toCase.title',
        'toCase.status',
        'toCase.priority',
        'toCase.department_id',
        'toCase.section_id',
      ])
      .leftJoin('history.fromAssignee', 'fromAssignee')
      .addSelect(this.access.safeUserSelect('fromAssignee'))
      .leftJoin('fromAssignee.role', 'fromAssigneeRole')
      .addSelect(['fromAssigneeRole.id', 'fromAssigneeRole.code'])
      .leftJoin('history.toAssignee', 'toAssignee')
      .addSelect(this.access.safeUserSelect('toAssignee'))
      .leftJoin('toAssignee.role', 'toAssigneeRole')
      .addSelect(['toAssigneeRole.id', 'toAssigneeRole.code']);
  }

  private async loadDetail(
    manager: EntityManager,
    scope: Step6Scope,
    letterId: number,
  ): Promise<IncomingLetterResponseDto> {
    const qb = this.buildLetterQuery(manager).andWhere(
      'letter.id = :letterId',
      { letterId },
    );

    await this.access.applyScopeFilters(
      qb,
      scope,
      {},
      {
        alias: 'letter',
        assigneeColumn: 'assigned_to_id',
        allowExecutiveTopSecretAcrossDepartments: true,
      },
    );

    const letter = await qb.getOne();
    if (!letter) {
      throw new NotFoundException('Incoming Letter not found.');
    }

    this.access.assertReadScope(letter, scope);

    const statusHistory = await this.buildStatusHistoryQuery(manager)
      .where('history.letter_id = :letterId', { letterId })
      .orderBy('history.created_at', 'ASC')
      .addOrderBy('history.id', 'ASC')
      .getMany();

    const routingHistory = await this.buildRoutingHistoryQuery(manager)
      .where('history.letter_id = :letterId', { letterId })
      .orderBy('history.created_at', 'ASC')
      .addOrderBy('history.id', 'ASC')
      .getMany();

    return toIncomingLetterResponse(letter, statusHistory, routingHistory);
  }

  // ---------------------------------------------------------------------------
  // History recording, loaders, snapshots
  // ---------------------------------------------------------------------------

  private async recordStatusChange(
    manager: EntityManager,
    letterId: number,
    fromStatus: IncomingLetterStatus | null,
    toStatus: IncomingLetterStatus,
    actorId: number,
    reason: string,
    notes?: string,
  ): Promise<void> {
    const history = manager.create(IncomingLetterStatusHistory, {
      letter_id: letterId,
      from_status: fromStatus,
      to_status: toStatus,
      actor_id: actorId,
      reason: reason.trim(),
      notes: this.access.normalizeNotes(notes),
    });

    await manager.save(IncomingLetterStatusHistory, history);
  }

  private async recordRoutingChange(
    manager: EntityManager,
    letterId: number,
    fromDepartmentId: number | null,
    fromSectionId: number | null,
    fromCaseId: number | null,
    fromAssigneeId: number | null,
    toDepartmentId: number,
    toSectionId: number | null,
    toCaseId: number | null,
    toAssigneeId: number | null,
    actorId: number,
    reason: string,
    notes?: string,
  ): Promise<void> {
    const history = manager.create(IncomingLetterRoutingHistory, {
      letter_id: letterId,
      from_department_id: fromDepartmentId,
      to_department_id: toDepartmentId,
      from_section_id: fromSectionId,
      to_section_id: toSectionId,
      from_case_id: fromCaseId,
      to_case_id: toCaseId,
      from_assignee_id: fromAssigneeId,
      to_assignee_id: toAssigneeId,
      actor_id: actorId,
      reason: reason.trim(),
      notes: this.access.normalizeNotes(notes),
    });

    await manager.save(IncomingLetterRoutingHistory, history);
  }

  private letterSnapshot(letter: IncomingLetter): Record<string, any> {
    return {
      letter_id: letter.id,
      registry_number: letter.registry_number,
      reference_number: letter.reference_number ?? null,
      sender: letter.sender,
      subject: letter.subject,
      description: letter.description ?? null,
      received_at: letter.received_at,
      classification: letter.classification,
      status: letter.status,
      department_id: letter.department_id,
      section_id: letter.section_id ?? null,
      case_id: letter.case_id ?? null,
      assigned_to_id: letter.assigned_to_id ?? null,
      created_by: letter.created_by,
      last_actor_id: letter.last_actor_id ?? null,
      routed_at: letter.routed_at ?? null,
      resolved_at: letter.resolved_at ?? null,
      closed_at: letter.closed_at ?? null,
    };
  }

  private async getLetterById(
    manager: EntityManager,
    letterId: number,
  ): Promise<IncomingLetter> {
    const letter = await manager.getRepository(IncomingLetter).findOne({
      where: { id: letterId },
    });

    if (!letter) {
      throw new NotFoundException('Incoming Letter not found.');
    }

    return letter;
  }

  private async getLetterForMutation(
    manager: EntityManager,
    letterId: number,
  ): Promise<IncomingLetter> {
    const letter = await manager
      .getRepository(IncomingLetter)
      .createQueryBuilder('letter')
      .setLock('pessimistic_write')
      .where('letter.id = :letterId', { letterId })
      .getOne();

    if (!letter) {
      throw new NotFoundException('Incoming Letter not found.');
    }

    return letter;
  }

  private async ensureRegistryNumberAvailable(
    manager: EntityManager,
    registryNumber: string,
  ): Promise<void> {
    const existing = await manager
      .getRepository(IncomingLetter)
      .createQueryBuilder('letter')
      .setLock('pessimistic_write')
      .where('letter.registry_number = :registryNumber', {
        registryNumber: registryNumber.trim(),
      })
      .getOne();

    if (existing) {
      throw new ConflictException(
        'An Incoming Letter with this registry_number already exists.',
      );
    }
  }

  private async ensureReferenceNumberAvailable(
    manager: EntityManager,
    referenceNumber?: string,
  ): Promise<void> {
    if (!referenceNumber) {
      return;
    }

    const existing = await manager
      .getRepository(IncomingLetter)
      .createQueryBuilder('letter')
      .setLock('pessimistic_write')
      .where('letter.reference_number = :referenceNumber', {
        referenceNumber: referenceNumber.trim(),
      })
      .getOne();

    if (existing) {
      throw new ConflictException(
        'An Incoming Letter with this reference_number already exists.',
      );
    }
  }
}
