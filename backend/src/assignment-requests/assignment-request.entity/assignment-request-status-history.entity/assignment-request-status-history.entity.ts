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
import {
  AssignmentRequestStatus,
} from '../../assignment-request.enums';
import { AssignmentRequest } from './../assignment-request.entity';

@Entity('assignment_request_status_histories')
@Index('idx_assignment_request_status_history_request', ['request_id'])
@Index('idx_assignment_request_status_history_actor', ['actor_id'])
export class AssignmentRequestStatusHistory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  request_id: number;

  @ManyToOne(() => AssignmentRequest, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'request_id' })
  request: AssignmentRequest;

  @Column({ type: 'enum', enum: AssignmentRequestStatus, nullable: true })
  from_status: AssignmentRequestStatus | null;

  @Column({ type: 'enum', enum: AssignmentRequestStatus })
  to_status: AssignmentRequestStatus;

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
