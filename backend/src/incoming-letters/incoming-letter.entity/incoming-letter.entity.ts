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
import { Case } from '../../case-management/case.entity/case.entity';
import { CaseFile } from '../../case-management/case-file.entity/case-file.entity';
import { SecurityClassification } from '../../security-classification.enum';
import { IncomingLetterStatus } from '../incoming-letter.enums';

@Entity('incoming_letters')
@Index('uq_incoming_letters_registry_number', ['registry_number'], {
  unique: true,
})
@Index('uq_incoming_letters_reference_number', ['reference_number'], {
  unique: true,
})
@Index('idx_incoming_letters_received_at', ['received_at'])
@Index('idx_incoming_letters_status_classification', ['status', 'classification'])
@Index('idx_incoming_letters_department_status', ['department_id', 'status'])
@Index('idx_incoming_letters_section_status', ['section_id', 'status'])
@Index('idx_incoming_letters_case', ['case_id'])
@Index('idx_incoming_letters_case_file', ['case_file_id'])
@Index('idx_incoming_letters_assignee', ['assigned_to_id'])
@Index('idx_incoming_letters_created_by', ['created_by'])
export class IncomingLetter {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 100 })
  registry_number: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  reference_number: string | null;

  @Column({ type: 'varchar', length: 255 })
  sender: string;

  @Column({ type: 'varchar', length: 255 })
  subject: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  /** UTC date/time the letter was received. */
  @Column({ type: 'datetime', precision: 6 })
  received_at: Date;

  @Column({
    type: 'enum',
    enum: SecurityClassification,
    default: SecurityClassification.RESTRICTED,
  })
  classification: SecurityClassification;

  @Column({
    type: 'enum',
    enum: IncomingLetterStatus,
    default: IncomingLetterStatus.REGISTERED,
  })
  status: IncomingLetterStatus;

  @Column({ type: 'int' })
  department_id: number;

  @ManyToOne(() => Department, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'department_id' })
  department: Department;

  @Column({ type: 'int', nullable: true })
  section_id: number | null;

  @ManyToOne(() => Section, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'section_id' })
  section: Section | null;

  @Column({ type: 'int', nullable: true })
  case_id: number | null;

  @ManyToOne(() => Case, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'case_id' })
  case: Case | null;

  /** Direct Case File link required by the approved Incoming Letter workflow. */
  @Column({ type: 'int', nullable: true })
  case_file_id: number | null;

  @ManyToOne(() => CaseFile, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'case_file_id' })
  caseFile: CaseFile | null;

  @Column({ type: 'int', nullable: true })
  assigned_to_id: number | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'assigned_to_id' })
  assignee: User | null;

  @Column({ type: 'int' })
  created_by: number;

  @ManyToOne(() => User, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'int', nullable: true })
  last_actor_id: number | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'last_actor_id' })
  lastActor: User | null;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  routed_at: Date | null;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  resolved_at: Date | null;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  closed_at: Date | null;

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
