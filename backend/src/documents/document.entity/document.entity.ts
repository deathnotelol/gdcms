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
import { IncomingLetter } from '../../incoming-letters/incoming-letter.entity/incoming-letter.entity';
import { SecurityClassification } from '../../security-classification.enum';
import { DocumentStatus } from '../document.enums';
import { DocumentVersion } from './document-version.entity/document-version.entity';

@Entity('documents')
@Index('uq_documents_document_number', ['document_number'], { unique: true })
@Index('idx_documents_classification_status', ['classification', 'status'])
@Index('idx_documents_department_status', ['department_id', 'status'])
@Index('idx_documents_section_status', ['section_id', 'status'])
@Index('idx_documents_incoming_letter', ['incoming_letter_id'])
@Index('idx_documents_case', ['case_id'])
@Index('idx_documents_case_file', ['case_file_id'])
@Index('idx_documents_created_by', ['created_by'])
export class Document {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 100 })
  document_number: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({
    type: 'enum',
    enum: SecurityClassification,
    default: SecurityClassification.RESTRICTED,
  })
  classification: SecurityClassification;

  @Column({
    type: 'enum',
    enum: DocumentStatus,
    default: DocumentStatus.ACTIVE,
  })
  status: DocumentStatus;

  @Column({ type: 'int', nullable: true })
  incoming_letter_id: number | null;

  @ManyToOne(() => IncomingLetter, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'incoming_letter_id' })
  incomingLetter: IncomingLetter | null;

  @Column({ type: 'int', nullable: true })
  case_id: number | null;

  @ManyToOne(() => Case, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'case_id' })
  case: Case | null;

  @Column({ type: 'int', nullable: true })
  case_file_id: number | null;

  @ManyToOne(() => CaseFile, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'case_file_id' })
  caseFile: CaseFile | null;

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

  /** Points at the newest immutable version. Version rows are never updated. */
  @Column({ type: 'int', nullable: true })
  current_version_id: number | null;

  @ManyToOne(() => DocumentVersion, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'current_version_id' })
  currentVersion: DocumentVersion | null;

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
