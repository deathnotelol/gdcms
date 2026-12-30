import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateNotifications1798560000000 implements MigrationInterface {
  name = 'CreateNotifications1798560000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE `notifications` (
        `id` int NOT NULL AUTO_INCREMENT,
        `user_id` int NOT NULL,
        `event_type` varchar(60) NOT NULL,
        `title` varchar(180) NOT NULL,
        `message` varchar(500) NOT NULL,
        `target_path` varchar(255) NOT NULL,
        `is_read` tinyint NOT NULL DEFAULT 0,
        `read_at` datetime(6) NULL,
        `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        INDEX `idx_notifications_user_read_created` (`user_id`, `is_read`, `created_at`),
        INDEX `idx_notifications_user_created` (`user_id`, `created_at`),
        PRIMARY KEY (`id`),
        CONSTRAINT `FK_notifications_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE NO ACTION
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE `notifications`');
  }
}
