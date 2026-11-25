import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  BeforeUpdate,
  BeforeRemove,
} from 'typeorm';

import { User } from '../../../users/user.entity';
import {
  SecurityEventSeverity,
  SecurityEventType,
  SecurityRuleAction,
} from '../../security-event.enums';

@Entity('security_event_rules')
@Index('uq_security_event_rules_code', ['code'], { unique: true })
@Index('idx_security_event_rules_type_active', ['event_type', 'is_active'])
@Index('idx_security_event_rules_severity', ['severity'])
@Index('idx_security_event_rules_created_at', ['created_at'])
export class SecurityEventRule {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 100 })
  code: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'enum', enum: SecurityEventType })
  event_type: SecurityEventType;

  @Column({
    type: 'enum',
    enum: SecurityEventSeverity,
    default: SecurityEventSeverity.HIGH,
  })
  severity: SecurityEventSeverity;

  @Column({
    type: 'enum',
    enum: SecurityRuleAction,
    default: SecurityRuleAction.FLAG,
  })
  action: SecurityRuleAction;

  @Column({ type: 'int', default: 1 })
  threshold_count: number;

  @Column({ type: 'int', default: 5 })
  window_minutes: number;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  /** Redacted equality conditions, e.g. actor_role or target_type. */
  @Column({ type: 'json', nullable: true })
  conditions: Record<string, any> | null;

  @Column({ type: 'bigint', default: 0 })
  trigger_count: number;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  last_triggered_at: Date | null;

  @Column({ type: 'int' })
  created_by: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'int', nullable: true })
  updated_by: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'updated_by' })
  updater: User | null;

  @CreateDateColumn({
    type: 'datetime',
    precision: 6,
    name: 'created_at',
  })
  created_at: Date;

  @UpdateDateColumn({
    type: 'datetime',
    precision: 6,
    name: 'updated_at',
  })
  updated_at: Date;

  /**
   * Application-level guard. Rule configuration changes append a new
   * `security_event_rule_versions` row; this identity row is never updated or
   * deleted. The database BEFORE UPDATE/DELETE triggers are authoritative.
   */
  @BeforeUpdate()
  rejectAppendOnlyUpdate(): void {
    throw new Error(
      'Security event rules are append-only; updates are not permitted.',
    );
  }

  @BeforeRemove()
  rejectAppendOnlyRemove(): void {
    throw new Error(
      'Security event rules are append-only; deletes are not permitted.',
    );
  }
}
