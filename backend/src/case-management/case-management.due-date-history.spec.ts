import { SecurityClassification } from '../security-classification.enum';

import { CaseManagementService } from './case-management.service';
import {
  CaseFileStatus,
  CasePriority,
  CaseStatus,
} from './case-management.enums';
import { Case } from './case.entity/case.entity';
import { CaseDueDateHistory } from './case.entity/case-due-date-history.entity/case-due-date-history.entity';
import { CaseFile } from './case-file.entity/case-file.entity';
import { CaseFileDueDateHistory } from './case-file.entity/case-file-due-date-history.entity/case-file-due-date-history.entity';

const ACTOR = {
  userId: 42,
  roleCode: 'officer',
  departmentId: 1,
};

const SCOPE = {
  user: { id: 42 },
  roleCode: 'officer',
  departmentId: 1,
  sectionId: null,
  unrestricted: false,
};

function makeCase(): Case {
  return {
    id: 7,
    case_number: 'GDCMS/2026/000001',
    numbering_year: 2026,
    sequence_no: 1,
    case_type_id: 1,
    classification: SecurityClassification.INTERNAL,
    title: 'Due date history case',
    description: null,
    status: CaseStatus.OPEN,
    priority: CasePriority.MEDIUM,
    department_id: 1,
    section_id: null,
    created_by: 42,
    assigned_to_id: null,
    assigned_by_id: null,
    assigned_at: null,
    opened_at: new Date('2026-01-01T00:00:00.000Z'),
    due_date: new Date('2026-01-10T00:00:00.000Z'),
    due_date_notes: 'original case note',
    closed_at: null,
    reopened_at: null,
  } as Case;
}

function makeCaseFile(): CaseFile {
  return {
    id: 12,
    case_id: 7,
    file_reference: 'GDCMS/2026/000001/01',
    sequence_no: 1,
    file_number: 'GDCMS/2026/000001/01',
    file_name: 'Evidence.pdf',
    description: null,
    status: CaseFileStatus.DRAFT,
    due_date: new Date('2026-01-15T00:00:00.000Z'),
    due_date_notes: 'original file note',
    classification: SecurityClassification.INTERNAL,
    created_by: 42,
    updated_by: 42,
    archived_by: null,
    archived_at: null,
  } as CaseFile;
}

describe('Case/Case File due-date history (F15)', () => {
  let service: CaseManagementService;
  let manager: any;
  let historyRows: any[];
  let auditService: { create: jest.Mock; createCritical: jest.Mock };

  beforeEach(() => {
    historyRows = [];
    manager = {
      create: jest.fn((_entity: any, values: any) => ({ ...values })),
      save: jest.fn(async (entity: any, value: any) => {
        if (
          entity === CaseDueDateHistory ||
          entity === CaseFileDueDateHistory
        ) {
          historyRows.push({ entity, ...value });
        }
        return value;
      }),
    };
    auditService = {
      create: jest.fn().mockResolvedValue(undefined),
      createCritical: jest.fn().mockResolvedValue(undefined),
    };
    // The service has ten injected repositories before DataSource/services.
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
      {} as any,
      {} as any,
    );

    jest.spyOn(service as any, 'resolveScope').mockResolvedValue(SCOPE);
    // This suite verifies due-date history, not assignment-scope resolution.
    jest
      .spyOn(service as any, 'assertCaseWriteScope')
      .mockImplementation(() => undefined);
  });

  function criticalActions(): string[] {
    return auditService.createCritical.mock.calls.map((call) => call[0].action);
  }

  describe('Case updates', () => {
    let caseRecord: Case;

    beforeEach(() => {
      caseRecord = makeCase();
      jest
        .spyOn(service as any, 'getCaseForMutation')
        .mockImplementation(async () => caseRecord);
      jest
        .spyOn(service as any, 'loadCaseDetail')
        .mockImplementation(async () => ({ id: caseRecord.id }));
    });

    it('appends history for a notes-only change and mirrors the parent note', async () => {
      await service.update(7, { dueDateNotes: 'revised case note' }, ACTOR);

      expect(historyRows).toHaveLength(1);
      expect(historyRows[0].entity).toBe(CaseDueDateHistory);
      expect(historyRows[0].notes).toBe('revised case note');
      expect(caseRecord.due_date_notes).toBe(historyRows[0].notes);
      expect(historyRows[0].old_due_date.getTime()).toBe(
        new Date('2026-01-10T00:00:00.000Z').getTime(),
      );
      expect(historyRows[0].new_due_date.getTime()).toBe(
        new Date('2026-01-10T00:00:00.000Z').getTime(),
      );
      expect(historyRows[0].reason).toBe('Case due date updated.');
      expect(criticalActions()).not.toContain('CASE_DUE_DATE_CHANGED');
    });

    it('appends history for a date-only change using the unchanged parent note', async () => {
      await service.update(7, { dueDate: '2026-02-01T00:00:00.000Z' }, ACTOR);

      expect(historyRows).toHaveLength(1);
      expect(historyRows[0].old_due_date.getTime()).toBe(
        new Date('2026-01-10T00:00:00.000Z').getTime(),
      );
      expect(historyRows[0].new_due_date.getTime()).toBe(
        new Date('2026-02-01T00:00:00.000Z').getTime(),
      );
      expect(historyRows[0].notes).toBe('original case note');
      expect(caseRecord.due_date_notes).toBe(historyRows[0].notes);
      expect(criticalActions()).toContain('CASE_DUE_DATE_CHANGED');
    });

    it('appends one history row for a combined date and notes change', async () => {
      await service.update(
        7,
        {
          dueDate: '2026-03-02T00:00:00.000Z',
          dueDateNotes: 'combined update note',
        },
        ACTOR,
      );

      expect(historyRows).toHaveLength(1);
      expect(historyRows[0].new_due_date.getTime()).toBe(
        new Date('2026-03-02T00:00:00.000Z').getTime(),
      );
      expect(historyRows[0].notes).toBe('combined update note');
      expect(caseRecord.due_date_notes).toBe(historyRows[0].notes);
      expect(
        criticalActions().filter(
          (action) => action === 'CASE_DUE_DATE_CHANGED',
        ),
      ).toHaveLength(1);
    });

    it('appends a new row without overwriting existing history', async () => {
      const existing = {
        entity: CaseDueDateHistory,
        case_id: 7,
        old_due_date: null,
        new_due_date: new Date('2026-01-01T00:00:00.000Z'),
        changed_by: 42,
        reason: 'Case created.',
        notes: 'initial note',
      };
      historyRows.push(existing);

      await service.update(7, { dueDateNotes: 'next note' }, ACTOR);

      expect(historyRows).toHaveLength(2);
      expect(historyRows[0]).toEqual(existing);
      expect(historyRows[1].notes).toBe('next note');
      expect(manager.create).toHaveBeenCalledTimes(1);
    });

    it('appends nothing when neither the date nor the notes change', async () => {
      await service.update(
        7,
        {
          dueDate: '2026-01-10T00:00:00.000Z',
          dueDateNotes: 'original case note',
        },
        ACTOR,
      );

      expect(historyRows).toHaveLength(0);
      expect(criticalActions()).not.toContain('CASE_DUE_DATE_CHANGED');
      expect(auditService.create).toHaveBeenCalled();
    });

    it('clears the due date and its current note while preserving history', async () => {
      await service.update(7, { dueDate: null }, ACTOR);

      expect(caseRecord.due_date).toBeNull();
      expect(caseRecord.due_date_notes).toBeNull();
      expect(historyRows).toHaveLength(1);
      expect(historyRows[0].old_due_date.getTime()).toBe(
        new Date('2026-01-10T00:00:00.000Z').getTime(),
      );
      expect(historyRows[0].new_due_date).toBeNull();
      expect(historyRows[0].notes).toBeNull();
      expect(criticalActions()).toContain('CASE_DUE_DATE_CHANGED');
    });
  });

  describe('Case File creation', () => {
    let parentCase: Case;

    beforeEach(() => {
      parentCase = makeCase();
      jest
        .spyOn(service as any, 'getCaseForMutation')
        .mockResolvedValue(parentCase);
      jest
        .spyOn(service as any, 'loadCaseFileDetail')
        .mockResolvedValue({ id: 99 });
      (service as any).numberingService.nextCaseFileNumber = jest
        .fn()
        .mockResolvedValue({
          file_number: 'GDCMS/2026/000001/01',
          sequence_no: 1,
        });
    });

    it('does not create due-date history or audit when no due date is supplied', async () => {
      await service.createCaseFile(
        { caseId: 7, fileName: 'No due date file' },
        ACTOR,
      );

      expect(historyRows).toHaveLength(0);
      expect(criticalActions()).not.toContain('CASE_FILE_DUE_DATE_CHANGED');
      expect(auditService.create).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'CASE_FILE_CREATED' }),
        manager,
      );
    });

    it('records the initial due date and note when a due date is supplied', async () => {
      await service.createCaseFile(
        {
          caseId: 7,
          fileName: 'Due date file',
          dueDate: '2026-02-15T00:00:00.000Z',
          dueDateNotes: 'Initial file deadline',
        },
        ACTOR,
      );

      expect(historyRows).toHaveLength(1);
      expect(historyRows[0].entity).toBe(CaseFileDueDateHistory);
      expect(historyRows[0].new_due_date.getTime()).toBe(
        new Date('2026-02-15T00:00:00.000Z').getTime(),
      );
      expect(historyRows[0].notes).toBe('Initial file deadline');
      expect(criticalActions()).toContain('CASE_FILE_DUE_DATE_CHANGED');
    });
  });

  describe('Case File updates', () => {
    let caseFile: CaseFile;
    let parentCase: Case;

    beforeEach(() => {
      caseFile = makeCaseFile();
      parentCase = makeCase();
      jest
        .spyOn(service as any, 'getCaseFileById')
        .mockImplementation(async () => caseFile);
      jest
        .spyOn(service as any, 'getCaseFileForMutation')
        .mockImplementation(async () => caseFile);
      jest
        .spyOn(service as any, 'getCaseForMutation')
        .mockImplementation(async () => parentCase);
      jest
        .spyOn(service as any, 'loadCaseFileDetail')
        .mockImplementation(async () => ({ id: caseFile.id }));
    });

    it('appends history for a notes-only change and mirrors the parent note', async () => {
      await service.updateCaseFile(
        { caseFileId: 12, dueDateNotes: 'revised file note' },
        ACTOR,
      );

      expect(historyRows).toHaveLength(1);
      expect(historyRows[0].entity).toBe(CaseFileDueDateHistory);
      expect(historyRows[0].notes).toBe('revised file note');
      expect(caseFile.due_date_notes).toBe(historyRows[0].notes);
      expect(historyRows[0].reason).toBe('Case File due date updated.');
      expect(criticalActions()).not.toContain('CASE_FILE_DUE_DATE_CHANGED');
    });

    it('appends history for a date-only change using the unchanged parent note', async () => {
      await service.updateCaseFile(
        { caseFileId: 12, dueDate: '2026-02-20T00:00:00.000Z' },
        ACTOR,
      );

      expect(historyRows).toHaveLength(1);
      expect(historyRows[0].old_due_date.getTime()).toBe(
        new Date('2026-01-15T00:00:00.000Z').getTime(),
      );
      expect(historyRows[0].new_due_date.getTime()).toBe(
        new Date('2026-02-20T00:00:00.000Z').getTime(),
      );
      expect(historyRows[0].notes).toBe('original file note');
      expect(caseFile.due_date_notes).toBe(historyRows[0].notes);
      expect(criticalActions()).toContain('CASE_FILE_DUE_DATE_CHANGED');
    });

    it('appends one history row for a combined date and notes change', async () => {
      await service.updateCaseFile(
        {
          caseFileId: 12,
          dueDate: '2026-03-20T00:00:00.000Z',
          dueDateNotes: 'combined file note',
        },
        ACTOR,
      );

      expect(historyRows).toHaveLength(1);
      expect(historyRows[0].new_due_date.getTime()).toBe(
        new Date('2026-03-20T00:00:00.000Z').getTime(),
      );
      expect(historyRows[0].notes).toBe('combined file note');
      expect(caseFile.due_date_notes).toBe(historyRows[0].notes);
      expect(
        criticalActions().filter(
          (action) => action === 'CASE_FILE_DUE_DATE_CHANGED',
        ),
      ).toHaveLength(1);
    });

    it('appends nothing when neither the date nor the notes change', async () => {
      await service.updateCaseFile(
        {
          caseFileId: 12,
          dueDate: '2026-01-15T00:00:00.000Z',
          dueDateNotes: 'original file note',
        },
        ACTOR,
      );

      expect(historyRows).toHaveLength(0);
      expect(criticalActions()).not.toContain('CASE_FILE_DUE_DATE_CHANGED');
      expect(auditService.create).toHaveBeenCalled();
    });

    it('clears the due date and its current note while preserving history', async () => {
      await service.updateCaseFile({ caseFileId: 12, dueDate: null }, ACTOR);

      expect(caseFile.due_date).toBeNull();
      expect(caseFile.due_date_notes).toBeNull();
      expect(historyRows).toHaveLength(1);
      expect(historyRows[0].old_due_date.getTime()).toBe(
        new Date('2026-01-15T00:00:00.000Z').getTime(),
      );
      expect(historyRows[0].new_due_date).toBeNull();
      expect(historyRows[0].notes).toBeNull();
      expect(criticalActions()).toContain('CASE_FILE_DUE_DATE_CHANGED');
    });
  });
});
