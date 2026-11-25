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
import { IncomingLetter } from '../incoming-letter.entity';
import { IncomingLetterStatus } from '../../incoming-letter.enums';

@Entity('incoming_letter_status_histories')
@Index('idx_incoming_letter_status_histories_letter', ['letter_id'])
@Index('idx_incoming_letter_status_histories_letter_created', [
  'letter_id',
  'created_at',
])
@Index('idx_incoming_letter_status_histories_actor', ['actor_id'])
export class IncomingLetterStatusHistory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  letter_id: number;

  @ManyToOne(() => IncomingLetter, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'letter_id' })
  letter: IncomingLetter;

  @Column({ type: 'enum', enum: IncomingLetterStatus, nullable: true })
  from_status: IncomingLetterStatus | null;

  @Column({ type: 'enum', enum: IncomingLetterStatus })
  to_status: IncomingLetterStatus;

  @Column({ type: 'int' })
  actor_id: number;

  @ManyToOne(() => User, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'actor_id' })
  actor: User;

  @Column({ type: 'varchar', length: 500 })
  reason: string;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({
    type: 'datetime',
    precision: 6,
    name: 'created_at',
  })
  created_at: Date;


  @BeforeUpdate()
  rejectAppendOnlyUpdate(): void {
    throw new Error('This table is append-only; updates are not permitted.');
  }

  @BeforeRemove()
  rejectAppendOnlyRemove(): void {
    throw new Error('This table is append-only; deletes are not permitted.');
  }
}
