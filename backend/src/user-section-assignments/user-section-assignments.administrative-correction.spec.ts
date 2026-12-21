import {
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';

import { AssistantSecretaryMapping } from '../assistant-secretary-mappings/assistant-secretary-mapping.entity/assistant-secretary-mapping.entity';
import { AuditService } from '../audit/audit.service';
import { Section } from '../sections/section.entity/section.entity';
import { User } from '../users/user.entity';
import { UserDepartmentAssignment } from '../user-department-assignments/user-department-assignment.entity/user-department-assignment.entity';
import { UserSectionAssignment } from './user-section-assignment.entity/user-section-assignment.entity';
import { UserSectionAssignmentsService } from './user-section-assignments.service';

interface ChainableQuery {
  [key: string]: any;
}

function chainable(handlers: {
  getOne?: (params: Record<string, any>) => any;
  getMany?: (params: Record<string, any>) => any[];
}) {
  const state = { params: {} as Record<string, any> };
  const builder: ChainableQuery = {};
  for (const method of [
    'leftJoinAndSelect',
    'leftJoin',
    'addSelect',
    'setLock',
    'orderBy',
    'addOrderBy',
  ]) {
    builder[method] = jest.fn(() => builder);
  }
  for (const method of ['where', 'andWhere']) {
    builder[method] = jest.fn((_sql: string, params?: Record<string, any>) => {
      if (params) {
        Object.assign(state.params, params);
      }
      return builder;
    });
  }
  builder.getOne = jest.fn(async () =>
    handlers.getOne ? handlers.getOne(state.params) : null,
  );
  builder.getMany = jest.fn(async () =>
    handlers.getMany ? handlers.getMany(state.params) : [],
  );
  builder.getCount = jest.fn(async () => 0);
  return builder;
}

interface HarnessOptions {
  actorRole?: string;
  section?: Partial<Section>;
  users?: Record<number, { roleCode: string; departmentId: number }>;
  currentRows?: any[];
  activeMapping?: any;
  activeDepartment?: any;
  activeDepartmentsByUser?: Record<number, any>;
  saveError?: Error;
}

function buildHarness(options: HarnessOptions = {}) {
  const actorRole = options.actorRole ?? 'system_administrator';
  const section = {
    id: 5,
    name: 'e-Gov',
    code: 'EGOV',
    department_id: 3,
    is_active: true,
    ...options.section,
  };
  const users = options.users ?? {
    1: { roleCode: actorRole, departmentId: 3 },
    11: { roleCode: 'officer', departmentId: 3 },
    12: { roleCode: 'staff', departmentId: 3 },
  };

  const userRepository = {
    createQueryBuilder: jest.fn(() =>
      chainable({
        getOne: ({ userId }: any) => {
          const user = users[Number(userId)];
          if (!user) return null;
          return {
            id: Number(userId),
            username: `user_${userId}`,
            fullName: `User ${userId}`,
            departmentId: user.departmentId,
            role: { code: user.roleCode },
          };
        },
      }),
    ),
  };
  const sectionRepository = {
    createQueryBuilder: jest.fn(() =>
      chainable({ getOne: () => section }),
    ),
  };
  const mappingRepository = {
    createQueryBuilder: jest.fn(() =>
      chainable({ getOne: () => options.activeMapping ?? null }),
    ),
  };
  const departmentAssignmentRepository = {
    createQueryBuilder: jest.fn(() =>
      chainable({
        getOne: ({ userId }: any) => {
          const id = Number(userId);
          if (
            options.activeDepartmentsByUser &&
            Object.prototype.hasOwnProperty.call(options.activeDepartmentsByUser, id)
          ) {
            return options.activeDepartmentsByUser[id];
          }

          return options.activeDepartment === undefined
            ? { id: 90, user_id: 11, department_id: 3, end_date: null }
            : options.activeDepartment;
        },
      }),
    ),
  };

  let savedRows: any[] = [];
  const assignmentRepository = {
    createQueryBuilder: jest.fn(() =>
      chainable({
        getMany: () => options.currentRows ?? [],
        getOne: ({ id }: any) =>
          savedRows.find((row) => Number(row.id) === Number(id)) ??
          (options.currentRows ?? []).find(
            (row) => Number(row.id) === Number(id),
          ) ??
          savedRows[0],
      }),
    ),
  };

  let committed = false;
  const updateCalls: any[] = [];
  const manager: any = {
    getRepository: jest.fn((entity: any) => {
      if (entity === User) return userRepository;
      if (entity === Section) return sectionRepository;
      if (entity === AssistantSecretaryMapping) return mappingRepository;
      if (entity === UserDepartmentAssignment) return departmentAssignmentRepository;
      if (entity === UserSectionAssignment) return assignmentRepository;
      throw new Error(`Unexpected repository request: ${entity?.name}`);
    }),
    create: jest.fn((_entity: any, data: any) => ({ ...data })),
    save: jest.fn(async (_entity: any, row: any) => {
      if (options.saveError) {
        throw options.saveError;
      }
      const saved = { ...row, id: 100 + savedRows.length };
      savedRows.push(saved);
      return saved;
    }),
    createQueryBuilder: jest.fn(() => {
      const updateBuilder: any = {};
      for (const method of ['update', 'set', 'where', 'andWhere']) {
        updateBuilder[method] = jest.fn(() => updateBuilder);
      }
      updateBuilder.execute = jest.fn(async () => {
        updateCalls.push(updateBuilder);
        return { affected: 1 };
      });
      return updateBuilder;
    }),
  };
  const dataSource = {
    transaction: jest.fn(async (callback: (m: any) => Promise<any>) => {
      const result = await callback(manager);
      committed = true;
      return result;
    }),
  };
  const audit = { createCritical: jest.fn() };
  const service = new UserSectionAssignmentsService(
    assignmentRepository as any,
    dataSource as any,
    audit as any,
  );

  return {
    service,
    manager,
    updateCalls,
    audit,
    committed: () => committed,
    savedRows: () => savedRows,
  };
}

function input(overrides: Record<string, any> = {}) {
  return {
    sectionId: 5,
    assignments: [
      { userId: 11, isResponsibleOfficer: true },
      { userId: 12, isResponsibleOfficer: false },
    ],
    reason: 'Correct mistaken roster',
    actorUserId: 1,
    ...overrides,
  };
}

describe('UserSectionAssignmentsService.administrativeCorrection', () => {
  it('closes the old roster and creates administrative_correction rows with audit snapshots', async () => {
    const h = buildHarness({
      currentRows: [
        {
          id: 1,
          user_id: 11,
          section_id: 5,
          start_date: new Date('2026-01-01T00:00:00Z'),
          end_date: null,
          is_responsible_officer: false,
          assignment_source: 'initial_setup',
          change_reason: 'initial',
          assignment_request_id: null,
          assigned_by: 1,
          section: { id: 5, name: 'e-Gov', code: 'EGOV' },
        },
        {
          id: 2,
          user_id: 12,
          section_id: 5,
          start_date: new Date('2026-01-01T00:00:00Z'),
          end_date: null,
          is_responsible_officer: false,
          assignment_source: 'initial_setup',
          change_reason: 'initial',
          assignment_request_id: null,
          assigned_by: 1,
          section: { id: 5, name: 'e-Gov', code: 'EGOV' },
        },
      ],
    });

    const result = await h.service.administrativeCorrection(input());

    expect(h.updateCalls).toHaveLength(2);
    expect(h.manager.create).toHaveBeenCalledTimes(2);
    for (const call of h.manager.create.mock.calls) {
      expect(call[1]).toMatchObject({
        section_id: 5,
        end_date: null,
        assignment_source: 'administrative_correction',
        assignment_request_id: null,
        assigned_by: 1,
        change_reason: 'Correct mistaken roster',
      });
    }
    expect(h.audit.createCritical).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'USER_SECTION_ADMINISTRATIVE_CORRECTION',
        old_values: expect.objectContaining({ assignments: expect.any(Array) }),
        new_values: expect.objectContaining({ assignments: expect.any(Array) }),
      }),
      h.manager,
    );
    expect(result).toHaveLength(2);
    expect(h.committed()).toBe(true);
  });

  it('requires exactly one Responsible Officer and at least one Staff for an active Section', async () => {
    const noOfficer = buildHarness();
    await expect(
      noOfficer.service.administrativeCorrection(
        input({
          assignments: [
            { userId: 11, isResponsibleOfficer: false },
            { userId: 12, isResponsibleOfficer: false },
          ],
        }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    const noStaff = buildHarness({
      users: {
        1: { roleCode: 'system_administrator', departmentId: 3 },
        11: { roleCode: 'officer', departmentId: 3 },
        13: { roleCode: 'officer', departmentId: 3 },
      },
    });
    await expect(
      noStaff.service.administrativeCorrection(
        input({ assignments: [{ userId: 11, isResponsibleOfficer: true }] }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses to pull a user out of another active Section', async () => {
    const h = buildHarness({
      currentRows: [
        {
          id: 9,
          user_id: 11,
          section_id: 8,
          is_responsible_officer: false,
          end_date: null,
          section: { id: 8, is_active: true },
        },
      ],
    });

    await expect(h.service.administrativeCorrection(input())).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(h.updateCalls).toHaveLength(0);
  });

  it('protects active Assistant Secretary mappings and Department pointer mismatches', async () => {
    const mapped = buildHarness({ activeMapping: { id: 3, user_id: 11 } });
    await expect(
      mapped.service.administrativeCorrection(input()),
    ).rejects.toBeInstanceOf(BadRequestException);

    const mismatched = buildHarness({
      activeDepartment: { id: 91, user_id: 11, department_id: 6 },
    });
    await expect(
      mismatched.service.administrativeCorrection(input()),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('retains current members without an active Department ledger row but still requires one for new members', async () => {
    const existing = buildHarness({
      section: { id: 5, is_active: false },
      currentRows: [
        {
          id: 1,
          user_id: 11,
          section_id: 5,
          end_date: null,
          is_responsible_officer: false,
          section: { id: 5, is_active: false },
        },
        {
          id: 2,
          user_id: 12,
          section_id: 5,
          end_date: null,
          is_responsible_officer: false,
          section: { id: 5, is_active: false },
        },
      ],
      activeDepartmentsByUser: { 11: null, 12: null },
    });

    await expect(
      existing.service.administrativeCorrection(input()),
    ).resolves.toHaveLength(2);
    expect(existing.updateCalls).toHaveLength(2);

    const added = buildHarness({
      users: {
        1: { roleCode: 'system_administrator', departmentId: 3 },
        11: { roleCode: 'officer', departmentId: 3 },
        13: { roleCode: 'staff', departmentId: 3 },
      },
      activeDepartmentsByUser: {
        11: { id: 91, user_id: 11, department_id: 3, end_date: null },
        13: null,
      },
    });

    await expect(
      added.service.administrativeCorrection(
        input({
          assignments: [
            { userId: 11, isResponsibleOfficer: true },
            { userId: 13, isResponsibleOfficer: false },
          ],
        }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(added.updateCalls).toHaveLength(0);
    expect(added.manager.create).not.toHaveBeenCalled();
  });

  it('restricts the correction to the System Administrator', async () => {
    const h = buildHarness({ actorRole: 'staff' });
    await expect(h.service.administrativeCorrection(input())).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('does not commit when a replacement row cannot be saved', async () => {
    const h = buildHarness({
      saveError: new Error('duplicate active user'),
      currentRows: [
        {
          id: 1,
          user_id: 11,
          section_id: 5,
          end_date: null,
          is_responsible_officer: false,
          section: { id: 5, is_active: true },
        },
        {
          id: 2,
          user_id: 12,
          section_id: 5,
          end_date: null,
          is_responsible_officer: false,
          section: { id: 5, is_active: true },
        },
      ],
    });

    await expect(h.service.administrativeCorrection(input())).rejects.toThrow(
      'duplicate active user',
    );
    expect(h.updateCalls).toHaveLength(2);
    expect(h.savedRows()).toHaveLength(0);
    expect(h.audit.createCritical).not.toHaveBeenCalled();
    expect(h.committed()).toBe(false);
  });

  it('does not rewrite history when the submitted roster is unchanged', async () => {
    const h = buildHarness({
      currentRows: [
        {
          id: 1,
          user_id: 11,
          section_id: 5,
          end_date: null,
          is_responsible_officer: true,
          section: { id: 5, is_active: true },
        },
        {
          id: 2,
          user_id: 12,
          section_id: 5,
          end_date: null,
          is_responsible_officer: false,
          section: { id: 5, is_active: true },
        },
      ],
    });

    const result = await h.service.administrativeCorrection(input());

    expect(result).toHaveLength(2);
    expect(h.updateCalls).toHaveLength(0);
    expect(h.manager.create).not.toHaveBeenCalled();
    expect(h.audit.createCritical).not.toHaveBeenCalled();
  });

  it('allows an Administrator to correct an inactive Section roster', async () => {
    const h = buildHarness({ section: { id: 5, is_active: false } });

    const result = await h.service.administrativeCorrection(
      input({ assignments: [{ userId: 11, isResponsibleOfficer: true }] }),
    );

    expect(result).toHaveLength(1);
    expect(h.manager.create).toHaveBeenCalledTimes(1);
    expect(h.audit.createCritical).toHaveBeenCalled();
  });

  it('designates an existing assigned Officer without deleting the old row', async () => {
    const h = buildHarness({
      currentRows: [
        {
          id: 1,
          user_id: 11,
          section_id: 5,
          end_date: null,
          is_responsible_officer: false,
          section: { id: 5, is_active: true },
        },
        {
          id: 2,
          user_id: 12,
          section_id: 5,
          end_date: null,
          is_responsible_officer: false,
          section: { id: 5, is_active: true },
        },
      ],
    });

    await h.service.administrativeCorrection(input());

    expect(h.updateCalls).toHaveLength(2);
    expect(h.manager.create).toHaveBeenCalledTimes(2);
    expect(h.audit.createCritical).toHaveBeenCalledWith(
      expect.objectContaining({
        old_values: expect.objectContaining({ assignments: expect.any(Array) }),
        new_values: expect.objectContaining({
          assignments: expect.arrayContaining([
            expect.objectContaining({ is_responsible_officer: true }),
          ]),
        }),
      }),
      h.manager,
    );
  });

  it('requires a reason for an administrative correction', async () => {
    const h = buildHarness();

    await expect(
      h.service.administrativeCorrection(input({ reason: '   ' })),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(h.updateCalls).toHaveLength(0);
    expect(h.manager.create).not.toHaveBeenCalled();
  });

  it('rejects a cross-Department user and a non-Officer Responsible Officer', async () => {
    const wrongDepartment = buildHarness({
      users: {
        1: { roleCode: 'system_administrator', departmentId: 3 },
        11: { roleCode: 'officer', departmentId: 3 },
        12: { roleCode: 'staff', departmentId: 6 },
      },
    });
    await expect(
      wrongDepartment.service.administrativeCorrection(input()),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(wrongDepartment.updateCalls).toHaveLength(0);

    const staffResponsible = buildHarness();
    await expect(
      staffResponsible.service.administrativeCorrection(
        input({
          assignments: [
            { userId: 11, isResponsibleOfficer: false },
            { userId: 12, isResponsibleOfficer: true },
          ],
        }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(staffResponsible.manager.create).not.toHaveBeenCalled();
  });

  it('promotes an existing Officer in an inactive Section without deleting history', async () => {
    const h = buildHarness({
      section: { id: 5, is_active: false },
      currentRows: [
        {
          id: 1,
          user_id: 11,
          section_id: 5,
          start_date: new Date('2026-01-01T00:00:00Z'),
          end_date: null,
          is_responsible_officer: false,
          section: { id: 5, name: 'e-Gov', code: 'EGOV', is_active: false },
        },
        {
          id: 2,
          user_id: 12,
          section_id: 5,
          start_date: new Date('2026-01-01T00:00:00Z'),
          end_date: null,
          is_responsible_officer: false,
          section: { id: 5, name: 'e-Gov', code: 'EGOV', is_active: false },
        },
      ],
    });

    const result = await h.service.administrativeCorrection(input());

    expect(h.updateCalls).toHaveLength(2);
    expect(h.manager.create).toHaveBeenCalledTimes(2);
    expect(result).toHaveLength(2);
    expect(h.audit.createCritical).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'USER_SECTION_ADMINISTRATIVE_CORRECTION',
        old_values: expect.objectContaining({
          assignments: expect.arrayContaining([
            expect.objectContaining({ is_responsible_officer: false }),
          ]),
        }),
        new_values: expect.objectContaining({
          assignments: expect.arrayContaining([
            expect.objectContaining({
              user_id: 11,
              is_responsible_officer: true,
            }),
          ]),
        }),
      }),
      h.manager,
    );
  });

  it('rejects duplicate and invalid users in a submitted roster', async () => {
    const duplicate = buildHarness();
    await expect(
      duplicate.service.administrativeCorrection(
        input({
          assignments: [
            { userId: 11, isResponsibleOfficer: true },
            { userId: 11, isResponsibleOfficer: false },
            { userId: 12, isResponsibleOfficer: false },
          ],
        }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    const invalid = buildHarness();
    await expect(
      invalid.service.administrativeCorrection(
        input({
          assignments: [
            { userId: 11, isResponsibleOfficer: true },
            { userId: 999, isResponsibleOfficer: false },
            { userId: 12, isResponsibleOfficer: false },
          ],
        }),
      ),
    ).rejects.toThrow();
    expect(invalid.updateCalls).toHaveLength(0);
    expect(invalid.manager.create).not.toHaveBeenCalled();
  });
});
