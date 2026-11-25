
import { MigrationInterface, QueryRunner } from 'typeorm';

export class SeedRoles1795019000000 implements MigrationInterface {
  name = 'SeedRoles1795019000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO roles (name, code, description) VALUES
      (
        'System Administrator',
        'system_administrator',
        'Manage users and system configuration'
      ),
      (
        'Executive Officer',
        'executive_officer',
        'View documents and cases across all departments and offices'
      ),
      (
        'Assistant Secretary',
        'assistant_secretary',
        'Manage documents and cases within assigned department or office'
      ),
      (
        'Officer',
        'officer',
        'Review and approve submissions within assigned department or office'
      ),
      (
        'Staff',
        'staff',
        'Register cases and manage documents within assigned department or office'
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM roles
      WHERE code IN (
        'system_administrator',
        'executive_officer',
        'assistant_secretary',
        'officer',
        'staff'
      )
    `);
  }
}
