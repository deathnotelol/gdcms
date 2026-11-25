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
  UserSectionAssignment,
  AssignmentSource,
} from './user-section-assignment.entity/user-section-assignment.entity';
import { assertApprovedRequestApplication } from '../assignment-requests/approved-request-application';
import { resolveAssignmentDateRange } from './assignment-date-range';
import {
  AssignmentRequestAction,
  AssignmentRequestType,
} from '../assignment-requests/assignment-request.enums';
import { User } from '../users/user.entity';
import { Section } from '../sections/section.entity/section.entity';
import { AuditService } from '../audit/audit.service';
import { AssignmentHistoryQueryDto } from './dto/assignment-history-query.dto/assignment-history-query.dto';
import { AssignmentScopeQueryDto } from './dto/assignment-scope-query.dto/assignment-scope-query.dto';
import {
  PaginatedAssignmentResponseDto,
  UserSectionAssignmentResponseDto,
} from './dto/assignment-response.dto/assignment-response.dto';
import {
  toAssignmentResponse,
  toPaginatedAssignmentResponse,
} from './user-section-assignment.mapper';

const SYSTEM_ADMINISTRATOR = 'system_administrator';
const STAFF = 'staff';
const OFFICER = 'officer';
const MIN_ACTIVE_STAFF_PER_SECTION = 1;
const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 20;
const AUDIT_ENTITY_TYPE = 'user_section_assignment';

/** Minimal actor context supplied by the authenticated request. */
export interface AssignmentActor {
  userId: number;
  roleCode: string;
  departmentId: number | null;
}

interface DateRange {
  dayStartUtc: string;
  dayEndExclusiveUtc: string;
}

@Injectable()
export class UserSectionAssignmentsService {
  constructor(
    @InjectRepository(UserSectionAssignment)
    private readonly assignmentRepository: Repository<UserSectionAssignment>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Step 4 approvals pass their transaction manager so the linked Section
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
   * Get the authenticated user's own assignment history.
   * Always restricted to req.user.userId; query filters cannot widen scope.
   */
  async findMyHistory(
    userId: number,
    query: AssignmentHistoryQueryDto,
  ): Promise<PaginatedAssignmentResponseDto> {
    const { page, limit } = this.normalizePagination(query);

    const qb = this.buildHistoryQuery();
    qb.andWhere('assignment.user_id = :userId', { userId });

    this.applyDateFilters(qb, query);

    return this.paginate(qb, page, limit);
  }

  /** Get one assignment history record belonging to the authenticated user. */
  async findMyHistoryById(
    userId: number,
    assignmentId: number,
  ): Promise<UserSectionAssignmentResponseDto> {
    const assignment = await this.buildHistoryQuery()
      .andWhere('assignment.id = :assignmentId', { assignmentId })
      .andWhere('assignment.user_id = :userId', { userId })
      .getOne();

    if (!assignment) {
      throw new NotFoundException('Assignment history record not found.');
    }

    return toAssignmentResponse(assignment);
  }

  /**
   * Department/section-scoped assignment history for non-self reads.
   * Scope is applied before any caller-supplied filter and can never be
   * widened by those filters.
   */
  async findScoped(
    actor: AssignmentActor,
    query: AssignmentScopeQueryDto,
  ): Promise<PaginatedAssignmentResponseDto> {
    const { page, limit } = this.normalizePagination(query);

    const qb = this.buildHistoryQuery();
    await this.applyScopeFilters(qb, actor, {
      userId: query.user_id,
      sectionId: query.section_id,
      departmentId: query.department_id,
    });
    this.applyDateFilters(qb, query);

    return this.paginate(qb, page, limit);
  }

  /** Single assignment record with the same scope enforcement. */
  async findScopedById(
    actor: AssignmentActor,
    assignmentId: number,
    query: AssignmentScopeQueryDto,
  ): Promise<UserSectionAssignmentResponseDto> {
    const qb = this.buildHistoryQuery();
    await this.applyScopeFilters(qb, actor, {
      userId: query.user_id,
      sectionId: query.section_id,
      departmentId: query.department_id,
    });

    const assignment = await qb
      .andWhere('assignment.id = :assignmentId', { assignmentId })
      .getOne();

    if (!assignment) {
      throw new NotFoundException('Assignment history record not found.');
    }

    return toAssignmentResponse(assignment);
  }

  /**
   * Internal application of an approved request.
   *
   * The AssignmentRequestsService supplies the reviewed request context from
   * its transaction. The request is re-validated here before any ledger write;
   * no HTTP route exposes this path.
   */
  async applyApprovedAssignment(
    input: {
      userId: number;
      sectionId: number;
      isResponsibleOfficer?: boolean;
      startDate?: Date | string;
      reason: string;
      actorUserId: number;
      assignmentRequestId: number;
    },
    transactionManager: EntityManager,
  ): Promise<UserSectionAssignmentResponseDto> {
    return this.withManager(transactionManager, async (manager) => {
      await assertApprovedRequestApplication(manager, {
        requestId: input.assignmentRequestId,
        reviewerUserId: input.actorUserId,
        requestType: AssignmentRequestType.SECTION_ASSIGNMENT,
        action: AssignmentRequestAction.ASSIGN,
        userId: input.userId,
        targetSectionId: input.sectionId,
      });

      return this.createInitialAssignment(manager, input, {
        assignmentSource: AssignmentSource.APPROVED_REQUEST,
        assignmentRequestId: input.assignmentRequestId,
      });
    });
  }

  async applyApprovedTransfer(
    input: {
      userId: number;
      targetSectionId: number;
      isResponsibleOfficer?: boolean;
      startDate?: Date | string;
      reason: string;
      actorUserId: number;
      assignmentRequestId: number;
    },
    transactionManager: EntityManager,
  ): Promise<UserSectionAssignmentResponseDto> {
    return this.transferUser(input, transactionManager);
  }

  async applyApprovedUnassignment(
    input: {
      assignmentId: number;
      reason: string;
      actorUserId: number;
      assignmentRequestId: number;
    },
    transactionManager: EntityManager,
  ): Promise<UserSectionAssignmentResponseDto> {
    return this.deactivateAssignment(input, transactionManager);
  }

  /**
   * Initial organizational setup.
   *
   * Direct calls are restricted to the System Administrator and are always
   * recorded as initial_setup. Operational assignments only enter through the
   * approved-request application methods.
   */
  async assignInitial(
    input: {
      userId: number;
      sectionId: number;
      isResponsibleOfficer?: boolean;
      startDate?: Date | string;
      reason: string;
      actorUserId: number;
    },
    transactionManager?: EntityManager,
  ): Promise<UserSectionAssignmentResponseDto> {
    return this.withManager(transactionManager, async (manager) => {
      const actor = await this.getActiveUser(manager, input.actorUserId);

      if (actor.role?.code !== SYSTEM_ADMINISTRATOR) {
        throw new ForbiddenException(
          'Only the System Administrator can perform initial assignments.',
        );
      }

      return this.createInitialAssignment(manager, input, {
        assignmentSource: AssignmentSource.INITIAL_SETUP,
        assignmentRequestId: null,
      });
    });
  }

  private async createInitialAssignment(
    manager: EntityManager,
    input: {
      userId: number;
      sectionId: number;
      isResponsibleOfficer?: boolean;
      startDate?: Date | string;
      reason: string;
      actorUserId: number;
      assignmentRequestId?: number;
    },
    provenance: {
      assignmentSource: AssignmentSource;
      assignmentRequestId: number | null;
    },
  ): Promise<UserSectionAssignmentResponseDto> {
    const { startDate } = resolveAssignmentDateRange(
      input.startDate,
      undefined,
    );

    const user = await this.getActiveUser(manager, input.userId, true);
    const actor = await this.getActiveUser(manager, input.actorUserId);
    const section = await this.getSection(manager, input.sectionId, true);

    this.validateReason(input.reason);
    this.validateUserForSection(user, section, !!input.isResponsibleOfficer);

    if (provenance.assignmentRequestId) {
      await this.ensureRequestNotApplied(
        manager,
        provenance.assignmentRequestId,
      );
    }

    await this.ensureNoActiveAssignment(manager, user.id);

    if (input.isResponsibleOfficer) {
      await this.ensureNoResponsibleOfficer(manager, section.id);
    }

    const assignment = manager.create(UserSectionAssignment, {
      user_id: user.id,
      section_id: section.id,
      start_date: startDate,
      end_date: null,
      is_responsible_officer: !!input.isResponsibleOfficer,
      assignment_source: provenance.assignmentSource,
      change_reason: input.reason.trim(),
      assignment_request_id: provenance.assignmentRequestId,
      assigned_by: actor.id,
    });

    const saved = await manager.save(UserSectionAssignment, assignment);

    await this.auditService.createCritical(
      {
        user_id: actor.id,
        action:
          provenance.assignmentSource === AssignmentSource.INITIAL_SETUP
            ? 'USER_SECTION_INITIAL_ASSIGNMENT'
            : 'USER_SECTION_APPROVED_ASSIGNMENT',
        entity_type: AUDIT_ENTITY_TYPE,
        entity_id: Number(saved.id),
        description:
          provenance.assignmentSource === AssignmentSource.INITIAL_SETUP
            ? 'Initial user-to-section assignment created.'
            : 'User-to-section assignment applied from an approved request.',
        old_values: null,
        new_values: this.assignmentSnapshot(saved, section),
      },
      manager,
    );

    const withRelations = await this.loadWithRelations(manager, saved.id);
    return toAssignmentResponse(withRelations);
  }

  /**
   * Internal method for an already-approved assignment request.
   *
   * Must only be called by the Assignment Request workflow after its
   * approval rules have been verified. No direct transfer route is exposed.
   */
  async transferUser(
    input: {
      userId: number;
      targetSectionId: number;
      isResponsibleOfficer?: boolean;
      startDate?: Date | string;
      reason: string;
      actorUserId: number;
      assignmentRequestId: number;
    },
    transactionManager?: EntityManager,
  ): Promise<UserSectionAssignmentResponseDto> {
    return this.withManager(transactionManager, async (manager) => {
      const { startDate } = resolveAssignmentDateRange(
        input.startDate,
        undefined,
      );
      const user = await this.getActiveUser(manager, input.userId, true);
      const actor = await this.getActiveUser(manager, input.actorUserId);
      const targetSection = await this.getSection(
        manager,
        input.targetSectionId,
        true,
      );

      this.validateReason(input.reason);

      if (!input.assignmentRequestId) {
        throw new BadRequestException(
          'An approved assignment request ID is required.',
        );
      }

      await this.ensureRequestNotApplied(
        manager,
        input.assignmentRequestId,
      );

      // Cross-department Officer transfers must be coordinated with
      // UserDepartmentAssignmentsService in a single transaction (Step 2).
      if (Number(user.departmentId) !== Number(targetSection.department_id)) {
        throw new BadRequestException(
          'Cross-department transfers must be processed through the combined department and section assignment workflow.',
        );
      }

      if (!targetSection.is_active) {
        throw new BadRequestException(
          'The target Section must be active for an operational transfer.',
        );
      }

      this.validateUserForSection(
        user,
        targetSection,
        !!input.isResponsibleOfficer,
      );

      const currentAssignment = await manager
        .getRepository(UserSectionAssignment)
        .createQueryBuilder('assignment')
        .setLock('pessimistic_write')
        .where('assignment.user_id = :userId', { userId: user.id })
        .andWhere('assignment.end_date IS NULL')
        .getOne();

      if (!currentAssignment) {
        throw new BadRequestException(
          'The user does not have an active Section assignment.',
        );
      }

      await assertApprovedRequestApplication(manager, {
        requestId: input.assignmentRequestId,
        reviewerUserId: input.actorUserId,
        requestType: AssignmentRequestType.SECTION_ASSIGNMENT,
        action: AssignmentRequestAction.TRANSFER,
        userId: input.userId,
        targetSectionId: input.targetSectionId,
        assignmentId: Number(currentAssignment.id),
      });

      if (Number(currentAssignment.section_id) === Number(targetSection.id)) {
        throw new BadRequestException(
          'The user is already assigned to the target Section.',
        );
      }

      const sourceSection = await this.getSection(
        manager,
        currentAssignment.section_id,
        true,
      );

      // Do not leave an active Section without its required Staff member.
      if (user.role?.code === STAFF && sourceSection.is_active) {
        const staffCount = await this.countActiveStaff(
          manager,
          sourceSection.id,
        );

        if (staffCount < MIN_ACTIVE_STAFF_PER_SECTION + 1) {
          throw new BadRequestException(
            'The last Staff member cannot be transferred out of an active Section.',
          );
        }
      }

      // A responsible Officer cannot leave an active Section until a
      // replacement has been assigned by the approval workflow (Step 4).
      if (
        currentAssignment.is_responsible_officer &&
        sourceSection.is_active
      ) {
        throw new BadRequestException(
          'Assign a replacement responsible Officer before transferring the current responsible Officer.',
        );
      }

      if (input.isResponsibleOfficer) {
        await this.ensureNoResponsibleOfficer(manager, targetSection.id);
      }

      // Close the old assignment without modifying its historical fields.
      const closedAt = new Date();

      const closeResult = await manager
        .createQueryBuilder()
        .update(UserSectionAssignment)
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

      const newAssignment = manager.create(UserSectionAssignment, {
        user_id: user.id,
        section_id: targetSection.id,
        start_date: startDate,
        end_date: null,
        is_responsible_officer: !!input.isResponsibleOfficer,
        assignment_source: AssignmentSource.APPROVED_REQUEST,
        change_reason: input.reason.trim(),
        assignment_request_id: input.assignmentRequestId,
        assigned_by: actor.id,
      });

      const saved = await manager.save(
        UserSectionAssignment,
        newAssignment,
      );

      await this.auditService.createCritical(
        {
          user_id: actor.id,
          action: 'USER_SECTION_TRANSFER',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: Number(saved.id),
          description: 'User Section assignment transferred after approval.',
          old_values: this.assignmentSnapshot(
            currentAssignment,
            sourceSection,
          ),
          new_values: this.assignmentSnapshot(saved, targetSection),
        },
        manager,
      );

      const withRelations = await this.loadWithRelations(manager, saved.id);
      return toAssignmentResponse(withRelations);
    });
  }

  /**
   * End an active assignment.
   *
   * The last active Staff member and an active Section's responsible Officer
   * cannot be removed without a replacement/transfer flow.
   */
  async deactivateAssignment(
    input: {
      assignmentId: number;
      reason: string;
      actorUserId: number;
      assignmentRequestId?: number;
    },
    transactionManager?: EntityManager,
  ): Promise<UserSectionAssignmentResponseDto> {
    return this.withManager(transactionManager, async (manager) => {
      const actor = await this.getActiveUser(manager, input.actorUserId);

      if (input.assignmentRequestId) {
        await assertApprovedRequestApplication(manager, {
          requestId: input.assignmentRequestId,
          reviewerUserId: input.actorUserId,
          requestType: AssignmentRequestType.SECTION_ASSIGNMENT,
          action: AssignmentRequestAction.UNASSIGN,
          assignmentId: input.assignmentId,
        });
      } else if (actor.role?.code !== SYSTEM_ADMINISTRATOR) {
        throw new ForbiddenException(
          'Only the System Administrator can deactivate a Section assignment.',
        );
      }

      this.validateReason(input.reason);

      const assignment = await manager
        .getRepository(UserSectionAssignment)
        .createQueryBuilder('assignment')
        .setLock('pessimistic_write')
        .where('assignment.id = :assignmentId', {
          assignmentId: input.assignmentId,
        })
        .andWhere('assignment.end_date IS NULL')
        .getOne();

      if (!assignment) {
        throw new NotFoundException(
          'Active Section assignment not found.',
        );
      }

      const section = await this.getSection(
        manager,
        assignment.section_id,
        true,
      );
      const assignedUser = await manager
        .getRepository(User)
        .createQueryBuilder('user')
        .leftJoinAndSelect('user.role', 'role')
        .where('user.id = :userId', { userId: assignment.user_id })
        .getOne();

      if (assignedUser?.role?.code === STAFF && section.is_active) {
        const staffCount = await this.countActiveStaff(manager, section.id);

        if (staffCount <= MIN_ACTIVE_STAFF_PER_SECTION) {
          throw new BadRequestException(
            'The last Staff member cannot be unassigned from an active Section.',
          );
        }
      }

      if (assignment.is_responsible_officer && section.is_active) {
        throw new BadRequestException(
          'Assign a replacement responsible Officer before deactivating this assignment.',
        );
      }

      const endedAt = new Date();
      // Capture the pre-change state before mutating the in-memory entity.
      const oldValues = this.assignmentSnapshot(assignment, section);

      const closeResult = await manager
        .createQueryBuilder()
        .update(UserSectionAssignment)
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

      await this.auditService.createCritical(
        {
          user_id: actor.id,
          action: 'USER_SECTION_DEACTIVATION',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: Number(assignment.id),
          description: input.reason.trim(),
          old_values: oldValues,
          new_values: {
            assignment_id: assignment.id,
            user_id: assignment.user_id,
            section_id: assignment.section_id,
            end_date: endedAt,
            is_active: false,
            reason: input.reason.trim(),
            assigned_by: actor.id,
            assignment_request_id: input.assignmentRequestId ?? null,
          },
        },
        manager,
      );

      const withRelations = await this.loadWithRelations(
        manager,
        assignment.id,
      );
      return toAssignmentResponse(withRelations);
    });
  }

  /**
   * Validate that a Section has the required staffing before activation.
   * Reused by SectionsService within the same transaction.
   */
  async validateSectionStaffing(
    sectionId: number,
    manager?: EntityManager,
  ) {
    const repository = manager
      ? manager.getRepository(UserSectionAssignment)
      : this.assignmentRepository;

    const staffCount = await this.countActiveStaff(
      manager ?? this.dataSource.manager,
      sectionId,
      repository,
    );

    const responsibleOfficerCount = await this.countActiveResponsibleOfficers(
      manager ?? this.dataSource.manager,
      sectionId,
      repository,
    );

    if (staffCount < MIN_ACTIVE_STAFF_PER_SECTION) {
      throw new BadRequestException(
        'A Section must have at least one active Staff member.',
      );
    }

    if (responsibleOfficerCount !== 1) {
      throw new BadRequestException(
        'A Section must have exactly one active responsible Officer.',
      );
    }

    return {
      staffCount,
      responsibleOfficerCount,
    };
  }

  /**
   * Build a history query that loads only safe user columns for every
   * related user (assignee and assigner) plus their role code.
   */
  private buildHistoryQuery(
    manager?: EntityManager,
  ): SelectQueryBuilder<UserSectionAssignment> {
    const repository = manager
      ? manager.getRepository(UserSectionAssignment)
      : this.assignmentRepository;

    return repository
      .createQueryBuilder('assignment')
      .leftJoinAndSelect('assignment.section', 'section')
      .leftJoinAndSelect('section.department', 'department')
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
  ): Promise<UserSectionAssignment> {
    const assignment = await this.buildHistoryQuery(manager)
      .andWhere('assignment.id = :id', { id })
      .getOne();

    if (!assignment) {
      throw new NotFoundException('Assignment not found.');
    }

    return assignment;
  }

  private async paginate(
    qb: SelectQueryBuilder<UserSectionAssignment>,
    page: number,
    limit: number,
  ): Promise<PaginatedAssignmentResponseDto> {
    qb.orderBy('assignment.start_date', 'DESC')
      .addOrderBy('assignment.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    const totalPages = Math.ceil(total / limit);

    return toPaginatedAssignmentResponse(items, {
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
    // DATETIME columns are compared with UTCwall-clock literals.
    return date.toISOString().slice(0, 19).replace('T', ' ');
  }

  private applyDateFilters(
    qb: SelectQueryBuilder<UserSectionAssignment>,
    query: AssignmentHistoryQueryDto,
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
    qb: SelectQueryBuilder<UserSectionAssignment>,
    actor: AssignmentActor,
    filters: {
      userId?: number;
      sectionId?: number;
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
      qb.andWhere('section.department_id = :actorDepartmentId', {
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

      qb.andWhere('section.department_id = :filterDepartmentId', {
        filterDepartmentId: filters.departmentId,
      });
    }

    if (filters.sectionId !== undefined) {
      const section = await this.assignmentRepository.manager
        .getRepository(Section)
        .findOne({ where: { id: filters.sectionId } });

      if (!section) {
        throw new NotFoundException('Section not found.');
      }

      if (
        !unrestricted &&
        Number(section.department_id) !== Number(actor.departmentId)
      ) {
        throw new ForbiddenException(
          'The requested Section is outside your permitted scope.',
        );
      }

      qb.andWhere('assignment.section_id = :filterSectionId', {
        filterSectionId: filters.sectionId,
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

  private async getSection(
    manager: EntityManager,
    sectionId: number,
    lock = false,
  ): Promise<Section> {
    const query = manager
      .getRepository(Section)
      .createQueryBuilder('section')
      .where('section.id = :sectionId', { sectionId });

    if (lock) {
      query.setLock('pessimistic_write');
    }

    const section = await query.getOne();

    if (!section) {
      throw new NotFoundException('Section not found.');
    }

    return section;
  }

  private validateUserForSection(
    user: User,
    section: Section,
    isResponsibleOfficer: boolean,
  ): void {
    if (Number(user.departmentId) !== Number(section.department_id)) {
      throw new BadRequestException(
        'The user and Section must belong to the same Department.',
      );
    }

    if (isResponsibleOfficer && user.role?.code !== OFFICER) {
      throw new BadRequestException(
        'Only an Officer can be assigned as the responsible Officer.',
      );
    }

    if (
      user.role?.code === SYSTEM_ADMINISTRATOR ||
      user.role?.code === 'executive_officer' ||
      user.role?.code === 'assistant_secretary'
    ) {
      throw new BadRequestException(
        'This role cannot be assigned to an operational Section.',
      );
    }

    if (![OFFICER, STAFF].includes(user.role?.code)) {
      throw new BadRequestException(
        'Only Officers and Staff can be assigned to a Section.',
      );
    }
  }

  private async ensureNoActiveAssignment(
    manager: EntityManager,
    userId: number,
  ): Promise<void> {
    const existing = await manager
      .getRepository(UserSectionAssignment)
      .createQueryBuilder('assignment')
      .setLock('pessimistic_write')
      .where('assignment.user_id = :userId', { userId })
      .andWhere('assignment.end_date IS NULL')
      .getOne();

    if (existing) {
      throw new BadRequestException(
        'The user already has an active Section assignment.',
      );
    }
  }

  private async ensureNoResponsibleOfficer(
    manager: EntityManager,
    sectionId: number,
  ): Promise<void> {
    const existing = await manager
      .getRepository(UserSectionAssignment)
      .createQueryBuilder('assignment')
      .setLock('pessimistic_write')
      .where('assignment.section_id = :sectionId', { sectionId })
      .andWhere('assignment.end_date IS NULL')
      .andWhere('assignment.is_responsible_officer = :responsible', {
        responsible: true,
      })
      .getOne();

    if (existing) {
      throw new BadRequestException(
        'This Section already has an active responsible Officer.',
      );
    }
  }

  private async countActiveStaff(
    manager: EntityManager,
    sectionId: number,
    repository?: Repository<UserSectionAssignment>,
  ): Promise<number> {
    const repo =
      repository ?? manager.getRepository(UserSectionAssignment);

    return repo
      .createQueryBuilder('assignment')
      .innerJoin('assignment.user', 'user')
      .innerJoin('user.role', 'role')
      .where('assignment.section_id = :sectionId', { sectionId })
      .andWhere('assignment.end_date IS NULL')
      .andWhere('user.isActive = :active', { active: true })
      .andWhere('role.code = :roleCode', { roleCode: STAFF })
      .getCount();
  }

  private async countActiveResponsibleOfficers(
    manager: EntityManager,
    sectionId: number,
    repository?: Repository<UserSectionAssignment>,
  ): Promise<number> {
    const repo =
      repository ?? manager.getRepository(UserSectionAssignment);

    return repo
      .createQueryBuilder('assignment')
      .innerJoin('assignment.user', 'user')
      .innerJoin('user.role', 'role')
      .where('assignment.section_id = :sectionId', { sectionId })
      .andWhere('assignment.end_date IS NULL')
      .andWhere('assignment.is_responsible_officer = :responsible', {
        responsible: true,
      })
      .andWhere('user.isActive = :active', { active: true })
      .andWhere('role.code = :roleCode', { roleCode: OFFICER })
      .getCount();
  }

  /** Audit payloads contain identifiers and safe metadata only. */
  private assignmentSnapshot(
    assignment: UserSectionAssignment,
    section?: Section,
  ): Record<string, any> {
    return {
      assignment_id: assignment.id,
      user_id: assignment.user_id,
      section: section
        ? {
            id: section.id,
            name: section.name,
            code: section.code,
          }
        : { id: assignment.section_id },
      start_date: assignment.start_date,
      end_date: assignment.end_date ?? null,
      is_active: assignment.end_date == null,
      is_responsible_officer: assignment.is_responsible_officer,
      assignment_source: assignment.assignment_source,
      change_reason: assignment.change_reason,
      assignment_request_id: assignment.assignment_request_id ?? null,
      assigned_by: assignment.assigned_by,
    };
  }

  private async ensureRequestNotApplied(
    manager: EntityManager,
    assignmentRequestId: number,
  ): Promise<void> {
    const existing = await manager
      .getRepository(UserSectionAssignment)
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

  private validateReason(reason: string): void {
    if (!reason || !reason.trim()) {
      throw new BadRequestException(
        'A reason is required for Section assignment changes.',
      );
    }

    if (reason.trim().length > 500) {
      throw new BadRequestException(
        'The reason must not exceed 500 characters.',
      );
    }
  }
}
