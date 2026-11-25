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

import {
  AssistantSecretaryMapping,
  AssistantSecretaryMappingSource,
} from './assistant-secretary-mapping.entity/assistant-secretary-mapping.entity';
import { assertApprovedRequestApplication } from '../assignment-requests/approved-request-application';
import { resolveAssignmentDateRange } from '../user-section-assignments/assignment-date-range';
import {
  AssignmentRequestAction,
  AssignmentRequestType,
} from '../assignment-requests/assignment-request.enums';
import { User } from '../users/user.entity';
import { Department } from '../departments/department.entity/department.entity';
import { UserDepartmentAssignment } from '../user-department-assignments/user-department-assignment.entity/user-department-assignment.entity';
import { UserSectionAssignment } from '../user-section-assignments/user-section-assignment.entity/user-section-assignment.entity';
import { AuditService } from '../audit/audit.service';
import { MappingHistoryQueryDto } from './dto/mapping-history-query.dto/mapping-history-query.dto';
import { MappingScopeQueryDto } from './dto/mapping-scope-query.dto/mapping-scope-query.dto';
import {
  AssistantSecretaryMappingResponseDto,
  PaginatedMappingResponseDto,
} from './dto/mapping-response.dto/mapping-response.dto';
import {
  toMappingResponse,
  toPaginatedMappingResponse,
} from './assistant-secretary-mapping.mapper';

const SYSTEM_ADMINISTRATOR = 'system_administrator';
const ASSISTANT_SECRETARY = 'assistant_secretary';
const STAFF = 'staff';
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const AUDIT_ENTITY_TYPE = 'assistant_secretary_mapping';

/** Minimal actor context supplied by the authenticated request. */
export interface MappingActor {
  userId: number;
  roleCode: string;
  departmentId: number | null;
}

interface DateRange {
  dayStartUtc: string;
  dayEndExclusiveUtc: string;
}

@Injectable()
export class AssistantSecretaryMappingsService {
  constructor(
    @InjectRepository(AssistantSecretaryMapping)
    private readonly mappingRepository: Repository<AssistantSecretaryMapping>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Step 4 approvals pass their transaction manager so the linked mapping
   * mutation and the request decision commit or roll back together. Existing
   * callers omit it and get the service's own transaction as before.
   */
  private withManager<T>(
    transactionManager: EntityManager | undefined,
    fn: (manager: EntityManager) => Promise<T>,
  ): Promise<T> {
    return transactionManager
      ? fn(transactionManager)
      : this.dataSource.transaction(fn);
  }

  /**
   * Get the authenticated user's own mapping history.
   * Always restricted to req.user.userId; filters cannot widen scope.
   */
  async findMyHistory(
    userId: number,
    query: MappingHistoryQueryDto,
  ): Promise<PaginatedMappingResponseDto> {
    const { page, limit } = this.normalizePagination(query);

    const qb = this.buildHistoryQuery();
    qb.andWhere('mapping.user_id = :userId', { userId });
    this.applyDateFilters(qb, query);

    return this.paginate(qb, page, limit);
  }

  /** Get one mapping history record belonging to the user. */
  async findMyHistoryById(
    userId: number,
    mappingId: number,
  ): Promise<AssistantSecretaryMappingResponseDto> {
    const mapping = await this.buildHistoryQuery()
      .andWhere('mapping.id = :mappingId', { mappingId })
      .andWhere('mapping.user_id = :userId', { userId })
      .getOne();

    if (!mapping) {
      throw new NotFoundException(
        'Assistant Secretary mapping history record not found.',
      );
    }

    return toMappingResponse(mapping);
  }

  /**
   * Department-scoped history for non-self reads.
   * Scope is applied before caller filters and can never be widened.
   */
  async findScoped(
    actor: MappingActor,
    query: MappingScopeQueryDto,
  ): Promise<PaginatedMappingResponseDto> {
    const { page, limit } = this.normalizePagination(query);

    const qb = this.buildHistoryQuery();
    await this.applyScopeFilters(qb, actor, {
      userId: query.user_id,
      departmentId: query.department_id,
    });
    this.applyDateFilters(qb, query);

    return this.paginate(qb, page, limit);
  }

  /** Single mapping record with the same scope enforcement. */
  async findScopedById(
    actor: MappingActor,
    mappingId: number,
    query: MappingScopeQueryDto,
  ): Promise<AssistantSecretaryMappingResponseDto> {
    const qb = this.buildHistoryQuery();
    await this.applyScopeFilters(qb, actor, {
      userId: query.user_id,
      departmentId: query.department_id,
    });

    const mapping = await qb
      .andWhere('mapping.id = :mappingId', { mappingId })
      .getOne();

    if (!mapping) {
      throw new NotFoundException(
        'Assistant Secretary mapping history record not found.',
      );
    }

    return toMappingResponse(mapping);
  }

  /**
   * Map an Assistant Secretary to a Department (initial organizational setup).
   * Restricted to the System Administrator.
   */
  async assign(
    input: {
      userId: number;
      departmentId: number;
      startDate?: Date | string;
      reason: string;
      notes?: string;
      actorUserId: number;
      assignmentRequestId?: number;
    },
    transactionManager?: EntityManager,
  ): Promise<AssistantSecretaryMappingResponseDto> {
    return this.withManager(transactionManager, async (manager) => {
      const { startDate } = resolveAssignmentDateRange(
        input.startDate,
        undefined,
      );
      const actor = await this.getActiveUser(manager, input.actorUserId);

      if (input.assignmentRequestId) {
        await assertApprovedRequestApplication(manager, {
          requestId: input.assignmentRequestId,
          reviewerUserId: input.actorUserId,
          requestType: AssignmentRequestType.ASSISTANT_SECRETARY_MAPPING,
          action: AssignmentRequestAction.ASSIGN,
          userId: input.userId,
          targetDepartmentId: input.departmentId,
        });
      } else if (actor.role?.code !== SYSTEM_ADMINISTRATOR) {
        throw new ForbiddenException(
          'Only the System Administrator can map an Assistant Secretary.',
        );
      }

      const user = await this.getActiveUser(manager, input.userId, true);
      const department = await this.getDepartment(
        manager,
        input.departmentId,
        true,
      );

      this.validateReason(input.reason);
      this.validateNotes(input.notes);
      this.validateEligibleUser(user);

      if (!department.isActive) {
        throw new BadRequestException(
          'The Department must be active before an Assistant Secretary can be mapped.',
        );
      }

      if (input.assignmentRequestId) {
        await this.ensureRequestNotApplied(
          manager,
          input.assignmentRequestId,
        );
      }

      await this.ensureNoActiveMappingForUser(manager, user.id);
      await this.ensureNoActiveMappingForDepartment(manager, department.id);
      await this.validateActiveAssignments(manager, user.id, department.id);

      const mapping = manager.create(AssistantSecretaryMapping, {
        user_id: user.id,
        department_id: department.id,
        start_date: startDate,
        end_date: null,
        mapping_source: input.assignmentRequestId
          ? AssistantSecretaryMappingSource.APPROVED_REQUEST
          : AssistantSecretaryMappingSource.INITIAL_SETUP,
        change_reason: input.reason.trim(),
        notes: this.normalizeNotes(input.notes),
        assignment_request_id: input.assignmentRequestId ?? null,
        assigned_by: actor.id,
      });

      const saved = await manager.save(
        AssistantSecretaryMapping,
        mapping,
      );

      await this.auditService.createCritical(
        {
          user_id: actor.id,
          action: 'ASSISTANT_SECRETARY_MAPPING_CREATED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: Number(saved.id),
          description: 'Assistant Secretary mapped to Department.',
          old_values: {
            user_id: user.id,
            department_id: null,
          },
          new_values: this.mappingSnapshot(saved, department),
        },
        manager,
      );

      const withRelations = await this.loadWithRelations(manager, saved.id);
      return toMappingResponse(withRelations);
    });
  }

  async applyApprovedAssignment(
    input: {
      userId: number;
      departmentId: number;
      reason: string;
      notes?: string;
      actorUserId: number;
      assignmentRequestId: number;
    },
    transactionManager: EntityManager,
  ): Promise<AssistantSecretaryMappingResponseDto> {
    return this.assign(input, transactionManager);
  }

  /**
   * Reassign an Assistant Secretary to another Department.
   *
   * May be called by the approval workflow (Step 4) with an approved request
   * ID, or directly by a System Administrator as an administrative correction.
   */
  async reassign(
    input: {
      userId: number;
      targetDepartmentId: number;
      startDate?: Date | string;
      reason: string;
      notes?: string;
      actorUserId: number;
      assignmentRequestId?: number;
    },
    transactionManager?: EntityManager,
  ): Promise<AssistantSecretaryMappingResponseDto> {
    return this.withManager(transactionManager, async (manager) => {
      const { startDate } = resolveAssignmentDateRange(
        input.startDate,
        undefined,
      );
      const actor = await this.getActiveUser(manager, input.actorUserId);

      if (!input.assignmentRequestId) {
        if (actor.role?.code !== SYSTEM_ADMINISTRATOR) {
          throw new ForbiddenException(
            'Only the System Administrator can reassign an Assistant Secretary.',
          );
        }
      }

      const user = await this.getActiveUser(manager, input.userId, true);
      const targetDepartment = await this.getDepartment(
        manager,
        input.targetDepartmentId,
        true,
      );

      this.validateReason(input.reason);
      this.validateNotes(input.notes);
      this.validateEligibleUser(user);

      if (!targetDepartment.isActive) {
        throw new BadRequestException(
          'The target Department must be active for a reassignment.',
        );
      }

      if (input.assignmentRequestId) {
        await this.ensureRequestNotApplied(
          manager,
          input.assignmentRequestId,
        );
      }

      const currentMapping = await manager
        .getRepository(AssistantSecretaryMapping)
        .createQueryBuilder('mapping')
        .setLock('pessimistic_write')
        .where('mapping.user_id = :userId', { userId: user.id })
        .andWhere('mapping.end_date IS NULL')
        .getOne();

      if (!currentMapping) {
        throw new BadRequestException(
          'The user does not have an active Assistant Secretary mapping.',
        );
      }

      if (input.assignmentRequestId) {
        await assertApprovedRequestApplication(manager, {
          requestId: input.assignmentRequestId,
          reviewerUserId: input.actorUserId,
          requestType: AssignmentRequestType.ASSISTANT_SECRETARY_MAPPING,
          action: AssignmentRequestAction.TRANSFER,
          userId: input.userId,
          targetDepartmentId: input.targetDepartmentId,
          mappingId: Number(currentMapping.id),
        });
      }

      if (
        Number(currentMapping.department_id) ===
        Number(targetDepartment.id)
      ) {
        throw new BadRequestException(
          'The user is already mapped to the target Department.',
        );
      }

      await this.ensureNoActiveMappingForDepartment(
        manager,
        targetDepartment.id,
      );
      await this.validateActiveAssignments(
        manager,
        user.id,
        targetDepartment.id,
      );

      const sourceDepartment = await this.getDepartment(
        manager,
        currentMapping.department_id,
        true,
      );
      const closedAt = new Date();

      // Close the old mapping without modifying its historical fields.
      const closeResult = await manager
        .createQueryBuilder()
        .update(AssistantSecretaryMapping)
        .set({ end_date: closedAt })
        .where('id = :id', { id: currentMapping.id })
        .andWhere('end_date IS NULL')
        .execute();

      if (closeResult.affected !== 1) {
        throw new BadRequestException(
          'The current mapping has already been closed or modified.',
        );
      }

      currentMapping.end_date = closedAt;

      const newMapping = manager.create(AssistantSecretaryMapping, {
        user_id: user.id,
        department_id: targetDepartment.id,
        start_date: startDate,
        end_date: null,
        mapping_source: input.assignmentRequestId
          ? AssistantSecretaryMappingSource.APPROVED_REQUEST
          : AssistantSecretaryMappingSource.ADMINISTRATIVE_CORRECTION,
        change_reason: input.reason.trim(),
        notes: this.normalizeNotes(input.notes),
        assignment_request_id: input.assignmentRequestId ?? null,
        assigned_by: actor.id,
      });

      const saved = await manager.save(
        AssistantSecretaryMapping,
        newMapping,
      );

      await this.auditService.createCritical(
        {
          user_id: actor.id,
          action: 'ASSISTANT_SECRETARY_MAPPING_REASSIGNED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: Number(saved.id),
          description: 'Assistant Secretary mapping reassigned.',
          old_values: this.mappingSnapshot(currentMapping, sourceDepartment),
          new_values: this.mappingSnapshot(saved, targetDepartment),
        },
        manager,
      );

      const withRelations = await this.loadWithRelations(manager, saved.id);
      return toMappingResponse(withRelations);
    });
  }

  async applyApprovedTransfer(
    input: {
      userId: number;
      targetDepartmentId: number;
      reason: string;
      notes?: string;
      actorUserId: number;
      assignmentRequestId: number;
    },
    transactionManager: EntityManager,
  ): Promise<AssistantSecretaryMappingResponseDto> {
    return this.reassign(input, transactionManager);
  }

  async applyApprovedUnassignment(
    input: {
      mappingId: number;
      reason: string;
      notes?: string;
      actorUserId: number;
      assignmentRequestId: number;
    },
    transactionManager: EntityManager,
  ): Promise<AssistantSecretaryMappingResponseDto> {
    return this.endMapping(input, transactionManager);
  }

  /** End (deactivate) an active mapping. */
  async endMapping(
    input: {
      mappingId: number;
      reason: string;
      notes?: string;
      actorUserId: number;
      assignmentRequestId?: number;
    },
    transactionManager?: EntityManager,
  ): Promise<AssistantSecretaryMappingResponseDto> {
    return this.withManager(transactionManager, async (manager) => {
      const actor = await this.getActiveUser(manager, input.actorUserId);

      if (input.assignmentRequestId) {
        await assertApprovedRequestApplication(manager, {
          requestId: input.assignmentRequestId,
          reviewerUserId: input.actorUserId,
          requestType: AssignmentRequestType.ASSISTANT_SECRETARY_MAPPING,
          action: AssignmentRequestAction.UNASSIGN,
          mappingId: input.mappingId,
        });
      } else if (actor.role?.code !== SYSTEM_ADMINISTRATOR) {
        throw new ForbiddenException(
          'Only the System Administrator can end an Assistant Secretary mapping.',
        );
      }

      this.validateReason(input.reason);
      this.validateNotes(input.notes);

      const mapping = await manager
        .getRepository(AssistantSecretaryMapping)
        .createQueryBuilder('mapping')
        .setLock('pessimistic_write')
        .where('mapping.id = :mappingId', { mappingId: input.mappingId })
        .andWhere('mapping.end_date IS NULL')
        .getOne();

      if (!mapping) {
        throw new NotFoundException(
          'Active Assistant Secretary mapping not found.',
        );
      }

      const department = await this.getDepartment(
        manager,
        mapping.department_id,
        true,
      );
      const endedAt = new Date();
      // Capture the pre-change state before mutating the in-memory entity.
      const oldValues = this.mappingSnapshot(mapping, department);

      const closeResult = await manager
        .createQueryBuilder()
        .update(AssistantSecretaryMapping)
        .set({ end_date: endedAt })
        .where('id = :id', { id: mapping.id })
        .andWhere('end_date IS NULL')
        .execute();

      if (closeResult.affected !== 1) {
        throw new BadRequestException(
          'The mapping has already been closed or modified.',
        );
      }

      mapping.end_date = endedAt;

      await this.auditService.createCritical(
        {
          user_id: actor.id,
          action: 'ASSISTANT_SECRETARY_MAPPING_ENDED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: Number(mapping.id),
          description: input.reason.trim(),
          old_values: oldValues,
          new_values: {
            mapping_id: mapping.id,
            user_id: mapping.user_id,
            department_id: mapping.department_id,
            end_date: endedAt,
            is_active: false,
            reason: input.reason.trim(),
            notes: this.normalizeNotes(input.notes),
            assigned_by: actor.id,
            assignment_request_id: input.assignmentRequestId ?? null,
          },
        },
        manager,
      );

      const withRelations = await this.loadWithRelations(
        manager,
        mapping.id,
      );
      return toMappingResponse(withRelations);
    });
  }

  /**
   * Build a history query that loads only safe user columns for every
   * related user (mapped user and actor) plus their role code.
   */
  private buildHistoryQuery(
    manager?: EntityManager,
  ): SelectQueryBuilder<AssistantSecretaryMapping> {
    const repository = manager
      ? manager.getRepository(AssistantSecretaryMapping)
      : this.mappingRepository;

    return repository
      .createQueryBuilder('mapping')
      .leftJoinAndSelect('mapping.department', 'department')
      .leftJoin('mapping.assigner', 'assigner')
      .addSelect([
        'assigner.id',
        'assigner.username',
        'assigner.fullName',
        'assigner.email',
        'assigner.departmentId',
      ])
      .leftJoin('assigner.role', 'assignerRole')
      .addSelect(['assignerRole.id', 'assignerRole.code'])
      .leftJoin('mapping.user', 'mappedUser')
      .addSelect([
        'mappedUser.id',
        'mappedUser.username',
        'mappedUser.fullName',
        'mappedUser.email',
        'mappedUser.departmentId',
      ])
      .leftJoin('mappedUser.role', 'mappedUserRole')
      .addSelect(['mappedUserRole.id', 'mappedUserRole.code']);
  }

  private async loadWithRelations(
    manager: EntityManager,
    id: number,
  ): Promise<AssistantSecretaryMapping> {
    const mapping = await this.buildHistoryQuery(manager)
      .andWhere('mapping.id = :id', { id })
      .getOne();

    if (!mapping) {
      throw new NotFoundException('Assistant Secretary mapping not found.');
    }

    return mapping;
  }

  private async paginate(
    qb: SelectQueryBuilder<AssistantSecretaryMapping>,
    page: number,
    limit: number,
  ): Promise<PaginatedMappingResponseDto> {
    qb.orderBy('mapping.start_date', 'DESC')
      .addOrderBy('mapping.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    const totalPages = Math.ceil(total / limit);

    return toPaginatedMappingResponse(items, {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    });
  }

  private normalizePagination(query: {
    page?: number;
    limit?: number;
  }): { page: number; limit: number } {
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

  /** Parse a YYYY-MM-DD UTC calendar day into exclusive UTC boundaries. */
  private parseUtcDay(value: string, fieldName: string): DateRange {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new BadRequestException(
        `${fieldName} must use YYYY-MM-DD format.`,
      );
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
    // DATETIME columns are compared with UTC wall-clock literals.
    return date.toISOString().slice(0, 19).replace('T', ' ');
  }

  private applyDateFilters(
    qb: SelectQueryBuilder<AssistantSecretaryMapping>,
    query: MappingHistoryQueryDto,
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
      qb.andWhere('mapping.start_date >= :fromUtc', {
        fromUtc: from.dayStartUtc,
      });
    }

    if (to) {
      qb.andWhere('mapping.start_date < :toUtcExclusive', {
        toUtcExclusive: to.dayEndExclusiveUtc,
      });
    }
  }

  private async applyScopeFilters(
    qb: SelectQueryBuilder<AssistantSecretaryMapping>,
    actor: MappingActor,
    filters: {
      userId?: number;
      departmentId?: number;
    },
  ): Promise<void> {
    const unrestricted = actor.roleCode === SYSTEM_ADMINISTRATOR;

    if (!unrestricted && !actor.departmentId) {
      throw new ForbiddenException(
        'Your account has no Department scope for mapping history.',
      );
    }

    if (actor.roleCode === STAFF) {
      if (
        filters.userId !== undefined &&
        Number(filters.userId) !== Number(actor.userId)
      ) {
        throw new ForbiddenException(
          'Staff members may only view their own mapping history.',
        );
      }

      qb.andWhere('mapping.user_id = :actorUserId', {
        actorUserId: actor.userId,
      });
    }

    if (!unrestricted) {
      qb.andWhere('mapping.department_id = :actorDepartmentId', {
        actorDepartmentId: actor.departmentId,
      });
    }

    if (filters.departmentId !== undefined) {
      if (
        !unrestricted &&
        Number(filters.departmentId) !== Number(actor.departmentId)
      ) {
        throw new ForbiddenException(
          'The requested Department is outside your permitted scope.',
        );
      }

      qb.andWhere('mapping.department_id = :filterDepartmentId', {
        filterDepartmentId: filters.departmentId,
      });
    }

    if (filters.userId !== undefined) {
      const targetUser = await this.mappingRepository.manager
        .getRepository(User)
        .findOne({ where: { id: filters.userId } });

      if (!targetUser) {
        throw new NotFoundException('User not found.');
      }

      if (
        !unrestricted &&
        Number(targetUser.departmentId) !== Number(actor.departmentId)
      ) {
        throw new ForbiddenException(
          'The requested User is outside your permitted scope.',
        );
      }

      qb.andWhere('mapping.user_id = :filterUserId', {
        filterUserId: filters.userId,
      });
    }
  }

  private async getActiveUser(
    manager: EntityManager,
    userId: number,
    lock = false,
  ): Promise<User> {
    const query = manager
      .getRepository(User)
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.role', 'role')
      .where('user.id = :userId', { userId })
      .andWhere('user.isActive = :active', { active: true });

    if (lock) {
      query.setLock('pessimistic_write');
    }

    const user = await query.getOne();

    if (!user) {
      throw new NotFoundException('Active user not found.');
    }

    return user;
  }

  private async getDepartment(
    manager: EntityManager,
    departmentId: number,
    lock = false,
  ): Promise<Department> {
    const query = manager
      .getRepository(Department)
      .createQueryBuilder('department')
      .where('department.id = :departmentId', { departmentId });

    if (lock) {
      query.setLock('pessimistic_write');
    }

    const department = await query.getOne();

    if (!department) {
      throw new NotFoundException('Department not found.');
    }

    return department;
  }

  private async ensureNoActiveMappingForUser(
    manager: EntityManager,
    userId: number,
  ): Promise<void> {
    const existing = await manager
      .getRepository(AssistantSecretaryMapping)
      .createQueryBuilder('mapping')
      .setLock('pessimistic_write')
      .where('mapping.user_id = :userId', { userId })
      .andWhere('mapping.end_date IS NULL')
      .getOne();

    if (existing) {
      throw new BadRequestException(
        'The user already has an active Assistant Secretary mapping.',
      );
    }
  }

  private async ensureNoActiveMappingForDepartment(
    manager: EntityManager,
    departmentId: number,
  ): Promise<void> {
    const existing = await manager
      .getRepository(AssistantSecretaryMapping)
      .createQueryBuilder('mapping')
      .setLock('pessimistic_write')
      .where('mapping.department_id = :departmentId', { departmentId })
      .andWhere('mapping.end_date IS NULL')
      .getOne();

    if (existing) {
      throw new BadRequestException(
        'The Department already has an active Assistant Secretary mapping.',
      );
    }
  }

  /**
   * A mapping must not contradict the user's active Department/Section
   * assignments. Matching assignments are allowed; conflicting ones are not.
   */
  private async validateActiveAssignments(
    manager: EntityManager,
    userId: number,
    departmentId: number,
  ): Promise<void> {
    const departmentAssignment = await manager
      .getRepository(UserDepartmentAssignment)
      .createQueryBuilder('assignment')
      .where('assignment.user_id = :userId', { userId })
      .andWhere('assignment.end_date IS NULL')
      .getOne();

    if (
      departmentAssignment &&
      Number(departmentAssignment.department_id) !== Number(departmentId)
    ) {
      throw new BadRequestException(
        'The user has an active Department assignment outside the target Department. Reassign it before mapping the Assistant Secretary.',
      );
    }

    const sectionAssignment = await manager
      .getRepository(UserSectionAssignment)
      .createQueryBuilder('assignment')
      .leftJoinAndSelect('assignment.section', 'section')
      .where('assignment.user_id = :userId', { userId })
      .andWhere('assignment.end_date IS NULL')
      .getOne();

    if (
      sectionAssignment &&
      Number(sectionAssignment.section?.department_id) !== Number(departmentId)
    ) {
      throw new BadRequestException(
        'The user has an active Section assignment outside the target Department. Reassign it before mapping the Assistant Secretary.',
      );
    }
  }

  private async ensureRequestNotApplied(
    manager: EntityManager,
    assignmentRequestId: number,
  ): Promise<void> {
    const existing = await manager
      .getRepository(AssistantSecretaryMapping)
      .findOne({
        where: {
          assignment_request_id: assignmentRequestId,
        },
      });

    if (existing) {
      throw new ConflictException(
        'This assignment request has already been applied.',
      );
    }
  }

  private validateEligibleUser(user: User): void {
    if (user.role?.code !== ASSISTANT_SECRETARY) {
      throw new BadRequestException(
        'The user must have the Assistant Secretary role.',
      );
    }
  }

  /** Audit payloads contain identifiers and safe metadata only. */
  private mappingSnapshot(
    mapping: AssistantSecretaryMapping,
    department?: Department,
  ): Record<string, any> {
    return {
      mapping_id: mapping.id,
      user_id: mapping.user_id,
      department: department
        ? {
            id: department.id,
            name: department.name,
            code: department.code,
          }
        : { id: mapping.department_id },
      start_date: mapping.start_date,
      end_date: mapping.end_date ?? null,
      is_active: mapping.end_date == null,
      mapping_source: mapping.mapping_source,
      change_reason: mapping.change_reason,
      notes: mapping.notes ?? null,
      assignment_request_id: mapping.assignment_request_id ?? null,
      assigned_by: mapping.assigned_by,
    };
  }

  private validateReason(reason: string): void {
    if (!reason || !reason.trim()) {
      throw new BadRequestException(
        'A reason is required for Assistant Secretary mapping changes.',
      );
    }

    if (reason.trim().length > 500) {
      throw new BadRequestException(
        'The reason must not exceed 500 characters.',
      );
    }
  }

  private validateNotes(notes?: string): void {
    if (notes !== undefined && notes !== null && notes.length > 2000) {
      throw new BadRequestException(
        'Notes must not exceed 2000 characters.',
      );
    }
  }

  private normalizeNotes(notes?: string): string | null {
    const trimmed = notes?.trim();
    return trimmed ? trimmed : null;
  }
}
