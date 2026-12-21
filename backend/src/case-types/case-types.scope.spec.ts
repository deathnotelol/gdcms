import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';

import { Department } from '../departments/department.entity/department.entity';
import { Case } from '../case-management/case.entity/case.entity';

import { CaseType } from './case-type.entity/case-type.entity';
import { CaseTypesService } from './case-types.service';

const ADMIN_ACTOR = {
  userId: 1,
  roleCode: 'system_administrator',
  departmentId: null,
};
const OFFICER_ACTOR = {
  userId: 42,
  roleCode: 'officer',
  departmentId: 6,
};
const STAFF_ACTOR = {
  userId: 43,
  roleCode: 'staff',
  departmentId: 6,
};

function makeCaseType(overrides: Partial<CaseType> = {}): CaseType {
  return {
    id: 7,
    department_id: 6,
    code: 'appeal',
    name: 'Appeal',
    description: null,
    is_active: true,
    created_by: 42,
    updated_by: 42,
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    updated_at: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  } as CaseType;
}

interface BuildOptions {
  caseType?: CaseType | null;
  existingCode?: CaseType | null;
  caseCount?: number;
}

function buildService(options: BuildOptions = {}) {
  const caseType = options.caseType === undefined ? makeCaseType() : options.caseType;

  const chain = (result: unknown, count = 0) => {
    const qb: any = {};
    for (const method of [
      'setLock',
      'where',
      'andWhere',
      'orderBy',
      'skip',
      'take',
    ]) {
      qb[method] = jest.fn(() => qb);
    }
    qb.getOne = jest.fn().mockResolvedValue(result);
    qb.getManyAndCount = jest.fn().mockResolvedValue([[caseType].filter(Boolean), caseType ? 1 : 0]);
    qb.getCount = jest.fn().mockResolvedValue(count);
    return qb;
  };

  const query = chain(caseType);
  const caseTypeRepository: any = {
    manager: {},
    createQueryBuilder: jest.fn(() => query),
    findOne: jest.fn().mockResolvedValue(caseType),
    create: jest.fn((_entity: any, value: any) => ({ ...value })),
    save: jest.fn(async (value: any) => ({
      ...value,
      id: value.id ?? 99,
      created_at: new Date('2026-01-01T00:00:00.000Z'),
      updated_at: new Date('2026-01-01T00:00:00.000Z'),
    })),
  };

  const departmentRepository: any = {
    createQueryBuilder: jest.fn(() =>
      chain({ id: 6, isActive: true } as Department),
    ),
  };

  const caseRepository: any = {
    createQueryBuilder: jest.fn(() =>
      chain(null, options.caseCount ?? 0),
    ),
  };

  const manager: any = {
    create: jest.fn((entity: any, value: any) =>
      caseTypeRepository.create(entity, value),
    ),
    save: jest.fn(async (_entity: any, value: any) =>
      caseTypeRepository.save(value),
    ),
    remove: jest.fn().mockResolvedValue(undefined),
    getRepository: jest.fn((entity: any) => {
      if (entity === CaseType) {
        return caseTypeRepository;
      }
      if (entity === Department) {
        return departmentRepository;
      }
      if (entity === Case) {
        return caseRepository;
      }
      throw new Error('Unexpected repository request');
    }),
  };
  caseTypeRepository.manager = manager;

  const dataSource: any = {
    transaction: jest.fn((callback: any) => callback(manager)),
  };
  const auditService: any = {
    createCritical: jest.fn().mockResolvedValue(undefined),
  };

  const service = new CaseTypesService(
    caseTypeRepository,
    caseRepository,
    dataSource,
    auditService,
  );

  return {
    service,
    caseTypeRepository,
    departmentRepository,
    caseRepository,
    dataSource,
    auditService,
    query,
  };
}

describe('CaseTypesService role and Department scope', () => {
  it('lets an Officer create a Case Type in their own Department', async () => {
    const { service, caseTypeRepository } = buildService({
      caseType: null,
    });

    const result = await service.create(
      { departmentId: 6, code: 'appeal', name: 'Appeal' },
      OFFICER_ACTOR,
    );

    expect(result.department_id).toBe(6);
    expect(caseTypeRepository.create).toHaveBeenCalledWith(
      CaseType,
      expect.objectContaining({ department_id: 6, created_by: 42 }),
    );
  });

  it('blocks an Officer from creating a Case Type in another Department', async () => {
    const { service, caseTypeRepository } = buildService({ caseType: null });

    await expect(
      service.create(
        { departmentId: 1, code: 'foreign', name: 'Foreign' },
        OFFICER_ACTOR,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(caseTypeRepository.save).not.toHaveBeenCalled();
  });

  it('blocks Staff from creating a Case Type', async () => {
    const { service } = buildService();

    await expect(
      service.create(
        { departmentId: 6, code: 'staff', name: 'Staff type' },
        STAFF_ACTOR,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('blocks an Officer from editing a Case Type in another Department', async () => {
    const { service, caseTypeRepository } = buildService({
      caseType: makeCaseType({ department_id: 1 }),
    });

    await expect(
      service.update(7, { name: 'Changed' }, OFFICER_ACTOR),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(caseTypeRepository.save).not.toHaveBeenCalled();
  });

  it('confines Staff reads to active Case Types in their Department', async () => {
    const { service, query } = buildService();

    await service.findAll({ page: 1, limit: 20 }, STAFF_ACTOR);

    expect(query.andWhere).toHaveBeenCalledWith(
      'caseType.department_id = :filterDepartmentId',
      { filterDepartmentId: 6 },
    );
    expect(query.andWhere).toHaveBeenCalledWith(
      'caseType.is_active = :activeOnly',
      { activeOnly: true },
    );
  });

  it('blocks a cross-Department Case Type filter for an Officer', async () => {
    const { service } = buildService();

    await expect(
      service.findAll({ department_id: 1, page: 1, limit: 20 }, OFFICER_ACTOR),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('hides an inactive Case Type from Staff detail reads', async () => {
    const { service } = buildService({
      caseType: makeCaseType({ is_active: false }),
    });

    await expect(service.findOne(7, STAFF_ACTOR)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('keeps hard-delete an administrator action and blocks used Case Types', async () => {
    const officerService = buildService({ caseCount: 0 }).service;
    await expect(
      officerService.remove(7, { reason: 'Cleanup' }, OFFICER_ACTOR),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const adminService = buildService({ caseCount: 2 }).service;
    await expect(
      adminService.remove(7, { reason: 'Cleanup' }, ADMIN_ACTOR),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
