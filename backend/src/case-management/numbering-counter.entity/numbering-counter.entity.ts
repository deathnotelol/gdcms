import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * Durable, per-scope sequence allocator. Counter rows are locked with
 * SELECT ... FOR UPDATE while the next value is reserved so concurrent
 * creators can never receive the same number.
 *
 * F29: counter rows are reserve-only from the application's perspective.
 * There is intentionally no application service, controller, or ordinary
 * operation that resets, rewinds, deletes, or truncates them. Initialization
 * is migration-owned and monotonic (MAX(sequence_no) + 1 with GREATEST), and
 * gaps from failed writes are permanent so numbers are never reused.
 */
@Entity('numbering_counters')
@Index('uq_numbering_counters_scope_year_owner', ['scope', 'year', 'owner_id'], {
  unique: true,
})
export class NumberingCounter {
  @PrimaryGeneratedColumn()
  id: number;

  /** Logical sequence scope, for example "case" or "case_file". */
  @Column({ type: 'varchar', length: 100 })
  scope: string;

  /** UTC year used in the generated business identifier. */
  @Column({ type: 'int' })
  year: number;

  /** Optional owner key (case sequence for per-case file numbering). */
  @Column({ type: 'int', default: 0 })
  owner_id: number;

  /** Next value to hand out. Starts at 1. */
  @Column({ type: 'int', default: 1 })
  next_value: number;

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
