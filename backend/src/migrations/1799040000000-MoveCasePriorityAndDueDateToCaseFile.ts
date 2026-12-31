import { MigrationInterface, QueryRunner } from 'typeorm';

export class MoveCasePriorityAndDueDateToCaseFile1799040000000 implements MigrationInterface {
  name = 'MoveCasePriorityAndDueDateToCaseFile1799040000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasIndex('cases', 'idx_cases_priority_status')) {
      await queryRunner.dropIndex('cases', 'idx_cases_priority_status');
    }

    for (const column of ['priority', 'due_date', 'due_date_notes']) {
      if (await queryRunner.hasColumn('cases', column)) {
        await queryRunner.dropColumn('cases', column);
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn('cases', 'priority'))) {
      await queryRunner.query(
        "ALTER TABLE `cases` ADD `priority` enum('low','medium','high','urgent') NOT NULL DEFAULT 'medium'",
      );
    }
    if (!(await queryRunner.hasColumn('cases', 'due_date'))) {
      await queryRunner.query(
        'ALTER TABLE `cases` ADD `due_date` datetime(6) NULL',
      );
    }
    if (!(await queryRunner.hasColumn('cases', 'due_date_notes'))) {
      await queryRunner.query(
        'ALTER TABLE `cases` ADD `due_date_notes` varchar(2000) NULL',
      );
    }
    if (!(await queryRunner.hasIndex('cases', 'idx_cases_priority_status'))) {
      await queryRunner.createIndex(
        'cases',
        await queryRunner.createIndex('cases', {
          name: 'idx_cases_priority_status',
          columnNames: ['priority', 'status'],
        }),
      );
    }
  }
}
