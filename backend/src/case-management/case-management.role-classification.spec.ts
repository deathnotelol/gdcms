import {
  CaseFileStatus,
  CasePriority,
  CaseStatus,
} from './case-management.enums';
import { CaseManagementService } from './case-management.service';
import { Case } from './case.entity/case.entity';
import { CaseFile } from './case-file.entity/case-file.entity';

const ADMIN_ACTOR = {
  userId: 1,
  roleCode: 'system_administrator',
  departmentId: null,
};
const EXECUTIVE_ACTOR = {
  userId: 9,
  roleCode: 'executive_officer',
  departmentId: null,
};

const ADMIN_SCOPE = {
  user: { id: 1 },
  roleCode: 'system_administrator',
  departmentId: null,
  sectionId: null,
  unrestricted: true,
  executiveReadOversight: false,
  mappedDepartmentId: null,
};
const EXECUTIVE_SCOPE = {
  user: { id: 9 },
  roleCode: 'executive_officer',
  departmentId: null,
  sectionId: null,
  unrestricted: false,
  executiveReadOversight: true,
  mappedDepartmentId: null,
};
const OFFICER_SCOPE = {
  user: { id: 42 },
  roleCode: 'officer',
  departmentId: 1,
  sectionId: 5,
  unrestricted: false,
  executiveReadOversight: false,
  mappedDepartmentId: null,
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
  user: { id: 7 },
  roleCode: 'assistant_secretary',
  departmentId: 1,
  sectionId: null,
  unrestricted: false,
  executiveReadOversight: false,
  mappedDepartmentId: 1,
};

function makeCase(overrides: Partial<Case> = {}): Case {
  return {
    id: 7,
    case_number: 'GDCMS/2026/000001',
    numbering_year: 2026,
    sequence_no: 1,
    case_type_id: 1,
    title: 'Authorization fixture',
    description: null,
    status: CaseStatus.OPEN,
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
    closed_at: null,
    reopened_at: null,
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    updated_at: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  } as Case;
}

function makeCaseFile(overrides: Partial<CaseFile> = {}): CaseFile {
  return {
    id: 12,
    case_id: 7,
    file_reference: 'GDCMS/2026/000001/01',
    sequence_no: 1,
    file_number: 'GDCMS/2026/000001/01',
    file_name: 'Evidence.pdf',
    description: null,
    status: CaseFileStatus.DRAFT,
    due_date: null,
    due_date_notes: null,
    created_by: 42,
    updated_by: null,
    archived_by: null,
    archived_at: null,
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    updated_at: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  } as CaseFile;
}

function makeQueryBuilder(rows: any[] = []) {
  const qb: any = {};
  for (const method of [
    'andWhere',
    'leftJoin',
    'addSelect',
    'where',
    'orderBy',
    'addOrderBy',
    'skip',
    'take',
  ]) {
    qb[method] = jest.fn(() => qb);
  }
  qb.getOne = jest.fn().mockResolvedValue(rows[0] ?? null);
  qb.getMany = jest.fn().mockResolvedValue(rows);
  qb.getManyAndCount = jest.fn().mockResolvedValue([rows, rows.length]);
  return qb;
}

describe('Case and Case File container scope authorization', () => {
  let service: any;
  let manager: any;
  let numberingService: any;
  let saved: any[];

  beforeEach(() => {
    saved = [];
    manager = {
      create: jest.fn((_entity: any, values: any) => ({ ...values })),
      save: jest.fn(async (entity: any, value: any) => {
        saved.push({ entity, value });
        return value;
      }),
      getRepository: jest.fn(() => ({
        createQueryBuilder: () => makeQueryBuilder([]),
      })),
    };
    const caseRepository = { manager };
    numberingService = {
      nextCaseFileNumber: jest.fn().mockResolvedValue({
        file_number: 'GDCMS/2026/000001/02',
        sequence_no: 2,
      }),
    };
    const repositories: any[] = Array.from({ length: 10 }, () => ({}));
    repositories[0] = caseRepository;
    const dataSource = {
      transaction: (work: (entityManager: any) => Promise<any>) => work(manager),
    };
    const auditService = {
      create: jest.fn().mockResolvedValue(undefined),
      createCritical: jest.fn().mockResolvedValue(undefined),
    };

    service = new (CaseManagementService as any)(
      ...repositories,
      dataSource,
      auditService,
      numberingService,
      {},
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('resolves Executive Officer as global read-only oversight', async () => {
    jest.spyOn(service, 'getActiveUser').mockResolvedValue({
      id: 9,
      role: { code: 'executive_officer' },
      departmentId: null,
    });

    const scope = await service.resolveScope(EXECUTIVE_ACTOR, manager);
    expect(scope).toMatchObject({
      roleCode: 'executive_officer',
      departmentId: null,
      sectionId: null,
      unrestricted: false,
      executiveReadOversight: true,
    });
  });

  it('does not apply classification filters to Case or Case File container lists', async () => {
    for (const scope of [ADMIN_SCOPE, EXECUTIVE_SCOPE, ASSISTANT_SECRETARY_SCOPE]) {
      const caseQuery = makeQueryBuilder();
      const fileQuery = makeQueryBuilder();

      await service.applyCaseScopeFilters(caseQuery, scope, {});
      await service.applyCaseFileScopeFilters(fileQuery, scope, {});

      const allConditions = [
        ...caseQuery.andWhere.mock.calls,
        ...fileQuery.andWhere.mock.calls,
      ].map(([condition]) => String(condition));
      expect(allConditions.some((condition) => /classification/i.test(condition))).toBe(false);
    }
  });

  it('makes Case and Case File metadata visible across the same Department', async () => {
    const caseQuery = makeQueryBuilder();
    const fileQuery = makeQueryBuilder();

    await service.applyCaseScopeFilters(caseQuery, OFFICER_SCOPE, {});
    await service.applyCaseFileScopeFilters(fileQuery, OFFICER_SCOPE, {});

    expect(caseQuery.andWhere).toHaveBeenCalledWith(
      'caseRecord.department_id = :scopeDepartmentId',
      expect.anything(),
    );
    expect(fileQuery.andWhere).toHaveBeenCalledWith(
      'fileCase.department_id = :scopeDepartmentId',
      expect.anything(),
    );
    expect(caseQuery.andWhere).not.toHaveBeenCalledWith(
      expect.stringContaining('section_id'),
      expect.anything(),
    );
    expect(fileQuery.andWhere).not.toHaveBeenCalledWith(
      expect.stringContaining('section_id'),
      expect.anything(),
    );
  });

  it('does not restrict Department-wide Case and Case File metadata lists to Staff assignments', async () => {
    const caseQuery = makeQueryBuilder();
    const fileQuery = makeQueryBuilder();

    await service.applyCaseScopeFilters(caseQuery, STAFF_SCOPE, {});
    await service.applyCaseFileScopeFilters(fileQuery, STAFF_SCOPE, {});

    expect(caseQuery.andWhere).toHaveBeenCalledWith(
      'caseRecord.department_id = :scopeDepartmentId',
      expect.anything(),
    );
    expect(fileQuery.andWhere).toHaveBeenCalledWith(
      'fileCase.department_id = :scopeDepartmentId',
      expect.anything(),
    );
    expect(caseQuery.andWhere).not.toHaveBeenCalledWith(
      expect.stringContaining('assigned_to_id'),
      expect.anything(),
    );
    expect(fileQuery.andWhere).not.toHaveBeenCalledWith(
      expect.stringContaining('assigned_to_id'),
      expect.anything(),
    );
    expect(() =>
      service.assertCaseWriteScope(makeCase({ assigned_to_id: 999 }), STAFF_SCOPE),
    ).toThrow(/assigned to them/i);
  });

  it('keeps Assistant Secretary scoped to the mapped Department without Section predicates', async () => {
    const caseQuery = makeQueryBuilder();
    const fileQuery = makeQueryBuilder();

    await service.applyCaseScopeFilters(caseQuery, ASSISTANT_SECRETARY_SCOPE, {});
    await service.applyCaseFileScopeFilters(fileQuery, ASSISTANT_SECRETARY_SCOPE, {});

    expect(caseQuery.andWhere).toHaveBeenCalledWith(
      'caseRecord.department_id = :scopeDepartmentId',
      expect.anything(),
    );
    expect(fileQuery.andWhere).toHaveBeenCalledWith(
      'fileCase.department_id = :scopeDepartmentId',
      expect.anything(),
    );
    expect(caseQuery.andWhere).not.toHaveBeenCalledWith(
      expect.stringContaining('section_id'),
      expect.anything(),
    );
  });

  it('reads Case and Case File containers without inspecting a parent classification', async () => {
    const foreignCase = makeCase({ department_id: 99 });
    const foreignFile = makeCaseFile();
    jest.spyOn(service, 'getCaseById').mockResolvedValue(foreignCase);
    jest.spyOn(service, 'getCaseFileById').mockResolvedValue(foreignFile);

    await expect(
      service.assertCaseReadScope(manager, EXECUTIVE_SCOPE, 7),
    ).resolves.toBeUndefined();
    await expect(
      service.assertCaseFileReadScope(manager, EXECUTIVE_SCOPE, 12),
    ).resolves.toBeUndefined();

    await expect(
      service.assertCaseReadScope(manager, OFFICER_SCOPE, 7),
    ).rejects.toThrow(/outside your Department scope/i);
  });

  it('keeps routine mutations forbidden for Executive Officer before any write or numbering', async () => {
    jest.spyOn(service, 'resolveScope').mockResolvedValue(EXECUTIVE_SCOPE);

    await expect(
      service.createCaseFile(
        { caseId: 7, fileName: 'New evidence.pdf' },
        EXECUTIVE_ACTOR,
      ),
    ).rejects.toThrow(/cannot perform routine Case or Case File mutations/i);
    expect(numberingService.nextCaseFileNumber).not.toHaveBeenCalled();
    expect(saved).toHaveLength(0);
  });

  it('uses the Case File Responsible Section for writes, not the parent Case Section', () => {
    const parentCase = makeCase({ section_id: 99 });
    const ownedFile = makeCaseFile({ responsible_section_id: 5 });

    expect(() =>
      service.assertCaseDepartmentWriteScope(parentCase, OFFICER_SCOPE),
    ).not.toThrow();
    expect(() =>
      service.assertCaseFileWriteScope(parentCase, ownedFile, OFFICER_SCOPE),
    ).not.toThrow();
    expect(() =>
      service.assertCaseFileWriteScope(
        parentCase,
        makeCaseFile({ responsible_section_id: 99 }),
        OFFICER_SCOPE,
      ),
    ).toThrow(/Responsible Section scope/i);
    expect(() =>
      service.assertCaseFileWriteScope(parentCase, ownedFile, ASSISTANT_SECRETARY_SCOPE),
    ).not.toThrow();
  });

  it('allows only the current Section Officer to transfer a Case File within the same Department', () => {
    const file = makeCaseFile({ responsible_section_id: 5 });
    expect(() =>
      service.assertCaseFileTransferPermission(OFFICER_SCOPE, makeCase(), file),
    ).not.toThrow();

    expect(() =>
      service.assertCaseFileTransferPermission(STAFF_SCOPE, makeCase(), file),
    ).toThrow(/Only an Officer/i);

    expect(() =>
      service.assertCaseFileTransferPermission(
        { ...OFFICER_SCOPE, sectionId: 8 },
        makeCase(),
        file,
      ),
    ).toThrow(/current Responsible Section Officer/i);

    expect(() =>
      service.assertCaseFileTransferPermission(
        { ...OFFICER_SCOPE, departmentId: 99 },
        makeCase(),
        file,
      ),
    ).toThrow(/outside your Department scope/i);

    expect(() =>
      service.assertCaseFileTransferPermission(
        OFFICER_SCOPE,
        makeCase(),
        makeCaseFile({ responsible_section_id: null }),
      ),
    ).toThrow(/no current Responsible Section/i);
  });

  it('does not let an Officer use a Department assignment as Section-scoped access', async () => {
    jest.spyOn(service, 'getActiveUser').mockResolvedValue({
      id: 42,
      role: { code: 'officer' },
      departmentId: 1,
    });

    await expect(
      service.resolveScope({ userId: 42, roleCode: 'officer', departmentId: 1 }, manager),
    ).rejects.toThrow('no active Section assignment for case management');
  });

  it('does not let Staff use a Department assignment as Section-scoped access', async () => {
    jest.spyOn(service, 'getActiveUser').mockResolvedValue({
      id: 42,
      role: { code: 'staff' },
      departmentId: 1,
    });

    await expect(
      service.resolveScope({ userId: 42, roleCode: 'staff', departmentId: 1 }, manager),
    ).rejects.toThrow('no active Section assignment for case management');
  });
});
