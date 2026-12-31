import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCaseFileOwnershipHistory1799010000000 implements MigrationInterface {
  name = 'CreateCaseFileOwnershipHistory1799010000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('case_file_ownership_histories'))) {
      await queryRunner.query([
        'CREATE TABLE `case_file_ownership_histories` (',
        '`id` int NOT NULL AUTO_INCREMENT,',
        '`case_file_id` int NOT NULL,',
        '`from_section_id` int NOT NULL,',
        '`to_section_id` int NOT NULL,',
        '`actor_id` int NOT NULL,',
        '`reason` varchar(500) NOT NULL,',
        '`created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),',
        'PRIMARY KEY (`id`),',
        'INDEX `idx_case_file_ownership_histories_file_created` (`case_file_id`, `created_at`),',
        'INDEX `idx_case_file_ownership_histories_actor` (`actor_id`),',
        'CONSTRAINT `fk_cf_ownership_history_file` FOREIGN KEY (`case_file_id`) REFERENCES `case_files` (`id`) ON DELETE RESTRICT ON UPDATE NO ACTION,',
        'CONSTRAINT `fk_cf_ownership_history_from_section` FOREIGN KEY (`from_section_id`) REFERENCES `sections` (`id`) ON DELETE RESTRICT ON UPDATE NO ACTION,',
        'CONSTRAINT `fk_cf_ownership_history_to_section` FOREIGN KEY (`to_section_id`) REFERENCES `sections` (`id`) ON DELETE RESTRICT ON UPDATE NO ACTION,',
        'CONSTRAINT `fk_cf_ownership_history_actor` FOREIGN KEY (`actor_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE NO ACTION',
        ') ENGINE=InnoDB',
      ].join('\n'));
    }

    await this.createTriggerIfMissing(
      queryRunner,
      'trg_case_file_ownership_histories_no_update',
      [
        'CREATE TRIGGER `trg_case_file_ownership_histories_no_update`',
        'BEFORE UPDATE ON `case_file_ownership_histories`',
        'FOR EACH ROW',
        'BEGIN',
        "SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'case_file_ownership_histories is append-only; UPDATE is not permitted.';",
        'END',
      ].join('\n'),
    );

    await this.createTriggerIfMissing(
      queryRunner,
      'trg_case_file_ownership_histories_no_delete',
      [
        'CREATE TRIGGER `trg_case_file_ownership_histories_no_delete`',
        'BEFORE DELETE ON `case_file_ownership_histories`',
        'FOR EACH ROW',
        'BEGIN',
        "SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'case_file_ownership_histories is append-only; DELETE is not permitted.';",
        'END',
      ].join('\n'),
    );
  }

  private async createTriggerIfMissing(
    queryRunner: QueryRunner,
    triggerName: string,
    createSql: string,
  ): Promise<void> {
    const rows = await queryRunner.query(
      'SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = DATABASE() AND TRIGGER_NAME = ?',
      [triggerName],
    );
    if (!Array.isArray(rows) || rows.length === 0) {
      await queryRunner.query(createSql);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TRIGGER IF EXISTS `trg_case_file_ownership_histories_no_update`');
    await queryRunner.query('DROP TRIGGER IF EXISTS `trg_case_file_ownership_histories_no_delete`');
    await queryRunner.query('DROP TABLE IF EXISTS `case_file_ownership_histories`');
  }
}
