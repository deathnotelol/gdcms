import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Step 10 domain alignment.
 *
 * This migration is intentionally hand-reviewed and limited to additive Step 10
 * schema changes. It does not drop or rebuild unrelated historical tables
 * (users, departments, roles, audit logs, document versions, or submissions).
 */
export class Step10DomainAlignment1795428411155 implements MigrationInterface {
  name = 'Step10DomainAlignment1795428411155';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // -----------------------------------------------------------------------
    // New reference, counter, and append-only history tables
    // -----------------------------------------------------------------------
    await queryRunner.query(
      `CREATE TABLE \`case_types\` (\`id\` int NOT NULL AUTO_INCREMENT, \`department_id\` int NOT NULL, \`code\` varchar(50) NOT NULL, \`name\` varchar(150) NOT NULL, \`description\` text NULL, \`is_active\` tinyint NOT NULL DEFAULT 1, \`created_by\` int NOT NULL, \`updated_by\` int NOT NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), INDEX \`idx_case_types_department_active\` (\`department_id\`, \`is_active\`), UNIQUE INDEX \`uq_case_types_department_code\` (\`department_id\`, \`code\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`numbering_counters\` (\`id\` int NOT NULL AUTO_INCREMENT, \`scope\` varchar(100) NOT NULL, \`year\` int NOT NULL, \`owner_id\` int NOT NULL DEFAULT '0', \`next_value\` int NOT NULL DEFAULT '1', \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), UNIQUE INDEX \`uq_numbering_counters_scope_year_owner\` (\`scope\`, \`year\`, \`owner_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`case_due_date_histories\` (\`id\` int NOT NULL AUTO_INCREMENT, \`case_id\` int NOT NULL, \`old_due_date\` datetime(6) NULL, \`new_due_date\` datetime(6) NULL, \`changed_by\` int NOT NULL, \`changed_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`reason\` varchar(500) NULL, \`notes\` varchar(2000) NULL, INDEX \`idx_case_due_date_histories_case\` (\`case_id\`), INDEX \`idx_case_due_date_histories_case_changed\` (\`case_id\`, \`changed_at\`), INDEX \`idx_case_due_date_histories_actor\` (\`changed_by\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`case_file_due_date_histories\` (\`id\` int NOT NULL AUTO_INCREMENT, \`case_file_id\` int NOT NULL, \`old_due_date\` datetime(6) NULL, \`new_due_date\` datetime(6) NULL, \`changed_by\` int NOT NULL, \`changed_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`reason\` varchar(500) NULL, \`notes\` varchar(2000) NULL, INDEX \`idx_case_file_due_date_histories_file\` (\`case_file_id\`), INDEX \`idx_case_file_due_date_histories_file_changed\` (\`case_file_id\`, \`changed_at\`), INDEX \`idx_case_file_due_date_histories_actor\` (\`changed_by\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );

    // -----------------------------------------------------------------------
    // Case and Case File contract fields
    // -----------------------------------------------------------------------
    await queryRunner.query(
      `ALTER TABLE \`cases\` ADD \`numbering_year\` int NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`cases\` ADD \`sequence_no\` int NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`cases\` ADD \`case_type_id\` int NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`cases\` ADD \`classification\` enum ('unclassified', 'public', 'internal', 'restricted', 'confidential', 'secret', 'top_secret') NOT NULL DEFAULT 'internal'`,
    );
    await queryRunner.query(
      `ALTER TABLE \`cases\` ADD \`due_date_notes\` varchar(2000) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_files\` ADD \`sequence_no\` int NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_files\` ADD \`file_number\` varchar(100) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_files\` ADD \`due_date\` datetime(6) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_files\` ADD \`due_date_notes\` varchar(2000) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_files\` ADD \`classification\` enum ('unclassified', 'public', 'internal', 'restricted', 'confidential', 'secret', 'top_secret') NOT NULL DEFAULT 'internal'`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_files\` CHANGE \`status\` \`status\` enum ('active', 'draft', 'in_progress', 'pending', 'pending_external', 'completed', 'closed', 'reopened', 'archived') NOT NULL DEFAULT 'draft'`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_file_status_histories\` CHANGE \`from_status\` \`from_status\` enum ('active', 'draft', 'in_progress', 'pending', 'pending_external', 'completed', 'closed', 'reopened', 'archived') NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_file_status_histories\` CHANGE \`to_status\` \`to_status\` enum ('active', 'draft', 'in_progress', 'pending', 'pending_external', 'completed', 'closed', 'reopened', 'archived') NOT NULL`,
    );

    // -----------------------------------------------------------------------
    // Document OCR metadata (additive only)
    // -----------------------------------------------------------------------
    await queryRunner.query(
      `ALTER TABLE \`document_versions\` ADD \`ocr_status\` enum ('not_required', 'pending', 'processing', 'completed', 'failed') NOT NULL DEFAULT 'not_required'`,
    );
    await queryRunner.query(
      `ALTER TABLE \`document_versions\` ADD \`ocr_extracted_text\` text NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`document_versions\` ADD \`ocr_completed_at\` datetime(6) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`document_versions\` ADD \`ocr_error\` text NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`document_versions\` ADD \`is_source_of_truth\` tinyint NOT NULL DEFAULT 1`,
    );

    // -----------------------------------------------------------------------
    // Immutable Submission resubmission lineage
    // -----------------------------------------------------------------------
    await queryRunner.query(
      `ALTER TABLE \`submissions\` ADD \`parent_submission_id\` int NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` ADD \`supersedes_submission_id\` int NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` ADD \`sequence_no\` int NOT NULL DEFAULT '1'`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` ADD \`version_number\` int NOT NULL DEFAULT '1'`,
    );

    // -----------------------------------------------------------------------
    // Backfill legacy rows without changing their historical values
    // -----------------------------------------------------------------------
    await queryRunner.query(`INSERT INTO \`case_types\` (\`department_id\`, \`code\`, \`name\`, \`description\`, \`is_active\`, \`created_by\`, \`updated_by\`, \`created_at\`, \`updated_at\`)
SELECT DISTINCT c.\`department_id\`, 'GENERAL', 'General Case', 'Default case type migrated from existing Cases.', 1, u.\`id\`, u.\`id\`, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)
FROM \`cases\` c
CROSS JOIN (SELECT MIN(\`id\`) AS \`id\` FROM \`users\`) u
WHERE u.\`id\` IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM \`case_types\` ct
    WHERE ct.\`department_id\` = c.\`department_id\` AND ct.\`code\` = 'GENERAL'
  )`);
    await queryRunner.query(`UPDATE \`cases\` c
JOIN \`case_types\` ct ON ct.\`department_id\` = c.\`department_id\` AND ct.\`code\` = 'GENERAL'
SET c.\`case_type_id\` = ct.\`id\`
WHERE c.\`case_type_id\` IS NULL`);
    await queryRunner.query(`UPDATE \`cases\`
SET \`numbering_year\` = COALESCE(NULLIF(CAST(SUBSTRING_INDEX(SUBSTRING_INDEX(\`case_number\`, '/', 3), '/', -1) AS UNSIGNED), 0), YEAR(UTC_TIMESTAMP())),
    \`sequence_no\` = COALESCE(NULLIF(CAST(SUBSTRING_INDEX(\`case_number\`, '/', -1) AS UNSIGNED), 0), \`id\`)
WHERE \`numbering_year\` IS NULL OR \`sequence_no\` IS NULL`);
    await queryRunner.query(`UPDATE \`case_files\` cf
LEFT JOIN \`cases\` c ON c.\`id\` = cf.\`case_id\`
SET cf.\`sequence_no\` = COALESCE(NULLIF(CAST(SUBSTRING_INDEX(cf.\`file_reference\`, '/', -1) AS UNSIGNED), 0), cf.\`id\`),
    cf.\`file_number\` = COALESCE(NULLIF(cf.\`file_reference\`, ''), CONCAT(
      'GDCMS/',
      COALESCE(c.\`numbering_year\`, YEAR(UTC_TIMESTAMP())), '/',
      LPAD(COALESCE(c.\`sequence_no\`, cf.\`case_id\`), 6, '0'), '/',
      LPAD(COALESCE(NULLIF(CAST(SUBSTRING_INDEX(cf.\`file_reference\`, '/', -1) AS UNSIGNED), 0), cf.\`id\`), 2, '0')
    ))
WHERE cf.\`sequence_no\` IS NULL OR cf.\`file_number\` IS NULL OR cf.\`file_number\` = ''`);
    await queryRunner.query(
      `UPDATE \`submissions\` SET \`parent_submission_id\` = \`id\` WHERE \`parent_submission_id\` IS NULL`,
    );

    await queryRunner.query(
      `ALTER TABLE \`cases\` CHANGE \`numbering_year\` \`numbering_year\` int NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`cases\` CHANGE \`sequence_no\` \`sequence_no\` int NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_files\` CHANGE \`sequence_no\` \`sequence_no\` int NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_files\` CHANGE \`file_number\` \`file_number\` varchar(100) NOT NULL`,
    );

    // -----------------------------------------------------------------------
    // Indexes and explicit relational constraints
    // -----------------------------------------------------------------------
    await queryRunner.query(
      `CREATE INDEX \`idx_cases_case_type\` ON \`cases\` (\`case_type_id\`)`,
    );
    await queryRunner.query(
      `CREATE INDEX \`idx_cases_classification\` ON \`cases\` (\`classification\`)`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX \`uq_cases_numbering\` ON \`cases\` (\`numbering_year\`, \`sequence_no\`)`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX \`uq_case_files_numbering\` ON \`case_files\` (\`case_id\`, \`sequence_no\`)`,
    );
    await queryRunner.query(
      `CREATE INDEX \`idx_case_files_classification\` ON \`case_files\` (\`classification\`)`,
    );
    await queryRunner.query(
      `CREATE INDEX \`idx_case_files_due_date\` ON \`case_files\` (\`due_date\`)`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX \`uq_submissions_lineage_version\` ON \`submissions\` (\`parent_submission_id\`, \`version_number\`)`,
    );
    await queryRunner.query(
      `CREATE INDEX \`idx_submissions_lineage_sequence\` ON \`submissions\` (\`parent_submission_id\`, \`sequence_no\`)`,
    );
    await queryRunner.query(
      `CREATE INDEX \`idx_submissions_parent\` ON \`submissions\` (\`parent_submission_id\`)`,
    );
    await queryRunner.query(
      `CREATE INDEX \`idx_submissions_supersedes\` ON \`submissions\` (\`supersedes_submission_id\`)`,
    );

    await queryRunner.query(
      `ALTER TABLE \`case_types\` ADD CONSTRAINT \`FK_case_types_department\` FOREIGN KEY (\`department_id\`) REFERENCES \`departments\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_types\` ADD CONSTRAINT \`FK_case_types_created_by\` FOREIGN KEY (\`created_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_types\` ADD CONSTRAINT \`FK_case_types_updated_by\` FOREIGN KEY (\`updated_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`cases\` ADD CONSTRAINT \`FK_cases_case_type\` FOREIGN KEY (\`case_type_id\`) REFERENCES \`case_types\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_due_date_histories\` ADD CONSTRAINT \`FK_case_due_date_histories_case\` FOREIGN KEY (\`case_id\`) REFERENCES \`cases\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_due_date_histories\` ADD CONSTRAINT \`FK_case_due_date_histories_actor\` FOREIGN KEY (\`changed_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_file_due_date_histories\` ADD CONSTRAINT \`FK_case_file_due_date_histories_file\` FOREIGN KEY (\`case_file_id\`) REFERENCES \`case_files\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_file_due_date_histories\` ADD CONSTRAINT \`FK_case_file_due_date_histories_actor\` FOREIGN KEY (\`changed_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` ADD CONSTRAINT \`FK_submissions_parent\` FOREIGN KEY (\`parent_submission_id\`) REFERENCES \`submissions\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` ADD CONSTRAINT \`FK_submissions_supersedes\` FOREIGN KEY (\`supersedes_submission_id\`) REFERENCES \`submissions\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`submissions\` DROP FOREIGN KEY \`FK_submissions_supersedes\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` DROP FOREIGN KEY \`FK_submissions_parent\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_file_due_date_histories\` DROP FOREIGN KEY \`FK_case_file_due_date_histories_actor\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_file_due_date_histories\` DROP FOREIGN KEY \`FK_case_file_due_date_histories_file\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_due_date_histories\` DROP FOREIGN KEY \`FK_case_due_date_histories_actor\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_due_date_histories\` DROP FOREIGN KEY \`FK_case_due_date_histories_case\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`cases\` DROP FOREIGN KEY \`FK_cases_case_type\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_types\` DROP FOREIGN KEY \`FK_case_types_updated_by\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_types\` DROP FOREIGN KEY \`FK_case_types_created_by\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_types\` DROP FOREIGN KEY \`FK_case_types_department\``,
    );

    await queryRunner.query(
      `DROP INDEX \`idx_submissions_supersedes\` ON \`submissions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_submissions_parent\` ON \`submissions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_submissions_lineage_sequence\` ON \`submissions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`uq_submissions_lineage_version\` ON \`submissions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_case_files_due_date\` ON \`case_files\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_case_files_classification\` ON \`case_files\``,
    );
    await queryRunner.query(
      `DROP INDEX \`uq_case_files_numbering\` ON \`case_files\``,
    );
    await queryRunner.query(`DROP INDEX \`uq_cases_numbering\` ON \`cases\``);
    await queryRunner.query(
      `DROP INDEX \`idx_cases_classification\` ON \`cases\``,
    );
    await queryRunner.query(`DROP INDEX \`idx_cases_case_type\` ON \`cases\``);

    await queryRunner.query(
      `ALTER TABLE \`submissions\` DROP COLUMN \`version_number\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` DROP COLUMN \`sequence_no\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` DROP COLUMN \`supersedes_submission_id\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` DROP COLUMN \`parent_submission_id\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`document_versions\` DROP COLUMN \`is_source_of_truth\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`document_versions\` DROP COLUMN \`ocr_error\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`document_versions\` DROP COLUMN \`ocr_completed_at\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`document_versions\` DROP COLUMN \`ocr_extracted_text\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`document_versions\` DROP COLUMN \`ocr_status\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_file_status_histories\` CHANGE \`to_status\` \`to_status\` enum ('active', 'archived') NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_file_status_histories\` CHANGE \`from_status\` \`from_status\` enum ('active', 'archived') NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_files\` CHANGE \`status\` \`status\` enum ('active', 'archived') NOT NULL DEFAULT 'active'`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_files\` DROP COLUMN \`classification\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_files\` DROP COLUMN \`due_date_notes\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_files\` DROP COLUMN \`due_date\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_files\` DROP COLUMN \`file_number\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_files\` DROP COLUMN \`sequence_no\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`cases\` DROP COLUMN \`classification\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`cases\` DROP COLUMN \`due_date_notes\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`cases\` DROP COLUMN \`case_type_id\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`cases\` DROP COLUMN \`sequence_no\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`cases\` DROP COLUMN \`numbering_year\``,
    );

    await queryRunner.query(`DROP TABLE \`case_file_due_date_histories\``);
    await queryRunner.query(`DROP TABLE \`case_due_date_histories\``);
    await queryRunner.query(`DROP TABLE \`numbering_counters\``);
    await queryRunner.query(`DROP TABLE \`case_types\``);
  }
}
