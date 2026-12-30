import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('notifications')
@Index('idx_notifications_user_read_created', ['user_id', 'is_read', 'created_at'])
@Index('idx_notifications_user_created', ['user_id', 'created_at'])
export class Notification {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  user_id: number;

  @Column({ type: 'varchar', length: 60 })
  event_type: string;

  @Column({ type: 'varchar', length: 180 })
  title: string;

  @Column({ type: 'varchar', length: 500 })
  message: string;

  @Column({ type: 'varchar', length: 255 })
  target_path: string;

  @Column({ type: 'boolean', default: false })
  is_read: boolean;

  @Column({ type: 'datetime', precision: 6, nullable: true })
  read_at: Date | null;

  @CreateDateColumn({ type: 'datetime', precision: 6, name: 'created_at' })
  created_at: Date;
}
