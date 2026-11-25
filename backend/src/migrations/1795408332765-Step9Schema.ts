import { MigrationInterface, QueryRunner } from 'typeorm';

export class Step9Schema1795408332765 implements MigrationInterface {
  name = 'Step9Schema1795408332765';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`sections\` (\`id\` int NOT NULL AUTO_INCREMENT, \`department_id\` int NOT NULL, \`name\` varchar(150) NOT NULL, \`code\` varchar(50) NOT NULL, \`description\` text NULL, \`is_active\` tinyint NOT NULL DEFAULT 0, \`created_by\` int NULL, \`updated_by\` int NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), INDEX \`idx_sections_is_active\` (\`is_active\`), INDEX \`idx_sections_department_id\` (\`department_id\`), UNIQUE INDEX \`uq_sections_department_code\` (\`department_id\`, \`code\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`archive_histories\` (\`id\` int NOT NULL AUTO_INCREMENT, \`archive_id\` int NOT NULL, \`action\` enum ('archived', 'restored', 'retrieved', 'downloaded') NOT NULL, \`from_status\` enum ('archived', 'restored') NULL, \`to_status\` enum ('archived', 'restored') NULL, \`actor_id\` int NOT NULL, \`reason\` varchar(500) NOT NULL, \`notes\` text NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX \`idx_archive_histories_actor\` (\`actor_id\`), INDEX \`idx_archive_histories_archive_created\` (\`archive_id\`, \`created_at\`), INDEX \`idx_archive_histories_archive\` (\`archive_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`archives\` (\`id\` int NOT NULL AUTO_INCREMENT, \`archive_number\` varchar(100) NOT NULL, \`source_type\` enum ('submission', 'document') NOT NULL, \`source_id\` int NOT NULL, \`title\` varchar(255) NOT NULL, \`classification\` enum ('unclassified', 'public', 'internal', 'restricted', 'confidential', 'secret', 'top_secret') NOT NULL DEFAULT 'internal', \`status\` enum ('archived', 'restored') NOT NULL DEFAULT 'archived', \`active_source_id\` int AS (CASE WHEN status = 'archived' THEN source_id ELSE NULL END) VIRTUAL, \`department_id\` int NOT NULL, \`section_id\` int NULL, \`source_created_by\` int NOT NULL, \`reason\` varchar(500) NOT NULL, \`notes\` text NULL, \`retention_policy\` enum ('standard', 'legal_hold', 'permanent') NOT NULL DEFAULT 'standard', \`retention_until\` datetime(6) NULL, \`previous_status\` enum ('draft', 'submitted', 'in_review', 'returned', 'approved', 'rejected', 'archived', 'cancelled') NULL, \`source_snapshot\` json NULL, \`archived_by\` int NOT NULL, \`archived_at\` datetime(6) NOT NULL, \`restored_by\` int NULL, \`restored_at\` datetime(6) NULL, \`last_actor_id\` int NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), INDEX \`idx_archives_retention_until\` (\`retention_until\`), INDEX \`idx_archives_source_created_by\` (\`source_created_by\`), INDEX \`idx_archives_archived_by\` (\`archived_by\`), INDEX \`idx_archives_section_status\` (\`section_id\`, \`status\`), INDEX \`idx_archives_department_status\` (\`department_id\`, \`status\`), INDEX \`idx_archives_status_classification\` (\`status\`, \`classification\`), INDEX \`idx_archives_source_status\` (\`source_type\`, \`status\`), INDEX \`idx_archives_source\` (\`source_type\`, \`source_id\`), UNIQUE INDEX \`uq_archives_active_source\` (\`source_type\`, \`active_source_id\`), UNIQUE INDEX \`uq_archives_archive_number\` (\`archive_number\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`assignment_request_status_histories\` (\`id\` int NOT NULL AUTO_INCREMENT, \`request_id\` int NOT NULL, \`from_status\` enum ('pending', 'approved', 'rejected', 'cancelled') NULL, \`to_status\` enum ('pending', 'approved', 'rejected', 'cancelled') NOT NULL, \`actor_id\` int NOT NULL, \`reason\` varchar(500) NULL, \`notes\` text NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX \`idx_assignment_request_status_history_actor\` (\`actor_id\`), INDEX \`idx_assignment_request_status_history_request\` (\`request_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`assignment_requests\` (\`id\` int NOT NULL AUTO_INCREMENT, \`request_type\` enum ('department_assignment', 'section_assignment', 'assistant_secretary_mapping') NOT NULL, \`action\` enum ('assign', 'transfer', 'unassign') NOT NULL, \`status\` enum ('pending', 'approved', 'rejected', 'cancelled') NOT NULL DEFAULT 'pending', \`user_id\` int NULL, \`external_officer_full_name\` varchar(150) NULL, \`external_officer_email\` varchar(150) NULL, \`external_officer_username\` varchar(100) NULL, \`source_department_id\` int NULL, \`target_department_id\` int NULL, \`source_section_id\` int NULL, \`target_section_id\` int NULL, \`assignment_id\` int NULL, \`mapping_id\` int NULL, \`is_responsible_officer\` tinyint NULL, \`reason\` varchar(500) NOT NULL, \`notes\` text NULL, \`approval_evidence\` text NULL, \`evidence_verified_by\` int NULL, \`evidence_verified_at\` datetime(6) NULL, \`decision_reason\` varchar(500) NULL, \`decision_notes\` text NULL, \`requested_by\` int NOT NULL, \`requested_at\` datetime(6) NOT NULL, \`reviewed_by\` int NULL, \`reviewed_at\` datetime(6) NULL, \`cancelled_by\` int NULL, \`cancelled_at\` datetime(6) NULL, \`applied_by\` int NULL, \`applied_at\` datetime(6) NULL, \`applied_record_id\` int NULL, \`last_actor_id\` int NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), INDEX \`idx_assignment_requests_target_section\` (\`target_section_id\`), INDEX \`idx_assignment_requests_target_department\` (\`target_department_id\`), INDEX \`idx_assignment_requests_evidence_verifier\` (\`evidence_verified_by\`), INDEX \`idx_assignment_requests_external_email\` (\`external_officer_email\`), INDEX \`idx_assignment_requests_reviewer\` (\`reviewed_by\`), INDEX \`idx_assignment_requests_requester\` (\`requested_by\`), INDEX \`idx_assignment_requests_type_action\` (\`request_type\`, \`action\`), INDEX \`idx_assignment_requests_status_requested_at\` (\`status\`, \`requested_at\`), INDEX \`idx_assignment_requests_user_status\` (\`user_id\`, \`status\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`assistant_secretary_mappings\` (\`id\` int NOT NULL AUTO_INCREMENT, \`user_id\` int NOT NULL, \`department_id\` int NOT NULL, \`start_date\` datetime(6) NOT NULL, \`end_date\` datetime(6) NULL, \`mapping_source\` enum ('initial_setup', 'approved_request', 'administrative_correction') NOT NULL, \`change_reason\` varchar(500) NOT NULL, \`notes\` text NULL, \`active_user_id\` int AS (CASE WHEN end_date IS NULL THEN user_id ELSE NULL END) VIRTUAL, \`active_department_id\` int AS (CASE WHEN end_date IS NULL THEN department_id ELSE NULL END) VIRTUAL, \`assignment_request_id\` int NULL, \`assigned_by\` int NOT NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), UNIQUE INDEX \`uq_assistant_secretary_mappings_request\` (\`assignment_request_id\`), UNIQUE INDEX \`uq_assistant_secretary_mappings_active_department\` (\`active_department_id\`), UNIQUE INDEX \`uq_assistant_secretary_mappings_active_user\` (\`active_user_id\`), INDEX \`idx_assistant_secretary_mappings_source\` (\`mapping_source\`), INDEX \`idx_assistant_secretary_mappings_dates\` (\`start_date\`, \`end_date\`), INDEX \`idx_assistant_secretary_mappings_assigned_by\` (\`assigned_by\`), INDEX \`idx_assistant_secretary_mappings_department_id\` (\`department_id\`), INDEX \`idx_assistant_secretary_mappings_user_id\` (\`user_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `INSERT INTO \`typeorm_metadata\`(\`database\`, \`schema\`, \`table\`, \`type\`, \`name\`, \`value\`) VALUES (DEFAULT, DATABASE(), ?, ?, ?, ?)`,
      [
        'assistant_secretary_mappings',
        'GENERATED_COLUMN',
        'active_user_id',
        'CASE WHEN end_date IS NULL THEN user_id ELSE NULL END',
      ],
    );
    await queryRunner.query(
      `INSERT INTO \`typeorm_metadata\`(\`database\`, \`schema\`, \`table\`, \`type\`, \`name\`, \`value\`) VALUES (DEFAULT, DATABASE(), ?, ?, ?, ?)`,
      [
        'assistant_secretary_mappings',
        'GENERATED_COLUMN',
        'active_department_id',
        'CASE WHEN end_date IS NULL THEN department_id ELSE NULL END',
      ],
    );
    await queryRunner.query(
      `INSERT INTO \`typeorm_metadata\`(\`database\`, \`schema\`, \`table\`, \`type\`, \`name\`, \`value\`) VALUES (DEFAULT, DATABASE(), ?, ?, ?, ?)`,
      [
        'archives',
        'GENERATED_COLUMN',
        'active_source_id',
        "CASE WHEN status = 'archived' THEN source_id ELSE NULL END",
      ],
    );
    await queryRunner.query(
      `CREATE TABLE \`audit_export_logs\` (\`id\` int NOT NULL AUTO_INCREMENT, \`export_number\` varchar(100) NOT NULL, \`requested_by\` int NOT NULL, \`actor_role\` varchar(50) NULL, \`department_id\` int NULL, \`format\` enum ('json', 'csv') NOT NULL, \`status\` enum ('completed', 'failed') NOT NULL, \`reason\` varchar(500) NOT NULL, \`filters\` json NULL, \`record_count\` int NOT NULL DEFAULT '0', \`checksum\` varchar(64) NOT NULL, \`exported_at\` datetime(6) NOT NULL, \`error_message\` text NULL, \`details\` json NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX \`idx_audit_export_logs_exported_at\` (\`exported_at\`), INDEX \`idx_audit_export_logs_status\` (\`status\`), INDEX \`idx_audit_export_logs_department\` (\`department_id\`), INDEX \`idx_audit_export_logs_requested_by\` (\`requested_by\`), UNIQUE INDEX \`uq_audit_export_logs_export_number\` (\`export_number\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`audit_logs\` (\`id\` int NOT NULL AUTO_INCREMENT, \`user_id\` int NULL, \`action\` varchar(100) NOT NULL, \`entity_type\` varchar(100) NOT NULL, \`entity_id\` int NULL, \`description\` text NULL, \`old_values\` json NULL, \`new_values\` json NULL, \`ip_address\` varchar(45) NULL, \`user_agent\` varchar(500) NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX \`idx_audit_logs_created_at\` (\`created_at\`), INDEX \`idx_audit_logs_entity\` (\`entity_type\`, \`entity_id\`), INDEX \`idx_audit_logs_action\` (\`action\`), INDEX \`idx_audit_logs_user_id\` (\`user_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`audit_log_integrity_checks\` (\`id\` int NOT NULL AUTO_INCREMENT, \`trigger\` enum ('on_demand', 'scheduled', 'startup') NOT NULL, \`status\` enum ('passed', 'failed') NOT NULL, \`from_date\` varchar(10) NULL, \`to_date\` varchar(10) NULL, \`records_checked\` int NOT NULL DEFAULT '0', \`mismatch_count\` int NOT NULL DEFAULT '0', \`expected_hash\` varchar(64) NULL, \`actual_hash\` varchar(64) NOT NULL, \`started_at\` datetime(6) NOT NULL, \`completed_at\` datetime(6) NOT NULL, \`actor_user_id\` int NULL, \`actor_role\` varchar(50) NULL, \`error_message\` text NULL, \`details\` json NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX \`idx_audit_integrity_completed_at\` (\`completed_at\`), INDEX \`idx_audit_integrity_actor\` (\`actor_user_id\`), INDEX \`idx_audit_integrity_trigger\` (\`trigger\`), INDEX \`idx_audit_integrity_status\` (\`status\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`cases\` (\`id\` int NOT NULL AUTO_INCREMENT, \`case_number\` varchar(100) NOT NULL, \`title\` varchar(255) NOT NULL, \`description\` text NULL, \`status\` enum ('open', 'in_progress', 'on_hold', 'closed', 'reopened', 'cancelled') NOT NULL DEFAULT 'open', \`priority\` enum ('low', 'medium', 'high', 'urgent') NOT NULL DEFAULT 'medium', \`department_id\` int NOT NULL, \`section_id\` int NULL, \`created_by\` int NOT NULL, \`assigned_to_id\` int NULL, \`assigned_by_id\` int NULL, \`assigned_at\` datetime(6) NULL, \`opened_at\` datetime(6) NOT NULL, \`due_date\` datetime(6) NULL, \`closed_at\` datetime(6) NULL, \`reopened_at\` datetime(6) NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), INDEX \`idx_cases_created_by\` (\`created_by\`), INDEX \`idx_cases_opened_at\` (\`opened_at\`), INDEX \`idx_cases_priority_status\` (\`priority\`, \`status\`), INDEX \`idx_cases_assignee_status\` (\`assigned_to_id\`, \`status\`), INDEX \`idx_cases_section_status\` (\`section_id\`, \`status\`), INDEX \`idx_cases_department_status\` (\`department_id\`, \`status\`), UNIQUE INDEX \`uq_cases_case_number\` (\`case_number\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`case_assignment_histories\` (\`id\` int NOT NULL AUTO_INCREMENT, \`case_id\` int NOT NULL, \`from_assignee_id\` int NULL, \`to_assignee_id\` int NULL, \`from_department_id\` int NULL, \`to_department_id\` int NULL, \`from_section_id\` int NULL, \`to_section_id\` int NULL, \`actor_id\` int NOT NULL, \`reason\` varchar(500) NOT NULL, \`notes\` text NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX \`idx_case_assignment_histories_actor\` (\`actor_id\`), INDEX \`idx_case_assignment_histories_to_assignee\` (\`to_assignee_id\`), INDEX \`idx_case_assignment_histories_case_created\` (\`case_id\`, \`created_at\`), INDEX \`idx_case_assignment_histories_case\` (\`case_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`case_status_histories\` (\`id\` int NOT NULL AUTO_INCREMENT, \`case_id\` int NOT NULL, \`from_status\` enum ('open', 'in_progress', 'on_hold', 'closed', 'reopened', 'cancelled') NULL, \`to_status\` enum ('open', 'in_progress', 'on_hold', 'closed', 'reopened', 'cancelled') NOT NULL, \`actor_id\` int NOT NULL, \`reason\` varchar(500) NULL, \`notes\` text NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX \`idx_case_status_histories_actor\` (\`actor_id\`), INDEX \`idx_case_status_histories_case_created\` (\`case_id\`, \`created_at\`), INDEX \`idx_case_status_histories_case\` (\`case_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`case_files\` (\`id\` int NOT NULL AUTO_INCREMENT, \`case_id\` int NOT NULL, \`file_reference\` varchar(100) NOT NULL, \`file_name\` varchar(255) NOT NULL, \`description\` text NULL, \`category\` enum ('document', 'evidence', 'correspondence', 'other') NOT NULL DEFAULT 'document', \`status\` enum ('active', 'archived') NOT NULL DEFAULT 'active', \`created_by\` int NOT NULL, \`updated_by\` int NULL, \`archived_by\` int NULL, \`archived_at\` datetime(6) NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), INDEX \`idx_case_files_created_by\` (\`created_by\`), INDEX \`idx_case_files_category_status\` (\`category\`, \`status\`), INDEX \`idx_case_files_case_status\` (\`case_id\`, \`status\`), UNIQUE INDEX \`uq_case_files_file_reference\` (\`file_reference\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`case_file_status_histories\` (\`id\` int NOT NULL AUTO_INCREMENT, \`case_file_id\` int NOT NULL, \`from_status\` enum ('active', 'archived') NULL, \`to_status\` enum ('active', 'archived') NOT NULL, \`actor_id\` int NOT NULL, \`reason\` varchar(500) NULL, \`notes\` text NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX \`idx_case_file_status_histories_actor\` (\`actor_id\`), INDEX \`idx_case_file_status_histories_file_created\` (\`case_file_id\`, \`created_at\`), INDEX \`idx_case_file_status_histories_file\` (\`case_file_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`incoming_letters\` (\`id\` int NOT NULL AUTO_INCREMENT, \`registry_number\` varchar(100) NOT NULL, \`reference_number\` varchar(100) NULL, \`sender\` varchar(255) NOT NULL, \`subject\` varchar(255) NOT NULL, \`description\` text NULL, \`received_at\` datetime(6) NOT NULL, \`classification\` enum ('unclassified', 'public', 'internal', 'restricted', 'confidential', 'secret', 'top_secret') NOT NULL DEFAULT 'internal', \`status\` enum ('registered', 'routed', 'in_progress', 'resolved', 'closed', 'reopened', 'cancelled') NOT NULL DEFAULT 'registered', \`department_id\` int NOT NULL, \`section_id\` int NULL, \`case_id\` int NULL, \`assigned_to_id\` int NULL, \`created_by\` int NOT NULL, \`last_actor_id\` int NULL, \`routed_at\` datetime(6) NULL, \`resolved_at\` datetime(6) NULL, \`closed_at\` datetime(6) NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), INDEX \`idx_incoming_letters_created_by\` (\`created_by\`), INDEX \`idx_incoming_letters_assignee\` (\`assigned_to_id\`), INDEX \`idx_incoming_letters_case\` (\`case_id\`), INDEX \`idx_incoming_letters_section_status\` (\`section_id\`, \`status\`), INDEX \`idx_incoming_letters_department_status\` (\`department_id\`, \`status\`), INDEX \`idx_incoming_letters_status_classification\` (\`status\`, \`classification\`), INDEX \`idx_incoming_letters_received_at\` (\`received_at\`), UNIQUE INDEX \`uq_incoming_letters_reference_number\` (\`reference_number\`), UNIQUE INDEX \`uq_incoming_letters_registry_number\` (\`registry_number\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`document_versions\` (\`id\` int NOT NULL AUTO_INCREMENT, \`document_id\` int NOT NULL, \`version_number\` int NOT NULL, \`classification\` enum ('unclassified', 'public', 'internal', 'restricted', 'confidential', 'secret', 'top_secret') NOT NULL, \`storage_provider\` enum ('local', 's3', 'azure_blob', 'gcs', 'other') NOT NULL, \`storage_bucket\` varchar(255) NULL, \`storage_path\` varchar(1000) NOT NULL, \`storage_key\` varchar(1000) NOT NULL, \`mime_type\` varchar(255) NOT NULL, \`file_size\` bigint NOT NULL, \`sha256_checksum\` char(64) NOT NULL, \`original_filename\` varchar(255) NOT NULL, \`reason\` varchar(500) NOT NULL, \`notes\` text NULL, \`uploaded_by\` int NOT NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX \`idx_document_versions_uploaded_by\` (\`uploaded_by\`), INDEX \`idx_document_versions_document\` (\`document_id\`), UNIQUE INDEX \`uq_document_versions_storage_key\` (\`storage_key\`), UNIQUE INDEX \`uq_document_versions_document_version\` (\`document_id\`, \`version_number\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`documents\` (\`id\` int NOT NULL AUTO_INCREMENT, \`document_number\` varchar(100) NOT NULL, \`title\` varchar(255) NOT NULL, \`description\` text NULL, \`classification\` enum ('unclassified', 'public', 'internal', 'restricted', 'confidential', 'secret', 'top_secret') NOT NULL DEFAULT 'internal', \`status\` enum ('active', 'archived') NOT NULL DEFAULT 'active', \`incoming_letter_id\` int NULL, \`case_id\` int NULL, \`case_file_id\` int NULL, \`department_id\` int NOT NULL, \`section_id\` int NULL, \`current_version_id\` int NULL, \`created_by\` int NOT NULL, \`last_actor_id\` int NULL, \`archived_by\` int NULL, \`archived_at\` datetime(6) NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), INDEX \`idx_documents_created_by\` (\`created_by\`), INDEX \`idx_documents_case_file\` (\`case_file_id\`), INDEX \`idx_documents_case\` (\`case_id\`), INDEX \`idx_documents_incoming_letter\` (\`incoming_letter_id\`), INDEX \`idx_documents_section_status\` (\`section_id\`, \`status\`), INDEX \`idx_documents_department_status\` (\`department_id\`, \`status\`), INDEX \`idx_documents_classification_status\` (\`classification\`, \`status\`), UNIQUE INDEX \`uq_documents_document_number\` (\`document_number\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`incoming_letter_routing_histories\` (\`id\` int NOT NULL AUTO_INCREMENT, \`letter_id\` int NOT NULL, \`from_department_id\` int NULL, \`to_department_id\` int NULL, \`from_section_id\` int NULL, \`to_section_id\` int NULL, \`from_case_id\` int NULL, \`to_case_id\` int NULL, \`from_assignee_id\` int NULL, \`to_assignee_id\` int NULL, \`actor_id\` int NOT NULL, \`reason\` varchar(500) NOT NULL, \`notes\` text NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX \`idx_incoming_letter_routing_histories_actor\` (\`actor_id\`), INDEX \`idx_incoming_letter_routing_histories_to_case\` (\`to_case_id\`), INDEX \`idx_incoming_letter_routing_histories_to_section\` (\`to_section_id\`), INDEX \`idx_incoming_letter_routing_histories_to_department\` (\`to_department_id\`), INDEX \`idx_incoming_letter_routing_histories_letter_created\` (\`letter_id\`, \`created_at\`), INDEX \`idx_incoming_letter_routing_histories_letter\` (\`letter_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`incoming_letter_status_histories\` (\`id\` int NOT NULL AUTO_INCREMENT, \`letter_id\` int NOT NULL, \`from_status\` enum ('registered', 'routed', 'in_progress', 'resolved', 'closed', 'reopened', 'cancelled') NULL, \`to_status\` enum ('registered', 'routed', 'in_progress', 'resolved', 'closed', 'reopened', 'cancelled') NOT NULL, \`actor_id\` int NOT NULL, \`reason\` varchar(500) NOT NULL, \`notes\` text NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX \`idx_incoming_letter_status_histories_actor\` (\`actor_id\`), INDEX \`idx_incoming_letter_status_histories_letter_created\` (\`letter_id\`, \`created_at\`), INDEX \`idx_incoming_letter_status_histories_letter\` (\`letter_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`permissions\` (\`id\` int NOT NULL AUTO_INCREMENT, \`name\` varchar(100) NOT NULL, \`slug\` varchar(150) NOT NULL, \`module\` varchar(100) NOT NULL, \`action\` varchar(100) NOT NULL, \`description\` text NULL, \`is_system\` tinyint NOT NULL DEFAULT 0, \`is_active\` tinyint NOT NULL DEFAULT 1, \`created_by\` int NULL, \`updated_by\` int NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), \`deleted_at\` datetime(6) NULL, INDEX \`idx_permissions_updated_by\` (\`updated_by\`), INDEX \`idx_permissions_created_by\` (\`created_by\`), INDEX \`idx_permissions_module_action\` (\`module\`, \`action\`), UNIQUE INDEX \`uq_permissions_slug\` (\`slug\`), UNIQUE INDEX \`uq_permissions_name\` (\`name\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`role_permissions\` (\`id\` int NOT NULL AUTO_INCREMENT, \`role_id\` int NOT NULL, \`permission_id\` int NOT NULL, \`created_by\` int NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), INDEX \`idx_role_permissions_permission_id\` (\`permission_id\`), UNIQUE INDEX \`uq_role_permissions_role_permission\` (\`role_id\`, \`permission_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`security_events\` (\`id\` int NOT NULL AUTO_INCREMENT, \`event_type\` enum ('authentication_failure', 'authorization_denied', 'sensitive_access', 'classification_violation', 'audit_tampering', 'audit_export', 'configuration_change', 'rule_triggered', 'critical_audit_failure', 'other') NOT NULL, \`severity\` enum ('low', 'medium', 'high', 'critical') NOT NULL DEFAULT 'medium', \`status\` enum ('open', 'investigating', 'resolved', 'dismissed') NOT NULL DEFAULT 'open', \`actor_user_id\` int NULL, \`actor_username\` varchar(100) NULL, \`actor_role\` varchar(50) NULL, \`target_type\` varchar(100) NULL, \`target_id\` int NULL, \`department_id\` int NULL, \`section_id\` int NULL, \`reason\` varchar(500) NOT NULL, \`description\` text NOT NULL, \`details\` json NULL, \`ip_address\` varchar(45) NULL, \`user_agent\` varchar(500) NULL, \`occurrence_count\` int NOT NULL DEFAULT '1', \`first_seen_at\` datetime(6) NOT NULL, \`last_seen_at\` datetime(6) NOT NULL, \`resolved_by\` int NULL, \`resolved_at\` datetime(6) NULL, \`resolution_notes\` text NULL, \`created_by\` int NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX \`idx_security_events_created_at\` (\`created_at\`), INDEX \`idx_security_events_first_seen_at\` (\`first_seen_at\`), INDEX \`idx_security_events_department\` (\`department_id\`), INDEX \`idx_security_events_target\` (\`target_type\`, \`target_id\`), INDEX \`idx_security_events_actor\` (\`actor_user_id\`), INDEX \`idx_security_events_severity_status\` (\`severity\`, \`status\`), INDEX \`idx_security_events_type\` (\`event_type\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`security_event_rules\` (\`id\` int NOT NULL AUTO_INCREMENT, \`code\` varchar(100) NOT NULL, \`name\` varchar(200) NOT NULL, \`description\` text NULL, \`event_type\` enum ('authentication_failure', 'authorization_denied', 'sensitive_access', 'classification_violation', 'audit_tampering', 'audit_export', 'configuration_change', 'rule_triggered', 'critical_audit_failure', 'other') NOT NULL, \`severity\` enum ('low', 'medium', 'high', 'critical') NOT NULL DEFAULT 'high', \`action\` enum ('log', 'flag', 'block') NOT NULL DEFAULT 'flag', \`threshold_count\` int NOT NULL DEFAULT '1', \`window_minutes\` int NOT NULL DEFAULT '5', \`is_active\` tinyint NOT NULL DEFAULT 1, \`conditions\` json NULL, \`trigger_count\` bigint NOT NULL DEFAULT '0', \`last_triggered_at\` datetime(6) NULL, \`created_by\` int NOT NULL, \`updated_by\` int NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), INDEX \`idx_security_event_rules_created_at\` (\`created_at\`), INDEX \`idx_security_event_rules_severity\` (\`severity\`), INDEX \`idx_security_event_rules_type_active\` (\`event_type\`, \`is_active\`), UNIQUE INDEX \`uq_security_event_rules_code\` (\`code\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`submission_status_histories\` (\`id\` int NOT NULL AUTO_INCREMENT, \`submission_id\` int NOT NULL, \`from_status\` enum ('draft', 'submitted', 'in_review', 'returned', 'approved', 'rejected', 'archived', 'cancelled') NULL, \`to_status\` enum ('draft', 'submitted', 'in_review', 'returned', 'approved', 'rejected', 'archived', 'cancelled') NOT NULL, \`actor_id\` int NOT NULL, \`reason\` varchar(500) NOT NULL, \`notes\` text NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX \`idx_submission_status_histories_actor\` (\`actor_id\`), INDEX \`idx_submission_status_histories_submission_created\` (\`submission_id\`, \`created_at\`), INDEX \`idx_submission_status_histories_submission\` (\`submission_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`submission_routing_histories\` (\`id\` int NOT NULL AUTO_INCREMENT, \`submission_id\` int NOT NULL, \`from_department_id\` int NULL, \`to_department_id\` int NOT NULL, \`from_section_id\` int NULL, \`to_section_id\` int NULL, \`from_assignee_id\` int NULL, \`to_assignee_id\` int NULL, \`actor_id\` int NOT NULL, \`reason\` varchar(500) NOT NULL, \`notes\` text NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), INDEX \`idx_submission_routing_histories_to_assignee\` (\`to_assignee_id\`), INDEX \`idx_submission_routing_histories_from_assignee\` (\`from_assignee_id\`), INDEX \`idx_submission_routing_histories_to_section\` (\`to_section_id\`), INDEX \`idx_submission_routing_histories_from_section\` (\`from_section_id\`), INDEX \`idx_submission_routing_histories_to_department\` (\`to_department_id\`), INDEX \`idx_submission_routing_histories_from_department\` (\`from_department_id\`), INDEX \`idx_submission_routing_histories_actor\` (\`actor_id\`), INDEX \`idx_submission_routing_histories_submission_created\` (\`submission_id\`, \`created_at\`), INDEX \`idx_submission_routing_histories_submission\` (\`submission_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`submissions\` (\`id\` int NOT NULL AUTO_INCREMENT, \`submission_number\` varchar(100) NOT NULL, \`title\` varchar(255) NOT NULL, \`description\` text NULL, \`notes\` text NULL, \`submission_type\` enum ('case', 'case_file', 'document', 'general') NOT NULL, \`status\` enum ('draft', 'submitted', 'in_review', 'returned', 'approved', 'rejected', 'archived', 'cancelled') NOT NULL DEFAULT 'draft', \`classification\` enum ('unclassified', 'public', 'internal', 'restricted', 'confidential', 'secret', 'top_secret') NOT NULL DEFAULT 'internal', \`case_id\` int NULL, \`case_file_id\` int NULL, \`document_id\` int NULL, \`department_id\` int NOT NULL, \`section_id\` int NULL, \`created_by\` int NOT NULL, \`assigned_to_id\` int NULL, \`reason\` varchar(500) NOT NULL, \`submitted_at\` datetime(6) NULL, \`in_review_at\` datetime(6) NULL, \`decided_at\` datetime(6) NULL, \`decision_reason\` varchar(500) NULL, \`decision_notes\` text NULL, \`archived_by\` int NULL, \`archived_at\` datetime(6) NULL, \`last_actor_id\` int NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), INDEX \`idx_submissions_submitted_at\` (\`submitted_at\`), INDEX \`idx_submissions_assigned_to\` (\`assigned_to_id\`), INDEX \`idx_submissions_created_by\` (\`created_by\`), INDEX \`idx_submissions_document\` (\`document_id\`), INDEX \`idx_submissions_case_file\` (\`case_file_id\`), INDEX \`idx_submissions_case\` (\`case_id\`), INDEX \`idx_submissions_type_status\` (\`submission_type\`, \`status\`), INDEX \`idx_submissions_status_classification\` (\`status\`, \`classification\`), INDEX \`idx_submissions_section_status\` (\`section_id\`, \`status\`), INDEX \`idx_submissions_department_status\` (\`department_id\`, \`status\`), UNIQUE INDEX \`uq_submissions_submission_number\` (\`submission_number\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`user_department_assignments\` (\`id\` int NOT NULL AUTO_INCREMENT, \`user_id\` int NOT NULL, \`department_id\` int NOT NULL, \`start_date\` datetime(6) NOT NULL, \`end_date\` datetime(6) NULL, \`assignment_source\` enum ('initial_setup', 'approved_request', 'administrative_correction') NOT NULL, \`change_reason\` varchar(500) NOT NULL, \`active_user_id\` int AS (CASE WHEN end_date IS NULL THEN user_id ELSE NULL END) VIRTUAL, \`assignment_request_id\` int NULL, \`assigned_by\` int NOT NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), UNIQUE INDEX \`uq_user_department_assignments_request\` (\`assignment_request_id\`), UNIQUE INDEX \`uq_user_department_assignments_active_user\` (\`active_user_id\`), INDEX \`idx_user_department_assignments_source\` (\`assignment_source\`), INDEX \`idx_user_department_assignments_dates\` (\`start_date\`, \`end_date\`), INDEX \`idx_user_department_assignments_assigned_by\` (\`assigned_by\`), INDEX \`idx_user_department_assignments_department_id\` (\`department_id\`), INDEX \`idx_user_department_assignments_user_id\` (\`user_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `INSERT INTO \`typeorm_metadata\`(\`database\`, \`schema\`, \`table\`, \`type\`, \`name\`, \`value\`) VALUES (DEFAULT, DATABASE(), ?, ?, ?, ?)`,
      [
        'user_department_assignments',
        'GENERATED_COLUMN',
        'active_user_id',
        'CASE WHEN end_date IS NULL THEN user_id ELSE NULL END',
      ],
    );
    await queryRunner.query(
      `CREATE TABLE \`user_section_assignments\` (\`id\` int NOT NULL AUTO_INCREMENT, \`user_id\` int NOT NULL, \`section_id\` int NOT NULL, \`start_date\` datetime(6) NOT NULL, \`end_date\` datetime(6) NULL, \`is_responsible_officer\` tinyint NOT NULL DEFAULT 0, \`assignment_source\` enum ('initial_setup', 'approved_request', 'administrative_correction') NOT NULL, \`change_reason\` varchar(500) NOT NULL, \`active_user_id\` int AS (CASE WHEN end_date IS NULL THEN user_id ELSE NULL END) VIRTUAL, \`active_responsible_section_id\` int AS (CASE WHEN end_date IS NULL AND is_responsible_officer = 1 THEN section_id ELSE NULL END) VIRTUAL, \`assignment_request_id\` int NULL, \`assigned_by\` int NOT NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), UNIQUE INDEX \`uq_user_section_assignments_request\` (\`assignment_request_id\`), UNIQUE INDEX \`uq_user_section_assignments_active_responsible_section\` (\`active_responsible_section_id\`), UNIQUE INDEX \`uq_user_section_assignments_active_user\` (\`active_user_id\`), INDEX \`idx_user_section_assignments_source\` (\`assignment_source\`), INDEX \`idx_user_section_assignments_dates\` (\`start_date\`, \`end_date\`), INDEX \`idx_user_section_assignments_assigned_by\` (\`assigned_by\`), INDEX \`idx_user_section_assignments_section_id\` (\`section_id\`), INDEX \`idx_user_section_assignments_user_id\` (\`user_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `INSERT INTO \`typeorm_metadata\`(\`database\`, \`schema\`, \`table\`, \`type\`, \`name\`, \`value\`) VALUES (DEFAULT, DATABASE(), ?, ?, ?, ?)`,
      [
        'user_section_assignments',
        'GENERATED_COLUMN',
        'active_user_id',
        'CASE WHEN end_date IS NULL THEN user_id ELSE NULL END',
      ],
    );
    await queryRunner.query(
      `INSERT INTO \`typeorm_metadata\`(\`database\`, \`schema\`, \`table\`, \`type\`, \`name\`, \`value\`) VALUES (DEFAULT, DATABASE(), ?, ?, ?, ?)`,
      [
        'user_section_assignments',
        'GENERATED_COLUMN',
        'active_responsible_section_id',
        'CASE WHEN end_date IS NULL AND is_responsible_officer = 1 THEN section_id ELSE NULL END',
      ],
    );
    await queryRunner.query(
      `ALTER TABLE \`sections\` ADD CONSTRAINT \`FK_1025a4657e506d3659e333023c9\` FOREIGN KEY (\`department_id\`) REFERENCES \`departments\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`sections\` ADD CONSTRAINT \`FK_539ae51fa240438998b375e2b55\` FOREIGN KEY (\`created_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`sections\` ADD CONSTRAINT \`FK_7f38a2156d80a44c78ab1d654c6\` FOREIGN KEY (\`updated_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`archive_histories\` ADD CONSTRAINT \`FK_f26d719d4459048b040214d6b24\` FOREIGN KEY (\`archive_id\`) REFERENCES \`archives\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`archive_histories\` ADD CONSTRAINT \`FK_68e5ca9d9b255a45f9e0b2ec0fa\` FOREIGN KEY (\`actor_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`archives\` ADD CONSTRAINT \`FK_cd66a0088aee999ad249399229e\` FOREIGN KEY (\`department_id\`) REFERENCES \`departments\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`archives\` ADD CONSTRAINT \`FK_684b3e2c805c8ab1ae13692abff\` FOREIGN KEY (\`section_id\`) REFERENCES \`sections\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`archives\` ADD CONSTRAINT \`FK_de0d34bb3e8bc9f376902cdc8c9\` FOREIGN KEY (\`source_created_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`archives\` ADD CONSTRAINT \`FK_7f1e0123b206479df6265a39e4c\` FOREIGN KEY (\`archived_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`archives\` ADD CONSTRAINT \`FK_665963d197ea368350612bc4111\` FOREIGN KEY (\`restored_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`archives\` ADD CONSTRAINT \`FK_6680c07629a0a59231c45586c7e\` FOREIGN KEY (\`last_actor_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_request_status_histories\` ADD CONSTRAINT \`FK_ddd04d5207f714bba27dad26439\` FOREIGN KEY (\`request_id\`) REFERENCES \`assignment_requests\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_request_status_histories\` ADD CONSTRAINT \`FK_7dd8efc185924871aec7dfa3317\` FOREIGN KEY (\`actor_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_requests\` ADD CONSTRAINT \`FK_a55fbddf7488a8bbf0b897a2916\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_requests\` ADD CONSTRAINT \`FK_b08320f72ee86edea6ef1161a4f\` FOREIGN KEY (\`source_department_id\`) REFERENCES \`departments\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_requests\` ADD CONSTRAINT \`FK_bc20ea8a8fcff8d3beaaebbb49c\` FOREIGN KEY (\`target_department_id\`) REFERENCES \`departments\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_requests\` ADD CONSTRAINT \`FK_6c6f65b13190b6b1db45a339444\` FOREIGN KEY (\`source_section_id\`) REFERENCES \`sections\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_requests\` ADD CONSTRAINT \`FK_299ac8246a34acc8ff9dcb71cb5\` FOREIGN KEY (\`target_section_id\`) REFERENCES \`sections\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_requests\` ADD CONSTRAINT \`FK_76c5b193fa06d02541c5ad344d4\` FOREIGN KEY (\`evidence_verified_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_requests\` ADD CONSTRAINT \`FK_f54da30af87817c9947783af98d\` FOREIGN KEY (\`requested_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_requests\` ADD CONSTRAINT \`FK_f2c50d4bc8b8576f5902008ddb9\` FOREIGN KEY (\`reviewed_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_requests\` ADD CONSTRAINT \`FK_81526caeb855d0a27d0ee759e79\` FOREIGN KEY (\`cancelled_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_requests\` ADD CONSTRAINT \`FK_7aa5c05ff5069513d7a40624b66\` FOREIGN KEY (\`applied_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_requests\` ADD CONSTRAINT \`FK_dc51165b374332833bd6ff872ea\` FOREIGN KEY (\`last_actor_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`assistant_secretary_mappings\` ADD CONSTRAINT \`FK_9195d3feb2d5258ad95c744169d\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`assistant_secretary_mappings\` ADD CONSTRAINT \`FK_58ea17bbf9e5b02f7ff20759f67\` FOREIGN KEY (\`department_id\`) REFERENCES \`departments\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`assistant_secretary_mappings\` ADD CONSTRAINT \`FK_ded2030e0c7c2ea1edff2f47a38\` FOREIGN KEY (\`assignment_request_id\`) REFERENCES \`assignment_requests\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`assistant_secretary_mappings\` ADD CONSTRAINT \`FK_41c7fc16d1aacd9edb7ee11b8df\` FOREIGN KEY (\`assigned_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`audit_export_logs\` ADD CONSTRAINT \`FK_ccf02ce6782c5755b710929288e\` FOREIGN KEY (\`requested_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`audit_export_logs\` ADD CONSTRAINT \`FK_62cd7bfbc0983137841a898a268\` FOREIGN KEY (\`department_id\`) REFERENCES \`departments\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`audit_logs\` ADD CONSTRAINT \`FK_bd2726fd31b35443f2245b93ba0\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`audit_log_integrity_checks\` ADD CONSTRAINT \`FK_b5f7ef87102cf161c9b5a578788\` FOREIGN KEY (\`actor_user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`cases\` ADD CONSTRAINT \`FK_5c2435b947a8680f2fa0d847c0b\` FOREIGN KEY (\`department_id\`) REFERENCES \`departments\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`cases\` ADD CONSTRAINT \`FK_1f8f70e597f45643e54f1ce1ce0\` FOREIGN KEY (\`section_id\`) REFERENCES \`sections\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`cases\` ADD CONSTRAINT \`FK_16623a33f4933798b679f058d0b\` FOREIGN KEY (\`created_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`cases\` ADD CONSTRAINT \`FK_4819d5b164cf2b69a409a1f3785\` FOREIGN KEY (\`assigned_to_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`cases\` ADD CONSTRAINT \`FK_3147e4d2a8d67d547a7d30e4d60\` FOREIGN KEY (\`assigned_by_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_assignment_histories\` ADD CONSTRAINT \`FK_0e1abbfa707f179e9a8b82e6e37\` FOREIGN KEY (\`case_id\`) REFERENCES \`cases\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_assignment_histories\` ADD CONSTRAINT \`FK_ac35920f0eee732a18fd99e4bdf\` FOREIGN KEY (\`from_assignee_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_assignment_histories\` ADD CONSTRAINT \`FK_ea8adbe8dbc983c184e3817f58f\` FOREIGN KEY (\`to_assignee_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_assignment_histories\` ADD CONSTRAINT \`FK_00436f493449c466ba439667eaf\` FOREIGN KEY (\`from_department_id\`) REFERENCES \`departments\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_assignment_histories\` ADD CONSTRAINT \`FK_7074fac6d62837e15058f85b928\` FOREIGN KEY (\`to_department_id\`) REFERENCES \`departments\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_assignment_histories\` ADD CONSTRAINT \`FK_34a4c01b7dba52718984d7eef71\` FOREIGN KEY (\`from_section_id\`) REFERENCES \`sections\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_assignment_histories\` ADD CONSTRAINT \`FK_36d5c04c7475a7d3ccf275ae058\` FOREIGN KEY (\`to_section_id\`) REFERENCES \`sections\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_assignment_histories\` ADD CONSTRAINT \`FK_d8fad5549746218b55e7780b3be\` FOREIGN KEY (\`actor_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_status_histories\` ADD CONSTRAINT \`FK_1f33f408d3e4b366dabbc162d1a\` FOREIGN KEY (\`case_id\`) REFERENCES \`cases\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_status_histories\` ADD CONSTRAINT \`FK_f152c72af5793a42e5d17ae3b7a\` FOREIGN KEY (\`actor_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_files\` ADD CONSTRAINT \`FK_3807f4ad71de54ac07d3440acb4\` FOREIGN KEY (\`case_id\`) REFERENCES \`cases\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_files\` ADD CONSTRAINT \`FK_83bb87a836b6c0c83d0b0206abd\` FOREIGN KEY (\`created_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_files\` ADD CONSTRAINT \`FK_644084a5f3bddd2601a095da83b\` FOREIGN KEY (\`updated_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_files\` ADD CONSTRAINT \`FK_025af5f556219c37dfb99d56cb2\` FOREIGN KEY (\`archived_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_file_status_histories\` ADD CONSTRAINT \`FK_d6446958682148b7936534a66c5\` FOREIGN KEY (\`case_file_id\`) REFERENCES \`case_files\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_file_status_histories\` ADD CONSTRAINT \`FK_dc1959bae54bcc8d2d9fa3d65be\` FOREIGN KEY (\`actor_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letters\` ADD CONSTRAINT \`FK_b67bfed4d43fbff5936be3dbc95\` FOREIGN KEY (\`department_id\`) REFERENCES \`departments\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letters\` ADD CONSTRAINT \`FK_35a13cafacec49bda083a731f18\` FOREIGN KEY (\`section_id\`) REFERENCES \`sections\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letters\` ADD CONSTRAINT \`FK_53f89a270e3db47689f1e7afcfd\` FOREIGN KEY (\`case_id\`) REFERENCES \`cases\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letters\` ADD CONSTRAINT \`FK_b674970141b090d4304062a4b20\` FOREIGN KEY (\`assigned_to_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letters\` ADD CONSTRAINT \`FK_2c84279c43044a2e29a72181f8d\` FOREIGN KEY (\`created_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letters\` ADD CONSTRAINT \`FK_a0155c01bd2d4b45b09e30efda8\` FOREIGN KEY (\`last_actor_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`document_versions\` ADD CONSTRAINT \`FK_ac75577bca976d6d581b0f459b6\` FOREIGN KEY (\`document_id\`) REFERENCES \`documents\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`document_versions\` ADD CONSTRAINT \`FK_3d213e52561610b751922e36e8a\` FOREIGN KEY (\`uploaded_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`documents\` ADD CONSTRAINT \`FK_bdaacb7a919a593b4975c0350ba\` FOREIGN KEY (\`incoming_letter_id\`) REFERENCES \`incoming_letters\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`documents\` ADD CONSTRAINT \`FK_a415239138695edf2df57a37737\` FOREIGN KEY (\`case_id\`) REFERENCES \`cases\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`documents\` ADD CONSTRAINT \`FK_d3227ef90e211e1a7d173ab5f07\` FOREIGN KEY (\`case_file_id\`) REFERENCES \`case_files\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`documents\` ADD CONSTRAINT \`FK_24a226d1434cd9a9748d5f11959\` FOREIGN KEY (\`department_id\`) REFERENCES \`departments\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`documents\` ADD CONSTRAINT \`FK_3ce86fbe039bdf5d9b54a5620bf\` FOREIGN KEY (\`section_id\`) REFERENCES \`sections\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`documents\` ADD CONSTRAINT \`FK_a1f222cacfdd65e4b28e7b3c9f6\` FOREIGN KEY (\`current_version_id\`) REFERENCES \`document_versions\`(\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`documents\` ADD CONSTRAINT \`FK_14371caaff44d0801b59b284166\` FOREIGN KEY (\`created_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`documents\` ADD CONSTRAINT \`FK_9d4134d25d0d140199489da318e\` FOREIGN KEY (\`last_actor_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`documents\` ADD CONSTRAINT \`FK_4f9a61f8b45f37256cf3c11f606\` FOREIGN KEY (\`archived_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_routing_histories\` ADD CONSTRAINT \`FK_e6ac72b6d7a9dbbd9913d6be999\` FOREIGN KEY (\`letter_id\`) REFERENCES \`incoming_letters\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_routing_histories\` ADD CONSTRAINT \`FK_a607db1cb90319ff6ce56971fb9\` FOREIGN KEY (\`from_department_id\`) REFERENCES \`departments\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_routing_histories\` ADD CONSTRAINT \`FK_01504252c080f1d3892f1fb8a03\` FOREIGN KEY (\`to_department_id\`) REFERENCES \`departments\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_routing_histories\` ADD CONSTRAINT \`FK_ba64037c85e22f5776cc573cf04\` FOREIGN KEY (\`from_section_id\`) REFERENCES \`sections\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_routing_histories\` ADD CONSTRAINT \`FK_5fdfab6dc2d9cf33f28fd23ee16\` FOREIGN KEY (\`to_section_id\`) REFERENCES \`sections\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_routing_histories\` ADD CONSTRAINT \`FK_d11b226c88b4f7df7edca03c8f9\` FOREIGN KEY (\`from_case_id\`) REFERENCES \`cases\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_routing_histories\` ADD CONSTRAINT \`FK_87a9a32a0c23ae33762e8dfad3c\` FOREIGN KEY (\`to_case_id\`) REFERENCES \`cases\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_routing_histories\` ADD CONSTRAINT \`FK_731dfeaa588cf6fc10c03dca2a9\` FOREIGN KEY (\`from_assignee_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_routing_histories\` ADD CONSTRAINT \`FK_5195d0305aa719abb55de022e98\` FOREIGN KEY (\`to_assignee_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_routing_histories\` ADD CONSTRAINT \`FK_1ab3b296a5d82daaf381ce8d891\` FOREIGN KEY (\`actor_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_status_histories\` ADD CONSTRAINT \`FK_4c4bb812d4d9c3f78022c6ed358\` FOREIGN KEY (\`letter_id\`) REFERENCES \`incoming_letters\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_status_histories\` ADD CONSTRAINT \`FK_7b00a1fa0bcb6e9fe784bf8f083\` FOREIGN KEY (\`actor_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`permissions\` ADD CONSTRAINT \`FK_c398f7100db3e0d9b6a6cd6beaf\` FOREIGN KEY (\`created_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`permissions\` ADD CONSTRAINT \`FK_58fae278276b7c2c6dde2bc19a5\` FOREIGN KEY (\`updated_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`role_permissions\` ADD CONSTRAINT \`FK_178199805b901ccd220ab7740ec\` FOREIGN KEY (\`role_id\`) REFERENCES \`roles\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`role_permissions\` ADD CONSTRAINT \`FK_17022daf3f885f7d35423e9971e\` FOREIGN KEY (\`permission_id\`) REFERENCES \`permissions\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`role_permissions\` ADD CONSTRAINT \`FK_a731453130efd9b40d4ab5f9620\` FOREIGN KEY (\`created_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`security_events\` ADD CONSTRAINT \`FK_e692f4beea292bb2b5568e36931\` FOREIGN KEY (\`actor_user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`security_events\` ADD CONSTRAINT \`FK_e73322b3510d572767e196061e3\` FOREIGN KEY (\`department_id\`) REFERENCES \`departments\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`security_events\` ADD CONSTRAINT \`FK_c2afbd54cc5b99d01a5a2c024a1\` FOREIGN KEY (\`section_id\`) REFERENCES \`sections\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`security_events\` ADD CONSTRAINT \`FK_f2e269e5fd1a6754f4bd002b7a7\` FOREIGN KEY (\`resolved_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`security_events\` ADD CONSTRAINT \`FK_7e1deebc96eb183a6810c12d32a\` FOREIGN KEY (\`created_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`security_event_rules\` ADD CONSTRAINT \`FK_a70be5e88263ef37377bb22ed29\` FOREIGN KEY (\`created_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`security_event_rules\` ADD CONSTRAINT \`FK_74dc99117cff3f172eb4ecbaece\` FOREIGN KEY (\`updated_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submission_status_histories\` ADD CONSTRAINT \`FK_0bbb5b6e4ad4c1acc237549256a\` FOREIGN KEY (\`submission_id\`) REFERENCES \`submissions\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submission_status_histories\` ADD CONSTRAINT \`FK_c0201ff9837c950d6b9603a9158\` FOREIGN KEY (\`actor_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submission_routing_histories\` ADD CONSTRAINT \`FK_3271fad1887c8673a5ffe1abc86\` FOREIGN KEY (\`submission_id\`) REFERENCES \`submissions\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submission_routing_histories\` ADD CONSTRAINT \`FK_a7c3944415a3211dffa2efa512d\` FOREIGN KEY (\`from_department_id\`) REFERENCES \`departments\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submission_routing_histories\` ADD CONSTRAINT \`FK_e0c40acf09a8ec7424938019136\` FOREIGN KEY (\`to_department_id\`) REFERENCES \`departments\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submission_routing_histories\` ADD CONSTRAINT \`FK_69b67b642d2d70152d8f390c00d\` FOREIGN KEY (\`from_section_id\`) REFERENCES \`sections\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submission_routing_histories\` ADD CONSTRAINT \`FK_47bce57f3f32e9df1b47e653a72\` FOREIGN KEY (\`to_section_id\`) REFERENCES \`sections\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submission_routing_histories\` ADD CONSTRAINT \`FK_42a65dfe05f67c545f823afd6e6\` FOREIGN KEY (\`from_assignee_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submission_routing_histories\` ADD CONSTRAINT \`FK_4bc1b741cf57e173af3c1a92764\` FOREIGN KEY (\`to_assignee_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submission_routing_histories\` ADD CONSTRAINT \`FK_42a89d43ee777a8790f6d648bf0\` FOREIGN KEY (\`actor_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` ADD CONSTRAINT \`FK_64075d8257292378a0c4e6e59ed\` FOREIGN KEY (\`case_id\`) REFERENCES \`cases\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` ADD CONSTRAINT \`FK_442ffd8ae5c5f206d832f6e83c7\` FOREIGN KEY (\`case_file_id\`) REFERENCES \`case_files\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` ADD CONSTRAINT \`FK_e7cc40c9a3ef546ddb23f14eced\` FOREIGN KEY (\`document_id\`) REFERENCES \`documents\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` ADD CONSTRAINT \`FK_9c3a5c5c9f3c760b9efc8a4e0db\` FOREIGN KEY (\`department_id\`) REFERENCES \`departments\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` ADD CONSTRAINT \`FK_a6acc094d1c46e8e41bf680c1d7\` FOREIGN KEY (\`section_id\`) REFERENCES \`sections\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` ADD CONSTRAINT \`FK_571370fd9fc7390045da57c7175\` FOREIGN KEY (\`created_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` ADD CONSTRAINT \`FK_3c092eb0379093a69b2f1310b5c\` FOREIGN KEY (\`assigned_to_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` ADD CONSTRAINT \`FK_ba7f3778fcc0d94ab8bb09453a7\` FOREIGN KEY (\`archived_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` ADD CONSTRAINT \`FK_9fe1787e514c1f893228112e250\` FOREIGN KEY (\`last_actor_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_department_assignments\` ADD CONSTRAINT \`FK_bf9c90c2580d994f35ba9d6f162\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_department_assignments\` ADD CONSTRAINT \`FK_7e4db8a8a27a10d96584afcd2a0\` FOREIGN KEY (\`department_id\`) REFERENCES \`departments\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_department_assignments\` ADD CONSTRAINT \`FK_7893e80bad42dcb8127760ee1d7\` FOREIGN KEY (\`assignment_request_id\`) REFERENCES \`assignment_requests\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_department_assignments\` ADD CONSTRAINT \`FK_4901969d18f1b0afc134f56989f\` FOREIGN KEY (\`assigned_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_section_assignments\` ADD CONSTRAINT \`FK_46cdf139d01045cfab6b875337a\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_section_assignments\` ADD CONSTRAINT \`FK_ca67eaccd0a2844a11ec19e8c3a\` FOREIGN KEY (\`section_id\`) REFERENCES \`sections\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_section_assignments\` ADD CONSTRAINT \`FK_263458ad1179e60fd343152462a\` FOREIGN KEY (\`assignment_request_id\`) REFERENCES \`assignment_requests\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_section_assignments\` ADD CONSTRAINT \`FK_f23972acd416fb5b139edbf254a\` FOREIGN KEY (\`assigned_by\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`user_section_assignments\` DROP FOREIGN KEY \`FK_f23972acd416fb5b139edbf254a\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_section_assignments\` DROP FOREIGN KEY \`FK_263458ad1179e60fd343152462a\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_section_assignments\` DROP FOREIGN KEY \`FK_ca67eaccd0a2844a11ec19e8c3a\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_section_assignments\` DROP FOREIGN KEY \`FK_46cdf139d01045cfab6b875337a\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_department_assignments\` DROP FOREIGN KEY \`FK_4901969d18f1b0afc134f56989f\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_department_assignments\` DROP FOREIGN KEY \`FK_7893e80bad42dcb8127760ee1d7\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_department_assignments\` DROP FOREIGN KEY \`FK_7e4db8a8a27a10d96584afcd2a0\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`user_department_assignments\` DROP FOREIGN KEY \`FK_bf9c90c2580d994f35ba9d6f162\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` DROP FOREIGN KEY \`FK_9fe1787e514c1f893228112e250\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` DROP FOREIGN KEY \`FK_ba7f3778fcc0d94ab8bb09453a7\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` DROP FOREIGN KEY \`FK_3c092eb0379093a69b2f1310b5c\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` DROP FOREIGN KEY \`FK_571370fd9fc7390045da57c7175\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` DROP FOREIGN KEY \`FK_a6acc094d1c46e8e41bf680c1d7\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` DROP FOREIGN KEY \`FK_9c3a5c5c9f3c760b9efc8a4e0db\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` DROP FOREIGN KEY \`FK_e7cc40c9a3ef546ddb23f14eced\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` DROP FOREIGN KEY \`FK_442ffd8ae5c5f206d832f6e83c7\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`submissions\` DROP FOREIGN KEY \`FK_64075d8257292378a0c4e6e59ed\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`submission_routing_histories\` DROP FOREIGN KEY \`FK_42a89d43ee777a8790f6d648bf0\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`submission_routing_histories\` DROP FOREIGN KEY \`FK_4bc1b741cf57e173af3c1a92764\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`submission_routing_histories\` DROP FOREIGN KEY \`FK_42a65dfe05f67c545f823afd6e6\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`submission_routing_histories\` DROP FOREIGN KEY \`FK_47bce57f3f32e9df1b47e653a72\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`submission_routing_histories\` DROP FOREIGN KEY \`FK_69b67b642d2d70152d8f390c00d\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`submission_routing_histories\` DROP FOREIGN KEY \`FK_e0c40acf09a8ec7424938019136\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`submission_routing_histories\` DROP FOREIGN KEY \`FK_a7c3944415a3211dffa2efa512d\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`submission_routing_histories\` DROP FOREIGN KEY \`FK_3271fad1887c8673a5ffe1abc86\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`submission_status_histories\` DROP FOREIGN KEY \`FK_c0201ff9837c950d6b9603a9158\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`submission_status_histories\` DROP FOREIGN KEY \`FK_0bbb5b6e4ad4c1acc237549256a\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`security_event_rules\` DROP FOREIGN KEY \`FK_74dc99117cff3f172eb4ecbaece\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`security_event_rules\` DROP FOREIGN KEY \`FK_a70be5e88263ef37377bb22ed29\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`security_events\` DROP FOREIGN KEY \`FK_7e1deebc96eb183a6810c12d32a\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`security_events\` DROP FOREIGN KEY \`FK_f2e269e5fd1a6754f4bd002b7a7\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`security_events\` DROP FOREIGN KEY \`FK_c2afbd54cc5b99d01a5a2c024a1\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`security_events\` DROP FOREIGN KEY \`FK_e73322b3510d572767e196061e3\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`security_events\` DROP FOREIGN KEY \`FK_e692f4beea292bb2b5568e36931\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`role_permissions\` DROP FOREIGN KEY \`FK_a731453130efd9b40d4ab5f9620\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`role_permissions\` DROP FOREIGN KEY \`FK_17022daf3f885f7d35423e9971e\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`role_permissions\` DROP FOREIGN KEY \`FK_178199805b901ccd220ab7740ec\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`permissions\` DROP FOREIGN KEY \`FK_58fae278276b7c2c6dde2bc19a5\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`permissions\` DROP FOREIGN KEY \`FK_c398f7100db3e0d9b6a6cd6beaf\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_status_histories\` DROP FOREIGN KEY \`FK_7b00a1fa0bcb6e9fe784bf8f083\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_status_histories\` DROP FOREIGN KEY \`FK_4c4bb812d4d9c3f78022c6ed358\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_routing_histories\` DROP FOREIGN KEY \`FK_1ab3b296a5d82daaf381ce8d891\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_routing_histories\` DROP FOREIGN KEY \`FK_5195d0305aa719abb55de022e98\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_routing_histories\` DROP FOREIGN KEY \`FK_731dfeaa588cf6fc10c03dca2a9\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_routing_histories\` DROP FOREIGN KEY \`FK_87a9a32a0c23ae33762e8dfad3c\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_routing_histories\` DROP FOREIGN KEY \`FK_d11b226c88b4f7df7edca03c8f9\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_routing_histories\` DROP FOREIGN KEY \`FK_5fdfab6dc2d9cf33f28fd23ee16\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_routing_histories\` DROP FOREIGN KEY \`FK_ba64037c85e22f5776cc573cf04\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_routing_histories\` DROP FOREIGN KEY \`FK_01504252c080f1d3892f1fb8a03\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_routing_histories\` DROP FOREIGN KEY \`FK_a607db1cb90319ff6ce56971fb9\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letter_routing_histories\` DROP FOREIGN KEY \`FK_e6ac72b6d7a9dbbd9913d6be999\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`documents\` DROP FOREIGN KEY \`FK_4f9a61f8b45f37256cf3c11f606\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`documents\` DROP FOREIGN KEY \`FK_9d4134d25d0d140199489da318e\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`documents\` DROP FOREIGN KEY \`FK_14371caaff44d0801b59b284166\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`documents\` DROP FOREIGN KEY \`FK_a1f222cacfdd65e4b28e7b3c9f6\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`documents\` DROP FOREIGN KEY \`FK_3ce86fbe039bdf5d9b54a5620bf\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`documents\` DROP FOREIGN KEY \`FK_24a226d1434cd9a9748d5f11959\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`documents\` DROP FOREIGN KEY \`FK_d3227ef90e211e1a7d173ab5f07\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`documents\` DROP FOREIGN KEY \`FK_a415239138695edf2df57a37737\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`documents\` DROP FOREIGN KEY \`FK_bdaacb7a919a593b4975c0350ba\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`document_versions\` DROP FOREIGN KEY \`FK_3d213e52561610b751922e36e8a\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`document_versions\` DROP FOREIGN KEY \`FK_ac75577bca976d6d581b0f459b6\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letters\` DROP FOREIGN KEY \`FK_a0155c01bd2d4b45b09e30efda8\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letters\` DROP FOREIGN KEY \`FK_2c84279c43044a2e29a72181f8d\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letters\` DROP FOREIGN KEY \`FK_b674970141b090d4304062a4b20\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letters\` DROP FOREIGN KEY \`FK_53f89a270e3db47689f1e7afcfd\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letters\` DROP FOREIGN KEY \`FK_35a13cafacec49bda083a731f18\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`incoming_letters\` DROP FOREIGN KEY \`FK_b67bfed4d43fbff5936be3dbc95\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_file_status_histories\` DROP FOREIGN KEY \`FK_dc1959bae54bcc8d2d9fa3d65be\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_file_status_histories\` DROP FOREIGN KEY \`FK_d6446958682148b7936534a66c5\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_files\` DROP FOREIGN KEY \`FK_025af5f556219c37dfb99d56cb2\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_files\` DROP FOREIGN KEY \`FK_644084a5f3bddd2601a095da83b\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_files\` DROP FOREIGN KEY \`FK_83bb87a836b6c0c83d0b0206abd\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_files\` DROP FOREIGN KEY \`FK_3807f4ad71de54ac07d3440acb4\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_status_histories\` DROP FOREIGN KEY \`FK_f152c72af5793a42e5d17ae3b7a\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_status_histories\` DROP FOREIGN KEY \`FK_1f33f408d3e4b366dabbc162d1a\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_assignment_histories\` DROP FOREIGN KEY \`FK_d8fad5549746218b55e7780b3be\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_assignment_histories\` DROP FOREIGN KEY \`FK_36d5c04c7475a7d3ccf275ae058\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_assignment_histories\` DROP FOREIGN KEY \`FK_34a4c01b7dba52718984d7eef71\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_assignment_histories\` DROP FOREIGN KEY \`FK_7074fac6d62837e15058f85b928\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_assignment_histories\` DROP FOREIGN KEY \`FK_00436f493449c466ba439667eaf\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_assignment_histories\` DROP FOREIGN KEY \`FK_ea8adbe8dbc983c184e3817f58f\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_assignment_histories\` DROP FOREIGN KEY \`FK_ac35920f0eee732a18fd99e4bdf\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`case_assignment_histories\` DROP FOREIGN KEY \`FK_0e1abbfa707f179e9a8b82e6e37\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`cases\` DROP FOREIGN KEY \`FK_3147e4d2a8d67d547a7d30e4d60\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`cases\` DROP FOREIGN KEY \`FK_4819d5b164cf2b69a409a1f3785\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`cases\` DROP FOREIGN KEY \`FK_16623a33f4933798b679f058d0b\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`cases\` DROP FOREIGN KEY \`FK_1f8f70e597f45643e54f1ce1ce0\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`cases\` DROP FOREIGN KEY \`FK_5c2435b947a8680f2fa0d847c0b\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`audit_log_integrity_checks\` DROP FOREIGN KEY \`FK_b5f7ef87102cf161c9b5a578788\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`audit_logs\` DROP FOREIGN KEY \`FK_bd2726fd31b35443f2245b93ba0\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`audit_export_logs\` DROP FOREIGN KEY \`FK_62cd7bfbc0983137841a898a268\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`audit_export_logs\` DROP FOREIGN KEY \`FK_ccf02ce6782c5755b710929288e\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`assistant_secretary_mappings\` DROP FOREIGN KEY \`FK_41c7fc16d1aacd9edb7ee11b8df\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`assistant_secretary_mappings\` DROP FOREIGN KEY \`FK_ded2030e0c7c2ea1edff2f47a38\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`assistant_secretary_mappings\` DROP FOREIGN KEY \`FK_58ea17bbf9e5b02f7ff20759f67\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`assistant_secretary_mappings\` DROP FOREIGN KEY \`FK_9195d3feb2d5258ad95c744169d\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_requests\` DROP FOREIGN KEY \`FK_dc51165b374332833bd6ff872ea\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_requests\` DROP FOREIGN KEY \`FK_7aa5c05ff5069513d7a40624b66\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_requests\` DROP FOREIGN KEY \`FK_81526caeb855d0a27d0ee759e79\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_requests\` DROP FOREIGN KEY \`FK_f2c50d4bc8b8576f5902008ddb9\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_requests\` DROP FOREIGN KEY \`FK_f54da30af87817c9947783af98d\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_requests\` DROP FOREIGN KEY \`FK_76c5b193fa06d02541c5ad344d4\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_requests\` DROP FOREIGN KEY \`FK_299ac8246a34acc8ff9dcb71cb5\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_requests\` DROP FOREIGN KEY \`FK_6c6f65b13190b6b1db45a339444\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_requests\` DROP FOREIGN KEY \`FK_bc20ea8a8fcff8d3beaaebbb49c\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_requests\` DROP FOREIGN KEY \`FK_b08320f72ee86edea6ef1161a4f\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_requests\` DROP FOREIGN KEY \`FK_a55fbddf7488a8bbf0b897a2916\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_request_status_histories\` DROP FOREIGN KEY \`FK_7dd8efc185924871aec7dfa3317\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`assignment_request_status_histories\` DROP FOREIGN KEY \`FK_ddd04d5207f714bba27dad26439\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`archives\` DROP FOREIGN KEY \`FK_6680c07629a0a59231c45586c7e\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`archives\` DROP FOREIGN KEY \`FK_665963d197ea368350612bc4111\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`archives\` DROP FOREIGN KEY \`FK_7f1e0123b206479df6265a39e4c\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`archives\` DROP FOREIGN KEY \`FK_de0d34bb3e8bc9f376902cdc8c9\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`archives\` DROP FOREIGN KEY \`FK_684b3e2c805c8ab1ae13692abff\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`archives\` DROP FOREIGN KEY \`FK_cd66a0088aee999ad249399229e\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`archive_histories\` DROP FOREIGN KEY \`FK_68e5ca9d9b255a45f9e0b2ec0fa\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`archive_histories\` DROP FOREIGN KEY \`FK_f26d719d4459048b040214d6b24\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`sections\` DROP FOREIGN KEY \`FK_7f38a2156d80a44c78ab1d654c6\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`sections\` DROP FOREIGN KEY \`FK_539ae51fa240438998b375e2b55\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`sections\` DROP FOREIGN KEY \`FK_1025a4657e506d3659e333023c9\``,
    );
    await queryRunner.query(
      `DELETE FROM \`typeorm_metadata\` WHERE \`type\` = ? AND \`name\` = ? AND \`schema\` = DATABASE() AND \`table\` = ?`,
      [
        'GENERATED_COLUMN',
        'active_responsible_section_id',
        'user_section_assignments',
      ],
    );
    await queryRunner.query(
      `DELETE FROM \`typeorm_metadata\` WHERE \`type\` = ? AND \`name\` = ? AND \`schema\` = DATABASE() AND \`table\` = ?`,
      ['GENERATED_COLUMN', 'active_user_id', 'user_section_assignments'],
    );
    await queryRunner.query(
      `DROP INDEX \`idx_user_section_assignments_user_id\` ON \`user_section_assignments\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_user_section_assignments_section_id\` ON \`user_section_assignments\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_user_section_assignments_assigned_by\` ON \`user_section_assignments\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_user_section_assignments_dates\` ON \`user_section_assignments\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_user_section_assignments_source\` ON \`user_section_assignments\``,
    );
    await queryRunner.query(
      `DROP INDEX \`uq_user_section_assignments_active_user\` ON \`user_section_assignments\``,
    );
    await queryRunner.query(
      `DROP INDEX \`uq_user_section_assignments_active_responsible_section\` ON \`user_section_assignments\``,
    );
    await queryRunner.query(
      `DROP INDEX \`uq_user_section_assignments_request\` ON \`user_section_assignments\``,
    );
    await queryRunner.query(`DROP TABLE \`user_section_assignments\``);
    await queryRunner.query(
      `DELETE FROM \`typeorm_metadata\` WHERE \`type\` = ? AND \`name\` = ? AND \`schema\` = DATABASE() AND \`table\` = ?`,
      ['GENERATED_COLUMN', 'active_user_id', 'user_department_assignments'],
    );
    await queryRunner.query(
      `DROP INDEX \`idx_user_department_assignments_user_id\` ON \`user_department_assignments\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_user_department_assignments_department_id\` ON \`user_department_assignments\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_user_department_assignments_assigned_by\` ON \`user_department_assignments\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_user_department_assignments_dates\` ON \`user_department_assignments\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_user_department_assignments_source\` ON \`user_department_assignments\``,
    );
    await queryRunner.query(
      `DROP INDEX \`uq_user_department_assignments_active_user\` ON \`user_department_assignments\``,
    );
    await queryRunner.query(
      `DROP INDEX \`uq_user_department_assignments_request\` ON \`user_department_assignments\``,
    );
    await queryRunner.query(`DROP TABLE \`user_department_assignments\``);
    await queryRunner.query(
      `DROP INDEX \`uq_submissions_submission_number\` ON \`submissions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_submissions_department_status\` ON \`submissions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_submissions_section_status\` ON \`submissions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_submissions_status_classification\` ON \`submissions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_submissions_type_status\` ON \`submissions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_submissions_case\` ON \`submissions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_submissions_case_file\` ON \`submissions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_submissions_document\` ON \`submissions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_submissions_created_by\` ON \`submissions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_submissions_assigned_to\` ON \`submissions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_submissions_submitted_at\` ON \`submissions\``,
    );
    await queryRunner.query(`DROP TABLE \`submissions\``);
    await queryRunner.query(
      `DROP INDEX \`idx_submission_routing_histories_submission\` ON \`submission_routing_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_submission_routing_histories_submission_created\` ON \`submission_routing_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_submission_routing_histories_actor\` ON \`submission_routing_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_submission_routing_histories_from_department\` ON \`submission_routing_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_submission_routing_histories_to_department\` ON \`submission_routing_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_submission_routing_histories_from_section\` ON \`submission_routing_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_submission_routing_histories_to_section\` ON \`submission_routing_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_submission_routing_histories_from_assignee\` ON \`submission_routing_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_submission_routing_histories_to_assignee\` ON \`submission_routing_histories\``,
    );
    await queryRunner.query(`DROP TABLE \`submission_routing_histories\``);
    await queryRunner.query(
      `DROP INDEX \`idx_submission_status_histories_submission\` ON \`submission_status_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_submission_status_histories_submission_created\` ON \`submission_status_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_submission_status_histories_actor\` ON \`submission_status_histories\``,
    );
    await queryRunner.query(`DROP TABLE \`submission_status_histories\``);
    await queryRunner.query(
      `DROP INDEX \`uq_security_event_rules_code\` ON \`security_event_rules\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_security_event_rules_type_active\` ON \`security_event_rules\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_security_event_rules_severity\` ON \`security_event_rules\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_security_event_rules_created_at\` ON \`security_event_rules\``,
    );
    await queryRunner.query(`DROP TABLE \`security_event_rules\``);
    await queryRunner.query(
      `DROP INDEX \`idx_security_events_type\` ON \`security_events\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_security_events_severity_status\` ON \`security_events\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_security_events_actor\` ON \`security_events\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_security_events_target\` ON \`security_events\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_security_events_department\` ON \`security_events\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_security_events_first_seen_at\` ON \`security_events\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_security_events_created_at\` ON \`security_events\``,
    );
    await queryRunner.query(`DROP TABLE \`security_events\``);
    await queryRunner.query(
      `DROP INDEX \`uq_role_permissions_role_permission\` ON \`role_permissions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_role_permissions_permission_id\` ON \`role_permissions\``,
    );
    await queryRunner.query(`DROP TABLE \`role_permissions\``);
    await queryRunner.query(
      `DROP INDEX \`uq_permissions_name\` ON \`permissions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`uq_permissions_slug\` ON \`permissions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_permissions_module_action\` ON \`permissions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_permissions_created_by\` ON \`permissions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_permissions_updated_by\` ON \`permissions\``,
    );
    await queryRunner.query(`DROP TABLE \`permissions\``);
    await queryRunner.query(
      `DROP INDEX \`idx_incoming_letter_status_histories_letter\` ON \`incoming_letter_status_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_incoming_letter_status_histories_letter_created\` ON \`incoming_letter_status_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_incoming_letter_status_histories_actor\` ON \`incoming_letter_status_histories\``,
    );
    await queryRunner.query(`DROP TABLE \`incoming_letter_status_histories\``);
    await queryRunner.query(
      `DROP INDEX \`idx_incoming_letter_routing_histories_letter\` ON \`incoming_letter_routing_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_incoming_letter_routing_histories_letter_created\` ON \`incoming_letter_routing_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_incoming_letter_routing_histories_to_department\` ON \`incoming_letter_routing_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_incoming_letter_routing_histories_to_section\` ON \`incoming_letter_routing_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_incoming_letter_routing_histories_to_case\` ON \`incoming_letter_routing_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_incoming_letter_routing_histories_actor\` ON \`incoming_letter_routing_histories\``,
    );
    await queryRunner.query(`DROP TABLE \`incoming_letter_routing_histories\``);
    await queryRunner.query(
      `DROP INDEX \`uq_documents_document_number\` ON \`documents\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_documents_classification_status\` ON \`documents\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_documents_department_status\` ON \`documents\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_documents_section_status\` ON \`documents\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_documents_incoming_letter\` ON \`documents\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_documents_case\` ON \`documents\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_documents_case_file\` ON \`documents\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_documents_created_by\` ON \`documents\``,
    );
    await queryRunner.query(`DROP TABLE \`documents\``);
    await queryRunner.query(
      `DROP INDEX \`uq_document_versions_document_version\` ON \`document_versions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`uq_document_versions_storage_key\` ON \`document_versions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_document_versions_document\` ON \`document_versions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_document_versions_uploaded_by\` ON \`document_versions\``,
    );
    await queryRunner.query(`DROP TABLE \`document_versions\``);
    await queryRunner.query(
      `DROP INDEX \`uq_incoming_letters_registry_number\` ON \`incoming_letters\``,
    );
    await queryRunner.query(
      `DROP INDEX \`uq_incoming_letters_reference_number\` ON \`incoming_letters\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_incoming_letters_received_at\` ON \`incoming_letters\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_incoming_letters_status_classification\` ON \`incoming_letters\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_incoming_letters_department_status\` ON \`incoming_letters\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_incoming_letters_section_status\` ON \`incoming_letters\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_incoming_letters_case\` ON \`incoming_letters\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_incoming_letters_assignee\` ON \`incoming_letters\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_incoming_letters_created_by\` ON \`incoming_letters\``,
    );
    await queryRunner.query(`DROP TABLE \`incoming_letters\``);
    await queryRunner.query(
      `DROP INDEX \`idx_case_file_status_histories_file\` ON \`case_file_status_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_case_file_status_histories_file_created\` ON \`case_file_status_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_case_file_status_histories_actor\` ON \`case_file_status_histories\``,
    );
    await queryRunner.query(`DROP TABLE \`case_file_status_histories\``);
    await queryRunner.query(
      `DROP INDEX \`uq_case_files_file_reference\` ON \`case_files\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_case_files_case_status\` ON \`case_files\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_case_files_category_status\` ON \`case_files\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_case_files_created_by\` ON \`case_files\``,
    );
    await queryRunner.query(`DROP TABLE \`case_files\``);
    await queryRunner.query(
      `DROP INDEX \`idx_case_status_histories_case\` ON \`case_status_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_case_status_histories_case_created\` ON \`case_status_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_case_status_histories_actor\` ON \`case_status_histories\``,
    );
    await queryRunner.query(`DROP TABLE \`case_status_histories\``);
    await queryRunner.query(
      `DROP INDEX \`idx_case_assignment_histories_case\` ON \`case_assignment_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_case_assignment_histories_case_created\` ON \`case_assignment_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_case_assignment_histories_to_assignee\` ON \`case_assignment_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_case_assignment_histories_actor\` ON \`case_assignment_histories\``,
    );
    await queryRunner.query(`DROP TABLE \`case_assignment_histories\``);
    await queryRunner.query(`DROP INDEX \`uq_cases_case_number\` ON \`cases\``);
    await queryRunner.query(
      `DROP INDEX \`idx_cases_department_status\` ON \`cases\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_cases_section_status\` ON \`cases\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_cases_assignee_status\` ON \`cases\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_cases_priority_status\` ON \`cases\``,
    );
    await queryRunner.query(`DROP INDEX \`idx_cases_opened_at\` ON \`cases\``);
    await queryRunner.query(`DROP INDEX \`idx_cases_created_by\` ON \`cases\``);
    await queryRunner.query(`DROP TABLE \`cases\``);
    await queryRunner.query(
      `DROP INDEX \`idx_audit_integrity_status\` ON \`audit_log_integrity_checks\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_audit_integrity_trigger\` ON \`audit_log_integrity_checks\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_audit_integrity_actor\` ON \`audit_log_integrity_checks\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_audit_integrity_completed_at\` ON \`audit_log_integrity_checks\``,
    );
    await queryRunner.query(`DROP TABLE \`audit_log_integrity_checks\``);
    await queryRunner.query(
      `DROP INDEX \`idx_audit_logs_user_id\` ON \`audit_logs\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_audit_logs_action\` ON \`audit_logs\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_audit_logs_entity\` ON \`audit_logs\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_audit_logs_created_at\` ON \`audit_logs\``,
    );
    await queryRunner.query(`DROP TABLE \`audit_logs\``);
    await queryRunner.query(
      `DROP INDEX \`uq_audit_export_logs_export_number\` ON \`audit_export_logs\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_audit_export_logs_requested_by\` ON \`audit_export_logs\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_audit_export_logs_department\` ON \`audit_export_logs\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_audit_export_logs_status\` ON \`audit_export_logs\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_audit_export_logs_exported_at\` ON \`audit_export_logs\``,
    );
    await queryRunner.query(`DROP TABLE \`audit_export_logs\``);
    await queryRunner.query(
      `DELETE FROM \`typeorm_metadata\` WHERE \`type\` = ? AND \`name\` = ? AND \`schema\` = DATABASE() AND \`table\` = ?`,
      [
        'GENERATED_COLUMN',
        'active_department_id',
        'assistant_secretary_mappings',
      ],
    );
    await queryRunner.query(
      `DELETE FROM \`typeorm_metadata\` WHERE \`type\` = ? AND \`name\` = ? AND \`schema\` = DATABASE() AND \`table\` = ?`,
      ['GENERATED_COLUMN', 'active_user_id', 'assistant_secretary_mappings'],
    );
    await queryRunner.query(
      `DROP INDEX \`idx_assistant_secretary_mappings_user_id\` ON \`assistant_secretary_mappings\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_assistant_secretary_mappings_department_id\` ON \`assistant_secretary_mappings\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_assistant_secretary_mappings_assigned_by\` ON \`assistant_secretary_mappings\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_assistant_secretary_mappings_dates\` ON \`assistant_secretary_mappings\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_assistant_secretary_mappings_source\` ON \`assistant_secretary_mappings\``,
    );
    await queryRunner.query(
      `DROP INDEX \`uq_assistant_secretary_mappings_active_user\` ON \`assistant_secretary_mappings\``,
    );
    await queryRunner.query(
      `DROP INDEX \`uq_assistant_secretary_mappings_active_department\` ON \`assistant_secretary_mappings\``,
    );
    await queryRunner.query(
      `DROP INDEX \`uq_assistant_secretary_mappings_request\` ON \`assistant_secretary_mappings\``,
    );
    await queryRunner.query(`DROP TABLE \`assistant_secretary_mappings\``);
    await queryRunner.query(
      `DROP INDEX \`idx_assignment_requests_user_status\` ON \`assignment_requests\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_assignment_requests_status_requested_at\` ON \`assignment_requests\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_assignment_requests_type_action\` ON \`assignment_requests\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_assignment_requests_requester\` ON \`assignment_requests\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_assignment_requests_reviewer\` ON \`assignment_requests\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_assignment_requests_evidence_verifier\` ON \`assignment_requests\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_assignment_requests_external_email\` ON \`assignment_requests\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_assignment_requests_target_department\` ON \`assignment_requests\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_assignment_requests_target_section\` ON \`assignment_requests\``,
    );
    await queryRunner.query(`DROP TABLE \`assignment_requests\``);
    await queryRunner.query(
      `DROP INDEX \`idx_assignment_request_status_history_request\` ON \`assignment_request_status_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_assignment_request_status_history_actor\` ON \`assignment_request_status_histories\``,
    );
    await queryRunner.query(
      `DROP TABLE \`assignment_request_status_histories\``,
    );
    await queryRunner.query(
      `DELETE FROM \`typeorm_metadata\` WHERE \`type\` = ? AND \`name\` = ? AND \`schema\` = DATABASE() AND \`table\` = ?`,
      ['GENERATED_COLUMN', 'active_source_id', 'archives'],
    );
    await queryRunner.query(
      `DROP INDEX \`uq_archives_archive_number\` ON \`archives\``,
    );
    await queryRunner.query(
      `DROP INDEX \`uq_archives_active_source\` ON \`archives\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_archives_source\` ON \`archives\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_archives_source_status\` ON \`archives\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_archives_status_classification\` ON \`archives\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_archives_department_status\` ON \`archives\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_archives_section_status\` ON \`archives\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_archives_archived_by\` ON \`archives\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_archives_source_created_by\` ON \`archives\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_archives_retention_until\` ON \`archives\``,
    );
    await queryRunner.query(`DROP TABLE \`archives\``);
    await queryRunner.query(
      `DROP INDEX \`idx_archive_histories_archive\` ON \`archive_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_archive_histories_archive_created\` ON \`archive_histories\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_archive_histories_actor\` ON \`archive_histories\``,
    );
    await queryRunner.query(`DROP TABLE \`archive_histories\``);
    await queryRunner.query(
      `DROP INDEX \`uq_sections_department_code\` ON \`sections\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_sections_department_id\` ON \`sections\``,
    );
    await queryRunner.query(
      `DROP INDEX \`idx_sections_is_active\` ON \`sections\``,
    );
    await queryRunner.query(`DROP TABLE \`sections\``);
  }
}
