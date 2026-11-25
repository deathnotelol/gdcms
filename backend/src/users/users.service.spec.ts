import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service';
import { User } from './user.entity';
import {
  mockAuditServiceProvider,
  mockDataSourceProvider,
  repositoryProvider,
} from '../../test/test-providers';

describe('UsersService', () => {
  let service: UsersService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        repositoryProvider(User),
        mockDataSourceProvider,
        mockAuditServiceProvider,
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
