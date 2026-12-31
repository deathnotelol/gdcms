import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Case priority and operational due dates are no longer part of the Case API.
 * The legacy columns are intentionally retained for historical compatibility;
 * new operational priority and due dates are stored on Case Files.
 */
export class DeprecateCaseLevelPriorityAndDueDate1799040000000 implements MigrationInterface {
  name = 'DeprecateCaseLevelPriorityAndDueDate1799040000000';

  public async up(_queryRunner: QueryRunner): Promise<void> {
    // Deliberately non-destructive: legacy Case columns remain for old records.
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // No schema changes are made by this migration.
  }
}
