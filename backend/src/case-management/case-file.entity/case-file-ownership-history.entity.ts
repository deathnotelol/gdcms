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

import { CaseFile } from './case-file.entity';
import { Section } from '../../sections/section.entity/section.entity';
import { User } from '../../users/user.entity';

@Entity('case_file_ownership_histories')
@Index('idx_case_file_ownership_histories_file_created', ['case_file_id', 'created_at'])
@Index('idx_case_file_ownership_histories_actor', ['actor_id'])
export class CaseFileOwnershipHistory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  case_file_id: number;

  @ManyToOne(() => CaseFile, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'case_file_id' })
  caseFile: CaseFile;

  @Column({ type: 'int' })
  from_section_id: number;

  @ManyToOne(() => Section, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'from_section_id' })
  fromSection: Section;

  @Column({ type: 'int' })
  to_section_id: number;

  @ManyToOne(() => Section, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'to_section_id' })
  toSection: Section;

  @Column({ type: 'int' })
  actor_id: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'actor_id' })
  actor: User;

  @Column({ type: 'varchar', length: 500 })
  reason: string;

  @CreateDateColumn({ type: 'datetime', precision: 6, name: 'created_at' })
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
