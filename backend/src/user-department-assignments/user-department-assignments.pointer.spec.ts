import { BadRequestException } from '@nestjs/common';

import { AuditService } from '../audit/audit.service';
import { Department } from '../departments/department.entity/department.entity';
import { User } from '../users/user.entity';
import { UserSectionAssignment } from '../user-section-assignments/user-section-assignment.entity/user-section-assignment.entity';
import { UserDepartmentAssignment } from './user-department-assignment.entity/user-department-assignment.entity';
import { UserDepartmentAssignmentsService } from './user-department-assignments.service';

function chainable(
  handlers: {
    getOne?: (params: Record<string, any>, callIndex: number) => any;
  },
  sharedCounter?: { value: number },
) {
  const state = { params: {} as Record<string, any>, calls: 0 };
  const builder: any = {};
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
      if (params) Object.assign(state.params, params);
      return builder;
    });
  }
  builder.getOne = jest.fn(async () => {
    const index = sharedCounter ? sharedCounter.value++ : state.calls++;
    return handlers.getOne ? handlers.getOne(state.params, index) : null;
  });
  builder.getCount = jest.fn(async () => 0);
  return builder;
}

interface HarnessOptions {
  remainingAssignment?: any;
  activeSection?: any;
  loadSavedOnSecondGet?: boolean;
}

function buildHarness(options: HarnessOptions = {}) {
  const actor = {
    id: 1,
    username: 'admin',
    fullName: 'Administrator',
    role: { code: 'system_administrator' },
  };
  const assignedUser = {
    id: 20,
    username: 'staff_user',
    fullName: 'Staff User',
    departmentId: 3,
    role: { code: 'staff' },
  };
  const currentAssignment = {
    id: 55,
    user_id: 20,
    department_id: 3,
    start_date: new Date('2026-01-01T00:00:00Z'),
    end_date: null,
    assignment_source: 'initial_setup',
    change_reason: 'initial',
    assigned_by: 1,
  };
  const savedAssignment = { ...currentAssignment, end_date: new Date() };

  const userCounter = { value: 0 };
  const assignmentCounter = { value: 0 };

  const userRepository = {
    createQueryBuilder: jest.fn(() =>
      chainable(
        {
          getOne: (_params, index) => (index === 0 ? actor : assignedUser),
        },
        userCounter,
      ),
    ),
    update: jest.fn(async () => ({ affected: 1 })),
  };
  const departmentRepository = {
    createQueryBuilder: jest.fn(() =>
      chainable({
        getOne: (params) => ({
          id: Number(params.departmentId),
          name: `Department ${params.departmentId}`,
          code: `D${params.departmentId}`,
          isActive: true,
          is_active: true,
        }),
      }),
    ),
  };
  const sectionRepository = {
    createQueryBuilder: jest.fn(() =>
      chainable({ getOne: () => options.activeSection ?? null }),
    ),
  };
  const assignmentRepository = {
    createQueryBuilder: jest.fn(() =>
      chainable(
        {
          getOne: (_params, index) => {
            if (index === 0) return currentAssignment;
            if (index === 1) {
              return options.loadSavedOnSecondGet
                ? savedAssignment
                : options.remainingAssignment ?? null;
            }
            return savedAssignment;
          },
        },
        assignmentCounter,
      ),
    ),
  };

  let committed = false;
  const manager: any = {
    getRepository: jest.fn((entity: any) => {
      if (entity === User) return userRepository;
      if (entity === Department) return departmentRepository;
      if (entity === UserSectionAssignment) return sectionRepository;
      if (entity === UserDepartmentAssignment) return assignmentRepository;
      throw new Error(`Unexpected repository request: ${entity?.name}`);
    }),
    create: jest.fn((_entity: any, data: any) => ({ ...data })),
    save: jest.fn(async (_entity: any, row: any) => ({ ...row, id: 56 })),
    createQueryBuilder: jest.fn(() => {
      const updateBuilder: any = {};
      for (const method of ['update', 'set', 'where', 'andWhere']) {
        updateBuilder[method] = jest.fn(() => updateBuilder);
      }
      updateBuilder.execute = jest.fn(async () => ({ affected: 1 }));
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
  const service = new UserDepartmentAssignmentsService(
    assignmentRepository as any,
    dataSource as any,
    audit as any,
  );

  return {
    service,
    manager,
    userRepository,
    audit,
    committed: () => committed,
  };
}

describe('Department assignment pointer invariants', () => {
  it('clears users.departmentId when the last Department assignment ends', async () => {
    const h = buildHarness();

    await h.service.endAssignment({
      assignmentId: 55,
      reason: 'Correct mistaken assignment',
      actorUserId: 1,
    });

    expect(h.userRepository.update).toHaveBeenCalledWith(
      { id: 20 },
      { departmentId: null },
    );
    expect(h.audit.createCritical).toHaveBeenCalledWith(
      expect.objectContaining({
        new_values: expect.objectContaining({
          user_department_id_before: 3,
          user_department_id_after: null,
        }),
      }),
      h.manager,
    );
    expect(h.committed()).toBe(true);
  });

  it('reconciles the pointer to a remaining active Department assignment', async () => {
    const h = buildHarness({
      remainingAssignment: {
        id: 60,
        user_id: 20,
        department_id: 7,
        end_date: null,
      },
    });

    await h.service.endAssignment({
      assignmentId: 55,
      reason: 'Close superseded row',
      actorUserId: 1,
    });

    expect(h.userRepository.update).toHaveBeenCalledWith(
      { id: 20 },
      { departmentId: 7 },
    );
  });

  it('syncs the pointer when an approved transfer creates the new ledger row', async () => {
    const h = buildHarness({ loadSavedOnSecondGet: true });

    await h.service.transfer({
      userId: 20,
      targetDepartmentId: 7,
      reason: 'Approved department transfer',
      actorUserId: 1,
    });

    expect(h.userRepository.update).toHaveBeenCalledWith(
      { id: 20 },
      { departmentId: 7 },
    );
    expect(h.committed()).toBe(true);
  });

  it('rejects Department termination while an active Section assignment remains', async () => {
    const h = buildHarness({
      activeSection: {
        id: 70,
        user_id: 20,
        section_id: 5,
        end_date: null,
        section: { id: 5, department_id: 3, is_active: true },
      },
    });

    await expect(
      h.service.endAssignment({
        assignmentId: 55,
        reason: 'Attempt to end Department first',
        actorUserId: 1,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(h.userRepository.update).not.toHaveBeenCalled();
    expect(h.audit.createCritical).not.toHaveBeenCalled();
    expect(h.committed()).toBe(false);
  });
});
