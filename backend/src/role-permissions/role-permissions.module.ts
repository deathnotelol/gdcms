import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { RolePermissionsController } from './role-permissions.controller';
import { RolePermissionsService } from './role-permissions.service';

import { RolePermission } from './role-permission.entity/role-permission.entity';
import { Role } from '../roles/role.entity/role.entity';
import { Permission } from '../permissions/permission.entity';

import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      RolePermission,
      Role,
      Permission,
    ]),
    AuditModule,
  ],
  controllers: [RolePermissionsController],
  providers: [RolePermissionsService],
  exports: [RolePermissionsService],
})
export class RolePermissionsModule {}