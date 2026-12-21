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
import { UsersService } from '../users/users.service';
import { UserDepartmentAssignment } from '../user-department-assignments/user-department-assignment.entity/user-department-assignment.entity';
import { UserDepartmentAssignmentsService } from '../user-department-assignments/user-department-assignments.service';
import { UserSectionAssignment } from '../user-section-assignments/user-section-assignment.entity/user-section-assignment.entity';
import { UserSectionAssignmentsService } from '../user-section-assignments/user-section-assignments.service';
import { AssistantSecretaryMapping } from '../assistant-secretary-mappings/assistant-secretary-mapping.entity/assistant-secretary-mapping.entity';
import { AssistantSecretaryMappingsService } from '../assistant-secretary-mappings/assistant-secretary-mappings.service';

import {
  AssignmentRequestAction,
  AssignmentRequestStatus,
  AssignmentRequestType,
} from './assignment-request.enums';
import { AssignmentRequest } from './assignment-request.entity/assignment-request.entity';
import { AssignmentRequestStatusHistory } from './assignment-request.entity/assignment-request-status-history.entity/assignment-request-status-history.entity';
import { AssignmentRequestHistoryQueryDto } from './dto/assignment-request-history-query.dto/assignment-request-history-query.dto';
import { AssignmentRequestScopeQueryDto } from './dto/assignment-request-scope-query.dto/assignment-request-scope-query.dto';
import { AssignmentRequestDetailedResponseDto } from './dto/assignment-request-detailed-response.dto/assignment-request-detailed-response.dto';
import {
  AssignmentRequestResponseDto,
  PaginatedAssignmentRequestResponseDto,
} from './dto/assignment-request-response.dto/assignment-request-response.dto';
import {
  toAssignmentRequestDetailedResponse,
  toAssignmentRequestResponse,
  toPaginatedAssignmentRequestResponse,
} from './assignment-request.mapper';

const SYSTEM_ADMINISTRATOR = 'system_administrator';
const EXECUTIVE_OFFICER = 'executive_officer';
const STAFF = 'staff';
const OFFICER = 'officer';
const ASSISTANT_SECRETARY = 'assistant_secretary';
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const AUDIT_ENTITY_TYPE = 'assignment_request';

/** Minimal actor context supplied by the authenticated request. */
export interface AssignmentRequestActor {
  userId: number;
  roleCode: string;
  departmentId: number | null;
}

interface DateRange {
  dayStartUtc: string;
  dayEndExclusiveUtc: string;
}

interface CreateRequestInput {
  requestType: AssignmentRequestType;
  action: AssignmentRequestAction;
  userId?: number;
  externalFullName?: string;
  externalEmail?: string;
  externalUsername?: string;
  targetDepartmentId?: number;
  targetSectionId?: number;
  assignmentId?: number;
  mappingId?: number;
  isResponsibleOfficer?: boolean;
  reason: string;
  notes?: string;
  approvalEvidence?: string;
}

interface ResolvedRequestTargets {
  sourceDepartmentId: number | null;
  targetDepartmentId: number | null;
  sourceSectionId: number | null;
  targetSectionId: number | null;
  assignmentId: number | null;
  mappingId: number | null;
  isResponsibleOfficer: boolean | null;
}

@Injectable()
export class AssignmentRequestsService {
  constructor(
    @InjectRepository(AssignmentRequest)
    private readonly requestRepository: Repository<AssignmentRequest>,
    @InjectRepository(AssignmentRequestStatusHistory)
    private readonly statusHistoryRepository: Repository<AssignmentRequestStatusHistory>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly departmentAssignmentsService: UserDepartmentAssignmentsService,
    private readonly sectionAssignmentsService: UserSectionAssignmentsService,
    private readonly mappingService: AssistantSecretaryMappingsService,
    private readonly usersService: UsersService,
  ) {}

  // ---------------------------------------------------------------------------
  // Reads
  // ---------------------------------------------------------------------------

  /** Requests where the authenticated user is the subject or the requester. */
  async findMyHistory(
    userId: number,
    query: AssignmentRequestHistoryQueryDto,
  ): Promise<PaginatedAssignmentRequestResponseDto> {
    const { page, limit } = this.normalizePagination(query);
    const qb = this.buildHistoryQuery();

    qb.andWhere(
      '(request.user_id = :selfUserId OR request.requested_by = :selfUserId)',
      { selfUserId: userId },
    );
    this.applyFilters(qb, query);

    return this.paginate(qb, page, limit);
  }

  async findMyHistoryById(
    userId: number,
    requestId: number,
  ): Promise<AssignmentRequestResponseDto> {
    const qb = this.buildHistoryQuery()
      .andWhere('request.id = :requestId', { requestId })
      .andWhere(
        '(request.user_id = :selfUserId OR request.requested_by = :selfUserId)',
        { selfUserId: userId },
      );

    return this.loadDetail(qb);
  }

  async findScoped(
    actor: AssignmentRequestActor,
    query: AssignmentRequestScopeQueryDto,
  ): Promise<PaginatedAssignmentRequestResponseDto> {
    const { page, limit } = this.normalizePagination(query);
    const qb = this.buildHistoryQuery();

    await this.applyScopeFilters(qb, actor, query);
    this.applyFilters(qb, query);

    return this.paginate(qb, page, limit);
  }

  async findScopedById(
    actor: AssignmentRequestActor,
    requestId: number,
    query: AssignmentRequestScopeQueryDto,
  ): Promise<AssignmentRequestResponseDto> {
    const qb = this.buildHistoryQuery().andWhere('request.id = :requestId', {
      requestId,
    });

    await this.applyScopeFilters(qb, actor, query);

    return this.loadDetail(qb);
  }

  /**
   * Dedicated route for official approval evidence. Generic list/self/detail
   * responses never include this field. Role and Department scope checks are
   * applied in addition to the controller's RolesGuard.
   */
  async findEvidenceById(
    actor: AssignmentRequestActor,
    requestId: number,
  ): Promise<AssignmentRequestDetailedResponseDto> {
    if (
      actor.roleCode !== SYSTEM_ADMINISTRATOR &&
      actor.roleCode !== ASSISTANT_SECRETARY
    ) {
      throw new ForbiddenException(
        'Official approval evidence is restricted to the System Administrator and relevant Department Assistant Secretaries.',
      );
    }

    const actorUser = await this.getActiveUser(
      this.requestRepository.manager,
      actor.userId,
    );

    if (actorUser.role?.code !== actor.roleCode) {
      throw new ForbiddenException(
        'The authenticated role does not match the current user record.',
      );
    }

    const qb = this.buildHistoryQuery().andWhere('request.id = :requestId', {
      requestId,
    });

    await this.applyScopeFilters(qb, actor, {});

    const request = await qb.getOne();

    if (!request) {
      throw new NotFoundException('Assignment request not found.');
    }

    const history = await this.loadStatusHistory(undefined, request.id);
    return toAssignmentRequestDetailedResponse(request, history);
  }

  private async loadDetail(
    qb: SelectQueryBuilder<AssignmentRequest>,
    manager?: EntityManager,
    requestId?: number,
  ): Promise<AssignmentRequestResponseDto> {
    if (requestId !== undefined) {
      qb.andWhere('request.id = :detailRequestId', {
        detailRequestId: requestId,
      });
    }

    const request = await qb.getOne();

    if (!request) {
      throw new NotFoundException('Assignment request not found.');
    }

    const history = await this.loadStatusHistory(manager, request.id);
    return toAssignmentRequestResponse(request, history);
  }

  private buildHistoryQuery(
    manager?: EntityManager,
  ): SelectQueryBuilder<AssignmentRequest> {
    const repository = manager
      ? manager.getRepository(AssignmentRequest)
      : this.requestRepository;

    return repository
      .createQueryBuilder('request')
      .leftJoin('request.user', 'targetUser')
      .addSelect(this.safeUserSelect('targetUser'))
      .leftJoin('targetUser.role', 'targetUserRole')
      .addSelect(['targetUserRole.id', 'targetUserRole.code'])
      .leftJoin('request.requester', 'requester')
      .addSelect(this.safeUserSelect('requester'))
      .leftJoin('requester.role', 'requesterRole')
      .addSelect(['requesterRole.id', 'requesterRole.code'])
      .leftJoin('request.reviewer', 'reviewer')
      .addSelect(this.safeUserSelect('reviewer'))
      .leftJoin('reviewer.role', 'reviewerRole')
      .addSelect(['reviewerRole.id', 'reviewerRole.code'])
      .leftJoin('request.cancelledBy', 'cancelledBy')
      .addSelect(this.safeUserSelect('cancelledBy'))
      .leftJoin('cancelledBy.role', 'cancelledByRole')
      .addSelect(['cancelledByRole.id', 'cancelledByRole.code'])
      .leftJoin('request.appliedBy', 'appliedBy')
      .addSelect(this.safeUserSelect('appliedBy'))
      .leftJoin('appliedBy.role', 'appliedByRole')
      .addSelect(['appliedByRole.id', 'appliedByRole.code'])
      .leftJoin('request.lastActor', 'lastActor')
      .addSelect(this.safeUserSelect('lastActor'))
      .leftJoin('lastActor.role', 'lastActorRole')
      .addSelect(['lastActorRole.id', 'lastActorRole.code'])
      .leftJoin('request.evidenceVerifier', 'evidenceVerifier')
      .addSelect(this.safeUserSelect('evidenceVerifier'))
      .leftJoin('evidenceVerifier.role', 'evidenceVerifierRole')
      .addSelect(['evidenceVerifierRole.id', 'evidenceVerifierRole.code'])
      .leftJoinAndSelect('request.sourceDepartment', 'sourceDepartment')
      .leftJoinAndSelect('request.targetDepartment', 'targetDepartment')
      .leftJoinAndSelect('request.sourceSection', 'sourceSection')
      .leftJoinAndSelect('request.targetSection', 'targetSection');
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

  private async loadStatusHistory(
    manager: EntityManager | undefined,
    requestId: number,
  ): Promise<AssignmentRequestStatusHistory[]> {
    const repository = manager
      ? manager.getRepository(AssignmentRequestStatusHistory)
      : this.statusHistoryRepository;

    return repository
      .createQueryBuilder('history')
      .leftJoin('history.actor', 'historyActor')
      .addSelect(this.safeUserSelect('historyActor'))
      .leftJoin('historyActor.role', 'historyActorRole')
      .addSelect(['historyActorRole.id', 'historyActorRole.code'])
      .where('history.request_id = :requestId', { requestId })
      .orderBy('history.created_at', 'ASC')
      .addOrderBy('history.id', 'ASC')
      .getMany();
  }

  private applyFilters(
    qb: SelectQueryBuilder<AssignmentRequest>,
    query: AssignmentRequestHistoryQueryDto,
  ): void {
    this.applyDateFilters(qb, query);

    if (query.status !== undefined) {
      qb.andWhere('request.status = :filterStatus', {
        filterStatus: query.status,
      });
    }

    if (query.request_type !== undefined) {
      qb.andWhere('request.request_type = :filterType', {
        filterType: query.request_type,
      });
    }

    if (query.action !== undefined) {
      qb.andWhere('request.action = :filterAction', {
        filterAction: query.action,
      });
    }
  }

  private async applyScopeFilters(
    qb: SelectQueryBuilder<AssignmentRequest>,
    actor: AssignmentRequestActor,
    filters: AssignmentRequestScopeQueryDto,
  ): Promise<void> {
    const unrestricted = actor.roleCode === SYSTEM_ADMINISTRATOR;

    if (!unrestricted && !actor.departmentId) {
      throw new ForbiddenException(
        'Your account has no Department scope for assignment requests.',
      );
    }

    if (actor.roleCode === STAFF) {
      if (
        filters.user_id !== undefined &&
        Number(filters.user_id) !== Number(actor.userId)
      ) {
        throw new ForbiddenException(
          'Staff members may only view their own assignment requests.',
        );
      }

      qb.andWhere('request.user_id = :actorUserId', {
        actorUserId: actor.userId,
      });
    } else if (!unrestricted) {
      qb.andWhere(
        '(' +
          'request.source_department_id = :actorDepartmentId OR ' +
          'request.target_department_id = :actorDepartmentId OR ' +
          'targetUser.departmentId = :actorDepartmentId' +
          ')',
        { actorDepartmentId: actor.departmentId },
      );
    }

    if (filters.department_id !== undefined) {
      if (
        !unrestricted &&
        Number(filters.department_id) !== Number(actor.departmentId)
      ) {
        throw new ForbiddenException(
          'The requested Department is outside your permitted scope.',
        );
      }

      qb.andWhere(
        '(request.source_department_id = :filterDepartmentId OR request.target_department_id = :filterDepartmentId)',
        { filterDepartmentId: filters.department_id },
      );
    }

    if (filters.section_id !== undefined) {
      const section = await this.requestRepository.manager
        .getRepository(Section)
        .findOne({ where: { id: filters.section_id } });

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

      qb.andWhere(
        '(request.source_section_id = :filterSectionId OR request.target_section_id = :filterSectionId)',
        { filterSectionId: filters.section_id },
      );
    }

    if (filters.user_id !== undefined) {
      const targetUser = await this.requestRepository.manager
        .getRepository(User)
        .findOne({ where: { id: filters.user_id } });

      if (!targetUser) {
        throw new NotFoundException('User not found.');
      }

      if (
        actor.roleCode === STAFF &&
        Number(targetUser.id) !== Number(actor.userId)
      ) {
        throw new ForbiddenException(
          'Staff members may only view their own assignment requests.',
        );
      }

      if (
        !unrestricted &&
        Number(targetUser.departmentId) !== Number(actor.departmentId)
      ) {
        throw new ForbiddenException(
          'The requested User is outside your permitted scope.',
        );
      }

      qb.andWhere('request.user_id = :filterUserId', {
        filterUserId: filters.user_id,
      });
    }

    if (filters.requester_id !== undefined) {
      const requester = await this.requestRepository.manager
        .getRepository(User)
        .findOne({ where: { id: filters.requester_id } });

      if (!requester) {
        throw new NotFoundException('Requester not found.');
      }

      if (
        !unrestricted &&
        Number(requester.departmentId) !== Number(actor.departmentId)
      ) {
        throw new ForbiddenException(
          'The requested Requester is outside your permitted scope.',
        );
      }

      qb.andWhere('request.requested_by = :filterRequesterId', {
        filterRequesterId: filters.requester_id,
      });
    }
  }

  private async paginate(
    qb: SelectQueryBuilder<AssignmentRequest>,
    page: number,
    limit: number,
  ): Promise<PaginatedAssignmentRequestResponseDto> {
    qb.orderBy('request.requested_at', 'DESC')
      .addOrderBy('request.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    const totalPages = Math.ceil(total / limit);

    return toPaginatedAssignmentRequestResponse(items, {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    });
  }

  // ---------------------------------------------------------------------------
  // Mutations
  // ---------------------------------------------------------------------------

  async create(
    input: CreateRequestInput,
    actor: AssignmentRequestActor,
  ): Promise<AssignmentRequestResponseDto> {
    this.validateReason(input.reason, 'A reason is required for an assignment request.');
    this.validateNotes(input.notes);

    this.validateExternalSubmissionInput(input);

    if (
      !this.hasSubjectUser(input.userId) &&
      actor.roleCode !== ASSISTANT_SECRETARY
    ) {
      throw new ForbiddenException(
        'Only a Department Assistant Secretary may submit external Officer entry.',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const actorUser = await this.getActiveUser(manager, actor.userId);
      const targetUser = this.hasSubjectUser(input.userId)
        ? await this.getActiveUser(manager, input.userId as number)
        : this.buildProvisionalOfficer(input);
      const resolved = await this.validateSubmission(manager, targetUser, input);

      await this.assertSubmissionScope(
        manager,
        actor,
        actorUser,
        targetUser,
        resolved,
        input,
      );
      await this.ensureNoDuplicatePending(manager, input);

      const now = new Date();
      const request = manager.create(AssignmentRequest, {
        request_type: input.requestType,
        action: input.action,
        status: AssignmentRequestStatus.PENDING,
        // Provisional external officers use the id=0 sentinel; persist NULL.
        user_id: this.toNullableUserId(targetUser.id),
        external_officer_full_name: this.normalizeOptionalText(
          input.externalFullName,
        ),
        external_officer_email: this.normalizeEmail(input.externalEmail),
        external_officer_username: this.normalizeOptionalText(
          input.externalUsername,
        ),
        source_department_id: resolved.sourceDepartmentId,
        target_department_id: resolved.targetDepartmentId,
        source_section_id: resolved.sourceSectionId,
        target_section_id: resolved.targetSectionId,
        assignment_id: resolved.assignmentId,
        mapping_id: resolved.mappingId,
        is_responsible_officer: resolved.isResponsibleOfficer,
        reason: input.reason.trim(),
        notes: this.normalizeNotes(input.notes),
        approval_evidence: this.normalizeEvidence(input.approvalEvidence),
        evidence_verified_by: null,
        evidence_verified_at: null,
        decision_reason: null,
        decision_notes: null,
        requested_by: actorUser.id,
        requested_at: now,
        reviewed_by: null,
        reviewed_at: null,
        cancelled_by: null,
        cancelled_at: null,
        applied_by: null,
        applied_at: null,
        applied_record_id: null,
        last_actor_id: actorUser.id,
      });

      const saved = await manager.save(AssignmentRequest, request);

      await this.recordStatusChange(
        manager,
        saved.id,
        null,
        AssignmentRequestStatus.PENDING,
        actorUser.id,
        input.reason.trim(),
        input.notes,
      );

      await this.auditService.createCritical(
        {
          user_id: actorUser.id,
          action: 'ASSIGNMENT_REQUEST_CREATED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: saved.id,
          description: 'Assignment request submitted.',
          old_values: null,
          new_values: this.requestSnapshot(saved),
        },
        manager,
      );

      return this.loadDetail(this.buildHistoryQuery(manager), manager, saved.id);
    });
  }

  async approve(
    requestId: number,
    actor: AssignmentRequestActor,
    reason: string,
    notes?: string,
  ): Promise<AssignmentRequestResponseDto> {
    this.validateReason(reason, 'An approval reason is required.');
    this.validateNotes(notes);

    return this.dataSource.transaction(async (manager) => {
      const reviewer = await this.getActiveUser(manager, actor.userId);
      const request = await this.getRequestForDecision(manager, requestId);
      this.assertPending(request);

      let targetUser: User;
      if (request.user_id === null) {
        this.validateExternalSubmissionInput({
          requestType: request.request_type,
          action: request.action,
          externalFullName: request.external_officer_full_name ?? undefined,
          externalEmail: request.external_officer_email ?? undefined,
          externalUsername: request.external_officer_username ?? undefined,
          targetDepartmentId: request.target_department_id ?? undefined,
          reason: request.reason,
          approvalEvidence: request.approval_evidence ?? undefined,
        });
        targetUser = this.buildProvisionalOfficer({
          requestType: request.request_type,
          action: request.action,
          externalFullName: request.external_officer_full_name ?? undefined,
          externalEmail: request.external_officer_email ?? undefined,
          externalUsername: request.external_officer_username ?? undefined,
          targetDepartmentId: request.target_department_id ?? undefined,
          reason: request.reason,
        });
      } else {
        targetUser = await this.getActiveUser(manager, request.user_id);
      }

      await this.assertReviewer(manager, reviewer, actor, request, targetUser);

      try {
        await this.assertRequesterAuthorityAtDecision(
          manager,
          request,
          targetUser,
        );
      } catch (error) {
        // Write the blocked-decision reason outside the decision transaction:
        // throwing rolls back the request and status-history writes, but the
        // audit trail must still show why approval was refused.
        await this.auditService.create({
          user_id: actor.userId,
          action: 'ASSIGNMENT_REQUEST_APPROVAL_BLOCKED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: request.id,
          description: 'Approval blocked by requester revalidation.',
          old_values: {
            status: request.status,
            requested_by: request.requested_by,
          },
          new_values: {
            status: request.status,
            requested_by: request.requested_by,
            reason: error instanceof Error ? error.message : String(error),
          },
        });
        throw error;
      }

      if (request.applied_at || request.applied_record_id) {
        throw new ConflictException(
          'This assignment request has already been applied.',
        );
      }
      await this.ensureNotApplied(manager, request.id);

      if (request.user_id === null) {
        const provisioned = await this.usersService.provisionExternalOfficer(
          {
            fullName: request.external_officer_full_name as string,
            email: request.external_officer_email as string,
            username: request.external_officer_username ?? undefined,
            departmentId: this.requireId(
              request.target_department_id,
              'The external Officer request has no target Department.',
            ),
          },
          reviewer.id,
          manager,
        );
        targetUser = await this.getProvisionedUserForApproval(
          manager,
          provisioned.id,
        );
        request.user_id = targetUser.id;
        await manager.save(AssignmentRequest, request);
      }

      await this.revalidateForApproval(manager, request, targetUser);

      const now = new Date();
      const verifiedBy = this.isExternalOfficerEntry(
        targetUser,
        this.resolveRequestTargets(request),
        request.request_type,
        request.action,
      )
        ? reviewer.id
        : null;

      // Mark the decision before applying so domain services can bind the
      // ledger write to this reviewed, approved request.
      request.status = AssignmentRequestStatus.APPROVED;
      request.reviewed_by = reviewer.id;
      request.reviewed_at = now;
      request.evidence_verified_by = verifiedBy;
      request.evidence_verified_at = verifiedBy ? now : null;
      request.decision_reason = reason.trim();
      request.decision_notes = this.normalizeNotes(notes);
      request.last_actor_id = reviewer.id;
      await manager.save(AssignmentRequest, request);

      const appliedRecordId = await this.applyLinkedMutation(
        manager,
        request,
        reviewer.id,
      );

      request.applied_by = reviewer.id;
      request.applied_at = new Date();
      request.applied_record_id = appliedRecordId;
      await manager.save(AssignmentRequest, request);

      await this.recordStatusChange(
        manager,
        request.id,
        AssignmentRequestStatus.PENDING,
        AssignmentRequestStatus.APPROVED,
        reviewer.id,
        null,
        notes,
      );

      await this.auditService.createCritical(
        {
          user_id: reviewer.id,
          action: 'ASSIGNMENT_REQUEST_APPROVED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: request.id,
          description: 'Assignment request approved and applied.',
          old_values: {
            status: AssignmentRequestStatus.PENDING,
            applied_record_id: null,
          },
          new_values: {
            ...this.requestSnapshot(request),
            applied_record_id: appliedRecordId,
          },
        },
        manager,
      );

      return this.loadDetail(this.buildHistoryQuery(manager), manager, request.id);
    });
  }

  async reject(
    requestId: number,
    actor: AssignmentRequestActor,
    reason: string,
    notes?: string,
  ): Promise<AssignmentRequestResponseDto> {
    this.validateReason(reason, 'A rejection reason is required.');
    this.validateNotes(notes);

    return this.dataSource.transaction(async (manager) => {
      const reviewer = await this.getActiveUser(manager, actor.userId);
      const request = await this.getRequestForDecision(manager, requestId);
      this.assertPending(request);
      const targetUser =
        request.user_id === null
          ? this.buildProvisionalOfficer({
              requestType: request.request_type,
              action: request.action,
              externalFullName: request.external_officer_full_name ?? undefined,
              externalEmail: request.external_officer_email ?? undefined,
              externalUsername: request.external_officer_username ?? undefined,
              targetDepartmentId: request.target_department_id ?? undefined,
              reason: request.reason,
            })
          : await this.getActiveUser(manager, request.user_id);
      await this.assertReviewer(manager, reviewer, actor, request, targetUser);

      const now = new Date();
      request.status = AssignmentRequestStatus.REJECTED;
      request.reviewed_by = reviewer.id;
      request.reviewed_at = now;
      request.decision_reason = reason.trim();
      request.decision_notes = this.normalizeNotes(notes);
      request.last_actor_id = reviewer.id;
      await manager.save(AssignmentRequest, request);

      await this.recordStatusChange(
        manager,
        request.id,
        AssignmentRequestStatus.PENDING,
        AssignmentRequestStatus.REJECTED,
        reviewer.id,
        reason.trim(),
        notes,
      );

      await this.auditService.createCritical(
        {
          user_id: reviewer.id,
          action: 'ASSIGNMENT_REQUEST_REJECTED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: request.id,
          description: 'Assignment request rejected.',
          old_values: { status: AssignmentRequestStatus.PENDING },
          new_values: this.requestSnapshot(request),
        },
        manager,
      );

      return this.loadDetail(this.buildHistoryQuery(manager), manager, request.id);
    });
  }

  async cancel(
    requestId: number,
    actor: AssignmentRequestActor,
    reason: string,
    notes?: string,
  ): Promise<AssignmentRequestResponseDto> {
    this.validateReason(reason, 'A cancellation reason is required.');
    this.validateNotes(notes);

    return this.dataSource.transaction(async (manager) => {
      const actorUser = await this.getActiveUser(manager, actor.userId);
      const request = await this.getRequestForDecision(manager, requestId);
      this.assertPending(request);

      const isAdmin = actorUser.role?.code === SYSTEM_ADMINISTRATOR;
      if (!isAdmin && Number(request.requested_by) !== Number(actorUser.id)) {
        throw new ForbiddenException(
          'Only the requester or the System Administrator can cancel this request.',
        );
      }

      const now = new Date();
      request.status = AssignmentRequestStatus.CANCELLED;
      request.cancelled_by = actorUser.id;
      request.cancelled_at = now;
      request.decision_reason = reason.trim();
      request.decision_notes = this.normalizeNotes(notes);
      request.last_actor_id = actorUser.id;
      await manager.save(AssignmentRequest, request);

      await this.recordStatusChange(
        manager,
        request.id,
        AssignmentRequestStatus.PENDING,
        AssignmentRequestStatus.CANCELLED,
        actorUser.id,
        reason.trim(),
        notes,
      );

      await this.auditService.createCritical(
        {
          user_id: actorUser.id,
          action: 'ASSIGNMENT_REQUEST_CANCELLED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: request.id,
          description: 'Assignment request cancelled.',
          old_values: { status: AssignmentRequestStatus.PENDING },
          new_values: this.requestSnapshot(request),
        },
        manager,
      );

      return this.loadDetail(this.buildHistoryQuery(manager), manager, request.id);
    });
  }

  // ---------------------------------------------------------------------------
  // Submission validation
  // ---------------------------------------------------------------------------

  private async validateSubmission(
    manager: EntityManager,
    targetUser: User,
    input: CreateRequestInput,
  ): Promise<ResolvedRequestTargets> {
    const resolved: ResolvedRequestTargets = {
      sourceDepartmentId: null,
      targetDepartmentId: null,
      sourceSectionId: null,
      targetSectionId: null,
      assignmentId: null,
      mappingId: null,
      isResponsibleOfficer: null,
    };

    // Reject contradictory target fields instead of silently discarding a
    // manipulated Department or Section identifier.
    if (
      input.requestType === AssignmentRequestType.DEPARTMENT_ASSIGNMENT &&
      input.targetSectionId !== undefined
    ) {
      throw new BadRequestException(
        'target_section_id is not valid for a Department assignment request.',
      );
    }

    if (
      input.requestType === AssignmentRequestType.SECTION_ASSIGNMENT &&
      input.targetDepartmentId !== undefined
    ) {
      throw new BadRequestException(
        'target_department_id is not valid for a Section assignment request.',
      );
    }

    if (
      input.requestType === AssignmentRequestType.ASSISTANT_SECRETARY_MAPPING &&
      input.targetSectionId !== undefined
    ) {
      throw new BadRequestException(
        'target_section_id is not valid for an Assistant Secretary mapping request.',
      );
    }

    if (
      input.action === AssignmentRequestAction.UNASSIGN &&
      (input.targetDepartmentId !== undefined ||
        input.targetSectionId !== undefined)
    ) {
      throw new BadRequestException(
        'Target Department/Section fields are not valid for an unassign request.',
      );
    }

    const targetDepartment = input.targetDepartmentId
      ? await this.getActiveDepartment(manager, input.targetDepartmentId)
      : null;
    const targetSection = input.targetSectionId
      ? await this.getActiveSection(manager, input.targetSectionId)
      : null;

    switch (input.requestType) {
      case AssignmentRequestType.DEPARTMENT_ASSIGNMENT:
        await this.validateDepartmentSubmission(
          manager,
          targetUser,
          input,
          targetDepartment,
          resolved,
        );
        break;

      case AssignmentRequestType.SECTION_ASSIGNMENT:
        await this.validateSectionSubmission(
          manager,
          targetUser,
          input,
          targetSection,
          resolved,
        );
        break;

      case AssignmentRequestType.ASSISTANT_SECRETARY_MAPPING:
        await this.validateMappingSubmission(
          manager,
          targetUser,
          input,
          targetDepartment,
          resolved,
        );
        break;

      default:
        throw new BadRequestException('Unsupported assignment request type.');
    }

    if (
      this.isExternalOfficerEntry(
        targetUser,
        resolved,
        input.requestType,
        input.action,
      )
    ) {
      this.validateApprovalEvidence(
        input.approvalEvidence,
        'Official approval evidence is required for cross-department Officer entry.',
      );
    }

    return resolved;
  }

  private async validateDepartmentSubmission(
    manager: EntityManager,
    targetUser: User,
    input: CreateRequestInput,
    targetDepartment: Department | null,
    resolved: ResolvedRequestTargets,
  ): Promise<void> {
    const activeAssignment = await this.findActiveDepartmentAssignment(
      manager,
      targetUser.id,
    );

    switch (input.action) {
      case AssignmentRequestAction.ASSIGN:
        if (!targetDepartment) {
          throw new BadRequestException(
            'An active target Department is required for a Department assignment request.',
          );
        }

        if (activeAssignment) {
          throw new ConflictException(
            'The user already has an active Department assignment.',
          );
        }

        await this.assertNoConflictingActiveSection(
          manager,
          targetUser.id,
          targetDepartment.id,
        );
        resolved.targetDepartmentId = targetDepartment.id;
        break;

      case AssignmentRequestAction.TRANSFER:
        if (!targetDepartment) {
          throw new BadRequestException(
            'An active target Department is required for a Department transfer request.',
          );
        }

        if (!activeAssignment) {
          throw new BadRequestException(
            'The user does not have an active Department assignment.',
          );
        }

        this.assertMatchingRecordId(input.assignmentId, activeAssignment.id,
          'assignment_id does not match the active Department assignment.');

        if (Number(activeAssignment.department_id) === Number(targetDepartment.id)) {
          throw new BadRequestException(
            'The user is already assigned to the target Department.',
          );
        }

        await this.assertNoConflictingActiveSection(
          manager,
          targetUser.id,
          targetDepartment.id,
        );
        resolved.sourceDepartmentId = activeAssignment.department_id;
        resolved.targetDepartmentId = targetDepartment.id;
        resolved.assignmentId = Number(activeAssignment.id);
        break;

      case AssignmentRequestAction.UNASSIGN:
        if (!activeAssignment) {
          throw new BadRequestException(
            'The user does not have an active Department assignment.',
          );
        }

        this.assertMatchingRecordId(input.assignmentId, activeAssignment.id,
          'assignment_id does not match the active Department assignment.');

        await this.assertNoActiveSectionInDepartment(
          manager,
          targetUser.id,
          activeAssignment.department_id,
        );
        resolved.sourceDepartmentId = activeAssignment.department_id;
        resolved.assignmentId = Number(activeAssignment.id);
        break;

      default:
        throw new BadRequestException('Unsupported assignment request action.');
    }
  }

  private async validateSectionSubmission(
    manager: EntityManager,
    targetUser: User,
    input: CreateRequestInput,
    targetSection: Section | null,
    resolved: ResolvedRequestTargets,
  ): Promise<void> {
    const activeAssignment = await this.findActiveSectionAssignment(
      manager,
      targetUser.id,
    );

    if (
      input.action === AssignmentRequestAction.UNASSIGN &&
      (input.isResponsibleOfficer !== undefined ||
        input.mappingId !== undefined)
    ) {
      throw new BadRequestException(
        'Responsible-officer and mapping fields are not valid for a Section unassign request.',
      );
    }

    if (input.action !== AssignmentRequestAction.UNASSIGN) {
      if (!targetSection) {
        throw new BadRequestException(
          'An active target Section is required for a Section assignment request.',
        );
      }

      this.validateSectionUser(
        targetUser,
        targetSection,
        !!input.isResponsibleOfficer,
      );
    }

    switch (input.action) {
      case AssignmentRequestAction.ASSIGN:
        if (activeAssignment) {
          throw new ConflictException(
            'The user already has an active Section assignment.',
          );
        }

        if (input.isResponsibleOfficer === true) {
          await this.assertResponsibleOfficerAvailable(
            manager,
            targetSection!.id,
            targetUser.id,
          );
        }
        resolved.sourceDepartmentId = targetUser.departmentId ?? null;
        resolved.targetDepartmentId = targetSection!.department_id;
        resolved.targetSectionId = targetSection!.id;
        resolved.isResponsibleOfficer = !!input.isResponsibleOfficer;
        break;

      case AssignmentRequestAction.TRANSFER:
        if (!activeAssignment) {
          throw new BadRequestException(
            'The user does not have an active Section assignment.',
          );
        }

        this.assertMatchingRecordId(input.assignmentId, activeAssignment.id,
          'assignment_id does not match the active Section assignment.');

        if (Number(activeAssignment.section_id) === Number(targetSection!.id)) {
          throw new BadRequestException(
            'The user is already assigned to the target Section.',
          );
        }

        await this.assertSectionCanBeVacated(
          manager,
          activeAssignment,
          targetUser,
        );

        if (input.isResponsibleOfficer === true) {
          await this.assertResponsibleOfficerAvailable(
            manager,
            targetSection!.id,
            targetUser.id,
          );
        }
        resolved.sourceDepartmentId = targetUser.departmentId ?? null;
        resolved.targetDepartmentId = targetSection!.department_id;
        resolved.sourceSectionId = activeAssignment.section_id;
        resolved.targetSectionId = targetSection!.id;
        resolved.assignmentId = Number(activeAssignment.id);
        resolved.isResponsibleOfficer = !!input.isResponsibleOfficer;
        break;

      case AssignmentRequestAction.UNASSIGN:
        if (!activeAssignment) {
          throw new BadRequestException(
            'The user does not have an active Section assignment.',
          );
        }

        this.assertMatchingRecordId(input.assignmentId, activeAssignment.id,
          'assignment_id does not match the active Section assignment.');

        await this.assertSectionCanBeVacated(
          manager,
          activeAssignment,
          targetUser,
        );
        resolved.sourceSectionId = activeAssignment.section_id;
        resolved.sourceDepartmentId = targetUser.departmentId ?? null;
        resolved.assignmentId = Number(activeAssignment.id);
        break;

      default:
        throw new BadRequestException('Unsupported assignment request action.');
    }
  }

  private async validateMappingSubmission(
    manager: EntityManager,
    targetUser: User,
    input: CreateRequestInput,
    targetDepartment: Department | null,
    resolved: ResolvedRequestTargets,
  ): Promise<void> {
    if (targetUser.role?.code !== ASSISTANT_SECRETARY) {
      throw new BadRequestException(
        'The target user must have the Assistant Secretary role.',
      );
    }

    const activeMapping = await this.findActiveMapping(manager, targetUser.id);

    if (
      input.action === AssignmentRequestAction.UNASSIGN &&
      (input.targetDepartmentId !== undefined ||
        input.assignmentId !== undefined)
    ) {
      throw new BadRequestException(
        'Department and assignment fields are not valid for a mapping unassign request.',
      );
    }

    switch (input.action) {
      case AssignmentRequestAction.ASSIGN:
        if (!targetDepartment) {
          throw new BadRequestException(
            'An active target Department is required for an Assistant Secretary mapping request.',
          );
        }

        if (activeMapping) {
          throw new ConflictException(
            'The user already has an active Assistant Secretary mapping.',
          );
        }

        await this.validateActiveAssignmentsForMapping(
          manager,
          targetUser.id,
          targetDepartment.id,
        );
        await this.assertDepartmentMappingAvailable(manager, targetDepartment.id);
        resolved.targetDepartmentId = targetDepartment.id;
        break;

      case AssignmentRequestAction.TRANSFER:
        if (!targetDepartment) {
          throw new BadRequestException(
            'An active target Department is required for an Assistant Secretary reassignment request.',
          );
        }

        if (!activeMapping) {
          throw new BadRequestException(
            'The user does not have an active Assistant Secretary mapping.',
          );
        }

        this.assertMatchingRecordId(input.mappingId, activeMapping.id,
          'mapping_id does not match the active Assistant Secretary mapping.');

        if (Number(activeMapping.department_id) === Number(targetDepartment.id)) {
          throw new BadRequestException(
            'The user is already mapped to the target Department.',
          );
        }

        await this.validateActiveAssignmentsForMapping(
          manager,
          targetUser.id,
          targetDepartment.id,
        );
        await this.assertDepartmentMappingAvailable(manager, targetDepartment.id);
        resolved.sourceDepartmentId = activeMapping.department_id;
        resolved.targetDepartmentId = targetDepartment.id;
        resolved.mappingId = Number(activeMapping.id);
        break;

      case AssignmentRequestAction.UNASSIGN:
        if (!activeMapping) {
          throw new BadRequestException(
            'The user does not have an active Assistant Secretary mapping.',
          );
        }

        this.assertMatchingRecordId(input.mappingId, activeMapping.id,
          'mapping_id does not match the active Assistant Secretary mapping.');
        resolved.sourceDepartmentId = activeMapping.department_id;
        resolved.mappingId = Number(activeMapping.id);
        break;

      default:
        throw new BadRequestException('Unsupported assignment request action.');
    }
  }

  // ---------------------------------------------------------------------------
  // Approval application
  // ---------------------------------------------------------------------------

  private buildSubmissionInputFromRequest(
    request: AssignmentRequest,
  ): CreateRequestInput {
    return {
      requestType: request.request_type,
      action: request.action,
      userId: request.user_id ?? undefined,
      externalFullName: request.external_officer_full_name ?? undefined,
      externalEmail: request.external_officer_email ?? undefined,
      externalUsername: request.external_officer_username ?? undefined,
      targetDepartmentId: request.target_department_id ?? undefined,
      targetSectionId: request.target_section_id ?? undefined,
      assignmentId: request.assignment_id ?? undefined,
      mappingId: request.mapping_id ?? undefined,
      isResponsibleOfficer: request.is_responsible_officer ?? undefined,
      reason: request.reason,
      notes: request.notes ?? undefined,
      approvalEvidence: request.approval_evidence ?? undefined,
    };
  }

  /**
   * F11: creation-time authority is not enough. The original requester must
   * still satisfy the same role, active-status, Department, Section, Assistant
   * Secretary mapping, and origination-scope rules at decision time.
   */
  private async assertRequesterAuthorityAtDecision(
    manager: EntityManager,
    request: AssignmentRequest,
    targetUser: User,
  ): Promise<void> {
    let requester: User;

    try {
      requester = await this.getActiveUser(manager, request.requested_by);
    } catch {
      throw new ForbiddenException(
        'Approval blocked: the original requester is no longer active or no longer exists.',
      );
    }

    const actor: AssignmentRequestActor = {
      userId: requester.id,
      roleCode: requester.role?.code ?? '',
      departmentId: requester.departmentId ?? null,
    };

    try {
      await this.assertSubmissionScope(
        manager,
        actor,
        requester,
        targetUser,
        this.resolveRequestTargets(request),
        this.buildSubmissionInputFromRequest(request),
      );
    } catch (error) {
      if (
        error instanceof ForbiddenException ||
        error instanceof BadRequestException ||
        error instanceof NotFoundException ||
        error instanceof ConflictException
      ) {
        throw new ForbiddenException(
          `Approval blocked: the original requester's authority is no longer valid. ${(error as Error).message}`,
        );
      }
      throw error;
    }
  }

  private async revalidateForApproval(
    manager: EntityManager,
    request: AssignmentRequest,
    targetUser: User,
  ): Promise<void> {
    await this.validateSubmission(
      manager,
      targetUser,
      this.buildSubmissionInputFromRequest(request),
    );
  }

  private async applyLinkedMutation(
    manager: EntityManager,
    request: AssignmentRequest,
    reviewerUserId: number,
  ): Promise<number> {
    const reason = request.decision_notes?.trim() || request.reason;
    const notes = request.notes ?? undefined;

    if (request.request_type === AssignmentRequestType.DEPARTMENT_ASSIGNMENT) {
      switch (request.action) {
        case AssignmentRequestAction.ASSIGN: {
          const result = await this.departmentAssignmentsService.applyApprovedAssignment(
            {
              userId: this.requireId(
                request.user_id,
                'The approved request has no subject user.',
              ),
              departmentId: this.requireId(
                request.target_department_id,
                'The approved request has no target Department.',
              ),
              reason,
              actorUserId: reviewerUserId,
              assignmentRequestId: request.id,
            },
            manager,
          );
          return result.id;
        }

        case AssignmentRequestAction.TRANSFER: {
          const result = await this.departmentAssignmentsService.applyApprovedTransfer(
            {
              userId: this.requireId(
                request.user_id,
                'The approved request has no subject user.',
              ),
              targetDepartmentId: this.requireId(
                request.target_department_id,
                'The approved request has no target Department.',
              ),
              reason,
              actorUserId: reviewerUserId,
              assignmentRequestId: request.id,
            },
            manager,
          );
          return result.id;
        }

        case AssignmentRequestAction.UNASSIGN: {
          const result = await this.departmentAssignmentsService.applyApprovedUnassignment(
            {
              assignmentId: this.requireId(
                request.assignment_id,
                'The approved request has no target Department assignment.',
              ),
              reason,
              actorUserId: reviewerUserId,
              assignmentRequestId: request.id,
            },
            manager,
          );
          return result.id;
        }
      }
    }

    if (request.request_type === AssignmentRequestType.SECTION_ASSIGNMENT) {
      switch (request.action) {
        case AssignmentRequestAction.ASSIGN: {
          const result = await this.sectionAssignmentsService.applyApprovedAssignment(
            {
              userId: this.requireId(
                request.user_id,
                'The approved request has no subject user.',
              ),
              sectionId: this.requireId(
                request.target_section_id,
                'The approved request has no target Section.',
              ),
              isResponsibleOfficer: !!request.is_responsible_officer,
              reason,
              actorUserId: reviewerUserId,
              assignmentRequestId: request.id,
            },
            manager,
          );
          return result.id;
        }

        case AssignmentRequestAction.TRANSFER: {
          const result = await this.sectionAssignmentsService.applyApprovedTransfer(
            {
              userId: this.requireId(
                request.user_id,
                'The approved request has no subject user.',
              ),
              targetSectionId: this.requireId(
                request.target_section_id,
                'The approved request has no target Section.',
              ),
              isResponsibleOfficer: !!request.is_responsible_officer,
              reason,
              actorUserId: reviewerUserId,
              assignmentRequestId: request.id,
            },
            manager,
          );
          return result.id;
        }

        case AssignmentRequestAction.UNASSIGN: {
          const result = await this.sectionAssignmentsService.applyApprovedUnassignment(
            {
              assignmentId: this.requireId(
                request.assignment_id,
                'The approved request has no target Section assignment.',
              ),
              reason,
              actorUserId: reviewerUserId,
              assignmentRequestId: request.id,
            },
            manager,
          );
          return result.id;
        }
      }
    }

    if (
      request.request_type ===
      AssignmentRequestType.ASSISTANT_SECRETARY_MAPPING
    ) {
      switch (request.action) {
        case AssignmentRequestAction.ASSIGN: {
          const result = await this.mappingService.applyApprovedAssignment(
            {
              userId: this.requireId(
                request.user_id,
                'The approved request has no subject user.',
              ),
              departmentId: this.requireId(
                request.target_department_id,
                'The approved request has no target Department.',
              ),
              reason,
              notes,
              actorUserId: reviewerUserId,
              assignmentRequestId: request.id,
            },
            manager,
          );
          return result.id;
        }

        case AssignmentRequestAction.TRANSFER: {
          const result = await this.mappingService.applyApprovedTransfer(
            {
              userId: this.requireId(
                request.user_id,
                'The approved request has no subject user.',
              ),
              targetDepartmentId: this.requireId(
                request.target_department_id,
                'The approved request has no target Department.',
              ),
              reason,
              notes,
              actorUserId: reviewerUserId,
              assignmentRequestId: request.id,
            },
            manager,
          );
          return result.id;
        }

        case AssignmentRequestAction.UNASSIGN: {
          const result = await this.mappingService.applyApprovedUnassignment(
            {
              mappingId: this.requireId(
                request.mapping_id,
                'The approved request has no target mapping.',
              ),
              reason,
              notes,
              actorUserId: reviewerUserId,
              assignmentRequestId: request.id,
            },
            manager,
          );
          return result.id;
        }
      }
    }

    throw new BadRequestException('Unsupported assignment request.');
  }

  // ---------------------------------------------------------------------------
  // Shared guards and helpers
  // ---------------------------------------------------------------------------

  private async assertSubmissionScope(
    manager: EntityManager,
    actor: AssignmentRequestActor,
    actorUser: User,
    targetUser: User,
    resolved: ResolvedRequestTargets,
    input: CreateRequestInput,
  ): Promise<void> {
    if (actorUser.role?.code !== actor.roleCode) {
      throw new ForbiddenException(
        'The authenticated role does not match the current user record.',
      );
    }

    if (actor.roleCode === SYSTEM_ADMINISTRATOR) {
      throw new ForbiddenException(
        'System Administrators cannot originate normal internal assignment requests. Use the administrative correction workflow for setup mistakes.',
      );
    }

    if (
      ![ASSISTANT_SECRETARY, OFFICER, STAFF].includes(actor.roleCode)
    ) {
      throw new ForbiddenException(
        'Your role cannot originate normal internal assignment requests.',
      );
    }

    const assistantSecretaryMapping =
      actor.roleCode === ASSISTANT_SECRETARY
        ? await this.findActiveMapping(manager, actor.userId)
        : null;

    if (actor.roleCode === ASSISTANT_SECRETARY) {
      if (Number(targetUser.id) === Number(actor.userId)) {
        throw new ForbiddenException(
          'Assistant Secretaries cannot submit requests that change their own assignment.',
        );
      }

      if (input.mappingId !== undefined) {
        const ownMapping = assistantSecretaryMapping;

        if (ownMapping && Number(input.mappingId) === Number(ownMapping.id)) {
          throw new ForbiddenException(
            'Assistant Secretaries cannot submit requests against their own active mapping.',
          );
        }
      }

      if (!assistantSecretaryMapping) {
        throw new ForbiddenException(
          'You have no active Assistant Secretary mapping for this Department.',
        );
      }
    }

    if (actor.roleCode === OFFICER) {
      if (input.requestType !== AssignmentRequestType.SECTION_ASSIGNMENT) {
        throw new ForbiddenException(
          'Officers may only submit Staff Section assignment requests.',
        );
      }

      const isStaffRequest = targetUser.role?.code === STAFF;
      const isOwnSectionTransfer =
        input.action === AssignmentRequestAction.TRANSFER &&
        Number(targetUser.id) === Number(actor.userId) &&
        targetUser.role?.code === OFFICER;

      if (!isStaffRequest && !isOwnSectionTransfer) {
        throw new ForbiddenException(
          'Officers may only submit Staff requests in their own Section or transfer their own Section assignment.',
        );
      }

      const activeSection = await this.findActiveSectionAssignment(
        manager,
        actor.userId,
      );

      if (!activeSection) {
        throw new ForbiddenException(
          'You have no active Section assignment from which to submit this request.',
        );
      }

      const ownSectionId = Number(activeSection.section_id);
      const relevantSectionId =
        input.action === AssignmentRequestAction.ASSIGN
          ? resolved.targetSectionId
          : resolved.sourceSectionId;

      if (
        relevantSectionId === null ||
        relevantSectionId === undefined ||
        Number(relevantSectionId) !== ownSectionId
      ) {
        throw new ForbiddenException(
          'Officers may only submit Staff requests for their own active Section.',
        );
      }
    }

    if (
      actor.roleCode === ASSISTANT_SECRETARY &&
      this.isExternalOfficerEntry(
        targetUser,
        resolved,
        input.requestType,
        input.action,
      )
    ) {
      const mapping = assistantSecretaryMapping;

      if (!mapping) {
        throw new ForbiddenException(
          'You have no active Assistant Secretary mapping for this Department.',
        );
      }

      const submittingDepartmentId =
        resolved.sourceDepartmentId ?? targetUser.departmentId ?? null;

      if (
        submittingDepartmentId === null ||
        Number(mapping.department_id) !== Number(submittingDepartmentId)
      ) {
        throw new ForbiddenException(
          'Only the relevant Department Assistant Secretary may submit this request.',
        );
      }

      this.validateApprovalEvidence(
        input.approvalEvidence,
        'Official approval evidence is required for cross-department Officer entry.',
      );
      return;
    }

    const scopedDepartmentId =
      assistantSecretaryMapping?.department_id ?? actor.departmentId;

    if (!scopedDepartmentId) {
      throw new ForbiddenException(
        'Your account has no Department scope for assignment requests.',
      );
    }

    if (
      actor.roleCode === STAFF &&
      Number(targetUser.id) !== Number(actor.userId)
    ) {
      throw new ForbiddenException(
        'Staff members may only submit requests for themselves.',
      );
    }

    const actorDepartmentId = Number(scopedDepartmentId);

    if (Number(targetUser.departmentId) !== actorDepartmentId) {
      throw new ForbiddenException(
        'The target user is outside your Department scope.',
      );
    }

    const departmentIds = [
      resolved.sourceDepartmentId,
      resolved.targetDepartmentId,
    ].filter((id): id is number => id !== null);

    for (const departmentId of departmentIds) {
      if (Number(departmentId) !== actorDepartmentId) {
        throw new ForbiddenException(
          'The target Department is outside your Department scope.',
        );
      }
    }

    const sectionIds = [
      resolved.sourceSectionId,
      resolved.targetSectionId,
    ].filter((id): id is number => id !== null);

    for (const sectionId of sectionIds) {
      const section = await manager.getRepository(Section).findOne({
        where: { id: sectionId },
      });

      if (!section || Number(section.department_id) !== actorDepartmentId) {
        throw new ForbiddenException(
          'The target Section is outside your Department scope.',
        );
      }
    }
  }

  private async assertReviewer(
    manager: EntityManager,
    reviewer: User,
    actor: AssignmentRequestActor,
    request: AssignmentRequest,
    targetUser: User,
  ): Promise<void> {
    const roleCode = reviewer.role?.code ?? '';

    if (roleCode !== actor.roleCode) {
      throw new ForbiddenException(
        'The authenticated role does not match the current user record.',
      );
    }

    if (roleCode === EXECUTIVE_OFFICER) {
      throw new ForbiddenException(
        'Executive Officers cannot review assignment requests.',
      );
    }

    const resolved = this.resolveRequestTargets(request);
    const externalEntry = this.isExternalOfficerEntry(
      targetUser,
      resolved,
      request.request_type,
      request.action,
    );

    if (externalEntry) {
      if (roleCode !== SYSTEM_ADMINISTRATOR) {
        throw new ForbiddenException(
          'Only the System Administrator can verify cross-department Officer entry.',
        );
      }

      this.validateApprovalEvidence(
        request.approval_evidence,
        'Official approval evidence is required before verifying cross-department Officer entry.',
      );
      return;
    }

    if (roleCode === SYSTEM_ADMINISTRATOR) {
      throw new ForbiddenException(
        'System administrators cannot approve normal internal assignment requests.',
      );
    }

    if (roleCode !== ASSISTANT_SECRETARY) {
      throw new ForbiddenException(
        'Only the relevant Department Assistant Secretary can review this request.',
      );
    }

    if (Number(targetUser.id) === Number(reviewer.id)) {
      throw new ForbiddenException(
        'Assistant Secretaries cannot review requests that change their own assignment.',
      );
    }

    if (request.mapping_id !== null && request.mapping_id !== undefined) {
      const ownMapping = await this.findActiveMapping(manager, reviewer.id);

      if (ownMapping && Number(request.mapping_id) === Number(ownMapping.id)) {
        throw new ForbiddenException(
          'Assistant Secretaries cannot review requests against their own active mapping.',
        );
      }
    }

    const mapping = await this.findActiveMapping(manager, reviewer.id);

    if (!mapping) {
      throw new ForbiddenException(
        'You have no active Assistant Secretary mapping for this Department.',
      );
    }

    const relevantDepartmentIds = Array.from(
      new Set(
        [
          resolved.sourceDepartmentId,
          resolved.targetDepartmentId,
          targetUser.departmentId ?? null,
        ]
          .filter((id): id is number => id !== null && id !== undefined)
          .map((id) => Number(id)),
      ),
    );

    if (relevantDepartmentIds.length === 0) {
      throw new ForbiddenException(
        'The request has no Department scope to review.',
      );
    }

    for (const departmentId of relevantDepartmentIds) {
      if (Number(mapping.department_id) !== departmentId) {
        throw new ForbiddenException(
          'This request is outside your mapped Department scope.',
        );
      }
    }
  }

  private resolveRequestTargets(
    request: AssignmentRequest,
  ): ResolvedRequestTargets {
    return {
      sourceDepartmentId: request.source_department_id ?? null,
      targetDepartmentId: request.target_department_id ?? null,
      sourceSectionId: request.source_section_id ?? null,
      targetSectionId: request.target_section_id ?? null,
      assignmentId: request.assignment_id ?? null,
      mappingId: request.mapping_id ?? null,
      isResponsibleOfficer: request.is_responsible_officer ?? null,
    };
  }

  private isExternalOfficerEntry(
    targetUser: User,
    resolved: ResolvedRequestTargets,
    requestType: AssignmentRequestType,
    action: AssignmentRequestAction,
  ): boolean {
    if (targetUser.role?.code !== OFFICER) {
      return false;
    }

    if (requestType !== AssignmentRequestType.DEPARTMENT_ASSIGNMENT) {
      return false;
    }

    if (action === AssignmentRequestAction.UNASSIGN) {
      return false;
    }

    const targetDepartmentId = resolved.targetDepartmentId;

    if (targetDepartmentId === null || targetDepartmentId === undefined) {
      return false;
    }

    const sourceDepartmentId = resolved.sourceDepartmentId;

    return (
      sourceDepartmentId === null ||
      sourceDepartmentId === undefined ||
      Number(sourceDepartmentId) !== Number(targetDepartmentId)
    );
  }

  private validateApprovalEvidence(
    evidence: string | null | undefined,
    message: string,
  ): void {
    if (typeof evidence !== 'string' || !evidence.trim()) {
      throw new BadRequestException(message);
    }
  }

  private normalizeEvidence(
    evidence: string | undefined,
  ): string | null {
    const trimmed = evidence?.trim();
    return trimmed ? trimmed : null;
  }

  private normalizeOptionalText(value: string | undefined): string | null {
    const trimmed = value?.trim();
    return trimmed || null;
  }

  private normalizeEmail(value: string | undefined): string | null {
    const trimmed = value?.trim().toLowerCase();
    return trimmed || null;
  }

  private validateExternalSubmissionInput(input: CreateRequestInput): void {
    const hasExternalFields = !!(
      input.externalFullName ||
      input.externalEmail ||
      input.externalUsername
    );

    if (this.hasSubjectUser(input.userId) && hasExternalFields) {
      throw new BadRequestException(
        'External Officer fields must not be combined with user_id.',
      );
    }

    if (this.hasSubjectUser(input.userId)) {
      return;
    }

    if (
      input.requestType !== AssignmentRequestType.DEPARTMENT_ASSIGNMENT ||
      input.action !== AssignmentRequestAction.ASSIGN
    ) {
      throw new BadRequestException(
        'External Officer entry is only supported for a Department assignment request.',
      );
    }

    if (!input.externalFullName?.trim() || !input.externalEmail?.trim()) {
      throw new BadRequestException(
        'External Officer full name and email are required when no account exists.',
      );
    }

    if (!input.targetDepartmentId) {
      throw new BadRequestException(
        'An active target Department is required for external Officer entry.',
      );
    }

    this.validateApprovalEvidence(
      input.approvalEvidence,
      'Official approval evidence is required for external Officer entry.',
    );
  }

  private buildProvisionalOfficer(input: CreateRequestInput): User {
    return {
      id: 0,
      username:
        this.normalizeOptionalText(input.externalUsername) ||
        this.normalizeEmail(input.externalEmail)?.split('@')[0] ||
        'external_officer',
      password: '',
      fullName: input.externalFullName as string,
      email: input.externalEmail as string,
      departmentId: input.targetDepartmentId as number,
      roleId: 0,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      role: { code: OFFICER },
    } as unknown as User;
  }

  private assertPending(request: AssignmentRequest): void {
    if (request.status !== AssignmentRequestStatus.PENDING) {
      throw new ConflictException(
        `This assignment request is already ${request.status}.`,
      );
    }
  }

  private assertMatchingRecordId(
    suppliedId: number | undefined,
    actualId: string | number,
    message: string,
  ): void {
    if (suppliedId !== undefined && Number(suppliedId) !== Number(actualId)) {
      throw new BadRequestException(message);
    }
  }

  /**
   * A persisted subject user must be a real positive id. NULL/undefined and
   * the provisional-officer id=0 sentinel all mean "no account yet".
   */
  private hasSubjectUser(
    value: number | null | undefined,
  ): value is number {
    return typeof value === 'number' && Number.isFinite(value) && value > 0;
  }

  private toNullableUserId(value: number | null | undefined): number | null {
    return this.hasSubjectUser(value) ? value : null;
  }

  private requireId(value: number | null, message: string): number {
    if (value === null || value === undefined) {
      throw new BadRequestException(message);
    }

    return Number(value);
  }

  private validateSectionUser(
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
      [SYSTEM_ADMINISTRATOR, 'executive_officer', ASSISTANT_SECRETARY].includes(
        user.role?.code ?? '',
      ) ||
      ![OFFICER, STAFF].includes(user.role?.code ?? '')
    ) {
      throw new BadRequestException(
        'Only Officers and Staff can be assigned to an operational Section.',
      );
    }
  }

  private async assertNoConflictingActiveSection(
    manager: EntityManager,
    userId: number,
    departmentId: number,
  ): Promise<void> {
    const activeSection = await this.findActiveSectionAssignment(
      manager,
      userId,
    );

    if (!activeSection) {
      return;
    }

    const section = await manager.getRepository(Section).findOne({
      where: { id: activeSection.section_id },
    });

    if (!section || Number(section.department_id) !== Number(departmentId)) {
      throw new BadRequestException(
        'The user has an active Section assignment outside the target Department.',
      );
    }
  }

  private async assertNoActiveSectionInDepartment(
    manager: EntityManager,
    userId: number,
    departmentId: number,
  ): Promise<void> {
    const activeSection = await this.findActiveSectionAssignment(
      manager,
      userId,
    );

    if (!activeSection) {
      return;
    }

    const section = await manager.getRepository(Section).findOne({
      where: { id: activeSection.section_id },
    });

    if (section && Number(section.department_id) === Number(departmentId)) {
      throw new BadRequestException(
        'End the Section assignment in this Department before ending the Department assignment.',
      );
    }
  }

  private async assertSectionCanBeVacated(
    manager: EntityManager,
    assignment: UserSectionAssignment,
    targetUser: User,
  ): Promise<void> {
    const section = await this.getSectionById(
      manager,
      assignment.section_id,
    );

    if (!section.is_active) {
      return;
    }

    if (targetUser.role?.code === STAFF) {
      const staffCount = await this.countActiveStaff(manager, section.id);

      if (staffCount <= 1) {
        throw new BadRequestException(
          'The last Staff member cannot be removed from an active Section.',
        );
      }
    }

    if (assignment.is_responsible_officer) {
      throw new BadRequestException(
        'Assign a replacement responsible Officer before removing this assignment.',
      );
    }
  }

  private async assertResponsibleOfficerAvailable(
    manager: EntityManager,
    sectionId: number,
    targetUserId: number,
  ): Promise<void> {
    const existing = await manager
      .getRepository(UserSectionAssignment)
      .createQueryBuilder('assignment')
      .where('assignment.section_id = :sectionId', { sectionId })
      .andWhere('assignment.end_date IS NULL')
      .andWhere('assignment.is_responsible_officer = :isResponsibleOfficer', {
        isResponsibleOfficer: true,
      })
      .getOne();

    if (existing && Number(existing.user_id) !== Number(targetUserId)) {
      throw new ConflictException(
        'This Section already has an active responsible Officer.',
      );
    }
  }

  private async assertDepartmentMappingAvailable(
    manager: EntityManager,
    departmentId: number,
  ): Promise<void> {
    const existing = await manager
      .getRepository(AssistantSecretaryMapping)
      .createQueryBuilder('mapping')
      .where('mapping.department_id = :departmentId', { departmentId })
      .andWhere('mapping.end_date IS NULL')
      .getOne();

    if (existing) {
      throw new ConflictException(
        'The Department already has an active Assistant Secretary mapping.',
      );
    }
  }

  private async validateActiveAssignmentsForMapping(
    manager: EntityManager,
    userId: number,
    departmentId: number,
  ): Promise<void> {
    const activeDepartment = await this.findActiveDepartmentAssignment(
      manager,
      userId,
    );

    if (
      activeDepartment &&
      Number(activeDepartment.department_id) !== Number(departmentId)
    ) {
      throw new BadRequestException(
        'The user has an active Department assignment outside the target Department.',
      );
    }

    const activeSection = await this.findActiveSectionAssignment(
      manager,
      userId,
    );

    if (activeSection) {
      const section = await manager.getRepository(Section).findOne({
        where: { id: activeSection.section_id },
      });

      if (!section || Number(section.department_id) !== Number(departmentId)) {
        throw new BadRequestException(
          'The user has an active Section assignment outside the target Department.',
        );
      }
    }
  }

  /**
   * App-level duplicate-pending protection (F39).
   *
   * The pessimistic lock covers the current transaction's read, but a DB-level
   * uniqueness guard is intentionally not added: a generated dedupe key would
   * need to accommodate NULL user_id external requests and could fail on
   * legacy pending rows. Race windows outside this lock remain a documented
   * limitation; approved/rejected/cancelled rows are never deduped.
   */
  private async ensureNoDuplicatePending(
    manager: EntityManager,
    input: CreateRequestInput,
  ): Promise<void> {
    const qb = manager
      .getRepository(AssignmentRequest)
      .createQueryBuilder('request')
      .setLock('pessimistic_write')
      .where('request.request_type = :requestType', {
        requestType: input.requestType,
      })
      .andWhere('request.action = :action', { action: input.action })
      .andWhere('request.status = :status', {
        status: AssignmentRequestStatus.PENDING,
      });

    if (this.hasSubjectUser(input.userId)) {
      qb.andWhere('request.user_id = :userId', { userId: input.userId });
    } else {
      qb.andWhere('request.external_officer_email = :externalEmail', {
        externalEmail: this.normalizeEmail(input.externalEmail),
      });
    }

    const existing = await qb.getOne();

    if (existing) {
      throw new ConflictException(
        'A pending request of this type already exists for this user.',
      );
    }
  }

  private async ensureNotApplied(
    manager: EntityManager,
    requestId: number,
  ): Promise<void> {
    const repositories = [
      manager.getRepository(UserDepartmentAssignment),
      manager.getRepository(UserSectionAssignment),
      manager.getRepository(AssistantSecretaryMapping),
    ];

    for (const repository of repositories) {
      const applied = await repository.findOne({
        where: { assignment_request_id: requestId },
      });

      if (applied) {
        throw new ConflictException(
          'This assignment request has already been applied.',
        );
      }
    }
  }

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

  /**
   * Trusted internal lookup for an Officer account provisioned inside the
   * current approval transaction. Provisioned accounts are intentionally
   * INACTIVE until credential handoff, so getActiveUser() cannot be used here.
   * This lookup only allows the transaction to apply the authorized assignment;
   * it never changes the account's inactive sign-in state.
   */
  private async getProvisionedUserForApproval(
    manager: EntityManager,
    userId: number,
  ): Promise<User> {
    const user = await manager
      .getRepository(User)
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.role', 'role')
      .where('user.id = :userId', { userId })
      .getOne();

    if (!user) {
      throw new NotFoundException('Provisioned user not found.');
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
    return manager
      .getRepository(UserDepartmentAssignment)
      .createQueryBuilder('assignment')
      .where('assignment.user_id = :userId', { userId })
      .andWhere('assignment.end_date IS NULL')
      .getOne();
  }

  private async findActiveSectionAssignment(
    manager: EntityManager,
    userId: number,
  ): Promise<UserSectionAssignment | null> {
    return manager
      .getRepository(UserSectionAssignment)
      .createQueryBuilder('assignment')
      .where('assignment.user_id = :userId', { userId })
      .andWhere('assignment.end_date IS NULL')
      .getOne();
  }

  private async findActiveMapping(
    manager: EntityManager,
    userId: number,
  ): Promise<AssistantSecretaryMapping | null> {
    return manager
      .getRepository(AssistantSecretaryMapping)
      .createQueryBuilder('mapping')
      .where('mapping.user_id = :userId', { userId })
      .andWhere('mapping.end_date IS NULL')
      .getOne();
  }

  private async countActiveStaff(
    manager: EntityManager,
    sectionId: number,
  ): Promise<number> {
    return manager
      .getRepository(UserSectionAssignment)
      .createQueryBuilder('assignment')
      .innerJoin('assignment.user', 'user')
      .innerJoin('user.role', 'role')
      .where('assignment.section_id = :sectionId', { sectionId })
      .andWhere('assignment.end_date IS NULL')
      .andWhere('user.isActive = :active', { active: true })
      .andWhere('role.code = :roleCode', { roleCode: STAFF })
      .getCount();
  }

  private async getRequestForDecision(
    manager: EntityManager,
    requestId: number,
  ): Promise<AssignmentRequest> {
    const request = await manager
      .getRepository(AssignmentRequest)
      .createQueryBuilder('request')
      .setLock('pessimistic_write')
      .where('request.id = :requestId', { requestId })
      .getOne();

    if (!request) {
      throw new NotFoundException('Assignment request not found.');
    }

    return request;
  }

  private async recordStatusChange(
    manager: EntityManager,
    requestId: number,
    fromStatus: AssignmentRequestStatus | null,
    toStatus: AssignmentRequestStatus,
    actorId: number,
    reason?: string,
    notes?: string,
  ): Promise<void> {
    const history = manager.create(AssignmentRequestStatusHistory, {
      request_id: requestId,
      from_status: fromStatus,
      to_status: toStatus,
      actor_id: actorId,
      reason: reason ? reason.trim() : null,
      notes: this.normalizeNotes(notes),
    });

    await manager.save(AssignmentRequestStatusHistory, history);
  }

  private requestSnapshot(request: AssignmentRequest): Record<string, any> {
    return {
      request_id: request.id,
      request_type: request.request_type,
      action: request.action,
      status: request.status,
      user_id: request.user_id ?? null,
      external_officer_full_name: request.external_officer_full_name ?? null,
      external_officer_email: request.external_officer_email ?? null,
      external_officer_username: request.external_officer_username ?? null,
      source_department_id: request.source_department_id ?? null,
      target_department_id: request.target_department_id ?? null,
      source_section_id: request.source_section_id ?? null,
      target_section_id: request.target_section_id ?? null,
      assignment_id: request.assignment_id ?? null,
      mapping_id: request.mapping_id ?? null,
      is_responsible_officer: request.is_responsible_officer ?? null,
      reason: request.reason,
      notes: request.notes ?? null,
      approval_evidence: request.approval_evidence ?? null,
      evidence_verified_by: request.evidence_verified_by ?? null,
      evidence_verified_at: request.evidence_verified_at ?? null,
      decision_reason: request.decision_reason ?? null,
      decision_notes: request.decision_notes ?? null,
      requested_by: request.requested_by,
      requested_at: request.requested_at,
      reviewed_by: request.reviewed_by ?? null,
      reviewed_at: request.reviewed_at ?? null,
      cancelled_by: request.cancelled_by ?? null,
      cancelled_at: request.cancelled_at ?? null,
      applied_by: request.applied_by ?? null,
      applied_at: request.applied_at ?? null,
      applied_record_id: request.applied_record_id ?? null,
      last_actor_id: request.last_actor_id ?? null,
    };
  }

  private validateReason(reason: string, message: string): void {
    if (typeof reason !== 'string' || !reason.trim()) {
      throw new BadRequestException(message);
    }

    if (reason.trim().length > 500) {
      throw new BadRequestException('The reason must not exceed 500 characters.');
    }
  }

  private validateNotes(notes?: string): void {
    if (notes !== undefined && typeof notes !== 'string') {
      throw new BadRequestException('notes must be a string.');
    }

    if (notes && notes.trim().length > 2000) {
      throw new BadRequestException('notes must not exceed 2000 characters.');
    }
  }

  private normalizeNotes(notes?: string): string | null {
    if (!notes || !notes.trim()) {
      return null;
    }

    return notes.trim();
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

  private applyDateFilters(
    qb: SelectQueryBuilder<AssignmentRequest>,
    query: AssignmentRequestHistoryQueryDto,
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
      qb.andWhere('request.requested_at >= :fromUtc', {
        fromUtc: from.dayStartUtc,
      });
    }

    if (to) {
      qb.andWhere('request.requested_at < :toUtcExclusive', {
        toUtcExclusive: to.dayEndExclusiveUtc,
      });
    }
  }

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
    return date.toISOString().slice(0, 19).replace('T', ' ');
  }
}
