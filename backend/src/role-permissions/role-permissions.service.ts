import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository, QueryFailedError } from 'typeorm';

import { RolePermission } from './role-permission.entity/role-permission.entity';
import { Role } from '../roles/role.entity/role.entity';
import { Permission } from '../permissions/permission.entity';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class RolePermissionsService {
  constructor(
    @InjectRepository(RolePermission)
    private readonly rolePermissionRepository: Repository<RolePermission>,

    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,

    @InjectRepository(Permission)
    private readonly permissionRepository: Repository<Permission>,

    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
  ) { }

  async assignPermission(
    roleId: number,
    permissionId: number,
    reason: string,
    userId: number,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const roleRepository = manager.getRepository(Role);
      const permissionRepository = manager.getRepository(Permission);
      const rolePermissionRepository =
        manager.getRepository(RolePermission);

      const role = await roleRepository.findOne({
        where: { id: roleId, isActive: true },
      });

      if (!role) {
        throw new NotFoundException('Role not found or inactive');
      }

      const permission = await permissionRepository.findOne({
        where: {
          id: permissionId,
          is_active: true,
        },
      });

      if (!permission) {
        throw new NotFoundException(
          'Permission not found or inactive',
        );
      }

      const existing = await rolePermissionRepository.findOne({
        where: {
          role_id: roleId,
          permission_id: permissionId,
        },
      });

      if (existing) {
        throw new ConflictException(
          'Permission is already assigned to this role',
        );
      }

      const rolePermission = rolePermissionRepository.create({
        role_id: roleId,
        permission_id: permissionId,
        created_by: userId,
      });

      let saved: RolePermission;

      try {
        saved = await rolePermissionRepository.save(rolePermission);
      } catch (error) {
        if (
          error instanceof QueryFailedError &&
          (error as any).driverError?.code === 'ER_DUP_ENTRY'
        ) {
          throw new ConflictException(
            'Permission is already assigned to this role',
          );
        }

        throw error;
      }

      await this.auditService.createCritical(
        {
          user_id: userId,
          action: 'ASSIGN_PERMISSION',
          entity_type: 'role_permission',
          entity_id: saved.id,
          description: reason,
          new_values: {
            role_id: roleId,
            permission_id: permissionId,
          },
        },
        manager,
      );

      return {
        message: 'Permission assigned successfully',
        data: saved,
      };
    });
  }

  async findPermissionsByRole(roleId: number) {
    const role = await this.roleRepository.findOne({
      where: {
        id: roleId,
        isActive: true,
      },
    });

    if (!role) {
      throw new NotFoundException('Role not found');
    }

    const assignments = await this.rolePermissionRepository
      .createQueryBuilder('assignment')
      .innerJoinAndSelect(
        'assignment.permission',
        'permission',
        'permission.deleted_at IS NULL AND permission.is_active = :isActive',
        { isActive: true },
      )
      .where('assignment.role_id = :roleId', { roleId })
      .orderBy('assignment.id', 'ASC')
      .getMany();

    return {
      role: {
        id: role.id,
        name: role.name,
        code: role.code,
      },
      permissions: assignments.map((item) => ({
        id: item.permission.id,
        name: item.permission.name,
        slug: item.permission.slug,
        module: item.permission.module,
        action: item.permission.action,
        is_active: item.permission.is_active,
      })),
    };
  }

  async revokePermission(
    roleId: number,
    permissionId: number,
    reason: string,
    userId: number,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(RolePermission);

      const assignment = await repository.findOne({
        where: {
          role_id: roleId,
          permission_id: permissionId,
        },
      });

      if (!assignment) {
        throw new NotFoundException(
          'Permission assignment not found',
        );
      }

      await this.auditService.createCritical(
        {
          user_id: userId,
          action: 'REVOKE_PERMISSION',
          entity_type: 'role_permission',
          entity_id: assignment.id,
          description: reason,
          old_values: {
            role_id: roleId,
            permission_id: permissionId,
          },
        },
        manager,
      );

      await repository.remove(assignment);

      return {
        message: 'Permission revoked successfully',
      };
    });
  }
}