import { ForbiddenException } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';

import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles/roles.guard';
import { AssistantSecretaryMapping } from '../assistant-secretary-mappings/assistant-secretary-mapping.entity/assistant-secretary-mapping.entity';
import { AuditService } from '../audit/audit.service';
import { Section } from '../sections/section.entity/section.entity';
import { User } from '../users/user.entity';
import { UserDepartmentAssignment } from '../user-department-assignments/user-department-assignment.entity/user-department-assignment.entity';
import { UserSectionAssignment } from './user-section-assignment.entity/user-section-assignment.entity';
import { UserSectionAssignmentsController } from './user-section-assignments.controller';
import { UserSectionAssignmentsService } from './user-section-assignments.service';

interface ChainableQuery {
  [key: string]: any;
  sql: string[];
  params: Record<string, any>;
}

function chainable(handlers: {
  getOne?: (params: Record<string, any>) => any;
  getMany?: (params: Record<string, any>) => any[];
}) {
  const builder: ChainableQuery = {
    sql: [],
    params: {},
  };

  for (const method of [
    'leftJoinAndSelect',
    'leftJoin',
    'addSelect',
    'setLock',
    'orderBy',
    'addOrderBy',
    'select',
  ]) {
    builder[method] = jest.fn(() => builder);
  }
  for (const method of ['where', 'andWhere']) {
    builder[method] = jest.fn((sql: string, params?: Record<string, any>) => {
      builder.sql.push(sql);
      if (params) {
        Object.assign(builder.params, params);
      }
      return builder;
    });
  }
  builder.getOne = jest.fn(async () =>
    handlers.getOne ? handlers.getOne(builder.params) : null,
  );
  builder.getMany = jest.fn(async () =>
    handlers.getMany ? handlers.getMany(builder.params) : [],
  );
  builder.getCount = jest.fn(async () => 0);

  return builder;
}

interface HarnessOptions {
  actorRole?: string;
  section?: Partial<Section>;
  candidates?: any[];
  activeDepartmentUserIds?: number[];
  mappedUserIds?: number[];
  activeSectionRows?: any[];
  rosterRows?: any[];
}

function buildHarness(options: HarnessOptions = {}) {
  const actorRole = options.actorRole ?? 'system_administrator';
  const section = {
    id: 5,
    name: 'e-Government',
    code: 'EGOV',
    department_id: 6,
    is_active: false,
    ...options.section,
  };

  const userRepository = {
    createQueryBuilder: jest.fn(() =>
      chainable({
        getOne: ({ userId }: any) =>
          Number(userId) === 1
            ? {
                id: 1,
                username: 'admin',
                fullName: 'Admin',
                departmentId: 6,
                role: { code: actorRole },
              }
            : null,
        getMany: () => options.candidates ?? [],
      }),
    ),
  };
  const sectionRepository = {
    createQueryBuilder: jest.fn(() =>
      chainable({ getOne: () => section }),
    ),
  };
  const departmentAssignmentRepository = {
    createQueryBuilder: jest.fn(() =>
      chainable({
        getMany: () =>
          (options.activeDepartmentUserIds ?? [11, 12, 13, 14]).map(
            (userId) => ({ id: userId, user_id: userId, department_id: 6 }),
          ),
      }),
    ),
  };
  const mappingRepository = {
    createQueryBuilder: jest.fn(() =>
      chainable({
        getMany: () =>
          (options.mappedUserIds ?? []).map((userId) => ({
            id: userId,
            user_id: userId,
          })),
      }),
    ),
  };
  const managerAssignmentRepository = {
    createQueryBuilder: jest.fn(() =>
      chainable({ getMany: () => options.activeSectionRows ?? [] }),
    ),
  };
  const rosterBuilder = chainable({ getMany: () => options.rosterRows ?? [] });
  const assignmentRepository = {
    manager: {
      getRepository: jest.fn((entity: any) => {
        if (entity === User) return userRepository;
        if (entity === Section) return sectionRepository;
        if (entity === UserDepartmentAssignment) return departmentAssignmentRepository;
        if (entity === AssistantSecretaryMapping) return mappingRepository;
        if (entity === UserSectionAssignment) return managerAssignmentRepository;
        throw new Error(`Unexpected repository request: ${entity?.name}`);
      }),
    },
    createQueryBuilder: jest.fn(() => rosterBuilder),
  };

  const service = new UserSectionAssignmentsService(
    assignmentRepository as any,
    {} as any,
    { createCritical: jest.fn() } as unknown as AuditService,
  );

  return {
    service,
    rosterBuilder,
    userRepository,
    managerAssignmentRepository,
  };
}

function user(
  id: number,
  roleCode: string,
  departmentId = 6,
  isActive = true,
) {
  return {
    id,
    username: `user_${id}`,
    fullName: `User ${id}`,
    email: `user_${id}@example.test`,
    departmentId,
    isActive,
    role: { code: roleCode },
  };
}

function rosterRow(
  id: number,
  userId: number,
  responsible = false,
  endDate: Date | null = null,
) {
  return {
    id,
    user_id: userId,
    user: user(userId, userId === 11 ? 'officer' : 'staff'),
    section_id: 5,
    start_date: new Date('2026-01-01T00:00:00Z'),
    end_date: endDate,
    is_responsible_officer: responsible,
    assignment_source: 'initial_setup',
  };
}

function actor(roleCode: string) {
  return { userId: 1, roleCode, departmentId: 6 };
}

describe('administrative correction options', () => {
  describe('controller authorization', () => {
    it.each([
      'administrativeCorrection',
      'correctionRoster',
      'correctionCandidates',
    ])(
      '%s is System Administrator only',
      (method) => {
        const handler = (UserSectionAssignmentsController.prototype as any)[
          method
        ];

        expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toContain(
          RolesGuard,
        );
        expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual([
          'system_administrator',
        ]);
      },
    );
  });

  describe('roster loading', () => {
    it('returns the active roster with the existing Officer and Staff', async () => {
      const h = buildHarness({
        rosterRows: [
          rosterRow(1, 11),
          rosterRow(2, 12),
          rosterRow(3, 13, false, new Date('2026-02-01T00:00:00Z')),
        ],
      });

      const result = await h.service.findAdministrativeRoster(
        actor('system_administrator'),
        5,
      );

      expect(h.rosterBuilder.sql).toContain('assignment.end_date IS NULL');
      expect(result.section).toMatchObject({
        id: 5,
        department_id: 6,
        is_active: false,
      });
      expect(result.members.map((member) => member.user?.id)).toEqual([
        11, 12,
      ]);
      expect(result.members[0]).toMatchObject({
        assignment_id: 1,
        is_responsible_officer: false,
        assignment_source: 'initial_setup',
      });
    });

    it('rejects a non-Administrator actor', async () => {
      const h = buildHarness();

      await expect(
        h.service.findAdministrativeRoster(actor('officer'), 5),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('candidate search', () => {
    const candidates = [
      user(11, 'officer'),
      user(12, 'staff'),
      user(13, 'staff'),
      user(14, 'staff', 7),
      user(15, 'staff', 6, false),
    ];

    it('keeps the already assigned Officer selectable as RO candidate', async () => {
      const h = buildHarness({
        candidates,
        activeSectionRows: [
          { id: 1, user_id: 11, section_id: 5, section: { id: 5, is_active: false } },
          { id: 2, user_id: 12, section_id: 5, section: { id: 5, is_active: false } },
        ],
      });

      const result = await h.service.findAdministrativeCandidates(
        actor('system_administrator'),
        5,
      );
      const officer = result.candidates.find(
        (candidate) => candidate.user?.id === 11,
      );

      expect(officer).toMatchObject({
        is_current_member: true,
        assignment_id: 1,
      });
      expect(result.candidates.map((candidate) => candidate.user?.id)).toEqual([
        11, 12, 13,
      ]);
    });

    it('returns additional Officers and Staff with a Department but no Section', async () => {
      const h = buildHarness({
        candidates: [user(21, 'officer'), user(22, 'staff')],
        activeDepartmentUserIds: [21, 22],
      });

      const result = await h.service.findAdministrativeCandidates(
        actor('system_administrator'),
        5,
      );

      expect(result.candidates.map((candidate) => candidate.user?.id)).toEqual([
        21, 22,
      ]);
      expect(result.candidates.map((candidate) => candidate.user?.roleCode)).toEqual([
        'officer',
        'staff',
      ]);
      expect(result.candidates.every((candidate) => !candidate.is_current_member)).toBe(
        true,
      );
    });

    it('returns no addable candidates when the Department has none eligible', async () => {
      const h = buildHarness({
        candidates: [
          user(11, 'officer'),
          user(12, 'staff'),
          user(13, 'officer', 7),
          user(14, 'staff', 6, false),
        ],
        activeDepartmentUserIds: [],
        activeSectionRows: [
          { id: 1, user_id: 11, section_id: 5, section: { id: 5, is_active: true } },
          { id: 2, user_id: 12, section_id: 5, section: { id: 5, is_active: true } },
        ],
      });

      const result = await h.service.findAdministrativeCandidates(
        actor('system_administrator'),
        5,
      );

      expect(result.candidates.map((candidate) => candidate.user?.id)).toEqual([
        11, 12,
      ]);
      expect(result.candidates.every((candidate) => candidate.is_current_member)).toBe(
        true,
      );
      expect(
        result.candidates.some(
          (candidate) =>
            !candidate.is_current_member &&
            ['officer', 'staff'].includes(candidate.user?.roleCode ?? ''),
        ),
      ).toBe(false);
    });

    it('supports dropdown loading without a search term', async () => {
      const h = buildHarness({
        candidates,
        activeSectionRows: [
          { id: 1, user_id: 11, section_id: 5, section: { id: 5, is_active: false } },
          { id: 2, user_id: 12, section_id: 5, section: { id: 5, is_active: false } },
        ],
      });

      const result = await h.service.findAdministrativeCandidates(
        actor('system_administrator'),
        5,
      );

      expect(result.candidates.map((candidate) => candidate.user?.id)).toEqual([
        11, 12, 13,
      ]);
      expect(result.candidates.find((candidate) => candidate.user?.id === 11)).toMatchObject({
        is_current_member: true,
        assignment_id: 1,
      });
      expect(result.candidates.find((candidate) => candidate.user?.id === 13)).toMatchObject({
        is_current_member: false,
      });
      expect(
        new Set(result.candidates.map((candidate) => candidate.user?.roleCode)),
      ).toEqual(new Set(['officer', 'staff']));
    });

    it('keeps current members eligible without an active Department ledger row', async () => {
      const h = buildHarness({
        candidates: [user(11, 'officer'), user(12, 'staff'), user(13, 'staff')],
        activeDepartmentUserIds: [],
        activeSectionRows: [
          {
            id: 1,
            user_id: 11,
            section_id: 5,
            section: { id: 5, is_active: false },
          },
          {
            id: 2,
            user_id: 12,
            section_id: 5,
            section: { id: 5, is_active: false },
          },
        ],
      });

      const result = await h.service.findAdministrativeCandidates(
        actor('system_administrator'),
        5,
      );

      expect(result.candidates.map((candidate) => candidate.user?.id)).toEqual([
        11, 12,
      ]);
      expect(result.candidates[0]).toMatchObject({
        is_current_member: true,
        assignment_id: 1,
      });
    });

    it('excludes another active Section, cross-Department, and inactive users', async () => {
      const h = buildHarness({
        candidates,
        activeSectionRows: [
          { id: 9, user_id: 11, section_id: 8, section: { id: 8, is_active: true } },
        ],
      });

      const result = await h.service.findAdministrativeCandidates(
        actor('system_administrator'),
        5,
      );

      expect(result.candidates.map((candidate) => candidate.user?.id)).toEqual([
        12, 13,
      ]);
    });

    it('applies the search term and excludes mapped users', async () => {
      const h = buildHarness({
        candidates,
        mappedUserIds: [13],
      });

      const result = await h.service.findAdministrativeCandidates(
        actor('system_administrator'),
        5,
        'user_12',
      );

      expect(result.candidates.map((candidate) => candidate.user?.id)).toEqual([
        12,
      ]);
    });

    it('rejects a non-Administrator actor', async () => {
      const h = buildHarness();

      await expect(
        h.service.findAdministrativeCandidates(actor('staff'), 5),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        h.service.findAdministrativeCandidates(actor('executive_officer'), 5),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });
  });
});
