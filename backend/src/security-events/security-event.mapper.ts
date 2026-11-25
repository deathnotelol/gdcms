import {
  redactSensitive,
  redactText,
} from '../audit/audit-redaction.util';
import {
  toSafeStep6Department,
  toSafeStep6Section,
  toSafeStep6User,
} from '../document-access/step6-shared.mapper';
import { Step6PaginationDto } from '../document-access/dto/step6-shared-response.dto/step6-shared-response.dto';

import { SecurityEvent } from './security-event.entity/security-event.entity';
import { SecurityEventRule } from './security-event.entity/security-event-rule.entity/security-event-rule.entity';
import { SecurityEventOccurrence } from './security-event.entity/security-event-occurrence.entity/security-event-occurrence.entity';
import { SecurityEventRuleVersion } from './security-event.entity/security-event-rule-version.entity/security-event-rule-version.entity';
import { SecurityEventStatusTransition } from './security-event.entity/security-event-status-transition.entity/security-event-status-transition.entity';
import { SecurityEventStatus } from './security-event.enums';
import {
  PaginatedSecurityEventResponseDto,
  SafeSecurityEventDto,
} from './dto/security-event-response.dto/security-event-response.dto';
import {
  PaginatedSecurityEventRuleResponseDto,
  SafeSecurityEventRuleDto,
} from './dto/security-event-rule-response.dto/security-event-rule-response.dto';
import {
  PaginatedSecurityEventOccurrenceResponseDto,
  PaginatedSecurityEventTransitionResponseDto,
  PaginatedSecurityEventRuleVersionResponseDto,
  SafeSecurityEventOccurrenceDto,
  SafeSecurityEventRuleVersionDto,
  SafeSecurityEventTransitionDto,
} from './dto/security-event-history-response.dto/security-event-history-response.dto';

const TERMINAL_STATUSES = [
  SecurityEventStatus.RESOLVED,
  SecurityEventStatus.DISMISSED,
];

/** Values computed exclusively from immutable rows (never from UPDATEs). */
export interface SecurityEventDerivedState {
  status: SecurityEventStatus;
  occurrence_count: number;
  last_seen_at: Date;
  resolved_by: number | null;
  resolved_at: Date | null;
  resolution_notes: string | null;
  latestTransition: SecurityEventStatusTransition | null;
}

export interface SecurityEventRuleDerivedState {
  trigger_count: number;
  last_triggered_at: Date | null;
  updated_by: number | null;
  updater: unknown;
  updated_at: Date | null;
}

function byChronology(
  left: { created_at: Date; id: number },
  right: { created_at: Date; id: number },
): number {
  const leftTime = new Date(left.created_at).getTime();
  const rightTime = new Date(right.created_at).getTime();
  return leftTime - rightTime || Number(left.id) - Number(right.id);
}

/**
 * Read-only projection of a security event. Callers pass the immutable
 * occurrence/transition rows; the parent row itself is never mutated.
 */
export function deriveSecurityEventState(
  event: SecurityEvent,
  occurrences: SecurityEventOccurrence[],
  transitions: SecurityEventStatusTransition[],
): SecurityEventDerivedState {
  const ordered = [...transitions].sort(byChronology);
  const latest = ordered.length ? ordered[ordered.length - 1] : null;
  const terminal = latest ? TERMINAL_STATUSES.includes(latest.to_status) : false;

  let lastSeen = event.last_seen_at;
  for (const occurrence of occurrences) {
    if (new Date(occurrence.occurred_at) > new Date(lastSeen)) {
      lastSeen = occurrence.occurred_at;
    }
  }

  return {
    status: latest ? latest.to_status : event.status,
    occurrence_count: occurrences.length
      ? occurrences.length
      : Number(event.occurrence_count) || 1,
    last_seen_at: lastSeen,
    resolved_by: terminal ? latest.actor_user_id ?? null : null,
    resolved_at: terminal ? latest.created_at : null,
    resolution_notes: terminal ? redactText(latest.notes) : null,
    latestTransition: latest,
  };
}

export function toSafeSecurityEvent(
  value: SecurityEvent,
  derived?: SecurityEventDerivedState,
): SafeSecurityEventDto {
  const effective =
    derived ??
    deriveSecurityEventState(
      value,
      [],
      [],
    );
  const transitionActor = effective.latestTransition
    ? (effective.latestTransition as any).actor
    : null;
  const resolver = effective.latestTransition
    ? toSafeStep6User(transitionActor)
    : toSafeStep6User((value as any).resolver);

  return {
    id: value.id,
    event_type: value.event_type,
    severity: value.severity,
    status: effective.status,
    actor_user_id: value.actor_user_id ?? null,
    actor: toSafeStep6User((value as any).actor),
    actor_username: value.actor_username ?? null,
    actor_role: value.actor_role ?? null,
    target_type: value.target_type ?? null,
    target_id: value.target_id ?? null,
    department_id: value.department_id ?? null,
    department: toSafeStep6Department((value as any).department),
    section_id: value.section_id ?? null,
    section: toSafeStep6Section((value as any).section),
    reason: redactText(value.reason) ?? '',
    description: redactText(value.description) ?? '',
    details: value.details ? redactSensitive(value.details) : null,
    ip_address: value.ip_address ?? null,
    user_agent: value.user_agent ?? null,
    occurrence_count: effective.occurrence_count,
    first_seen_at: value.first_seen_at,
    last_seen_at: effective.last_seen_at,
    resolved_by: effective.resolved_by,
    resolver,
    resolved_at: effective.resolved_at,
    resolution_notes: effective.resolution_notes,
    created_by: value.created_by ?? null,
    creator: toSafeStep6User((value as any).creator),
    created_at: value.created_at,
  };
}

export function toPaginatedSecurityEventResponse(
  items: SecurityEvent[],
  pagination: Step6PaginationDto,
  derived?: Map<number, SecurityEventDerivedState>,
): PaginatedSecurityEventResponseDto {
  return {
    data: items.map((item) =>
      toSafeSecurityEvent(item, derived?.get(Number(item.id))),
    ),
    pagination,
  };
}

export function toSafeSecurityEventOccurrence(
  value: SecurityEventOccurrence,
): SafeSecurityEventOccurrenceDto {
  return {
    id: value.id,
    event_id: value.event_id,
    occurred_at: value.occurred_at,
    reason: redactText(value.reason),
    description: redactText(value.description),
    details: value.details ? redactSensitive(value.details) : null,
    ip_address: value.ip_address ?? null,
    user_agent: value.user_agent ?? null,
    source: value.source,
    recorded_by: value.recorded_by ?? null,
    recorder: toSafeStep6User((value as any).recorder),
    created_at: value.created_at,
  };
}

export function toPaginatedSecurityEventOccurrenceResponse(
  items: SecurityEventOccurrence[],
  pagination: Step6PaginationDto,
): PaginatedSecurityEventOccurrenceResponseDto {
  return {
    data: items.map(toSafeSecurityEventOccurrence),
    pagination,
  };
}

export function toSafeSecurityEventTransition(
  value: SecurityEventStatusTransition,
): SafeSecurityEventTransitionDto {
  return {
    id: value.id,
    event_id: value.event_id,
    from_status: value.from_status ?? null,
    to_status: value.to_status,
    actor_user_id: value.actor_user_id ?? null,
    actor: toSafeStep6User((value as any).actor),
    actor_role: value.actor_role ?? null,
    reason: redactText(value.reason) ?? '',
    notes: redactText(value.notes),
    change_type: value.change_type,
    created_at: value.created_at,
  };
}

export function toPaginatedSecurityEventTransitionResponse(
  items: SecurityEventStatusTransition[],
  pagination: Step6PaginationDto,
): PaginatedSecurityEventTransitionResponseDto {
  return {
    data: items.map(toSafeSecurityEventTransition),
    pagination,
  };
}

/**
 * Effective rule projection: base identity plus the newest immutable version
 * and trigger statistics derived from append-only trigger rows.
 */
export function toSafeSecurityEventRule(
  value: SecurityEventRule,
  version?: SecurityEventRuleVersion | null,
  derived?: SecurityEventRuleDerivedState,
): SafeSecurityEventRuleDto {
  const effectiveVersion = version ?? null;
  return {
    id: value.id,
    code: value.code,
    name: effectiveVersion ? effectiveVersion.name : value.name,
    description: redactText(
      effectiveVersion ? effectiveVersion.description : value.description,
    ),
    event_type: effectiveVersion ? effectiveVersion.event_type : value.event_type,
    severity: effectiveVersion ? effectiveVersion.severity : value.severity,
    action: effectiveVersion ? effectiveVersion.action : value.action,
    threshold_count: effectiveVersion
      ? effectiveVersion.threshold_count
      : value.threshold_count,
    window_minutes: effectiveVersion
      ? effectiveVersion.window_minutes
      : value.window_minutes,
    is_active: effectiveVersion ? effectiveVersion.is_active : value.is_active,
    conditions:
      (effectiveVersion ? effectiveVersion.conditions : value.conditions) ?? null,
    trigger_count: derived
      ? derived.trigger_count
      : Number(value.trigger_count) || 0,
    last_triggered_at: derived
      ? derived.last_triggered_at
      : value.last_triggered_at ?? null,
    created_by: value.created_by,
    creator: toSafeStep6User((value as any).creator),
    updated_by: derived
      ? derived.updated_by
      : effectiveVersion
        ? effectiveVersion.created_by
        : value.updated_by ?? null,
    updater: derived
      ? toSafeStep6User(derived.updater)
      : toSafeStep6User((value as any).updater),
    created_at: value.created_at,
    updated_at: derived
      ? derived.updated_at ?? value.updated_at
      : effectiveVersion
        ? effectiveVersion.created_at
        : value.updated_at,
  };
}

export function toPaginatedSecurityEventRuleResponse(
  items: SecurityEventRule[],
  pagination: Step6PaginationDto,
  versions?: Map<number, SecurityEventRuleVersion>,
  stats?: Map<number, SecurityEventRuleDerivedState>,
): PaginatedSecurityEventRuleResponseDto {
  return {
    data: items.map((item) =>
      toSafeSecurityEventRule(
        item,
        versions?.get(Number(item.id)),
        stats?.get(Number(item.id)),
      ),
    ),
    pagination,
  };
}

export function toSafeSecurityEventRuleVersion(
  value: SecurityEventRuleVersion,
): SafeSecurityEventRuleVersionDto {
  return {
    id: value.id,
    rule_id: value.rule_id,
    version: value.version,
    previous_version_id: value.previous_version_id ?? null,
    name: value.name,
    description: redactText(value.description),
    event_type: value.event_type,
    severity: value.severity,
    action: value.action,
    threshold_count: value.threshold_count,
    window_minutes: value.window_minutes,
    is_active: value.is_active,
    conditions: value.conditions
      ? redactSensitive(value.conditions)
      : null,
    change_reason: redactText(value.change_reason) ?? '',
    created_by: value.created_by,
    creator: toSafeStep6User((value as any).creator),
    created_at: value.created_at,
  };
}

export function toPaginatedSecurityEventRuleVersionResponse(
  items: SecurityEventRuleVersion[],
  pagination: Step6PaginationDto,
): PaginatedSecurityEventRuleVersionResponseDto {
  return {
    data: items.map(toSafeSecurityEventRuleVersion),
    pagination,
  };
}
