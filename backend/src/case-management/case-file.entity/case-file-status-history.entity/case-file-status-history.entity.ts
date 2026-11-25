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

import { User } from '../../../users/user.entity';
import { CaseFile } from '../case-file.entity';
import { CaseFileStatus } from '../../case-management.enums';

@Entity('case_file_status_histories')
@Index('idx_case_file_status_histories_file', ['case_file_id'])
@Index('idx_case_file_status_histories_file_created', [
  'case_file_id',
  'created_at',
])
@Index('idx_case_file_status_histories_actor', ['actor_id'])
export class CaseFileStatusHistory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  case_file_id: number;

  @ManyToOne(() => CaseFile, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'case_file_id' })
  case_file: CaseFile;

  @Column({ type: 'enum', enum: CaseFileStatus, nullable: true })
  from_status: CaseFileStatus | null;

  @Column({ type: 'enum', enum: CaseFileStatus })
  to_status: CaseFileStatus;

  @Column({ type: 'int' })
  actor_id: number;

  @ManyToOne(() => User, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'actor_id' })
  actor: User;

  @Column({ type: 'varchar', length: 500, nullable: true })
  reason: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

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
