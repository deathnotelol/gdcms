import {
  BadRequestException,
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

import { AssistantSecretaryMapping } from '../assistant-secretary-mappings/assistant-secretary-mapping.entity/assistant-secretary-mapping.entity';
import {
  CaseStatus,
  CaseFileStatus,
} from '../case-management/case-management.enums';
import { Case } from '../case-management/case.entity/case.entity';
import { CaseFile } from '../case-management/case-file.entity/case-file.entity';
import { Department } from '../departments/department.entity/department.entity';
import { Section } from '../sections/section.entity/section.entity';
import { UserDepartmentAssignment } from '../user-department-assignments/user-department-assignment.entity/user-department-assignment.entity';
import { UserSectionAssignment } from '../user-section-assignments/user-section-assignment.entity/user-section-assignment.entity';
import { User } from '../users/user.entity';
import { SecurityClassification } from '../security-classification.enum';
import { isTopSecretClassification } from '../security-classification.rules';

const SYSTEM_ADMINISTRATOR = 'system_administrator';
const EXECUTIVE_OFFICER = 'executive_officer';
const ASSISTANT_SECRETARY = 'assistant_secretary';
const OFFICER = 'officer';
const STAFF = 'staff';
const SECTION_SCOPED_ROLES = [OFFICER, STAFF];

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
const MAX_DESCRIPTION_LENGTH = 5000;
const MAX_REASON_LENGTH = 500;
const MAX_NOTES_LENGTH = 2000;

/** Minimal actor context supplied by the authenticated request. */
export interface Step6Actor {
  userId: number;
  roleCode: string;
  departmentId: number | null;
}

export interface Step6Scope {
  user: User;
  roleCode: string;
  departmentId: number | null;
  mappedDepartmentId: number | null;
  sectionId: number | null;
  unrestricted: boolean;
  topSecretCrossDepartment: boolean;
}

export interface Step6DateQuery {
  from_date?: string;
  to_date?: string;
  fromDate?: string;
  toDate?: string;
}

export interface Step6PaginationQuery {
  page?: number;
  limit?: number;
}

export interface Step6ScopeFilters {
  department_id?: number;
  section_id?: number;
  assignee_id?: number;
  created_by?: number;
  classification?: SecurityClassification;
}

export interface Step6ScopedResource {
  department_id: number;
  section_id: number | null;
  assigned_to_id?: number | null;
  classification?: SecurityClassification;
  created_by?: number;
}

export interface Step6Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

interface DateRange {
  dayStartUtc: string;
  dayEndExclusiveUtc: string;
}

interface ScopeFilterOptions {
  alias: string;
  assigneeColumn?: string;
  sectionColumn?: string;
  enforceSectionScope?: boolean;
  allowExecutiveTopSecretAcrossDepartments?: boolean;
}

@Injectable()
export class DocumentAccessService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Department)
    private readonly departmentRepository: Repository<Department>,
    @InjectRepository(Section)
    private readonly sectionRepository: Repository<Section>,
    @InjectRepository(Case)
    private readonly caseRepository: Repository<Case>,
    @InjectRepository(CaseFile)
    private readonly caseFileRepository: Repository<CaseFile>,
    @InjectRepository(UserDepartmentAssignment)
    private readonly departmentAssignmentRepository: Repository<UserDepartmentAssignment>,
    @InjectRepository(UserSectionAssignment)
    private readonly sectionAssignmentRepository: Repository<UserSectionAssignment>,
    @InjectRepository(AssistantSecretaryMapping)
    private readonly mappingRepository: Repository<AssistantSecretaryMapping>,
    private readonly dataSource: DataSource,
  ) {}

  // ---------------------------------------------------------------------------
  // Scope resolution and hard security rules
  // ---------------------------------------------------------------------------

  async resolveScope(
    actor: Step6Actor,
    manager?: EntityManager,
  ): Promise<Step6Scope> {
    const entityManager = manager ?? this.dataSource.manager;
    const user = await this.getActiveUser(entityManager, actor.userId);

    if (user.role?.code !== actor.roleCode) {
      throw new ForbiddenException(
        'The authenticated role does not match the current user record.',
      );
    }

    const roleCode = user.role.code;

    if (roleCode === SYSTEM_ADMINISTRATOR) {
      return {
        user,
        roleCode,
        departmentId: actor.departmentId ?? null,
        mappedDepartmentId: null,
        sectionId: null,
        unrestricted: true,
        topSecretCrossDepartment: false,
      };
    }

    // Executive Officers are deliberately outside routine Department/Section
    // workflows. Their approved privilege is read-only Top Secret access across
    // Departments, so they must reach the scope checks without a Department id.
    if (roleCode === EXECUTIVE_OFFICER) {
      return {
        user,
        roleCode,
        departmentId: actor.departmentId ?? null,
        mappedDepartmentId: null,
        sectionId: null,
        unrestricted: false,
        topSecretCrossDepartment: true,
      };
    }

    if (!actor.departmentId) {
      throw new ForbiddenException(
        'Your account has no Department scope for this workflow.',
      );
    }

    const departmentIds: number[] = [];
    const activeDepartmentAssignment =
      await this.findActiveDepartmentAssignment(entityManager, user.id);

    if (activeDepartmentAssignment) {
      departmentIds.push(Number(activeDepartmentAssignment.department_id));
    }

    let mappedDepartmentId: number | null = null;

    if (roleCode === ASSISTANT_SECRETARY) {
      const activeMapping = await this.findActiveMapping(entityManager, user.id);

      if (activeMapping) {
        mappedDepartmentId = Number(activeMapping.department_id);
        departmentIds.push(mappedDepartmentId);
      }
    } else if (user.departmentId) {
      departmentIds.push(Number(user.departmentId));
    }

    if (!departmentIds.includes(Number(actor.departmentId))) {
      throw new ForbiddenException(
        'Your active assignment does not match your Department scope.',
      );
    }

    let sectionId: number | null = null;

    if (SECTION_SCOPED_ROLES.includes(roleCode)) {
      const activeSection = await this.findActiveSectionAssignment(
        entityManager,
        user.id,
      );

      if (!activeSection) {
        throw new ForbiddenException(
          'Your account has no active Section assignment for this workflow.',
        );
      }

      const section = await this.getSectionById(
        entityManager,
        activeSection.section_id,
      );

      if (
        !section.is_active ||
        Number(section.department_id) !== Number(actor.departmentId)
      ) {
        throw new ForbiddenException(
          'Your active Section is outside your Department scope.',
        );
      }

      sectionId = section.id;
    }

    return {
      user,
      roleCode,
      departmentId: Number(actor.departmentId),
      mappedDepartmentId,
      sectionId,
      unrestricted: false,
      topSecretCrossDepartment: roleCode === EXECUTIVE_OFFICER,
    };
  }

  /** Department used for classification checks (mapped Department for AS). */
  getClassificationDepartmentId(scope: Step6Scope): number {
    if (scope.roleCode === ASSISTANT_SECRETARY) {
      return Number(scope.mappedDepartmentId ?? scope.departmentId ?? 0);
    }

    return Number(scope.departmentId ?? 0);
  }

  /** Operational Department scope, including an active AS mapping. */
  isDepartmentInScope(scope: Step6Scope, departmentId: number): boolean {
    if (scope.unrestricted) {
      return true;
    }

    if (Number(scope.departmentId) === Number(departmentId)) {
      return true;
    }

    return (
      scope.roleCode === ASSISTANT_SECRETARY &&
      !!scope.mappedDepartmentId &&
      Number(scope.mappedDepartmentId) === Number(departmentId)
    );
  }

  /** Administrative/oversight roles are barred from routine operational handling. */
  assertOperational(scope: Step6Scope): void {
    if (
      scope.roleCode === SYSTEM_ADMINISTRATOR ||
      scope.roleCode === EXECUTIVE_OFFICER
    ) {
      throw new ForbiddenException(
        'System administrators and Executive Officers cannot perform routine Incoming Letter or Document actions.',
      );
    }
  }

  /** Pure form of the view rule; useful for filtering query results. */
  canViewClassification(
    scope: Step6Scope,
    classification: SecurityClassification,
    resourceDepartmentId: number,
  ): boolean {
    if (!isTopSecretClassification(classification)) {
      return true;
    }

    if (scope.roleCode === SYSTEM_ADMINISTRATOR) {
      return false;
    }

    if (scope.roleCode === EXECUTIVE_OFFICER) {
      return true;
    }

    if (scope.roleCode === ASSISTANT_SECRETARY) {
      return (
        !!scope.mappedDepartmentId &&
        Number(scope.mappedDepartmentId) === Number(resourceDepartmentId)
      );
    }

    // Top Secret is restricted to Executive Officers and the mapped
    // Assistant Secretary. Officers, Staff, administrators, and any
    // unrecognized role must be denied by default.
    return false;
  }

  /** View/metadata access check; download has a separate, stricter check. */
  assertViewClassification(
    scope: Step6Scope,
    classification: SecurityClassification,
    resourceDepartmentId: number,
  ): void {
    if (
      this.canViewClassification(scope, classification, resourceDepartmentId)
    ) {
      return;
    }

    if (scope.roleCode === SYSTEM_ADMINISTRATOR) {
      throw new ForbiddenException(
        'System administrators cannot view top_secret resources.',
      );
    }

    throw new ForbiddenException(
      'Your role is not permitted to view top_secret resources.',
    );
  }

  assertDownloadClassification(
    scope: Step6Scope,
    classification: SecurityClassification,
    resourceDepartmentId: number,
  ): void {
    this.assertOperational(scope);
    this.assertViewClassification(
      scope,
      classification,
      resourceDepartmentId,
    );

    if (
      scope.roleCode === STAFF &&
      isTopSecretClassification(classification)
    ) {
      throw new ForbiddenException(
        'Staff members cannot download top_secret documents.',
      );
    }
  }

  assertReadScope(resource: Step6ScopedResource, scope: Step6Scope): void {
    if (resource.classification !== undefined) {
      this.assertViewClassification(
        scope,
        resource.classification,
        resource.department_id,
      );
    }

    if (scope.unrestricted) {
      return;
    }

    const isTopSecretResource =
      resource.classification !== undefined &&
      isTopSecretClassification(resource.classification);
    const topSecretMappedAccess =
      isTopSecretResource &&
      scope.roleCode === ASSISTANT_SECRETARY;
    const allowsCrossDepartmentTopSecret =
      isTopSecretResource &&
      (scope.topSecretCrossDepartment || topSecretMappedAccess);

    if (!allowsCrossDepartmentTopSecret) {
      if (
        !scope.departmentId ||
        Number(resource.department_id) !== Number(scope.departmentId)
      ) {
        throw new ForbiddenException(
          'The resource is outside your Department scope.',
        );
      }
    }

    if (SECTION_SCOPED_ROLES.includes(scope.roleCode)) {
      const assignedToSelf =
        resource.assigned_to_id !== null &&
        resource.assigned_to_id !== undefined &&
        Number(resource.assigned_to_id) === Number(scope.user.id);
      const inOwnSection =
        resource.section_id !== null &&
        scope.sectionId !== null &&
        Number(resource.section_id) === Number(scope.sectionId);

      if (!assignedToSelf && !inOwnSection) {
        throw new ForbiddenException(
          'The resource is outside your active assignment or Section scope.',
        );
      }
    }
  }

  assertWriteScope(resource: Step6ScopedResource, scope: Step6Scope): void {
    this.assertOperational(scope);
    this.assertReadScope(resource, scope);

    // Cross-department top_secret visibility for executive officers is a read
    // privilege only; operational writes stay inside the caller's Department.
    if (!this.isDepartmentInScope(scope, resource.department_id)) {
      throw new ForbiddenException(
        'The resource is outside your Department write scope.',
      );
    }
  }

  async applyScopeFilters<T>(
    qb: SelectQueryBuilder<T>,
    scope: Step6Scope,
    filters: Step6ScopeFilters,
    options: ScopeFilterOptions,
  ): Promise<void> {
    const alias = options.alias;
    const classificationColumn = `${alias}.classification`;
    const departmentColumn = `${alias}.department_id`;
    const sectionColumn = options.sectionColumn ?? `${alias}.section_id`;
    const assigneeColumn = options.assigneeColumn
      ? `${alias}.${options.assigneeColumn}`
      : `${alias}.assigned_to_id`;

    if (filters.classification !== undefined) {
      this.assertViewClassification(
        scope,
        filters.classification,
        filters.department_id ?? this.getClassificationDepartmentId(scope),
      );
    }

    if (scope.unrestricted) {
      qb.andWhere(`${classificationColumn} <> :adminExcludedClassification`, {
        adminExcludedClassification: SecurityClassification.TOP_SECRET,
      });

      if (filters.classification === SecurityClassification.TOP_SECRET) {
        throw new ForbiddenException(
          'System administrators cannot view top_secret resources.',
        );
      }
    } else {
      const executiveTopSecretAccess =
        scope.topSecretCrossDepartment &&
        options.allowExecutiveTopSecretAcrossDepartments;
      const assistantTopSecretAccess =
        scope.roleCode === ASSISTANT_SECRETARY &&
        options.allowExecutiveTopSecretAcrossDepartments &&
        !!scope.mappedDepartmentId;

      if (executiveTopSecretAccess || assistantTopSecretAccess) {
        const parameters: Record<string, any> = {
          scopeDepartmentId: scope.departmentId,
        };
        let expression: string;

        if (executiveTopSecretAccess) {
          parameters.executiveTopSecret = SecurityClassification.TOP_SECRET;
          expression = `(${departmentColumn} = :scopeDepartmentId OR ${classificationColumn} = :executiveTopSecret)`;
        } else {
          parameters.assistantTopSecret = SecurityClassification.TOP_SECRET;
          parameters.assistantMappedDepartmentId = scope.mappedDepartmentId;
          expression =
            filters.classification === SecurityClassification.TOP_SECRET
              ? `(${classificationColumn} = :assistantTopSecret AND ${departmentColumn} = :assistantMappedDepartmentId)`
              : `(${departmentColumn} = :scopeDepartmentId AND ${classificationColumn} <> :assistantTopSecret) OR (${classificationColumn} = :assistantTopSecret AND ${departmentColumn} = :assistantMappedDepartmentId)`;
        }

        qb.andWhere(`(${expression})`, parameters);
      } else {
        qb.andWhere(`${departmentColumn} = :scopeDepartmentId`, {
          scopeDepartmentId: scope.departmentId,
        });
        qb.andWhere(
          `${classificationColumn} <> :excludedTopSecretClassification`,
          {
            excludedTopSecretClassification: SecurityClassification.TOP_SECRET,
          },
        );
      }

      if (
        options.enforceSectionScope !== false &&
        SECTION_SCOPED_ROLES.includes(scope.roleCode)
      ) {
        qb.andWhere(
          `(${assigneeColumn} = :scopeUserId OR ${sectionColumn} = :scopeSectionId)`,
          {
            scopeUserId: scope.user.id,
            scopeSectionId: scope.sectionId,
          },
        );
      }
    }

    if (filters.classification !== undefined) {
      qb.andWhere(`${classificationColumn} = :filterClassification`, {
        filterClassification: filters.classification,
      });
    }

    if (filters.department_id !== undefined) {
      const requestedDepartment = Number(filters.department_id);

      const topSecretFilter =
        filters.classification === SecurityClassification.TOP_SECRET;
      const executiveException =
        scope.topSecretCrossDepartment && topSecretFilter;
      const assistantException =
        scope.roleCode === ASSISTANT_SECRETARY &&
        topSecretFilter &&
        !!scope.mappedDepartmentId &&
        requestedDepartment === Number(scope.mappedDepartmentId);

      if (scope.unrestricted) {
        // Administrative views remain metadata-only and exclude top_secret.
      } else if (
        !executiveException &&
        !assistantException &&
        requestedDepartment !== Number(scope.departmentId)
      ) {
        throw new ForbiddenException(
          'The requested Department is outside your permitted scope.',
        );
      }

      qb.andWhere(`${departmentColumn} = :filterDepartmentId`, {
        filterDepartmentId: filters.department_id,
      });
    }

    if (filters.section_id !== undefined) {
      const section = await this.getActiveSectionFromDefaultManager(
        filters.section_id,
      );

      const topSecretFilter =
        filters.classification === SecurityClassification.TOP_SECRET;
      const executiveException =
        scope.topSecretCrossDepartment && topSecretFilter;
      const assistantException =
        scope.roleCode === ASSISTANT_SECRETARY &&
        topSecretFilter &&
        !!scope.mappedDepartmentId &&
        Number(section.department_id) === Number(scope.mappedDepartmentId);

      if (
        !scope.unrestricted &&
        Number(section.department_id) !== Number(scope.departmentId) &&
        !executiveException &&
        !assistantException
      ) {
        throw new ForbiddenException(
          'The requested Section is outside your permitted scope.',
        );
      }

      qb.andWhere(`${sectionColumn} = :filterSectionId`, {
        filterSectionId: filters.section_id,
      });
    }

    if (filters.assignee_id !== undefined) {
      const assignee = await this.getActiveUserFromDefaultManager(
        filters.assignee_id,
      );

      if (scope.roleCode === STAFF && Number(assignee.id) !== Number(scope.user.id)) {
        throw new ForbiddenException(
          'Staff members may only filter by themselves as Assignee.',
        );
      }

      qb.andWhere(`${assigneeColumn} = :filterAssigneeId`, {
        filterAssigneeId: filters.assignee_id,
      });
    }

    if (filters.created_by !== undefined) {
      const creator = await this.getActiveUserFromDefaultManager(
        filters.created_by,
      );

      const topSecretFilter =
        filters.classification === SecurityClassification.TOP_SECRET;
      const executiveException =
        scope.topSecretCrossDepartment && topSecretFilter;
      const assistantException =
        scope.roleCode === ASSISTANT_SECRETARY &&
        topSecretFilter &&
        !!scope.mappedDepartmentId &&
        Number(creator.departmentId) === Number(scope.mappedDepartmentId);

      if (
        !scope.unrestricted &&
        Number(creator.departmentId) !== Number(scope.departmentId) &&
        !executiveException &&
        !assistantException
      ) {
        throw new ForbiddenException(
          'The requested Creator is outside your permitted scope.',
        );
      }

      qb.andWhere(`${alias}.created_by = :filterCreatorId`, {
        filterCreatorId: filters.created_by,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Shared loaders and target validation
  // ---------------------------------------------------------------------------

  async getActiveUser(
    manager: EntityManager,
    userId: number,
  ): Promise<User> {
    const user = await manager
      .getRepository(User)
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.role', 'role')
      .where('user.id = :userId', { userId })
      .andWhere('user.isActive = :active', { active: true })
      .getOne();

    if (!user) {
      throw new NotFoundException('Active user not found.');
    }

    return user;
  }

  async getActiveDepartment(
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

  async getActiveSection(
    manager: EntityManager,
    sectionId: number,
  ): Promise<Section> {
    const section = await manager
      .getRepository(Section)
      .createQueryBuilder('section')
      .where('section.id = :sectionId', { sectionId })
      .andWhere('section.is_active = :active', { active: true })
      .getOne();

    if (!section) {
      throw new NotFoundException('Active Section not found.');
    }

    return section;
  }

  async getActiveCase(
    manager: EntityManager,
    caseId: number,
  ): Promise<Case> {
    const caseRecord = await manager.getRepository(Case).findOne({
      where: { id: caseId },
    });

    if (
      !caseRecord ||
      caseRecord.status === CaseStatus.CLOSED ||
      caseRecord.status === CaseStatus.CANCELLED
    ) {
      throw new NotFoundException('Active Case not found.');
    }

    return caseRecord;
  }

  /**
   * BD-5: documents may link under operational and closed Cases, but never
   * under a cancelled Case. This is deliberately separate from getActiveCase()
   * so submission and other operational workflows keep their stricter rule.
   * Organizational scope and classification checks remain the caller's
   * responsibility, exactly as for getActiveCase().
   */
  async getCaseForDocumentLinking(
    manager: EntityManager,
    caseId: number,
  ): Promise<Case> {
    const caseRecord = await manager.getRepository(Case).findOne({
      where: { id: caseId },
    });

    const linkableStatuses: CaseStatus[] = [
      CaseStatus.OPEN,
      CaseStatus.IN_PROGRESS,
      CaseStatus.ON_HOLD,
      CaseStatus.REOPENED,
      CaseStatus.CLOSED,
    ];

    if (!caseRecord || !linkableStatuses.includes(caseRecord.status)) {
      throw new NotFoundException('Linkable Case not found.');
    }

    return caseRecord;
  }

  async getActiveCaseFile(
    manager: EntityManager,
    caseFileId: number,
  ): Promise<CaseFile> {
    const caseFile = await manager.getRepository(CaseFile).findOne({
      where: { id: caseFileId },
    });

    if (!caseFile || caseFile.status !== CaseFileStatus.ACTIVE) {
      throw new NotFoundException('Active Case File not found.');
    }

    return caseFile;
  }

  /**
   * New Case Files start in DRAFT, so document linking must accept every
   * operational lifecycle state while still excluding terminal/archived files.
   * Scope and classification checks remain the caller's responsibility.
   */
  async getCaseFileForDocumentLinking(
    manager: EntityManager,
    caseFileId: number,
  ): Promise<CaseFile> {
    const caseFile = await manager.getRepository(CaseFile).findOne({
      where: { id: caseFileId },
    });

    const linkableStatuses = [
      CaseFileStatus.ACTIVE,
      CaseFileStatus.DRAFT,
      CaseFileStatus.IN_PROGRESS,
      CaseFileStatus.PENDING,
      CaseFileStatus.PENDING_EXTERNAL,
      CaseFileStatus.COMPLETED,
      CaseFileStatus.REOPENED,
    ];

    if (!caseFile || !linkableStatuses.includes(caseFile.status)) {
      throw new NotFoundException('Active Case File not found.');
    }

    return caseFile;
  }

  /**
   * Validates that a target User/Department/Section/Case combination is active
   * and mutually consistent. It does not apply the caller's read scope; callers
   * must still assert write scope on the affected resource.
   *
   * The default Case policy is unchanged (Active only). Document linking opts
   * into the BD-5 policy so a closed parent Case remains linkable while
   * submissions and other workflows continue to reject closed/cancelled Cases.
   */
  async validateRoutingTarget(
    manager: EntityManager,
    target: {
      departmentId?: number;
      sectionId?: number | null;
      caseId?: number | null;
      assigneeId?: number | null;
    },
    options: { casePolicy?: 'active' | 'document-linking' } = {},
  ): Promise<{
    departmentId: number | null;
    sectionId: number | null;
    caseId: number | null;
    assigneeId: number | null;
  }> {
    let departmentId = target.departmentId ?? null;
    let sectionId = target.sectionId ?? null;
    let caseId = target.caseId ?? null;
    const assigneeId = target.assigneeId ?? null;

    if (caseId !== null) {
      const caseRecord =
        options.casePolicy === 'document-linking'
          ? await this.getCaseForDocumentLinking(manager, caseId)
          : await this.getActiveCase(manager, caseId);

      if (departmentId === null) {
        departmentId = caseRecord.department_id;
      }
      if (sectionId === null) {
        sectionId = caseRecord.section_id;
      }

      if (Number(departmentId) !== Number(caseRecord.department_id)) {
        throw new BadRequestException(
          'The target Case belongs to a different Department.',
        );
      }

      if (
        caseRecord.section_id !== null &&
        sectionId !== null &&
        Number(sectionId) !== Number(caseRecord.section_id)
      ) {
        throw new BadRequestException(
          'The target Section does not match the target Case.',
        );
      }
    }

    if (departmentId === null && assigneeId !== null) {
      const assignee = await this.getActiveUser(manager, assigneeId);
      departmentId = assignee.departmentId ?? null;
    }

    if (departmentId === null) {
      throw new BadRequestException('A target Department is required.');
    }

    const department = await this.getActiveDepartment(manager, departmentId);
    departmentId = department.id;

    if (sectionId !== null) {
      const section = await this.getActiveSection(manager, sectionId);

      if (Number(section.department_id) !== Number(department.id)) {
        throw new BadRequestException(
          'The target Section must belong to the target Department.',
        );
      }

      sectionId = section.id;
    }

    if (assigneeId !== null) {
      const assignee = await this.getActiveUser(manager, assigneeId);

      if (assignee.role?.code === SYSTEM_ADMINISTRATOR) {
        throw new BadRequestException(
          'System administrators cannot be assigned operational work.',
        );
      }

      const departmentIds: number[] = [];

      if (assignee.departmentId) {
        departmentIds.push(Number(assignee.departmentId));
      }

      const activeDepartmentAssignment =
        await this.findActiveDepartmentAssignment(manager, assignee.id);

      if (activeDepartmentAssignment) {
        departmentIds.push(Number(activeDepartmentAssignment.department_id));
      }

      if (assignee.role?.code === ASSISTANT_SECRETARY) {
        const activeMapping = await this.findActiveMapping(manager, assignee.id);

        if (activeMapping) {
          departmentIds.push(Number(activeMapping.department_id));
        }
      }

      if (!departmentIds.includes(Number(department.id))) {
        throw new BadRequestException(
          'The target User has no active assignment to the target Department.',
        );
      }

      if (sectionId !== null) {
        const activeSection = await this.findActiveSectionAssignment(
          manager,
          assignee.id,
        );

        if (
          !activeSection ||
          Number(activeSection.section_id) !== Number(sectionId)
        ) {
          throw new BadRequestException(
            'The target User has no active assignment to the target Section.',
          );
        }
      }
    }

    return { departmentId, sectionId, caseId, assigneeId };
  }

  private async getActiveUserFromDefaultManager(
    userId: number,
  ): Promise<User> {
    return this.getActiveUser(this.dataSource.manager, userId);
  }

  private async getActiveSectionFromDefaultManager(
    sectionId: number,
  ): Promise<Section> {
    return this.getActiveSection(this.dataSource.manager, sectionId);
  }

  private async getSectionById(
    manager: EntityManager,
    sectionId: number,
  ): Promise<Section> {
    const section = await manager.getRepository(Section).findOne({
      where: { id: sectionId },
    });

    if (!section) {
      throw new NotFoundException('Section not found.');
    }

    return section;
  }

  private async findActiveDepartmentAssignment(
    manager: EntityManager,
    userId: number,
  ): Promise<UserDepartmentAssignment | null> {
    return manager
      .getRepository(UserDepartmentAssignment)
      .createQueryBuilder('assignment')
      .where('assignment.user_id = :userId', { userId })
      .andWhere('assignment.end_date IS NULL')
      .getOne();
  }

  private async findActiveSectionAssignment(
    manager: EntityManager,
    userId: number,
  ): Promise<UserSectionAssignment | null> {
    return manager
      .getRepository(UserSectionAssignment)
      .createQueryBuilder('assignment')
      .where('assignment.user_id = :userId', { userId })
      .andWhere('assignment.end_date IS NULL')
      .getOne();
  }

  private async findActiveMapping(
    manager: EntityManager,
    userId: number,
  ): Promise<AssistantSecretaryMapping | null> {
    return manager
      .getRepository(AssistantSecretaryMapping)
      .createQueryBuilder('mapping')
      .where('mapping.user_id = :userId', { userId })
      .andWhere('mapping.end_date IS NULL')
      .getOne();
  }

  // ---------------------------------------------------------------------------
  // Shared validation, UTC date, and pagination helpers
  // ---------------------------------------------------------------------------

  assertText(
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

  assertDescription(value?: string): void {
    if (value !== undefined && typeof value !== 'string') {
      throw new BadRequestException('description must be a string.');
    }

    if (value && value.trim().length > MAX_DESCRIPTION_LENGTH) {
      throw new BadRequestException(
        `description must not exceed ${MAX_DESCRIPTION_LENGTH} characters.`,
      );
    }
  }

  normalizeDescription(value?: string): string | null {
    if (!value || !value.trim()) {
      return null;
    }

    return value.trim();
  }

  validateReason(reason: string, message: string): void {
    if (typeof reason !== 'string' || !reason.trim()) {
      throw new BadRequestException(message);
    }

    if (reason.trim().length > MAX_REASON_LENGTH) {
      throw new BadRequestException(
        `The reason must not exceed ${MAX_REASON_LENGTH} characters.`,
      );
    }
  }

  validateNotes(notes?: string): void {
    if (notes !== undefined && typeof notes !== 'string') {
      throw new BadRequestException('notes must be a string.');
    }

    if (notes && notes.trim().length > MAX_NOTES_LENGTH) {
      throw new BadRequestException(
        `notes must not exceed ${MAX_NOTES_LENGTH} characters.`,
      );
    }
  }

  normalizeNotes(notes?: string): string | null {
    if (!notes || !notes.trim()) {
      return null;
    }

    return notes.trim();
  }

  parseUtcDateTime(
    value: string | undefined,
    fieldName: string,
  ): Date | null {
    if (value === undefined) {
      return null;
    }

    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const day = this.parseUtcDay(value, fieldName);

      return new Date(`${day.dayStartUtc.replace(' ', 'T')}Z`);
    }

    const hasTimeZone =
      /[zZ]$/.test(value) || /[+-]\d{2}:?\d{2}$/.test(value);
    const normalized = /^\d{4}-\d{2}-\d{2}[T ]/.test(value) && !hasTimeZone
      ? `${value}Z`
      : value;
    const parsed = new Date(normalized);

    if (Number.isNaN(parsed.getTime())) {
      throw new BadRequestException(`${fieldName} is not a valid date.`);
    }

    return parsed;
  }

  normalizePagination(query: Step6PaginationQuery): {
    page: number;
    limit: number;
  } {
    const page = query.page ?? 1;
    const limit = query.limit ?? DEFAULT_PAGE_SIZE;

    if (!Number.isInteger(page) || page < 1) {
      throw new BadRequestException('page must be a positive integer.');
    }

    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
      throw new BadRequestException(
        `limit must be an integer between 1 and ${MAX_PAGE_SIZE}.`,
      );
    }

    return { page, limit };
  }

  async paginate<T>(
    qb: SelectQueryBuilder<T>,
    page: number,
    limit: number,
    orderColumn: string,
    idColumn: string,
  ): Promise<{ items: T[]; pagination: Step6Pagination }> {
    qb.orderBy(orderColumn, 'DESC')
      .addOrderBy(idColumn, 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    const totalPages = Math.ceil(total / limit);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }

  applyDateFilters<T>(
    qb: SelectQueryBuilder<T>,
    query: Step6DateQuery,
    column: string,
  ): void {
    const fromRaw = this.resolveDateAlias(
      query.from_date,
      query.fromDate,
      'from_date',
      'fromDate',
    );
    const toRaw = this.resolveDateAlias(
      query.to_date,
      query.toDate,
      'to_date',
      'toDate',
    );

    const from = fromRaw ? this.parseUtcDay(fromRaw, 'from_date') : null;
    const to = toRaw ? this.parseUtcDay(toRaw, 'to_date') : null;

    if (from && to && from.dayStartUtc > to.dayStartUtc) {
      throw new BadRequestException(
        'from_date must not be later than to_date.',
      );
    }

    if (from) {
      qb.andWhere(`${column} >= :fromUtc`, { fromUtc: from.dayStartUtc });
    }

    if (to) {
      qb.andWhere(`${column} < :toUtcExclusive`, {
        toUtcExclusive: to.dayEndExclusiveUtc,
      });
    }
  }

  private resolveDateAlias(
    snakeCaseValue: string | undefined,
    camelCaseValue: string | undefined,
    snakeCaseName: string,
    camelCaseName: string,
  ): string | undefined {
    if (
      snakeCaseValue !== undefined &&
      camelCaseValue !== undefined &&
      snakeCaseValue !== camelCaseValue
    ) {
      throw new BadRequestException(
        `Conflicting values provided for ${snakeCaseName} and ${camelCaseName}.`,
      );
    }

    return snakeCaseValue ?? camelCaseValue;
  }

  private parseUtcDay(value: string, fieldName: string): DateRange {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new BadRequestException(
        `${fieldName} must use YYYY-MM-DD format.`,
      );
    }

    const [year, month, day] = value.split('-').map(Number);
    const timestamp = Date.UTC(year, month - 1, day);
    const parsed = new Date(timestamp);

    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) {
      throw new BadRequestException(
        `${fieldName} is not a valid calendar date.`,
      );
    }

    return {
      dayStartUtc: this.formatUtcDateTime(parsed),
      dayEndExclusiveUtc: this.formatUtcDateTime(
        new Date(timestamp + 24 * 60 * 60 * 1000),
      ),
    };
  }

  private formatUtcDateTime(date: Date): string {
    return date.toISOString().slice(0, 19).replace('T', ' ');
  }

  safeUserSelect(alias: string): string[] {
    return [
      `${alias}.id`,
      `${alias}.username`,
      `${alias}.fullName`,
      `${alias}.email`,
      `${alias}.departmentId`,
    ];
  }

  safeDepartmentSelect(alias: string): string[] {
    return [
      `${alias}.id`,
      `${alias}.name`,
      `${alias}.code`,
      `${alias}.unitType`,
      `${alias}.isActive`,
    ];
  }

  safeSectionSelect(alias: string): string[] {
    return [
      `${alias}.id`,
      `${alias}.department_id`,
      `${alias}.name`,
      `${alias}.code`,
      `${alias}.is_active`,
    ];
  }
}
