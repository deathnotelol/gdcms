import { EntityManager } from 'typeorm';

import { redactSensitive, redactText } from '../audit/audit-redaction.util';

import {
  SecurityEventSeverity,
  SecurityEventStatus,
  SecurityEventType,
} from './security-event.enums';
import { SecurityEvent } from './security-event.entity/security-event.entity';
import { SecurityEventOccurrence } from './security-event.entity/security-event-occurrence.entity/security-event-occurrence.entity';
import { SecurityEventRuleTrigger } from './security-event.entity/security-event-rule-trigger.entity/security-event-rule-trigger.entity';
import { SecurityEventStatusTransition } from './security-event.entity/security-event-status-transition.entity/security-event-status-transition.entity';

/**
 * Shared append-only write helpers for security records.
 *
 * Both the security-events module and the audit-integrity service use these
 * functions so every security record is created with one immutable parent row
 * plus one immutable occurrence row. No helper issues UPDATE or DELETE.
 */

export interface AppendSecurityEventInput {
  eventType: SecurityEventType;
  severity: SecurityEventSeverity;
  reason: string;
  description: string;
  actorUserId?: number | null;
  actorUsername?: string | null;
  actorRole?: string | null;
  targetType?: string | null;
  targetId?: number | null;
  departmentId?: number | null;
  sectionId?: number | null;
  details?: Record<string, any> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  occurredAt?: Date;
  recordedBy?: number | null;
  source?: string;
}

export interface AppendSecurityEventOccurrenceInput {
  reason: string;
  description?: string | null;
  details?: Record<string, any> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  occurredAt?: Date;
  recordedBy?: number | null;
  source?: string;
}

export interface AppendSecurityEventTransitionInput {
  eventId: number;
  fromStatus: SecurityEventStatus | null;
  toStatus: SecurityEventStatus;
  reason: string;
  notes?: string | null;
  actorUserId?: number | null;
  actorRole?: string | null;
  changeType?: string;
}

/** Free text is redacted on every write path (F25). */
export function redactSecurityEventText(value?: string | null): string | null {
  return redactText(value);
}

export async function createSecurityEventWithOccurrence(
  manager: EntityManager,
  input: AppendSecurityEventInput,
): Promise<SecurityEvent> {
  const occurredAt = input.occurredAt ?? new Date();
  const reason = redactSecurityEventText(input.reason) ?? '';
  const description = redactSecurityEventText(input.description) ?? '';
  const details = input.details ? redactSensitive(input.details) : null;
  const recordedBy = input.recordedBy ?? input.actorUserId ?? null;

  const event = manager.create(SecurityEvent, {
    event_type: input.eventType,
    severity: input.severity,
    // The initial status is the only status ever written to the parent row.
    status: SecurityEventStatus.OPEN,
    actor_user_id: input.actorUserId ?? null,
    actor_username: input.actorUsername ?? null,
    actor_role: input.actorRole ?? null,
    target_type: input.targetType ?? null,
    target_id: input.targetId ?? null,
    department_id: input.departmentId ?? null,
    section_id: input.sectionId ?? null,
    reason,
    description,
    details,
    ip_address: input.ipAddress ?? null,
    user_agent: input.userAgent ?? null,
    occurrence_count: 1,
    first_seen_at: occurredAt,
    last_seen_at: occurredAt,
    resolved_by: null,
    resolved_at: null,
    resolution_notes: null,
    created_by: recordedBy,
  });
  const savedEvent = await manager.save(SecurityEvent, event);

  const occurrence = manager.create(SecurityEventOccurrence, {
    event_id: savedEvent.id,
    occurred_at: occurredAt,
    reason,
    description,
    details,
    ip_address: input.ipAddress ?? null,
    user_agent: input.userAgent ?? null,
    source: input.source ?? 'initial',
    recorded_by: recordedBy,
  });
  await manager.save(SecurityEventOccurrence, occurrence);

  return savedEvent;
}

export async function appendSecurityEventOccurrence(
  manager: EntityManager,
  eventId: number,
  input: AppendSecurityEventOccurrenceInput,
): Promise<SecurityEventOccurrence> {
  const occurrence = manager.create(SecurityEventOccurrence, {
    event_id: eventId,
    occurred_at: input.occurredAt ?? new Date(),
    reason: redactSecurityEventText(input.reason),
    description: redactSecurityEventText(input.description),
    details: input.details ? redactSensitive(input.details) : null,
    ip_address: input.ipAddress ?? null,
    user_agent: input.userAgent ?? null,
    source: input.source ?? 'repeat',
    recorded_by: input.recordedBy ?? null,
  });

  return manager.save(SecurityEventOccurrence, occurrence);
}

export async function appendSecurityEventTransition(
  manager: EntityManager,
  input: AppendSecurityEventTransitionInput,
): Promise<SecurityEventStatusTransition> {
  const transition = manager.create(SecurityEventStatusTransition, {
    event_id: input.eventId,
    from_status: input.fromStatus,
    to_status: input.toStatus,
    reason: redactSecurityEventText(input.reason) ?? '',
    notes: redactSecurityEventText(input.notes),
    actor_user_id: input.actorUserId ?? null,
    actor_role: input.actorRole ?? null,
    change_type: input.changeType ?? 'status',
  });

  return manager.save(SecurityEventStatusTransition, transition);
}

export async function appendSecurityEventRuleTrigger(
  manager: EntityManager,
  input: {
    ruleId: number;
    ruleVersionId?: number | null;
    securityEventId?: number | null;
    matchedCount: number;
    actorUserId?: number | null;
  },
): Promise<SecurityEventRuleTrigger> {
  const trigger = manager.create(SecurityEventRuleTrigger, {
    rule_id: input.ruleId,
    rule_version_id: input.ruleVersionId ?? null,
    security_event_id: input.securityEventId ?? null,
    matched_count: input.matchedCount,
    actor_user_id: input.actorUserId ?? null,
  });

  return manager.save(SecurityEventRuleTrigger, trigger);
}

/** Used by audit-integrity when a verification failure is detected (F23/F24). */
export async function createIntegrityFailureSecurityEvent(
  manager: EntityManager,
  input: {
    reason: string;
    description: string;
    details: Record<string, any>;
    checkId: number;
  },
): Promise<SecurityEvent> {
  return createSecurityEventWithOccurrence(manager, {
    eventType: SecurityEventType.AUDIT_TAMPERING,
    severity: SecurityEventSeverity.CRITICAL,
    reason: input.reason,
    description: input.description,
    targetType: 'audit_log_integrity_check',
    targetId: input.checkId,
    details: input.details,
    recordedBy: null,
    source: 'integrity_check',
  });
}
