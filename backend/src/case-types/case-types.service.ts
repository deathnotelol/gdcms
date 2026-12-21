import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  Repository,
  SelectQueryBuilder,
} from 'typeorm';

import { AuditService } from '../audit/audit.service';
import { Case } from '../case-management/case.entity/case.entity';
import { Department } from '../departments/department.entity/department.entity';

import { CaseType } from './case-type.entity/case-type.entity';
import {
  CaseTypePaginationDto,
  CaseTypeResponseDto,
  PaginatedCaseTypeResponseDto,
} from './dto/case-type-response.dto/case-type-response.dto';
import { CaseTypeQueryDto } from './dto/case-type-query.dto/case-type-query.dto';
import { toCaseTypeResponse } from './case-type.mapper';

const AUDIT_ENTITY = 'case_type';
const MAX_DESCRIPTION_LENGTH = 5000;
const MAX_REASON_LENGTH = 500;
const MAX_NOTES_LENGTH = 2000;

const SYSTEM_ADMINISTRATOR = 'system_administrator';
const EXECUTIVE_OFFICER = 'executive_officer';
const ASSISTANT_SECRETARY = 'assistant_secretary';
const STAFF = 'staff';
const CASE_TYPE_MANAGEMENT_ROLES = [SYSTEM_ADMINISTRATOR, 'officer'];
const CASE_TYPE_READ_ROLES = [
  SYSTEM_ADMINISTRATOR,
  EXECUTIVE_OFFICER,
  ASSISTANT_SECRETARY,
  'officer',
  STAFF,
];

/** Minimal actor context supplied by the authenticated request. */
export interface CaseTypeActor {
  userId: number;
  roleCode: string;
  departmentId: number | null;
}

export interface CreateCaseTypeInput {
  departmentId: number;
  code: string;
  name: string;
  description?: string;
  notes?: string;
}

export interface UpdateCaseTypeInput {
  name?: string;
  description?: string;
  notes?: string;
}

export interface CaseTypeStatusInput {
  reason: string;
  notes?: string;
}

@Injectable()
export class CaseTypesService {
  constructor(
    @InjectRepository(CaseType)
    private readonly caseTypeRepository: Repository<CaseType>,
    @InjectRepository(Case)
    private readonly caseRepository: Repository<Case>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
  ) {}

  async create(
    input: CreateCaseTypeInput,
    actor: CaseTypeActor,
  ): Promise<CaseTypeResponseDto> {
    this.assertText(input.code, 'code', 2, 50);
    this.assertText(input.name, 'name', 2, 150);
    this.assertDescription(input.description);
    this.assertNotes(input.notes);

    return this.dataSource.transaction(async (manager) => {
      const departmentId = await this.resolveManagedDepartment(
        manager,
        actor,
        input.departmentId,
      );
      const department = await this.getActiveDepartment(manager, departmentId);

      await this.ensureCodeAvailable(
        manager,
        department.id,
        input.code.trim(),
      );

      const caseType = manager.create(CaseType, {
        department_id: department.id,
        code: input.code.trim(),
        name: input.name.trim(),
        description: this.normalizeDescription(input.description),
        is_active: true,
        created_by: actor.userId,
        updated_by: actor.userId,
      });

      const saved = await manager.save(CaseType, caseType);

      await this.auditService.createCritical(
        {
          user_id: actor.userId,
          action: 'CASE_TYPE_CREATED',
          entity_type: AUDIT_ENTITY,
          entity_id: saved.id,
          description: 'Case type created.',
          old_values: null,
          new_values: this.snapshot(saved),
        },
        manager,
      );

      return toCaseTypeResponse(saved);
    });
  }

  async update(
    caseTypeId: number,
    input: UpdateCaseTypeInput,
    actor: CaseTypeActor,
  ): Promise<CaseTypeResponseDto> {
    this.assertNotes(input.notes);
    this.assertDescription(input.description);

    if (input.name === undefined && input.description === undefined) {
      throw new BadRequestException('At least one Case Type field is required.');
    }

    if (input.name !== undefined) {
      this.assertText(input.name, 'name', 2, 150);
    }

    return this.dataSource.transaction(async (manager) => {
      const caseType = await this.getForMutation(manager, caseTypeId, actor);
      const oldValues = this.snapshot(caseType);

      if (input.name !== undefined) {
        caseType.name = input.name.trim();
      }
      if (input.description !== undefined) {
        caseType.description = this.normalizeDescription(input.description);
      }
      caseType.updated_by = actor.userId;

      const saved = await manager.save(CaseType, caseType);

      await this.auditService.createCritical(
        {
          user_id: actor.userId,
          action: 'CASE_TYPE_UPDATED',
          entity_type: AUDIT_ENTITY,
          entity_id: saved.id,
          description: 'Case type details updated.',
          old_values: oldValues,
          new_values: this.snapshot(saved),
        },
        manager,
      );

      return toCaseTypeResponse(saved);
    });
  }

  async deactivate(
    caseTypeId: number,
    input: CaseTypeStatusInput,
    actor: CaseTypeActor,
  ): Promise<CaseTypeResponseDto> {
    return this.changeStatus(
      caseTypeId,
      false,
      'CASE_TYPE_DEACTIVATED',
      'Case type deactivated.',
      input,
      actor,
    );
  }

  async activate(
    caseTypeId: number,
    input: CaseTypeStatusInput,
    actor: CaseTypeActor,
  ): Promise<CaseTypeResponseDto> {
    return this.changeStatus(
      caseTypeId,
      true,
      'CASE_TYPE_ACTIVATED',
      'Case type activated.',
      input,
      actor,
    );
  }

  async remove(
    caseTypeId: number,
    input: CaseTypeStatusInput,
    actor: CaseTypeActor,
  ): Promise<void> {
    this.assertReason(input.reason, 'A removal reason is required.');
    this.assertNotes(input.notes);

    await this.dataSource.transaction(async (manager) => {
      const caseType = await this.getForMutation(manager, caseTypeId, actor);

      if (actor.roleCode !== SYSTEM_ADMINISTRATOR) {
        throw new ForbiddenException(
          'Case Types cannot be removed; deactivate them instead.',
        );
      }

      const caseCount = await manager
        .getRepository(Case)
        .createQueryBuilder('caseRecord')
        .where('caseRecord.case_type_id = :caseTypeId', { caseTypeId })
        .getCount();

      if (caseCount > 0) {
        throw new ConflictException(
          'This Case Type cannot be removed because Cases still reference it.',
        );
      }

      await this.auditService.createCritical(
        {
          user_id: actor.userId,
          action: 'CASE_TYPE_REMOVED',
          entity_type: AUDIT_ENTITY,
          entity_id: caseType.id,
          description: input.reason.trim(),
          old_values: this.snapshot(caseType),
          new_values: null,
        },
        manager,
      );

      await manager.remove(CaseType, caseType);
    });
  }

  async findAll(
    query: CaseTypeQueryDto,
    actor: CaseTypeActor,
  ): Promise<PaginatedCaseTypeResponseDto> {
    const scope = await this.resolveReadScope(
      this.caseTypeRepository.manager,
      actor,
      query,
    );
    const qb = this.caseTypeRepository.createQueryBuilder('caseType');
    const departmentId = scope.departmentId ?? query.department_id;

    if (departmentId !== undefined) {
      await this.getActiveDepartment(this.caseTypeRepository.manager, departmentId);
      qb.andWhere('caseType.department_id = :filterDepartmentId', {
        filterDepartmentId: departmentId,
      });
    }

    if (scope.activeOnly) {
      if (query.is_active === false) {
        throw new ForbiddenException(
          'Staff may read only active Case Types.',
        );
      }
      qb.andWhere('caseType.is_active = :activeOnly', { activeOnly: true });
    } else if (query.is_active !== undefined) {
      qb.andWhere('caseType.is_active = :filterActive', {
        filterActive: query.is_active,
      });
    }

    if (query.search !== undefined) {
      qb.andWhere(
        '(caseType.code LIKE :search OR caseType.name LIKE :search)',
        { search: `%${query.search}%` },
      );
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    if (!Number.isInteger(page) || page < 1) {
      throw new BadRequestException('page must be a positive integer.');
    }
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new BadRequestException('limit must be between 1 and 100.');
    }

    qb.orderBy('caseType.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    const totalPages = Math.ceil(total / limit);

    const pagination: CaseTypePaginationDto = {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    };

    return {
      data: items.map(toCaseTypeResponse),
      pagination,
    };
  }

  async findOne(
    caseTypeId: number,
    actor: CaseTypeActor,
  ): Promise<CaseTypeResponseDto> {
    const caseType = await this.caseTypeRepository.findOne({
      where: { id: caseTypeId },
    });

    if (!caseType) {
      throw new NotFoundException('Case Type not found.');
    }

    const scope = await this.resolveReadScope(
      this.caseTypeRepository.manager,
      actor,
    );

    if (
      scope.departmentId !== undefined &&
      Number(caseType.department_id) !== Number(scope.departmentId)
    ) {
      throw new NotFoundException('Case Type not found.');
    }

    if (scope.activeOnly && !caseType.is_active) {
      throw new NotFoundException('Case Type not found.');
    }

    return toCaseTypeResponse(caseType);
  }

  /** Used by CaseManagementService before assigning a type to a Case. */
  async assertActiveForAssignment(
    caseTypeId: number,
    departmentId: number,
    manager?: EntityManager,
  ): Promise<CaseType> {
    const repository = manager
      ? manager.getRepository(CaseType)
      : this.caseTypeRepository;
    const caseType = await repository.findOne({
      where: { id: caseTypeId },
    });

    if (!caseType || !caseType.is_active) {
      throw new BadRequestException(
        'The Case Type is not active and cannot be assigned to a Case.',
      );
    }

    if (Number(caseType.department_id) !== Number(departmentId)) {
      throw new BadRequestException(
        'The Case Type must belong to the Case Department.',
      );
    }

    return caseType;
  }

  private async changeStatus(
    caseTypeId: number,
    isActive: boolean,
    action: string,
    description: string,
    input: CaseTypeStatusInput,
    actor: CaseTypeActor,
  ): Promise<CaseTypeResponseDto> {
    this.assertReason(input.reason, 'A status reason is required.');
    this.assertNotes(input.notes);

    return this.dataSource.transaction(async (manager) => {
      const caseType = await this.getForMutation(manager, caseTypeId, actor);
      const oldValues = this.snapshot(caseType);

      caseType.is_active = isActive;
      caseType.updated_by = actor.userId;

      const saved = await manager.save(CaseType, caseType);

      await this.auditService.createCritical(
        {
          user_id: actor.userId,
          action,
          entity_type: AUDIT_ENTITY,
          entity_id: saved.id,
          description: `${description} ${input.reason.trim()}`,
          old_values: oldValues,
          new_values: this.snapshot(saved),
        },
        manager,
      );

      return toCaseTypeResponse(saved);
    });
  }

  private async getForMutation(
    manager: EntityManager,
    caseTypeId: number,
    actor: CaseTypeActor,
  ): Promise<CaseType> {
    if (!CASE_TYPE_MANAGEMENT_ROLES.includes(actor.roleCode)) {
      throw new ForbiddenException(
        'Your role cannot manage Case Types.',
      );
    }

    const caseType = await manager
      .getRepository(CaseType)
      .createQueryBuilder('caseType')
      .setLock('pessimistic_write')
      .where('caseType.id = :caseTypeId', { caseTypeId })
      .getOne();

    if (!caseType) {
      throw new NotFoundException('Case Type not found.');
    }

    if (
      actor.roleCode !== SYSTEM_ADMINISTRATOR &&
      (!actor.departmentId ||
        Number(caseType.department_id) !== Number(actor.departmentId))
    ) {
      throw new ForbiddenException(
        'Case Types can only be managed in your own Department.',
      );
    }

    return caseType;
  }

  /** Resolve the Department a caller may manage Case Types in. */
  private async resolveManagedDepartment(
    manager: EntityManager,
    actor: CaseTypeActor,
    requestedDepartmentId?: number,
  ): Promise<number> {
    if (!CASE_TYPE_MANAGEMENT_ROLES.includes(actor.roleCode)) {
      throw new ForbiddenException('Your role cannot manage Case Types.');
    }

    if (actor.roleCode === SYSTEM_ADMINISTRATOR) {
      if (!requestedDepartmentId) {
        throw new BadRequestException(
          'A Department is required to create a Case Type.',
        );
      }
      return Number(requestedDepartmentId);
    }

    if (!actor.departmentId) {
      throw new ForbiddenException(
        'Your account has no Department scope for Case Types.',
      );
    }

    if (
      requestedDepartmentId !== undefined &&
      Number(requestedDepartmentId) !== Number(actor.departmentId)
    ) {
      throw new ForbiddenException(
        'Case Types can only be managed in your own Department.',
      );
    }

    return Number(actor.departmentId);
  }

  /** Resolve the Department filter a caller may read Case Types in. */
  private async resolveReadScope(
    manager: EntityManager,
    actor: CaseTypeActor,
    query?: Pick<CaseTypeQueryDto, 'department_id'>,
  ): Promise<{ departmentId?: number; activeOnly: boolean }> {
    if (!CASE_TYPE_READ_ROLES.includes(actor.roleCode)) {
      throw new ForbiddenException('Your role cannot read Case Types.');
    }

    if (
      actor.roleCode === SYSTEM_ADMINISTRATOR ||
      actor.roleCode === EXECUTIVE_OFFICER
    ) {
      return { departmentId: query?.department_id, activeOnly: false };
    }

    if (!actor.departmentId) {
      throw new ForbiddenException(
        'Your account has no Department scope for Case Types.',
      );
    }

    if (
      query?.department_id !== undefined &&
      Number(query.department_id) !== Number(actor.departmentId)
    ) {
      throw new ForbiddenException(
        'The requested Case Type scope is outside your Department.',
      );
    }

    return {
      departmentId: Number(actor.departmentId),
      activeOnly: actor.roleCode === STAFF,
    };
  }

  private async ensureCodeAvailable(
    manager: EntityManager,
    departmentId: number,
    code: string,
  ): Promise<void> {
    const existing = await manager
      .getRepository(CaseType)
      .createQueryBuilder('caseType')
      .setLock('pessimistic_write')
      .where('caseType.department_id = :departmentId', { departmentId })
      .andWhere('caseType.code = :code', { code })
      .getOne();

    if (existing) {
      throw new ConflictException(
        'A Case Type with this code already exists in the Department.',
      );
    }
  }

  private async getActiveDepartment(
    manager: EntityManager,
    departmentId: number,
  ): Promise<Department> {
    const department = await manager
      .getRepository(Department)
      .createQueryBuilder('department')
      .where('department.id = :departmentId', { departmentId })
      .andWhere('department.isActive = :active', { active: true })
      .getOne();

    if (!department) {
      throw new NotFoundException('Active Department not found.');
    }

    return department;
  }

  private snapshot(value: CaseType): Record<string, any> {
    return {
      case_type_id: value.id,
      department_id: value.department_id,
      code: value.code,
      name: value.name,
      description: value.description ?? null,
      is_active: value.is_active,
      created_by: value.created_by,
      updated_by: value.updated_by,
    };
  }

  private assertText(
    value: string | undefined,
    fieldName: string,
    minLength: number,
    maxLength: number,
  ): void {
    if (typeof value !== 'string' || !value.trim()) {
      throw new BadRequestException(`${fieldName} is required.`);
    }
    const trimmed = value.trim();
    if (trimmed.length < minLength || trimmed.length > maxLength) {
      throw new BadRequestException(
        `${fieldName} must be between ${minLength} and ${maxLength} characters.`,
      );
    }
  }

  private assertDescription(value?: string): void {
    if (value !== undefined && typeof value !== 'string') {
      throw new BadRequestException('description must be a string.');
    }
    if (value && value.trim().length > MAX_DESCRIPTION_LENGTH) {
      throw new BadRequestException(
        `description must not exceed ${MAX_DESCRIPTION_LENGTH} characters.`,
      );
    }
  }

  private assertReason(value: string, message: string): void {
    if (typeof value !== 'string' || !value.trim()) {
      throw new BadRequestException(message);
    }
    if (value.trim().length > MAX_REASON_LENGTH) {
      throw new BadRequestException(
        `The reason must not exceed ${MAX_REASON_LENGTH} characters.`,
      );
    }
  }

  private assertNotes(value?: string): void {
    if (value !== undefined && typeof value !== 'string') {
      throw new BadRequestException('notes must be a string.');
    }
    if (value && value.trim().length > MAX_NOTES_LENGTH) {
      throw new BadRequestException(
        `notes must not exceed ${MAX_NOTES_LENGTH} characters.`,
      );
    }
  }

  private normalizeDescription(value?: string): string | null {
    if (!value || !value.trim()) {
      return null;
    }
    return value.trim();
  }
}
