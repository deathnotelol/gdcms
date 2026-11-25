import { ForbiddenException, NotFoundException } from '@nestjs/common';

import { SectionsService, SectionActor } from './sections.service';
import { Section } from './section.entity/section.entity';
import { Department } from '../departments/department.entity/department.entity';
import { AssistantSecretaryMapping } from '../assistant-secretary-mappings/assistant-secretary-mapping.entity/assistant-secretary-mapping.entity';

const AS_ACTOR: SectionActor = {
  userId: 30,
  roleCode: 'assistant_secretary',
  departmentId: 6,
};

const ADMIN_ACTOR: SectionActor = {
  userId: 1,
  roleCode: 'system_administrator',
  departmentId: null,
};

const OFFICER_ACTOR: SectionActor = {
  userId: 40,
  roleCode: 'officer',
  departmentId: 6,
};

function chainResult<T>(result: T, rows: any[] = []) {
  const query: any = {
    setLock: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(result),
    getMany: jest.fn().mockResolvedValue(rows),
  };
  return query;
}

interface BuildOptions {
  mappingDepartmentId?: number | null;
  section?: Partial<Section> | null;
  existingSection?: Partial<Section> | null;
}

function buildService(options: BuildOptions = {}) {
  const section = options.section
    ? ({ id: 7, is_active: false, ...options.section } as Section)
    : null;

  const sectionRepository = {
    manager: {} as any,
    findOne: jest.fn().mockResolvedValue(options.existingSection ?? null),
    create: jest.fn((value) => ({ id: 99, ...value })),
    save: jest.fn(async (value) => value),
    createQueryBuilder: jest.fn(() => chainResult(section)),
  };

  const departmentRepository = {
    findOne: jest.fn(async (args: any) => ({
      id: args.where.id,
      isActive: true,
    })),
  };

  const mappingRepository = {
    createQueryBuilder: jest.fn(() =>
      chainResult(
        options.mappingDepartmentId
          ? ({ department_id: options.mappingDepartmentId } as any)
          : null,
      ),
    ),
  };

  const manager = {
    getRepository: jest.fn((entity: any) => {
      if (entity === Section) {
        return sectionRepository;
      }
      if (entity === Department) {
        return departmentRepository;
      }
      if (entity === AssistantSecretaryMapping) {
        return mappingRepository;
      }
      throw new Error('Unexpected repository request');
    }),
  };

  sectionRepository.manager = manager as any;

  const dataSource = {
    transaction: jest.fn((callback: any) => callback(manager)),
  };

  const auditService = { createCritical: jest.fn() };
  const staffingService = { validateSectionStaffing: jest.fn() };

  const service = new SectionsService(
    sectionRepository as any,
    departmentRepository as any,
    dataSource as any,
    auditService as any,
    staffingService as any,
  );

  return {
    service,
    sectionRepository,
    departmentRepository,
    mappingRepository,
    dataSource,
    auditService,
    staffingService,
  };
}

describe('SectionsService role and Department scope', () => {
  it('lets an Assistant Secretary create a Section in the mapped Department', async () => {
    const { service, sectionRepository } = buildService({
      mappingDepartmentId: 6,
    });

    const result = await service.create(
      { department_id: 6, name: 'QA Scope Section', code: 'qa-scope' },
      AS_ACTOR,
    );

    expect(sectionRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ department_id: 6, is_active: false }),
    );
    expect(result.department_id).toBe(6);
  });

  it('blocks an Assistant Secretary from creating in another Department', async () => {
    const { service, sectionRepository } = buildService({
      mappingDepartmentId: 6,
    });

    await expect(
      service.create(
        { department_id: 1, name: 'Foreign Section', code: 'foreign' },
        AS_ACTOR,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(sectionRepository.save).not.toHaveBeenCalled();
  });

  it('lets an Assistant Secretary update a Section in the mapped Department', async () => {
    const { service, sectionRepository } = buildService({
      mappingDepartmentId: 6,
      section: { department_id: 6, name: 'Old', code: 'old' },
    });

    await service.update(
      7,
      { name: 'New', reason: 'QA own-department update' },
      AS_ACTOR,
    );

    expect(sectionRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'New' }),
    );
  });

  it('blocks an Assistant Secretary from updating another Department Section', async () => {
    const { service, sectionRepository } = buildService({
      mappingDepartmentId: 6,
      section: { department_id: 1, name: 'Foreign', code: 'foreign' },
    });

    await expect(
      service.update(
        7,
        { name: 'Changed', reason: 'QA cross-department update' },
        AS_ACTOR,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(sectionRepository.save).not.toHaveBeenCalled();
  });

  it('blocks an Assistant Secretary from changing Section Department ownership', async () => {
    const { service } = buildService({ mappingDepartmentId: 6 });

    await expect(
      service.update(
        7,
        {
          name: 'Changed',
          department_id: 1,
          reason: 'QA attempted move',
        } as any,
        AS_ACTOR,
      ),
    ).rejects.toThrow(/cannot be moved/i);
  });

  it('lets an Assistant Secretary activate a staffed Section in the mapped Department', async () => {
    const { service, sectionRepository, staffingService } = buildService({
      mappingDepartmentId: 6,
      section: { department_id: 6, is_active: false },
    });

    await service.activate(7, 'QA own-department activation', AS_ACTOR);

    expect(staffingService.validateSectionStaffing).toHaveBeenCalledWith(
      7,
      expect.anything(),
    );
    expect(sectionRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ is_active: true }),
    );
  });

  it('lets an Assistant Secretary deactivate a Section in the mapped Department', async () => {
    const { service, sectionRepository } = buildService({
      mappingDepartmentId: 6,
      section: { department_id: 6, is_active: true },
    });

    await service.deactivate(7, 'QA own-department deactivation', AS_ACTOR);

    expect(sectionRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ is_active: false }),
    );
  });

  it('blocks an Assistant Secretary from deactivating another Department Section', async () => {
    const { service, sectionRepository } = buildService({
      mappingDepartmentId: 6,
      section: { department_id: 1, is_active: true },
    });

    await expect(
      service.deactivate(7, 'QA cross-department deactivation', AS_ACTOR),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(sectionRepository.save).not.toHaveBeenCalled();
  });

  it('blocks Officers from managing Sections', async () => {
    const { service, sectionRepository } = buildService({
      section: { department_id: 6, is_active: true },
    });

    await expect(
      service.deactivate(7, 'QA officer attempt', OFFICER_ACTOR),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(sectionRepository.save).not.toHaveBeenCalled();
  });

  it('retains Administrator create access in any Department', async () => {
    const { service, sectionRepository } = buildService();

    await service.create(
      { department_id: 1, name: 'Admin Section', code: 'admin-scope' },
      ADMIN_ACTOR,
    );

    expect(sectionRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ department_id: 1 }),
    );
  });

  it('scopes Assistant Secretary Section reads to the mapped Department', async () => {
    const { service, sectionRepository } = buildService({
      mappingDepartmentId: 6,
    });

    await service.findAll(undefined, AS_ACTOR);

    const query = (sectionRepository.createQueryBuilder as jest.Mock).mock
      .results[0].value;
    expect(query.andWhere).toHaveBeenCalledWith(
      'section.department_id = :departmentId',
      { departmentId: 6 },
    );
  });

  it('rejects an Assistant Secretary cross-Department Section filter', async () => {
    const { service } = buildService({ mappingDepartmentId: 6 });

    await expect(service.findAll(1, AS_ACTOR)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('hides another Department Section from Assistant Secretary detail reads', async () => {
    const { service } = buildService({
      mappingDepartmentId: 6,
      section: { department_id: 1 },
    });

    await expect(service.findOne(7, AS_ACTOR)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
