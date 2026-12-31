import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCaseCancellationRequests1799040000000 implements MigrationInterface {
  name = 'CreateCaseCancellationRequests1799040000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable('case_cancellation_requests')) return;
    await queryRunner.query([
      'CREATE TABLE `case_cancellation_requests` (',
      '`id` int NOT NULL AUTO_INCREMENT,',
      '`case_id` int NOT NULL,',
      '`department_id` int NOT NULL,',
      '`section_id` int NULL,',
      '`requested_by` int NOT NULL,',
      '`reason` varchar(500) NOT NULL,',
      "`status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',",
      '`reviewed_by` int NULL,',
      '`reviewed_at` datetime(6) NULL,',
      '`decision_reason` varchar(500) NULL,',
      '`created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),',
      'PRIMARY KEY (`id`),',
      'INDEX `idx_case_cancel_section_status` (`section_id`, `status`),',
      'INDEX `idx_case_cancel_case_status` (`case_id`, `status`),',
      'INDEX `idx_case_cancel_requester` (`requested_by`),',
      'CONSTRAINT `fk_case_cancel_case` FOREIGN KEY (`case_id`) REFERENCES `cases` (`id`) ON DELETE RESTRICT,',
      'CONSTRAINT `fk_case_cancel_department` FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`) ON DELETE RESTRICT,',
      'CONSTRAINT `fk_case_cancel_section` FOREIGN KEY (`section_id`) REFERENCES `sections` (`id`) ON DELETE RESTRICT,',
      'CONSTRAINT `fk_case_cancel_requester` FOREIGN KEY (`requested_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,',
      'CONSTRAINT `fk_case_cancel_reviewer` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT',
      ') ENGINE=InnoDB',
    ].join('\n'));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS `case_cancellation_requests`');
  }
}
