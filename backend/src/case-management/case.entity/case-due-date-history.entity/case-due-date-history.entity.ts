import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  BeforeUpdate,
  BeforeRemove,
} from 'typeorm';

import { User } from '../../../users/user.entity';
import { Case } from '../case.entity';

@Entity('case_due_date_histories')
@Index('idx_case_due_date_histories_case', ['case_id'])
@Index('idx_case_due_date_histories_case_changed', ['case_id', 'changed_at'])
@Index('idx_case_due_date_histories_actor', ['changed_by'])
export class CaseDueDateHistory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  case_id: number;

  @ManyToOne(() => Case, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'case_id',
    foreignKeyConstraintName: 'FK_case_due_date_histories_case',
  })
  case: Case;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  old_due_date: Date | null;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  new_due_date: Date | null;

  @Column({ type: 'int' })
  changed_by: number;

  @ManyToOne(() => User, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'changed_by',
    foreignKeyConstraintName: 'FK_case_due_date_histories_actor',
  })
  changer: User;

  @CreateDateColumn({
    type: 'datetime',
    precision: 6,
    name: 'changed_at',
  })
  changed_at: Date;

  @Column({ type: 'varchar', length: 500, nullable: true })
  reason: string | null;

  /** Immutable note supplied with this due-date change. */
  @Column({ type: 'varchar', length: 2000, nullable: true })
  notes: string | null;

  @BeforeUpdate()
  rejectAppendOnlyUpdate(): void {
    throw new Error('This table is append-only; updates are not permitted.');
  }

  @BeforeRemove()
  rejectAppendOnlyRemove(): void {
    throw new Error('This table is append-only; deletes are not permitted.');
  }
}
