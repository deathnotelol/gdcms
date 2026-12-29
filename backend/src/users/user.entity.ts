
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

import { Department } from '../departments/department.entity/department.entity';
import { Role } from '../roles/role.entity/role.entity';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true, length: 100 })
  username: string;

  @Column({ length: 255, select: false })
  password: string;

  @Column({ name: 'full_name', length: 150 })
  fullName: string;

  @Column({ type: 'varchar', length: 150, nullable: true })
  position: string | null;

  @Column({ unique: true, nullable: true, length: 150 })
  email: string;

  @Column({ name: 'department_id', nullable: true })
  departmentId: number;

  @Column({ name: 'role_id', nullable: true })
  roleId: number;
  @ManyToOne(() => Department, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'department_id' })
  department: Department;

  @ManyToOne(() => Role, {
    nullable: true,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'role_id' })
  role: Role;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
