import { BadRequestException } from '@nestjs/common';

import { AuditService } from '../audit/audit.service';
import { Department } from '../departments/department.entity/department.entity';
import { AssistantSecretaryMapping } from '../assistant-secretary-mappings/assistant-secretary-mapping.entity/assistant-secretary-mapping.entity';
import { UserSectionAssignmentsService } from '../user-section-assignments/user-section-assignments.service';
import { Section } from './section.entity/section.entity';
import { SectionsService } from './sections.service';

function chainable(getOne: () => any) {
  const builder: any = {};
  for (const method of [
    'leftJoinAndSelect',
    'leftJoin',
    'addSelect',
    'setLock',
    'where',
    'andWhere',
    'orderBy',
    'addOrderBy',
  ]) {
    builder[method] = jest.fn(() => builder);
  }
  builder.getOne = jest.fn(async () => getOne());
  return builder;
}

function buildHarness(staffingError?: Error, initialActive = false) {
  const section = {
    id: 5,
    name: 'e-Gov',
    code: 'EGOV',
    department_id: 3,
    is_active: initialActive,
  };
  const sectionRepository = {
    createQueryBuilder: jest.fn(() => chainable(() => section)),
    save: jest.fn(async (value: Section) => value),
  };
  const departmentRepository = { createQueryBuilder: jest.fn() };
  const mappingRepository = { createQueryBuilder: jest.fn() };

  let committed = false;
  const manager: any = {
    getRepository: jest.fn((entity: any) => {
      if (entity === Section) return sectionRepository;
      if (entity === Department) return departmentRepository;
      if (entity === AssistantSecretaryMapping) return mappingRepository;
      throw new Error(`Unexpected repository request: ${entity?.name}`);
    }),
  };
  const dataSource = {
    transaction: jest.fn(async (callback: (m: any) => Promise<any>) => {
      const result = await callback(manager);
      committed = true;
      return result;
    }),
  };
  const assignmentService = {
    validateSectionStaffing: jest.fn(async () => {
      if (staffingError) throw staffingError;
      return { staffCount: 2, responsibleOfficerCount: 1 };
    }),
  };
  const audit = { createCritical: jest.fn() };
  const service = new SectionsService(
    sectionRepository as any,
    departmentRepository as any,
    dataSource as any,
    audit as any,
    assignmentService as any as UserSectionAssignmentsService,
  );

  return {
    service,
    sectionRepository,
    assignmentService,
    audit,
    committed: () => committed,
  };
}

describe('Section activation staffing guard', () => {
  const actor = {
    userId: 1,
    roleCode: 'system_administrator',
    departmentId: null,
  };

  it('validates staffing before activating a Section', async () => {
    const h = buildHarness();

    await h.service.activate(5, 'Staffing complete', actor as any);

    expect(h.assignmentService.validateSectionStaffing).toHaveBeenCalledWith(
      5,
      expect.anything(),
    );
    expect(h.sectionRepository.save).toHaveBeenCalled();
    expect(h.committed()).toBe(true);
  });

  it('does not activate when staffing validation fails', async () => {
    const h = buildHarness(
      new BadRequestException('A Section must have exactly one active responsible Officer.'),
    );

    await expect(
      h.service.activate(5, 'Staffing complete', actor as any),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(h.sectionRepository.save).not.toHaveBeenCalled();
    expect(h.committed()).toBe(false);
  });

  it('leaves Section assignments open when deactivating a Section (F13 tradeoff)', async () => {
    const h = buildHarness(undefined, true);

    await h.service.deactivate(5, 'Section retired', actor as any);

    expect(h.sectionRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ is_active: false }),
    );
    expect(h.assignmentService.validateSectionStaffing).not.toHaveBeenCalled();
    expect(h.committed()).toBe(true);
  });
});
