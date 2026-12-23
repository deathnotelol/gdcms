import {
  AfterLoad,
  BeforeRemove,
  BeforeUpdate,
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
import { Case } from '../../case-management/case.entity/case.entity';
import { CaseFile } from '../../case-management/case-file.entity/case-file.entity';
import { Document } from '../../documents/document.entity/document.entity';
import { SecurityClassification } from '../../security-classification.enum';
import { isHistoricalSubmission } from '../submission-history.rules';
import { SubmissionStatus, SubmissionType } from '../submission.enums';
import { SubmissionStatusHistory } from './submission-status-history.entity/submission-status-history.entity';
import { SubmissionRoutingHistory } from './submission-routing-history.entity/submission-routing-history.entity';

/** Identity fields that may never change on a persisted submission. */
const IMMUTABLE_SUBMISSION_FIELDS = [
  'id',
  'submission_number',
  'submission_type',
  'sequence_no',
  'version_number',
  'parent_submission_id',
  'supersedes_submission_id',
  'created_by',
  'created_at',
  'case_id',
  'case_file_id',
  'document_id',
  'requested_classification',
  'source_document_version_id',
] as const;

@Entity('submissions')
@Index('uq_submissions_submission_number', ['submission_number'], {
  unique: true,
})
@Index('idx_submissions_department_status', ['department_id', 'status'])
@Index('idx_submissions_section_status', ['section_id', 'status'])
@Index('idx_submissions_status_classification', ['status', 'classification'])
@Index('idx_submissions_type_status', ['submission_type', 'status'])
@Index('idx_submissions_case', ['case_id'])
@Index('idx_submissions_case_file', ['case_file_id'])
@Index('idx_submissions_document', ['document_id'])
@Index('idx_submissions_created_by', ['created_by'])
@Index('idx_submissions_assigned_to', ['assigned_to_id'])
@Index('idx_submissions_submitted_at', ['submitted_at'])
@Index('idx_submissions_parent', ['parent_submission_id'])
@Index('idx_submissions_supersedes', ['supersedes_submission_id'])
@Index('idx_submissions_lineage_sequence', ['parent_submission_id', 'sequence_no'])
@Index('uq_submissions_lineage_version', ['parent_submission_id', 'version_number'], {
  unique: true,
})
export class Submission {
  @PrimaryGeneratedColumn()
  id: number;

  /** Business reference supplied by the caller; unique across all submissions. */
  @Column({ type: 'varchar', length: 100 })
  submission_number: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'enum', enum: SubmissionType })
  submission_type: SubmissionType;

  @Column({
    type: 'enum',
    enum: SubmissionStatus,
    default: SubmissionStatus.DRAFT,
  })
  status: SubmissionStatus;

  @Column({
    type: 'enum',
    enum: SecurityClassification,
    default: SecurityClassification.INTERNAL,
  })
  classification: SecurityClassification;

  /** Present only for a Document classification-change request. */
  @Column({ type: 'enum', enum: SecurityClassification, nullable: true })
  requested_classification: SecurityClassification | null;

  /** Immutable DocumentVersion snapshot reviewed by the Assistant Secretary. */
  @Column({ type: 'int', nullable: true })
  source_document_version_id: number | null;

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

  @Column({ type: 'int', nullable: true })
  document_id: number | null;

  @ManyToOne(() => Document, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'document_id' })
  document: Document | null;

  /** Root of the resubmission lineage. For the original record this is its own id. */
  @Column({ type: 'int', nullable: true })
  parent_submission_id: number | null;

  @ManyToOne(() => Submission, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'parent_submission_id',
    foreignKeyConstraintName: 'FK_submissions_parent',
  })
  parentSubmission: Submission | null;

  /** Immediate predecessor that was superseded by this record. */
  @Column({ type: 'int', nullable: true })
  supersedes_submission_id: number | null;

  @ManyToOne(() => Submission, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'supersedes_submission_id',
    foreignKeyConstraintName: 'FK_submissions_supersedes',
  })
  supersedesSubmission: Submission | null;

  /** 1-based ordinal within the lineage. */
  @Column({ type: 'int', default: 1 })
  sequence_no: number;

  /** 1-based version reference mirroring immutable document versions. */
  @Column({ type: 'int', default: 1 })
  version_number: number;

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

  @Column({ type: 'varchar', length: 500 })
  reason: string;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  submitted_at: Date | null;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  in_review_at: Date | null;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  decided_at: Date | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  decision_reason: string | null;

  @Column({ type: 'text', nullable: true })
  decision_notes: string | null;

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

  @Column({ type: 'int', nullable: true })
  last_actor_id: number | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'last_actor_id' })
  lastActor: User | null;

  @OneToMany(() => SubmissionStatusHistory, (history) => history.submission)
  statusHistory: SubmissionStatusHistory[];

  @OneToMany(() => SubmissionRoutingHistory, (history) => history.submission)
  routingHistory: SubmissionRoutingHistory[];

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

  private immutableStateAtLoad?: string;
  private statusAtLoad?: SubmissionStatus;
  private contentStateAtLoad?: string;

  @AfterLoad()
  captureSubmissionState(): void {
    this.statusAtLoad = this.status;
    this.contentStateAtLoad = JSON.stringify({
      title: this.title,
      description: this.description ?? null,
      notes: this.notes ?? null,
      classification: this.classification,
    });
    this.immutableStateAtLoad = this.immutableSubmissionFingerprint();
  }

  /**
   * Status and routing transitions remain supported for live records, but a
   * prior version and the immutable identity of any submission are frozen.
   */
  @BeforeUpdate()
  assertSubmissionNotRewritten(): void {
    // Newly created entities (and the first save that sets their root id) have
    // no loaded snapshot; TypeORM fires this listener on those saves too.
    if (!this.immutableStateAtLoad) {
      return;
    }

    if (isHistoricalSubmission({ status: this.statusAtLoad })) {
      throw new Error(
        'Historical submission versions cannot be modified in place; resubmit as a new version.',
      );
    }

    if (
      this.immutableStateAtLoad !== this.immutableSubmissionFingerprint()
    ) {
      throw new Error(
        'Submission identity and lineage fields are immutable.',
      );
    }

    // Content decisions belong to the DRAFT record or to a new version.
    if (
      this.statusAtLoad !== SubmissionStatus.DRAFT &&
      this.contentStateAtLoad !==
        JSON.stringify({
          title: this.title,
          description: this.description ?? null,
          notes: this.notes ?? null,
          classification: this.classification,
        })
    ) {
      throw new Error(
        'Submission content can only be changed while the version is a draft.',
      );
    }
  }

  @BeforeRemove()
  assertNotRemoved(): never {
    throw new Error('Submissions cannot be removed; archive them instead.');
  }

  private immutableSubmissionFingerprint(): string {
    const immutableFields: Record<string, unknown> = {};
    for (const field of IMMUTABLE_SUBMISSION_FIELDS) {
      immutableFields[field] = (this as any)[field];
    }

    return JSON.stringify(immutableFields);
  }
}
