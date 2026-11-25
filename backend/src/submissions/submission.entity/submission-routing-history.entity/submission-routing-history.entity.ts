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

import { Department } from '../../../departments/department.entity/department.entity';
import { Section } from '../../../sections/section.entity/section.entity';
import { User } from '../../../users/user.entity';
import { Submission } from '../submission.entity';

@Entity('submission_routing_histories')
@Index('idx_submission_routing_histories_submission', ['submission_id'])
@Index('idx_submission_routing_histories_submission_created', [
  'submission_id',
  'created_at',
])
@Index('idx_submission_routing_histories_actor', ['actor_id'])
@Index('idx_submission_routing_histories_from_department', [
  'from_department_id',
])
@Index('idx_submission_routing_histories_to_department', ['to_department_id'])
@Index('idx_submission_routing_histories_from_section', ['from_section_id'])
@Index('idx_submission_routing_histories_to_section', ['to_section_id'])
@Index('idx_submission_routing_histories_from_assignee', ['from_assignee_id'])
@Index('idx_submission_routing_histories_to_assignee', ['to_assignee_id'])
export class SubmissionRoutingHistory {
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

  @Column({ type: 'int', nullable: true })
  from_department_id: number | null;

  @ManyToOne(() => Department, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'from_department_id' })
  fromDepartment: Department | null;

  @Column({ type: 'int' })
  to_department_id: number;

  @ManyToOne(() => Department, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'to_department_id' })
  toDepartment: Department;

  @Column({ type: 'int', nullable: true })
  from_section_id: number | null;

  @ManyToOne(() => Section, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'from_section_id' })
  fromSection: Section | null;

  @Column({ type: 'int', nullable: true })
  to_section_id: number | null;

  @ManyToOne(() => Section, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'to_section_id' })
  toSection: Section | null;

  @Column({ type: 'int', nullable: true })
  from_assignee_id: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'from_assignee_id' })
  fromAssignee: User | null;

  @Column({ type: 'int', nullable: true })
  to_assignee_id: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'to_assignee_id' })
  toAssignee: User | null;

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
