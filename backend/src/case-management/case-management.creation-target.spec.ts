import { BadRequestException, ConflictException } from '@nestjs/common';


import { CasePriority, CaseStatus } from './case-management.enums';
import { CaseManagementService } from './case-management.service';
import { Case } from './case.entity/case.entity';
import { CaseAssignmentHistory } from './case.entity/case-assignment-history.entity/case-assignment-history.entity';
import { CaseDueDateHistory } from './case.entity/case-due-date-history.entity/case-due-date-history.entity';

const OFFICER_ACTOR = {
  userId: 10,
  roleCode: 'officer',
  departmentId: 1,
};

const STAFF_ACTOR = {
  userId: 42,
  roleCode: 'staff',
  departmentId: 1,
};

const ASSISTANT_SECRETARY_ACTOR = {
  userId: 20,
  roleCode: 'assistant_secretary',
  departmentId: 1,
};

const OFFICER_SCOPE = {
  user: { id: 10 },
  roleCode: 'officer',
  departmentId: 1,
  sectionId: 5,
  unrestricted: false,
  executiveReadOversight: false,
  mappedDepartmentId: null,
};

const OFFICER_WITHOUT_SECTION_SCOPE = {
  ...OFFICER_SCOPE,
  sectionId: null,
};

const STAFF_SCOPE = {
  user: { id: 42 },
  roleCode: 'staff',
  departmentId: 1,
  sectionId: 5,
  unrestricted: false,
  executiveReadOversight: false,
  mappedDepartmentId: null,
};

const ASSISTANT_SECRETARY_SCOPE = {
  user: { id: 20 },
  roleCode: 'assistant_secretary',
  departmentId: 1,
  sectionId: null,
  unrestricted: false,
  executiveReadOversight: false,
  mappedDepartmentId: 1,
};

const ASSISTANT_SECRETARY_WITHOUT_MAPPING_SCOPE = {
  ...ASSISTANT_SECRETARY_SCOPE,
  mappedDepartmentId: null,
};

const VALID_CREATE_INPUT = {
  title: 'Authoritative target case',
  caseTypeId: 3,
  priority: CasePriority.MEDIUM,
  departmentId: 1,
  sectionId: 5,
  assigneeId: 42,
};

function makeCase(overrides: Partial<Case> = {}): Case {
  return {
    id: 7,
    case_number: 'GDCMS/2026/000001',
    numbering_year: 2026,
    sequence_no: 1,
    case_type_id: 3,
    title: 'Reassignment fixture',
    description: null,
    status: CaseStatus.OPEN,
    priority: CasePriority.MEDIUM,
    department_id: 1,
    section_id: null,
    created_by: 10,
    assigned_to_id: null,
    assigned_by_id: null,
    assigned_at: null,
    opened_at: new Date('2026-01-01T00:00:00.000Z'),
    due_date: null,
    due_date_notes: null,
    closed_at: null,
    reopened_at: null,
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    updated_at: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  } as Case;
}

describe('Case creation and reassignment target validation', () => {
  let service: any;
  let manager: any;
  let writes: any[];
  let auditService: { create: jest.Mock; createCritical: jest.Mock };
  let numberingService: { nextCaseNumber: jest.Mock };
  let caseTypesService: { assertActiveForAssignment: jest.Mock };
  let existingCase: Case;

  beforeEach(() => {
    writes = [];
    manager = {
      create: jest.fn((_entity: any, values: any) => ({ ...values })),
      save: jest.fn(async (entity: any, value: any) => {
        writes.push(entity);
        if (entity === Case && !value.id) {
          value.id = 101;
        }
        return value;
      }),
    };
    const dataSource = {
      transaction: (work: (entityManager: any) => Promise<any>) => work(manager),
    };
    auditService = {
      create: jest.fn().mockResolvedValue(undefined),
      createCritical: jest.fn().mockResolvedValue(undefined),
    };
    numberingService = {
      nextCaseNumber: jest.fn().mockResolvedValue({
        case_number: 'GDCMS/2026/000101',
        numbering_year: 2026,
        sequence_no: 101,
      }),
    };
    caseTypesService = {
      assertActiveForAssignment: jest.fn().mockResolvedValue(undefined),
    };

    const repositories: any[] = Array.from({ length: 10 }, () => ({}));
    service = new (CaseManagementService as any)(
      ...repositories,
      dataSource,
      auditService,
      numberingService,
      caseTypesService,
    );

    jest.spyOn(service, 'resolveScope').mockResolvedValue(OFFICER_SCOPE);
    jest
      .spyOn(service, 'getActiveDepartment')
      .mockImplementation(async (_manager: any, departmentId: number) => ({
        id: Number(departmentId),
        isActive: true,
      }));
    jest
      .spyOn(service, 'getActiveSection')
      .mockImplementation(async (_manager: any, sectionId: number) => ({
        id: Number(sectionId),
        department_id: 1,
        is_active: true,
      }));
    jest
      .spyOn(service, 'getActiveUser')
      .mockImplementation(async (_manager: any, userId: number) => ({
        id: Number(userId),
        role: { code: Number(userId) === 42 ? 'staff' : 'officer' },
        departmentId: 1,
        isActive: true,
      }));
    jest
      .spyOn(service, 'findActiveDepartmentAssignment')
      .mockImplementation(async (_manager: any, userId: number) => ({
        id: 1,
        user_id: userId,
        department_id: 1,
        end_date: null,
      }));
    jest
      .spyOn(service, 'findActiveSectionAssignment')
      .mockImplementation(async (_manager: any, userId: number) => ({
        id: 1,
        user_id: userId,
        section_id: 5,
        end_date: null,
      }));
    jest
      .spyOn(service, 'findActiveMapping')
      .mockImplementation(async (_manager: any, userId: number) => ({
        id: 1,
        user_id: userId,
        department_id: 1,
        end_date: null,
      }));
    jest
      .spyOn(service, 'loadCaseDetail')
      .mockImplementation(async (_manager: any, _scope: any, id: number) => ({
        id,
      }));
    jest.spyOn(service, 'getCaseForMutation').mockImplementation(async () => {
      existingCase = makeCase();
      return existingCase;
    });
    jest.spyOn(service, 'assertCaseWriteScope').mockImplementation(() => undefined);
    jest.spyOn(service, 'assertCaseMutable').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  function createdCase(): any {
    const call = manager.create.mock.calls.find(
      (entry: any[]) => entry[0] === Case,
    );
    return call ? call[1] : undefined;
  }

  function expectNoMutationOrHistory(): void {
    expect(writes).toHaveLength(0);
    expect(auditService.create).not.toHaveBeenCalled();
    expect(auditService.createCritical).not.toHaveBeenCalled();
  }

  it('does not write empty due-date history or audit when no due date is supplied', async () => {
    await service.create(
      { ...VALID_CREATE_INPUT, assigneeId: undefined },
      OFFICER_ACTOR,
    );

    expect(writes).not.toContain(CaseDueDateHistory);
    expect(
      auditService.createCritical.mock.calls.some(
        ([entry]) => entry.action === 'CASE_DUE_DATE_CHANGED',
      ),
    ).toBe(false);
  });

  it('lets Staff create a Case in their own Department and Section, assigned to themselves', async () => {
    jest.spyOn(service, 'resolveScope').mockResolvedValue(STAFF_SCOPE);

    await service.create(
      { ...VALID_CREATE_INPUT, departmentId: undefined, sectionId: undefined, assigneeId: undefined },
      STAFF_ACTOR,
    );

    expect(createdCase()).toMatchObject({
      department_id: 1,
      section_id: 5,
      assigned_to_id: 42,
      assigned_by_id: 42,
    });
    expect(writes).toContain(Case);
    expect(writes).toContain(CaseAssignmentHistory);
    expect(auditService.create).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CASE_CREATED' }),
      expect.anything(),
    );
  });

  it('rejects Staff Case creation targeting another Section without mutation', async () => {
    jest.spyOn(service, 'resolveScope').mockResolvedValue(STAFF_SCOPE);

    await expect(
      service.create(
        { ...VALID_CREATE_INPUT, departmentId: 1, sectionId: 6, assigneeId: undefined },
        STAFF_ACTOR,
      ),
    ).rejects.toThrow(/Staff may create Cases only in their assigned Section/i);

    expectNoMutationOrHistory();
  });

  it('lets an Officer create an unassigned Case in the authorized Section', async () => {
    const result = await service.create(
      { ...VALID_CREATE_INPUT, assigneeId: undefined },
      OFFICER_ACTOR,
    );

    expect(result).toEqual({ id: 101 });
    expect(caseTypesService.assertActiveForAssignment).toHaveBeenCalledWith(
      3,
      1,
      expect.anything(),
    );
    expect(createdCase()).toMatchObject({
      department_id: 1,
      section_id: 5,
      assigned_to_id: null,
    });
    expect(writes).not.toContain(CaseAssignmentHistory);
  });

  it('lets an Officer create a Case with an eligible active Staff Assignee', async () => {
    await service.create(VALID_CREATE_INPUT, OFFICER_ACTOR);

    expect(writes).toContain(Case);
    expect(writes).toContain(CaseAssignmentHistory);
    expect(auditService.create).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CASE_CREATED' }),
      expect.anything(),
    );
  });

  it('rejects an Officer Section mismatch without any write or history', async () => {
    await expect(
      service.create({ ...VALID_CREATE_INPUT, sectionId: 6 }, OFFICER_ACTOR),
    ).rejects.toThrow(/outside your authorized Section/i);

    expectNoMutationOrHistory();
  });

  it('requires an Officer to supply a Section and fails closed without one', async () => {
    await expect(
      service.create(
        { ...VALID_CREATE_INPUT, sectionId: undefined },
        OFFICER_ACTOR,
      ),
    ).rejects.toThrow(/Section is required for Officer/i);
    expectNoMutationOrHistory();

    jest
      .spyOn(service, 'resolveScope')
      .mockResolvedValue(OFFICER_WITHOUT_SECTION_SCOPE);
    await expect(
      service.create(VALID_CREATE_INPUT, OFFICER_ACTOR),
    ).rejects.toThrow(/no active Section assignment/i);
    expectNoMutationOrHistory();
  });

  it('lets an Assistant Secretary create within the mapped Department', async () => {
    jest
      .spyOn(service, 'resolveScope')
      .mockResolvedValue(ASSISTANT_SECRETARY_SCOPE);

    await service.create(VALID_CREATE_INPUT, ASSISTANT_SECRETARY_ACTOR);

    expect(writes).toContain(Case);
    expect(writes).toContain(CaseAssignmentHistory);
  });

  it('rejects an Assistant Secretary target outside the mapped Department', async () => {
    jest
      .spyOn(service, 'resolveScope')
      .mockResolvedValue(ASSISTANT_SECRETARY_SCOPE);

    await expect(
      service.create(
        { ...VALID_CREATE_INPUT, departmentId: 2 },
        ASSISTANT_SECRETARY_ACTOR,
      ),
    ).rejects.toThrow(/outside your active Assistant Secretary mapping/i);

    expectNoMutationOrHistory();
  });

  it('fails closed for an Assistant Secretary without an active mapping', async () => {
    jest
      .spyOn(service, 'resolveScope')
      .mockResolvedValue(ASSISTANT_SECRETARY_WITHOUT_MAPPING_SCOPE);

    await expect(
      service.create(VALID_CREATE_INPUT, ASSISTANT_SECRETARY_ACTOR),
    ).rejects.toThrow(/No active Assistant Secretary mapping/i);

    expectNoMutationOrHistory();
  });

  it('applies the same Staff/Department/Section checks when reassigning', async () => {
    const result = await service.assign(
      {
        caseId: 7,
        assigneeId: 42,
        departmentId: 1,
        sectionId: 5,
        reason: 'Reassign to active staff.',
      },
      OFFICER_ACTOR,
    );

    expect(result).toEqual({ id: 7 });
    expect(existingCase.assigned_to_id).toBe(42);
    expect(existingCase.section_id).toBe(5);
    expect(writes).toContain(Case);
    expect(writes).toContain(CaseAssignmentHistory);
    expect(auditService.create).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CASE_ASSIGNED' }),
      expect.anything(),
    );
  });

  it('rejects a non-Staff reassignment target without mutation or history', async () => {
    jest
      .spyOn(service, 'getActiveUser')
      .mockResolvedValue({ id: 42, role: { code: 'officer' }, departmentId: 1 });

    await expect(
      service.assign(
        {
          caseId: 7,
          assigneeId: 42,
          departmentId: 1,
          sectionId: 5,
          reason: 'Invalid staff target.',
        },
        OFFICER_ACTOR,
      ),
    ).rejects.toThrow(/Only active Staff members/i);

    expect(existingCase.assigned_to_id).toBeNull();
    expect(existingCase.section_id).toBeNull();
    expectNoMutationOrHistory();
  });

  it('rejects historical-only Section membership on reassignment', async () => {
    jest
      .spyOn(service, 'findActiveSectionAssignment')
      .mockResolvedValue(null);

    await expect(
      service.assign(
        {
          caseId: 7,
          assigneeId: 42,
          departmentId: 1,
          sectionId: 5,
          reason: 'Historical membership only.',
        },
        OFFICER_ACTOR,
      ),
    ).rejects.toThrow(/no active assignment to the target Section/i);

    expect(existingCase.assigned_to_id).toBeNull();
    expectNoMutationOrHistory();
  });

  it('rejects an Officer reassignment outside the authorized Section', async () => {
    await expect(
      service.assign(
        {
          caseId: 7,
          assigneeId: 42,
          departmentId: 1,
          sectionId: 6,
          reason: 'Cross-section reassignment.',
        },
        OFFICER_ACTOR,
      ),
    ).rejects.toThrow(/outside your authorized Section/i);

    expect(existingCase.assigned_to_id).toBeNull();
    expect(existingCase.section_id).toBeNull();
    expectNoMutationOrHistory();
  });

  it('rejects an inactive target Section before numbering or writes', async () => {
    jest.spyOn(service, 'getActiveSection').mockRejectedValue(
      new Error('Active Section not found.'),
    );

    await expect(
      service.create(VALID_CREATE_INPUT, OFFICER_ACTOR),
    ).rejects.toThrow(/Active Section not found/i);

    expect(createdCase()).toBeUndefined();
    expectNoMutationOrHistory();
  });

  it('rejects an inactive Assignee and a cross-Department Staff member', async () => {
    jest.spyOn(service, 'getActiveUser').mockRejectedValue(
      new Error('Active user not found.'),
    );
    await expect(service.create(VALID_CREATE_INPUT, OFFICER_ACTOR)).rejects.toThrow(
      /Active user not found/i,
    );

    jest.spyOn(service, 'getActiveUser').mockResolvedValue({
      id: 42,
      role: { code: 'staff' },
      departmentId: 2,
    });
    jest.spyOn(service, 'findActiveDepartmentAssignment').mockResolvedValue({
      id: 1,
      user_id: 42,
      department_id: 2,
      end_date: null,
    });
    await expect(service.create(VALID_CREATE_INPUT, OFFICER_ACTOR)).rejects.toThrow(
      /no active assignment to the target Department/i,
    );

    expectNoMutationOrHistory();
  });

  it('fails closed on ambiguous active assignment ledgers', async () => {
    jest
      .spyOn(service, 'findActiveSectionAssignment')
      .mockRejectedValue(
        new ConflictException('Multiple active Section assignments found.'),
      );
    await expect(service.create(VALID_CREATE_INPUT, OFFICER_ACTOR)).rejects.toThrow(
      ConflictException,
    );

    jest
      .spyOn(service, 'findActiveSectionAssignment')
      .mockResolvedValue({ id: 1, user_id: 42, section_id: 5, end_date: null });
    jest
      .spyOn(service, 'findActiveDepartmentAssignment')
      .mockRejectedValue(
        new ConflictException('Multiple active Department assignments found.'),
      );
    await expect(service.create(VALID_CREATE_INPUT, OFFICER_ACTOR)).rejects.toThrow(
      ConflictException,
    );

    expectNoMutationOrHistory();
  });

  it('rejects a Case Type that is inactive in the target Department', async () => {
    caseTypesService.assertActiveForAssignment.mockRejectedValue(
      new BadRequestException('Case Type is not active in this Department.'),
    );

    await expect(service.create(VALID_CREATE_INPUT, OFFICER_ACTOR)).rejects.toThrow(
      /not active in this Department/i,
    );

    expectNoMutationOrHistory();
  });
});
