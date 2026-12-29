import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';

import { AuditService } from '../audit/audit.service';
import { Role } from '../roles/role.entity/role.entity';
import { User } from '../users/user.entity';

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
  ) {}

  async login(username: string, password: string) {
    let identifiedUserId: number | null = null;

    try {
      return await this.dataSource.transaction(async (manager) => {
        const userRepository = manager.getRepository(User);
        const roleRepository = manager.getRepository(Role);

        const user = await userRepository.findOne({
          where: { username },
          select: [
            'id',
            'username',
            'password',
            'fullName',
            'position',
            'email',
            'departmentId',
            'roleId',
            'isActive',
          ],
        });

        if (!user || !user.isActive) {
          throw new UnauthorizedException('Invalid username or password');
        }

        identifiedUserId = user.id;

        const passwordMatch = await bcrypt.compare(
          password,
          user.password,
        );

        if (!passwordMatch) {
          throw new UnauthorizedException('Invalid username or password');
        }

        const role = await roleRepository.findOne({
          where: { id: user.roleId, isActive: true },
        });

        if (!role) {
          throw new UnauthorizedException(
            'User role is invalid or inactive',
          );
        }

        const payload = {
          sub: user.id,
          username: user.username,
          roleId: user.roleId,
          roleCode: role.code,
          departmentId: user.departmentId,
        };

        const accessToken = await this.jwtService.signAsync(payload);

        await this.auditService.createCritical(
          {
            user_id: user.id,
            action: 'LOGIN_SUCCEEDED',
            entity_type: 'auth',
            entity_id: user.id,
            description: 'User login succeeded.',
            old_values: null,
            new_values: {
              username: user.username,
              roleCode: role.code,
            },
          },
          manager,
        );

        return {
          access_token: accessToken,
          user: {
            id: user.id,
            username: user.username,
            fullName: user.fullName,
            position: user.position ?? null,
            email: user.email,
            departmentId: user.departmentId,
            roleId: user.roleId,
            roleCode: role.code,
          },
        };
      });
    } catch (error) {
      await this.auditService.createCritical(
        {
          user_id: identifiedUserId,
          action: 'LOGIN_FAILED',
          entity_type: 'auth',
          entity_id: identifiedUserId,
          description: 'User login failed.',
          old_values: null,
          new_values: {
            username,
          },
        },
        this.dataSource.manager,
      );

      throw error;
    }
  }
}
