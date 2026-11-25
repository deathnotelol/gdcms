import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * B4 — append-only security event storage.
 *
 * Existing identity tables (`security_events`, `security_event_rules`) stay
 * immutable via B3 triggers. Repeated sightings, status/resolution changes,
 * rule configuration versions and rule triggers are stored as new rows in the
 * tables created here. Effective values are computed on read; no UPDATE path
 * is required.
 *
 * All operations are forward-safe: tables, indexes, constraints, triggers and
 * the version-1 seed are guarded so a partially applied migration can be
 * re-run without duplicating objects or data.
 */
export class SecurityEventAppendOnly1795430000300 implements MigrationInterface {
  name = 'SecurityEventAppendOnly1795430000300';

  private readonly eventTypes =
    "'authentication_failure', 'authorization_denied', 'sensitive_access', 'classification_violation', 'audit_tampering', 'audit_export', 'configuration_change', 'rule_triggered', 'critical_audit_failure', 'other'";
  private readonly severities = "'low', 'medium', 'high', 'critical'";
  private readonly statuses =
    "'open', 'investigating', 'resolved', 'dismissed'";
  private readonly ruleActions = "'log', 'flag', 'block'";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`security_event_occurrences\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`event_id\` int NOT NULL,
        \`occurred_at\` datetime(6) NOT NULL,
        \`reason\` varchar(500) NULL,
        \`description\` text NULL,
        \`details\` json NULL,
        \`ip_address\` varchar(45) NULL,
        \`user_agent\` varchar(500) NULL,
        \`source\` varchar(40) NOT NULL DEFAULT 'initial',
        \`recorded_by\` int NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`security_event_status_history\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`event_id\` int NOT NULL,
        \`from_status\` enum (${this.statuses}) NULL,
        \`to_status\` enum (${this.statuses}) NOT NULL,
        \`actor_user_id\` int NULL,
        \`actor_role\` varchar(50) NULL,
        \`reason\` varchar(500) NOT NULL,
        \`notes\` text NULL,
        \`change_type\` varchar(30) NOT NULL DEFAULT 'status',
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`security_event_rule_versions\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`rule_id\` int NOT NULL,
        \`version\` int NOT NULL,
        \`previous_version_id\` int NULL,
        \`name\` varchar(200) NOT NULL,
        \`description\` text NULL,
        \`event_type\` enum (${this.eventTypes}) NOT NULL,
        \`severity\` enum (${this.severities}) NOT NULL,
        \`action\` enum (${this.ruleActions}) NOT NULL,
        \`threshold_count\` int NOT NULL,
        \`window_minutes\` int NOT NULL,
        \`is_active\` tinyint NOT NULL,
        \`conditions\` json NULL,
        \`change_reason\` varchar(500) NOT NULL,
        \`created_by\` int NOT NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`security_event_rule_triggers\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`rule_id\` int NOT NULL,
        \`rule_version_id\` int NULL,
        \`security_event_id\` int NULL,
        \`matched_count\` int NOT NULL DEFAULT 0,
        \`actor_user_id\` int NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB
    `);

    // Indexes
    await this.createIndexIfMissing(
      queryRunner,
      'security_event_occurrences',
      'idx_security_event_occurrences_event_occurred',
      '`event_id`, `occurred_at`',
    );
    await this.createIndexIfMissing(
      queryRunner,
      'security_event_occurrences',
      'idx_security_event_occurrences_occurred_at',
      '`occurred_at`',
    );
    await this.createIndexIfMissing(
      queryRunner,
      'security_event_occurrences',
      'idx_security_event_occurrences_recorded_by',
      '`recorded_by`',
    );

    await this.createIndexIfMissing(
      queryRunner,
      'security_event_status_history',
      'idx_security_event_status_history_event_created',
      '`event_id`, `created_at`',
    );
    await this.createIndexIfMissing(
      queryRunner,
      'security_event_status_history',
      'idx_security_event_status_history_to_status',
      '`to_status`',
    );
    await this.createIndexIfMissing(
      queryRunner,
      'security_event_status_history',
      'idx_security_event_status_history_actor',
      '`actor_user_id`',
    );

    await this.createIndexIfMissing(
      queryRunner,
      'security_event_rule_versions',
      'uq_security_event_rule_versions_rule_version',
      '`rule_id`, `version`',
      true,
    );
    await this.createIndexIfMissing(
      queryRunner,
      'security_event_rule_versions',
      'idx_security_event_rule_versions_rule_active',
      '`rule_id`, `is_active`',
    );
    await this.createIndexIfMissing(
      queryRunner,
      'security_event_rule_versions',
      'idx_security_event_rule_versions_type_active',
      '`event_type`, `is_active`',
    );
    await this.createIndexIfMissing(
      queryRunner,
      'security_event_rule_versions',
      'idx_security_event_rule_versions_previous',
      '`previous_version_id`',
    );
    await this.createIndexIfMissing(
      queryRunner,
      'security_event_rule_versions',
      'idx_security_event_rule_versions_created_at',
      '`created_at`',
    );

    await this.createIndexIfMissing(
      queryRunner,
      'security_event_rule_triggers',
      'idx_security_event_rule_triggers_rule_created',
      '`rule_id`, `created_at`',
    );
    await this.createIndexIfMissing(
      queryRunner,
      'security_event_rule_triggers',
      'idx_security_event_rule_triggers_version',
      '`rule_version_id`',
    );
    await this.createIndexIfMissing(
      queryRunner,
      'security_event_rule_triggers',
      'idx_security_event_rule_triggers_event',
      '`security_event_id`',
    );
    await this.createIndexIfMissing(
      queryRunner,
      'security_event_rule_triggers',
      'idx_security_event_rule_triggers_actor',
      '`actor_user_id`',
    );

    // Foreign keys
    await this.addForeignKeyIfMissing(
      queryRunner,
      'security_event_occurrences',
      'FK_security_event_occurrences_event',
      '`event_id`',
      'security_events',
      '`id`',
    );
    await this.addForeignKeyIfMissing(
      queryRunner,
      'security_event_occurrences',
      'FK_security_event_occurrences_recorder',
      '`recorded_by`',
      'users',
      '`id`',
    );

    await this.addForeignKeyIfMissing(
      queryRunner,
      'security_event_status_history',
      'FK_security_event_status_history_event',
      '`event_id`',
      'security_events',
      '`id`',
    );
    await this.addForeignKeyIfMissing(
      queryRunner,
      'security_event_status_history',
      'FK_security_event_status_history_actor',
      '`actor_user_id`',
      'users',
      '`id`',
    );

    await this.addForeignKeyIfMissing(
      queryRunner,
      'security_event_rule_versions',
      'FK_security_event_rule_versions_rule',
      '`rule_id`',
      'security_event_rules',
      '`id`',
    );
    await this.addForeignKeyIfMissing(
      queryRunner,
      'security_event_rule_versions',
      'FK_security_event_rule_versions_previous',
      '`previous_version_id`',
      'security_event_rule_versions',
      '`id`',
    );
    await this.addForeignKeyIfMissing(
      queryRunner,
      'security_event_rule_versions',
      'FK_security_event_rule_versions_creator',
      '`created_by`',
      'users',
      '`id`',
    );

    await this.addForeignKeyIfMissing(
      queryRunner,
      'security_event_rule_triggers',
      'FK_security_event_rule_triggers_rule',
      '`rule_id`',
      'security_event_rules',
      '`id`',
    );
    await this.addForeignKeyIfMissing(
      queryRunner,
      'security_event_rule_triggers',
      'FK_security_event_rule_triggers_version',
      '`rule_version_id`',
      'security_event_rule_versions',
      '`id`',
    );
    await this.addForeignKeyIfMissing(
      queryRunner,
      'security_event_rule_triggers',
      'FK_security_event_rule_triggers_event',
      '`security_event_id`',
      'security_events',
      '`id`',
    );
    await this.addForeignKeyIfMissing(
      queryRunner,
      'security_event_rule_triggers',
      'FK_security_event_rule_triggers_actor',
      '`actor_user_id`',
      'users',
      '`id`',
    );

    // Seed version 1 from rules that predate versioning. Existing version rows
    // are never overwritten, so re-runs are safe.
    await queryRunner.query(`
      INSERT INTO \`security_event_rule_versions\` (
        \`rule_id\`,
        \`version\`,
        \`previous_version_id\`,
        \`name\`,
        \`description\`,
        \`event_type\`,
        \`severity\`,
        \`action\`,
        \`threshold_count\`,
        \`window_minutes\`,
        \`is_active\`,
        \`conditions\`,
        \`change_reason\`,
        \`created_by\`,
        \`created_at\`
      )
      SELECT
        rule.id,
        1,
        NULL,
        rule.name,
        rule.description,
        rule.event_type,
        rule.severity,
        rule.action,
        rule.threshold_count,
        rule.window_minutes,
        rule.is_active,
        rule.conditions,
        'Initial version seeded from existing security_event_rules row.',
        rule.created_by,
        COALESCE(rule.created_at, CURRENT_TIMESTAMP(6))
      FROM \`security_event_rules\` rule
      WHERE NOT EXISTS (
        SELECT 1
        FROM \`security_event_rule_versions\` version
        WHERE version.rule_id = rule.id
      )
    `);

    // Application hooks protect these rows; database triggers make the
    // guarantee authoritative even for raw SQL and QueryBuilder writes.
    for (const table of [
      'security_event_occurrences',
      'security_event_status_history',
      'security_event_rule_versions',
      'security_event_rule_triggers',
    ]) {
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
    for (const table of [
      'security_event_occurrences',
      'security_event_status_history',
      'security_event_rule_versions',
      'security_event_rule_triggers',
    ]) {
      await queryRunner.query(
        `DROP TRIGGER IF EXISTS \`trg_${table}_no_update\``,
      );
      await queryRunner.query(
        `DROP TRIGGER IF EXISTS \`trg_${table}_no_delete\``,
      );
    }

    const foreignKeys: Array<[string, string]> = [
      ['security_event_occurrences', 'FK_security_event_occurrences_event'],
      ['security_event_occurrences', 'FK_security_event_occurrences_recorder'],
      [
        'security_event_status_history',
        'FK_security_event_status_history_event',
      ],
      [
        'security_event_status_history',
        'FK_security_event_status_history_actor',
      ],
      ['security_event_rule_versions', 'FK_security_event_rule_versions_rule'],
      [
        'security_event_rule_versions',
        'FK_security_event_rule_versions_previous',
      ],
      [
        'security_event_rule_versions',
        'FK_security_event_rule_versions_creator',
      ],
      ['security_event_rule_triggers', 'FK_security_event_rule_triggers_rule'],
      [
        'security_event_rule_triggers',
        'FK_security_event_rule_triggers_version',
      ],
      ['security_event_rule_triggers', 'FK_security_event_rule_triggers_event'],
      ['security_event_rule_triggers', 'FK_security_event_rule_triggers_actor'],
    ];
    for (const [table, name] of foreignKeys) {
      await this.dropForeignKeyIfMissing(queryRunner, table, name);
    }

    await queryRunner.query(
      'DROP TABLE IF EXISTS `security_event_rule_triggers`',
    );
    await queryRunner.query(
      'DROP TABLE IF EXISTS `security_event_status_history`',
    );
    await queryRunner.query(
      'DROP TABLE IF EXISTS `security_event_occurrences`',
    );
    await queryRunner.query(
      'DROP TABLE IF EXISTS `security_event_rule_versions`',
    );
  }

  private async createIndexIfMissing(
    queryRunner: QueryRunner,
    table: string,
    indexName: string,
    columns: string,
    unique = false,
  ): Promise<void> {
    const rows = await queryRunner.query(
      `SELECT COUNT(*) AS existing
       FROM information_schema.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = ?
         AND INDEX_NAME = ?`,
      [table, indexName],
    );
    if (Number(rows?.[0]?.existing ?? 0) > 0) {
      return;
    }

    await queryRunner.query(
      `CREATE ${unique ? 'UNIQUE ' : ''}INDEX \`${indexName}\`
       ON \`${table}\` (${columns})`,
    );
  }

  private async addForeignKeyIfMissing(
    queryRunner: QueryRunner,
    table: string,
    name: string,
    columns: string,
    referencedTable: string,
    referencedColumns: string,
  ): Promise<void> {
    const rows = await queryRunner.query(
      `SELECT COUNT(*) AS existing
       FROM information_schema.TABLE_CONSTRAINTS
       WHERE CONSTRAINT_SCHEMA = DATABASE()
         AND TABLE_NAME = ?
         AND CONSTRAINT_NAME = ?
         AND CONSTRAINT_TYPE = 'FOREIGN KEY'`,
      [table, name],
    );
    if (Number(rows?.[0]?.existing ?? 0) > 0) {
      return;
    }

    await queryRunner.query(`
      ALTER TABLE \`${table}\`
      ADD CONSTRAINT \`${name}\`
      FOREIGN KEY (${columns})
      REFERENCES \`${referencedTable}\` (${referencedColumns})
      ON DELETE RESTRICT ON UPDATE NO ACTION
    `);
  }

  private async dropForeignKeyIfMissing(
    queryRunner: QueryRunner,
    table: string,
    name: string,
  ): Promise<void> {
    const rows = await queryRunner.query(
      `SELECT COUNT(*) AS existing
       FROM information_schema.TABLE_CONSTRAINTS
       WHERE CONSTRAINT_SCHEMA = DATABASE()
         AND TABLE_NAME = ?
         AND CONSTRAINT_NAME = ?
         AND CONSTRAINT_TYPE = 'FOREIGN KEY'`,
      [table, name],
    );
    if (Number(rows?.[0]?.existing ?? 0) === 0) {
      return;
    }

    await queryRunner.query(
      `ALTER TABLE \`${table}\` DROP FOREIGN KEY \`${name}\``,
    );
  }
}
