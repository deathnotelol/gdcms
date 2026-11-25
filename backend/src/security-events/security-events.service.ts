import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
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
import { redactText } from '../audit/audit-redaction.util';
import {
  DocumentAccessService,
  Step6Actor,
  Step6Scope,
} from '../document-access/document-access.service';

import {
  appendSecurityEventOccurrence,
  appendSecurityEventTransition,
  createSecurityEventWithOccurrence,
  redactSecurityEventText,
} from './security-event-append.util';
import { SecurityEvent } from './security-event.entity/security-event.entity';
import { SecurityEventOccurrence } from './security-event.entity/security-event-occurrence.entity/security-event-occurrence.entity';
import { SecurityEventStatusTransition } from './security-event.entity/security-event-status-transition.entity/security-event-status-transition.entity';
import {
  SecurityEventSeverity,
  SecurityEventStatus,
  SecurityEventType,
} from './security-event.enums';
import { SecurityEventQueryDto } from './dto/security-event-query.dto/security-event-query.dto';
import { SecurityEventHistoryQueryDto } from './dto/security-event-history-query.dto/security-event-history-query.dto';
import {
  deriveSecurityEventState,
  SecurityEventDerivedState,
  toPaginatedSecurityEventOccurrenceResponse,
  toPaginatedSecurityEventResponse,
  toSafeSecurityEvent,
  toPaginatedSecurityEventTransitionResponse,
} from './security-event.mapper';

const AUDIT_ENTITY_TYPE = 'security_event';
const SYSTEM_ADMINISTRATOR = 'system_administrator';
const EXECUTIVE_OFFICER = 'executive_officer';
const ASSISTANT_SECRETARY = 'assistant_secretary';
const TERMINAL_STATUSES = [
  SecurityEventStatus.RESOLVED,
  SecurityEventStatus.DISMISSED,
];

export interface CreateSecurityEventInput {
  eventType: SecurityEventType;
  severity: SecurityEventSeverity;
  reason: string;
  description: string;
  targetType?: string;
  targetId?: number;
  departmentId?: number;
  sectionId?: number;
  details?: Record<string, any>;
  occurredAt?: string;
  ipAddress?: string;
  userAgent?: string;
  actorUserId?: number;
}

export interface CreateSecurityEventOccurrenceInput {
  eventId: number;
  reason?: string;
  description?: string;
  details?: Record<string, any>;
  occurredAt?: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface UpdateEventStatusInput {
  eventId: number;
  status: SecurityEventStatus;
  reason: string;
  notes?: string;
}

/** Context persisted when a rule fires during centralized rule evaluation. */
export interface RecordRuleEventInput {
  eventType: SecurityEventType;
  severity: SecurityEventSeverity;
  reason: string;
  description: string;
  actorUserId: number | null;
  actorUsername: string | null;
  actorRole: string | null;
  departmentId: number | null;
  sectionId: number | null;
  targetType: string | null;
  targetId: number | null;
  details?: Record<string, any> | null;
}

@Injectable()
export class SecurityEventsService {
  constructor(
    @InjectRepository(SecurityEvent)
    private readonly eventRepository: Repository<SecurityEvent>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly access: DocumentAccessService,
  ) {}

  async record(
    input: CreateSecurityEventInput,
    actor: Step6Actor,
  ): Promise<any> {
    this.access.validateReason(
      input.reason,
      'A reason is required for a security event.',
    );
    this.access.assertText(input.description, 'description', 3, 5000);

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      const occurredAt =
        this.access.parseUtcDateTime(input.occurredAt, 'occurred_at') ??
        new Date();

      const resolved = await this.resolveEventTarget(manager, input, scope);
      const saved = await createSecurityEventWithOccurrence(manager, {
        eventType: input.eventType,
        severity: input.severity,
        reason: input.reason,
        description: input.description,
        actorUserId: resolved.actorUserId,
        actorUsername: resolved.actorUsername,
        actorRole: resolved.actorRole,
        targetType: input.targetType?.trim() || null,
        targetId: input.targetId ?? null,
        departmentId: resolved.departmentId,
        sectionId: resolved.sectionId,
        details: input.details ?? null,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
        occurredAt,
        recordedBy: scope.user.id,
        source: 'initial',
      });

      await this.auditService.createCritical(
        {
          user_id: scope.user.id,
          action: 'SECURITY_EVENT_RECORDED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: saved.id,
          description: `Security event recorded: ${saved.event_type}.`,
          old_values: null,
          new_values: this.eventSnapshot(saved),
          ip_address: saved.ip_address,
          user_agent: saved.user_agent,
        },
        manager,
      );

      return this.loadDetail(manager, saved.id);
    });
  }

  /**
   * Appends a new occurrence row. The parent event is never updated.
   */
  async recordOccurrence(
    input: CreateSecurityEventOccurrenceInput,
    actor: Step6Actor,
  ): Promise<any> {
    if (input.reason !== undefined) {
      this.access.validateReason(
        input.reason,
        'A reason is required for a security event occurrence.',
      );
    }
    if (input.description !== undefined) {
      this.access.assertText(input.description, 'description', 3, 5000);
    }

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      const event = await this.getEventForRead(manager, input.eventId, scope);
      const occurredAt =
        this.access.parseUtcDateTime(input.occurredAt, 'occurred_at') ??
        new Date();

      await appendSecurityEventOccurrence(manager, event.id, {
        reason: input.reason ?? 'Repeated security event occurrence observed.',
        description: input.description ?? null,
        details: input.details ?? null,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
        occurredAt,
        recordedBy: scope.user.id,
        source: 'repeat',
      });

      await this.auditService.createCritical(
        {
          user_id: scope.user.id,
          action: 'SECURITY_EVENT_OCCURRENCE_RECORDED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: event.id,
          description: 'Security event occurrence appended.',
          old_values: null,
          new_values: {
            event_id: event.id,
            occurred_at: occurredAt,
            source: 'repeat',
          },
        },
        manager,
      );

      return this.loadDetail(manager, event.id);
    });
  }

  async findAll(actor: Step6Actor, query: SecurityEventQueryDto): Promise<any> {
    const { page, limit } = this.access.normalizePagination(query);
    const scope = await this.access.resolveScope(actor);
    this.assertSecurityRead(scope);

    const qb = this.buildEventQuery();
    this.applyScope(qb, scope);
    this.access.applyDateFilters(qb, query, 'event.first_seen_at');

    if (query.event_type !== undefined) {
      qb.andWhere('event.event_type = :eventType', {
        eventType: query.event_type,
      });
    }
    if (query.severity !== undefined) {
      qb.andWhere('event.severity = :severity', { severity: query.severity });
    }
    if (query.status !== undefined) {
      this.applyEffectiveStatusFilter(qb, query.status);
    }
    if (query.actor_user_id !== undefined) {
      qb.andWhere('event.actor_user_id = :actorUserId', {
        actorUserId: query.actor_user_id,
      });
    }
    if (query.department_id !== undefined) {
      this.assertRequestedDepartment(scope, query.department_id);
      qb.andWhere('event.department_id = :departmentId', {
        departmentId: query.department_id,
      });
    }
    if (query.target_id !== undefined) {
      qb.andWhere('event.target_id = :targetId', { targetId: query.target_id });
    }

    const { items, pagination } = await this.access.paginate(
      qb,
      page,
      limit,
      'event.first_seen_at',
      'event.id',
    );
    const derived = await this.loadDerivedStates(this.dataSource.manager, items);

    return toPaginatedSecurityEventResponse(items, pagination, derived);
  }

  async findOne(actor: Step6Actor, eventId: number): Promise<any> {
    const scope = await this.access.resolveScope(actor);
    this.assertSecurityRead(scope);

    const qb = this.buildEventQuery().where('event.id = :eventId', {
      eventId,
    });
    this.applyScope(qb, scope);

    const event = await qb.getOne();
    if (!event) {
      throw new NotFoundException('Security event not found.');
    }

    const derived = await this.loadDerivedStates(this.dataSource.manager, [
      event,
    ]);
    return this.securityEventResponse(
      event,
      derived.get(Number(event.id)),
    );
  }

  async findOccurrences(
    actor: Step6Actor,
    eventId: number,
    query: SecurityEventHistoryQueryDto,
  ): Promise<any> {
    const { page, limit } = this.access.normalizePagination(query);
    const scope = await this.access.resolveScope(actor);
    this.assertSecurityRead(scope);
    await this.getEventForRead(this.dataSource.manager, eventId, scope);

    const qb = this.dataSource.manager
      .getRepository(SecurityEventOccurrence)
      .createQueryBuilder('occurrence')
      .leftJoin('occurrence.recorder', 'recorder')
      .addSelect(this.access.safeUserSelect('recorder'))
      .leftJoin('recorder.role', 'recorderRole')
      .addSelect(['recorderRole.id', 'recorderRole.code'])
      .where('occurrence.event_id = :eventId', { eventId });
    this.access.applyDateFilters(qb, query, 'occurrence.occurred_at');

    const { items, pagination } = await this.access.paginate(
      qb,
      page,
      limit,
      'occurrence.occurred_at',
      'occurrence.id',
    );

    return toPaginatedSecurityEventOccurrenceResponse(items, pagination);
  }

  async findTransitions(
    actor: Step6Actor,
    eventId: number,
    query: SecurityEventHistoryQueryDto,
  ): Promise<any> {
    const { page, limit } = this.access.normalizePagination(query);
    const scope = await this.access.resolveScope(actor);
    this.assertSecurityRead(scope);
    await this.getEventForRead(this.dataSource.manager, eventId, scope);

    const qb = this.dataSource.manager
      .getRepository(SecurityEventStatusTransition)
      .createQueryBuilder('transition')
      .leftJoin('transition.actor', 'actor')
      .addSelect(this.access.safeUserSelect('actor'))
      .leftJoin('actor.role', 'actorRole')
      .addSelect(['actorRole.id', 'actorRole.code'])
      .where('transition.event_id = :eventId', { eventId });
    this.access.applyDateFilters(qb, query, 'transition.created_at');

    const { items, pagination } = await this.access.paginate(
      qb,
      page,
      limit,
      'transition.created_at',
      'transition.id',
    );

    return toPaginatedSecurityEventTransitionResponse(items, pagination);
  }

  /**
   * Appends a status/resolution transition. No mutable field on the parent
   * security event is ever written (F27/B4).
   */
  async updateStatus(
    input: UpdateEventStatusInput,
    actor: Step6Actor,
  ): Promise<any> {
    this.access.validateReason(
      input.reason,
      'A reason is required to update a security event.',
    );
    this.access.validateNotes(input.notes);

    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.assertSecurityManage(scope);

      const event = await this.getEventForMutation(manager, input.eventId);
      const existing = await this.loadDerivedStates(manager, [event]);
      const current =
        existing.get(Number(event.id)) ??
        deriveSecurityEventState(event, [], []);
      const oldValues = this.eventSnapshot(event, current);

      if (TERMINAL_STATUSES.includes(current.status)) {
        throw new ConflictException(
          `A ${current.status} security event cannot be changed.`,
        );
      }
      if (current.status === input.status) {
        throw new ConflictException(
          'The security event is already in the requested status.',
        );
      }

      const terminal = TERMINAL_STATUSES.includes(input.status);
      const normalizedNotes = terminal
        ? this.access.normalizeNotes(input.notes)
        : null;

      await appendSecurityEventTransition(manager, {
        eventId: event.id,
        fromStatus: current.status,
        toStatus: input.status,
        reason: input.reason,
        notes: normalizedNotes,
        actorUserId: scope.user.id,
        actorRole: scope.roleCode,
        changeType: terminal ? 'resolution' : 'status',
      });

      const nextDerived: SecurityEventDerivedState = {
        ...current,
        status: input.status,
        resolved_by: terminal ? scope.user.id : null,
        resolved_at: terminal ? new Date() : null,
        resolution_notes: terminal ? redactText(normalizedNotes) : null,
      };

      await this.auditService.createCritical(
        {
          user_id: scope.user.id,
          action: 'SECURITY_EVENT_STATUS_CHANGED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: event.id,
          description: `Security event status changed to ${input.status}.`,
          old_values: oldValues,
          new_values: this.eventSnapshot(event, nextDerived),
        },
        manager,
      );

      return this.loadDetail(manager, event.id);
    });
  }

  /** Used by rule evaluation; accepts the caller's manager to stay atomic. */
  async recordRuleEvent(
    manager: EntityManager,
    input: RecordRuleEventInput,
  ): Promise<SecurityEvent> {
    return createSecurityEventWithOccurrence(manager, {
      eventType: input.eventType,
      severity: input.severity,
      reason: input.reason,
      description: input.description,
      actorUserId: input.actorUserId,
      actorUsername: input.actorUsername,
      actorRole: input.actorRole,
      targetType: input.targetType,
      targetId: input.targetId,
      departmentId: input.departmentId,
      sectionId: input.sectionId,
      details: input.details ?? null,
      recordedBy: input.actorUserId ?? null,
      source: 'rule_evaluation',
    });
  }

  /**
   * Fail-closed variant used by security rule evaluation. A failure to persist
   * the event must abort the protected operation, just like a critical audit
   * failure. The caller's manager keeps the write inside the active transaction.
   */
  async recordRuleEventCritical(
    manager: EntityManager,
    input: RecordRuleEventInput,
  ): Promise<SecurityEvent> {
    try {
      return await this.recordRuleEvent(manager, input);
    } catch {
      throw new InternalServerErrorException(
        'Critical security event logging failed. The operation was aborted.',
      );
    }
  }

  assertSecurityRead(scope: Step6Scope): void {
    const role = scope.roleCode;
    if (
      role !== SYSTEM_ADMINISTRATOR &&
      role !== EXECUTIVE_OFFICER &&
      role !== ASSISTANT_SECRETARY
    ) {
      throw new ForbiddenException(
        'Your role cannot read security event records.',
      );
    }

    if (role === ASSISTANT_SECRETARY && !scope.mappedDepartmentId) {
      throw new ForbiddenException(
        'An active Assistant Secretary mapping is required to read security events.',
      );
    }
  }

  assertSecurityManage(scope: Step6Scope): void {
    const role = scope.roleCode;
    if (role !== SYSTEM_ADMINISTRATOR && role !== EXECUTIVE_OFFICER) {
      throw new ForbiddenException(
        'Only system administrators and executive officers may manage security events.',
      );
    }
  }

  assertRuleManage(scope: Step6Scope): void {
    if (scope.roleCode !== SYSTEM_ADMINISTRATOR) {
      throw new ForbiddenException(
        'Only system administrators may manage security event rules.',
      );
    }
  }

  assertRequestedDepartment(scope: Step6Scope, departmentId: number): void {
    if (
      scope.roleCode === ASSISTANT_SECRETARY &&
      !this.access.isDepartmentInScope(scope, departmentId)
    ) {
      throw new ForbiddenException(
        'The requested Department is outside your security scope.',
      );
    }
  }

  private async resolveEventTarget(
    manager: EntityManager,
    input: CreateSecurityEventInput,
    scope: Step6Scope,
  ): Promise<{
    actorUserId: number | null;
    actorUsername: string | null;
    actorRole: string | null;
    departmentId: number | null;
    sectionId: number | null;
  }> {
    let actorUserId = scope.user.id;
    let actorUsername = scope.user.username;
    let actorRole = scope.roleCode;

    if (input.actorUserId && Number(input.actorUserId) !== scope.user.id) {
      const subject = await this.access.getActiveUser(
        manager,
        input.actorUserId,
      );
      actorUserId = subject.id;
      actorUsername = subject.username;
      actorRole = subject.role?.code ?? null;
    }

    let departmentId = input.departmentId ?? scope.user.departmentId ?? null;
    if (departmentId !== null) {
      const department = await this.access.getActiveDepartment(
        manager,
        departmentId,
      );
      departmentId = department.id;
    }

    if (
      scope.roleCode === ASSISTANT_SECRETARY &&
      departmentId !== null &&
      !this.access.isDepartmentInScope(scope, departmentId)
    ) {
      throw new ForbiddenException(
        'The security event Department is outside your mapped scope.',
      );
    }

    let sectionId = input.sectionId ?? null;
    if (sectionId !== null) {
      const section = await this.access.getActiveSection(manager, sectionId);
      if (
        departmentId !== null &&
        Number(section.department_id) !== Number(departmentId)
      ) {
        throw new BadRequestException(
          'The target Section must belong to the target Department.',
        );
      }
      sectionId = section.id;
    }

    return {
      actorUserId,
      actorUsername,
      actorRole,
      departmentId,
      sectionId,
    };
  }

  private buildEventQuery(): SelectQueryBuilder<SecurityEvent> {
    return this.eventRepository
      .createQueryBuilder('event')
      .leftJoin('event.actor', 'actor')
      .addSelect(this.access.safeUserSelect('actor'))
      .leftJoin('actor.role', 'actorRole')
      .addSelect(['actorRole.id', 'actorRole.code'])
      .leftJoin('event.department', 'department')
      .addSelect(this.access.safeDepartmentSelect('department'))
      .leftJoin('event.section', 'section')
      .addSelect(this.access.safeSectionSelect('section'))
      .leftJoin('event.resolver', 'resolver')
      .addSelect(this.access.safeUserSelect('resolver'))
      .leftJoin('resolver.role', 'resolverRole')
      .addSelect(['resolverRole.id', 'resolverRole.code'])
      .leftJoin('event.creator', 'creator')
      .addSelect(this.access.safeUserSelect('creator'))
      .leftJoin('creator.role', 'creatorRole')
      .addSelect(['creatorRole.id', 'creatorRole.code']);
  }

  private applyScope(
    qb: SelectQueryBuilder<SecurityEvent>,
    scope: Step6Scope,
  ): void {
    if (scope.roleCode === ASSISTANT_SECRETARY && scope.mappedDepartmentId) {
      qb.andWhere(
        '(event.department_id = :scopeDepartmentId OR event.department_id = :mappedDepartmentId)',
        {
          scopeDepartmentId: scope.departmentId,
          mappedDepartmentId: scope.mappedDepartmentId,
        },
      );
    }
  }

  /**
   * Filters on the effective (latest transition) status so callers never see
   * stale values from the immutable parent row.
   */
  private applyEffectiveStatusFilter(
    qb: SelectQueryBuilder<SecurityEvent>,
    status: SecurityEventStatus,
  ): void {
    const latestStatus = `SELECT st.event_id
      FROM security_event_status_history st
      WHERE st.id = (
        SELECT MAX(st2.id) FROM security_event_status_history st2
        WHERE st2.event_id = st.event_id
      )
      AND st.to_status = :effectiveStatus`;

    if (status === SecurityEventStatus.OPEN) {
      qb.andWhere(
        `(NOT EXISTS (SELECT 1 FROM security_event_status_history initialSt WHERE initialSt.event_id = event.id)
          OR event.id IN (${latestStatus}))`,
        { effectiveStatus: status },
      );
      return;
    }

    qb.andWhere(`event.id IN (${latestStatus})`, {
      effectiveStatus: status,
    });
  }

  private async getEventForRead(
    manager: EntityManager,
    eventId: number,
    scope: Step6Scope,
  ): Promise<SecurityEvent> {
    const qb = this.buildEventQueryFromManager(manager).where(
      'event.id = :eventId',
      { eventId },
    );
    this.applyScope(qb, scope);
    const event = await qb.getOne();

    if (!event) {
      throw new NotFoundException('Security event not found.');
    }
    return event;
  }

  private async getEventForMutation(
    manager: EntityManager,
    eventId: number,
  ): Promise<SecurityEvent> {
    const event = await manager
      .getRepository(SecurityEvent)
      .createQueryBuilder('event')
      .setLock('pessimistic_write')
      .where('event.id = :eventId', { eventId })
      .getOne();

    if (!event) {
      throw new NotFoundException('Security event not found.');
    }

    return event;
  }

  /** Batch-loads immutable rows and computes the derived read projection. */
  private async loadDerivedStates(
    manager: EntityManager,
    events: SecurityEvent[],
  ): Promise<Map<number, SecurityEventDerivedState>> {
    const result = new Map<number, SecurityEventDerivedState>();
    if (!events.length) {
      return result;
    }

    const ids = events.map((event) => Number(event.id));
    const [occurrences, transitions] = await Promise.all([
      manager
        .getRepository(SecurityEventOccurrence)
        .createQueryBuilder('occurrence')
        .where('occurrence.event_id IN (:...eventIds)', { eventIds: ids })
        .getMany(),
      manager
        .getRepository(SecurityEventStatusTransition)
        .createQueryBuilder('transition')
        .leftJoin('transition.actor', 'actor')
        .addSelect(this.access.safeUserSelect('actor'))
        .leftJoin('actor.role', 'actorRole')
        .addSelect(['actorRole.id', 'actorRole.code'])
        .where('transition.event_id IN (:...eventIds)', { eventIds: ids })
        .getMany(),
    ]);

    const occurrencesByEvent = new Map<number, SecurityEventOccurrence[]>();
    for (const occurrence of occurrences) {
      const list = occurrencesByEvent.get(Number(occurrence.event_id)) ?? [];
      list.push(occurrence);
      occurrencesByEvent.set(Number(occurrence.event_id), list);
    }
    const transitionsByEvent = new Map<number, SecurityEventStatusTransition[]>();
    for (const transition of transitions) {
      const list = transitionsByEvent.get(Number(transition.event_id)) ?? [];
      list.push(transition);
      transitionsByEvent.set(Number(transition.event_id), list);
    }

    for (const event of events) {
      const eventId = Number(event.id);
      result.set(
        eventId,
        deriveSecurityEventState(
          event,
          occurrencesByEvent.get(eventId) ?? [],
          transitionsByEvent.get(eventId) ?? [],
        ),
      );
    }

    return result;
  }

  private async loadDetail(
    manager: EntityManager,
    eventId: number,
  ): Promise<any> {
    const event = await this.buildEventQueryFromManager(manager)
      .where('event.id = :eventId', { eventId })
      .getOne();

    if (!event) {
      throw new NotFoundException('Security event not found.');
    }

    const derived = await this.loadDerivedStates(manager, [event]);
    return this.securityEventResponse(
      event,
      derived.get(Number(event.id)),
    );
  }

  private buildEventQueryFromManager(
    manager: EntityManager,
  ): SelectQueryBuilder<SecurityEvent> {
    return manager
      .getRepository(SecurityEvent)
      .createQueryBuilder('event')
      .leftJoin('event.actor', 'actor')
      .addSelect(this.access.safeUserSelect('actor'))
      .leftJoin('actor.role', 'actorRole')
      .addSelect(['actorRole.id', 'actorRole.code'])
      .leftJoin('event.department', 'department')
      .addSelect(this.access.safeDepartmentSelect('department'))
      .leftJoin('event.section', 'section')
      .addSelect(this.access.safeSectionSelect('section'))
      .leftJoin('event.resolver', 'resolver')
      .addSelect(this.access.safeUserSelect('resolver'))
      .leftJoin('resolver.role', 'resolverRole')
      .addSelect(['resolverRole.id', 'resolverRole.code'])
      .leftJoin('event.creator', 'creator')
      .addSelect(this.access.safeUserSelect('creator'))
      .leftJoin('creator.role', 'creatorRole')
      .addSelect(['creatorRole.id', 'creatorRole.code']);
  }

  private securityEventResponse(
    event: SecurityEvent,
    derived?: SecurityEventDerivedState,
  ): any {
    return toSafeSecurityEvent(event, derived);
  }

  private eventSnapshot(
    event: SecurityEvent,
    derived?: SecurityEventDerivedState,
  ): Record<string, any> {
    return {
      id: event.id,
      event_type: event.event_type,
      severity: event.severity,
      status: derived ? derived.status : event.status,
      actor_user_id: event.actor_user_id ?? null,
      target_type: event.target_type ?? null,
      target_id: event.target_id ?? null,
      department_id: event.department_id ?? null,
      section_id: event.section_id ?? null,
      reason: redactSecurityEventText(event.reason),
      description: redactSecurityEventText(event.description),
      details: event.details ?? null,
      occurred_at: event.first_seen_at,
      last_seen_at: derived ? derived.last_seen_at : event.last_seen_at,
      resolution_notes: derived
        ? derived.resolution_notes
        : redactSecurityEventText(event.resolution_notes),
    };
  }
}
