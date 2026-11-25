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
import { Case } from '../case.entity';
import { CaseStatus } from '../../case-management.enums';

@Entity('case_status_histories')
@Index('idx_case_status_histories_case', ['case_id'])
@Index('idx_case_status_histories_case_created', ['case_id', 'created_at'])
@Index('idx_case_status_histories_actor', ['actor_id'])
export class CaseStatusHistory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  case_id: number;

  @ManyToOne(() => Case, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'case_id' })
  case: Case;

  @Column({ type: 'enum', enum: CaseStatus, nullable: true })
  from_status: CaseStatus | null;

  @Column({ type: 'enum', enum: CaseStatus })
  to_status: CaseStatus;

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
