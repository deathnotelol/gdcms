import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { Test, TestingModule } from '@nestjs/testing';
import { DepartmentsController } from './departments.controller';
import { DepartmentsService } from './departments.service';
import { serviceProvider } from '../../test/test-providers';
import { ROLES_KEY } from '../auth/decorators/roles.decorator';

describe('DepartmentsController', () => {
  let controller: DepartmentsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [DepartmentsController],
      providers: [serviceProvider(DepartmentsService)],
    }).compile();

    controller = module.get<DepartmentsController>(DepartmentsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('restricts every Department route to System Administrators', () => {
    expect(Reflect.getMetadata(ROLES_KEY, DepartmentsController)).toEqual([
      'system_administrator',
    ]);
  });

  it('does not expose a Department delete operation', () => {
    expect((DepartmentsController.prototype as any).remove).toBeUndefined();
    expect((DepartmentsController.prototype as any).delete).toBeUndefined();
    expect((DepartmentsController.prototype as any).destroy).toBeUndefined();

    const routes = Object.getOwnPropertyNames(DepartmentsController.prototype)
      .filter((name) => name !== 'constructor')
      .map((name) => {
        const handler = (DepartmentsController.prototype as any)[name];
        return Reflect.getMetadata(METHOD_METADATA, handler) as
          | RequestMethod
          | undefined;
      });

    expect(routes).not.toContain(RequestMethod.DELETE);
    expect(Reflect.getMetadata(PATH_METADATA, DepartmentsController)).toBe(
      'departments',
    );
  });
});
