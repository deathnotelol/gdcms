import { Test, TestingModule } from '@nestjs/testing';
import { UserSectionAssignmentsController } from './user-section-assignments.controller';
import { UserSectionAssignmentsService } from './user-section-assignments.service';
import { serviceProvider } from '../../test/test-providers';

describe('UserSectionAssignmentsController', () => {
  let controller: UserSectionAssignmentsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UserSectionAssignmentsController],
      providers: [serviceProvider(UserSectionAssignmentsService)],
    }).compile();

    controller = module.get<UserSectionAssignmentsController>(
      UserSectionAssignmentsController,
    );
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
