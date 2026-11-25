import { Test, TestingModule } from '@nestjs/testing';
import { RolePermissionsService } from './role-permissions.service';
import { RolePermission } from './role-permission.entity/role-permission.entity';
import { Role } from '../roles/role.entity/role.entity';
import { Permission } from '../permissions/permission.entity';
import {
  mockAuditServiceProvider,
  mockDataSourceProvider,
  repositoryProvider,
} from '../../test/test-providers';

describe('RolePermissionsService', () => {
  let service: RolePermissionsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RolePermissionsService,
        repositoryProvider(RolePermission),
        repositoryProvider(Role),
        repositoryProvider(Permission),
        mockDataSourceProvider,
        mockAuditServiceProvider,
      ],
    }).compile();

    service = module.get<RolePermissionsService>(RolePermissionsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
