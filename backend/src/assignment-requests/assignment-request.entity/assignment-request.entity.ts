import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
} from 'typeorm';

import { User } from '../../users/user.entity';
import { Department } from '../../departments/department.entity/department.entity';
import { Section } from '../../sections/section.entity/section.entity';
import {
  AssignmentRequestAction,
  AssignmentRequestStatus,
  AssignmentRequestType,
} from '../assignment-request.enums';
import { AssignmentRequestStatusHistory } from './assignment-request-status-history.entity/assignment-request-status-history.entity';

@Entity('assignment_requests')
@Index('idx_assignment_requests_user_status', ['user_id', 'status'])
@Index('idx_assignment_requests_status_requested_at', [
  'status',
  'requested_at',
])
@Index('idx_assignment_requests_type_action', ['request_type', 'action'])
@Index('idx_assignment_requests_requester', ['requested_by'])
@Index('idx_assignment_requests_reviewer', ['reviewed_by'])
@Index('idx_assignment_requests_evidence_verifier', ['evidence_verified_by'])
@Index('idx_assignment_requests_external_email', ['external_officer_email'])
@Index('idx_assignment_requests_target_department', ['target_department_id'])
@Index('idx_assignment_requests_target_section', ['target_section_id'])
export class AssignmentRequest {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'enum', enum: AssignmentRequestType })
  request_type: AssignmentRequestType;

  @Column({ type: 'enum', enum: AssignmentRequestAction })
  action: AssignmentRequestAction;

  @Column({
    type: 'enum',
    enum: AssignmentRequestStatus,
    default: AssignmentRequestStatus.PENDING,
  })
  status: AssignmentRequestStatus;

  /**
   * User whose assignment is being changed.
   *
   * NULL is the intended persisted state for external/cross-department Officer
   * requests submitted before the System Administrator verifies the official
   * evidence and provisions the account. The provisional Officer identity is
   * carried by external_officer_* fields until that point, and the column is
   * populated when the account is created. Step 9 defines this column as
   * nullable; no NOT NULL change is intended.
   */
  @Column({ type: 'int', nullable: true })
  user_id: number | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  /** Provisional identity for external Officer entry without an account. */
  @Column({ type: 'varchar', length: 150, nullable: true })
  external_officer_full_name: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  external_officer_email: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  external_officer_username: string | null;

  // Optional source/target references. Validation rules are applied in the
  // service layer per request type and action.
  @Column({ type: 'int', nullable: true })
  source_department_id: number | null;

  @ManyToOne(() => Department, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'source_department_id' })
  sourceDepartment: Department | null;

  @Column({ type: 'int', nullable: true })
  target_department_id: number | null;

  @ManyToOne(() => Department, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'target_department_id' })
  targetDepartment: Department | null;

  @Column({ type: 'int', nullable: true })
  source_section_id: number | null;

  @ManyToOne(() => Section, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'source_section_id' })
  sourceSection: Section | null;

  @Column({ type: 'int', nullable: true })
  target_section_id: number | null;

  @ManyToOne(() => Section, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'target_section_id' })
  targetSection: Section | null;

  /** Active ledger record targeted by transfer/unassign requests. */
  @Column({ type: 'int', nullable: true })
  assignment_id: number | null;

  @Column({ type: 'int', nullable: true })
  mapping_id: number | null;

  @Column({ type: 'boolean', nullable: true })
  is_responsible_officer: boolean | null;

  @Column({ type: 'varchar', length: 500 })
  reason: string;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  /** Official authority/evidence for external or cross-department Officer entry. */
  @Column({ type: 'text', nullable: true })
  approval_evidence: string | null;

  @Column({ type: 'int', nullable: true })
  evidence_verified_by: number | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'evidence_verified_by' })
  evidenceVerifier: User | null;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  evidence_verified_at: Date | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  decision_reason: string | null;

  @Column({ type: 'text', nullable: true })
  decision_notes: string | null;

  @Column({ type: 'int' })
  requested_by: number;

  @ManyToOne(() => User, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'requested_by' })
  requester: User;

  /** UTC submission timestamp. */
  @Column({ type: 'datetime', precision: 6 })
  requested_at: Date;

  @Column({ type: 'int', nullable: true })
  reviewed_by: number | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'reviewed_by' })
  reviewer: User | null;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  reviewed_at: Date | null;

  @Column({ type: 'int', nullable: true })
  cancelled_by: number | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'cancelled_by' })
  cancelledBy: User | null;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  cancelled_at: Date | null;

  @Column({ type: 'int', nullable: true })
  applied_by: number | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'applied_by' })
  appliedBy: User | null;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  applied_at: Date | null;

  /** ID of the assignment/mapping ledger row created by approval. */
  @Column({ type: 'int', nullable: true })
  applied_record_id: number | null;

  /** Actor who most recently changed the request state. */
  @Column({ type: 'int', nullable: true })
  last_actor_id: number | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'last_actor_id' })
  lastActor: User | null;

  @OneToMany(
    () => AssignmentRequestStatusHistory,
    (history) => history.request,
  )
  statusHistory: AssignmentRequestStatusHistory[];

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
