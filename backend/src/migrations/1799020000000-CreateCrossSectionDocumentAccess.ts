import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCrossSectionDocumentAccess1799020000000 implements MigrationInterface {
  name = 'CreateCrossSectionDocumentAccess1799020000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable('cross_section_document_access_requests')) {
      return;
    }
    await queryRunner.query([
      'CREATE TABLE `cross_section_document_access_requests` (',
      '`id` int NOT NULL AUTO_INCREMENT,',
      '`document_id` int NOT NULL,',
      '`department_id` int NOT NULL,',
      '`owner_section_id` int NOT NULL,',
      '`requester_section_id` int NOT NULL,',
      '`requested_by` int NOT NULL,',
      "`status` enum('pending','approved','rejected','revoked') NOT NULL DEFAULT 'pending',",
      '`granted_days` int NOT NULL,',
      '`reason` varchar(500) NOT NULL,',
      '`reviewed_by` int NULL,',
      '`reviewed_at` datetime(6) NULL,',
      '`decision_reason` varchar(500) NULL,',
      '`expires_at` datetime(6) NULL,',
      '`renewal_of_id` int NULL,',
      '`revoked_by` int NULL,',
      '`revoked_at` datetime(6) NULL,',
      '`revocation_reason` varchar(500) NULL,',
      '`created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),',
      'PRIMARY KEY (`id`),',
      'INDEX `idx_cross_access_document_status` (`document_id`, `status`),',
      'INDEX `idx_cross_access_requester_status` (`requested_by`, `status`),',
      'INDEX `idx_cross_access_owner_section_status` (`owner_section_id`, `status`),',
      'INDEX `idx_cross_access_parent` (`renewal_of_id`),',
      'CONSTRAINT `fk_cross_access_document` FOREIGN KEY (`document_id`) REFERENCES `documents` (`id`) ON DELETE RESTRICT,',
      'CONSTRAINT `fk_cross_access_department` FOREIGN KEY (`department_id`) REFERENCES `departments` (`id`) ON DELETE RESTRICT,',
      'CONSTRAINT `fk_cross_access_owner_section` FOREIGN KEY (`owner_section_id`) REFERENCES `sections` (`id`) ON DELETE RESTRICT,',
      'CONSTRAINT `fk_cross_access_requester_section` FOREIGN KEY (`requester_section_id`) REFERENCES `sections` (`id`) ON DELETE RESTRICT,',
      'CONSTRAINT `fk_cross_access_requester` FOREIGN KEY (`requested_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,',
      'CONSTRAINT `fk_cross_access_reviewer` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT,',
      'CONSTRAINT `fk_cross_access_renewal` FOREIGN KEY (`renewal_of_id`) REFERENCES `cross_section_document_access_requests` (`id`) ON DELETE RESTRICT,',
      'CONSTRAINT `fk_cross_access_revoker` FOREIGN KEY (`revoked_by`) REFERENCES `users` (`id`) ON DELETE RESTRICT',
      ') ENGINE=InnoDB',
    ].join('\n'));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS `cross_section_document_access_requests`');
  }
}
