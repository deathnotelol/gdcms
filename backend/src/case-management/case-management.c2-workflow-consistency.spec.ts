import { SecurityClassification } from '../security-classification.enum';

import { CaseManagementService } from './case-management.service';
import { toCaseFileResponse } from './case-management.mapper';
import {
  CaseFileStatus,
  CasePriority,
  CaseStatus,
} from './case-management.enums';
import {
  CASE_FILE_APPROVAL_STATUSES,
  CASE_FILE_METADATA_MUTABLE_STATUSES,
  CASE_FILE_TRANSITIONS,
} from './case-management.workflow-rules';
import { Case } from './case.entity/case.entity';
import { CaseFile } from './case-file.entity/case-file.entity';
import { CaseFileStatusHistory } from './case-file.entity/case-file-status-history.entity/case-file-status-history.entity';

const ALL_FILE_STATUSES = Object.values(CaseFileStatus);

/** Independent expectation matrix; do not derive it from the service table. */
const EXPECTED_TRANSITIONS: Record<CaseFileStatus, CaseFileStatus[]> = {
  [CaseFileStatus.ACTIVE]: [
    CaseFileStatus.ARCHIVED,
    CaseFileStatus.DRAFT,
    CaseFileStatus.IN_PROGRESS,
    CaseFileStatus.PENDING,
    CaseFileStatus.PENDING_EXTERNAL,
    CaseFileStatus.COMPLETED,
    CaseFileStatus.CLOSED,
  ],
  [CaseFileStatus.DRAFT]: [
    CaseFileStatus.IN_PROGRESS,
    CaseFileStatus.PENDING,
    CaseFileStatus.PENDING_EXTERNAL,
    CaseFileStatus.COMPLETED,
    CaseFileStatus.CLOSED,
    CaseFileStatus.ARCHIVED,
  ],
  [CaseFileStatus.IN_PROGRESS]: [
    CaseFileStatus.DRAFT,
    CaseFileStatus.PENDING,
    CaseFileStatus.PENDING_EXTERNAL,
    CaseFileStatus.COMPLETED,
    CaseFileStatus.CLOSED,
    CaseFileStatus.ARCHIVED,
  ],
  [CaseFileStatus.PENDING]: [
    CaseFileStatus.DRAFT,
    CaseFileStatus.IN_PROGRESS,
    CaseFileStatus.PENDING_EXTERNAL,
    CaseFileStatus.COMPLETED,
    CaseFileStatus.CLOSED,
    CaseFileStatus.ARCHIVED,
  ],
  [CaseFileStatus.PENDING_EXTERNAL]: [
    CaseFileStatus.DRAFT,
    CaseFileStatus.IN_PROGRESS,
    CaseFileStatus.PENDING,
    CaseFileStatus.COMPLETED,
    CaseFileStatus.CLOSED,
    CaseFileStatus.ARCHIVED,
  ],
  [CaseFileStatus.COMPLETED]: [
    CaseFileStatus.REOPENED,
    CaseFileStatus.CLOSED,
    CaseFileStatus.ARCHIVED,
  ],
  [CaseFileStatus.CLOSED]: [CaseFileStatus.REOPENED, CaseFileStatus.ARCHIVED],
  [CaseFileStatus.REOPENED]: [
    CaseFileStatus.DRAFT,
    CaseFileStatus.IN_PROGRESS,
    CaseFileStatus.PENDING,
    CaseFileStatus.PENDING_EXTERNAL,
    CaseFileStatus.COMPLETED,
    CaseFileStatus.CLOSED,
    CaseFileStatus.ARCHIVED,
  ],
  [CaseFileStatus.ARCHIVED]: [CaseFileStatus.ACTIVE, CaseFileStatus.REOPENED],
};

const EXPECTED_METADATA_MUTABLE: CaseFileStatus[] = [
  CaseFileStatus.ACTIVE,
  CaseFileStatus.DRAFT,
  CaseFileStatus.IN_PROGRESS,
  CaseFileStatus.PENDING,
  CaseFileStatus.PENDING_EXTERNAL,
  CaseFileStatus.REOPENED,
];

const OFFICER_ACTOR = {
  userId: 42,
  roleCode: 'officer',
  departmentId: 1,
};

const OFFICER_SCOPE = {
  user: { id: 42 },
  roleCode: 'officer',
  departmentId: 1,
  sectionId: null,
  unrestricted: false,
};

const STAFF_ACTOR = {
  userId: 42,
  roleCode: 'staff',
  departmentId: 1,
};

const STAFF_SCOPE = {
  user: { id: 42 },
  roleCode: 'staff',
  departmentId: 1,
  sectionId: null,
  unrestricted: false,
};

const OTHER_STAFF_ACTOR = {
  userId: 43,
  roleCode: 'staff',
  departmentId: 1,
};

const OTHER_STAFF_SCOPE = {
  user: { id: 43 },
  roleCode: 'staff',
  departmentId: 1,
  sectionId: null,
  unrestricted: false,
};

function makeCase(
  status: CaseStatus = CaseStatus.OPEN,
  overrides: Partial<Case> = {},
): Case {
  return {
    id: 7,
    case_number: 'GDCMS/2026/000001',
    numbering_year: 2026,
    sequence_no: 1,
    case_type_id: 1,
    classification: SecurityClassification.INTERNAL,
    title: 'C2 workflow case',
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
    closed_at: null,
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
    file_reference: 'GDCMS/2026/000001/01',
    sequence_no: 1,
    file_number: 'GDCMS/2026/000001/01',
    file_name: 'Evidence.pdf',
    description: null,
    status,
    due_date: null,
    due_date_notes: null,
    classification: SecurityClassification.INTERNAL,
    created_by: 42,
    updated_by: 42,
    archived_by: null,
    archived_at: null,
    ...overrides,
  } as CaseFile;
}

describe('Case Module C2 workflow consistency', () => {
  let service: CaseManagementService;
  let manager: any;
  let saved: Array<{ entity: any; value: any }>;
  let auditService: { create: jest.Mock; createCritical: jest.Mock };
  let numberingService: { nextCaseFileNumber: jest.Mock };
  let scope: any;
  let parentCase: Case;
  let caseFile: CaseFile;
  let lockCalls: string[];
  let unlockedParentReads: number;

  beforeEach(() => {
    saved = [];
    lockCalls = [];
    unlockedParentReads = 0;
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
      .mockImplementation(async (_manager: any, caseId: number) => {
        lockCalls.push(`parent:${caseId}`);
        return parentCase;
      });
    jest
      .spyOn(service as any, 'getCaseById')
      .mockImplementation(async () => {
        unlockedParentReads += 1;
        // Deliberately stale: mutation paths must use the locked loader.
        return makeCase(CaseStatus.OPEN);
      });
    jest
      .spyOn(service as any, 'getCaseFileForMutation')
      .mockImplementation(async (_manager: any, caseFileId: number) => {
        lockCalls.push(`caseFile:${caseFileId}`);
        return caseFile;
      });
    jest
      .spyOn(service as any, 'loadCaseFileDetail')
      .mockImplementation(async (_manager: any, _scope: any, id: number) => ({
        id,
      }));
  });

  function caseFileSaves(): Array<{ entity: any; value: any }> {
    return saved.filter((entry) => entry.entity === CaseFile);
  }

  it('exposes status-level workflow hints that match the backend rules', () => {
    for (const status of ALL_FILE_STATUSES) {
      const response = toCaseFileResponse(makeCaseFile(status), []);

      expect(response.workflow.allowed_status_transitions).toEqual(
        CASE_FILE_TRANSITIONS[status],
      );
      expect(response.workflow.metadata_editable).toBe(
        CASE_FILE_METADATA_MUTABLE_STATUSES.includes(status),
      );
    }
  });

  it('accepts every legal Case File transition and rejects every illegal target', async () => {
    for (const from of ALL_FILE_STATUSES) {
      for (const to of ALL_FILE_STATUSES) {
        if (from === to) {
          continue;
        }
        caseFile = makeCaseFile(from);
        saved.length = 0;

        if (EXPECTED_TRANSITIONS[from].includes(to)) {
          await expect(
            service.changeCaseFileStatus(
              { caseFileId: 12, status: to, reason: 'C2 transition check' },
              OFFICER_ACTOR,
            ),
          ).resolves.toBeDefined();
          expect(caseFile.status).toBe(to);
          expect(caseFileSaves()).toHaveLength(1);
        } else {
          await expect(
            service.changeCaseFileStatus(
              { caseFileId: 12, status: to, reason: 'C2 transition check' },
              OFFICER_ACTOR,
            ),
          ).rejects.toThrow(
            `Cannot change Case File status from ${from} to ${to}.`,
          );
          expect(caseFile.status).toBe(from);
          expect(caseFileSaves()).toHaveLength(0);
        }
      }
    }
  });

  it('lets Staff reach working-state targets from active and reopened files but not approval targets', async () => {
    scope = STAFF_SCOPE;
    const workingTargets: CaseFileStatus[] = [
      CaseFileStatus.DRAFT,
      CaseFileStatus.IN_PROGRESS,
      CaseFileStatus.PENDING,
      CaseFileStatus.PENDING_EXTERNAL,
    ];

    for (const from of [CaseFileStatus.ACTIVE, CaseFileStatus.REOPENED]) {
      for (const to of workingTargets) {
        caseFile = makeCaseFile(from);
        saved.length = 0;
        await expect(
          service.changeCaseFileStatus(
            { caseFileId: 12, status: to, reason: 'Staff working move' },
            STAFF_ACTOR,
          ),
        ).resolves.toBeDefined();
        expect(caseFile.status).toBe(to);
      }

      const legalApprovalTargets = CASE_FILE_APPROVAL_STATUSES.filter((target) =>
        EXPECTED_TRANSITIONS[from].includes(target),
      );
      for (const to of legalApprovalTargets) {
        caseFile = makeCaseFile(from);
        saved.length = 0;
        await expect(
          service.changeCaseFileStatus(
            { caseFileId: 12, status: to, reason: 'Staff approval move' },
            STAFF_ACTOR,
          ),
        ).rejects.toThrow(
          `Only an Officer or Assistant Secretary may move a Case File to ${to}.`,
        );
        expect(caseFile.status).toBe(from);
        expect(caseFileSaves()).toHaveLength(0);
      }
    }
  });

  it('allows Case File metadata edits only in the approved statuses', async () => {
    for (const status of ALL_FILE_STATUSES) {
      caseFile = makeCaseFile(status);
      saved.length = 0;

      if (EXPECTED_METADATA_MUTABLE.includes(status)) {
        await expect(
          service.updateCaseFile(
            { caseFileId: 12, fileName: `Revised ${status}.pdf` },
            OFFICER_ACTOR,
          ),
        ).resolves.toBeDefined();
        expect(caseFile.file_name).toBe(`Revised ${status}.pdf`);
        expect(caseFileSaves()).toHaveLength(1);
      } else {
        await expect(
          service.updateCaseFile(
            { caseFileId: 12, fileName: `Blocked ${status}.pdf` },
            OFFICER_ACTOR,
          ),
        ).rejects.toThrow(`A ${status} Case File cannot be updated.`);
        expect(caseFile.file_name).toBe('Evidence.pdf');
        expect(caseFileSaves()).toHaveLength(0);
      }
    }
  });

  it('enforces creator-or-manager metadata authorization', async () => {
    caseFile = makeCaseFile(CaseFileStatus.DRAFT, { created_by: 42 });
    await expect(
      service.updateCaseFile(
        { caseFileId: 12, fileName: 'Staff creator edit.pdf' },
        STAFF_ACTOR,
      ),
    ).resolves.toBeDefined();

    caseFile = makeCaseFile(CaseFileStatus.DRAFT, { created_by: 42 });
    parentCase = makeCase(CaseStatus.OPEN, { assigned_to_id: 43 });
    scope = OTHER_STAFF_SCOPE;
    await expect(
      service.updateCaseFile(
        { caseFileId: 12, fileName: 'Other staff edit.pdf' },
        OTHER_STAFF_ACTOR,
      ),
    ).rejects.toThrow('Only the creator or a Case Manager can update this Case File.');

    caseFile = makeCaseFile(CaseFileStatus.DRAFT, { created_by: 99 });
    scope = { ...OFFICER_SCOPE, roleCode: 'assistant_secretary' };
    await expect(
      service.updateCaseFile(
        { caseFileId: 12, fileName: 'Manager edit.pdf' },
        { ...OFFICER_ACTOR, roleCode: 'assistant_secretary' },
      ),
    ).resolves.toBeDefined();
  });

  it('blocks system and executive roles from direct Case File mutations', async () => {
    const message =
      'System and Executive roles cannot perform routine Case or Case File mutations.';

    for (const roleCode of ['system_administrator', 'executive_officer']) {
      scope = { ...OFFICER_SCOPE, roleCode };
      const actor = { ...OFFICER_ACTOR, roleCode };

      await expect(
        service.updateCaseFile(
          { caseFileId: 12, fileName: 'Blocked.pdf' },
          actor,
        ),
      ).rejects.toThrow(message);
      await expect(
        service.changeCaseFileStatus(
          {
            caseFileId: 12,
            status: CaseFileStatus.IN_PROGRESS,
            reason: 'Blocked attempt',
          },
          actor,
        ),
      ).rejects.toThrow(message);
    }

    expect(caseFileSaves()).toHaveLength(0);
  });

  it('re-locks the parent Case and uses the locked status for Case File mutations', async () => {
    parentCase = makeCase(CaseStatus.CANCELLED);
    scope = OFFICER_SCOPE;
    caseFile = makeCaseFile(CaseFileStatus.DRAFT);

    await expect(
      service.updateCaseFile(
        { caseFileId: 12, fileName: 'Race attempt.pdf' },
        OFFICER_ACTOR,
      ),
    ).rejects.toThrow('A cancelled Case cannot accept Case File changes.');
    expect(lockCalls).toEqual(['parent:7', 'caseFile:12']);
    expect(unlockedParentReads).toBe(0);
    expect(caseFileSaves()).toHaveLength(0);

    lockCalls.length = 0;
    caseFile = makeCaseFile(CaseFileStatus.DRAFT);
    await expect(
      service.changeCaseFileStatus(
        {
          caseFileId: 12,
          status: CaseFileStatus.IN_PROGRESS,
          reason: 'Race attempt',
        },
        OFFICER_ACTOR,
      ),
    ).rejects.toThrow('A cancelled Case cannot accept Case File changes.');
    expect(lockCalls).toEqual(['parent:7', 'caseFile:12']);
    expect(unlockedParentReads).toBe(0);
    expect(caseFileSaves()).toHaveLength(0);
    expect(caseFile.status).toBe(CaseFileStatus.DRAFT);
  });

  it('rejects a mutation when the locked Case File no longer belongs to the locked parent', async () => {
    parentCase = makeCase(CaseStatus.OPEN);
    caseFile = makeCaseFile(CaseFileStatus.DRAFT, { case_id: 8 });
    jest
      .spyOn(service as any, 'getCaseFileById')
      .mockResolvedValue(makeCaseFile(CaseFileStatus.DRAFT, { case_id: 7 }));

    await expect(
      service.updateCaseFile(
        { caseFileId: 12, fileName: 'Moved parent.pdf' },
        OFFICER_ACTOR,
      ),
    ).rejects.toThrow('The Case File parent changed during this mutation.');
    expect(lockCalls).toEqual(['parent:7', 'caseFile:12']);
    expect(caseFileSaves()).toHaveLength(0);
  });

  it('still permits Case File mutations under a locked Closed parent', async () => {
    parentCase = makeCase(CaseStatus.CLOSED);
    caseFile = makeCaseFile(CaseFileStatus.DRAFT);

    await service.updateCaseFile(
      { caseFileId: 12, fileName: 'Closed parent edit.pdf' },
      OFFICER_ACTOR,
    );
    expect(caseFile.file_name).toBe('Closed parent edit.pdf');

    await service.changeCaseFileStatus(
      {
        caseFileId: 12,
        status: CaseFileStatus.IN_PROGRESS,
        reason: 'Closed parent transition',
      },
      OFFICER_ACTOR,
    );
    expect(caseFile.status).toBe(CaseFileStatus.IN_PROGRESS);
    expect(unlockedParentReads).toBe(0);
    expect(lockCalls).toEqual([
      'parent:7',
      'caseFile:12',
      'parent:7',
      'caseFile:12',
    ]);
  });

  it('creates a Case File under the locked parent with an inherited or stricter classification', async () => {
    parentCase = makeCase(CaseStatus.OPEN, {
      classification: SecurityClassification.INTERNAL,
    });

    await service.createCaseFile(
      {
        caseId: 7,
        fileReference: 'LEGACY-IGNORED',
        fileName: ' Inherited.pdf ',
        classification: SecurityClassification.INTERNAL,
      },
      OFFICER_ACTOR,
    );

    const inherited = caseFileSaves()[0].value;
    expect(inherited.case_id).toBe(7);
    expect(inherited.file_name).toBe('Inherited.pdf');
    expect(inherited.file_reference).toBe('GDCMS/2026/000001/02');
    expect(inherited.file_number).toBe('GDCMS/2026/000001/02');
    expect(inherited.status).toBe(CaseFileStatus.DRAFT);
    expect(inherited.classification).toBe(SecurityClassification.INTERNAL);
    expect(lockCalls).toEqual(['parent:7']);

    saved.length = 0;
    await service.createCaseFile(
      {
        caseId: 7,
        fileName: 'Stricter.pdf',
        classification: SecurityClassification.CONFIDENTIAL,
      },
      OFFICER_ACTOR,
    );
    expect(caseFileSaves()[0].value.classification).toBe(
      SecurityClassification.CONFIDENTIAL,
    );
  });

  it('rejects a looser Case File classification on create and metadata update', async () => {
    parentCase = makeCase(CaseStatus.OPEN, {
      classification: SecurityClassification.SECRET,
    });

    await expect(
      service.createCaseFile(
        {
          caseId: 7,
          fileName: 'Looser.pdf',
          classification: SecurityClassification.INTERNAL,
        },
        OFFICER_ACTOR,
      ),
    ).rejects.toThrow(/equal to or stricter than the parent classification/i);
    expect(caseFileSaves()).toHaveLength(0);
    expect(auditService.create).not.toHaveBeenCalled();

    saved.length = 0;
    parentCase = makeCase(CaseStatus.OPEN, {
      classification: SecurityClassification.CONFIDENTIAL,
    });
    caseFile = makeCaseFile(CaseFileStatus.DRAFT, {
      classification: SecurityClassification.SECRET,
    });

    await expect(
      service.updateCaseFile(
        {
          caseFileId: 12,
          fileName: 'Looser edit.pdf',
          classification: SecurityClassification.INTERNAL,
        },
        OFFICER_ACTOR,
      ),
    ).rejects.toThrow(/equal to or stricter than the parent classification/i);
    expect(caseFile.file_name).toBe('Evidence.pdf');
    expect(caseFile.classification).toBe(SecurityClassification.SECRET);
    expect(caseFileSaves()).toHaveLength(0);
  });

  it('appends status history and audit values for a Case File transition', async () => {
    caseFile = makeCaseFile(CaseFileStatus.DRAFT);
    saved.length = 0;

    await service.changeCaseFileStatus(
      {
        caseFileId: 12,
        status: CaseFileStatus.IN_PROGRESS,
        reason: 'Module verification',
        notes: 'Reviewed.',
      },
      OFFICER_ACTOR,
    );

    const history = saved.find(
      (entry) => entry.entity === CaseFileStatusHistory,
    )?.value;
    expect(history).toMatchObject({
      case_file_id: 12,
      from_status: CaseFileStatus.DRAFT,
      to_status: CaseFileStatus.IN_PROGRESS,
      actor_id: 42,
      reason: 'Module verification',
      notes: 'Reviewed.',
    });

    const statusAudit = auditService.create.mock.calls
      .map(([entry]) => entry)
      .find((entry) => entry.action === 'CASE_FILE_STATUS_CHANGED');
    expect(statusAudit).toMatchObject({
      entity_type: 'case_file',
      entity_id: 12,
      old_values: { status: CaseFileStatus.DRAFT },
      new_values: { status: CaseFileStatus.IN_PROGRESS },
    });
  });

  it('maps only safe Case File response fields', () => {
    const value = makeCaseFile(CaseFileStatus.DRAFT) as any;
    value.storage_key = 'secret/key';
    value.sha256_checksum = 'deadbeef';
    value.password_hash = 'secret-hash';
    value.internal_flag = true;

    const response = toCaseFileResponse(value, []) as any;
    expect(response).not.toHaveProperty('storage_key');
    expect(response).not.toHaveProperty('sha256_checksum');
    expect(response).not.toHaveProperty('password_hash');
    expect(response).not.toHaveProperty('internal_flag');
    expect(response).toMatchObject({
      id: 12,
      case_id: 7,
      file_number: 'GDCMS/2026/000001/01',
      status: CaseFileStatus.DRAFT,
    });
  });
});
