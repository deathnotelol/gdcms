import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { QueryFailedError } from 'typeorm';

import { DepartmentsService } from './departments.service';
import { Department } from './department.entity/department.entity';
import { CreateDepartmentDto } from './dto/create-department.dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto/update-department.dto';

const ADMIN_USER_ID = 9;
const STATUS_REASON = 'QA Department status check';

const BASE_DEPARTMENT = {
  id: 1,
  name: 'Finance',
  code: 'finance',
  unitType: 'department' as const,
  isActive: true,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
  users: [],
};

interface BuildOptions {
  identityMatches?: Array<{ id: number }>;
  existing?: typeof BASE_DEPARTMENT | null;
  saved?: typeof BASE_DEPARTMENT;
  saveError?: unknown;
}

function buildService(options: BuildOptions = {}) {
  const existing =
    options.existing === undefined ? BASE_DEPARTMENT : options.existing;
  const saved = options.saved ?? BASE_DEPARTMENT;

  const queryBuilder = {
    setLock: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(existing),
  };

  const repository = {
    find: jest
      .fn()
      .mockResolvedValue(options.identityMatches ?? []),
    findOne: jest.fn().mockResolvedValue(saved),
    create: jest.fn((value) => ({ ...value })),
    save: jest.fn(async (value) => {
      if (options.saveError) {
        throw options.saveError;
      }
      return { ...saved, ...value };
    }),
    createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
  };

  const dependencyQueryBuilder = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    getCount: jest.fn().mockResolvedValue(0),
  };
  const dependencyRepository = {
    createQueryBuilder: jest.fn().mockReturnValue(dependencyQueryBuilder),
  };
  const manager = {
    getRepository: jest.fn((entity: unknown) =>
      entity === Department ? repository : dependencyRepository,
    ),
  };
  const dataSource = {
    transaction: jest.fn((callback: (manager: unknown) => unknown) =>
      callback(manager),
    ),
  };
  const auditService = {
    createCritical: jest.fn().mockResolvedValue(undefined),
  };

  const service = new DepartmentsService(
    repository as any,
    dataSource as any,
    auditService as any,
  );

  return { service, repository, manager, dataSource, auditService, queryBuilder };
}

function duplicateEntryError(): QueryFailedError {
  return new QueryFailedError(
    'INSERT INTO departments',
    [],
    { code: 'ER_DUP_ENTRY' } as any,
  );
}

describe('DepartmentsService CRUD', () => {
  describe('create', () => {
    it('creates an active Department and records a critical audit entry', async () => {
      const { service, repository, auditService } = buildService({
        saved: { ...BASE_DEPARTMENT, id: 7, name: 'Registry', code: 'registry' },
      });

      const result = await service.create(
        { name: 'Registry', code: 'registry', unitType: 'office' },
        ADMIN_USER_ID,
      );

      expect(repository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Registry',
          code: 'registry',
          unitType: 'office',
          isActive: true,
        }),
      );
      expect(auditService.createCritical).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CREATE_DEPARTMENT',
          entity_type: 'department',
          user_id: ADMIN_USER_ID,
        }),
        expect.anything(),
      );
      expect(result).toEqual(
        expect.objectContaining({ id: 7, name: 'Registry', isActive: true }),
      );
    });

    it('rejects an existing Department name or code', async () => {
      const { service } = buildService({ identityMatches: [{ id: 2 }] });

      await expect(
        service.create(
          { name: 'Finance', code: 'finance', unitType: 'department' },
          ADMIN_USER_ID,
        ),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('translates a duplicate database entry into a conflict', async () => {
      const { service } = buildService({ saveError: duplicateEntryError() });

      await expect(
        service.create(
          { name: 'Registry', code: 'registry', unitType: 'department' },
          ADMIN_USER_ID,
        ),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('validates required Department fields and unit type', async () => {
      const dto = plainToInstance(CreateDepartmentDto, {
        name: '',
        code: '',
        unitType: 'invalid',
      });
      const errors = await validate(dto);

      expect(errors.map((error) => error.property)).toEqual(
        expect.arrayContaining(['name', 'code', 'unitType']),
      );
    });
  });

  describe('view', () => {
    it('returns a Department by id', async () => {
      const { service } = buildService();

      await expect(service.findOne(1)).resolves.toEqual(
        expect.objectContaining({ id: 1, name: 'Finance' }),
      );
    });

    it('throws NotFound for a missing Department', async () => {
      const { service, repository } = buildService();
      repository.findOne.mockResolvedValueOnce(null);

      await expect(service.findOne(999)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('updates allowed Department metadata only', async () => {
      const { service, repository, auditService } = buildService({
        saved: { ...BASE_DEPARTMENT, name: 'Finance renamed' },
      });

      const result = await service.update(
        1,
        { name: 'Finance renamed' },
        ADMIN_USER_ID,
      );

      expect(repository.createQueryBuilder).toHaveBeenCalled();
      expect(repository.save).toHaveBeenCalled();
      expect(auditService.createCritical).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'UPDATE_DEPARTMENT' }),
        expect.anything(),
      );
      expect(result).toEqual(
        expect.objectContaining({ name: 'Finance renamed' }),
      );
    });

    it('rejects an update with no editable fields', async () => {
      const { service, repository } = buildService();

      await expect(
        service.update(1, {} as UpdateDepartmentDto, ADMIN_USER_ID),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('rejects attempts to change immutable relationships or status', async () => {
      const { service, repository } = buildService();

      await expect(
        service.update(
          1,
          { name: 'Finance', isActive: false } as any,
          ADMIN_USER_ID,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('rejects a duplicate identity on update', async () => {
      const { service } = buildService({ identityMatches: [{ id: 2 }] });

      await expect(
        service.update(1, { code: 'registry' }, ADMIN_USER_ID),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('translates a duplicate database entry into a conflict on update', async () => {
      const { service } = buildService({ saveError: duplicateEntryError() });

      await expect(
        service.update(1, { code: 'registry' }, ADMIN_USER_ID),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('status', () => {
    it('deactivates an active Department', async () => {
      const { service, repository, auditService } = buildService({
        saved: { ...BASE_DEPARTMENT, isActive: false },
      });

      const result = await service.deactivate(1, ADMIN_USER_ID, STATUS_REASON);

      expect(repository.save).toHaveBeenCalledWith(
        expect.objectContaining({ isActive: false }),
      );
      expect(auditService.createCritical).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'DEACTIVATE_DEPARTMENT',
          new_values: { isActive: false, reason: STATUS_REASON },
        }),
        expect.anything(),
      );
      expect(result.isActive).toBe(false);
    });

    it('activates an inactive Department', async () => {
      const { service, repository, auditService } = buildService({
        existing: { ...BASE_DEPARTMENT, isActive: false },
        saved: { ...BASE_DEPARTMENT, isActive: true },
      });

      const result = await service.activate(1, ADMIN_USER_ID, STATUS_REASON);

      expect(repository.save).toHaveBeenCalledWith(
        expect.objectContaining({ isActive: true }),
      );
      expect(auditService.createCritical).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'ACTIVATE_DEPARTMENT' }),
        expect.anything(),
      );
      expect(result.isActive).toBe(true);
    });

    it('rejects an invalid status transition', async () => {
      const { service, repository } = buildService({
        existing: { ...BASE_DEPARTMENT, isActive: false },
      });

      await expect(
        service.deactivate(1, ADMIN_USER_ID, STATUS_REASON),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('throws NotFound for status changes on a missing Department', async () => {
      const { service } = buildService({ existing: null });

      await expect(
        service.activate(999, ADMIN_USER_ID, STATUS_REASON),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
