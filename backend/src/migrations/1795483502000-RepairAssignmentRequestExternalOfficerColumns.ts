import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Forward-only repair for the Step 9 drift investigated on 2026-11-24.
 *
 * The recorded Step9Schema1795408332765 migration created `assignment_requests`
 * before the external-Officer fields and nullable subject user were added to
 * the entity/migration source. This repair only adds or relaxes the missing
 * physical objects. It never modifies row data and never rewrites the original
 * migration.
 *
 * Every check is definition-aware, not merely name-aware, so an unexpected
 * partial deployment cannot be silently accepted. `down()` is intentionally a
 * no-op: this is a forward-only schema repair.
 */
export class RepairAssignmentRequestExternalOfficerColumns1795483502000
  implements MigrationInterface
{
  name = 'RepairAssignmentRequestExternalOfficerColumns1795483502000';

  private readonly externalColumns = [
    {
      name: 'external_officer_full_name',
      length: 150,
      after: 'user_id',
    },
    {
      name: 'external_officer_email',
      length: 150,
      after: 'external_officer_full_name',
    },
    {
      name: 'external_officer_username',
      length: 100,
      after: 'external_officer_email',
    },
  ] as const;

  private readonly externalEmailIndex = 'idx_assignment_requests_external_email';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await this.tableExists(queryRunner))) {
      throw new Error(
        'assignment_requests table is missing; run the earlier schema migrations first.',
      );
    }

    // The entity declares a nullable subject user for provisional external
    // Officer requests. The physical column was created NOT NULL.
    await this.ensureNullableIntColumn(queryRunner, 'user_id');

    for (const column of this.externalColumns) {
      await this.ensureNullableVarcharColumn(queryRunner, column);
    }

    await this.ensureExternalEmailIndex(queryRunner);

    // Final definition-aware postcondition: fail rather than record success if
    // any required object is still missing or materially different.
    await this.assertFinalState(queryRunner);
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Forward-only repair. No rollback is provided.
  }

  private async tableExists(queryRunner: QueryRunner): Promise<boolean> {
    const rows = await queryRunner.query(
      `SELECT TABLE_NAME
         FROM information_schema.TABLES
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'assignment_requests'`,
    );
    return rows.length > 0;
  }

  private async getColumn(
    queryRunner: QueryRunner,
    columnName: string,
  ): Promise<{
    dataType: string;
    columnType: string;
    characterMaxLength: number | null;
    isNullable: boolean;
  } | null> {
    const rows = await queryRunner.query(
      `SELECT DATA_TYPE, COLUMN_TYPE, CHARACTER_MAXIMUM_LENGTH, IS_NULLABLE
         FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'assignment_requests'
          AND COLUMN_NAME = ?`,
      [columnName],
    );

    if (rows.length === 0) {
      return null;
    }

    const row = rows[0];
    return {
      dataType: String(row.DATA_TYPE).toLowerCase(),
      columnType: String(row.COLUMN_TYPE).toLowerCase(),
      characterMaxLength:
        row.CHARACTER_MAXIMUM_LENGTH === null
          ? null
          : Number(row.CHARACTER_MAXIMUM_LENGTH),
      isNullable: row.IS_NULLABLE === 'YES',
    };
  }

  private async getExternalEmailIndexRows(
    queryRunner: QueryRunner,
  ): Promise<Array<{ columnName: string; nonUnique: number; seq: number }>> {
    const rows = await queryRunner.query(
      `SELECT COLUMN_NAME, NON_UNIQUE, SEQ_IN_INDEX
         FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'assignment_requests'
          AND INDEX_NAME = ?
        ORDER BY SEQ_IN_INDEX`,
      [this.externalEmailIndex],
    );

    return rows.map((row: any) => ({
      columnName: String(row.COLUMN_NAME),
      nonUnique: Number(row.NON_UNIQUE),
      seq: Number(row.SEQ_IN_INDEX),
    }));
  }

  private async ensureNullableIntColumn(
    queryRunner: QueryRunner,
    columnName: string,
  ): Promise<void> {
    const column = await this.getColumn(queryRunner, columnName);

    if (!column) {
      throw new Error(
        `assignment_requests.${columnName} is missing; aborting repair.`,
      );
    }

    if (
      column.dataType !== 'int' ||
      column.columnType.includes('unsigned') ||
      column.columnType.includes('zerofill')
    ) {
      throw new Error(
        `assignment_requests.${columnName} has type ${column.columnType}; expected signed int.`,
      );
    }

    if (!column.isNullable) {
      await queryRunner.query(
        `ALTER TABLE \`assignment_requests\` MODIFY COLUMN \`${columnName}\` int NULL`,
      );
    }
  }

  private async ensureNullableVarcharColumn(
    queryRunner: QueryRunner,
    column: { name: string; length: number; after: string },
  ): Promise<void> {
    const existing = await this.getColumn(queryRunner, column.name);

    if (!existing) {
      await queryRunner.query(
        `ALTER TABLE \`assignment_requests\`
           ADD COLUMN \`${column.name}\` varchar(${column.length}) NULL
           AFTER \`${column.after}\``,
      );
      return;
    }

    if (
      existing.dataType !== 'varchar' ||
      existing.characterMaxLength !== column.length
    ) {
      throw new Error(
        `assignment_requests.${column.name} has type ${existing.columnType}; expected varchar(${column.length}).`,
      );
    }

    if (!existing.isNullable) {
      await queryRunner.query(
        `ALTER TABLE \`assignment_requests\`
           MODIFY COLUMN \`${column.name}\` varchar(${column.length}) NULL`,
      );
    }
  }

  private async ensureExternalEmailIndex(
    queryRunner: QueryRunner,
  ): Promise<void> {
    const rows = await this.getExternalEmailIndexRows(queryRunner);

    if (rows.length === 0) {
      await queryRunner.query(
        `CREATE INDEX \`${this.externalEmailIndex}\`
           ON \`assignment_requests\` (\`external_officer_email\`)`,
      );
      return;
    }

    this.assertExternalEmailIndex(rows);
  }

  private async assertFinalState(queryRunner: QueryRunner): Promise<void> {
    const userId = await this.getColumn(queryRunner, 'user_id');
    this.assertUserIdColumn(userId);

    for (const column of this.externalColumns) {
      const existing = await this.getColumn(queryRunner, column.name);
      this.assertExternalColumn(existing, column);
    }

    this.assertExternalEmailIndex(await this.getExternalEmailIndexRows(queryRunner));
  }

  private assertUserIdColumn(
    column: Awaited<ReturnType<RepairAssignmentRequestExternalOfficerColumns1795483502000['getColumn']>>,
  ): void {
    if (
      !column ||
      column.dataType !== 'int' ||
      column.columnType.includes('unsigned') ||
      column.columnType.includes('zerofill') ||
      !column.isNullable
    ) {
      throw new Error(
        'Repair postcondition failed: assignment_requests.user_id must be a nullable signed int.',
      );
    }
  }

  private assertExternalColumn(
    column: Awaited<ReturnType<RepairAssignmentRequestExternalOfficerColumns1795483502000['getColumn']>>,
    expected: { name: string; length: number },
  ): void {
    if (
      !column ||
      column.dataType !== 'varchar' ||
      column.characterMaxLength !== expected.length ||
      !column.isNullable
    ) {
      throw new Error(
        `Repair postcondition failed: assignment_requests.${expected.name} must be varchar(${expected.length}) NULL.`,
      );
    }
  }

  private assertExternalEmailIndex(
    rows: Array<{ columnName: string; nonUnique: number; seq: number }>,
  ): void {
    const expected = rows.length === 1;
    const valid =
      expected &&
      rows[0].columnName === 'external_officer_email' &&
      rows[0].nonUnique === 1 &&
      rows[0].seq === 1;

    if (!valid) {
      throw new Error(
        `Repair postcondition failed: ${this.externalEmailIndex} must be a non-unique single-column index on external_officer_email.`,
      );
    }
  }
}
