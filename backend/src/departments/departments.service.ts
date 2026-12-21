import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, QueryFailedError, Repository } from 'typeorm';

import { AuditService } from '../audit/audit.service';
import { AssistantSecretaryMapping } from '../assistant-secretary-mappings/assistant-secretary-mapping.entity/assistant-secretary-mapping.entity';
import {
  AssignmentRequestStatus,
} from '../assignment-requests/assignment-request.enums';
import { AssignmentRequest } from '../assignment-requests/assignment-request.entity/assignment-request.entity';
import { Section } from '../sections/section.entity/section.entity';
import { User } from '../users/user.entity';
import { UserDepartmentAssignment } from '../user-department-assignments/user-department-assignment.entity/user-department-assignment.entity';
import { UserSectionAssignment } from '../user-section-assignments/user-section-assignment.entity/user-section-assignment.entity';
import { Department } from './department.entity/department.entity';
import { CreateDepartmentDto } from './dto/create-department.dto/create-department.dto';
import { DepartmentStatusDto } from './dto/department-status.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto/update-department.dto';

const DEPARTMENT_SELECT = {
  id: true,
  name: true,
  code: true,
  unitType: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  users: {
    id: true,
    username: true,
    fullName: true,
    roleId: true,
    isActive: true,
  },
};

const IMMUTABLE_UPDATE_FIELDS = [
  'department_id',
  'section_id',
  'sections',
  'users',
  'userIds',
  'isActive',
  'is_active',
  'createdAt',
  'updatedAt',
];

function hasOwn(target: object, property: string): boolean {
  return Object.prototype.hasOwnProperty.call(target, property);
}

function isDuplicateEntryError(error: unknown): boolean {
  return (
    error instanceof QueryFailedError &&
    (error as { driverError?: { code?: string } }).driverError?.code ===
      'ER_DUP_ENTRY'
  );
}

@Injectable()
export class DepartmentsService {
  constructor(
    @InjectRepository(Department)
    private readonly departmentRepository: Repository<Department>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
  ) {}

  /**
   * List Departments. Inactive Departments are opt-in so existing read-only
   * consumers keep receiving the active-only list they rely on.
   */
  async findAll(includeInactive = false): Promise<Department[]> {
    return this.departmentRepository.find({
      where: includeInactive ? {} : { isActive: true },
      relations: ['users'],
      select: DEPARTMENT_SELECT,
      order: { id: 'ASC' },
    });
  }

  /** Get one Department, including inactive ones, for the detail view. */
  async findOne(id: number): Promise<Department> {
    const department = await this.departmentRepository.findOne({
      where: { id },
      relations: ['users'],
      select: DEPARTMENT_SELECT,
    });

    if (!department) {
      throw new NotFoundException('Department not found');
    }

    return department;
  }

  /** Create an active Department using only the existing Department fields. */
  async create(
    dto: CreateDepartmentDto,
    actorUserId: number,
  ): Promise<Department> {
    const saved = await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(Department);
      await this.assertIdentityAvailable(repository, dto.name, dto.code);

      const department = repository.create({
        name: dto.name,
        code: dto.code,
        unitType: dto.unitType,
        isActive: true,
      });

      let created: Department;
      try {
        created = await repository.save(department);
      } catch (error) {
        if (isDuplicateEntryError(error)) {
          throw new ConflictException(
            'Department name or code already exists',
          );
        }
        throw error;
      }

      await this.auditService.createCritical(
        {
          user_id: actorUserId,
          action: 'CREATE_DEPARTMENT',
          entity_type: 'department',
          entity_id: Number(created.id),
          description: 'Department created',
          new_values: {
            name: created.name,
            code: created.code,
            unitType: created.unitType,
            isActive: created.isActive,
          },
        },
        manager,
      );

      return created;
    });

    return this.findOne(Number(saved.id));
  }

  /** Edit Department metadata. Relationships, Sections, and status are immutable here. */
  async update(
    id: number,
    dto: UpdateDepartmentDto,
    actorUserId: number,
  ): Promise<Department> {
    for (const field of IMMUTABLE_UPDATE_FIELDS) {
      if (hasOwn(dto, field)) {
        throw new BadRequestException(
          'Department relationships, Sections, users, and status cannot be changed through Department update',
        );
      }
    }

    const hasChanges =
      dto.name !== undefined ||
      dto.code !== undefined ||
      dto.unitType !== undefined;

    if (!hasChanges) {
      throw new BadRequestException(
        'At least one Department field must be provided for update',
      );
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(Department);
      const department = await repository
        .createQueryBuilder('department')
        .setLock('pessimistic_write')
        .where('department.id = :id', { id })
        .getOne();

      if (!department) {
        throw new NotFoundException('Department not found');
      }

      if (dto.name !== undefined || dto.code !== undefined) {
        await this.assertIdentityAvailable(
          repository,
          dto.name ?? department.name,
          dto.code ?? department.code,
          department.id,
        );
      }

      const oldValues = {
        name: department.name,
        code: department.code,
        unitType: department.unitType,
      };

      if (dto.name !== undefined) {
        department.name = dto.name;
      }
      if (dto.code !== undefined) {
        department.code = dto.code;
      }
      if (dto.unitType !== undefined) {
        department.unitType = dto.unitType;
      }

      let updated: Department;
      try {
        updated = await repository.save(department);
      } catch (error) {
        if (isDuplicateEntryError(error)) {
          throw new ConflictException(
            'Department name or code already exists',
          );
        }
        throw error;
      }

      await this.auditService.createCritical(
        {
          user_id: actorUserId,
          action: 'UPDATE_DEPARTMENT',
          entity_type: 'department',
          entity_id: Number(updated.id),
          description: 'Department metadata updated',
          old_values: oldValues,
          new_values: {
            name: updated.name,
            code: updated.code,
            unitType: updated.unitType,
          },
        },
        manager,
      );

      return updated;
    });

    return this.findOne(Number(saved.id));
  }

  async deactivate(
    id: number,
    actorUserId: number,
    reason: string,
  ): Promise<Department> {
    return this.changeStatus(id, false, actorUserId, reason);
  }

  async activate(
    id: number,
    actorUserId: number,
    reason: string,
  ): Promise<Department> {
    return this.changeStatus(id, true, actorUserId, reason);
  }

  private async changeStatus(
    id: number,
    isActive: boolean,
    actorUserId: number,
    reason: string,
  ): Promise<Department> {
    if (!reason || !reason.trim()) {
      throw new BadRequestException(
        'A reason is required for Department status changes',
      );
    }

    if (reason.trim().length > 500) {
      throw new BadRequestException('The reason must not exceed 500 characters');
    }

    const trimmedReason = reason.trim();
    const saved = await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(Department);
      const department = await repository
        .createQueryBuilder('department')
        .setLock('pessimistic_write')
        .where('department.id = :id', { id })
        .getOne();

      if (!department) {
        throw new NotFoundException('Department not found');
      }

      if (department.isActive === isActive) {
        throw new ConflictException(
          `Department is already ${isActive ? 'active' : 'inactive'}`,
        );
      }

      if (!isActive) {
        await this.assertNoActiveDepartmentDependents(manager, id);
      }

      department.isActive = isActive;

      let updated: Department;
      try {
        updated = await repository.save(department);
      } catch (error) {
        if (isDuplicateEntryError(error)) {
          throw new ConflictException(
            'Department name or code already exists',
          );
        }
        throw error;
      }

      await this.auditService.createCritical(
        {
          user_id: actorUserId,
          action: isActive ? 'ACTIVATE_DEPARTMENT' : 'DEACTIVATE_DEPARTMENT',
          entity_type: 'department',
          entity_id: Number(updated.id),
          description: isActive
            ? `Department activated: ${trimmedReason}`
            : `Department deactivated: ${trimmedReason}`,
          old_values: { isActive: !isActive },
          new_values: { isActive, reason: trimmedReason },
        },
        manager,
      );

      return updated;
    });

    return this.findOne(Number(saved.id));
  }

  /**
   * F12: active operational records anchor a Department. Deactivation must
   * not orphan them or silently rewrite their scope. Historical records with
   * an end date are intentionally ignored.
   */
  private async assertNoActiveDepartmentDependents(
    manager: EntityManager,
    departmentId: number,
  ): Promise<void> {
    const activeSections = await manager
      .getRepository(Section)
      .createQueryBuilder('section')
      .where('section.department_id = :departmentId', { departmentId })
      .andWhere('section.is_active = :active', { active: true })
      .getCount();

    if (activeSections > 0) {
      throw new ConflictException(
        'Cannot deactivate a Department with active Sections.',
      );
    }

    const activeDepartmentAssignments = await manager
      .getRepository(UserDepartmentAssignment)
      .createQueryBuilder('assignment')
      .where('assignment.department_id = :departmentId', { departmentId })
      .andWhere('assignment.end_date IS NULL')
      .getCount();

    if (activeDepartmentAssignments > 0) {
      throw new ConflictException(
        'Cannot deactivate a Department with active Department assignments.',
      );
    }

    const activeSectionAssignments = await manager
      .getRepository(UserSectionAssignment)
      .createQueryBuilder('assignment')
      .innerJoin('assignment.section', 'section')
      .where('section.department_id = :departmentId', { departmentId })
      .andWhere('assignment.end_date IS NULL')
      .getCount();

    if (activeSectionAssignments > 0) {
      throw new ConflictException(
        'Cannot deactivate a Department with active Section assignments.',
      );
    }

    const activeMappings = await manager
      .getRepository(AssistantSecretaryMapping)
      .createQueryBuilder('mapping')
      .where('mapping.department_id = :departmentId', { departmentId })
      .andWhere('mapping.end_date IS NULL')
      .getCount();

    if (activeMappings > 0) {
      throw new ConflictException(
        'Cannot deactivate a Department with an active Assistant Secretary mapping.',
      );
    }

    const activeUserPointers = await manager
      .getRepository(User)
      .createQueryBuilder('user')
      .where('user.department_id = :departmentId', { departmentId })
      .andWhere('user.isActive = :active', { active: true })
      .getCount();

    if (activeUserPointers > 0) {
      throw new ConflictException(
        'Cannot deactivate a Department with active user Department pointers.',
      );
    }

    const pendingRequests = await manager
      .getRepository(AssignmentRequest)
      .createQueryBuilder('request')
      .where('request.status = :status', {
        status: AssignmentRequestStatus.PENDING,
      })
      .andWhere(
        '(request.target_department_id = :departmentId OR request.source_department_id = :departmentId)',
        { departmentId },
      )
      .getCount();

    if (pendingRequests > 0) {
      throw new ConflictException(
        'Cannot deactivate a Department with pending assignment requests referring to it.',
      );
    }
  }

  private async assertIdentityAvailable(
    repository: Repository<Department>,
    name: string,
    code: string,
    excludeId?: number,
  ): Promise<void> {
    const matches = await repository.find({
      where: [{ name }, { code }],
      select: { id: true },
    });

    const conflict = matches.find(
      (department) => department.id !== excludeId,
    );

    if (conflict) {
      throw new ConflictException('Department name or code already exists');
    }
  }
}
