import { SecurityClassification } from '../security-classification.enum';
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
const ASSISTANT_SECRETARY_MISMAPPED_SCOPE = {
  ...ASSISTANT_SECRETARY_SCOPE,
  departmentId: 2,
};

function makeCase(overrides: Partial<Case> = {}): Case {
  return {
    id: 7,
    case_number: 'GDCMS/2026/000001',
    numbering_year: 2026,
    sequence_no: 1,
    case_type_id: 1,
    classification: SecurityClassification.INTERNAL,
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
    classification: SecurityClassification.INTERNAL,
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

describe('Case management role and classification read authorization', () => {
  let service: any;
  let caseRepository: any;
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
    caseRepository = { manager };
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

  describe('Executive Officer', () => {
    it('resolves a null-Department Executive Officer as global read-only oversight', async () => {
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

    it('does not add Department or Section predicates to Case and Case File lists', async () => {
      const caseQuery = makeQueryBuilder();
      const fileQuery = makeQueryBuilder();

      await service.applyCaseScopeFilters(caseQuery, EXECUTIVE_SCOPE, {});
      await service.applyCaseFileScopeFilters(fileQuery, EXECUTIVE_SCOPE, {});

      expect(caseQuery.andWhere).not.toHaveBeenCalled();
      expect(fileQuery.andWhere).not.toHaveBeenCalled();
    });

    it('allows cross-department Top Secret Case and Case File history checks', async () => {
      const foreignCase = makeCase({
        department_id: 99,
        classification: SecurityClassification.TOP_SECRET,
      });
      const foreignFile = makeCaseFile({
        classification: SecurityClassification.TOP_SECRET,
      });
      jest.spyOn(service, 'getCaseById').mockResolvedValue(foreignCase);
      jest.spyOn(service, 'getCaseFileById').mockResolvedValue(foreignFile);

      await expect(
        service.assertCaseReadScope(manager, EXECUTIVE_SCOPE, 7),
      ).resolves.toBeUndefined();
      await expect(
        service.assertCaseFileReadScope(manager, EXECUTIVE_SCOPE, 12),
      ).resolves.toBeUndefined();
    });

    it('keeps routine mutations forbidden before any write or numbering', async () => {
      jest.spyOn(service, 'resolveScope').mockResolvedValue(EXECUTIVE_SCOPE);

      await expect(
        service.createCaseFile(
          { caseId: 7, fileName: 'New evidence.pdf' },
          EXECUTIVE_ACTOR,
        ),
      ).rejects.toThrow(
        /cannot perform routine Case or Case File mutations/i,
      );
      expect(numberingService.nextCaseFileNumber).not.toHaveBeenCalled();
      expect(saved).toHaveLength(0);
    });
  });

  describe('System Administrator', () => {
    it('excludes Top Secret Cases from list queries', async () => {
      const query = makeQueryBuilder();

      await service.applyCaseScopeFilters(query, ADMIN_SCOPE, {});

      expect(query.andWhere).toHaveBeenCalledWith(
        'caseRecord.classification <> :excludedCaseClassification',
        expect.objectContaining({
          excludedCaseClassification: SecurityClassification.TOP_SECRET,
        }),
      );
    });

    it('excludes Top Secret Case Files and Top Secret parent Cases from list queries', async () => {
      const query = makeQueryBuilder();

      await service.applyCaseFileScopeFilters(query, ADMIN_SCOPE, {});

      expect(query.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('file.classification <> :excludedFileClassification'),
        expect.objectContaining({
          excludedFileClassification: SecurityClassification.TOP_SECRET,
        }),
      );
      expect(query.andWhere).toHaveBeenCalledWith(
        expect.stringContaining(
          'fileCase.classification <> :excludedParentCaseClassification',
        ),
        expect.objectContaining({
          excludedParentCaseClassification: SecurityClassification.TOP_SECRET,
        }),
      );
    });

    it('denies direct Top Secret Case detail and history reads', async () => {
      jest
        .spyOn(service, 'getCaseById')
        .mockResolvedValue(
          makeCase({ classification: SecurityClassification.TOP_SECRET }),
        );

      await expect(
        service.assertCaseReadScope(manager, ADMIN_SCOPE, 7),
      ).rejects.toThrow(/top_secret Cases/i);
    });

    it('denies a Top Secret child Case File even when its parent is lower', async () => {
      jest
        .spyOn(service, 'getCaseById')
        .mockResolvedValue(
          makeCase({ classification: SecurityClassification.INTERNAL }),
        );
      jest
        .spyOn(service, 'getCaseFileById')
        .mockResolvedValue(
          makeCaseFile({ classification: SecurityClassification.TOP_SECRET }),
        );

      await expect(
        service.assertCaseFileReadScope(manager, ADMIN_SCOPE, 12),
      ).rejects.toThrow(/top_secret Case Files/i);
    });

    it('denies a lower child Case File when its parent Case is Top Secret', async () => {
      jest
        .spyOn(service, 'getCaseById')
        .mockResolvedValue(
          makeCase({ classification: SecurityClassification.TOP_SECRET }),
        );
      jest
        .spyOn(service, 'getCaseFileById')
        .mockResolvedValue(
          makeCaseFile({ classification: SecurityClassification.INTERNAL }),
        );

      await expect(
        service.assertCaseFileReadScope(manager, ADMIN_SCOPE, 12),
      ).rejects.toThrow(/top_secret Cases/i);
    });

    it('continues to return non-Top-Secret Case and Case File lists', async () => {
      jest.spyOn(service, 'resolveScope').mockResolvedValue(ADMIN_SCOPE);
      const caseQuery = makeQueryBuilder([makeCase()]);
      const fileQuery = makeQueryBuilder([makeCaseFile()]);
      jest.spyOn(service, 'buildCaseQuery').mockReturnValue(caseQuery);
      jest.spyOn(service, 'buildCaseFileQuery').mockReturnValue(fileQuery);

      const cases = await service.findAll(ADMIN_ACTOR, {});
      const files = await service.findFiles(ADMIN_ACTOR, {});

      expect(cases.data).toHaveLength(1);
      expect(files.data).toHaveLength(1);
      expect(caseQuery.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('classification <>'),
        expect.anything(),
      );
      expect(fileQuery.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('fileCase.classification <>'),
        expect.anything(),
      );
    });

    it('continues to return non-Top-Secret Case detail responses', async () => {
      jest.spyOn(service, 'resolveScope').mockResolvedValue(ADMIN_SCOPE);
      const query = makeQueryBuilder([makeCase()]);
      jest.spyOn(service, 'buildCaseQuery').mockReturnValue(query);

      const result = await service.findOne(ADMIN_ACTOR, 7);

      expect(result.id).toBe(7);
      expect(query.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('classification <>'),
        expect.anything(),
      );
    });
  });

  describe('Other roles', () => {
    it('keeps Officer Department and Section predicates unchanged', async () => {
      const query = makeQueryBuilder();

      await service.applyCaseScopeFilters(query, OFFICER_SCOPE, {});

      expect(query.andWhere).toHaveBeenCalledWith(
        'caseRecord.department_id = :scopeDepartmentId',
        expect.anything(),
      );
      expect(query.andWhere).toHaveBeenCalledWith(
        '(caseRecord.assigned_to_id = :scopeUserId OR caseRecord.section_id = :scopeSectionId)',
        expect.anything(),
      );
    });

    it('keeps Staff limited to assigned Cases', async () => {
      const query = makeQueryBuilder();

      await service.applyCaseScopeFilters(query, STAFF_SCOPE, {});

      expect(query.andWhere).toHaveBeenCalledWith(
        'caseRecord.assigned_to_id = :scopeUserId',
        expect.anything(),
      );
      expect(() =>
        service.assertCaseWriteScope(
          makeCase({ assigned_to_id: 999 }),
          STAFF_SCOPE,
        ),
      ).toThrow(/assigned to them/i);
    });

    it('applies a Case File classification filter alongside inherited parent scope', async () => {
      const query = makeQueryBuilder();

      await service.applyCaseFileScopeFilters(query, OFFICER_SCOPE, {
        classification: SecurityClassification.CONFIDENTIAL,
      });

      expect(query.andWhere).toHaveBeenCalledWith(
        'file.classification = :filterClassification',
        {
          filterClassification: SecurityClassification.CONFIDENTIAL,
        },
      );
      expect(query.andWhere).toHaveBeenCalledWith(
        'fileCase.department_id = :scopeDepartmentId',
        expect.anything(),
      );
      expect(query.andWhere).toHaveBeenCalledWith(
        '(fileCase.assigned_to_id = :scopeUserId OR fileCase.section_id = :scopeSectionId)',
        expect.anything(),
      );
    });

    it('keeps Assistant Secretary scoped to one Department without Section predicates', async () => {
      const query = makeQueryBuilder();

      await service.applyCaseScopeFilters(query, ASSISTANT_SECRETARY_SCOPE, {});

      expect(query.andWhere).toHaveBeenCalledWith(
        'caseRecord.department_id = :scopeDepartmentId',
        expect.anything(),
      );
      expect(query.andWhere).not.toHaveBeenCalledWith(
        '(caseRecord.assigned_to_id = :scopeUserId OR caseRecord.section_id = :scopeSectionId)',
        expect.anything(),
      );
    });

    it('does not let an Assistant Secretary view Top Secret Cases outside the mapped Department', async () => {
      jest
        .spyOn(service, 'getCaseById')
        .mockResolvedValue(
          makeCase({
            department_id: 2,
            classification: SecurityClassification.TOP_SECRET,
          }),
        );

      await expect(
        service.assertCaseReadScope(
          manager,
          ASSISTANT_SECRETARY_MISMAPPED_SCOPE,
          7,
        ),
      ).rejects.toThrow(/mapped Department/i);
    });

    it('lets an Assistant Secretary view Top Secret Cases in the mapped Department', async () => {
      jest
        .spyOn(service, 'getCaseById')
        .mockResolvedValue(
          makeCase({ classification: SecurityClassification.TOP_SECRET }),
        );

      await expect(
        service.assertCaseReadScope(
          manager,
          ASSISTANT_SECRETARY_SCOPE,
          7,
        ),
      ).resolves.toBeUndefined();
    });

    it('excludes Top Secret list rows when the mapped Department differs from scope', async () => {
      const cases = makeQueryBuilder();
      const files = makeQueryBuilder();

      await service.applyCaseScopeFilters(
        cases,
        ASSISTANT_SECRETARY_MISMAPPED_SCOPE,
        {},
      );
      await service.applyCaseFileScopeFilters(
        files,
        ASSISTANT_SECRETARY_MISMAPPED_SCOPE,
        {},
      );

      expect(cases.andWhere).toHaveBeenCalledWith(
        'caseRecord.classification <> :excludedCaseClassification',
        expect.objectContaining({
          excludedCaseClassification: SecurityClassification.TOP_SECRET,
        }),
      );
      expect(files.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('file.classification <> :excludedFileClassification'),
        expect.objectContaining({
          excludedFileClassification: SecurityClassification.TOP_SECRET,
        }),
      );
    });
  });

  describe('unassigned operational users', () => {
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
});
