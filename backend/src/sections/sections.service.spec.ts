import { Test, TestingModule } from '@nestjs/testing';
import { SectionsService } from './sections.service';
import { Section } from './section.entity/section.entity';
import { Department } from '../departments/department.entity/department.entity';
import { UserSectionAssignmentsService } from '../user-section-assignments/user-section-assignments.service';
import {
  mockAuditServiceProvider,
  mockDataSourceProvider,
  repositoryProvider,
  serviceProvider,
} from '../../test/test-providers';

describe('SectionsService', () => {
  let service: SectionsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SectionsService,
        repositoryProvider(Section),
        repositoryProvider(Department),
        mockDataSourceProvider,
        mockAuditServiceProvider,
        serviceProvider(UserSectionAssignmentsService),
      ],
    }).compile();

    service = module.get<SectionsService>(SectionsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
