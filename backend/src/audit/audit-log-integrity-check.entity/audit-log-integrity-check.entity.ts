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

import { User } from '../../users/user.entity';
import {
  AuditIntegrityStatus,
  AuditIntegrityTrigger,
} from '../audit-security.enums';

@Entity('audit_log_integrity_checks')
@Index('idx_audit_integrity_status', ['status'])
@Index('idx_audit_integrity_trigger', ['trigger'])
@Index('idx_audit_integrity_actor', ['actor_user_id'])
@Index('idx_audit_integrity_completed_at', ['completed_at'])
export class AuditLogIntegrityCheck {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'enum', enum: AuditIntegrityTrigger })
  trigger: AuditIntegrityTrigger;

  @Column({ type: 'enum', enum: AuditIntegrityStatus })
  status: AuditIntegrityStatus;

  @Column({ type: 'varchar', length: 10, nullable: true })
  from_date: string | null;

  @Column({ type: 'varchar', length: 10, nullable: true })
  to_date: string | null;

  @Column({ type: 'int', default: 0 })
  records_checked: number;

  @Column({ type: 'int', default: 0 })
  mismatch_count: number;

  @Column({ type: 'varchar', length: 64, nullable: true })
  expected_hash: string | null;

  @Column({ type: 'varchar', length: 64 })
  actual_hash: string;

  @Column({ type: 'datetime', precision: 6 })
  started_at: Date;

  @Column({ type: 'datetime', precision: 6 })
  completed_at: Date;

  @Column({ type: 'int', nullable: true })
  actor_user_id: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'actor_user_id' })
  actor: User | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  actor_role: string | null;

  @Column({ type: 'text', nullable: true })
  error_message: string | null;

  @Column({ type: 'json', nullable: true })
  details: Record<string, any> | null;

  @CreateDateColumn({
    type: 'datetime',
    precision: 6,
    name: 'created_at',
  })
  created_at: Date;


  @BeforeUpdate()
  rejectAppendOnlyUpdate(): void {
    throw new Error('This table is append-only; updates are not permitted.');
  }

  @BeforeRemove()
  rejectAppendOnlyRemove(): void {
    throw new Error('This table is append-only; deletes are not permitted.');
  }
}
