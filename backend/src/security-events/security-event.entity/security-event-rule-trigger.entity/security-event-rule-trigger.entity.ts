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
import { SecurityEventRule } from '../security-event-rule.entity/security-event-rule.entity';
import { SecurityEventRuleVersion } from '../security-event-rule-version.entity/security-event-rule-version.entity';

/**
 * Append-only trigger record. Rule trigger counts and last-triggered times are
 * derived from these rows so `security_event_rules` never needs an in-place
 * update (it is append-only at the database level).
 */
@Entity('security_event_rule_triggers')
@Index('idx_security_event_rule_triggers_rule_created', [
  'rule_id',
  'created_at',
])
@Index('idx_security_event_rule_triggers_version', ['rule_version_id'])
@Index('idx_security_event_rule_triggers_event', ['security_event_id'])
@Index('idx_security_event_rule_triggers_actor', ['actor_user_id'])
export class SecurityEventRuleTrigger {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  rule_id: number;

  @ManyToOne(() => SecurityEventRule, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'rule_id' })
  rule: SecurityEventRule;

  @Column({ type: 'int', nullable: true })
  rule_version_id: number | null;

  @ManyToOne(() => SecurityEventRuleVersion, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'rule_version_id' })
  ruleVersion: SecurityEventRuleVersion | null;

  @Column({ type: 'int', nullable: true })
  security_event_id: number | null;

  @ManyToOne(() => SecurityEvent, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'security_event_id' })
  securityEvent: SecurityEvent | null;

  @Column({ type: 'int', default: 0 })
  matched_count: number;

  @Column({ type: 'int', nullable: true })
  actor_user_id: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'actor_user_id' })
  actor: User | null;

  @CreateDateColumn({
    type: 'datetime',
    precision: 6,
    name: 'created_at',
  })
  created_at: Date;

  @BeforeUpdate()
  rejectAppendOnlyUpdate(): void {
    throw new Error(
      'Security event rule triggers are append-only; updates are not permitted.',
    );
  }

  @BeforeRemove()
  rejectAppendOnlyRemove(): void {
    throw new Error(
      'Security event rule triggers are append-only; deletes are not permitted.',
    );
  }
}
