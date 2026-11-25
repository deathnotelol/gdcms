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

export enum DepartmentAssignmentSource {
  INITIAL_SETUP = 'initial_setup',
  APPROVED_REQUEST = 'approved_request',
  ADMINISTRATIVE_CORRECTION = 'administrative_correction',
}

@Entity('user_department_assignments')
@Index('idx_user_department_assignments_user_id', ['user_id'])
@Index('idx_user_department_assignments_department_id', ['department_id'])
@Index('idx_user_department_assignments_assigned_by', ['assigned_by'])
@Index('idx_user_department_assignments_dates', ['start_date', 'end_date'])
@Index('idx_user_department_assignments_source', ['assignment_source'])
@Index('uq_user_department_assignments_active_user', ['active_user_id'], {
  unique: true,
})
@Index(
  'uq_user_department_assignments_request',
  ['assignment_request_id'],
  { unique: true },
)
export class UserDepartmentAssignment {
  @PrimaryGeneratedColumn()
  id: number;

  // Assigned User
  @Column({ type: 'int' })
  user_id: number;

  @ManyToOne(() => User, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'user_id' })
  user: User;

  // Assigned Department
  @Column({ type: 'int' })
  department_id: number;

  @ManyToOne(() => Department, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'department_id' })
  department: Department;

  // Assignment Period (UTC). end_date is the transfer/end timestamp.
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

  // Assignment Source
  @Column({
    type: 'enum',
    enum: DepartmentAssignmentSource,
  })
  assignment_source: DepartmentAssignmentSource;

  // Mandatory Assignment Reason
  @Column({
    type: 'varchar',
    length: 500,
  })
  change_reason: string;

  // Generated Column:
  // Only one active Department assignment per User.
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

  // Assignment Request Reference.
  @Column({ type: 'int', nullable: true })
  assignment_request_id: number | null;

  @ManyToOne(() => AssignmentRequest, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'assignment_request_id' })
  assignmentRequest: AssignmentRequest | null;

  // User who performs the actual system assignment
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
