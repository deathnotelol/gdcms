import { BadRequestException, ConflictException } from '@nestjs/common';

import { AssistantSecretaryMapping } from '../assistant-secretary-mappings/assistant-secretary-mapping.entity/assistant-secretary-mapping.entity';
import { AssignmentRequestStatus } from '../assignment-requests/assignment-request.enums';
import { AssignmentRequest } from '../assignment-requests/assignment-request.entity/assignment-request.entity';
import { Section } from '../sections/section.entity/section.entity';
import { User } from '../users/user.entity';
import { UserDepartmentAssignment } from '../user-department-assignments/user-department-assignment.entity/user-department-assignment.entity';
import { UserSectionAssignment } from '../user-section-assignments/user-section-assignment.entity/user-section-assignment.entity';
import { DepartmentsService } from './departments.service';
import { Department } from './department.entity/department.entity';

const ADMIN_USER_ID = 9;
const STATUS_REASON = 'QA deactivation dependency check';

function buildService(
  activeCounts: Record<string, number> = {},
  existingActive = true,
) {
  const department = {
    id: 6,
    name: 'Finance',
    code: 'finance',
    unitType: 'department',
    isActive: existingActive,
  };
  const departmentQueryBuilder = {
    setLock: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(department),
  };
  const departmentRepository = {
    createQueryBuilder: jest.fn().mockReturnValue(departmentQueryBuilder),
    save: jest.fn().mockResolvedValue({ ...department, isActive: !existingActive }),
    findOne: jest.fn().mockResolvedValue({ ...department, isActive: !existingActive }),
  };
  const queryBuilders = new Map<string, any>();

  const manager = {
    getRepository: jest.fn((entity: any) => {
      if (entity === Department) {
        return departmentRepository;
      }

      const queryBuilder = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        innerJoin: jest.fn().mockReturnThis(),
        getCount: jest.fn().mockResolvedValue(activeCounts[entity.name] ?? 0),
      };
      queryBuilders.set(entity.name, queryBuilder);
      return { createQueryBuilder: jest.fn().mockReturnValue(queryBuilder) };
    }),
  };
  const dataSource = {
    transaction: jest.fn((callback: (m: unknown) => unknown) =>
      callback(manager),
    ),
  };
  const auditService = { createCritical: jest.fn().mockResolvedValue(undefined) };

  const service = new DepartmentsService(
    departmentRepository as any,
    dataSource as any,
    auditService as any,
  );

  return { service, manager, departmentRepository, auditService, queryBuilders };
}

describe('F12 Department deactivation dependency guard', () => {
  const dependencyCases = [
    {
      entity: Section,
      message: /active Sections/i,
    },
    {
      entity: UserDepartmentAssignment,
      message: /active Department assignments/i,
    },
    {
      entity: UserSectionAssignment,
      message: /active Section assignments/i,
    },
    {
      entity: AssistantSecretaryMapping,
      message: /active Assistant Secretary mapping/i,
    },
    {
      entity: User,
      message: /active user Department pointers/i,
    },
    {
      entity: AssignmentRequest,
      message: /pending assignment requests/i,
    },
  ];

  it.each(dependencyCases)(
    'blocks deactivation when $entity.name has an active dependency',
    async ({ entity, message }) => {
      const counts = { [entity.name]: 1 };
      const { service, departmentRepository } = buildService(counts);

      await expect(
        service.deactivate(6, ADMIN_USER_ID, STATUS_REASON),
      ).rejects.toThrow(ConflictException);
      await expect(
        buildService(counts).service.deactivate(6, ADMIN_USER_ID, STATUS_REASON),
      ).rejects.toThrow(message);
      expect(departmentRepository.save).not.toHaveBeenCalled();
    },
  );

  it('deactivates when there are no active operational dependents', async () => {
    const { service, departmentRepository, auditService, manager } =
      buildService();

    const result = await service.deactivate(6, ADMIN_USER_ID, STATUS_REASON);

    expect(departmentRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ isActive: false }),
    );
    expect(result.isActive).toBe(false);
    expect(auditService.createCritical).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'DEACTIVATE_DEPARTMENT',
        description: `Department deactivated: ${STATUS_REASON}`,
        new_values: { isActive: false, reason: STATUS_REASON },
      }),
      manager,
    );
  });

  it('checks active-ledger and pending-request criteria without rewriting history', async () => {
    const { service, queryBuilders } = buildService();

    await service.deactivate(6, ADMIN_USER_ID, STATUS_REASON);

    expect(
      queryBuilders.get(UserDepartmentAssignment.name).andWhere,
    ).toHaveBeenCalledWith('assignment.end_date IS NULL');
    expect(
      queryBuilders.get(UserSectionAssignment.name).andWhere,
    ).toHaveBeenCalledWith('assignment.end_date IS NULL');
    expect(
      queryBuilders.get(AssistantSecretaryMapping.name).andWhere,
    ).toHaveBeenCalledWith('mapping.end_date IS NULL');
    expect(queryBuilders.get(User.name).andWhere).toHaveBeenCalledWith(
      'user.isActive = :active',
      { active: true },
    );
    expect(queryBuilders.get(AssignmentRequest.name).where).toHaveBeenCalledWith(
      'request.status = :status',
      { status: AssignmentRequestStatus.PENDING },
    );
  });

  it('requires a reason before opening the status transaction', async () => {
    const { service, manager } = buildService();

    await expect(service.deactivate(6, ADMIN_USER_ID, '   ')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(manager.getRepository).not.toHaveBeenCalled();
  });

  it('does not apply deactivation dependency checks when reactivating', async () => {
    const { service, manager, departmentRepository } = buildService(
      { [User.name]: 1 },
      false,
    );

    const result = await service.activate(6, ADMIN_USER_ID, STATUS_REASON);

    expect(result.isActive).toBe(true);
    expect(departmentRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ isActive: true }),
    );
    expect(manager.getRepository).toHaveBeenCalledTimes(1);
  });
});
