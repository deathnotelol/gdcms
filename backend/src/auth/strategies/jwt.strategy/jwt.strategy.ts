
import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { User } from '../../../users/user.entity';
import { Role } from '../../../roles/role.entity/role.entity';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET')!,
    });
  }

  async validate(payload: any) {
    if (!payload.sub || !payload.username || !payload.roleId) {
      throw new UnauthorizedException('Invalid token');
    }

    const user = await this.userRepository.findOne({
      where: {
        id: payload.sub,
        isActive: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException(
        'User account is inactive or not found',
      );
    }

    // Reject tokens issued before the user's role was changed.
    if (payload.roleId !== user.roleId) {
      throw new UnauthorizedException(
        'User role has changed. Please login again.',
      );
    }

    const role = await this.roleRepository.findOne({
      where: {
        id: user.roleId,
        isActive: true,
      },
    });

    if (!role) {
      throw new UnauthorizedException(
        'User role is invalid or inactive',
      );
    }

    return {
      userId: user.id,
      username: user.username,
      roleId: user.roleId,
      roleCode: role.code,
      departmentId: user.departmentId,
    };
  }
}