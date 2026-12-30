import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Notification } from './notification.entity';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly notifications: Repository<Notification>,
  ) {}

  async list(userId: number) {
    const [items, unreadCount] = await Promise.all([
      this.notifications.find({
        where: { user_id: userId },
        order: { created_at: 'DESC', id: 'DESC' },
        take: 50,
      }),
      this.notifications.count({ where: { user_id: userId, is_read: false } }),
    ]);
    return { items, unread_count: unreadCount };
  }

  async markRead(userId: number, id: number) {
    const notification = await this.notifications.findOne({ where: { id, user_id: userId } });
    if (!notification) throw new NotFoundException('Notification not found.');
    if (!notification.is_read) {
      notification.is_read = true;
      notification.read_at = new Date();
      await this.notifications.save(notification);
    }
    return notification;
  }

  async markAllRead(userId: number) {
    await this.notifications.createQueryBuilder()
      .update(Notification)
      .set({ is_read: true, read_at: () => 'UTC_TIMESTAMP(6)' })
      .where('user_id = :userId AND is_read = 0', { userId })
      .execute();
    return { success: true };
  }
}
