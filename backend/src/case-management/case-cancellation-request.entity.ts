import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('case_cancellation_requests')
@Index('idx_case_cancel_section_status', ['section_id', 'status'])
@Index('idx_case_cancel_case_status', ['case_id', 'status'])
@Index('idx_case_cancel_requester', ['requested_by'])
export class CaseCancellationRequest {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  case_id: number;

  @Column({ type: 'int' })
  department_id: number;

  @Column({ type: 'int', nullable: true })
  section_id: number | null;

  @Column({ type: 'int' })
  requested_by: number;

  @Column({ type: 'varchar', length: 500 })
  reason: string;

  @Column({ type: 'enum', enum: ['pending', 'approved', 'rejected'], default: 'pending' })
  status: 'pending' | 'approved' | 'rejected';

  @Column({ type: 'int', nullable: true })
  reviewed_by: number | null;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  reviewed_at: Date | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  decision_reason: string | null;

  @CreateDateColumn({ type: 'datetime', precision: 6, name: 'created_at' })
  created_at: Date;
}
