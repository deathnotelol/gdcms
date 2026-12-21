import {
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
import { redactSensitive, redactText } from '../audit/audit-redaction.util';
import {
  DocumentAccessService,
  Step6Actor,
} from '../document-access/document-access.service';

import { appendSecurityEventRuleTrigger } from './security-event-append.util';
import { SecurityEvent } from './security-event.entity/security-event.entity';
import { SecurityEventRule } from './security-event.entity/security-event-rule.entity/security-event-rule.entity';
import { SecurityEventRuleVersion } from './security-event.entity/security-event-rule-version.entity/security-event-rule-version.entity';
import { SecurityEventRuleTrigger } from './security-event.entity/security-event-rule-trigger.entity/security-event-rule-trigger.entity';
import { SecurityEventOccurrence } from './security-event.entity/security-event-occurrence.entity/security-event-occurrence.entity';
import {
  SecurityEventSeverity,
  SecurityEventType,
  SecurityRuleAction,
} from './security-event.enums';
import { SecurityEventRuleQueryDto } from './dto/security-event-rule-query.dto/security-event-rule-query.dto';
import { SecurityEventHistoryQueryDto } from './dto/security-event-history-query.dto/security-event-history-query.dto';
import { SecurityEventRuleEvaluationDto } from './dto/security-event-response.dto/security-event-response.dto';
import {
  SecurityEventRuleDerivedState,
  toPaginatedSecurityEventRuleResponse,
  toPaginatedSecurityEventRuleVersionResponse,
  toSafeSecurityEventRule,
} from './security-event.mapper';
import { SecurityEventsService } from './security-events.service';

const AUDIT_ENTITY_TYPE = 'security_event_rule';

/**
 * Flattened, read-only view of a rule's effective version. Evaluation and
 * responses use this type instead of mutating the base rule row.
 */
interface EffectiveSecurityRule {
  id: number;
  versionId: number | null;
  version: number;
  code: string;
  name: string;
  description: string | null;
  event_type: SecurityEventType;
  severity: SecurityEventSeverity;
  action: SecurityRuleAction;
  threshold_count: number;
  window_minutes: number;
  is_active: boolean;
  conditions: Record<string, any> | null;
  created_by: number;
  created_at: Date | null;
}

export interface CreateSecurityEventRuleInput {
  code: string;
  name: string;
  description?: string;
  eventType: SecurityEventType;
  severity: SecurityEventSeverity;
  action: SecurityRuleAction;
  thresholdCount: number;
  windowMinutes: number;
  isActive?: boolean;
  conditions?: Record<string, any>;
  reason: string;
}

export interface UpdateSecurityEventRuleInput {
  name?: string;
  description?: string;
  severity?: SecurityEventSeverity;
  action?: SecurityRuleAction;
  thresholdCount?: number;
  windowMinutes?: number;
  isActive?: boolean;
  conditions?: Record<string, any>;
  reason: string;
}

export interface EvaluateSecurityEventInput {
  eventType: SecurityEventType;
  severity: SecurityEventSeverity;
  reason: string;
  description?: string;
  actorUserId?: number;
  targetType?: string;
  targetId?: number;
  departmentId?: number;
  details?: Record<string, any>;
}

@Injectable()
export class SecurityEventRulesService {
  constructor(
    @InjectRepository(SecurityEventRule)
    private readonly ruleRepository: Repository<SecurityEventRule>,
    @InjectRepository(SecurityEvent)
    private readonly eventRepository: Repository<SecurityEvent>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly access: DocumentAccessService,
    private readonly eventsService: SecurityEventsService,
  ) {}

  async create(
    input: CreateSecurityEventRuleInput,
    actor: Step6Actor,
  ): Promise<any> {
    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.eventsService.assertRuleManage(scope);
      this.access.validateReason(
        input.reason,
        'A reason is required to create a security event rule.',
      );

      const code = input.code.trim().toLowerCase();
      await this.ensureCodeAvailable(manager, code);

      const rule = manager.create(SecurityEventRule, {
        code,
        name: input.name.trim(),
        description: redactText(this.access.normalizeDescription(input.description)),
        event_type: input.eventType,
        severity: input.severity,
        action: input.action,
        threshold_count: input.thresholdCount,
        window_minutes: input.windowMinutes,
        is_active: input.isActive ?? true,
        conditions: input.conditions ? redactSensitive(input.conditions) : null,
        trigger_count: 0,
        last_triggered_at: null,
        created_by: scope.user.id,
        updated_by: null,
      });
      const saved = await manager.save(SecurityEventRule, rule);

      const version = manager.create(SecurityEventRuleVersion, {
        rule_id: saved.id,
        version: 1,
        previous_version_id: null,
        name: saved.name,
        description: saved.description,
        event_type: saved.event_type,
        severity: saved.severity,
        action: saved.action,
        threshold_count: saved.threshold_count,
        window_minutes: saved.window_minutes,
        is_active: saved.is_active,
        conditions: saved.conditions,
        change_reason: redactText(input.reason.trim()) ?? '',
        created_by: scope.user.id,
      });
      const savedVersion = await manager.save(SecurityEventRuleVersion, version);

      await this.auditService.createCritical(
        {
          user_id: scope.user.id,
          action: 'SECURITY_EVENT_RULE_CREATED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: saved.id,
          description: `Security event rule created: ${saved.code}. Reason: ${redactText(input.reason.trim())}`,
          old_values: null,
          new_values: this.ruleSnapshot(
            this.toEffectiveRule(saved, savedVersion),
          ),
        },
        manager,
      );

      return this.loadDetail(manager, saved.id);
    });
  }

  async findAll(
    actor: Step6Actor,
    query: SecurityEventRuleQueryDto,
  ): Promise<any> {
    const { page, limit } = this.access.normalizePagination(query);
    const scope = await this.access.resolveScope(actor);
    this.eventsService.assertSecurityRead(scope);

    const qb = this.buildRuleQuery();
    this.access.applyDateFilters(qb, query, 'rule.created_at');
    this.applyEffectiveRuleFilters(qb, query);

    const { items, pagination } = await this.access.paginate(
      qb,
      page,
      limit,
      'rule.created_at',
      'rule.id',
    );
    const ids = items.map((rule) => Number(rule.id));
    const versions = await this.loadEffectiveVersionMap(
      this.dataSource.manager,
      ids,
    );
    const stats = await this.loadRuleStats(this.dataSource.manager, ids, versions);

    return toPaginatedSecurityEventRuleResponse(
      items,
      pagination,
      versions,
      stats,
    );
  }

  async findOne(actor: Step6Actor, ruleId: number): Promise<any> {
    const scope = await this.access.resolveScope(actor);
    this.eventsService.assertSecurityRead(scope);

    const rule = await this.buildRuleQuery()
      .where('rule.id = :ruleId', { ruleId })
      .getOne();

    if (!rule) {
      throw new NotFoundException('Security event rule not found.');
    }

    return this.loadDetail(this.dataSource.manager, ruleId);
  }

  /** Historical versions stay available; no version is ever updated/erased. */
  async findVersions(
    actor: Step6Actor,
    ruleId: number,
    query: SecurityEventHistoryQueryDto,
  ): Promise<any> {
    const { page, limit } = this.access.normalizePagination(query);
    const scope = await this.access.resolveScope(actor);
    this.eventsService.assertSecurityRead(scope);

    const exists = await this.ruleRepository
      .createQueryBuilder('rule')
      .where('rule.id = :ruleId', { ruleId })
      .getOne();
    if (!exists) {
      throw new NotFoundException('Security event rule not found.');
    }

    const qb = this.dataSource.manager
      .getRepository(SecurityEventRuleVersion)
      .createQueryBuilder('version')
      .leftJoin('version.creator', 'creator')
      .addSelect(this.access.safeUserSelect('creator'))
      .leftJoin('creator.role', 'creatorRole')
      .addSelect(['creatorRole.id', 'creatorRole.code'])
      .where('version.rule_id = :ruleId', { ruleId });
    this.access.applyDateFilters(qb, query, 'version.created_at');

    const { items, pagination } = await this.access.paginate(
      qb,
      page,
      limit,
      'version.created_at',
      'version.id',
    );

    return toPaginatedSecurityEventRuleVersionResponse(items, pagination);
  }

  /**
   * Appends a new immutable version instead of updating the rule row.
   * Retirement/disable is expressed by a new version with `is_active = false`;
   * no delete path exists.
   */
  async update(
    ruleId: number,
    input: UpdateSecurityEventRuleInput,
    actor: Step6Actor,
  ): Promise<any> {
    return this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      this.eventsService.assertRuleManage(scope);
      this.access.validateReason(
        input.reason,
        'A reason is required to update a security event rule.',
      );

      const rule = await this.getRuleForMutation(manager, ruleId);
      const currentVersion = await this.loadCurrentVersion(manager, ruleId);
      const current = this.toEffectiveRule(rule, currentVersion);
      const oldValues = this.ruleSnapshot(current);

      const nextVersion = manager.create(SecurityEventRuleVersion, {
        rule_id: rule.id,
        version: current.version + 1,
        previous_version_id: current.versionId,
        name:
          input.name !== undefined
            ? input.name.trim()
            : current.name,
        description:
          input.description !== undefined
            ? redactText(this.access.normalizeDescription(input.description))
            : current.description,
        event_type: current.event_type,
        severity: input.severity ?? current.severity,
        action: input.action ?? current.action,
        threshold_count: input.thresholdCount ?? current.threshold_count,
        window_minutes: input.windowMinutes ?? current.window_minutes,
        is_active: input.isActive ?? current.is_active,
        conditions:
          input.conditions !== undefined
            ? redactSensitive(input.conditions)
            : current.conditions,
        change_reason: redactText(input.reason.trim()) ?? '',
        created_by: scope.user.id,
      });
      const saved = await manager.save(SecurityEventRuleVersion, nextVersion);

      await this.auditService.createCritical(
        {
          user_id: scope.user.id,
          action: 'SECURITY_EVENT_RULE_UPDATED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: rule.id,
          description: `Security event rule updated: ${rule.code}. Reason: ${redactText(input.reason.trim())}`,
          old_values: oldValues,
          new_values: this.ruleSnapshot(
            this.toEffectiveRule(rule, saved),
          ),
        },
        manager,
      );

      return this.loadDetail(manager, rule.id);
    });
  }

  async evaluate(
    input: EvaluateSecurityEventInput,
    actor: Step6Actor,
    options?: { requestEnforcement?: boolean },
  ): Promise<SecurityEventRuleEvaluationDto[]> {
    this.access.validateReason(
      input.reason,
      'A reason is required to evaluate security rules.',
    );
    if (input.description !== undefined) {
      this.access.assertDescription(input.description);
    }

    const requestEnforcement = options?.requestEnforcement === true;

    // BLOCK is evaluated centrally here and is never weakened by permission
    // slugs, role metadata, or caller-supplied details. Existing hard role,
    // scope, and classification checks remain in their respective services.
    const outcome = await this.dataSource.transaction(async (manager) => {
      const scope = await this.access.resolveScope(actor, manager);
      if (!requestEnforcement) {
        this.eventsService.assertSecurityManage(scope);
      }

      const subject = input.actorUserId
        ? await this.access.getActiveUser(manager, input.actorUserId)
        : null;
      let departmentId = input.departmentId ?? subject?.departmentId ?? null;
      if (departmentId !== null) {
        const department = await this.access.getActiveDepartment(
          manager,
          departmentId,
        );
        departmentId = department.id;
      }

      const baseRules = await manager
        .getRepository(SecurityEventRule)
        .createQueryBuilder('rule')
        .where('rule.id IS NOT NULL')
        .orderBy('rule.threshold_count', 'ASC')
        .getMany();
      const versions = await this.loadEffectiveVersionMap(
        manager,
        baseRules.map((rule) => Number(rule.id)),
      );

      // Effective versions replace the base row as the evaluation source.
      // Rules that predate the version table fall back to their base row, so
      // a not-yet-migrated deployment keeps identical BLOCK behaviour.
      const candidates = baseRules
        .map((rule) => this.toEffectiveRule(rule, versions.get(Number(rule.id))))
        .filter((rule) => {
          if (!rule.is_active) {
            return false;
          }
          return requestEnforcement
            ? rule.action === SecurityRuleAction.BLOCK
            : rule.event_type === input.eventType;
        })
        .sort(
          (left, right) =>
            left.threshold_count - right.threshold_count ||
            Number(left.id) - Number(right.id),
        );

      const results: SecurityEventRuleEvaluationDto[] = [];
      const windowEnd = new Date();
      let blocked = false;

      for (const candidate of candidates) {
        // Locking the identity row serializes concurrent evaluations without
        // issuing an UPDATE (the table is append-only in the database).
        const rule = await this.getRuleForMutation(manager, candidate.id);
        const effective = this.toEffectiveRule(
          rule,
          versions.get(Number(rule.id)),
        );
        if (!this.matchesConditions(effective, input, subject?.role?.code ?? null)) {
          continue;
        }

        const windowStart = new Date(
          windowEnd.getTime() - effective.window_minutes * 60 * 1000,
        );
        const matchedCount =
          (await this.countMatchingEvents(manager, effective, {
            actorUserId: subject?.id ?? null,
            departmentId,
            targetType: input.targetType ?? null,
            windowStart,
            windowEnd,
          })) + 1;
        const triggered = matchedCount >= effective.threshold_count;
        const isBlock = effective.action === SecurityRuleAction.BLOCK;

        let securityEventId: number | null = null;

        if (triggered) {
          // The event and critical audit record are written inside the active
          // transaction. If either write fails, the exception rolls back the
          // whole evaluation and the operation fails closed.
          const event = await this.eventsService.recordRuleEventCritical(
            manager,
            {
              eventType: requestEnforcement
                ? effective.event_type
                : isBlock
                  ? SecurityEventType.AUTHORIZATION_DENIED
                  : SecurityEventType.RULE_TRIGGERED,
              severity: effective.severity,
              reason: input.reason,
              description:
                input.description?.trim() ||
                (requestEnforcement
                  ? `SYSTEM_SECURITY_BLOCK: rule ${effective.code} denied the request after ${matchedCount} event(s).`
                  : isBlock
                    ? `Security rule ${effective.code} denied the operation after ${matchedCount} event(s).`
                    : `Security rule ${effective.code} matched ${matchedCount} event(s).`),
              actorUserId: subject?.id ?? scope.user.id,
              actorUsername: subject?.username ?? scope.user.username,
              actorRole: subject?.role?.code ?? scope.roleCode,
              departmentId,
              sectionId: null,
              targetType: input.targetType ?? null,
              targetId: input.targetId ?? null,
              details: {
                rule_id: effective.id,
                rule_version_id: effective.versionId,
                rule_code: effective.code,
                action: effective.action,
                matched_count: matchedCount,
                threshold_count: effective.threshold_count,
                window_minutes: effective.window_minutes,
                conditions: effective.conditions ?? null,
                source_event_type: input.eventType,
                details: input.details ?? null,
              },
            },
          );
          securityEventId = event.id;

          await appendSecurityEventRuleTrigger(manager, {
            ruleId: effective.id,
            ruleVersionId: effective.versionId,
            securityEventId,
            matchedCount,
            actorUserId: scope.user.id,
          });

          await this.auditService.createCritical(
            {
              user_id: scope.user.id,
              action: isBlock
                ? 'SECURITY_EVENT_RULE_BLOCKED'
                : 'SECURITY_EVENT_RULE_TRIGGERED',
              entity_type: AUDIT_ENTITY_TYPE,
              entity_id: effective.id,
              description: isBlock
                ? `Security rule ${effective.code} blocked the operation (${effective.action}).`
                : `Security event rule triggered: ${effective.code} (${effective.action}).`,
              old_values: null,
              new_values: {
                ...this.ruleSnapshot(effective),
                security_event_id: securityEventId,
                matched_count: matchedCount,
              },
            },
            manager,
          );

          if (isBlock) {
            blocked = true;
          }
        }

        results.push({
          rule_id: effective.id,
          code: effective.code,
          action: effective.action,
          severity: effective.severity,
          matched_count: matchedCount,
          threshold_count: effective.threshold_count,
          window_minutes: effective.window_minutes,
          triggered,
          security_event_id: securityEventId,
        });

        // Do not perform further rule work once a blocking rule has fired.
        if (blocked) {
          break;
        }
      }

      return { results, blocked };
    });

    // Throw only after the transaction commits so the security event and
    // critical audit record survive the denial. The client receives a generic
    // message with no rule code, thresholds, or other internal details.
    if (outcome.blocked) {
      throw new ForbiddenException('Access denied by security policy.');
    }

    return outcome.results;
  }

  /**
   * Central request-time BLOCK enforcement.
   *
   * Every authenticated HTTP request passes through this path before the
   * controller runs, so a BLOCK rule cannot be bypassed by switching
   * controllers, routes, DTOs, or API paths. It evaluates only active BLOCK
   * rule versions and never consults Permission slugs.
   */
  async enforceRequestBlocks(
    actor: Step6Actor,
    request: { method: string; path: string },
  ): Promise<void> {
    const safePath =
      typeof request.path === 'string' ? request.path.slice(0, 500) : '';

    await this.evaluate(
      {
        eventType: SecurityEventType.AUTHORIZATION_DENIED,
        severity: SecurityEventSeverity.HIGH,
        reason: 'SYSTEM_SECURITY_BLOCK',
        description: `SYSTEM_SECURITY_BLOCK: request ${request.method ?? 'UNKNOWN'} ${safePath} evaluated against active BLOCK rules.`,
        actorUserId: actor.userId,
        departmentId: actor.departmentId ?? undefined,
        targetType: 'http_request',
        details: {
          method: request.method ?? null,
          path: safePath || null,
        },
      },
      actor,
      { requestEnforcement: true },
    );
  }

  private matchesConditions(
    rule: EffectiveSecurityRule,
    input: EvaluateSecurityEventInput,
    actorRole: string | null,
  ): boolean {
    const conditions = rule.conditions ?? {};
    for (const [key, expected] of Object.entries(conditions)) {
      let actual: unknown;
      switch (key) {
        case 'actor_role':
          actual = actorRole;
          break;
        case 'department_id':
          actual = input.departmentId ?? null;
          break;
        case 'target_type':
          actual = input.targetType ?? null;
          break;
        case 'severity':
          actual = input.severity;
          break;
        default:
          actual = input.details?.[key] ?? null;
          break;
      }
      if (actual !== expected) {
        return false;
      }
    }
    return true;
  }

  private async countMatchingEvents(
    manager: EntityManager,
    rule: EffectiveSecurityRule,
    filters: {
      actorUserId: number | null;
      departmentId: number | null;
      targetType: string | null;
      windowStart: Date;
      windowEnd: Date;
    },
  ): Promise<number> {
    // Count immutable occurrences rather than the immutable parent event rows.
    const qb = manager
      .getRepository(SecurityEventOccurrence)
      .createQueryBuilder('occurrence')
      .innerJoin('occurrence.event', 'event')
      .where('event.event_type = :eventType', { eventType: rule.event_type })
      .andWhere('occurrence.occurred_at >= :windowStart', {
        windowStart: filters.windowStart,
      })
      .andWhere('occurrence.occurred_at <= :windowEnd', {
        windowEnd: filters.windowEnd,
      });

    if (filters.actorUserId !== null) {
      qb.andWhere('event.actor_user_id = :actorUserId', {
        actorUserId: filters.actorUserId,
      });
    }
    if (filters.departmentId !== null) {
      qb.andWhere('event.department_id = :departmentId', {
        departmentId: filters.departmentId,
      });
    }
    if (filters.targetType !== null) {
      qb.andWhere('event.target_type = :targetType', {
        targetType: filters.targetType,
      });
    }

    return qb.getCount();
  }

  private async ensureCodeAvailable(
    manager: EntityManager,
    code: string,
  ): Promise<void> {
    const existing = await manager
      .getRepository(SecurityEventRule)
      .createQueryBuilder('rule')
      .setLock('pessimistic_write')
      .where('rule.code = :code', { code })
      .getOne();

    if (existing) {
      throw new ConflictException(
        'A security event rule with this code already exists.',
      );
    }
  }

  private async getRuleForMutation(
    manager: EntityManager,
    ruleId: number,
  ): Promise<SecurityEventRule> {
    const rule = await manager
      .getRepository(SecurityEventRule)
      .createQueryBuilder('rule')
      .setLock('pessimistic_write')
      .where('rule.id = :ruleId', { ruleId })
      .getOne();

    if (!rule) {
      throw new NotFoundException('Security event rule not found.');
    }

    return rule;
  }

  private buildRuleQuery(): SelectQueryBuilder<SecurityEventRule> {
    return this.ruleRepository
      .createQueryBuilder('rule')
      .leftJoin('rule.creator', 'creator')
      .addSelect(this.access.safeUserSelect('creator'))
      .leftJoin('creator.role', 'creatorRole')
      .addSelect(['creatorRole.id', 'creatorRole.code'])
      .leftJoin('rule.updater', 'updater')
      .addSelect(this.access.safeUserSelect('updater'))
      .leftJoin('updater.role', 'updaterRole')
      .addSelect(['updaterRole.id', 'updaterRole.code']);
  }

  private async loadDetail(
    manager: EntityManager,
    ruleId: number,
  ): Promise<any> {
    const rule = await manager
      .getRepository(SecurityEventRule)
      .createQueryBuilder('rule')
      .leftJoin('rule.creator', 'creator')
      .addSelect(this.access.safeUserSelect('creator'))
      .leftJoin('creator.role', 'creatorRole')
      .addSelect(['creatorRole.id', 'creatorRole.code'])
      .leftJoin('rule.updater', 'updater')
      .addSelect(this.access.safeUserSelect('updater'))
      .leftJoin('updater.role', 'updaterRole')
      .addSelect(['updaterRole.id', 'updaterRole.code'])
      .where('rule.id = :ruleId', { ruleId })
      .getOne();

    if (!rule) {
      throw new NotFoundException('Security event rule not found.');
    }

    const versions = await this.loadEffectiveVersionMap(manager, [ruleId]);
    const stats = await this.loadRuleStats(manager, [ruleId], versions);
    return toSafeSecurityEventRule(
      rule,
      versions.get(Number(ruleId)),
      stats.get(Number(ruleId)),
    );
  }

  private toEffectiveRule(
    rule: SecurityEventRule,
    version?: SecurityEventRuleVersion | null,
  ): EffectiveSecurityRule {
    return {
      id: Number(rule.id),
      versionId: version ? Number(version.id) : null,
      version: version ? Number(version.version) : 0,
      code: rule.code,
      name: version ? version.name : rule.name,
      description: version ? version.description : rule.description,
      event_type: version ? version.event_type : rule.event_type,
      severity: version ? version.severity : rule.severity,
      action: version ? version.action : rule.action,
      threshold_count: version
        ? version.threshold_count
        : rule.threshold_count,
      window_minutes: version ? version.window_minutes : rule.window_minutes,
      is_active: version ? version.is_active : rule.is_active,
      conditions: version ? version.conditions : rule.conditions,
      created_by: version ? version.created_by : rule.created_by,
      created_at: version ? version.created_at : rule.created_at,
    };
  }

  private buildVersionQuery(
    manager: EntityManager,
  ): SelectQueryBuilder<SecurityEventRuleVersion> {
    return manager
      .getRepository(SecurityEventRuleVersion)
      .createQueryBuilder('version')
      .leftJoin('version.creator', 'creator')
      .addSelect(this.access.safeUserSelect('creator'))
      .leftJoin('creator.role', 'creatorRole')
      .addSelect(['creatorRole.id', 'creatorRole.code']);
  }

  /** Latest version per rule id; legacy rules without versions fall back. */
  private async loadEffectiveVersionMap(
    manager: EntityManager,
    ruleIds: number[],
  ): Promise<Map<number, SecurityEventRuleVersion>> {
    const result = new Map<number, SecurityEventRuleVersion>();
    if (!ruleIds.length) {
      return result;
    }

    const versions = await this.buildVersionQuery(manager)
      .where('version.rule_id IN (:...ruleIds)', { ruleIds })
      .getMany();

    for (const version of versions) {
      const current = result.get(Number(version.rule_id));
      if (
        !current ||
        Number(version.version) > Number(current.version) ||
        (Number(version.version) === Number(current.version) &&
          Number(version.id) > Number(current.id))
      ) {
        result.set(Number(version.rule_id), version);
      }
    }

    return result;
  }

  private async loadCurrentVersion(
    manager: EntityManager,
    ruleId: number,
  ): Promise<SecurityEventRuleVersion | null> {
    return (
      (await this.buildVersionQuery(manager)
        .where('version.rule_id = :ruleId', { ruleId })
        .orderBy('version.version', 'DESC')
        .addOrderBy('version.id', 'DESC')
        .getOne()) ?? null
    );
  }

  /** Trigger stats are derived from append-only rows (never UPDATEd). */
  private async loadRuleStats(
    manager: EntityManager,
    ruleIds: number[],
    versions: Map<number, SecurityEventRuleVersion>,
  ): Promise<Map<number, SecurityEventRuleDerivedState>> {
    const result = new Map<number, SecurityEventRuleDerivedState>();
    if (!ruleIds.length) {
      return result;
    }

    const rows = await manager
      .getRepository(SecurityEventRuleTrigger)
      .createQueryBuilder('trigger')
      .select('trigger.rule_id', 'rule_id')
      .addSelect('COUNT(trigger.id)', 'trigger_count')
      .addSelect('MAX(trigger.created_at)', 'last_triggered_at')
      .where('trigger.rule_id IN (:...ruleIds)', { ruleIds })
      .groupBy('trigger.rule_id')
      .getRawMany();

    for (const row of rows) {
      const ruleId = Number(row.rule_id);
      const version = versions.get(ruleId);
      result.set(ruleId, {
        trigger_count: Number(row.trigger_count) || 0,
        last_triggered_at: row.last_triggered_at
          ? new Date(row.last_triggered_at)
          : null,
        updated_by: version ? Number(version.created_by) : null,
        updater: version ? (version as any).creator : null,
        updated_at: version ? version.created_at : null,
      });
    }

    return result;
  }

  /** Filters operate on effective versions, with legacy base-row fallback. */
  private applyEffectiveRuleFilters(
    qb: SelectQueryBuilder<SecurityEventRule>,
    query: SecurityEventRuleQueryDto,
  ): void {
    const filters: Array<{ base: string; version: string; value: unknown }> = [];
    if (query.event_type !== undefined) {
      filters.push({
        base: 'rule.event_type',
        version: 'version.event_type',
        value: query.event_type,
      });
    }
    if (query.severity !== undefined) {
      filters.push({
        base: 'rule.severity',
        version: 'version.severity',
        value: query.severity,
      });
    }
    if (query.action !== undefined) {
      filters.push({
        base: 'rule.action',
        version: 'version.action',
        value: query.action,
      });
    }
    if (query.is_active !== undefined) {
      filters.push({
        base: 'rule.is_active',
        version: 'version.is_active',
        value: query.is_active,
      });
    }

    filters.forEach((filter, index) => {
      const parameter = `effectiveFilter${index}`;
      qb.andWhere(
        `(rule.id IN (
            SELECT effectiveVersion.rule_id
            FROM security_event_rule_versions effectiveVersion
            WHERE effectiveVersion.id = (
              SELECT MAX(latestVersion.id)
              FROM security_event_rule_versions latestVersion
              WHERE latestVersion.rule_id = effectiveVersion.rule_id
            )
            AND effectiveVersion.${filter.version} = :${parameter}
          )
          OR (NOT EXISTS (
            SELECT 1 FROM security_event_rule_versions legacyCheck
            WHERE legacyCheck.rule_id = rule.id
          ) AND ${filter.base} = :${parameter}))`,
        { [parameter]: filter.value },
      );
    });
  }

  private ruleSnapshot(rule: EffectiveSecurityRule): Record<string, any> {
    return {
      id: rule.id,
      code: rule.code,
      name: rule.name,
      description: redactText(rule.description),
      event_type: rule.event_type,
      severity: rule.severity,
      action: rule.action,
      threshold_count: rule.threshold_count,
      window_minutes: rule.window_minutes,
      is_active: rule.is_active,
      conditions: rule.conditions ? redactSensitive(rule.conditions) : null,
      version: rule.version,
      rule_version_id: rule.versionId,
      // Counters are now derived from immutable trigger rows.
      trigger_count: 0,
      last_triggered_at: null,
    };
  }
}
