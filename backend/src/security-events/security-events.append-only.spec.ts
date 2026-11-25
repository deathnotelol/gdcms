import {
  createSecurityEventWithOccurrence,
  redactSecurityEventText,
} from './security-event-append.util';
import {
  SecurityEventSeverity,
  SecurityEventStatus,
  SecurityEventType,
} from './security-event.enums';
import { SecurityEvent } from './security-event.entity/security-event.entity';
import { SecurityEventOccurrence } from './security-event.entity/security-event-occurrence.entity/security-event-occurrence.entity';
import { SecurityEventStatusTransition } from './security-event.entity/security-event-status-transition.entity/security-event-status-transition.entity';
import { SecurityEventRule } from './security-event.entity/security-event-rule.entity/security-event-rule.entity';
import {
  deriveSecurityEventState,
  toSafeSecurityEvent,
} from './security-event.mapper';

const first = new Date('2026-01-01T00:00:00.000Z');
const second = new Date('2026-01-02T12:00:00.000Z');

function baseEvent(): SecurityEvent {
  return {
    id: 11,
    event_type: SecurityEventType.SENSITIVE_ACCESS,
    severity: SecurityEventSeverity.HIGH,
    status: SecurityEventStatus.OPEN,
    actor_user_id: 2,
    reason: 'password=leak123 reason',
    description: 'Bearer abcdefghijklmnop used',
    details: { token: 'secret', note: 'password=hunter2' },
    first_seen_at: first,
    last_seen_at: first,
    occurrence_count: 1,
    created_at: first,
  } as unknown as SecurityEvent;
}

describe('append-only security records', () => {
  it('redacts free text and details on every write path', async () => {
    const saved: Record<string, any> = {};
    const manager = {
      create: jest.fn((_entity: unknown, value: any) => value),
      save: jest.fn(async (entity: unknown, value: any) => {
        if (entity === SecurityEvent) {
          saved.event = value;
          return { ...value, id: 42 };
        }
        saved.occurrence = value;
        return value;
      }),
    };

    const event = await createSecurityEventWithOccurrence(manager as any, {
      eventType: SecurityEventType.OTHER,
      severity: SecurityEventSeverity.LOW,
      reason: 'reason password=inline-secret',
      description: 'Authorization: Bearer jwt-token-value',
      details: { password: 'raw', nested: { api_key: 'raw-key' } },
      occurredAt: first,
      recordedBy: 1,
    });

    expect(event.id).toBe(42);
    expect(saved.event.status).toBe(SecurityEventStatus.OPEN);
    expect(saved.event.reason).not.toContain('inline-secret');
    expect(saved.event.description).not.toContain('jwt-token-value');
    expect(saved.event.details.password).toBe('[REDACTED]');
    expect(saved.event.details.nested.api_key).toBe('[REDACTED]');
    expect(saved.occurrence.event_id).toBe(42);
    expect(saved.occurrence.occurred_at).toBe(first);
    expect(manager.save).toHaveBeenCalledTimes(2);
  });

  it('derives effective state only from immutable rows', () => {
    const event = baseEvent();
    const occurrences = [
      { id: 1, event_id: 11, occurred_at: first } as SecurityEventOccurrence,
      { id: 2, event_id: 11, occurred_at: second } as SecurityEventOccurrence,
    ];
    const transitions = [
      {
        id: 1,
        event_id: 11,
        from_status: null,
        to_status: SecurityEventStatus.OPEN,
        actor_user_id: 1,
        created_at: first,
        notes: null,
      } as SecurityEventStatusTransition,
      {
        id: 3,
        event_id: 11,
        from_status: SecurityEventStatus.INVESTIGATING,
        to_status: SecurityEventStatus.RESOLVED,
        actor_user_id: 9,
        created_at: second,
        notes: 'resolved password=still-secret',
      } as SecurityEventStatusTransition,
      {
        id: 2,
        event_id: 11,
        from_status: SecurityEventStatus.OPEN,
        to_status: SecurityEventStatus.INVESTIGATING,
        actor_user_id: 8,
        created_at: new Date('2026-01-02T00:00:00.000Z'),
        notes: null,
      } as SecurityEventStatusTransition,
    ];

    const derived = deriveSecurityEventState(event, occurrences, transitions);
    expect(derived.status).toBe(SecurityEventStatus.RESOLVED);
    expect(derived.occurrence_count).toBe(2);
    expect(derived.last_seen_at).toBe(second);
    expect(derived.resolved_by).toBe(9);
    expect(derived.resolved_at).toBe(second);
    expect(derived.resolution_notes).not.toContain('still-secret');

    const response = toSafeSecurityEvent(event, derived);
    expect(response.status).toBe(SecurityEventStatus.RESOLVED);
    expect(response.occurrence_count).toBe(2);
    expect(response.reason).not.toContain('leak123');
    expect(response.description).not.toContain('abcdefghijklmnop');
    expect(response.details.token).toBe('[REDACTED]');
  });

  it('redacts security event free text consistently', () => {
    expect(redactSecurityEventText('token=abc123')).toBe('token= [REDACTED]');
    expect(redactSecurityEventText(null)).toBeNull();
  });

  it('exposes TypeORM guards that reject updates and deletes', () => {
    const entities = [
      new SecurityEvent(),
      new SecurityEventRule(),
      new SecurityEventOccurrence(),
      new SecurityEventStatusTransition(),
    ];

    for (const entity of entities) {
      expect(() => entity.rejectAppendOnlyUpdate()).toThrow(/append-only/i);
      expect(() => entity.rejectAppendOnlyRemove()).toThrow(/append-only/i);
    }
  });
});
