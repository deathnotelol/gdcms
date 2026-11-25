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
import { User } from '../../users/user.entity';
import { AuditExportFormat, AuditExportStatus } from '../audit-security.enums';

@Entity('audit_export_logs')
@Index('uq_audit_export_logs_export_number', ['export_number'], {
  unique: true,
})
@Index('idx_audit_export_logs_requested_by', ['requested_by'])
@Index('idx_audit_export_logs_department', ['department_id'])
@Index('idx_audit_export_logs_status', ['status'])
@Index('idx_audit_export_logs_exported_at', ['exported_at'])
export class AuditExportLog {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 100 })
  export_number: string;

  @Column({ type: 'int' })
  requested_by: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'requested_by' })
  requester: User;

  @Column({ type: 'varchar', length: 50, nullable: true })
  actor_role: string | null;

  @Column({ type: 'int', nullable: true })
  department_id: number | null;

  @ManyToOne(() => Department, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'department_id' })
  department: Department | null;

  @Column({ type: 'enum', enum: AuditExportFormat })
  format: AuditExportFormat;

  @Column({ type: 'enum', enum: AuditExportStatus })
  status: AuditExportStatus;

  @Column({ type: 'varchar', length: 500 })
  reason: string;

  /** Redacted copy of the filters used for the export. */
  @Column({ type: 'json', nullable: true })
  filters: Record<string, any> | null;

  @Column({ type: 'int', default: 0 })
  record_count: number;

  @Column({ type: 'varchar', length: 64 })
  checksum: string;

  @Column({ type: 'datetime', precision: 6 })
  exported_at: Date;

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
