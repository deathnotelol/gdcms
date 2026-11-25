import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';

import { Step6Actor } from '../document-access/document-access.service';

import { SecurityEventRulesService } from './security-event-rules.service';

/**
 * Applies active security-rule BLOCK decisions to every authenticated HTTP
 * request before the controller and its services run.
 *
 * Keeping enforcement here means the same decision applies to every
 * controller, service method reached through HTTP, internal endpoint, and
 * DTO shape. Hard role/scope/classification checks remain unchanged and are
 * not replaced by Permission slugs.
 */
@Injectable()
export class SecurityBlockInterceptor implements NestInterceptor {
  constructor(private readonly rulesService: SecurityEventRulesService) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<any>> {
    const request = context.switchToHttp().getRequest();
    const user = request?.user;

    // Public routes have no authenticated actor and no protected operation to
    // evaluate. Every protected controller uses JwtAuthGuard, so request.user
    // is populated before this interceptor runs.
    if (!user || !user.userId || !user.roleCode) {
      return next.handle();
    }

    const actor: Step6Actor = {
      userId: Number(user.userId),
      roleCode: String(user.roleCode),
      departmentId: user.departmentId ? Number(user.departmentId) : null,
    };

    await this.rulesService.enforceRequestBlocks(actor, {
      method: typeof request.method === 'string' ? request.method : 'UNKNOWN',
      path:
        typeof request.originalUrl === 'string'
          ? request.originalUrl.split('?')[0]
          : '',
    });

    return next.handle();
  }
}
