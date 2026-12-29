import {
  BadRequestException,
  ConflictException,
  ExecutionContext,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import * as bcrypt from 'bcrypt';
import * as request from 'supertest';
import { QueryFailedError } from 'typeorm';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { User } from './user.entity';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

const CURRENT_USER_ID = 7;
const ORIGINAL_HASH = '$2b$12$originalExistingHashValueForProjectionOnly';

function buildUser(overrides: Partial<User> = {}): User {
  return Object.assign(new User(), {
    id: CURRENT_USER_ID,
    username: 'profile_user',
    password: ORIGINAL_HASH,
    fullName: 'Original Name',
    email: 'original@example.com',
    departmentId: 3,
    roleId: 2,
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  });
}

interface BuildOptions {
  existing?: User | null;
  duplicateEmail?: boolean;
  saveError?: unknown;
}

function buildService(options: BuildOptions = {}) {
  const existing =
    options.existing === undefined ? buildUser() : options.existing;

  const repository = {
    findOne: jest.fn(async ({ where }: any) => {
      if (where && 'email' in where) {
        return options.duplicateEmail
          ? buildUser({ id: 99, email: where.email })
          : null;
      }
      return existing;
    }),
    save: jest.fn(async (user: User) => {
      if (options.saveError) {
        throw options.saveError;
      }
      return user;
    }),
  };

  const manager = {
    getRepository: jest.fn(() => repository),
  };
  const dataSource = {
    transaction: jest.fn(async (callback: (manager: any) => unknown) =>
      callback(manager),
    ),
  };
  const auditService = {
    create: jest.fn(),
    createCritical: jest.fn(),
  };

  const service = new UsersService(
    repository as any,
    dataSource as any,
    auditService as any,
  );

  return { service, repository, manager, dataSource, auditService };
}

function dto(body: Record<string, unknown>): UpdateProfileDto {
  return plainToInstance(UpdateProfileDto, body);
}

describe('UsersService.updateProfile (self-service)', () => {
  it('updates the authenticated user name only', async () => {
    const { service, repository, auditService } = buildService();

    const result = await service.updateProfile(
      CURRENT_USER_ID,
      dto({ fullName: '  Updated Name  ' }),
    );

    const saved = repository.save.mock.calls[0][0] as User;
    expect(saved.fullName).toBe('Updated Name');
    expect(saved.email).toBe('original@example.com');
    expect(saved.password).toBe(ORIGINAL_HASH);
    expect(result).toEqual({
      id: CURRENT_USER_ID,
      username: 'profile_user',
      fullName: 'Updated Name',
      email: 'original@example.com',
      position: null,
    });
    expect(auditService.createCritical).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: CURRENT_USER_ID,
        action: 'USER_PROFILE_UPDATED',
        entity_type: 'user',
      }),
      expect.anything(),
    );
  });

  it('updates the optional Position and clears it when an empty value is supplied', async () => {
    const { service, repository } = buildService();

    const result = await service.updateProfile(CURRENT_USER_ID, dto({ position: 'ဦးစီးအရာရှိ' }));
    expect(repository.save.mock.calls[0][0].position).toBe('ဦးစီးအရာရှိ');
    expect(result.position).toBe('ဦးစီးအရာရှိ');

    await service.updateProfile(CURRENT_USER_ID, dto({ position: '' }));
    expect(repository.save.mock.calls[1][0].position).toBeNull();
  });

  it('updates email, normalizes it, and excludes the current user from the uniqueness check', async () => {
    const { service, repository } = buildService();

    await service.updateProfile(
      CURRENT_USER_ID,
      dto({ email: '  New.Email@Example.COM ' }),
    );

    expect(repository.findOne).toHaveBeenCalledWith({
      where: { email: 'new.email@example.com', id: expect.anything() },
    });
    const saved = repository.save.mock.calls[0][0] as User;
    expect(saved.email).toBe('new.email@example.com');
    expect(saved.fullName).toBe('Original Name');
  });

  it('hashes a supplied password with bcrypt and never returns it', async () => {
    const { service, repository, auditService } = buildService();

    const result = await service.updateProfile(
      CURRENT_USER_ID,
      dto({ password: 'StrongPass123!' }),
    );

    const saved = repository.save.mock.calls[0][0] as User;
    expect(saved.password).not.toBe('StrongPass123!');
    expect(saved.password).toMatch(/^\$2[aby]\$12\$/);
    expect(await bcrypt.compare('StrongPass123!', saved.password)).toBe(true);
    expect(result).not.toHaveProperty('password');
    expect(JSON.stringify(result)).not.toContain(saved.password);
    expect(JSON.stringify(result)).not.toContain(ORIGINAL_HASH);

    const auditCall = auditService.createCritical.mock.calls[0][0];
    expect(auditCall.description).toContain('password');
    expect(JSON.stringify(auditCall.old_values)).not.toContain('password');
    expect(JSON.stringify(auditCall.new_values)).not.toContain('password');
    expect(JSON.stringify(auditCall)).not.toContain(saved.password);
  });

  it('updates name and email together', async () => {
    const { service, repository } = buildService();

    await service.updateProfile(
      CURRENT_USER_ID,
      dto({ fullName: 'Combined Name', email: 'combined@example.com' }),
    );

    const saved = repository.save.mock.calls[0][0] as User;
    expect(saved.fullName).toBe('Combined Name');
    expect(saved.email).toBe('combined@example.com');
  });

  it('leaves omitted fields unchanged', async () => {
    const { service, repository } = buildService();

    await service.updateProfile(
      CURRENT_USER_ID,
      dto({ fullName: 'Only Name' }),
    );

    const saved = repository.save.mock.calls[0][0] as User;
    expect(saved.email).toBe('original@example.com');
    expect(saved.password).toBe(ORIGINAL_HASH);
    expect(saved.username).toBe('profile_user');
    expect(saved.roleId).toBe(2);
    expect(saved.departmentId).toBe(3);
    expect(saved.isActive).toBe(true);
  });

  it('rejects a duplicate email before saving', async () => {
    const { service, repository, auditService } = buildService({
      duplicateEmail: true,
    });

    await expect(
      service.updateProfile(
        CURRENT_USER_ID,
        dto({ email: 'taken@example.com' }),
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(repository.save).not.toHaveBeenCalled();
    expect(auditService.createCritical).not.toHaveBeenCalled();
  });

  it('maps a database duplicate-entry error to a conflict response', async () => {
    const error = new QueryFailedError(
      'UPDATE users SET email = ?',
      [],
      { code: 'ER_DUP_ENTRY' } as never,
    );
    const { service } = buildService({ saveError: error });

    await expect(
      service.updateProfile(
        CURRENT_USER_ID,
        dto({ email: 'race@example.com' }),
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects an empty update request', async () => {
    const { service, repository } = buildService();

    await expect(
      service.updateProfile(CURRENT_USER_ID, dto({})),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('prevents mass assignment of authorization and identity fields', async () => {
    const { service, repository } = buildService();

    await service.updateProfile(CURRENT_USER_ID, {
      fullName: 'Safe Name',
      username: 'hacked',
      roleId: 99,
      departmentId: 99,
      isActive: false,
      permissions: ['all'],
    } as any);

    const saved = repository.save.mock.calls[0][0] as User;
    expect(saved.fullName).toBe('Safe Name');
    expect(saved.username).toBe('profile_user');
    expect(saved.roleId).toBe(2);
    expect(saved.departmentId).toBe(3);
    expect(saved.isActive).toBe(true);
    expect(saved).not.toHaveProperty('permissions');
    expect(saved.password).toBe(ORIGINAL_HASH);
  });

  it('returns a minimal safe projection with no sensitive fields', async () => {
    const { service } = buildService();

    const result = await service.updateProfile(
      CURRENT_USER_ID,
      dto({ fullName: 'Safe Name' }),
    );

    expect(Object.keys(result).sort()).toEqual(
      ['email', 'fullName', 'id', 'position', 'username'].sort(),
    );
    expect(result).not.toHaveProperty('password');
    expect(result).not.toHaveProperty('roleId');
    expect(result).not.toHaveProperty('departmentId');
    expect(result).not.toHaveProperty('isActive');
  });
});

describe('UpdateProfileDto validation', () => {
  it('accepts valid partial updates and normalizes name/email', async () => {
    const value = dto({
      fullName: '  Valid Name  ',
      email: ' USER@EXAMPLE.COM ',
      password: 'StrongPass123!',
    });

    expect(await validate(value)).toEqual([]);
    expect(value.fullName).toBe('Valid Name');
    expect(value.email).toBe('user@example.com');
    expect(value.password).toBe('StrongPass123!');
  });

  it('rejects invalid email, blank name, and short password', async () => {
    expect(await validate(dto({ email: 'not-an-email' }))).not.toHaveLength(0);
    expect(await validate(dto({ fullName: '   ' }))).not.toHaveLength(0);
    expect(await validate(dto({ password: 'short' }))).not.toHaveLength(0);
  });

  it('rejects null values and ignores unknown/authorization fields', async () => {
    expect(await validate(dto({ fullName: null, email: null }))).not.toHaveLength(
      0,
    );

    const value = dto({
      fullName: 'Safe Name',
      roleId: 1,
      isActive: false,
      id: 99,
    });
    expect(await validate(value)).toEqual([]);
    expect(value.fullName).toBe('Safe Name');
  });
});

describe('PATCH /users/me/profile HTTP behavior', () => {
  let app: any = null;

  async function buildHttpApp(
    authenticated = true,
    usersService: Record<string, jest.Mock> = {
      updateProfile: jest.fn().mockResolvedValue({
        id: CURRENT_USER_ID,
        username: 'profile_user',
        fullName: 'Updated Name',
        email: 'updated@example.com',
        position: null,
      }),
    },
  ) {
    const moduleRef = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [{ provide: UsersService, useValue: usersService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          if (!authenticated) {
            throw new UnauthorizedException();
          }
          context.switchToHttp().getRequest().user = {
            userId: CURRENT_USER_ID,
          };
          return true;
        },
      })
      .compile();

    const nestApp = moduleRef.createNestApplication();
    nestApp.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await nestApp.init();
    return { nestApp, usersService };
  }

  afterEach(async () => {
    if (app) {
      await app.close();
      app = null;
    }
  });

  it('rejects unauthenticated requests', async () => {
    const built = await buildHttpApp(false);
    app = built.nestApp;

    await request(app.getHttpServer())
      .patch('/users/me/profile')
      .send({ fullName: 'Should Not Save' })
      .expect(401);

    expect(built.usersService.updateProfile).not.toHaveBeenCalled();
  });

  it('uses only the JWT user id and returns a safe response', async () => {
    const built = await buildHttpApp();
    app = built.nestApp;

    const response = await request(app.getHttpServer())
      .patch('/users/me/profile')
      .send({
        id: 999,
        fullName: ' Updated Name ',
        email: ' Updated@Example.com ',
        password: 'StrongPass123!',
      })
      .expect(400);

    expect(response.body.message).toEqual(
      expect.arrayContaining([
        expect.stringContaining('id'),
      ]),
    );
    expect(built.usersService.updateProfile).not.toHaveBeenCalled();

    await request(app.getHttpServer())
      .patch('/users/me/profile')
      .send({
        fullName: ' Updated Name ',
        email: ' Updated@Example.com ',
        password: 'StrongPass123!',
      })
      .expect(200);

    expect(built.usersService.updateProfile).toHaveBeenCalledWith(
      CURRENT_USER_ID,
      expect.objectContaining({
        fullName: 'Updated Name',
        email: 'updated@example.com',
        password: 'StrongPass123!',
      }),
    );
    expect(built.usersService.updateProfile.mock.calls[0][0]).toBe(
      CURRENT_USER_ID,
    );
  });

  it('does not expose password or hash in the response', async () => {
    const built = await buildHttpApp();
    app = built.nestApp;

    const response = await request(app.getHttpServer())
      .patch('/users/me/profile')
      .send({ fullName: 'Safe Name' })
      .expect(200);

    expect(response.body).toEqual({
      id: CURRENT_USER_ID,
      username: 'profile_user',
      fullName: 'Updated Name',
      email: 'updated@example.com',
      position: null,
    });
    expect(response.body).not.toHaveProperty('password');
  });

  it.each([
    { body: { email: 'bad-email' }, label: 'invalid email' },
    { body: { fullName: '   ' }, label: 'blank name' },
    { body: { roleId: 2 }, label: 'role change attempt' },
    { body: { isActive: false }, label: 'active status change attempt' },
    { body: { username: 'other' }, label: 'username change attempt' },
    { body: { departmentId: 4 }, label: 'department change attempt' },
  ])('rejects $label with 400', async ({ body }) => {
    const built = await buildHttpApp();
    app = built.nestApp;

    await request(app.getHttpServer())
      .patch('/users/me/profile')
      .send(body)
      .expect(400);

    expect(built.usersService.updateProfile).not.toHaveBeenCalled();
  });

  it('returns 409 when the service reports a duplicate email', async () => {
    const built = await buildHttpApp(true, {
      updateProfile: jest
        .fn()
        .mockRejectedValue(new ConflictException('Email already exists')),
    });
    app = built.nestApp;

    await request(app.getHttpServer())
      .patch('/users/me/profile')
      .send({ email: 'taken@example.com' })
      .expect(409);
  });
});
