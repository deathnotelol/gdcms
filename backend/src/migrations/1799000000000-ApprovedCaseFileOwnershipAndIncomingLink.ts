import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Introduces the approved ownership/linkage fields without deleting legacy
 * columns. The legacy columns remain temporarily because the application
 * services are migrated in the next stage.
 */
export class ApprovedCaseFileOwnershipAndIncomingLink1799000000000
  implements MigrationInterface
{
  name = 'ApprovedCaseFileOwnershipAndIncomingLink1799000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('case_files'))) {
      throw new Error('Expected case_files table before adding ownership.');
    }
    if (!(await queryRunner.hasTable('incoming_letters'))) {
      throw new Error('Expected incoming_letters table before adding Case File linkage.');
    }

    const caseFiles = await queryRunner.getTable('case_files');
    if (!caseFiles?.findColumnByName('responsible_section_id')) {
      await queryRunner.query(
        'ALTER TABLE case_files ADD responsible_section_id int NULL',
      );
      await queryRunner.query(
        'ALTER TABLE case_files ADD INDEX idx_case_files_responsible_section (responsible_section_id)',
      );
      await queryRunner.query(
        'ALTER TABLE case_files ADD CONSTRAINT FK_case_files_responsible_section FOREIGN KEY (responsible_section_id) REFERENCES sections(id) ON DELETE RESTRICT ON UPDATE NO ACTION',
      );
    }

    const letters = await queryRunner.getTable('incoming_letters');
    if (!letters?.findColumnByName('case_file_id')) {
      await queryRunner.query(
        'ALTER TABLE incoming_letters ADD case_file_id int NULL',
      );
      await queryRunner.query(
        'ALTER TABLE incoming_letters ADD INDEX idx_incoming_letters_case_file (case_file_id)',
      );
      await queryRunner.query(
        'ALTER TABLE incoming_letters ADD CONSTRAINT FK_incoming_letters_case_file FOREIGN KEY (case_file_id) REFERENCES case_files(id) ON DELETE RESTRICT ON UPDATE NO ACTION',
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable('incoming_letters')) {
      const table = await queryRunner.getTable('incoming_letters');
      if (table?.findColumnByName('case_file_id')) {
        await queryRunner.query(
          'ALTER TABLE incoming_letters DROP FOREIGN KEY FK_incoming_letters_case_file',
        );
        await queryRunner.query(
          'ALTER TABLE incoming_letters DROP INDEX idx_incoming_letters_case_file',
        );
        await queryRunner.query(
          'ALTER TABLE incoming_letters DROP COLUMN case_file_id',
        );
      }
    }

    if (await queryRunner.hasTable('case_files')) {
      const table = await queryRunner.getTable('case_files');
      if (table?.findColumnByName('responsible_section_id')) {
        await queryRunner.query(
          'ALTER TABLE case_files DROP FOREIGN KEY FK_case_files_responsible_section',
        );
        await queryRunner.query(
          'ALTER TABLE case_files DROP INDEX idx_case_files_responsible_section',
        );
        await queryRunner.query(
          'ALTER TABLE case_files DROP COLUMN responsible_section_id',
        );
      }
    }
  }
}
