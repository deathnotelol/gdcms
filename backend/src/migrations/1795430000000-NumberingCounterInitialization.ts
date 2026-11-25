import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Forward-only initialization of `numbering_counters` after the Step 10
 * Case/Case File backfill.
 *
 * B1 - Deterministic, idempotent seeding:
 *   next_value = MAX(existing sequence_no) + 1 for each
 *   (scope, year, owner_id). Case numbering is global (owner_id = 0); Case File
 *   numbering is scoped by the parent Case's (numbering_year, sequence_no),
 *   matching NumberingService.nextCaseFileNumber(). Inserts use
 *   ON DUPLICATE KEY UPDATE with GREATEST(), so an existing counter is never
 *   moved backwards and a re-run cannot decrease a value. Gaps left by
 *   committed-but-unused reservations are preserved: only keys derived from
 *   existing rows are touched, and even those only via GREATEST().
 *
 * H1 - Read-only preflight before ANY seed:
 *   duplicate (numbering_year, sequence_no) in `cases` and duplicate
 *   (case_id, sequence_no) in `case_files` abort the migration with the exact
 *   affected IDs. Historical rows are never altered or renumbered.
 *
 * H2 - Legacy Case File number compatibility (non-destructive):
 *   `case_files.file_reference` is retained and is NOT dropped. The Step 10
 *   backfill copied official legacy references verbatim into `file_number`;
 *   those values are intentionally not regenerated or silently overwritten
 *   here. New Case Files continue to receive the server-generated canonical
 *   value in both `file_number` and `file_reference`. Invalid or colliding
 *   legacy/canonical values are reported as warnings only.
 *
 *   No new unique index is added on `file_number`: legacy references are not
 *   guaranteed to follow the canonical GDCMS pattern, so enforcing uniqueness
 *   would require renumbering historical rows or failing the deployment. The
 *   existing `uq_case_files_file_reference` index (created in Step 9) is left
 *   untouched. Adding a canonical unique constraint needs a design decision
 *   and a separate, explicitly approved migration.
 *
 * All probes are guarded with information_schema checks so this forward
 * migration is safe on partially deployed databases. `down()` is intentionally
 * a no-op: rewinding or deleting counters would violate the no-reuse rule.
 */
export class NumberingCounterInitialization1795430000000 implements MigrationInterface {
  name = 'NumberingCounterInitialization1795430000000';

  /** Kept in sync with the scope literals in NumberingService. */
  private readonly caseScope = 'case';
  private readonly caseFileScope = 'case_file';
  /** Global Case numbering scope, as used by NumberingService. */
  private readonly globalCaseOwnerId = 0;

  public async up(queryRunner: QueryRunner): Promise<void> {
    const countersReady =
      (await this.hasTable(queryRunner, 'numbering_counters')) &&
      (await this.hasColumns(queryRunner, 'numbering_counters', [
        'scope',
        'year',
        'owner_id',
        'next_value',
      ]));

    if (!countersReady) {
      console.warn(
        '[B1] numbering_counters is not available; skipping counter initialization.',
      );
      return;
    }

    const casesReady =
      (await this.hasTable(queryRunner, 'cases')) &&
      (await this.hasColumns(queryRunner, 'cases', [
        'id',
        'numbering_year',
        'sequence_no',
      ]));
    const caseFilesReady =
      (await this.hasTable(queryRunner, 'case_files')) &&
      (await this.hasColumns(queryRunner, 'case_files', [
        'id',
        'case_id',
        'sequence_no',
        'file_number',
        'file_reference',
      ]));

    // H1: fail fast, before any seed write, when historical numbering keys are
    // already duplicated. Exact IDs are included in the error for operators.
    if (casesReady) {
      const duplicates = await queryRunner.query(
        `/* H1:cases-duplicates */
         SELECT DISTINCT c.\`id\`, c.\`numbering_year\`, c.\`sequence_no\`
         FROM \`cases\` c
         INNER JOIN \`cases\` other
           ON other.\`numbering_year\` = c.\`numbering_year\`
          AND other.\`sequence_no\` = c.\`sequence_no\`
          AND other.\`id\` <> c.\`id\`
         ORDER BY c.\`id\``,
      );

      if (duplicates.length > 0) {
        const ids = duplicates
          .map(
            (row: any) =>
              `id=${row.id} (numbering_year=${row.numbering_year}, sequence_no=${row.sequence_no})`,
          )
          .join('; ');
        throw new Error(
          `Numbering preflight failed: duplicate (numbering_year, sequence_no) in \`cases\`. Affected IDs: ${ids}. Historical rows were not altered; resolve the conflicts before re-running this migration.`,
        );
      }
    }

    if (caseFilesReady) {
      const duplicates = await queryRunner.query(
        `/* H1:case-files-duplicates */
         SELECT DISTINCT cf.\`id\`, cf.\`case_id\`, cf.\`sequence_no\`
         FROM \`case_files\` cf
         INNER JOIN \`case_files\` other
           ON other.\`case_id\` = cf.\`case_id\`
          AND other.\`sequence_no\` = cf.\`sequence_no\`
          AND other.\`id\` <> cf.\`id\`
         ORDER BY cf.\`id\``,
      );

      if (duplicates.length > 0) {
        const ids = duplicates
          .map(
            (row: any) =>
              `id=${row.id} (case_id=${row.case_id}, sequence_no=${row.sequence_no})`,
          )
          .join('; ');
        throw new Error(
          `Numbering preflight failed: duplicate (case_id, sequence_no) in \`case_files\`. Affected IDs: ${ids}. Historical rows were not altered; resolve the conflicts before re-running this migration.`,
        );
      }
    }

    // H2: advisory-only audit of legacy/canonical Case File numbers. Nothing
    // is rewritten here; see the migration header for backward compatibility.
    if (caseFilesReady) {
      await this.reportLegacyFileNumberFindings(queryRunner);
    }

    // B1: case counters are global for the UTC numbering year.
    if (casesReady) {
      const caseRows = await queryRunner.query(
        `/* B1:case-max */
         SELECT \`numbering_year\` AS \`year\`, MAX(\`sequence_no\`) AS \`max_sequence\`
         FROM \`cases\`
         WHERE \`numbering_year\` IS NOT NULL AND \`sequence_no\` IS NOT NULL
         GROUP BY \`numbering_year\``,
      );

      for (const row of caseRows) {
        await this.seedCounter(
          queryRunner,
          this.caseScope,
          row.year,
          this.globalCaseOwnerId,
          row.max_sequence,
        );
      }
    }

    // B1: case-file counters are per parent Case sequence so that file numbers
    // continue where the historical per-case sequence left off.
    if (casesReady && caseFilesReady) {
      const caseFileRows = await queryRunner.query(
        `/* B1:case-file-max */
         SELECT c.\`numbering_year\` AS \`year\`, c.\`sequence_no\` AS \`owner_id\`,
                MAX(cf.\`sequence_no\`) AS \`max_sequence\`
         FROM \`case_files\` cf
         INNER JOIN \`cases\` c ON c.\`id\` = cf.\`case_id\`
         WHERE c.\`numbering_year\` IS NOT NULL
           AND c.\`sequence_no\` IS NOT NULL
           AND cf.\`sequence_no\` IS NOT NULL
         GROUP BY c.\`numbering_year\`, c.\`sequence_no\``,
      );

      for (const row of caseFileRows) {
        await this.seedCounter(
          queryRunner,
          this.caseFileScope,
          row.year,
          row.owner_id,
          row.max_sequence,
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Intentionally irreversible. Deleting or rewinding counters would allow
    // previously issued numbers to be reused, so there is no application-safe
    // rollback for this initialization.
    void queryRunner;
  }

  private async seedCounter(
    queryRunner: QueryRunner,
    scope: string,
    year: number,
    ownerId: number,
    maxSequence: number,
  ): Promise<void> {
    const max = Number(maxSequence);
    if (!Number.isFinite(max) || max < 0) {
      return;
    }

    // GREATEST keeps a counter that raced ahead of the backfilled rows (for
    // example, a reserved-but-unused sequence) exactly where it is. Re-running
    // this migration therefore cannot decrease any next_value.
    await queryRunner.query(
      `/* B1:seed-counter */
       INSERT INTO \`numbering_counters\`
         (\`scope\`, \`year\`, \`owner_id\`, \`next_value\`)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         \`next_value\` = GREATEST(\`next_value\`, VALUES(\`next_value\`))`,
      [scope, Number(year), Number(ownerId), max + 1],
    );
  }

  private async reportLegacyFileNumberFindings(
    queryRunner: QueryRunner,
  ): Promise<void> {
    const invalidCountRows = await queryRunner.query(
      `/* H2:canonical-invalid-count */
       SELECT COUNT(*) AS \`count\`
       FROM \`case_files\`
       WHERE \`file_number\` IS NULL
          OR \`file_number\` = ''
          OR \`file_number\` NOT REGEXP '^GDCMS/[0-9]{4}/[0-9]{6}/[0-9]{2}$'
          OR \`file_reference\` IS NULL
          OR \`file_reference\` = ''
          OR \`file_reference\` NOT REGEXP '^GDCMS/[0-9]{4}/[0-9]{6}/[0-9]{2}$'
          OR \`file_number\` <> \`file_reference\``,
    );
    const invalidCount = Number(invalidCountRows[0]?.count ?? 0);

    if (invalidCount > 0) {
      const sample = await queryRunner.query(
        `/* H2:canonical-invalid-ids */
         SELECT \`id\` FROM \`case_files\`
         WHERE \`file_number\` IS NULL
            OR \`file_number\` = ''
            OR \`file_number\` NOT REGEXP '^GDCMS/[0-9]{4}/[0-9]{6}/[0-9]{2}$'
            OR \`file_reference\` IS NULL
            OR \`file_reference\` = ''
            OR \`file_reference\` NOT REGEXP '^GDCMS/[0-9]{4}/[0-9]{6}/[0-9]{2}$'
            OR \`file_number\` <> \`file_reference\`
         ORDER BY \`id\` LIMIT 20`,
      );
      console.warn(
        `[H2][non-destructive] ${invalidCount} case_files row(s) hold legacy/non-canonical file_number or file_reference values. Sample IDs: ${sample
          .map((row: any) => row.id)
          .join(
            ', ',
          )}. Values are preserved verbatim; no regeneration and no new unique index.`,
      );
    }

    const fileNumberCollisions = await queryRunner.query(
      `/* H2:canonical-file-number-collisions */
       SELECT \`file_number\` AS \`value\`, COUNT(*) AS \`count\`,
              GROUP_CONCAT(\`id\` ORDER BY \`id\`) AS \`ids\`
       FROM \`case_files\`
       GROUP BY \`file_number\`
       HAVING COUNT(*) > 1
       ORDER BY \`count\` DESC
       LIMIT 20`,
    );
    if (fileNumberCollisions.length > 0) {
      console.warn(
        `[H2][non-destructive] Colliding file_number values found: ${this.formatCollisions(
          fileNumberCollisions,
        )}. Historical values are unchanged; no unique index was added.`,
      );
    }

    const fileReferenceCollisions = await queryRunner.query(
      `/* H2:canonical-file-reference-collisions */
       SELECT \`file_reference\` AS \`value\`, COUNT(*) AS \`count\`,
              GROUP_CONCAT(\`id\` ORDER BY \`id\`) AS \`ids\`
       FROM \`case_files\`
       GROUP BY \`file_reference\`
       HAVING COUNT(*) > 1
       ORDER BY \`count\` DESC
       LIMIT 20`,
    );
    if (fileReferenceCollisions.length > 0) {
      console.warn(
        `[H2][non-destructive] Colliding legacy file_reference values found: ${this.formatCollisions(
          fileReferenceCollisions,
        )}. file_reference is retained; no values were regenerated and no index was altered.`,
      );
    }
  }

  private formatCollisions(rows: any[]): string {
    return rows
      .map((row) => `value=${row.value} (ids=${row.ids}, count=${row.count})`)
      .join('; ');
  }

  private async hasTable(
    queryRunner: QueryRunner,
    tableName: string,
  ): Promise<boolean> {
    const rows = await queryRunner.query(
      `/* guard:table */
       SELECT COUNT(*) AS \`count\`
       FROM \`information_schema\`.\`TABLES\`
       WHERE \`TABLE_SCHEMA\` = DATABASE() AND \`TABLE_NAME\` = ?`,
      [tableName],
    );
    return Number(rows[0]?.count) > 0;
  }

  private async hasColumns(
    queryRunner: QueryRunner,
    tableName: string,
    columns: string[],
  ): Promise<boolean> {
    const placeholders = columns.map(() => '?').join(', ');
    const rows = await queryRunner.query(
      `/* guard:columns */
       SELECT COUNT(DISTINCT \`COLUMN_NAME\`) AS \`count\`
       FROM \`information_schema\`.\`COLUMNS\`
       WHERE \`TABLE_SCHEMA\` = DATABASE()
         AND \`TABLE_NAME\` = ?
         AND \`COLUMN_NAME\` IN (${placeholders})`,
      [tableName, ...columns],
    );
    return Number(rows[0]?.count) === columns.length;
  }
}
