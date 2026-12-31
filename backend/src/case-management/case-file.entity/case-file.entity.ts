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
import { Section } from '../../sections/section.entity/section.entity';
import { Case } from '../case.entity/case.entity';
import { CaseFileStatus, CasePriority } from '../case-management.enums';

@Entity('case_files')
@Index('uq_case_files_file_reference', ['file_reference'], { unique: true })
@Index('uq_case_files_numbering', ['case_id', 'sequence_no'], {
  unique: true,
})
@Index('idx_case_files_case_status', ['case_id', 'status'])
@Index('idx_case_files_due_date', ['due_date'])
@Index('idx_case_files_priority_status', ['priority', 'status'])
@Index('idx_case_files_created_by', ['created_by'])
@Index('idx_case_files_responsible_section', ['responsible_section_id'])
export class CaseFile {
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

  /** Server-generated business reference; legacy caller values are ignored. */
  /** Section responsible for this Case File and its Documents. */
  @Column({ type: 'int', nullable: true })
  responsible_section_id: number | null;

  @ManyToOne(() => Section, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'responsible_section_id' })
  responsibleSection: Section | null;

  @Column({ type: 'varchar', length: 100 })
  file_reference: string;

  /** Per-case file sequence, aligned with the generated file_number. */
  @Column({ type: 'int' })
  sequence_no: number;

  @Column({ type: 'varchar', length: 100 })
  file_number: string;

  @Column({ type: 'varchar', length: 255 })
  file_name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({
    type: 'enum',
    enum: CaseFileStatus,
    default: CaseFileStatus.IN_PROGRESS,
  })
  status: CaseFileStatus;

  @Column({ type: 'enum', enum: CasePriority, default: CasePriority.MEDIUM })
  priority: CasePriority;

  /** UTC due date for this Case File. */
  @Column({ type: 'datetime', precision: 6, nullable: true })
  due_date: Date | null;

  /** Bounded note describing the current due date. History keeps prior notes. */
  @Column({ type: 'varchar', length: 2000, nullable: true })
  due_date_notes: string | null;

  @Column({ type: 'int' })
  created_by: number;

  @ManyToOne(() => User, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'int', nullable: true })
  updated_by: number | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'updated_by' })
  updater: User | null;

  @Column({ type: 'int', nullable: true })
  archived_by: number | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'archived_by' })
  archiver: User | null;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  archived_at: Date | null;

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
