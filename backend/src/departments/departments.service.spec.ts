import { Test, TestingModule } from '@nestjs/testing';
import { DepartmentsService } from './departments.service';
import { Department } from './department.entity/department.entity';
import {
  mockAuditServiceProvider,
  mockDataSourceProvider,
  repositoryProvider,
} from '../../test/test-providers';

describe('DepartmentsService', () => {
  let service: DepartmentsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DepartmentsService,
        repositoryProvider(Department),
        mockDataSourceProvider,
        mockAuditServiceProvider,
      ],
    }).compile();

    service = module.get<DepartmentsService>(DepartmentsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
