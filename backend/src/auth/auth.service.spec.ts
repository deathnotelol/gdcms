import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import {
  mockAuditServiceProvider,
  mockDataSourceProvider,
  mockJwtServiceProvider,
} from '../../test/test-providers';

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        mockJwtServiceProvider,
        mockDataSourceProvider,
        mockAuditServiceProvider,
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
