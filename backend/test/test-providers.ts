import { Type } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

import { AuditService } from '../src/audit/audit.service';

/** Minimal TypeORM repository stub for module-instantiation smoke tests. */
export function mockRepository() {
  return {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    manager: {
      transaction: jest.fn(),
    },
  };
}

export function repositoryProvider<T>(entity: Type<T>) {
  return {
    provide: getRepositoryToken(entity),
    useValue: mockRepository(),
  };
}

export const mockDataSourceProvider = {
  provide: DataSource,
  useValue: {
    transaction: jest.fn(),
    getRepository: jest.fn(),
  },
};

export const mockAuditServiceProvider = {
  provide: AuditService,
  useValue: {
    create: jest.fn(),
    createCritical: jest.fn(),
  },
};

export const mockJwtServiceProvider = {
  provide: JwtService,
  useValue: {
    sign: jest.fn(),
    verify: jest.fn(),
  },
};

/** Dependency stub for controller instantiation tests. */
export function serviceProvider<T>(service: Type<T>) {
  return {
    provide: service,
    useValue: {},
  };
}
