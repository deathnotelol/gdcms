import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  Not,
  QueryFailedError,
  Repository,
} from 'typeorm';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';

import { AuditService } from '../audit/audit.service';
import { AssistantSecretaryMapping } from '../assistant-secretary-mappings/assistant-secretary-mapping.entity/assistant-secretary-mapping.entity';
import { Department } from '../departments/department.entity/department.entity';
import { Role } from '../roles/role.entity/role.entity';
import { UserDepartmentAssignment } from '../user-department-assignments/user-department-assignment.entity/user-department-assignment.entity';
import { UserDepartmentAssignmentsService } from '../user-department-assignments/user-department-assignments.service';
import { UserSectionAssignment } from '../user-section-assignments/user-section-assignment.entity/user-section-assignment.entity';
import { UserSectionAssignmentsService } from '../user-section-assignments/user-section-assignments.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { User } from './user.entity';

const USER_AUDIT_ENTITY = 'user';
const OFFICER = 'officer';
const STAFF = 'staff';
const ASSISTANT_SECRETARY = 'assistant_secretary';

type SafeUser = Omit<User, 'password'>;

/** Minimal projection returned by the self-service profile endpoint. */
type ProfileUser = {
  id: number;
  username: string;
  fullName: string;
  email: string | null;
  position: string | null;
};

function isDuplicateEntryError(error: unknown): boolean {
  return (
    error instanceof QueryFailedError &&
    (error as { driverError?: { code?: string } }).driverError?.code ===
      'ER_DUP_ENTRY'
  );
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional()
    private readonly departmentAssignmentsService?: UserDepartmentAssignmentsService,
    @Optional()
    private readonly sectionAssignmentsService?: UserSectionAssignmentsService,
  ) {}

  async create(data: CreateUserDto, actorUserId: number): Promise<SafeUser> {
    this.validateReason(data.reason, 'A provisioning reason is required.');

    return this.dataSource.transaction(async (manager) => {
      const userRepository = manager.getRepository(User);
      const roleRepository = manager.getRepository(Role);
      const departmentRepository = manager.getRepository(Department);

      const existingUser = await userRepository.findOne({
        where: { username: data.username },
      });

      if (existingUser) {
        throw new ConflictException('Username already exists');
      }

      const role = await roleRepository.findOne({
        where: { id: data.roleId, isActive: true },
      });

      if (!role) {
        throw new BadRequestException('Invalid or inactive role');
      }

      const requiresOperationalSection = [OFFICER, STAFF].includes(role.code);

      if (data.isResponsibleOfficer === true && data.sectionId === undefined) {
        throw new BadRequestException(
          'A Section is required for a Responsible Officer designation.',
        );
      }

      if (
        data.isResponsibleOfficer === true &&
        !requiresOperationalSection
      ) {
        throw new BadRequestException(
          'Only an Officer can be assigned as the responsible Officer.',
        );
      }

      if (requiresOperationalSection && data.departmentId === undefined) {
        throw new BadRequestException(
          'A Department is required for Officers and Staff.',
        );
      }

      if (data.departmentId !== undefined) {
        const department = await departmentRepository.findOne({
          where: { id: data.departmentId, isActive: true },
        });

        if (!department) {
          throw new BadRequestException('Invalid or inactive department');
        }

        if (!this.departmentAssignmentsService) {
          throw new BadRequestException(
            'Department assignment provisioning is unavailable.',
          );
        }
      }

      const hasSectionAssignment = data.sectionId !== undefined;

      // Department and Section memberships are separate assignments. An
      // Officer or Staff member may be provisioned with a Department only and
      // receive Section membership later through the correction workflow.
      if (hasSectionAssignment) {
        if (data.departmentId === undefined) {
          throw new BadRequestException(
            'A Department is required when assigning an initial Section.',
          );
        }

        if (!requiresOperationalSection) {
          throw new BadRequestException(
            'Only Officers and Staff can be assigned to an operational Section.',
          );
        }

        if (data.isResponsibleOfficer && role.code !== OFFICER) {
          throw new BadRequestException(
            'Only an Officer can be assigned as the responsible Officer.',
          );
        }

        if (!this.sectionAssignmentsService) {
          throw new BadRequestException(
            'Section assignment provisioning is unavailable.',
          );
        }
      }

      const user = userRepository.create({
        username: data.username,
        password: await bcrypt.hash(data.password, 12),
        fullName: data.fullName,
        position: data.position?.trim() || null,
        email: data.email,
        departmentId: data.departmentId,
        roleId: data.roleId,
      });

      const savedUser = await userRepository.save(user);

      if (data.departmentId !== undefined) {
        // Provision the Department ledger and the users.departmentId pointer
        // together. A later Section failure rolls this row back as well.
        await this.departmentAssignmentsService!.assign(
          {
            userId: savedUser.id,
            departmentId: data.departmentId,
            reason: data.reason,
            actorUserId,
          },
          manager,
        );
      }

      if (hasSectionAssignment) {
        // The assignment service validates the same Department, active role,
        // one-active-assignment, and Responsible Officer uniqueness rules in
        // this same transaction. Any failure rolls back the user creation.
        await this.sectionAssignmentsService!.assignInitial(
          {
            userId: savedUser.id,
            sectionId: data.sectionId!,
            isResponsibleOfficer: data.isResponsibleOfficer ?? false,
            reason: data.reason,
            actorUserId,
          },
          manager,
        );
      }

      await this.auditService.createCritical(
        {
          user_id: actorUserId,
          action: 'USER_CREATED',
          entity_type: USER_AUDIT_ENTITY,
          entity_id: savedUser.id,
          description: data.reason.trim(),
          old_values: null,
          new_values: this.userSnapshot(savedUser),
        },
        manager,
      );

      return this.toSafeUser(savedUser);
    });
  }

  /**
   * Provision an Officer account after external evidence has been verified.
   *
   * The account is created INACTIVE/PENDING. A random, never-returned password
   * is stored, but the inactive state is what actually prevents sign-in until
   * the System Administrator completes the approved credential handoff and
   * activates the account through the existing user-update flow.
   *
   * The account is created inside the caller's transaction, together with the
   * assignment request decision.
   */
  async provisionExternalOfficer(
    data: {
      fullName: string;
      email: string;
      username?: string;
      departmentId: number;
    },
    actorUserId: number,
    manager: EntityManager,
  ): Promise<User> {
    const userRepository = manager.getRepository(User);
    const roleRepository = manager.getRepository(Role);
    const departmentRepository = manager.getRepository(Department);

    const email = data.email.trim().toLowerCase();
    const fullName = data.fullName.trim();

    if (!fullName || !email) {
      throw new BadRequestException(
        'External Officer full name and email are required.',
      );
    }

    const existingEmail = await userRepository.findOne({
      where: { email },
    });

    if (existingEmail) {
      throw new ConflictException(
        'An account already exists for this external Officer email.',
      );
    }

    const role = await roleRepository.findOne({
      where: { code: 'officer', isActive: true },
    });

    if (!role) {
      throw new BadRequestException('The Officer role is unavailable.');
    }

    const department = await departmentRepository.findOne({
      where: { id: data.departmentId, isActive: true },
    });

    if (!department) {
      throw new BadRequestException('Invalid or inactive target Department.');
    }

    const emailLocalPart = email.split('@')[0].replace(/[^a-z0-9._-]/g, '');
    const requestedUsername = data.username?.trim();
    const baseUsername = (requestedUsername || emailLocalPart || 'officer')
      .toLowerCase()
      .slice(0, 90);
    let username = baseUsername;
    let suffix = 1;

    while (await userRepository.findOne({ where: { username } })) {
      username = `${baseUsername}_${suffix}`.slice(0, 100);
      suffix += 1;
    }

    const temporaryPassword = await bcrypt.hash(
      randomBytes(32).toString('hex'),
      12,
    );

    const user = userRepository.create({
      username,
      password: temporaryPassword,
      fullName,
      email,
      departmentId: department.id,
      roleId: role.id,
      isActive: false,
    });

    const savedUser = await userRepository.save(user);

    await this.auditService.createCritical(
      {
        user_id: actorUserId,
        action: 'EXTERNAL_OFFICER_PROVISIONED',
        entity_type: USER_AUDIT_ENTITY,
        entity_id: savedUser.id,
        description:
          'External Officer account provisioned in pending state after evidence verification; credential handoff and activation required.',
        old_values: null,
        new_values: {
          ...this.userSnapshot(savedUser),
          evidence_verified: true,
          account_state: 'PENDING_CREDENTIAL_HANDOFF',
        },
      },
      manager,
    );

    return savedUser;
  }

  async findAll(): Promise<SafeUser[]> {
    const users = await this.userRepository.find({
      relations: ['department', 'role'],
    });

    return users.map((user) => this.toSafeUser(user));
  }

  async findOne(id: number): Promise<SafeUser> {
    const user = await this.userRepository.findOne({
      where: { id },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return this.toSafeUser(user);
  }

  async update(
    id: number,
    data: UpdateUserDto,
    actorUserId: number,
  ): Promise<SafeUser> {
    this.validateReason(data.reason, 'A reason is required to update a user.');

    return this.dataSource.transaction(async (manager) => {
      const userRepository = manager.getRepository(User);
      const roleRepository = manager.getRepository(Role);
      const departmentRepository = manager.getRepository(Department);

      const user = await this.getUserOrFail(userRepository, id);
      const oldValues = this.userSnapshot(user);

      const { reason, password, ...profileData } = data;
      const updates: Partial<User> = { ...profileData };
      let newRoleCode: string | null = null;

      if (updates.username && updates.username !== user.username) {
        const existingUser = await userRepository.findOne({
          where: { username: updates.username },
        });

        if (existingUser) {
          throw new ConflictException('Username already exists');
        }
      }

      if (updates.roleId !== undefined && updates.roleId !== user.roleId) {
        const currentRole = await roleRepository.findOne({
          where: { id: user.roleId },
        });

        if (currentRole?.code === 'system_administrator') {
          const activeAdminCount = await userRepository.count({
            where: {
              roleId: user.roleId,
              isActive: true,
            },
          });

          if (activeAdminCount <= 1) {
            throw new BadRequestException(
              'Cannot change the role of the last active System Administrator',
            );
          }
        }

        const newRole = await roleRepository.findOne({
          where: { id: updates.roleId, isActive: true },
        });

        if (!newRole) {
          throw new BadRequestException('Invalid or inactive role');
        }

        newRoleCode = newRole.code;
      }

      if (updates.departmentId !== undefined) {
        const department = await departmentRepository.findOne({
          where: { id: updates.departmentId, isActive: true },
        });

        if (!department) {
          throw new BadRequestException('Invalid or inactive department');
        }
      }

      const roleChanged =
        updates.roleId !== undefined &&
        Number(updates.roleId) !== Number(user.roleId);
      const departmentChanged =
        updates.departmentId !== undefined &&
        Number(updates.departmentId) !== Number(user.departmentId ?? 0);

      await this.validateProfileAssignmentConflicts(manager, user, {
        roleId: updates.roleId,
        roleCode: newRoleCode,
        departmentId: updates.departmentId,
      });

      if (roleChanged || departmentChanged) {
        const resultingRoleCode =
          newRoleCode ?? (await this.getRoleCode(manager, user.roleId));
        const resultingDepartmentId =
          updates.departmentId !== undefined
            ? updates.departmentId
            : user.departmentId;

        await this.assertOperationalAssignmentInvariants(
          manager,
          user.id,
          resultingRoleCode,
          resultingDepartmentId,
        );
      }

      if (password) {
        updates.password = await bcrypt.hash(password, 12);
      }

      Object.assign(user, updates);
      const savedUser = await userRepository.save(user);

      await this.auditService.createCritical(
        {
          user_id: actorUserId,
          action: 'USER_UPDATED',
          entity_type: USER_AUDIT_ENTITY,
          entity_id: savedUser.id,
          description: reason.trim(),
          old_values: oldValues,
          new_values: this.userSnapshot(savedUser),
        },
        manager,
      );

      return this.toSafeUser(savedUser);
    });
  }

  async deactivate(
    id: number,
    currentUserId: number,
    reason: string,
  ): Promise<SafeUser> {
    this.validateReason(reason, 'A deactivation reason is required.');

    if (id === currentUserId) {
      throw new BadRequestException('You cannot deactivate your own account');
    }

    return this.dataSource.transaction(async (manager) => {
      const userRepository = manager.getRepository(User);
      const roleRepository = manager.getRepository(Role);
      const user = await this.getUserOrFail(userRepository, id);
      const oldValues = this.userSnapshot(user);

      const role = await roleRepository.findOne({
        where: { id: user.roleId },
      });

      if (role?.code === 'system_administrator') {
        const activeAdminCount = await userRepository.count({
          where: {
            roleId: user.roleId,
            isActive: true,
          },
        });

        if (activeAdminCount <= 1) {
          throw new BadRequestException(
            'Cannot deactivate the last active System Administrator',
          );
        }
      }

      if (role && [OFFICER, STAFF].includes(role.code)) {
        const activeSectionAssignment = await this.findActiveSectionAssignment(
          manager,
          user.id,
        );
        const activeDepartmentAssignment =
          await this.findActiveDepartmentAssignment(manager, user.id);

        if (activeSectionAssignment || activeDepartmentAssignment) {
          throw new BadRequestException(
            'End the active Department and Section assignments before deactivating this user.',
          );
        }
      }

      if (role?.code === ASSISTANT_SECRETARY) {
        const activeMapping = await this.findActiveAssistantSecretaryMapping(
          manager,
          user.id,
        );

        if (activeMapping) {
          throw new BadRequestException(
            'End the active Assistant Secretary mapping before deactivating this user.',
          );
        }
      }

      user.isActive = false;
      const savedUser = await userRepository.save(user);

      await this.auditService.createCritical(
        {
          user_id: currentUserId,
          action: 'USER_DEACTIVATED',
          entity_type: USER_AUDIT_ENTITY,
          entity_id: savedUser.id,
          description: reason.trim(),
          old_values: oldValues,
          new_values: this.userSnapshot(savedUser),
        },
        manager,
      );

      return this.toSafeUser(savedUser);
    });
  }

  async activate(
    id: number,
    actorUserId: number,
    reason: string,
  ): Promise<SafeUser> {
    this.validateReason(reason, 'An activation reason is required.');

    return this.dataSource.transaction(async (manager) => {
      const userRepository = manager.getRepository(User);
      const user = await this.getUserOrFail(userRepository, id);
      const oldValues = this.userSnapshot(user);
      const roleCode = await this.getRoleCode(manager, user.roleId);

      await this.assertOperationalAssignmentInvariants(
        manager,
        user.id,
        roleCode,
        user.departmentId,
      );

      user.isActive = true;
      const savedUser = await userRepository.save(user);

      await this.auditService.createCritical(
        {
          user_id: actorUserId,
          action: 'USER_ACTIVATED',
          entity_type: USER_AUDIT_ENTITY,
          entity_id: savedUser.id,
          description: reason.trim(),
          old_values: oldValues,
          new_values: this.userSnapshot(savedUser),
        },
        manager,
      );

      return this.toSafeUser(savedUser);
    });
  }

  async updateProfile(
    id: number,
    data: UpdateProfileDto,
  ): Promise<ProfileUser> {
    const hasFullName = data.fullName !== undefined;
    const hasPosition = data.position !== undefined;
    const hasEmail = data.email !== undefined;
    const hasPassword = data.password !== undefined;

    if (!hasFullName && !hasPosition && !hasEmail && !hasPassword) {
      throw new BadRequestException(
        'Provide at least one profile field to update.',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const userRepository = manager.getRepository(User);
      const user = await this.getUserOrFail(userRepository, id);
      const oldValues = this.userSnapshot(user);

      if (hasEmail && data.email !== user.email) {
        const existingEmail = await userRepository.findOne({
          where: { email: data.email, id: Not(id) },
        });

        if (existingEmail) {
          throw new ConflictException('Email already exists');
        }
      }

      if (hasFullName) {
        user.fullName = data.fullName!;
      }
      if (data.position !== undefined) {
        user.position = data.position.trim() || null;
      }
      if (hasEmail) {
        user.email = data.email!;
      }
      if (hasPassword) {
        user.password = await bcrypt.hash(data.password!, 12);
      }

      let savedUser: User;
      try {
        savedUser = await userRepository.save(user);
      } catch (error) {
        if (isDuplicateEntryError(error)) {
          throw new ConflictException('Email already exists');
        }
        throw error;
      }

      await this.auditService.createCritical(
        {
          user_id: id,
          action: 'USER_PROFILE_UPDATED',
          entity_type: USER_AUDIT_ENTITY,
          entity_id: savedUser.id,
          description: hasPassword
            ? 'Account holder updated profile details and password.'
            : 'Account holder updated profile details.',
          old_values: oldValues,
          new_values: this.userSnapshot(savedUser),
        },
        manager,
      );

      return {
        id: savedUser.id,
        username: savedUser.username,
        fullName: savedUser.fullName,
        email: savedUser.email ?? null,
        position: savedUser.position ?? null,
      };
    });
  }

  async changePassword(
    id: number,
    data: ChangePasswordDto,
  ): Promise<{ message: string }> {
    this.validateReason(data.reason, 'A password change reason is required.');

    return this.dataSource.transaction(async (manager) => {
      const userRepository = manager.getRepository(User);
      const user = await userRepository.findOne({
        where: { id },
        select: ['id', 'password', 'isActive', 'roleId'],
      });

      if (!user || !user.isActive) {
        throw new NotFoundException('User not found');
      }

      const passwordMatch = await bcrypt.compare(
        data.currentPassword,
        user.password,
      );

      if (!passwordMatch) {
        throw new UnauthorizedException('Current password is incorrect');
      }

      user.password = await bcrypt.hash(data.newPassword, 12);
      await userRepository.save(user);

      await this.auditService.createCritical(
        {
          user_id: id,
          action: 'USER_PASSWORD_CHANGED',
          entity_type: USER_AUDIT_ENTITY,
          entity_id: user.id,
          description: data.reason.trim(),
          old_values: { password_changed: false },
          new_values: { password_changed: true },
        },
        manager,
      );

      return {
        message: 'Password changed successfully',
      };
    });
  }

  private async getRoleCode(
    manager: EntityManager,
    roleId: number,
  ): Promise<string> {
    const role = await manager.getRepository(Role).findOne({
      where: { id: roleId },
    });

    if (!role) {
      throw new BadRequestException('Invalid or inactive role');
    }

    return role.code;
  }

  /**
   * Officers and Staff are only valid when both ledgers agree with the user's
   * Department pointer. This is enforced on create, on Role/Department profile
   * edits, and on reactivation; external provisioning deliberately creates an
   * inactive Officer so activation remains the final authority.
   */
  private async assertOperationalAssignmentInvariants(
    manager: EntityManager,
    userId: number,
    roleCode: string,
    departmentId: number | null | undefined,
  ): Promise<void> {
    if (![OFFICER, STAFF].includes(roleCode)) {
      return;
    }

    const departmentAssignment = await this.findActiveDepartmentAssignment(
      manager,
      userId,
    );

    if (!departmentAssignment) {
      throw new BadRequestException(
        'An active Department assignment is required for Officers and Staff.',
      );
    }

    if (
      departmentId === undefined ||
      departmentId === null ||
      Number(departmentAssignment.department_id) !== Number(departmentId)
    ) {
      throw new BadRequestException(
        'The active Department assignment must match the user Department.',
      );
    }

    const sectionAssignment = await this.findActiveSectionAssignment(
      manager,
      userId,
    );

    if (!sectionAssignment || sectionAssignment.section?.is_active === false) {
      throw new BadRequestException(
        'An active Section is required for Officers and Staff.',
      );
    }

    if (
      Number(sectionAssignment.section?.department_id ?? 0) !==
      Number(departmentId)
    ) {
      throw new BadRequestException(
        'The active Section must belong to the assigned Department.',
      );
    }
  }

  /**
   * Profile edits are not assignment corrections. Reject Role/Department
   * changes that would contradict active ledger state instead of silently
   * rewriting assignment history.
   */
  private async validateProfileAssignmentConflicts(
    manager: EntityManager,
    user: User,
    changes: {
      roleId?: number;
      roleCode?: string | null;
      departmentId?: number | null;
    },
  ): Promise<void> {
    const roleChanged =
      changes.roleId !== undefined && Number(changes.roleId) !== Number(user.roleId);
    const departmentChanged =
      changes.departmentId !== undefined &&
      Number(changes.departmentId ?? 0) !== Number(user.departmentId ?? 0);

    if (!roleChanged && !departmentChanged) {
      return;
    }

    const sectionAssignment = await this.findActiveSectionAssignment(
      manager,
      user.id,
    );
    const departmentAssignment = await this.findActiveDepartmentAssignment(
      manager,
      user.id,
    );
    const mapping = await this.findActiveAssistantSecretaryMapping(
      manager,
      user.id,
    );

    if (roleChanged) {
      const roleCode = changes.roleCode ?? null;

      if (
        sectionAssignment &&
        roleCode !== OFFICER &&
        roleCode !== STAFF
      ) {
        throw new BadRequestException(
          'End or correct the active Section assignment before changing to a non-operational Role.',
        );
      }

      if (sectionAssignment?.is_responsible_officer && roleCode !== OFFICER) {
        throw new BadRequestException(
          'A Responsible Officer assignment requires the Officer Role. Correct it before changing Role.',
        );
      }

      if (mapping && roleCode !== ASSISTANT_SECRETARY) {
        throw new BadRequestException(
          'End the active Assistant Secretary mapping before changing Role.',
        );
      }

      if (roleCode === ASSISTANT_SECRETARY && sectionAssignment) {
        throw new BadRequestException(
          'End the active Section assignment before changing to the Assistant Secretary Role.',
        );
      }
    }

    if (departmentChanged) {
      const targetDepartmentId = Number(changes.departmentId ?? 0);

      if (
        departmentAssignment &&
        Number(departmentAssignment.department_id) !== targetDepartmentId
      ) {
        throw new BadRequestException(
          'Use the Department assignment transfer workflow to change the active Department.',
        );
      }

      if (
        sectionAssignment &&
        Number(sectionAssignment.section?.department_id ?? 0) !==
          targetDepartmentId
      ) {
        throw new BadRequestException(
          'Correct the active Section assignment before changing Department.',
        );
      }

      if (
        mapping &&
        Number(mapping.department_id) !== targetDepartmentId
      ) {
        throw new BadRequestException(
          'Reassign the Assistant Secretary mapping before changing Department.',
        );
      }
    }
  }

  private async findActiveSectionAssignment(
    manager: EntityManager,
    userId: number,
  ): Promise<UserSectionAssignment | null> {
    return manager
      .getRepository(UserSectionAssignment)
      .createQueryBuilder('assignment')
      .leftJoinAndSelect('assignment.section', 'section')
      .where('assignment.user_id = :userId', { userId })
      .andWhere('assignment.end_date IS NULL')
      .getOne();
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

  private async findActiveAssistantSecretaryMapping(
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

  private async getUserOrFail(
    repository: Repository<User>,
    id: number,
  ): Promise<User> {
    const user = await repository.findOne({ where: { id } });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  private userSnapshot(user: User): Record<string, any> {
    return {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      position: user.position ?? null,
      email: user.email ?? null,
      departmentId: user.departmentId ?? null,
      roleId: user.roleId,
      isActive: user.isActive,
    };
  }

  private toSafeUser(user: User): SafeUser {
    const result: Partial<User> = { ...user };
    delete result.password;
    return result as SafeUser;
  }

  private validateReason(reason: string, message: string): void {
    if (typeof reason !== 'string' || !reason.trim()) {
      throw new BadRequestException(message);
    }
  }
}
