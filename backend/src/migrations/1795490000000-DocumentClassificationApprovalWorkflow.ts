import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds immutable request metadata for the Document classification approval flow.
 * Existing submissions are retained unchanged; both new columns are nullable.
 */
export class DocumentClassificationApprovalWorkflow1795490000000
  implements MigrationInterface
{
  name = 'DocumentClassificationApprovalWorkflow1795490000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('submissions'))) {
      throw new Error('Expected the submissions table before adding classification approval fields.');
    }
    if (!(await queryRunner.hasTable('document_versions'))) {
      throw new Error('Expected the document_versions table before adding classification approval fields.');
    }

    const table = await queryRunner.getTable('submissions');
    if (!table) {
      throw new Error('Could not inspect the submissions table.');
    }
    if (
      table.findColumnByName('requested_classification') ||
      table.findColumnByName('source_document_version_id')
    ) {
      throw new Error('Classification approval columns already exist; refusing to apply a duplicate migration.');
    }

    await queryRunner.query(`
      ALTER TABLE submissions
        ADD requested_classification enum(
          'unclassified',
          'public',
          'internal',
          'restricted',
          'confidential',
          'secret',
          'top_secret'
        ) NULL,
        ADD source_document_version_id int NULL,
        ADD INDEX idx_submissions_source_document_version (source_document_version_id),
        ADD CONSTRAINT FK_submissions_source_document_version
          FOREIGN KEY (source_document_version_id)
          REFERENCES document_versions(id)
          ON DELETE RESTRICT
          ON UPDATE NO ACTION
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('submissions'))) {
      return;
    }

    const table = await queryRunner.getTable('submissions');
    if (
      !table?.findColumnByName('requested_classification') ||
      !table.findColumnByName('source_document_version_id')
    ) {
      return;
    }

    await queryRunner.query(
      'ALTER TABLE submissions DROP FOREIGN KEY FK_submissions_source_document_version',
    );
    await queryRunner.query(
      'ALTER TABLE submissions DROP INDEX idx_submissions_source_document_version',
    );
    await queryRunner.query(
      'ALTER TABLE submissions DROP COLUMN source_document_version_id, DROP COLUMN requested_classification',
    );
  }
}
