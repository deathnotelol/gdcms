import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * B2: replace the unsafe (and potentially over-long) unique index on the full
 * utf8mb4 `storage_key` with a unique index on a fixed-length SHA-256 digest.
 *
 * The original key column is preserved in full. The forward path is safe for
 * an already-deployed table: add a nullable column, backfill it, validate the
 * backfill, and only then add NOT NULL plus the unique index.
 */
export class StorageKeyHashAndImmutability1795430000100 implements MigrationInterface {
  name = 'StorageKeyHashAndImmutability1795430000100';

  private readonly table = 'document_versions';
  private readonly hashIndex = 'uq_document_versions_storage_key_sha256';
  private readonly legacyIndex = 'uq_document_versions_storage_key';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Additive column change; existing rows and file references are intact.
    await queryRunner.query(
      `ALTER TABLE \`${this.table}\` ADD \`storage_key_sha256\` char(64) NULL`,
    );

    // 2. Backfill using the same lowercase UTF-8 SHA-256 digest as Node's
    //    crypto.createHash('sha256').update(key, 'utf8').digest('hex').
    await queryRunner.query(
      `UPDATE \`${this.table}\` SET \`storage_key_sha256\` = SHA2(\`storage_key\`, 256) WHERE \`storage_key_sha256\` IS NULL`,
    );

    // 3. Validate the backfill before applying any constraint.
    const invalidRows = await queryRunner.query(
      `SELECT COUNT(*) AS \`count\` FROM \`${this.table}\` WHERE \`storage_key_sha256\` IS NULL OR \`storage_key_sha256\` NOT REGEXP '^[0-9a-f]{64}$'`,
    );
    if (Number(invalidRows?.[0]?.count) !== 0) {
      throw new Error(
        'Cannot apply storage_key hash: backfill produced missing or malformed digests.',
      );
    }

    // A repeated digest means either duplicate original keys or a real SHA-256
    // collision. In both cases we fail with ids only; no key material is
    // exposed and no source row is modified.
    const repeatedHashes = await queryRunner.query(
      `SELECT \`storage_key_sha256\`, COUNT(*) AS \`row_count\`, COUNT(DISTINCT \`storage_key\`) AS \`key_count\`, MIN(\`id\`) AS \`first_id\`, MAX(\`id\`) AS \`last_id\` FROM \`${this.table}\` GROUP BY \`storage_key_sha256\` HAVING \`row_count\` > 1`,
    );
    if (repeatedHashes.length > 0) {
      const conflict = repeatedHashes[0];
      const isCollision = Number(conflict.key_count) > 1;
      throw new Error(
        isCollision
          ? `Cannot apply storage_key hash: SHA-256 collision detected for version ids ${conflict.first_id} and ${conflict.last_id}.`
          : `Cannot apply storage_key hash: duplicate storage_key values detected for version ids ${conflict.first_id} and ${conflict.last_id}.`,
      );
    }

    // 4. Only now make the column required and enforce uniqueness.
    await queryRunner.query(
      `ALTER TABLE \`${this.table}\` CHANGE \`storage_key_sha256\` \`storage_key_sha256\` char(64) NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX \`${this.hashIndex}\` ON \`${this.table}\` (\`storage_key_sha256\`)`,
    );

    // The full-key index is redundant once the digest is unique. Remove it
    // last so a failed migration can never leave uniqueness unenforced.
    if (await this.indexExists(queryRunner, this.legacyIndex)) {
      await queryRunner.query(
        `DROP INDEX \`${this.legacyIndex}\` ON \`${this.table}\``,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Forward-only by design: reintroducing the full utf8mb4 unique index would
    // restore the original key-length risk, and dropping the digest column
    // while service code depends on it would break version writes. Recovery
    // from a failed deployment must use a reviewed forward correction.
    void queryRunner;
  }

  private async indexExists(
    queryRunner: QueryRunner,
    indexName: string,
  ): Promise<boolean> {
    const rows = await queryRunner.query(
      `SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?`,
      [this.table, indexName],
    );

    return Array.isArray(rows) && rows.length > 0;
  }
}
