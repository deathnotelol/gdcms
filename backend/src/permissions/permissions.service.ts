
import {
  Injectable,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';

import { Permission } from './permission.entity';
import { AuditService } from '../audit/audit.service';

import { CreatePermissionDto } from './dto/create-permission.dto/create-permission.dto';
import { UpdatePermissionDto } from './dto/update-permission.dto/update-permission.dto';

@Injectable()
export class PermissionsService {
  constructor(
    @InjectRepository(Permission)
    private readonly permissionRepository: Repository<Permission>,

    private readonly auditService: AuditService,
  ) { }

  async create(
    dto: CreatePermissionDto,
    userId: number,
  ): Promise<Permission> {
    return this.permissionRepository.manager.transaction(
      async (manager) => {
        const repository = manager.getRepository(Permission);

        const { reason, ...permissionData } = dto;

        const existing = await repository.findOne({
          where: [
            { name: permissionData.name },
            { slug: permissionData.slug },
          ],
        });

        if (existing) {
          throw new ConflictException(
            'Permission name or slug already exists',
          );
        }

        const permission = repository.create({
          ...permissionData,
          created_by: userId,
        });

        const savedPermission = await repository.save(permission);

        await this.auditService.createCritical(
          {
            user_id: userId,
            action: 'CREATE',
            entity_type: 'permission',
            entity_id: savedPermission.id,
            description: reason,
            new_values: {
              name: savedPermission.name,
              slug: savedPermission.slug,
              module: savedPermission.module,
              action: savedPermission.action,
              is_active: savedPermission.is_active,
            },
          },
          manager,
        );

        return savedPermission;
      },
    );
  }

  async findAll(): Promise<Permission[]> {
    return this.permissionRepository.find({
      where: { deleted_at: IsNull() },
      order: { id: 'ASC' },
    });
  }

  async findOne(id: number): Promise<Permission> {
    const permission = await this.permissionRepository.findOne({
      where: { id, deleted_at: IsNull() },
    });

    if (!permission) {
      throw new NotFoundException('Permission not found');
    }

    return permission;
  }

  async update(
    id: number,
    dto: UpdatePermissionDto,
    userId: number,
  ): Promise<Permission> {
    return this.permissionRepository.manager.transaction(
      async (manager) => {
        const repository = manager.getRepository(Permission);

        const permission = await repository.findOne({
          where: { id, deleted_at: IsNull() },
        });

        if (!permission) {
          throw new NotFoundException('Permission not found');
        }

        if (permission.is_system) {
          throw new ConflictException(
            'System permissions cannot be modified',
          );
        }

        const { reason, ...updateData } = dto;

        if (
          updateData.name !== undefined ||
          updateData.slug !== undefined
        ) {
          const existing = await repository
            .createQueryBuilder('permission')
            .where('permission.deleted_at IS NULL')
            .andWhere('permission.id != :id', { id })
            .andWhere(
              '(permission.name = :name OR permission.slug = :slug)',
              {
                name: updateData.name ?? permission.name,
                slug: updateData.slug ?? permission.slug,
              },
            )
            .getOne();

          if (existing) {
            throw new ConflictException(
              'Permission name or slug already exists',
            );
          }
        }

        const oldValues = {
          name: permission.name,
          slug: permission.slug,
          module: permission.module,
          action: permission.action,
          description: permission.description,
          is_active: permission.is_active,
        };

        Object.assign(permission, updateData);
        permission.updated_by = userId;

        const savedPermission = await repository.save(permission);

        const newValues = {
          name: savedPermission.name,
          slug: savedPermission.slug,
          module: savedPermission.module,
          action: savedPermission.action,
          description: savedPermission.description,
          is_active: savedPermission.is_active,
        };

        await this.auditService.createCritical(
          {
            user_id: userId,
            action: 'UPDATE',
            entity_type: 'permission',
            entity_id: savedPermission.id,
            description: reason,
            old_values: oldValues,
            new_values: newValues,
          },
          manager,
        );

        return savedPermission;
      },
    );
  }


  async remove(
    id: number,
    reason: string,
    userId: number,
  ): Promise<{ message: string }> {
    return this.permissionRepository.manager.transaction(
      async (manager) => {
        const repository = manager.getRepository(Permission);

        const permission = await repository.findOne({
          where: { id, deleted_at: IsNull() },
        });

        if (!permission) {
          throw new NotFoundException('Permission not found');
        }

        if (permission.is_system) {
          throw new ConflictException(
            'System permissions cannot be deleted',
          );
        }

        const oldValues = {
          name: permission.name,
          slug: permission.slug,
          module: permission.module,
          action: permission.action,
          is_active: permission.is_active,
        };

        permission.deleted_at = new Date();
        permission.updated_by = userId;

        await repository.save(permission);

        await this.auditService.createCritical(
          {
            user_id: userId,
            action: 'DELETE',
            entity_type: 'permission',
            entity_id: permission.id,
            description: reason,
            old_values: oldValues,
          },
          manager,
        );

        return {
          message: 'Permission deleted successfully',
        };
      },
    );
  }

  async restore(
    id: number,
    reason: string,
    userId: number,
  ): Promise<Permission> {
    return this.permissionRepository.manager.transaction(
      async (manager) => {
        const repository = manager.getRepository(Permission);

        const permission = await repository.findOne({
          where: { id },
          withDeleted: true,
        });

        if (!permission) {
          throw new NotFoundException('Permission not found');
        }

        if (!permission.deleted_at) {
          throw new ConflictException(
            'Permission is not deleted',
          );
        }

        if (permission.is_system) {
          throw new ConflictException(
            'System permissions cannot be restored',
          );
        }

        const existing = await repository
          .createQueryBuilder('permission')
          .where('permission.deleted_at IS NULL')
          .andWhere('permission.id != :id', { id })
          .andWhere(
            '(permission.name = :name OR permission.slug = :slug)',
            {
              name: permission.name,
              slug: permission.slug,
            },
          )
          .getOne();

        if (existing) {
          throw new ConflictException(
            'Another active permission already uses this name or slug',
          );
        }

        const oldValues = {
          name: permission.name,
          slug: permission.slug,
          module: permission.module,
          action: permission.action,
          is_active: permission.is_active,
          deleted_at: permission.deleted_at,
        };

        permission.deleted_at = null;
        permission.updated_by = userId;

        const restoredPermission = await repository.save(permission);

        await this.auditService.createCritical(
          {
            user_id: userId,
            action: 'RESTORE',
            entity_type: 'permission',
            entity_id: restoredPermission.id,
            description: reason,
            old_values: oldValues,
            new_values: {
              name: restoredPermission.name,
              slug: restoredPermission.slug,
              module: restoredPermission.module,
              action: restoredPermission.action,
              is_active: restoredPermission.is_active,
              deleted_at: null,
            },
          },
          manager,
        );

        return restoredPermission;
      },
    );
  }

  async deactivate(
    id: number,
    reason: string,
    userId: number,
  ): Promise<Permission> {
    return this.permissionRepository.manager.transaction(
      async (manager) => {
        const repository = manager.getRepository(Permission);

        const permission = await repository.findOne({
          where: { id, deleted_at: IsNull() },
        });

        if (!permission) {
          throw new NotFoundException('Permission not found');
        }

        if (permission.is_system) {
          throw new ConflictException(
            'System permissions cannot be deactivated',
          );
        }

        if (!permission.is_active) {
          throw new ConflictException(
            'Permission is already inactive',
          );
        }

        permission.is_active = false;
        permission.updated_by = userId;

        const updatedPermission = await repository.save(permission);

        await this.auditService.createCritical(
          {
            user_id: userId,
            action: 'DEACTIVATE',
            entity_type: 'permission',
            entity_id: updatedPermission.id,
            description: reason,
            old_values: {
              is_active: true,
            },
            new_values: {
              is_active: false,
            },
          },
          manager,
        );

        return updatedPermission;
      },
    );
  }

  async activate(
    id: number,
    reason: string,
    userId: number,
  ): Promise<Permission> {
    return this.permissionRepository.manager.transaction(
      async (manager) => {
        const repository = manager.getRepository(Permission);

        const permission = await repository.findOne({
          where: { id, deleted_at: IsNull() },
        });

        if (!permission) {
          throw new NotFoundException('Permission not found');
        }

        if (permission.is_system) {
          throw new ConflictException(
            'System permissions cannot be activated',
          );
        }

        if (permission.is_active) {
          throw new ConflictException(
            'Permission is already active',
          );
        }

        permission.is_active = true;
        permission.updated_by = userId;

        const updatedPermission = await repository.save(permission);

        await this.auditService.createCritical(
          {
            user_id: userId,
            action: 'ACTIVATE',
            entity_type: 'permission',
            entity_id: updatedPermission.id,
            description: reason,
            old_values: {
              is_active: false,
            },
            new_values: {
              is_active: true,
            },
          },
          manager,
        );

        return updatedPermission;
      },
    );
  }
}