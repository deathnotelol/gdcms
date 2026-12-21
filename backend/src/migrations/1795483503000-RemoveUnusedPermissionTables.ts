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

  public async down(): Promise<void> {
    throw new Error(
      'RemoveUnusedPermissionTables1795483503000 is intentionally irreversible; restore from backup if required.',
    );
  }
}
