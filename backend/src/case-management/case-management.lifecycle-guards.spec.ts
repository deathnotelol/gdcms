
import { CaseManagementService } from './case-management.service';
import {
  CaseFileStatus,
  CasePriority,
  CaseStatus,
} from './case-management.enums';
import { Case } from './case.entity/case.entity';
import { CaseFile } from './case-file.entity/case-file.entity';

const STAFF_ACTOR = {
  userId: 42,
  roleCode: 'staff',
  departmentId: 1,
};

const STAFF_SCOPE = {
  user: { id: 42 },
  roleCode: 'staff',
  departmentId: 1,
  sectionId: 5,
  unrestricted: false,
};

const OFFICER_ACTOR = {
  userId: 42,
  roleCode: 'officer',
  departmentId: 1,
};

const OFFICER_SCOPE = {
  user: { id: 42 },
  roleCode: 'officer',
  departmentId: 1,
  sectionId: 5,
  unrestricted: false,
};

function makeCase(
  status: CaseStatus = CaseStatus.CLOSED,
  overrides: Partial<Case> = {},
): Case {
  return {
    id: 7,
    case_number: 'GDCMS/2026/000001',
    numbering_year: 2026,
    sequence_no: 1,
    case_type_id: 1,
    title: 'Lifecycle guard case',
    description: null,
    status,
    priority: CasePriority.MEDIUM,
    department_id: 1,
    section_id: null,
    created_by: 42,
    assigned_to_id: 42,
    assigned_by_id: 42,
    assigned_at: new Date('2026-01-01T00:00:00.000Z'),
    opened_at: new Date('2026-01-01T00:00:00.000Z'),
    due_date: null,
    due_date_notes: null,
    closed_at: status === CaseStatus.CLOSED ? new Date() : null,
    reopened_at: null,
    ...overrides,
  } as Case;
}

function makeCaseFile(
  status: CaseFileStatus = CaseFileStatus.DRAFT,
  overrides: Partial<CaseFile> = {},
): CaseFile {
  return {
    id: 12,
    case_id: 7,
    responsible_section_id: 5,
    file_reference: 'GDCMS/2026/000001/01',
    sequence_no: 1,
    file_number: 'GDCMS/2026/000001/01',
    file_name: 'Evidence.pdf',
    description: null,
    status,
    due_date: null,
    due_date_notes: null,
    created_by: 42,
    updated_by: 42,
    archived_by: null,
    archived_at: null,
    ...overrides,
  } as CaseFile;
}

describe('Case/Case File lifecycle guards (BD-1 to BD-4)', () => {
  let service: CaseManagementService;
  let manager: any;
  let saved: Array<{ entity: any; value: any }>;
  let auditService: { create: jest.Mock; createCritical: jest.Mock };
  let numberingService: { nextCaseFileNumber: jest.Mock };
  let scope: any;
  let parentCase: Case;
  let caseFile: CaseFile;
  let assertCanManageCases: jest.SpyInstance;

  beforeEach(() => {
    saved = [];
    manager = {
      create: jest.fn((_entity: any, values: any) => ({ ...values })),
      save: jest.fn(async (entity: any, value: any) => {
        saved.push({ entity, value });
        return value;
      }),
    };
    auditService = {
      create: jest.fn().mockResolvedValue(undefined),
      createCritical: jest.fn().mockResolvedValue(undefined),
    };
    numberingService = {
      nextCaseFileNumber: jest.fn().mockResolvedValue({
        file_number: 'GDCMS/2026/000001/02',
        sequence_no: 2,
      }),
    };
    scope = OFFICER_SCOPE;
    parentCase = makeCase();
    caseFile = makeCaseFile();

    const repositoryMocks = Array.from({ length: 10 }, () => ({}) as any) as [
      any,
      any,
      any,
      any,
      any,
      any,
      any,
      any,
      any,
      any,
    ];
    const dataSource = {
      transaction: (work: (entityManager: any) => Promise<any>) =>
        work(manager),
    };

    service = new CaseManagementService(
      ...repositoryMocks,
      dataSource as any,
      auditService as any,
      numberingService as any,
      {} as any,
    );

    jest.spyOn(service as any, 'resolveScope').mockImplementation(async () => scope);
    jest
      .spyOn(service as any, 'getCaseFileById')
      .mockImplementation(async () => caseFile);
    jest
      .spyOn(service as any, 'getCaseForMutation')
      .mockImplementation(async () => parentCase);
    jest
      .spyOn(service as any, 'getCaseById')
      .mockImplementation(async () => parentCase);
    jest
      .spyOn(service as any, 'getCaseFileForMutation')
      .mockImplementation(async () => caseFile);
    jest
      .spyOn(service as any, 'loadCaseFileDetail')
      .mockImplementation(async (_manager: any, _scope: any, id: number) => ({
        id,
      }));
    jest
      .spyOn(service as any, 'loadCaseDetail')
      .mockImplementation(async (_manager: any, _scope: any, id: number) => ({
        id,
      }));
    assertCanManageCases = jest
      .spyOn(service as any, 'assertCanManageCases')
      .mockImplementation(() => undefined);
  });

  function auditActions(): string[] {
    return auditService.create.mock.calls.map((call) => call[0].action);
  }

  it('lets assigned Staff create a Case File under a Closed Case without Officer preapproval', async () => {
    scope = STAFF_SCOPE;
    parentCase = makeCase(CaseStatus.CLOSED);

    await service.createCaseFile(
      { caseId: 7, fileName: 'New evidence.pdf' },
      STAFF_ACTOR,
    );

    expect(numberingService.nextCaseFileNumber).toHaveBeenCalledWith(2026, 1);
    expect(manager.create).toHaveBeenCalledWith(
      CaseFile,
      expect.objectContaining({
        case_id: 7,
        file_number: 'GDCMS/2026/000001/02',
        status: CaseFileStatus.DRAFT,
        created_by: 42,
      }),
    );
    expect(saved.some((entry) => entry.entity === CaseFile)).toBe(true);
    expect(auditActions()).toContain('CASE_FILE_CREATED');
    expect(assertCanManageCases).not.toHaveBeenCalled();
  });

  it('rejects new Case Files under a Cancelled Case before any write or audit', async () => {
    scope = STAFF_SCOPE;
    parentCase = makeCase(CaseStatus.CANCELLED);

    await expect(
      service.createCaseFile(
        { caseId: 7, fileName: 'New evidence.pdf' },
        STAFF_ACTOR,
      ),
    ).rejects.toThrow('A cancelled Case cannot accept Case File changes.');

    expect(numberingService.nextCaseFileNumber).not.toHaveBeenCalled();
    expect(saved).toHaveLength(0);
    expect(auditService.create).not.toHaveBeenCalled();
    expect(auditService.createCritical).not.toHaveBeenCalled();
  });

  it('permits Case File metadata updates under a Closed Case with existing rules intact', async () => {
    parentCase = makeCase(CaseStatus.CLOSED);
    caseFile = makeCaseFile(CaseFileStatus.DRAFT);

    await service.updateCaseFile(
      { caseFileId: 12, fileName: 'Revised evidence.pdf' },
      OFFICER_ACTOR,
    );

    expect(caseFile.file_name).toBe('Revised evidence.pdf');
    expect(saved.some((entry) => entry.entity === CaseFile)).toBe(true);
    expect(auditActions()).toContain('CASE_FILE_UPDATED');
  });

  it('permits valid Case File status transitions under a Closed Case', async () => {
    parentCase = makeCase(CaseStatus.CLOSED);
    caseFile = makeCaseFile(CaseFileStatus.DRAFT);

    await service.changeCaseFileStatus(
      {
        caseFileId: 12,
        status: CaseFileStatus.IN_PROGRESS,
        reason: 'Work started',
      },
      OFFICER_ACTOR,
    );

    expect(caseFile.status).toBe(CaseFileStatus.IN_PROGRESS);
    expect(auditActions()).toContain('CASE_FILE_STATUS_CHANGED');
  });

  it('rejects Case File metadata updates under a Cancelled Case before any write or audit', async () => {
    parentCase = makeCase(CaseStatus.CANCELLED);

    await expect(
      service.updateCaseFile(
        { caseFileId: 12, fileName: 'Revised evidence.pdf' },
        OFFICER_ACTOR,
      ),
    ).rejects.toThrow('A cancelled Case cannot accept Case File changes.');

    expect(saved).toHaveLength(0);
    expect(auditService.create).not.toHaveBeenCalled();
    expect(auditService.createCritical).not.toHaveBeenCalled();
  });

  it('rejects Case File status changes under a Cancelled Case before any write or audit', async () => {
    parentCase = makeCase(CaseStatus.CANCELLED);

    await expect(
      service.changeCaseFileStatus(
        {
          caseFileId: 12,
          status: CaseFileStatus.IN_PROGRESS,
          reason: 'Attempted update',
        },
        OFFICER_ACTOR,
      ),
    ).rejects.toThrow('A cancelled Case cannot accept Case File changes.');

    expect(caseFile.status).toBe(CaseFileStatus.DRAFT);
    expect(saved).toHaveLength(0);
    expect(auditService.create).not.toHaveBeenCalled();
  });

  it.each(['system_administrator', 'executive_officer'])(
    'blocks %s from routine Case and Case File mutations',
    async (roleCode) => {
      scope = { ...OFFICER_SCOPE, roleCode };
      const actor = { ...OFFICER_ACTOR, roleCode };
      const message =
        'System and Executive roles cannot perform routine Case or Case File mutations.';

      await expect(
        service.createCaseFile(
          { caseId: 7, fileName: 'New evidence.pdf' },
          actor,
        ),
      ).rejects.toThrow(message);
      await expect(
        service.updateCaseFile(
          { caseFileId: 12, fileName: 'Revised evidence.pdf' },
          actor,
        ),
      ).rejects.toThrow(message);
      await expect(
        service.changeCaseFileStatus(
          {
            caseFileId: 12,
            status: CaseFileStatus.IN_PROGRESS,
            reason: 'Work started',
          },
          actor,
        ),
      ).rejects.toThrow(message);
      await expect(
        service.update(7, { title: 'Revised case' }, actor),
      ).rejects.toThrow(message);

      expect(saved).toHaveLength(0);
    },
  );

  it('rejects Staff outside Case assignment scope', async () => {
    scope = STAFF_SCOPE;
    parentCase = makeCase(CaseStatus.OPEN, { assigned_to_id: 99 });

    await expect(
      service.createCaseFile(
        { caseId: 7, fileName: 'New evidence.pdf' },
        STAFF_ACTOR,
      ),
    ).rejects.toThrow('Staff may access only Cases assigned to them.');
    await expect(
      service.updateCaseFile(
        { caseFileId: 12, fileName: 'Revised evidence.pdf' },
        STAFF_ACTOR,
      ),
    ).rejects.toThrow('Staff may access only Cases assigned to them.');
    await expect(
      service.changeCaseFileStatus(
        {
          caseFileId: 12,
          status: CaseFileStatus.IN_PROGRESS,
          reason: 'Work started',
        },
        STAFF_ACTOR,
      ),
    ).rejects.toThrow('Staff may access only Cases assigned to them.');

    expect(saved).toHaveLength(0);
  });

  it('allows Staff to update a Case assigned to them', async () => {
    scope = STAFF_SCOPE;
    parentCase = makeCase(CaseStatus.OPEN, { assigned_to_id: 42 });

    await service.update(7, { title: 'Staff revised case' }, STAFF_ACTOR);

    expect(parentCase.title).toBe('Staff revised case');
    expect(saved.some((entry) => entry.entity === Case)).toBe(true);
    expect(auditActions()).toContain('CASE_UPDATED');
  });

  it('rejects Staff updates to a Case not assigned to them without writing or auditing', async () => {
    scope = STAFF_SCOPE;
    parentCase = makeCase(CaseStatus.OPEN, { assigned_to_id: 99 });

    await expect(
      service.update(7, { title: 'Unauthorized revision' }, STAFF_ACTOR),
    ).rejects.toThrow('Staff may access only Cases assigned to them.');

    expect(parentCase.title).toBe('Lifecycle guard case');
    expect(saved).toHaveLength(0);
    expect(auditService.create).not.toHaveBeenCalled();
    expect(auditService.createCritical).not.toHaveBeenCalled();
  });

  it('requires a reason when an Officer cancels a Case and records the cancellation', async () => {
    parentCase = makeCase(CaseStatus.OPEN);

    await expect(
      service.changeStatus(
        { caseId: 7, status: CaseStatus.CANCELLED, reason: '   ' },
        OFFICER_ACTOR,
      ),
    ).rejects.toThrow('A status change reason is required.');

    expect(saved).toHaveLength(0);
    expect(auditService.create).not.toHaveBeenCalled();

    await service.changeStatus(
      { caseId: 7, status: CaseStatus.CANCELLED, reason: 'Duplicate case record' },
      OFFICER_ACTOR,
    );

    expect(parentCase.status).toBe(CaseStatus.CANCELLED);
    expect(saved.some((entry) => entry.entity === Case)).toBe(true);
    expect(auditActions()).toContain('CASE_STATUS_CHANGED');
  });

  it.each([CaseStatus.CLOSED, CaseStatus.CANCELLED])(
    'keeps %s Case-record update, assign, and unassign rejected',
    async (status) => {
      parentCase = makeCase(status);

      await expect(
        service.update(7, { title: 'Revised case' }, OFFICER_ACTOR),
      ).rejects.toThrow(`A ${status} Case cannot be modified.`);
      await expect(
        service.assign(
          { caseId: 7, assigneeId: 43, reason: 'Reassign' },
          OFFICER_ACTOR,
        ),
      ).rejects.toThrow(`A ${status} Case cannot be modified.`);
      await expect(
        service.unassign({ caseId: 7, reason: 'Unassign' }, OFFICER_ACTOR),
      ).rejects.toThrow(`A ${status} Case cannot be modified.`);

      expect(saved).toHaveLength(0);
    },
  );

  it('keeps Closed to Reopened as the only Closed Case transition', async () => {
    parentCase = makeCase(CaseStatus.CLOSED);

    await service.changeStatus(
      { caseId: 7, status: CaseStatus.REOPENED, reason: 'Reopen case' },
      OFFICER_ACTOR,
    );

    expect(parentCase.status).toBe(CaseStatus.REOPENED);
    expect(saved.some((entry) => entry.entity === Case)).toBe(true);
    expect(auditActions()).toContain('CASE_STATUS_CHANGED');
  });

  it('keeps Cancelled Cases terminal with no outgoing status transitions', async () => {
    parentCase = makeCase(CaseStatus.CANCELLED);
    const targets = [
      CaseStatus.OPEN,
      CaseStatus.IN_PROGRESS,
      CaseStatus.ON_HOLD,
      CaseStatus.CLOSED,
      CaseStatus.REOPENED,
    ];

    for (const target of targets) {
      await expect(
        service.changeStatus(
          { caseId: 7, status: target, reason: 'Attempted reopen' },
          OFFICER_ACTOR,
        ),
      ).rejects.toThrow(`Cannot change Case status from cancelled to ${target}.`);
    }

    expect(parentCase.status).toBe(CaseStatus.CANCELLED);
    expect(saved).toHaveLength(0);
    expect(auditService.create).not.toHaveBeenCalled();
  });
});
