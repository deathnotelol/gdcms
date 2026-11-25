/**
 * Idempotent seed for local/login-UI testing.
 *
 * Creates one deterministic test user per role already present in the
 * `roles` table. Re-running the script never creates duplicates and never
 * modifies an existing user (password, role, or active state).
 *
 * Run with: npm run seed:test-users
 */
import * as bcrypt from 'bcrypt';

import { AppDataSource } from '../../data-source';
import { Role } from '../../roles/role.entity/role.entity';
import { User } from '../../users/user.entity';

/** Matches UsersService.create/update/changePassword exactly. */
const BCRYPT_ROUNDS = 12;
const TEST_PASSWORD = 'password';

interface SeedResult {
  role: string;
  roleCode: string;
  username: string;
  email: string;
  password: string;
  status: 'created' | 'skipped';
  detail: string;
}

function usernameForRole(code: string): string {
  return `test_${code}`;
}

function emailForRole(code: string): string {
  return `${code}@test.gdcms.local`;
}

function fullNameForRole(name: string): string {
  return `Test User - ${name}`;
}

async function seed(): Promise<void> {
  const results: SeedResult[] = [];

  await AppDataSource.transaction(async (manager) => {
    const roleRepository = manager.getRepository(Role);
    const userRepository = manager.getRepository(User);

    const roles = await roleRepository.find({
      order: { id: 'ASC' },
    });

    console.log(`Roles found: ${roles.length}`);

    for (const role of roles) {
      const username = usernameForRole(role.code);
      const email = emailForRole(role.code);

      const record = (status: SeedResult['status'], detail: string): SeedResult => ({
        role: role.name,
        roleCode: role.code,
        username,
        email,
        password: TEST_PASSWORD,
        status,
        detail,
      });

      // A role that already has any user (real or previously seeded) is left
      // untouched — this is what makes the script safely re-runnable.
      const userForRole = await userRepository.findOne({
        where: { roleId: role.id },
      });

      if (userForRole) {
        results.push(
          record('skipped', `role already has user '${userForRole.username}'`),
        );
        continue;
      }

      if (!role.isActive) {
        results.push(record('skipped', 'role is inactive'));
        continue;
      }

      // Guard both unique columns even when the role has no user yet.
      const conflictingUser = await userRepository.findOne({
        where: [{ username }, { email }],
      });

      if (conflictingUser) {
        results.push(
          record(
            'skipped',
            'seed username/email already belongs to another role',
          ),
        );
        continue;
      }

      const passwordHash = await bcrypt.hash(
        TEST_PASSWORD,
        BCRYPT_ROUNDS,
      );

      const saved = await userRepository.save(
        userRepository.create({
          username,
          password: passwordHash,
          fullName: fullNameForRole(role.name),
          email,
          roleId: role.id,
          // These columns are nullable. Deliberately left unset rather than
          // inventing a department/section assignment ledger entry.
          departmentId: null,
          isActive: true,
        }),
      );

      results.push(
        record('created', `created user #${saved.id} with role #${role.id}`),
      );
    }
  });

  const created = results.filter((item) => item.status === 'created');
  const skipped = results.filter((item) => item.status === 'skipped');

  console.log('');
  console.log('GDCMS test-user seed summary');
  console.log(
    `Database: ${process.env.DB_DATABASE} on ${process.env.DB_HOST}:${process.env.DB_PORT}`,
  );
  console.log(
    `Password hashing: bcrypt cost ${BCRYPT_ROUNDS} (same as UsersService)`,
  );
  console.log('');
  console.log(
    `Created: ${created.length} | Skipped: ${skipped.length} | Total roles: ${results.length}`,
  );
  console.log('');

  if (created.length > 0) {
    console.log('Created accounts (use these to test the login UI):');
    console.table(
      created.map(({ role, username, email, password }) => ({
        role,
        username,
        email,
        password,
      })),
    );
  }

  if (skipped.length > 0) {
    console.log('Skipped roles (already satisfied or not seedable):');
    console.table(
      skipped.map(({ roleCode, username, detail }) => ({
        roleCode,
        username,
        detail,
      })),
    );
  }
}

async function main(): Promise<void> {
  try {
    if (!AppDataSource.isInitialized) {
      await AppDataSource.initialize();
    }
    await seed();
  } catch (error) {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  } finally {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
  }
}

void main();
