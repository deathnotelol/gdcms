import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The operational Case File lifecycle now has two states:
 * In Progress and Completed. Existing current-state rows are normalized while
 * append-only status history is preserved unchanged for audit purposes.
 */
export class SimplifyCaseFileStatuses1799050000000
  implements MigrationInterface
{
  name = 'SimplifyCaseFileStatuses1799050000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE case_files
      SET status = CASE
        WHEN status IN ('completed', 'closed', 'archived') THEN 'completed'
        ELSE 'in_progress'
      END
      WHERE status NOT IN ('in_progress', 'completed')
    `);
    await queryRunner.query(
      "ALTER TABLE case_files ALTER COLUMN status SET DEFAULT 'in_progress'",
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Previous individual statuses cannot be reconstructed after normalization.
    // Append-only status history remains available for historical reference.
  }
}
