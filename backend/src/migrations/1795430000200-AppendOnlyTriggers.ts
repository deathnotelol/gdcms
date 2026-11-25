import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * B3 — database-enforced append-only audit/security tables.
 *
 * INSERT remains unrestricted. BEFORE UPDATE and BEFORE DELETE raise
 * SQLSTATE 45000 so neither application code, QueryBuilder, nor raw SQL can
 * mutate or erase an existing row.
 *
 * Least-privilege deployment notes:
 * - Run this migration with a dedicated migration/admin account that has
 *   TRIGGER + ALTER on these tables. Do not grant that account to the app.
 * - The application/runtime DB user needs only SELECT and INSERT on the
 *   audited tables. It must NOT have UPDATE, DELETE, DROP, or TRIGGER.
 * - Triggers execute with the definer's rights; keep the definer separate from
 *   the runtime user and avoid SUPER/production DDL privileges for the app.
 * - Grant UPDATE/DELETE only to the migration account during maintenance, and
 *   never to API credentials.
 */
export class AppendOnlyTriggers1795430000200 implements MigrationInterface {
  name = 'AppendOnlyTriggers1795430000200';

  private readonly tables = [
    'audit_logs',
    'audit_log_integrity_checks',
    'audit_export_logs',
    'security_events',
    'security_event_rules',
  ] as const;

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of this.tables) {
      // Existence guard: MySQL has no CREATE TRIGGER IF NOT EXISTS. Dropping
      // only our own named triggers makes both up() and down() repeatable.
      await queryRunner.query(
        `DROP TRIGGER IF EXISTS \`trg_${table}_no_update\``,
      );
      await queryRunner.query(
        `DROP TRIGGER IF EXISTS \`trg_${table}_no_delete\``,
      );

      await queryRunner.query(`
        CREATE TRIGGER \`trg_${table}_no_update\`
        BEFORE UPDATE ON \`${table}\`
        FOR EACH ROW
        BEGIN
          SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = '${table} is append-only; UPDATE is not permitted.';
        END
      `);

      await queryRunner.query(`
        CREATE TRIGGER \`trg_${table}_no_delete\`
        BEFORE DELETE ON \`${table}\`
        FOR EACH ROW
        BEGIN
          SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = '${table} is append-only; DELETE is not permitted.';
        END
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drops only the triggers created above; never touches tables or data.
    for (const table of this.tables) {
      await queryRunner.query(
        `DROP TRIGGER IF EXISTS \`trg_${table}_no_update\``,
      );
      await queryRunner.query(
        `DROP TRIGGER IF EXISTS \`trg_${table}_no_delete\``,
      );
    }
  }
}
