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
import { Department } from '../../../departments/department.entity/department.entity';
import { Section } from '../../../sections/section.entity/section.entity';
import { Case } from '../../../case-management/case.entity/case.entity';
import { IncomingLetter } from '../incoming-letter.entity';

@Entity('incoming_letter_routing_histories')
@Index('idx_incoming_letter_routing_histories_letter', ['letter_id'])
@Index('idx_incoming_letter_routing_histories_letter_created', [
  'letter_id',
  'created_at',
])
@Index('idx_incoming_letter_routing_histories_to_department', [
  'to_department_id',
])
@Index('idx_incoming_letter_routing_histories_to_section', ['to_section_id'])
@Index('idx_incoming_letter_routing_histories_to_case', ['to_case_id'])
@Index('idx_incoming_letter_routing_histories_actor', ['actor_id'])
export class IncomingLetterRoutingHistory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  letter_id: number;

  @ManyToOne(() => IncomingLetter, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'letter_id' })
  letter: IncomingLetter;

  @Column({ type: 'int', nullable: true })
  from_department_id: number | null;

  @ManyToOne(() => Department, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'from_department_id' })
  fromDepartment: Department | null;

  @Column({ type: 'int', nullable: true })
  to_department_id: number | null;

  @ManyToOne(() => Department, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'to_department_id' })
  toDepartment: Department | null;

  @Column({ type: 'int', nullable: true })
  from_section_id: number | null;

  @ManyToOne(() => Section, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'from_section_id' })
  fromSection: Section | null;

  @Column({ type: 'int', nullable: true })
  to_section_id: number | null;

  @ManyToOne(() => Section, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'to_section_id' })
  toSection: Section | null;

  @Column({ type: 'int', nullable: true })
  from_case_id: number | null;

  @ManyToOne(() => Case, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'from_case_id' })
  fromCase: Case | null;

  @Column({ type: 'int', nullable: true })
  to_case_id: number | null;

  @ManyToOne(() => Case, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'to_case_id' })
  toCase: Case | null;

  @Column({ type: 'int', nullable: true })
  from_assignee_id: number | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'from_assignee_id' })
  fromAssignee: User | null;

  @Column({ type: 'int', nullable: true })
  to_assignee_id: number | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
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
