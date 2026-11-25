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
import {
  SecurityEventSeverity,
  SecurityEventType,
  SecurityRuleAction,
} from '../../security-event.enums';
import { SecurityEventRule } from '../security-event-rule.entity/security-event-rule.entity';

/**
 * Immutable configuration version for a security event rule.
 *
 * `security_event_rules` keeps the stable rule identity (code/creator), while
 * every configuration change appends a version row. The highest `version`
 * for a rule is the effective version; older rows are retained for history.
 * Setting `is_active = false` on a new version is the supported retirement
 * path (no historical rows are deleted).
 */
@Entity('security_event_rule_versions')
@Index('uq_security_event_rule_versions_rule_version', ['rule_id', 'version'], {
  unique: true,
})
@Index('idx_security_event_rule_versions_rule_active', ['rule_id', 'is_active'])
@Index('idx_security_event_rule_versions_type_active', [
  'event_type',
  'is_active',
])
@Index('idx_security_event_rule_versions_previous', ['previous_version_id'])
@Index('idx_security_event_rule_versions_created_at', ['created_at'])
export class SecurityEventRuleVersion {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  rule_id: number;

  @ManyToOne(() => SecurityEventRule, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'rule_id' })
  rule: SecurityEventRule;

  @Column({ type: 'int' })
  version: number;

  /** Explicit supersession link: this version replaces the previous one. */
  @Column({ type: 'int', nullable: true })
  previous_version_id: number | null;

  @ManyToOne(() => SecurityEventRuleVersion, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'previous_version_id' })
  previousVersion: SecurityEventRuleVersion | null;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'enum', enum: SecurityEventType })
  event_type: SecurityEventType;

  @Column({ type: 'enum', enum: SecurityEventSeverity })
  severity: SecurityEventSeverity;

  @Column({ type: 'enum', enum: SecurityRuleAction })
  action: SecurityRuleAction;

  @Column({ type: 'int' })
  threshold_count: number;

  @Column({ type: 'int' })
  window_minutes: number;

  @Column({ type: 'boolean' })
  is_active: boolean;

  /** Redacted equality conditions. */
  @Column({ type: 'json', nullable: true })
  conditions: Record<string, any> | null;

  /** Redacted reason recorded for this version change. */
  @Column({ type: 'varchar', length: 500 })
  change_reason: string;

  @Column({ type: 'int' })
  created_by: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn({
    type: 'datetime',
    precision: 6,
    name: 'created_at',
  })
  created_at: Date;

  @BeforeUpdate()
  rejectAppendOnlyUpdate(): void {
    throw new Error(
      'Security event rule versions are append-only; updates are not permitted.',
    );
  }

  @BeforeRemove()
  rejectAppendOnlyRemove(): void {
    throw new Error(
      'Security event rule versions are append-only; deletes are not permitted.',
    );
  }
}
