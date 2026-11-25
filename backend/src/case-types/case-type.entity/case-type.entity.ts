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

import { Department } from '../../departments/department.entity/department.entity';
import { User } from '../../users/user.entity';

@Entity('case_types')
@Index('uq_case_types_department_code', ['department_id', 'code'], {
  unique: true,
})
@Index('idx_case_types_department_active', ['department_id', 'is_active'])
export class CaseType {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  department_id: number;

  @ManyToOne(() => Department, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'department_id',
    foreignKeyConstraintName: 'FK_case_types_department',
  })
  department: Department;

  @Column({ type: 'varchar', length: 50 })
  code: string;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'int' })
  created_by: number;

  @ManyToOne(() => User, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'created_by',
    foreignKeyConstraintName: 'FK_case_types_created_by',
  })
  creator: User;

  @Column({ type: 'int' })
  updated_by: number;

  @ManyToOne(() => User, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({
    name: 'updated_by',
    foreignKeyConstraintName: 'FK_case_types_updated_by',
  })
  updater: User;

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
