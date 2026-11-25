import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';

import { User } from '../../users/user.entity';
import { Department } from '../../departments/department.entity/department.entity';
import { AssignmentRequest } from '../../assignment-requests/assignment-request.entity/assignment-request.entity';

export enum AssistantSecretaryMappingSource {
  INITIAL_SETUP = 'initial_setup',
  APPROVED_REQUEST = 'approved_request',
  ADMINISTRATIVE_CORRECTION = 'administrative_correction',
}

@Entity('assistant_secretary_mappings')
@Index('idx_assistant_secretary_mappings_user_id', ['user_id'])
@Index('idx_assistant_secretary_mappings_department_id', ['department_id'])
@Index('idx_assistant_secretary_mappings_assigned_by', ['assigned_by'])
@Index('idx_assistant_secretary_mappings_dates', ['start_date', 'end_date'])
@Index('idx_assistant_secretary_mappings_source', ['mapping_source'])
@Index('uq_assistant_secretary_mappings_active_user', ['active_user_id'], {
  unique: true,
})
@Index(
  'uq_assistant_secretary_mappings_active_department',
  ['active_department_id'],
  { unique: true },
)
@Index(
  'uq_assistant_secretary_mappings_request',
  ['assignment_request_id'],
  { unique: true },
)
export class AssistantSecretaryMapping {
  @PrimaryGeneratedColumn()
  id: number;

  // Mapped Assistant Secretary
  @Column({ type: 'int' })
  user_id: number;

  @ManyToOne(() => User, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'user_id' })
  user: User;

  // Mapped Department
  @Column({ type: 'int' })
  department_id: number;

  @ManyToOne(() => Department, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'department_id' })
  department: Department;

  // Mapping Period (UTC). end_date is the reassign/end timestamp.
  @Column({
    type: 'datetime',
    precision: 6,
  })
  start_date: Date;

  @Column({
    type: 'datetime',
    precision: 6,
    nullable: true,
  })
  end_date: Date | null;

  // Mapping Source
  @Column({
    type: 'enum',
    enum: AssistantSecretaryMappingSource,
  })
  mapping_source: AssistantSecretaryMappingSource;

  // Mandatory change reason; notes are optional additional context.
  @Column({
    type: 'varchar',
    length: 500,
  })
  change_reason: string;

  @Column({
    type: 'text',
    nullable: true,
  })
  notes: string | null;

  // Generated Columns:
  // One active mapping per Assistant Secretary and per Department.
  @Column({
    type: 'int',
    nullable: true,
    asExpression:
      'CASE WHEN end_date IS NULL THEN user_id ELSE NULL END',
    generatedType: 'VIRTUAL',
    insert: false,
    update: false,
    select: false,
  })
  active_user_id: number | null;

  @Column({
    type: 'int',
    nullable: true,
    asExpression:
      'CASE WHEN end_date IS NULL THEN department_id ELSE NULL END',
    generatedType: 'VIRTUAL',
    insert: false,
    update: false,
    select: false,
  })
  active_department_id: number | null;

  // Assignment Request Reference.
  @Column({ type: 'int', nullable: true })
  assignment_request_id: number | null;

  @ManyToOne(() => AssignmentRequest, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'assignment_request_id' })
  assignmentRequest: AssignmentRequest | null;

  // User who performs the actual system mapping change
  @Column({ type: 'int' })
  assigned_by: number;

  @ManyToOne(() => User, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'assigned_by' })
  assigner: User;

  // Record Timestamps (UTC)
  @CreateDateColumn({
    type: 'datetime',
    precision: 6,
    name: 'created_at',
  })
  created_at: Date;

  @UpdateDateColumn({
    type: 'datetime',
    precision: 6,
    name: 'updated_at',
  })
  updated_at: Date;
}
