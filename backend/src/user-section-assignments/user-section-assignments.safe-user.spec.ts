import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { mockAuditServiceProvider, mockDataSourceProvider } from '../../test/test-providers';
import { UserSectionAssignment } from './user-section-assignment.entity/user-section-assignment.entity';
import { toSafeAssignmentUser } from './user-section-assignment.mapper';
import { UserSectionAssignmentsService } from './user-section-assignments.service';

describe('UserSectionAssignments safe user projection', () => {
  let service: UserSectionAssignmentsService;
  let queryBuilder: {
    leftJoinAndSelect: jest.Mock;
    leftJoin: jest.Mock;
    addSelect: jest.Mock;
  };

  beforeEach(async () => {
    queryBuilder = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      leftJoin: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserSectionAssignmentsService,
        {
          provide: getRepositoryToken(UserSectionAssignment),
          useValue: {
            createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
          },
        },
        mockDataSourceProvider,
        mockAuditServiceProvider,
      ],
    }).compile();

    service = module.get<UserSectionAssignmentsService>(
      UserSectionAssignmentsService,
    );
  });

  it('loads the active flag for both related users', () => {
    (service as any).buildHistoryQuery();

    const selectedColumns = queryBuilder.addSelect.mock.calls.flat(2);
    expect(selectedColumns).toContain('assignedUser.isActive');
    expect(selectedColumns).toContain('assigner.isActive');
  });

  it('maps the active flag into the safe user projection', () => {
    expect(
      toSafeAssignmentUser({
        id: 42,
        username: 'staff_user',
        fullName: 'Staff User',
        isActive: true,
        role: { code: 'staff' },
      }),
    ).toMatchObject({ id: 42, roleCode: 'staff', is_active: true });

    expect(
      toSafeAssignmentUser({
        id: 43,
        username: 'inactive_user',
        isActive: false,
        role: { code: 'staff' },
      }),
    ).toMatchObject({ id: 43, is_active: false });
  });
});
