import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { RolesGuard } from './roles.guard';

function buildGuard(requiredRoles?: string[], user?: { roleCode?: string } | null) {
  const reflector = {
    getAllAndOverride: jest.fn().mockReturnValue(requiredRoles),
  } as unknown as Reflector;

  const request = { user };
  const context = {
    getHandler: jest.fn(),
    getClass: jest.fn(),
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;

  return {
    guard: new RolesGuard(reflector),
    context,
    reflector,
  };
}

describe('RolesGuard', () => {
  it('should be defined', () => {
    expect(new RolesGuard(new Reflector())).toBeDefined();
  });

  it('allows routes that do not declare role restrictions', () => {
    const { guard, context } = buildGuard(undefined, null);

    expect(guard.canActivate(context)).toBe(true);
  });

  it('allows an authenticated user whose role is explicitly permitted', () => {
    const { guard, context } = buildGuard(
      ['system_administrator', 'executive_officer'],
      { roleCode: 'executive_officer' },
    );

    expect(guard.canActivate(context)).toBe(true);
  });

  it('denies a user whose role is not permitted', () => {
    const { guard, context } = buildGuard(
      ['system_administrator'],
      { roleCode: 'officer' },
    );

    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('denies a protected route when the request has no authenticated user', () => {
    const { guard, context } = buildGuard(
      ['system_administrator'],
      null,
    );

    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('denies a protected route when the authenticated role is missing', () => {
    const { guard, context } = buildGuard(
      ['system_administrator'],
      {},
    );

    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('denies a protected route with an empty allowed-role list', () => {
    const { guard, context } = buildGuard([], {
      roleCode: 'system_administrator',
    });

    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });
});
