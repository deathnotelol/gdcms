import {
  BeforeRemove,
  BeforeUpdate,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

import { User } from '../../../users/user.entity';
import { SecurityEvent } from '../security-event.entity';

/**
 * Immutable occurrence record for a security event.
 *
 * The parent `security_events` row is created once and never changed. Every
 * repeat sighting appends a new row here; the effective occurrence count and
 * last-seen timestamp are derived from these rows on read.
 */
@Entity('security_event_occurrences')
@Index('idx_security_event_occurrences_event_occurred', [
  'event_id',
  'occurred_at',
])
@Index('idx_security_event_occurrences_occurred_at', ['occurred_at'])
@Index('idx_security_event_occurrences_recorded_by', ['recorded_by'])
export class SecurityEventOccurrence {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  event_id: number;

  @ManyToOne(() => SecurityEvent, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'event_id' })
  event: SecurityEvent;

  /** UTC instant at which this occurrence was observed. */
  @Column({ type: 'datetime', precision: 6 })
  occurred_at: Date;

  /** Redacted free text. Never store raw reason/description payloads. */
  @Column({ type: 'varchar', length: 500, nullable: true })
  reason: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  /** Redacted structured payload. */
  @Column({ type: 'json', nullable: true })
  details: Record<string, any> | null;

  @Column({ type: 'varchar', length: 45, nullable: true })
  ip_address: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  user_agent: string | null;

  /** Where the occurrence came from: initial, repeat, rule_evaluation, etc. */
  @Column({ type: 'varchar', length: 40, default: 'initial' })
  source: string;

  @Column({ type: 'int', nullable: true })
  recorded_by: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'recorded_by' })
  recorder: User | null;

  @CreateDateColumn({
    type: 'datetime',
    precision: 6,
    name: 'created_at',
  })
  created_at: Date;

  @BeforeUpdate()
  rejectAppendOnlyUpdate(): void {
    throw new Error(
      'Security event occurrences are append-only; updates are not permitted.',
    );
  }

  @BeforeRemove()
  rejectAppendOnlyRemove(): void {
    throw new Error(
      'Security event occurrences are append-only; deletes are not permitted.',
    );
  }
}
