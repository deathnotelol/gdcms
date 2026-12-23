import { MigrationInterface, QueryRunner, TableIndex } from 'typeorm';

/**
 * Case and Case File are organizational containers, not security boundaries.
 * Document and immutable DocumentVersion records own classification.
 *
 * Existing container classification values are test metadata and are removed;
 * Document and version classifications are not modified.
 */
export class RemoveCaseContainerClassifications1797984000000
  implements MigrationInterface
{
  name = 'RemoveCaseContainerClassifications1797984000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable('cases')) {
      const cases = await queryRunner.getTable('cases');
      if (cases?.findColumnByName('classification')) {
        if (cases.indices.some((index) => index.name === 'idx_cases_classification')) {
          await queryRunner.dropIndex('cases', 'idx_cases_classification');
        }
        await queryRunner.dropColumn('cases', 'classification');
      }
    }

    if (await queryRunner.hasTable('case_files')) {
      const caseFiles = await queryRunner.getTable('case_files');
      if (caseFiles?.findColumnByName('classification')) {
        if (caseFiles.indices.some((index) => index.name === 'idx_case_files_classification')) {
          await queryRunner.dropIndex('case_files', 'idx_case_files_classification');
        }
        await queryRunner.dropColumn('case_files', 'classification');
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Previous container classifications cannot be reconstructed. Reverting
    // restores neutral INTERNAL placeholders; Document classifications remain
    // untouched. This rollback is schema-compatible, not a restoration of
    // removed test metadata.
    if (await queryRunner.hasTable('cases')) {
      const cases = await queryRunner.getTable('cases');
      if (cases && !cases.findColumnByName('classification')) {
        await queryRunner.query(
          "ALTER TABLE cases ADD classification enum('unclassified','public','internal','restricted','confidential','secret','top_secret') NOT NULL DEFAULT 'internal'",
        );
        await queryRunner.createIndex(
          'cases',
          new TableIndex({
            name: 'idx_cases_classification',
            columnNames: ['classification'],
          }),
        );
      }
    }

    if (await queryRunner.hasTable('case_files')) {
      const caseFiles = await queryRunner.getTable('case_files');
      if (caseFiles && !caseFiles.findColumnByName('classification')) {
        await queryRunner.query(
          "ALTER TABLE case_files ADD classification enum('unclassified','public','internal','restricted','confidential','secret','top_secret') NOT NULL DEFAULT 'internal'",
        );
        await queryRunner.createIndex(
          'case_files',
          new TableIndex({
            name: 'idx_case_files_classification',
            columnNames: ['classification'],
          }),
        );
      }
    }
  }
}
