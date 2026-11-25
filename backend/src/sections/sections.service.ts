
import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';

import {
  DataSource,
  EntityManager,
  Repository,
  QueryFailedError,
} from 'typeorm';

import { Section } from './section.entity/section.entity';
import { Department } from '../departments/department.entity/department.entity';
import { AssistantSecretaryMapping } from '../assistant-secretary-mappings/assistant-secretary-mapping.entity/assistant-secretary-mapping.entity';
import { AuditService } from '../audit/audit.service';
import { UserSectionAssignmentsService } from '../user-section-assignments/user-section-assignments.service';

import { CreateSectionDto } from './dto/create-section.dto/create-section.dto';
import { UpdateSectionDto } from './dto/update-section.dto/update-section.dto';

const SYSTEM_ADMINISTRATOR = 'system_administrator';
const ASSISTANT_SECRETARY = 'assistant_secretary';

/** Minimal actor context supplied by the authenticated request. */
export interface SectionActor {
  userId: number;
  roleCode: string;
  departmentId: number | null;
}

@Injectable()
export class SectionsService {
  constructor(
    @InjectRepository(Section)
    private readonly sectionRepository: Repository<Section>,

    @InjectRepository(Department)
    private readonly departmentRepository: Repository<Department>,

    private readonly dataSource: DataSource,

    private readonly auditService: AuditService,

    private readonly userSectionAssignmentsService: UserSectionAssignmentsService,
  ) {}

  /**
   * Create a new Section.
   * New Sections must remain inactive until staffing requirements are met.
   */
  async create(dto: CreateSectionDto, actor: SectionActor) {
    return this.dataSource.transaction(async (manager) => {
      const departmentRepository = manager.getRepository(Department);
      const sectionRepository = manager.getRepository(Section);

      const departmentId = await this.resolveManageableDepartment(
        manager,
        actor,
        dto.department_id,
      );

      const department = await departmentRepository.findOne({
        where: {
          id: departmentId,
          isActive: true,
        },
      });

      if (!department) {
        throw new NotFoundException('Active department not found');
      }

      const existingSection = await sectionRepository.findOne({
        where: {
          department_id: departmentId,
          code: dto.code,
        },
      });

      if (existingSection) {
        throw new ConflictException(
          'Section code already exists in this department',
        );
      }

      const section = sectionRepository.create({
        department_id: departmentId,
        name: dto.name,
        code: dto.code,
        description: dto.description ?? null,
        is_active: false,
        created_by: actor.userId,
        updated_by: null,
      });

      let savedSection: Section;

      try {
        savedSection = await sectionRepository.save(section);
      } catch (error) {
        if (
          error instanceof QueryFailedError &&
          (error as any).driverError?.code === 'ER_DUP_ENTRY'
        ) {
          throw new ConflictException(
            'Section code already exists in this department',
          );
        }

        throw error;
      }

      await this.auditService.createCritical(
        {
          user_id: actor.userId,
          action: 'CREATE_SECTION',
          entity_type: 'section',
          entity_id: Number(savedSection.id),
          description: 'Section created in inactive status',
          new_values: {
            department_id: savedSection.department_id,
            name: savedSection.name,
            code: savedSection.code,
            description: savedSection.description,
            is_active: savedSection.is_active,
          },
        },
        manager,
      );

      return savedSection;
    });
  }

  /**
   * Get all Sections.
   */
  async findAll(departmentId?: number, actor?: SectionActor) {
    const scopedDepartmentId = actor
      ? await this.resolveReadableDepartment(
          this.sectionRepository.manager,
          actor,
          departmentId,
        )
      : departmentId;

    const query = this.sectionRepository
      .createQueryBuilder('section')
      .leftJoinAndSelect('section.department', 'department')
      .orderBy('section.id', 'ASC');

    if (scopedDepartmentId !== undefined) {
      query.andWhere(
        'section.department_id = :departmentId',
        { departmentId: scopedDepartmentId },
      );
    }

    return query.getMany();
  }

  /**
   * Get one Section.
   */
  async findOne(id: number, actor?: SectionActor) {
    const section = await this.sectionRepository.findOne({
      where: { id },
      relations: ['department'],
    });

    if (!section) {
      throw new NotFoundException('Section not found');
    }

    if (actor) {
      let scopedDepartmentId: number | undefined;

      try {
        scopedDepartmentId = await this.resolveReadableDepartment(
          this.sectionRepository.manager,
          actor,
        );
      } catch (error) {
        if (error instanceof ForbiddenException) {
          throw new NotFoundException('Section not found');
        }
        throw error;
      }

      if (
        scopedDepartmentId === undefined ||
        Number(scopedDepartmentId) !== Number(section.department_id)
      ) {
        throw new NotFoundException('Section not found');
      }
    }

    return section;
  }

  /**
   * Update Section information.
   * Department ownership cannot be changed.
   */
  async update(
    id: number,
    dto: UpdateSectionDto,
    actor: SectionActor,
  ) {
    // F37: Department ownership is permanent. UpdateSectionDto does not
    // declare department_id (and the global ValidationPipe forbids unknown
    // fields), but reject it here as defense in depth for every caller,
    // including internal callers that bypass the HTTP layer.
    if (Object.prototype.hasOwnProperty.call(dto, 'department_id')) {
      throw new BadRequestException(
        'A Section cannot be moved to another Department.',
      );
    }

    const hasChanges =
      dto.name !== undefined ||
      dto.code !== undefined ||
      dto.description !== undefined;

    if (!hasChanges) {
      throw new BadRequestException(
        'At least one field must be provided for update',
      );
    }

    if (!dto.reason || !dto.reason.trim()) {
      throw new BadRequestException(
        'A reason is required for Section updates',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const sectionRepository = manager.getRepository(Section);

      const section = await sectionRepository
        .createQueryBuilder('section')
        .setLock('pessimistic_write')
        .where('section.id = :id', { id })
        .getOne();

      if (!section) {
        throw new NotFoundException('Section not found');
      }

      await this.resolveManageableDepartment(
        manager,
        actor,
        section.department_id,
      );

      if (dto.code !== undefined && dto.code !== section.code) {
        const duplicate = await sectionRepository.findOne({
          where: {
            department_id: section.department_id,
            code: dto.code,
          },
        });

        if (duplicate) {
          throw new ConflictException(
            'Section code already exists in this department',
          );
        }
      }

      const oldValues = {
        name: section.name,
        code: section.code,
        description: section.description,
      };

      if (dto.name !== undefined) {
        section.name = dto.name;
      }

      if (dto.code !== undefined) {
        section.code = dto.code;
      }

      if (dto.description !== undefined) {
        section.description = dto.description;
      }

      section.updated_by = actor.userId;

      let updatedSection: Section;

      try {
        updatedSection = await sectionRepository.save(section);
      } catch (error) {
        if (
          error instanceof QueryFailedError &&
          (error as any).driverError?.code === 'ER_DUP_ENTRY'
        ) {
          throw new ConflictException(
            'Section code already exists in this department',
          );
        }

        throw error;
      }

      await this.auditService.createCritical(
        {
          user_id: actor.userId,
          action: 'UPDATE_SECTION',
          entity_type: 'section',
          entity_id: Number(updatedSection.id),
          description: dto.reason.trim(),
          old_values: oldValues,
          new_values: {
            name: updatedSection.name,
            code: updatedSection.code,
            description: updatedSection.description,
          },
        },
        manager,
      );

      return updatedSection;
    });
  }

  /**
   * Deactivate Section.
   */
  async deactivate(
    id: number,
    reason: string,
    actor: SectionActor,
  ) {
    return this.changeStatus(id, false, reason, actor);
  }

  /**
   * Activate Section.
   */
  async activate(
    id: number,
    reason: string,
    actor: SectionActor,
  ) {
    return this.changeStatus(id, true, reason, actor);
  }

  /**
   * Shared activation/deactivation workflow.
   */
  private async changeStatus(
    id: number,
    isActive: boolean,
    reason: string,
    actor: SectionActor,
  ) {
    if (!reason || !reason.trim()) {
      throw new BadRequestException(
        'A reason is required for Section status changes',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const sectionRepository = manager.getRepository(Section);

      const section = await sectionRepository
        .createQueryBuilder('section')
        .setLock('pessimistic_write')
        .where('section.id = :id', { id })
        .getOne();

      if (!section) {
        throw new NotFoundException('Section not found');
      }

      await this.resolveManageableDepartment(
        manager,
        actor,
        section.department_id,
      );

      if (section.is_active === isActive) {
        throw new ConflictException(
          isActive
            ? 'Section is already active'
            : 'Section is already inactive',
        );
      }

      // Check staffing requirements before activating.
      if (isActive) {
        await this.userSectionAssignmentsService.validateSectionStaffing(
          section.id,
          manager,
        );
      }

      const oldStatus = section.is_active;

      section.is_active = isActive;
      section.updated_by = actor.userId;

      const updatedSection = await sectionRepository.save(section);

      await this.auditService.createCritical(
        {
          user_id: actor.userId,
          action: isActive
            ? 'ACTIVATE_SECTION'
            : 'DEACTIVATE_SECTION',
          entity_type: 'section',
          entity_id: Number(updatedSection.id),
          description: reason.trim(),
          old_values: {
            is_active: oldStatus,
          },
          new_values: {
            is_active: isActive,
          },
        },
        manager,
      );

      return updatedSection;
    });
  }

  /**
   * Resolve the Department a caller is allowed to manage.
   * Assistant Secretary scope comes from the active mapping, never from the
   * request body. System Administrators retain system-level administration.
   */
  private async resolveManageableDepartment(
    manager: EntityManager,
    actor: SectionActor,
    requestedDepartmentId?: number | null,
  ): Promise<number> {
    if (
      actor.roleCode !== SYSTEM_ADMINISTRATOR &&
      actor.roleCode !== ASSISTANT_SECRETARY
    ) {
      throw new ForbiddenException(
        'You do not have permission to manage Sections.',
      );
    }

    const departmentId = await this.resolveReadableDepartment(
      manager,
      actor,
      requestedDepartmentId,
    );

    if (departmentId === undefined) {
      throw new ForbiddenException(
        'A Department is required for Section management.',
      );
    }

    return departmentId;
  }

  /**
   * Resolve the Department a caller may read. Non-admins are always confined
   * to their own scope; an explicit cross-Department filter is rejected.
   */
  private async resolveReadableDepartment(
    manager: EntityManager,
    actor: SectionActor,
    requestedDepartmentId?: number | null,
  ): Promise<number | undefined> {
    if (actor.roleCode === SYSTEM_ADMINISTRATOR) {
      return requestedDepartmentId ?? undefined;
    }

    let scopedDepartmentId: number | null = null;

    if (actor.roleCode === ASSISTANT_SECRETARY) {
      const mapping = await manager
        .getRepository(AssistantSecretaryMapping)
        .createQueryBuilder('mapping')
        .where('mapping.user_id = :userId', { userId: actor.userId })
        .andWhere('mapping.end_date IS NULL')
        .getOne();

      if (!mapping) {
        throw new ForbiddenException(
          'No active Assistant Secretary mapping was found.',
        );
      }

      scopedDepartmentId = mapping.department_id;
    } else {
      scopedDepartmentId = actor.departmentId;
    }

    if (scopedDepartmentId === null || scopedDepartmentId === undefined) {
      throw new ForbiddenException(
        'Your account has no Department scope for Sections.',
      );
    }

    if (
      requestedDepartmentId !== undefined &&
      requestedDepartmentId !== null &&
      Number(requestedDepartmentId) !== Number(scopedDepartmentId)
    ) {
      throw new ForbiddenException(
        'The requested Section scope is outside your Department.',
      );
    }

    return Number(scopedDepartmentId);
  }
}
