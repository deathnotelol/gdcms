import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * F35: correct seeded role descriptions to match SPEC.md (section 3).
 *
 * The original SeedRoles migration must remain untouched. This migration is
 * intentionally forward-only and idempotent: running `up` repeatedly produces
 * the same corrected descriptions. No assignment tables or generated columns
 * are changed here.
 */
const ROLE_DESCRIPTIONS: Record<string, string> = {
  system_administrator:
    'Manage system users, departments, sections, roles, and permissions; perform initial account provisioning; verify official approval evidence for external/cross-department Officer assignments and execute approved system updates; excluded from routine operational workflows and Top Secret document access.',
  executive_officer:
    'Access Top Secret information across departments according to approved security rules; excluded from routine operational workflows and normal assignment approvals.',
  assistant_secretary:
    'Approve/reject Staff assignment requests within the relevant Department; participate in approved Officer assignment workflows; access Top Secret information belonging to the relevant Department.',
  officer:
    'Supervise a Section, submit Staff assignment requests for their own Section, and perform operational work within assigned scope.',
  staff:
    'Access Cases/Case Files assigned to them and request transfer to another Section within assigned scope; cannot access arbitrary Cases, bypass assignment restrictions, or download Top Secret documents.',
};

export class AssignmentAndRoleHardening1795430000400 implements MigrationInterface {
  name = 'AssignmentAndRoleHardening1795430000400';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [code, description] of Object.entries(ROLE_DESCRIPTIONS)) {
      await queryRunner.query(
        'UPDATE `roles` SET `description` = ? WHERE `code` = ?',
        [description, code],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    void queryRunner;
    // Forward-only: reverting would restore misleading seeded descriptions.
    // Re-running `up` is safe and converges to the authoritative text above.
    return;
  }
}
