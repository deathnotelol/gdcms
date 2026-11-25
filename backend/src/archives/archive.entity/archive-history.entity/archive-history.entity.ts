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
import { ArchiveAction, ArchiveStatus } from '../../archive.enums';
import { Archive } from '../archive.entity';

@Entity('archive_histories')
@Index('idx_archive_histories_archive', ['archive_id'])
@Index('idx_archive_histories_archive_created', ['archive_id', 'created_at'])
@Index('idx_archive_histories_actor', ['actor_id'])
export class ArchiveHistory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  archive_id: number;

  @ManyToOne(() => Archive, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'archive_id' })
  archive: Archive;

  @Column({ type: 'enum', enum: ArchiveAction })
  action: ArchiveAction;

  @Column({ type: 'enum', enum: ArchiveStatus, nullable: true })
  from_status: ArchiveStatus | null;

  @Column({ type: 'enum', enum: ArchiveStatus, nullable: true })
  to_status: ArchiveStatus | null;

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
