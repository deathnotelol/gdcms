import {
  ForbiddenException,
  InternalServerErrorException,
} from '@nestjs/common';

import {
  SecurityEventSeverity,
  SecurityEventType,
  SecurityRuleAction,
} from './security-event.enums';
import { SecurityBlockInterceptor } from './security-block.interceptor';
import {
  EvaluateSecurityEventInput,
  SecurityEventRulesService,
} from './security-event-rules.service';

const actor = {
  userId: 1,
  username: 'admin',
  roleId: 1,
  roleCode: 'system_administrator',
  departmentId: 1,
};

const input: EvaluateSecurityEventInput = {
  eventType: SecurityEventType.AUTHORIZATION_DENIED,
  severity: SecurityEventSeverity.HIGH,
  reason: 'SYSTEM_SECURITY_BLOCK',
  description: 'SYSTEM_SECURITY_BLOCK: test evaluation.',
  actorUserId: 2,
  targetType: 'http_request',
  departmentId: 1,
};

interface HarnessOptions {
  action?: SecurityRuleAction;
  auditFailure?: boolean;
  threshold?: number;
}

function buildHarness(options: HarnessOptions = {}) {
  const rule = {
    id: 7,
    code: 'test_block_rule',
    event_type: SecurityEventType.AUTHORIZATION_DENIED,
    severity: SecurityEventSeverity.HIGH,
    action: options.action ?? SecurityRuleAction.BLOCK,
    threshold_count: options.threshold ?? 1,
    window_minutes: 5,
    is_active: true,
    conditions: null,
    trigger_count: 0,
    last_triggered_at: null,
    updated_by: null,
  };

  const ruleQueryBuilder = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    setLock: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue([rule]),
    getOne: jest.fn().mockResolvedValue(rule),
  };
  const eventQueryBuilder = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    setLock: jest.fn().mockReturnThis(),
    getCount: jest.fn().mockResolvedValue(0),
  };

  const versionQueryBuilder = {
    leftJoin: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue([]),
    getOne: jest.fn().mockResolvedValue(null),
  };

  const manager = {
    getRepository: jest.fn((entity: { name?: string }) => {
      if (entity.name === 'SecurityEventRule') {
        return {
          createQueryBuilder: () => ruleQueryBuilder,
          save: jest.fn().mockResolvedValue(rule),
        };
      }
      if (entity.name === 'SecurityEventRuleVersion') {
        return { createQueryBuilder: () => versionQueryBuilder };
      }
      return { createQueryBuilder: () => eventQueryBuilder };
    }),
    create: jest.fn((_entity: unknown, value: unknown) => value),
    save: jest.fn().mockResolvedValue(rule),
  };

  const auditService = {
    createCritical: options.auditFailure
      ? jest
          .fn()
          .mockRejectedValue(
            new InternalServerErrorException('Critical audit write failed.'),
          )
      : jest.fn().mockResolvedValue({ id: 99 }),
  };

  const access = {
    validateReason: jest.fn(),
    assertDescription: jest.fn(),
    resolveScope: jest.fn().mockResolvedValue({
      user: { id: 1, username: 'admin' },
      roleCode: 'system_administrator',
      departmentId: 1,
    }),
    getActiveUser: jest.fn().mockResolvedValue({
      id: 2,
      username: 'officer',
      departmentId: 1,
      role: { code: 'officer' },
    }),
    getActiveDepartment: jest.fn().mockResolvedValue({ id: 1 }),
    safeUserSelect: jest.fn((alias: string) => [
      `${alias}.id`,
      `${alias}.username`,
    ]),
  };

  const eventsService = {
    assertSecurityManage: jest.fn(),
    recordRuleEventCritical: jest
      .fn()
      .mockResolvedValue({ id: 42, event_type: rule.event_type }),
  };

  const dataSource = {
    transaction: jest.fn(async (callback: (value: any) => unknown) =>
      callback(manager),
    ),
  };

  const service = new SecurityEventRulesService(
    {} as any,
    {} as any,
    dataSource as any,
    auditService as any,
    access as any,
    eventsService as any,
  );

  return { service, auditService, eventsService, rule, manager };
}

describe('SecurityRuleAction.BLOCK enforcement', () => {
  it('denies the operation when a BLOCK rule triggers', async () => {
    const { service } = buildHarness();

    await expect(service.evaluate(input, actor as any)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.evaluate(input, actor as any)).rejects.toThrow(
      'Access denied by security policy.',
    );
  });

  it('records a security event and critical audit entry before denying', async () => {
    const { service, auditService, eventsService } = buildHarness();

    await expect(service.evaluate(input, actor as any)).rejects.toThrow(
      ForbiddenException,
    );

    expect(eventsService.recordRuleEventCritical).toHaveBeenCalledTimes(1);
    expect(eventsService.recordRuleEventCritical).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        eventType: SecurityEventType.AUTHORIZATION_DENIED,
        reason: 'SYSTEM_SECURITY_BLOCK',
      }),
    );
    expect(auditService.createCritical).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SECURITY_EVENT_RULE_BLOCKED' }),
      expect.anything(),
    );
  });

  it('permits the operation for non-blocking rule actions', async () => {
    const { service, auditService } = buildHarness({
      action: SecurityRuleAction.FLAG,
    });

    await expect(service.evaluate(input, actor as any)).resolves.toHaveLength(
      1,
    );
    expect(auditService.createCritical).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SECURITY_EVENT_RULE_TRIGGERED' }),
      expect.anything(),
    );
  });

  it('fails closed when critical audit logging fails', async () => {
    const { service } = buildHarness({ auditFailure: true });

    await expect(service.evaluate(input, actor as any)).rejects.toThrow(
      InternalServerErrorException,
    );
  });

  it('cannot be bypassed by calling a different API path because the request interceptor evaluates before the controller', async () => {
    const enforce = jest
      .fn()
      .mockRejectedValue(
        new ForbiddenException('Access denied by security policy.'),
      );
    const interceptor = new SecurityBlockInterceptor({
      enforceRequestBlocks: enforce,
    } as any);
    const next = { handle: jest.fn() };
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({
          user: actor,
          method: 'POST',
          originalUrl: '/api/documents?draft=1',
        }),
      }),
    };

    await expect(
      interceptor.intercept(context as any, next as any),
    ).rejects.toThrow(ForbiddenException);
    expect(next.handle).not.toHaveBeenCalled();
    expect(enforce).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: actor.userId,
        roleCode: actor.roleCode,
        departmentId: actor.departmentId,
      }),
      expect.objectContaining({ method: 'POST', path: '/api/documents' }),
    );
  });

  it('allows the request to continue when no BLOCK rule denies it', async () => {
    const enforce = jest.fn().mockResolvedValue(undefined);
    const interceptor = new SecurityBlockInterceptor({
      enforceRequestBlocks: enforce,
    } as any);
    const next = { handle: jest.fn().mockReturnValue('handled') };
    const context = {
      switchToHttp: () => ({ getRequest: () => ({ user: actor }) }),
    };

    await expect(
      interceptor.intercept(context as any, next as any),
    ).resolves.toBe('handled');
    expect(next.handle).toHaveBeenCalledTimes(1);
  });
});
