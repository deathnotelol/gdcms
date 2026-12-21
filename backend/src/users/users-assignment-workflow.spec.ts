import { BadRequestException } from '@nestjs/common';

import { AuditService } from '../audit/audit.service';
import { AssistantSecretaryMapping } from '../assistant-secretary-mappings/assistant-secretary-mapping.entity/assistant-secretary-mapping.entity';
import { Department } from '../departments/department.entity/department.entity';
import { Role } from '../roles/role.entity/role.entity';
import { UserDepartmentAssignment } from '../user-department-assignments/user-department-assignment.entity/user-department-assignment.entity';
import { UserDepartmentAssignmentsService } from '../user-department-assignments/user-department-assignments.service';
import { UserSectionAssignment } from '../user-section-assignments/user-section-assignment.entity/user-section-assignment.entity';
import { UserSectionAssignmentsService } from '../user-section-assignments/user-section-assignments.service';
import { User } from './user.entity';
import { UsersService } from './users.service';

interface Harness {
  service: UsersService;
  manager: any;
  userRepository: any;
  roleRepository: any;
  departmentRepository: any;
  departmentAssignments: { assign: jest.Mock };
  sectionAssignments: { assignInitial: jest.Mock };
  audit: { createCritical: jest.Mock };
  committed: () => boolean;
}

function chainable(getOneResult: () => Promise<any>) {
  const builder: any = {};
  for (const method of [
    'leftJoinAndSelect',
    'leftJoin',
    'addSelect',
    'where',
    'andWhere',
    'setLock',
    'orderBy',
    'addOrderBy',
  ]) {
    builder[method] = jest.fn(() => builder);
  }
  builder.getOne = jest.fn(() => Promise.resolve(getOneResult()));
  builder.getCount = jest.fn(async () => 0);
  return builder;
}

function buildHarness(options: {
  roleCode?: string;
  existingUser?: User | null;
  activeSection?: any;
  activeDepartment?: any;
  activeMapping?: any;
  sectionAssignError?: Error;
} = {}): Harness {
  const roleCode = options.roleCode ?? 'officer';
  const existingUser =
    options.existingUser === undefined ? null : options.existingUser;

  const userRepository = {
    findOne: jest.fn(async () => existingUser),
    create: jest.fn((data: any) =>
      Object.assign(new User(), data, {
        id: 10,
        isActive: true,
        createdAt: new Date('2026-01-01T00:00:00Z'),
        updatedAt: new Date('2026-01-01T00:00:00Z'),
      }),
    ),
    save: jest.fn(async (user: User) => user),
    count: jest.fn(async () => 2),
  };
  const roleRepository = {
    findOne: jest.fn(async ({ where }: any) => {
      const code = where.code
        ? where.code
        : where.id === 3
          ? 'system_administrator'
          : where.id === 4
            ? 'staff'
            : roleCode;
      return { id: where.id ?? 2, code, isActive: true };
    }),
  };
  const departmentRepository = {
    findOne: jest.fn(async ({ where }: any) => ({
      id: where.id ?? 3,
      isActive: true,
    })),
  };

  const sectionRepository = {
    createQueryBuilder: jest.fn(() =>
      chainable(async () => options.activeSection ?? null),
    ),
  };
  const departmentAssignmentRepository = {
    createQueryBuilder: jest.fn(() =>
      chainable(async () => options.activeDepartment ?? null),
    ),
  };
  const mappingRepository = {
    createQueryBuilder: jest.fn(() =>
      chainable(async () => options.activeMapping ?? null),
    ),
  };

  let committed = false;
  const manager: any = {
    getRepository: jest.fn((entity: any) => {
      if (entity === User) return userRepository;
      if (entity === Role) return roleRepository;
      if (entity === Department) return departmentRepository;
      if (entity === UserSectionAssignment) return sectionRepository;
      if (entity === UserDepartmentAssignment) return departmentAssignmentRepository;
      if (entity === AssistantSecretaryMapping) return mappingRepository;
      throw new Error(`Unexpected repository request: ${entity?.name}`);
    }),
  };
  const dataSource = {
    transaction: jest.fn(async (callback: (m: any) => Promise<any>) => {
      const result = await callback(manager);
      committed = true;
      return result;
    }),
  };

  const departmentAssignments = {
    assign: jest.fn(async () => undefined),
  };
  const sectionAssignments = {
    assignInitial: jest.fn(async () => {
      if (options.sectionAssignError) {
        throw options.sectionAssignError;
      }
      return undefined;
    }),
  };
  const audit = { createCritical: jest.fn() };

  const service = new UsersService(
    userRepository as any,
    dataSource as any,
    audit as any,
    departmentAssignments as any as UserDepartmentAssignmentsService,
    sectionAssignments as any as UserSectionAssignmentsService,
  );

  return {
    service,
    manager,
    userRepository,
    roleRepository,
    departmentRepository,
    departmentAssignments,
    sectionAssignments,
    audit,
    committed: () => committed,
  };
}

function createBody(overrides: Record<string, unknown> = {}) {
  return {
    username: 'new_user',
    password: 'StrongPass123!',
    fullName: 'New User',
    departmentId: 3,
    roleId: 2,
    reason: 'Initial provisioning',
    ...overrides,
  } as any;
}

describe('Admin user provisioning and profile/ledger separation', () => {
  it('provisions Department and Section ledgers atomically for an Officer', async () => {
    const h = buildHarness({ roleCode: 'officer' });

    await h.service.create(
      createBody({ sectionId: 5, isResponsibleOfficer: true }),
      1,
    );

    expect(h.departmentAssignments.assign).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 10,
        departmentId: 3,
        reason: 'Initial provisioning',
        actorUserId: 1,
      }),
      h.manager,
    );
    expect(h.sectionAssignments.assignInitial).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 10,
        sectionId: 5,
        isResponsibleOfficer: true,
      }),
      h.manager,
    );
    expect(h.committed()).toBe(true);
  });

  it('creates ordinary Staff membership without an Officer designation', async () => {
    const h = buildHarness({ roleCode: 'staff' });

    await h.service.create(createBody({ sectionId: 5 }), 1);

    expect(h.sectionAssignments.assignInitial).toHaveBeenCalledWith(
      expect.objectContaining({
        isResponsibleOfficer: false,
      }),
      h.manager,
    );
  });

  it('creates a Staff with a Department and no Section', async () => {
    const h = buildHarness({ roleCode: 'staff' });

    const result = await h.service.create(
      createBody({ sectionId: undefined }),
      1,
    );

    expect(result).toMatchObject({ departmentId: 3, roleId: 2 });
    expect(h.departmentAssignments.assign).toHaveBeenCalledWith(
      expect.objectContaining({ departmentId: 3 }),
      h.manager,
    );
    expect(h.sectionAssignments.assignInitial).not.toHaveBeenCalled();
    expect(h.audit.createCritical).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'USER_CREATED',
        new_values: expect.objectContaining({ departmentId: 3 }),
      }),
      h.manager,
    );
    expect(h.committed()).toBe(true);
  });

  it('creates an Officer with a Department and no Section', async () => {
    const h = buildHarness({ roleCode: 'officer' });

    await h.service.create(createBody({ sectionId: undefined }), 1);

    expect(h.departmentAssignments.assign).toHaveBeenCalledWith(
      expect.objectContaining({ departmentId: 3 }),
      h.manager,
    );
    expect(h.sectionAssignments.assignInitial).not.toHaveBeenCalled();
    expect(h.audit.createCritical).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'USER_CREATED' }),
      h.manager,
    );
    expect(h.committed()).toBe(true);
  });

  it('rejects an Officer without a Department', async () => {
    const h = buildHarness({ roleCode: 'officer' });

    await expect(
      h.service.create(
        createBody({ departmentId: undefined, sectionId: undefined }),
        1,
      ),
    ).rejects.toThrow('A Department is required for Officers and Staff.');
    expect(h.departmentAssignments.assign).not.toHaveBeenCalled();
    expect(h.committed()).toBe(false);
  });

  it('rejects an invalid Department', async () => {
    const h = buildHarness({ roleCode: 'officer' });
    h.departmentRepository.findOne.mockResolvedValueOnce(null);

    await expect(
      h.service.create(createBody({ sectionId: 5 }), 1),
    ).rejects.toThrow('Invalid or inactive department');
    expect(h.departmentAssignments.assign).not.toHaveBeenCalled();
    expect(h.sectionAssignments.assignInitial).not.toHaveBeenCalled();
  });

  it('rejects a Section assignment for a non-operational role', async () => {
    const h = buildHarness({ roleCode: 'system_administrator' });

    await expect(
      h.service.create(createBody({ sectionId: 5 }), 1),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(h.sectionAssignments.assignInitial).not.toHaveBeenCalled();
  });

  it('rejects a Staff Responsible Officer designation', async () => {
    const h = buildHarness({ roleCode: 'staff' });

    await expect(
      h.service.create(
        createBody({ sectionId: 5, isResponsibleOfficer: true }),
        1,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rolls back user creation when the Section assignment fails', async () => {
    const h = buildHarness({
      roleCode: 'officer',
      sectionAssignError: new Error('responsible officer conflict'),
    });

    await expect(
      h.service.create(createBody({ sectionId: 5 }), 1),
    ).rejects.toThrow('responsible officer conflict');
    expect(h.departmentAssignments.assign).toHaveBeenCalled();
    expect(h.audit.createCritical).not.toHaveBeenCalled();
    expect(h.committed()).toBe(false);
  });

  it('rejects a Role change that contradicts an active Section assignment', async () => {
    const existing = Object.assign(new User(), {
      id: 10,
      username: 'officer_user',
      fullName: 'Officer User',
      email: null,
      departmentId: 3,
      roleId: 2,
      isActive: true,
    });
    const h = buildHarness({
      roleCode: 'officer',
      existingUser: existing,
      activeSection: {
        id: 77,
        user_id: 10,
        section_id: 5,
        is_responsible_officer: false,
        section: { id: 5, department_id: 3 },
      },
    });

    await expect(
      h.service.update(
        10,
        { roleId: 3, reason: 'Profile edit' } as any,
        1,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(h.userRepository.save).not.toHaveBeenCalled();
    expect(h.audit.createCritical).not.toHaveBeenCalled();
  });

  it('rejects a Department change that bypasses the transfer ledger', async () => {
    const existing = Object.assign(new User(), {
      id: 10,
      username: 'officer_user',
      fullName: 'Officer User',
      email: null,
      departmentId: 3,
      roleId: 2,
      isActive: true,
    });
    const h = buildHarness({
      roleCode: 'officer',
      existingUser: existing,
      activeDepartment: { id: 12, user_id: 10, department_id: 3 },
    });

    await expect(
      h.service.update(
        10,
        { departmentId: 6, reason: 'Profile edit' } as any,
        1,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(h.userRepository.save).not.toHaveBeenCalled();
  });

  it('rejects a Responsible Officer flag without an initial Section', async () => {
    const h = buildHarness({ roleCode: 'officer' });

    await expect(
      h.service.create(
        createBody({ isResponsibleOfficer: true }),
        1,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(h.sectionAssignments.assignInitial).not.toHaveBeenCalled();
    expect(h.audit.createCritical).not.toHaveBeenCalled();
    expect(h.committed()).toBe(false);
  });

  it('rejects a role change to Officer when no active Section ledger exists', async () => {
    const existing = Object.assign(new User(), {
      id: 10,
      username: 'staff_user',
      fullName: 'Staff User',
      email: null,
      departmentId: 3,
      roleId: 3,
      isActive: true,
    });
    const h = buildHarness({
      roleCode: 'officer',
      existingUser: existing,
      activeDepartment: { id: 12, user_id: 10, department_id: 3 },
      activeSection: null,
    });

    await expect(
      h.service.update(
        10,
        { roleId: 2, reason: 'Correct role' } as any,
        1,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(h.userRepository.save).not.toHaveBeenCalled();
  });

  it('cannot activate an Officer without matching active Department and Section ledgers', async () => {
    const existing = Object.assign(new User(), {
      id: 10,
      username: 'external_officer',
      fullName: 'External Officer',
      email: 'officer@example.com',
      departmentId: 3,
      roleId: 2,
      isActive: false,
    });
    const missingSection = buildHarness({
      roleCode: 'officer',
      existingUser: existing,
      activeDepartment: { id: 12, user_id: 10, department_id: 3 },
      activeSection: null,
    });

    await expect(
      missingSection.service.activate(10, 1, 'Activate Officer'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(missingSection.userRepository.save).not.toHaveBeenCalled();

    const wrongDepartment = buildHarness({
      roleCode: 'officer',
      existingUser: existing,
      activeDepartment: { id: 12, user_id: 10, department_id: 6 },
      activeSection: {
        id: 77,
        user_id: 10,
        section_id: 5,
        is_responsible_officer: false,
        section: { id: 5, department_id: 6 },
      },
    });

    await expect(
      wrongDepartment.service.activate(10, 1, 'Activate Officer'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(wrongDepartment.userRepository.save).not.toHaveBeenCalled();
  });

  it('activates an Officer only when both active ledgers match the Department pointer', async () => {
    const existing = Object.assign(new User(), {
      id: 10,
      username: 'external_officer',
      fullName: 'External Officer',
      email: 'officer@example.com',
      departmentId: 3,
      roleId: 2,
      isActive: false,
    });
    const h = buildHarness({
      roleCode: 'officer',
      existingUser: existing,
      activeDepartment: { id: 12, user_id: 10, department_id: 3 },
      activeSection: {
        id: 77,
        user_id: 10,
        section_id: 5,
        is_responsible_officer: false,
        section: { id: 5, department_id: 3, is_active: true },
      },
    });

    const result = await h.service.activate(10, 1, 'Activate Officer');

    expect(result.isActive).toBe(true);
    expect(h.audit.createCritical).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'USER_ACTIVATED' }),
      h.manager,
    );
  });

  it('cannot deactivate an Officer while an active Section assignment remains', async () => {
    const existing = Object.assign(new User(), {
      id: 10,
      username: 'officer_user',
      fullName: 'Officer User',
      email: null,
      departmentId: 3,
      roleId: 2,
      isActive: true,
    });
    const h = buildHarness({
      roleCode: 'officer',
      existingUser: existing,
      activeDepartment: { id: 12, user_id: 10, department_id: 3 },
      activeSection: {
        id: 77,
        user_id: 10,
        section_id: 5,
        is_responsible_officer: false,
        section: { id: 5, department_id: 3, is_active: true },
      },
    });

    await expect(
      h.service.deactivate(10, 1, 'Deactivate Officer'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(h.userRepository.save).not.toHaveBeenCalled();
  });

  it('cannot deactivate an Assistant Secretary while an active mapping remains', async () => {
    const existing = Object.assign(new User(), {
      id: 10,
      username: 'as_user',
      fullName: 'Assistant Secretary User',
      email: null,
      departmentId: 3,
      roleId: 2,
      isActive: true,
    });
    const h = buildHarness({
      roleCode: 'assistant_secretary',
      existingUser: existing,
      activeMapping: {
        id: 45,
        user_id: 10,
        department_id: 3,
        end_date: null,
      },
    });

    await expect(
      h.service.deactivate(10, 1, 'Deactivate Assistant Secretary'),
    ).rejects.toThrow(/mapping before deactivating/i);
    expect(h.userRepository.save).not.toHaveBeenCalled();
  });
});
