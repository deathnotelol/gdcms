import { Test, TestingModule } from '@nestjs/testing';
import { UserSectionAssignmentsService } from './user-section-assignments.service';
import { UserSectionAssignment } from './user-section-assignment.entity/user-section-assignment.entity';
import {
  mockAuditServiceProvider,
  mockDataSourceProvider,
  repositoryProvider,
} from '../../test/test-providers';

describe('UserSectionAssignmentsService', () => {
  let service: UserSectionAssignmentsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserSectionAssignmentsService,
        repositoryProvider(UserSectionAssignment),
        mockDataSourceProvider,
        mockAuditServiceProvider,
      ],
    }).compile();

    service = module.get<UserSectionAssignmentsService>(
      UserSectionAssignmentsService,
    );
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
