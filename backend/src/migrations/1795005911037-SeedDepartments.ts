
import { MigrationInterface, QueryRunner } from 'typeorm';

export class SeedDepartments1795005911037 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO departments (name, code, unit_type) VALUES
      ('Department-1', 'department-1', 'department'),
      ('Department-2', 'department-2', 'department'),
      ('Department-3', 'department-3', 'department'),
      ('Department-4', 'department-4', 'department'),
      ('Department-5', 'department-5', 'department'),
      ('Department-6', 'department-6', 'department'),
      ('DPS Office', 'dpsoffice', 'office'),
      ('PS Office', 'psoffice', 'office'),
      ('DM Office', 'dmoffice', 'office'),
      ('UM Office', 'umoffice', 'office'),
      ('Dispatch', 'dispatch', 'office')
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM departments
      WHERE code IN (
        'department-1',
        'department-2',
        'department-3',
        'department-4',
        'department-5',
        'department-6',
        'dpsoffice',
        'psoffice',
        'dmoffice',
        'umoffice',
        'dispatch'
      )
    `);
  }
}
