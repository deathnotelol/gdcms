import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  BeforeUpdate,
  BeforeRemove,
} from 'typeorm';

import { Department } from '../../departments/department.entity/department.entity';
import { Section } from '../../sections/section.entity/section.entity';
import { User } from '../../users/user.entity';
import {
  SecurityEventSeverity,
  SecurityEventStatus,
  SecurityEventType,
} from '../security-event.enums';

/** Security records are append-only; status changes are audited, never deleted. */
@Entity('security_events')
@Index('idx_security_events_type', ['event_type'])
@Index('idx_security_events_severity_status', ['severity', 'status'])
@Index('idx_security_events_actor', ['actor_user_id'])
@Index('idx_security_events_target', ['target_type', 'target_id'])
@Index('idx_security_events_department', ['department_id'])
@Index('idx_security_events_first_seen_at', ['first_seen_at'])
@Index('idx_security_events_created_at', ['created_at'])
export class SecurityEvent {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'enum', enum: SecurityEventType })
  event_type: SecurityEventType;

  @Column({
    type: 'enum',
    enum: SecurityEventSeverity,
    default: SecurityEventSeverity.MEDIUM,
  })
  severity: SecurityEventSeverity;

  @Column({
    type: 'enum',
    enum: SecurityEventStatus,
    default: SecurityEventStatus.OPEN,
  })
  status: SecurityEventStatus;

  @Column({ type: 'int', nullable: true })
  actor_user_id: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'actor_user_id' })
  actor: User | null;

  /** Snapshot of the actor name at occurrence time. */
  @Column({ type: 'varchar', length: 100, nullable: true })
  actor_username: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  actor_role: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  target_type: string | null;

  @Column({ type: 'int', nullable: true })
  target_id: number | null;

  @Column({ type: 'int', nullable: true })
  department_id: number | null;

  @ManyToOne(() => Department, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'department_id' })
  department: Department | null;

  @Column({ type: 'int', nullable: true })
  section_id: number | null;

  @ManyToOne(() => Section, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'section_id' })
  section: Section | null;

  @Column({ type: 'varchar', length: 500 })
  reason: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'json', nullable: true })
  details: Record<string, any> | null;

  @Column({ type: 'varchar', length: 45, nullable: true })
  ip_address: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  user_agent: string | null;

  @Column({ type: 'int', default: 1 })
  occurrence_count: number;

  @Column({ type: 'datetime', precision: 6 })
  first_seen_at: Date;

  @Column({ type: 'datetime', precision: 6 })
  last_seen_at: Date;

  @Column({ type: 'int', nullable: true })
  resolved_by: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'resolved_by' })
  resolver: User | null;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  resolved_at: Date | null;

  @Column({ type: 'text', nullable: true })
  resolution_notes: string | null;

  @Column({ type: 'int', nullable: true })
  created_by: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by' })
  creator: User | null;

  @CreateDateColumn({
    type: 'datetime',
    precision: 6,
    name: 'created_at',
  })
  created_at: Date;

  /**
   * Application-level guard. Status, counts, last-seen and resolution fields
   * are never written back to this row; immutable occurrence/transition rows
   * carry every subsequent change. The database BEFORE UPDATE/DELETE triggers
   * are the authoritative enforcement layer.
   */
  @BeforeUpdate()
  rejectAppendOnlyUpdate(): void {
    throw new Error(
      'Security events are append-only; updates are not permitted.',
    );
  }

  @BeforeRemove()
  rejectAppendOnlyRemove(): void {
    throw new Error(
      'Security events are append-only; deletes are not permitted.',
    );
  }
}
