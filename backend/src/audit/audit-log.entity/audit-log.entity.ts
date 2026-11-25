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

@Entity('audit_logs')
@Index('idx_audit_logs_user_id', ['user_id'])
@Index('idx_audit_logs_action', ['action'])
@Index('idx_audit_logs_entity', ['entity_type', 'entity_id'])
@Index('idx_audit_logs_created_at', ['created_at'])
export class AuditLog {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int', nullable: true })
  user_id: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  @Column({ type: 'varchar', length: 100 })
  action: string;

  @Column({ type: 'varchar', length: 100 })
  entity_type: string;

  @Column({ type: 'int', nullable: true })
  entity_id: number | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'json', nullable: true })
  old_values: Record<string, any> | null;

  @Column({ type: 'json', nullable: true })
  new_values: Record<string, any> | null;

  @Column({ type: 'varchar', length: 45, nullable: true })
  ip_address: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  user_agent: string | null;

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
