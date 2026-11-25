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
import { SecurityEventStatus } from '../../security-event.enums';
import { SecurityEvent } from '../security-event.entity';

/**
 * Immutable status/resolution transition for a security event.
 *
 * Status, resolution notes and resolver metadata are never written back to
 * `security_events`. Each change appends a transition row; the latest row is
 * the effective read projection.
 */
@Entity('security_event_status_history')
@Index('idx_security_event_status_history_event_created', [
  'event_id',
  'created_at',
])
@Index('idx_security_event_status_history_to_status', ['to_status'])
@Index('idx_security_event_status_history_actor', ['actor_user_id'])
export class SecurityEventStatusTransition {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  event_id: number;

  @ManyToOne(() => SecurityEvent, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'event_id' })
  event: SecurityEvent;

  @Column({
    type: 'enum',
    enum: SecurityEventStatus,
    nullable: true,
  })
  from_status: SecurityEventStatus | null;

  @Column({ type: 'enum', enum: SecurityEventStatus })
  to_status: SecurityEventStatus;

  @Column({ type: 'int', nullable: true })
  actor_user_id: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'actor_user_id' })
  actor: User | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  actor_role: string | null;

  /** Redacted free text. */
  @Column({ type: 'varchar', length: 500 })
  reason: string;

  /** Redacted resolution/transition notes. */
  @Column({ type: 'text', nullable: true })
  notes: string | null;

  /** `status` or `resolution`; informational, never used for mutations. */
  @Column({ type: 'varchar', length: 30, default: 'status' })
  change_type: string;

  @CreateDateColumn({
    type: 'datetime',
    precision: 6,
    name: 'created_at',
  })
  created_at: Date;

  @BeforeUpdate()
  rejectAppendOnlyUpdate(): void {
    throw new Error(
      'Security event status history is append-only; updates are not permitted.',
    );
  }

  @BeforeRemove()
  rejectAppendOnlyRemove(): void {
    throw new Error(
      'Security event status history is append-only; deletes are not permitted.',
    );
  }
}
