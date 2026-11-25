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
import { SecurityClassification } from '../../security-classification.enum';
import { SubmissionStatus } from '../../submissions/submission.enums';
import {
  ArchiveAction,
  ArchiveSourceType,
  ArchiveStatus,
  RetentionPolicy,
} from '../archive.enums';
import { ArchiveHistory } from './archive-history.entity/archive-history.entity';

@Entity('archives')
@Index('uq_archives_archive_number', ['archive_number'], { unique: true })
@Index('uq_archives_active_source', ['source_type', 'active_source_id'], {
  unique: true,
})
@Index('idx_archives_source', ['source_type', 'source_id'])
@Index('idx_archives_source_status', ['source_type', 'status'])
@Index('idx_archives_status_classification', ['status', 'classification'])
@Index('idx_archives_department_status', ['department_id', 'status'])
@Index('idx_archives_section_status', ['section_id', 'status'])
@Index('idx_archives_archived_by', ['archived_by'])
@Index('idx_archives_source_created_by', ['source_created_by'])
@Index('idx_archives_retention_until', ['retention_until'])
export class Archive {
  @PrimaryGeneratedColumn()
  id: number;

  /** Business reference supplied by the caller; unique across all archives. */
  @Column({ type: 'varchar', length: 100 })
  archive_number: string;

  @Column({ type: 'enum', enum: ArchiveSourceType })
  source_type: ArchiveSourceType;

  @Column({ type: 'int' })
  source_id: number;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({
    type: 'enum',
    enum: SecurityClassification,
    default: SecurityClassification.INTERNAL,
  })
  classification: SecurityClassification;

  @Column({
    type: 'enum',
    enum: ArchiveStatus,
    default: ArchiveStatus.ARCHIVED,
  })
  status: ArchiveStatus;

  /**
   * Generated active-state marker for the single live archive per source.
   * NULL for RESTORED (historical) rows so MySQL UNIQUE permits many NULLs.
   */
  @Column({
    type: 'int',
    nullable: true,
    asExpression: "CASE WHEN status = 'archived' THEN source_id ELSE NULL END",
    generatedType: 'VIRTUAL',
    insert: false,
    update: false,
    select: false,
  })
  active_source_id: number | null;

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
  source_created_by: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'source_created_by' })
  sourceCreator: User;

  @Column({ type: 'varchar', length: 500 })
  reason: string;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({
    type: 'enum',
    enum: RetentionPolicy,
    default: RetentionPolicy.STANDARD,
  })
  retention_policy: RetentionPolicy;

  /** UTC instant after which normal retention rules permit disposal review. */
  @Column({ type: 'datetime', precision: 6, nullable: true })
  retention_until: Date | null;

  /** Source status captured before archiving, used to restore Submissions. */
  @Column({ type: 'enum', enum: SubmissionStatus, nullable: true })
  previous_status: SubmissionStatus | null;

  /**
   * Safe scalar metadata captured at archive time. Never contains user secrets
   * or document storage locations.
   */
  @Column({ type: 'json', nullable: true })
  source_snapshot: Record<string, any> | null;

  @Column({ type: 'int' })
  archived_by: number;

  @ManyToOne(() => User, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'archived_by' })
  archiver: User;

  @Column({ type: 'datetime', precision: 6 })
  archived_at: Date;

  @Column({ type: 'int', nullable: true })
  restored_by: number | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'restored_by' })
  restorer: User | null;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  restored_at: Date | null;

  @Column({ type: 'int', nullable: true })
  last_actor_id: number | null;

  @ManyToOne(() => User, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'last_actor_id' })
  lastActor: User | null;

  @OneToMany(() => ArchiveHistory, (history) => history.archive)
  history: ArchiveHistory[];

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

/** Re-export keeps enum imports discoverable from the entity module. */
export { ArchiveAction };
