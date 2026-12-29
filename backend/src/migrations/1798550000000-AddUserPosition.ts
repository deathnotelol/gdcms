import { MigrationInterface, QueryRunner } from 'typeorm';

/** Adds the staff job title without changing the permission role model. */
export class AddUserPosition1798550000000 implements MigrationInterface {
  name = 'AddUserPosition1798550000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      "ALTER TABLE `users` ADD COLUMN `position` varchar(150) NULL AFTER `full_name`",
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      "ALTER TABLE `users` DROP COLUMN `position`",
    );
  }
}
