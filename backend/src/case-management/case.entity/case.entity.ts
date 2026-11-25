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
import { Section } from '../../sections/section.entity/section.entity';
import { CaseType } from '../../case-types/case-type.entity/case-type.entity';
import { SecurityClassification } from '../../security-classification.enum';
import { CasePriority, CaseStatus } from '../case-management.enums';

@Entity('cases')
@Index('uq_cases_case_number', ['case_number'], { unique: true })
@Index('uq_cases_numbering', ['numbering_year', 'sequence_no'], {
  unique: true,
})
@Index('idx_cases_case_type', ['case_type_id'])
@Index('idx_cases_classification', ['classification'])
@Index('idx_cases_department_status', ['department_id', 'status'])
@Index('idx_cases_section_status', ['section_id', 'status'])
@Index('idx_cases_assignee_status', ['assigned_to_id', 'status'])
@Index('idx_cases_priority_status', ['priority', 'status'])
@Index('idx_cases_opened_at', ['opened_at'])
@Index('idx_cases_created_by', ['created_by'])
export class Case {
  @PrimaryGeneratedColumn()
  id: number;

  /** Server-generated business reference; legacy caller values are ignored. */
  @Column({ type: 'varchar', length: 100 })
  case_number: string;

  /** UTC year component of the generated case number. */
  @Column({ type: 'int' })
  numbering_year: number;

  /** Monotonic sequence within numbering_year. */
  @Column({ type: 'int' })
  sequence_no: number;

  /**
   * Nullable in storage only until existing rows are backfilled; TypeScript
   * callers treat this as a required domain value for new Cases.
   */
  @Column({ type: 'int', nullable: true })
  case_type_id: number;

  @ManyToOne(() => CaseType, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'case_type_id',
    foreignKeyConstraintName: 'FK_cases_case_type',
  })
  caseType: CaseType | null;

  @Column({
    type: 'enum',
    enum: SecurityClassification,
    default: SecurityClassification.INTERNAL,
  })
  classification: SecurityClassification;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({
    type: 'enum',
    enum: CaseStatus,
    default: CaseStatus.OPEN,
  })
  status: CaseStatus;

  @Column({
    type: 'enum',
    enum: CasePriority,
    default: CasePriority.MEDIUM,
  })
  priority: CasePriority;

  /** Owning Department; the primary scope boundary for a Case. */
  @Column({ type: 'int' })
  department_id: number;

  @ManyToOne(() => Department, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'department_id' })
  department: Department;

  /** Optional Section-level scope within the Department. */
  @Column({ type: 'int', nullable: true })
  section_id: number | null;

  @ManyToOne(() => Section, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'section_id' })
  section: Section | null;

  @Column({ type: 'int' })
  created_by: number;

  @ManyToOne(() => User, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'int', nullable: true })
  assigned_to_id: number | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'assigned_to_id' })
  assignee: User | null;

  @Column({ type: 'int', nullable: true })
  assigned_by_id: number | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'assigned_by_id' })
  assigner: User | null;

  /** UTC timestamp of the latest assignment or reassignment. */
  @Column({ type: 'datetime', precision: 6, nullable: true })
  assigned_at: Date | null;

  /** UTC case-opening timestamp. */
  @Column({ type: 'datetime', precision: 6 })
  opened_at: Date;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  due_date: Date | null;

  /** Bounded note describing the current due date. History keeps prior notes. */
  @Column({ type: 'varchar', length: 2000, nullable: true })
  due_date_notes: string | null;

  /** Set when a Case moves to CLOSED. Cleared when it is reopened. */
  @Column({ type: 'datetime', precision: 6, nullable: true })
  closed_at: Date | null;

  /** Set when a CLOSED Case is reopened. */
  @Column({ type: 'datetime', precision: 6, nullable: true })
  reopened_at: Date | null;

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
