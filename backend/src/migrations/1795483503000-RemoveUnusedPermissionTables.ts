import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Removes the unused dynamic Permission / Role-Permission configuration.
 *
 * Runtime authorization remains based on fixed RolesGuard metadata, domain
 * scope/classification checks, business invariants, and deny-only BLOCK rules.
 */
export class RemoveUnusedPermissionTables1795483503000
  implements MigrationInterface
{
  name = 'RemoveUnusedPermissionTables1795483503000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasPermissions = await queryRunner.hasTable('permissions');
    const hasRolePermissions = await queryRunner.hasTable('role_permissions');

    if (!hasPermissions || !hasRolePermissions) {
      throw new Error(
        'Expected permissions and role_permissions tables from Step 9 migration.',
      );
    }

    const permissionRows = await queryRunner.query(
      'SELECT COUNT(*) AS count FROM permissions',
    );
    const rolePermissionRows = await queryRunner.query(
      'SELECT COUNT(*) AS count FROM role_permissions',
    );

    const permissionCount = Number(permissionRows[0]?.count ?? 0);
    const rolePermissionCount = Number(rolePermissionRows[0]?.count ?? 0);

    if (permissionCount > 0 || rolePermissionCount > 0) {
      throw new Error(
        `Refusing to drop Permission tables because they contain data (permissions=${permissionCount}, role_permissions=${rolePermissionCount}). Export and review the data before retrying.`,
      );
    }

    // Drop the referencing table first to satisfy its FK to permissions.
    await queryRunner.query('DROP TABLE role_permissions');
    await queryRunner.query('DROP TABLE permissions');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const permissionsSql = [
      'CREATE TABLE `permissions` (',
      '  `id` int NOT NULL AUTO_INCREMENT,',
      '  `name` varchar(100) NOT NULL,',
      '  `slug` varchar(150) NOT NULL,',
      '  `module` varchar(100) NOT NULL,',
      '  `action` varchar(100) NOT NULL,',
      '  `description` text NULL,',
      '  `is_system` tinyint NOT NULL DEFAULT 0,',
      '  `is_active` tinyint NOT NULL DEFAULT 1,',
      '  `created_by` int NULL,',
      '  `updated_by` int NULL,',
      '  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),',
      '  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),',
      '  `deleted_at` datetime(6) NULL,',
      '  INDEX `idx_permissions_updated_by` (`updated_by`),',
      '  INDEX `idx_permissions_created_by` (`created_by`),',
      '  INDEX `idx_permissions_module_action` (`module`, `action`),',
      '  UNIQUE INDEX `uq_permissions_slug` (`slug`),',
      '  UNIQUE INDEX `uq_permissions_name` (`name`),',
      '  PRIMARY KEY (`id`)',
      ') ENGINE=InnoDB',
    ].join(' ');
    await queryRunner.query(permissionsSql);

    const rolePermissionsSql = [
      'CREATE TABLE `role_permissions` (',
      '  `id` int NOT NULL AUTO_INCREMENT,',
      '  `role_id` int NOT NULL,',
      '  `permission_id` int NOT NULL,',
      '  `created_by` int NULL,',
      '  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),',
      '  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),',
      '  INDEX `idx_role_permissions_permission_id` (`permission_id`),',
      '  UNIQUE INDEX `uq_role_permissions_role_permission` (`role_id`, `permission_id`),',
      '  PRIMARY KEY (`id`)',
      ') ENGINE=InnoDB',
    ].join(' ');
    await queryRunner.query(rolePermissionsSql);

    await queryRunner.query(
      'ALTER TABLE `permissions` ADD CONSTRAINT `FK_c398f7100db3e0d9b6a6cd6beaf` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE NO ACTION',
    );
    await queryRunner.query(
      'ALTER TABLE `permissions` ADD CONSTRAINT `FK_58fae278276b7c2c6dde2bc19a5` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE NO ACTION',
    );
    await queryRunner.query(
      'ALTER TABLE `role_permissions` ADD CONSTRAINT `FK_178199805b901ccd220ab7740ec` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE RESTRICT ON UPDATE NO ACTION',
    );
    await queryRunner.query(
      'ALTER TABLE `role_permissions` ADD CONSTRAINT `FK_17022daf3f885f7d35423e9971e` FOREIGN KEY (`permission_id`) REFERENCES `permissions`(`id`) ON DELETE RESTRICT ON UPDATE NO ACTION',
    );
    await queryRunner.query(
      'ALTER TABLE `role_permissions` ADD CONSTRAINT `FK_a731453130efd9b40d4ab5f9620` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE NO ACTION',
    );
  }
}
