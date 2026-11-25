import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';

import { AuditService } from '../audit/audit.service';
import { Department } from '../departments/department.entity/department.entity';
import { Role } from '../roles/role.entity/role.entity';
import { ChangePasswordDto } from './dto/change-password.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { User } from './user.entity';

const USER_AUDIT_ENTITY = 'user';

type SafeUser = Omit<User, 'password'>;

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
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

      if (data.departmentId !== undefined) {
        const department = await departmentRepository.findOne({
          where: { id: data.departmentId, isActive: true },
        });

        if (!department) {
          throw new BadRequestException('Invalid or inactive department');
        }
      }

      const user = userRepository.create({
        username: data.username,
        password: await bcrypt.hash(data.password, 12),
        fullName: data.fullName,
        email: data.email,
        departmentId: data.departmentId,
        roleId: data.roleId,
      });

      const savedUser = await userRepository.save(user);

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
      }

      if (updates.departmentId !== undefined) {
        const department = await departmentRepository.findOne({
          where: { id: updates.departmentId, isActive: true },
        });

        if (!department) {
          throw new BadRequestException('Invalid or inactive department');
        }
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

  async updateProfile(id: number, data: UpdateProfileDto): Promise<SafeUser> {
    return this.dataSource.transaction(async (manager) => {
      const userRepository = manager.getRepository(User);
      const user = await this.getUserOrFail(userRepository, id);
      const oldValues = this.userSnapshot(user);

      if (data.email && data.email !== user.email) {
        const existingEmail = await userRepository.findOne({
          where: { email: data.email },
        });

        if (existingEmail) {
          throw new ConflictException('Email already exists');
        }
      }

      Object.assign(user, data);
      const savedUser = await userRepository.save(user);

      await this.auditService.createCritical(
        {
          user_id: id,
          action: 'USER_PROFILE_UPDATED',
          entity_type: USER_AUDIT_ENTITY,
          entity_id: savedUser.id,
          description: 'Account holder updated profile details.',
          old_values: oldValues,
          new_values: this.userSnapshot(savedUser),
        },
        manager,
      );

      return this.toSafeUser(savedUser);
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
