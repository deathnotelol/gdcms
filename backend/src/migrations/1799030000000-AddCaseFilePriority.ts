import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddCaseFilePriority1799030000000 implements MigrationInterface {
  name = 'AddCaseFilePriority1799030000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn('case_files', 'priority'))) {
      await queryRunner.query(
        "ALTER TABLE `case_files` ADD `priority` enum('low','medium','high','urgent') NOT NULL DEFAULT 'medium' AFTER `description`",
      );
    }
    const caseFilesTable = await queryRunner.getTable('case_files');
    const hasPriorityIndex = caseFilesTable?.indices.some(
      (index) => index.name === 'idx_case_files_priority_status',
    );
    if (caseFilesTable && !hasPriorityIndex) {
      await queryRunner.query(
        'CREATE INDEX `idx_case_files_priority_status` ON `case_files` (`priority`, `status`)',
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX `idx_case_files_priority_status` ON `case_files`').catch(() => undefined);
    if (await queryRunner.hasColumn('case_files', 'priority')) {
      await queryRunner.query('ALTER TABLE `case_files` DROP COLUMN `priority`');
    }
  }
}
