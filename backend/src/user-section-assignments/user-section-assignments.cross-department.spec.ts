import { BadRequestException } from '@nestjs/common';

import { UserSectionAssignmentsService } from './user-section-assignments.service';

describe('F10 cross-department transfer rule', () => {
  const manager = {} as any;
  const actorUserId = 9;

  function buildService(): UserSectionAssignmentsService {
    return new UserSectionAssignmentsService(
      {} as any,
      {} as any,
      {} as any,
    );
  }

  function stubPreconditions(
    service: UserSectionAssignmentsService,
    userDepartmentId: number,
    targetDepartmentId: number,
    roleCode: 'staff' | 'officer' = 'staff',
  ): void {
    jest
      .spyOn(service as any, 'getActiveUser')
      .mockImplementation((_manager: any, userId: number) =>
        Promise.resolve({
          id: userId,
          departmentId: userDepartmentId,
          role: { code: roleCode },
        }),
      );
    jest.spyOn(service as any, 'getSection').mockResolvedValue({
      id: 20,
      department_id: targetDepartmentId,
      is_active: true,
    });
    jest
      .spyOn(service as any, 'ensureRequestNotApplied')
      .mockResolvedValue(undefined);
  }

  const input = {
    userId: 5,
    targetSectionId: 20,
    reason: 'QA cross-department transfer',
    actorUserId,
    assignmentRequestId: 99,
  };

  it('blocks an internal cross-Department Staff transfer without the nonexistent combined workflow', async () => {
    const service = buildService();
    stubPreconditions(service, 1, 2, 'staff');

    await expect(service.transferUser(input, manager)).rejects.toThrow(
      BadRequestException,
    );

    try {
      await service.transferUser(input, manager);
    } catch (error) {
      const message = (error as Error).message;
      expect(message).toMatch(/Internal cross-department/i);
      expect(message).not.toMatch(/combined department and section/i);
      expect(message).toMatch(/official approval evidence/i);
      expect(message).toMatch(/System Administrator verification/i);
      expect(message).toMatch(/administrative correction/i);
    }
  });

  it('does not grant Officers a new cross-Department transfer path', async () => {
    const service = buildService();
    stubPreconditions(service, 1, 2, 'officer');

    await expect(service.transferUser(input, manager)).rejects.toThrow(
      /Internal cross-department/i,
    );
  });

  it('keeps the same-Department path past the cross-Department guard', async () => {
    const service = buildService();
    stubPreconditions(service, 6, 6, 'staff');
    jest
      .spyOn(service as any, 'validateUserForSection')
      .mockResolvedValue(undefined);
    jest
      .spyOn(service as any, 'ensureNoAssistantSecretaryMapping')
      .mockResolvedValue(undefined);

    const queryBuilder = {
      setLock: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(null),
    };
    const sameDepartmentManager = {
      getRepository: jest.fn().mockReturnValue({
        createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
      }),
    };

    await expect(
      service.transferUser(input, sameDepartmentManager as any),
    ).rejects.toThrow('The user does not have an active Section assignment.');
    expect(queryBuilder.setLock).toHaveBeenCalledWith('pessimistic_write');
  });
});
