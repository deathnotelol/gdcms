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
  UserDepartmentAssignment,
  DepartmentAssignmentSource,
} from './user-department-assignment.entity/user-department-assignment.entity';
import { assertApprovedRequestApplication } from '../assignment-requests/approved-request-application';
import { resolveAssignmentDateRange } from '../user-section-assignments/assignment-date-range';
import {
  AssignmentRequestAction,
  AssignmentRequestType,
} from '../assignment-requests/assignment-request.enums';
import { User } from '../users/user.entity';
import { Department } from '../departments/department.entity/department.entity';
import { UserSectionAssignment } from '../user-section-assignments/user-section-assignment.entity/user-section-assignment.entity';
import { AuditService } from '../audit/audit.service';
import { DepartmentAssignmentHistoryQueryDto } from './dto/department-assignment-history-query.dto/department-assignment-history-query.dto';
import { DepartmentAssignmentScopeQueryDto } from './dto/department-assignment-scope-query.dto/department-assignment-scope-query.dto';
import {
  PaginatedDepartmentAssignmentResponseDto,
  UserDepartmentAssignmentResponseDto,
} from './dto/department-assignment-response.dto/department-assignment-response.dto';
import {
  toDepartmentAssignmentResponse,
  toPaginatedDepartmentAssignmentResponse,
} from './user-department-assignment.mapper';

const SYSTEM_ADMINISTRATOR = 'system_administrator';
const STAFF = 'staff';
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const AUDIT_ENTITY_TYPE = 'user_department_assignment';

/** Minimal actor context supplied by the authenticated request. */
export interface DepartmentAssignmentActor {
  userId: number;
  roleCode: string;
  departmentId: number | null;
}

interface DateRange {
  dayStartUtc: string;
  dayEndExclusiveUtc: string;
}

@Injectable()
export class UserDepartmentAssignmentsService {
  constructor(
    @InjectRepository(UserDepartmentAssignment)
    private readonly assignmentRepository: Repository<UserDepartmentAssignment>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Step 4 approvals pass their transaction manager so the linked assignment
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
   * Get the authenticated user's own department assignment history.
   * Always restricted to req.user.userId; filters cannot widen scope.
   */
  async findMyHistory(
    userId: number,
    query: DepartmentAssignmentHistoryQueryDto,
  ): Promise<PaginatedDepartmentAssignmentResponseDto> {
    const { page, limit } = this.normalizePagination(query);

    const qb = this.buildHistoryQuery();
    qb.andWhere('assignment.user_id = :userId', { userId });
    this.applyDateFilters(qb, query);

    return this.paginate(qb, page, limit);
  }

  /** Get one department assignment history record belonging to the user. */
  async findMyHistoryById(
    userId: number,
    assignmentId: number,
  ): Promise<UserDepartmentAssignmentResponseDto> {
    const assignment = await this.buildHistoryQuery()
      .andWhere('assignment.id = :assignmentId', { assignmentId })
      .andWhere('assignment.user_id = :userId', { userId })
      .getOne();

    if (!assignment) {
      throw new NotFoundException(
        'Department assignment history record not found.',
      );
    }

    return toDepartmentAssignmentResponse(assignment);
  }

  /**
   * Department-scoped history for non-self reads.
   * Scope is applied before caller filters and can never be widened.
   */
  async findScoped(
    actor: DepartmentAssignmentActor,
    query: DepartmentAssignmentScopeQueryDto,
  ): Promise<PaginatedDepartmentAssignmentResponseDto> {
    const { page, limit } = this.normalizePagination(query);

    const qb = this.buildHistoryQuery();
    await this.applyScopeFilters(qb, actor, {
      userId: query.user_id,
      departmentId: query.department_id,
    });
    this.applyDateFilters(qb, query);

    return this.paginate(qb, page, limit);
  }

  /** Single assignment record with the same scope enforcement. */
  async findScopedById(
    actor: DepartmentAssignmentActor,
    assignmentId: number,
    query: DepartmentAssignmentScopeQueryDto,
  ): Promise<UserDepartmentAssignmentResponseDto> {
    const qb = this.buildHistoryQuery();
    await this.applyScopeFilters(qb, actor, {
      userId: query.user_id,
      departmentId: query.department_id,
    });

    const assignment = await qb
      .andWhere('assignment.id = :assignmentId', { assignmentId })
      .getOne();

    if (!assignment) {
      throw new NotFoundException(
        'Department assignment history record not found.',
      );
    }

    return toDepartmentAssignmentResponse(assignment);
  }

  /**
   * Assign a user to a Department (initial organizational setup).
   * Restricted to the System Administrator.
   */
  async assign(
    input: {
      userId: number;
      departmentId: number;
      startDate?: Date | string;
      reason: string;
      actorUserId: number;
      assignmentRequestId?: number;
    },
    transactionManager?: EntityManager,
  ): Promise<UserDepartmentAssignmentResponseDto> {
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
          requestType: AssignmentRequestType.DEPARTMENT_ASSIGNMENT,
          action: AssignmentRequestAction.ASSIGN,
          userId: input.userId,
          targetDepartmentId: input.departmentId,
        });
      } else if (actor.role?.code !== SYSTEM_ADMINISTRATOR) {
        throw new ForbiddenException(
          'Only the System Administrator can assign a user to a Department.',
        );
      }

      // External/cross-department Officer requests provision an intentionally
      // inactive account in the same approval transaction. The approved-request
      // guard above has already verified the request, reviewer and target user,
      // so allow that trusted path to apply the ledger record. Direct
      // administrative assignments still require an active user.
      const user = input.assignmentRequestId
        ? await this.getUserForApprovedRequest(manager, input.userId)
        : await this.getActiveUser(manager, input.userId, true);
      const department = await this.getDepartment(
        manager,
        input.departmentId,
        true,
      );

      this.validateReason(input.reason);

      if (!department.isActive) {
        throw new BadRequestException(
          'The Department must be active before a user can be assigned.',
        );
      }

      if (input.assignmentRequestId) {
        await this.ensureRequestNotApplied(
          manager,
          input.assignmentRequestId,
        );
      }

      await this.ensureNoActiveAssignment(manager, user.id);

      const activeSectionAssignment = await this.findActiveSectionAssignment(
        manager,
        user.id,
      );

      if (
        activeSectionAssignment &&
        Number(activeSectionAssignment.section?.department_id) !==
          Number(department.id)
      ) {
        throw new BadRequestException(
          'The user has an active Section assignment outside the target Department. Reassign the Section before assigning the Department.',
        );
      }

      const previousDepartmentId = user.departmentId ?? null;

      const assignment = manager.create(UserDepartmentAssignment, {
        user_id: user.id,
        department_id: department.id,
        start_date: startDate,
        end_date: null,
        assignment_source: input.assignmentRequestId
          ? DepartmentAssignmentSource.APPROVED_REQUEST
          : DepartmentAssignmentSource.INITIAL_SETUP,
        change_reason: input.reason.trim(),
        assignment_request_id: input.assignmentRequestId ?? null,
        assigned_by: actor.id,
      });

      const saved = await manager.save(
        UserDepartmentAssignment,
        assignment,
      );

      // Keep the user's current department in sync with the assignment ledger.
      await manager
        .getRepository(User)
        .update({ id: user.id }, { departmentId: department.id });

      await this.auditService.createCritical(
        {
          user_id: actor.id,
          action: 'USER_DEPARTMENT_ASSIGNMENT',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: Number(saved.id),
          description: 'User-to-Department assignment created.',
          old_values: {
            user_id: user.id,
            department_id: previousDepartmentId,
          },
          new_values: this.assignmentSnapshot(saved, department),
        },
        manager,
      );

      const withRelations = await this.loadWithRelations(manager, saved.id);
      return toDepartmentAssignmentResponse(withRelations);
    });
  }

  async applyApprovedAssignment(
    input: {
      userId: number;
      departmentId: number;
      reason: string;
      actorUserId: number;
      assignmentRequestId: number;
    },
    transactionManager: EntityManager,
  ): Promise<UserDepartmentAssignmentResponseDto> {
    return this.assign(input, transactionManager);
  }

  /**
   * Transfer a user between Departments.
   *
   * May be called by the approval workflow (Step 4) with an approved request
   * ID, or directly by a System Administrator as an administrative correction.
   */
  async transfer(
    input: {
      userId: number;
      targetDepartmentId: number;
      startDate?: Date | string;
      reason: string;
      actorUserId: number;
      assignmentRequestId?: number;
    },
    transactionManager?: EntityManager,
  ): Promise<UserDepartmentAssignmentResponseDto> {
    return this.withManager(transactionManager, async (manager) => {
      const { startDate } = resolveAssignmentDateRange(
        input.startDate,
        undefined,
      );
      const actor = await this.getActiveUser(manager, input.actorUserId);

      if (!input.assignmentRequestId) {
        if (actor.role?.code !== SYSTEM_ADMINISTRATOR) {
          throw new ForbiddenException(
            'Only the System Administrator can transfer a user between Departments.',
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

      if (!targetDepartment.isActive) {
        throw new BadRequestException(
          'The target Department must be active for a transfer.',
        );
      }

      if (input.assignmentRequestId) {
        await this.ensureRequestNotApplied(
          manager,
          input.assignmentRequestId,
        );
      }

      const currentAssignment = await manager
        .getRepository(UserDepartmentAssignment)
        .createQueryBuilder('assignment')
        .setLock('pessimistic_write')
        .where('assignment.user_id = :userId', { userId: user.id })
        .andWhere('assignment.end_date IS NULL')
        .getOne();

      if (!currentAssignment) {
        throw new BadRequestException(
          'The user does not have an active Department assignment.',
        );
      }

      if (input.assignmentRequestId) {
        await assertApprovedRequestApplication(manager, {
          requestId: input.assignmentRequestId,
          reviewerUserId: input.actorUserId,
          requestType: AssignmentRequestType.DEPARTMENT_ASSIGNMENT,
          action: AssignmentRequestAction.TRANSFER,
          userId: input.userId,
          targetDepartmentId: input.targetDepartmentId,
          assignmentId: Number(currentAssignment.id),
        });
      }

      if (
        Number(currentAssignment.department_id) ===
        Number(targetDepartment.id)
      ) {
        throw new BadRequestException(
          'The user is already assigned to the target Department.',
        );
      }

      const sourceDepartment = await this.getDepartment(
        manager,
        currentAssignment.department_id,
        true,
      );

      // A Department transfer must not orphan an active Section assignment.
      // The combined section/department flow is implemented with approvals
      // in Step 4; until then the transfer is rejected explicitly.
      const activeSectionAssignment = await this.findActiveSectionAssignment(
        manager,
        user.id,
      );

      if (
        activeSectionAssignment &&
        Number(activeSectionAssignment.section?.department_id) !==
          Number(targetDepartment.id)
      ) {
        throw new BadRequestException(
          'The user has an active Section assignment outside the target Department. Complete the section reassignment workflow before transferring departments.',
        );
      }

      const previousDepartmentId = user.departmentId ?? null;
      const closedAt = new Date();

      // Close the old assignment without modifying its historical fields.
      const closeResult = await manager
        .createQueryBuilder()
        .update(UserDepartmentAssignment)
        .set({ end_date: closedAt })
        .where('id = :id', { id: currentAssignment.id })
        .andWhere('end_date IS NULL')
        .execute();

      if (closeResult.affected !== 1) {
        throw new BadRequestException(
          'The current assignment has already been closed or modified.',
        );
      }

      currentAssignment.end_date = closedAt;

      const newAssignment = manager.create(UserDepartmentAssignment, {
        user_id: user.id,
        department_id: targetDepartment.id,
        start_date: startDate,
        end_date: null,
        assignment_source: input.assignmentRequestId
          ? DepartmentAssignmentSource.APPROVED_REQUEST
          : DepartmentAssignmentSource.ADMINISTRATIVE_CORRECTION,
        change_reason: input.reason.trim(),
        assignment_request_id: input.assignmentRequestId ?? null,
        assigned_by: actor.id,
      });

      const saved = await manager.save(
        UserDepartmentAssignment,
        newAssignment,
      );

      await manager
        .getRepository(User)
        .update({ id: user.id }, { departmentId: targetDepartment.id });

      await this.auditService.createCritical(
        {
          user_id: actor.id,
          action: 'USER_DEPARTMENT_TRANSFER',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: Number(saved.id),
          description: 'User Department assignment transferred.',
          old_values: {
            ...this.assignmentSnapshot(
              currentAssignment,
              sourceDepartment,
            ),
            user_department_id_before: previousDepartmentId,
          },
          new_values: {
            ...this.assignmentSnapshot(saved, targetDepartment),
            user_department_id_after: targetDepartment.id,
          },
        },
        manager,
      );

      const withRelations = await this.loadWithRelations(manager, saved.id);
      return toDepartmentAssignmentResponse(withRelations);
    });
  }

  async applyApprovedTransfer(
    input: {
      userId: number;
      targetDepartmentId: number;
      reason: string;
      actorUserId: number;
      assignmentRequestId: number;
    },
    transactionManager: EntityManager,
  ): Promise<UserDepartmentAssignmentResponseDto> {
    return this.transfer(input, transactionManager);
  }

  async applyApprovedUnassignment(
    input: {
      assignmentId: number;
      reason: string;
      actorUserId: number;
      assignmentRequestId: number;
    },
    transactionManager: EntityManager,
  ): Promise<UserDepartmentAssignmentResponseDto> {
    return this.endAssignment(input, transactionManager);
  }

  /** End (deactivate) an active Department assignment. */
  async endAssignment(
    input: {
      assignmentId: number;
      reason: string;
      actorUserId: number;
      assignmentRequestId?: number;
    },
    transactionManager?: EntityManager,
  ): Promise<UserDepartmentAssignmentResponseDto> {
    return this.withManager(transactionManager, async (manager) => {
      const actor = await this.getActiveUser(manager, input.actorUserId);

      if (input.assignmentRequestId) {
        await assertApprovedRequestApplication(manager, {
          requestId: input.assignmentRequestId,
          reviewerUserId: input.actorUserId,
          requestType: AssignmentRequestType.DEPARTMENT_ASSIGNMENT,
          action: AssignmentRequestAction.UNASSIGN,
          assignmentId: input.assignmentId,
        });
      } else if (actor.role?.code !== SYSTEM_ADMINISTRATOR) {
        throw new ForbiddenException(
          'Only the System Administrator can end a Department assignment.',
        );
      }

      this.validateReason(input.reason);

      const assignment = await manager
        .getRepository(UserDepartmentAssignment)
        .createQueryBuilder('assignment')
        .setLock('pessimistic_write')
        .where('assignment.id = :assignmentId', {
          assignmentId: input.assignmentId,
        })
        .andWhere('assignment.end_date IS NULL')
        .getOne();

      if (!assignment) {
        throw new NotFoundException(
          'Active Department assignment not found.',
        );
      }

      const department = await this.getDepartment(
        manager,
        assignment.department_id,
        true,
      );

      const activeSectionAssignment = await this.findActiveSectionAssignment(
        manager,
        assignment.user_id,
      );

      if (activeSectionAssignment) {
        throw new BadRequestException(
          'End or correct the user\'s active Section assignment before ending the Department assignment.',
        );
      }

      const assignedUser = await manager
        .getRepository(User)
        .createQueryBuilder('user')
        .setLock('pessimistic_write')
        .where('user.id = :userId', { userId: assignment.user_id })
        .getOne();

      if (!assignedUser) {
        throw new NotFoundException('User not found.');
      }

      const previousDepartmentId = assignedUser.departmentId ?? null;
      const endedAt = new Date();
      // Capture the pre-change state before mutating the in-memory entity.
      const oldValues = this.assignmentSnapshot(assignment, department);

      const closeResult = await manager
        .createQueryBuilder()
        .update(UserDepartmentAssignment)
        .set({ end_date: endedAt })
        .where('id = :id', { id: assignment.id })
        .andWhere('end_date IS NULL')
        .execute();

      if (closeResult.affected !== 1) {
        throw new BadRequestException(
          'The assignment has already been closed or modified.',
        );
      }

      assignment.end_date = endedAt;

      // `users.departmentId` is a convenience pointer, not the source of
      // truth. Reconcile it to the remaining active Department assignment (or
      // clear it when none remains) in the same transaction so an unassigned
      // user cannot retain a stale Department scope.
      const remainingActiveAssignment = await manager
        .getRepository(UserDepartmentAssignment)
        .createQueryBuilder('assignment')
        .where('assignment.user_id = :userId', { userId: assignment.user_id })
        .andWhere('assignment.end_date IS NULL')
        .orderBy('assignment.start_date', 'DESC')
        .getOne();
      const reconciledDepartmentId = remainingActiveAssignment
        ? remainingActiveAssignment.department_id ?? null
        : null;

      if (previousDepartmentId !== reconciledDepartmentId) {
        await manager
          .getRepository(User)
          .update(
            { id: assignment.user_id },
            { departmentId: reconciledDepartmentId },
          );
        assignedUser.departmentId = reconciledDepartmentId;
      }

      await this.auditService.createCritical(
        {
          user_id: actor.id,
          action: 'USER_DEPARTMENT_ASSIGNMENT_END',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: Number(assignment.id),
          description: input.reason.trim(),
          old_values: oldValues,
          new_values: {
            assignment_id: assignment.id,
            user_id: assignment.user_id,
            department_id: assignment.department_id,
            end_date: endedAt,
            is_active: false,
            reason: input.reason.trim(),
            assigned_by: actor.id,
            assignment_request_id: input.assignmentRequestId ?? null,
            user_department_id_before: previousDepartmentId,
            user_department_id_after: assignedUser.departmentId ?? null,
          },
        },
        manager,
      );

      const withRelations = await this.loadWithRelations(
        manager,
        assignment.id,
      );
      return toDepartmentAssignmentResponse(withRelations);
    });
  }

  /**
   * Build a history query that loads only safe user columns for every
   * related user (assignee and assigner) plus their role code.
   */
  private buildHistoryQuery(
    manager?: EntityManager,
  ): SelectQueryBuilder<UserDepartmentAssignment> {
    const repository = manager
      ? manager.getRepository(UserDepartmentAssignment)
      : this.assignmentRepository;

    return repository
      .createQueryBuilder('assignment')
      .leftJoinAndSelect('assignment.department', 'department')
      .leftJoin('assignment.assigner', 'assigner')
      .addSelect([
        'assigner.id',
        'assigner.username',
        'assigner.fullName',
        'assigner.email',
        'assigner.departmentId',
      ])
      .leftJoin('assigner.role', 'assignerRole')
      .addSelect(['assignerRole.id', 'assignerRole.code'])
      .leftJoin('assignment.user', 'assignedUser')
      .addSelect([
        'assignedUser.id',
        'assignedUser.username',
        'assignedUser.fullName',
        'assignedUser.email',
        'assignedUser.departmentId',
      ])
      .leftJoin('assignedUser.role', 'assignedUserRole')
      .addSelect(['assignedUserRole.id', 'assignedUserRole.code']);
  }

  private async loadWithRelations(
    manager: EntityManager,
    id: number,
  ): Promise<UserDepartmentAssignment> {
    const assignment = await this.buildHistoryQuery(manager)
      .andWhere('assignment.id = :id', { id })
      .getOne();

    if (!assignment) {
      throw new NotFoundException('Department assignment not found.');
    }

    return assignment;
  }

  private async paginate(
    qb: SelectQueryBuilder<UserDepartmentAssignment>,
    page: number,
    limit: number,
  ): Promise<PaginatedDepartmentAssignmentResponseDto> {
    qb.orderBy('assignment.start_date', 'DESC')
      .addOrderBy('assignment.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    const totalPages = Math.ceil(total / limit);

    return toPaginatedDepartmentAssignmentResponse(items, {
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

    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > MAX_PAGE_SIZE
    ) {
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
    qb: SelectQueryBuilder<UserDepartmentAssignment>,
    query: DepartmentAssignmentHistoryQueryDto,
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
      qb.andWhere('assignment.start_date >= :fromUtc', {
        fromUtc: from.dayStartUtc,
      });
    }

    if (to) {
      qb.andWhere('assignment.start_date < :toUtcExclusive', {
        toUtcExclusive: to.dayEndExclusiveUtc,
      });
    }
  }

  private async applyScopeFilters(
    qb: SelectQueryBuilder<UserDepartmentAssignment>,
    actor: DepartmentAssignmentActor,
    filters: {
      userId?: number;
      departmentId?: number;
    },
  ): Promise<void> {
    const unrestricted = actor.roleCode === SYSTEM_ADMINISTRATOR;

    if (!unrestricted && !actor.departmentId) {
      throw new ForbiddenException(
        'Your account has no Department scope for assignment history.',
      );
    }

    if (actor.roleCode === STAFF) {
      if (
        filters.userId !== undefined &&
        Number(filters.userId) !== Number(actor.userId)
      ) {
        throw new ForbiddenException(
          'Staff members may only view their own assignment history.',
        );
      }

      qb.andWhere('assignment.user_id = :actorUserId', {
        actorUserId: actor.userId,
      });
    }

    if (!unrestricted) {
      qb.andWhere('assignment.department_id = :actorDepartmentId', {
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

      qb.andWhere('assignment.department_id = :filterDepartmentId', {
        filterDepartmentId: filters.departmentId,
      });
    }

    if (filters.userId !== undefined) {
      const targetUser = await this.assignmentRepository.manager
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

      qb.andWhere('assignment.user_id = :filterUserId', {
        filterUserId: filters.userId,
      });
    }
  }

  /**
   * Trusted lookup for an approved request target. This intentionally allows
   * an inactive provisioned Officer; it must only be reached after
   * assertApprovedRequestApplication() has validated the request context.
   */
  private async getUserForApprovedRequest(
    manager: EntityManager,
    userId: number,
  ): Promise<User> {
    const user = await manager
      .getRepository(User)
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.role', 'role')
      .where('user.id = :userId', { userId })
      .setLock('pessimistic_write')
      .getOne();

    if (!user) {
      throw new NotFoundException('User not found.');
    }

    return user;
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

  private async findActiveSectionAssignment(
    manager: EntityManager,
    userId: number,
  ): Promise<UserSectionAssignment | null> {
    return manager
      .getRepository(UserSectionAssignment)
      .createQueryBuilder('assignment')
      .leftJoinAndSelect('assignment.section', 'section')
      .where('assignment.user_id = :userId', { userId })
      .andWhere('assignment.end_date IS NULL')
      .getOne();
  }

  private async ensureNoActiveAssignment(
    manager: EntityManager,
    userId: number,
  ): Promise<void> {
    const existing = await manager
      .getRepository(UserDepartmentAssignment)
      .createQueryBuilder('assignment')
      .setLock('pessimistic_write')
      .where('assignment.user_id = :userId', { userId })
      .andWhere('assignment.end_date IS NULL')
      .getOne();

    if (existing) {
      throw new BadRequestException(
        'The user already has an active Department assignment.',
      );
    }
  }

  private async ensureRequestNotApplied(
    manager: EntityManager,
    assignmentRequestId: number,
  ): Promise<void> {
    const existing = await manager
      .getRepository(UserDepartmentAssignment)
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

  /** Audit payloads contain identifiers and safe metadata only. */
  private assignmentSnapshot(
    assignment: UserDepartmentAssignment,
    department?: Department,
  ): Record<string, any> {
    return {
      assignment_id: assignment.id,
      user_id: assignment.user_id,
      department: department
        ? {
            id: department.id,
            name: department.name,
            code: department.code,
          }
        : { id: assignment.department_id },
      start_date: assignment.start_date,
      end_date: assignment.end_date ?? null,
      is_active: assignment.end_date == null,
      assignment_source: assignment.assignment_source,
      change_reason: assignment.change_reason,
      assignment_request_id: assignment.assignment_request_id ?? null,
      assigned_by: assignment.assigned_by,
    };
  }

  private validateReason(reason: string): void {
    if (!reason || !reason.trim()) {
      throw new BadRequestException(
        'A reason is required for Department assignment changes.',
      );
    }

    if (reason.trim().length > 500) {
      throw new BadRequestException(
        'The reason must not exceed 500 characters.',
      );
    }
  }
}
