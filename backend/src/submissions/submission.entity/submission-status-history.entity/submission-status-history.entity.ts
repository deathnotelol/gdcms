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
import { SubmissionStatus } from '../../submission.enums';
import { Submission } from '../submission.entity';

@Entity('submission_status_histories')
@Index('idx_submission_status_histories_submission', ['submission_id'])
@Index('idx_submission_status_histories_submission_created', [
  'submission_id',
  'created_at',
])
@Index('idx_submission_status_histories_actor', ['actor_id'])
export class SubmissionStatusHistory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  submission_id: number;

  @ManyToOne(() => Submission, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'submission_id' })
  submission: Submission;

  @Column({ type: 'enum', enum: SubmissionStatus, nullable: true })
  from_status: SubmissionStatus | null;

  @Column({ type: 'enum', enum: SubmissionStatus })
  to_status: SubmissionStatus;

  @Column({ type: 'int' })
  actor_id: number;

  @ManyToOne(() => User, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'actor_id' })
  actor: User;

  @Column({ type: 'varchar', length: 500 })
  reason: string;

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
