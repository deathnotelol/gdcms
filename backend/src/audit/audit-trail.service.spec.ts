import { ForbiddenException } from '@nestjs/common';

import { User } from '../users/user.entity';

import { AuditTrailService } from './audit-trail.service';

describe('AuditTrailService access boundaries', () => {
  it('rejects roles outside the approved audit reader set before querying audit rows', async () => {
    const repository = { createQueryBuilder: jest.fn() };
    const access = {
      normalizePagination: jest.fn().mockReturnValue({ page: 1, limit: 20 }),
      resolveScope: jest.fn().mockResolvedValue({
        roleCode: 'staff',
        mappedDepartmentId: null,
      }),
    };
    const service = new AuditTrailService(repository as any, access as any);

    await expect(
      service.findAll(
        { userId: 8, roleCode: 'staff', departmentId: 3 },
        {} as any,
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(repository.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('rejects Assistant Secretary access without an active Department mapping', async () => {
    const repository = { createQueryBuilder: jest.fn() };
    const access = {
      normalizePagination: jest.fn().mockReturnValue({ page: 1, limit: 20 }),
      resolveScope: jest.fn().mockResolvedValue({
        roleCode: 'assistant_secretary',
        departmentId: 5,
        mappedDepartmentId: null,
      }),
    };
    const service = new AuditTrailService(repository as any, access as any);

    await expect(
      service.findAll(
        { userId: 4, roleCode: 'assistant_secretary', departmentId: 5 },
        {} as any,
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(repository.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('denies System Administrator access to a Top Secret audit record in findOne', async () => {
    const auditQuery = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue({
        id: 52,
        user_id: 9,
        action: 'DOCUMENT_UPDATED',
        entity_type: 'document',
        entity_id: 52,
        description: 'Updated record.',
        old_values: null,
        new_values: { classification: 'top_secret', content: 'classified' },
        ip_address: null,
        user_agent: null,
        created_at: new Date('2026-12-01T00:00:00.000Z'),
      }),
    };
    const repository = { createQueryBuilder: jest.fn().mockReturnValue(auditQuery) };
    const access = {
      resolveScope: jest.fn().mockResolvedValue({
        roleCode: 'system_administrator',
        departmentId: null,
        mappedDepartmentId: null,
      }),
    };
    const service = new AuditTrailService(repository as any, access as any);

    await expect(
      service.findOne(
        { userId: 1, roleCode: 'system_administrator', departmentId: null },
        52,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('restricts Assistant Secretary audit rows to users in the mapped Department', async () => {
    const auditQuery = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    };
    const userQuery = {
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([{ id: 41 }, { id: 42 }]),
    };
    const repository = {
      createQueryBuilder: jest.fn().mockReturnValue(auditQuery),
      manager: {
        getRepository: jest.fn().mockImplementation((entity) => {
          expect(entity).toBe(User);
          return { createQueryBuilder: jest.fn().mockReturnValue(userQuery) };
        }),
      },
    };
    const access = {
      normalizePagination: jest.fn().mockReturnValue({ page: 1, limit: 20 }),
      resolveScope: jest.fn().mockResolvedValue({
        roleCode: 'assistant_secretary',
        departmentId: 5,
        mappedDepartmentId: 5,
      }),
      applyDateFilters: jest.fn(),
    };
    const service = new AuditTrailService(repository as any, access as any);

    const result = await service.findAll(
      { userId: 4, roleCode: 'assistant_secretary', departmentId: 5 },
      {} as any,
    );

    expect(userQuery.where).toHaveBeenCalledWith(
      'user.department_id IN (:...departmentIds)',
      { departmentIds: [5, 5] },
    );
    expect(auditQuery.andWhere).toHaveBeenCalledWith(
      'log.user_id IN (:...auditUserIds)',
      { auditUserIds: [41, 42] },
    );
    expect(result.data).toEqual([]);
    expect(result.pagination.total).toBe(0);
  });
});
