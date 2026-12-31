import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Document } from '../documents/document.entity/document.entity';
import { Department } from '../departments/department.entity/department.entity';
import { Section } from '../sections/section.entity/section.entity';
import { User } from '../users/user.entity';

export enum CrossSectionAccessStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  REVOKED = 'revoked',
}

@Entity('cross_section_document_access_requests')
@Index('idx_cross_access_document_status', ['document_id', 'status'])
@Index('idx_cross_access_requester_status', ['requested_by', 'status'])
@Index('idx_cross_access_owner_section_status', ['owner_section_id', 'status'])
@Index('idx_cross_access_parent', ['renewal_of_id'])
export class CrossSectionDocumentAccessRequest {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  document_id: number;

  @ManyToOne(() => Document, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'document_id' })
  document: Document;

  @Column({ type: 'int' })
  department_id: number;

  @ManyToOne(() => Department, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'department_id' })
  department: Department;

  @Column({ type: 'int' })
  owner_section_id: number;

  @ManyToOne(() => Section, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'owner_section_id' })
  ownerSection: Section;

  @Column({ type: 'int' })
  requester_section_id: number;

  @ManyToOne(() => Section, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'requester_section_id' })
  requesterSection: Section;

  @Column({ type: 'int' })
  requested_by: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'requested_by' })
  requester: User;

  @Column({ type: 'enum', enum: CrossSectionAccessStatus, default: CrossSectionAccessStatus.PENDING })
  status: CrossSectionAccessStatus;

  @Column({ type: 'int' })
  granted_days: number;

  @Column({ type: 'varchar', length: 500 })
  reason: string;

  @Column({ type: 'int', nullable: true })
  reviewed_by: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'reviewed_by' })
  reviewer: User | null;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  reviewed_at: Date | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  decision_reason: string | null;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  expires_at: Date | null;

  @Column({ type: 'int', nullable: true })
  renewal_of_id: number | null;

  @ManyToOne(() => CrossSectionDocumentAccessRequest, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'renewal_of_id' })
  renewalOf: CrossSectionDocumentAccessRequest | null;

  @Column({ type: 'int', nullable: true })
  revoked_by: number | null;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  revoked_at: Date | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  revocation_reason: string | null;

  @CreateDateColumn({ type: 'datetime', precision: 6, name: 'created_at' })
  created_at: Date;
}
