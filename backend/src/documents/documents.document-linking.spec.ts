import { ForbiddenException, NotFoundException } from '@nestjs/common';

import { CaseStatus } from '../case-management/case-management.enums';
import { SecurityClassification } from '../security-classification.enum';
import { DocumentAccessService } from '../document-access/document-access.service';

import { DocumentsService } from './documents.service';

function makeAccess() {
  const repositories = Array.from({ length: 8 }, () => ({}));
  return new DocumentAccessService(
    ...(repositories as [any, any, any, any, any, any, any, any]),
    {} as any,
  );
}

function makeCase(status: CaseStatus, overrides: Record<string, any> = {}) {
  return {
    id: 30,
    department_id: 1,
    section_id: 2,
    assigned_to_id: 7,
    created_by: 7,
    status,
    ...overrides,
  };
}

function makeCaseFile(parentCase: Record<string, any>) {
  return {
    id: 40,
    case_id: parentCase.id,
    department_id: parentCase.department_id,
    section_id: parentCase.section_id,
    responsible_section_id: parentCase.section_id,
    assigned_to_id: parentCase.assigned_to_id,
    created_by: parentCase.created_by,
  };
}

function makeScope(overrides: Record<string, any> = {}): any {
  return {
    user: { id: 7 },
    roleCode: 'officer',
    departmentId: 1,
    mappedDepartmentId: null,
    sectionId: 2,
    unrestricted: false,
    topSecretCrossDepartment: false,
    ...overrides,
  };
}

function makeDocumentsService(access: any): DocumentsService {
  return new DocumentsService(
    {} as any,
    {} as any,
    {} as any,
    access,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
  );
}

describe('BD-5 document linking Case status policy', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('allows Active, Closed, and Reopened Cases in the linking-specific loader', async () => {
    const access = makeAccess();
    const caseRepository = {
      findOne: jest.fn(async () => makeCase(CaseStatus.CLOSED)),
    };
    const manager: any = {
      getRepository: jest.fn(() => caseRepository),
    };

    for (const status of [
      CaseStatus.OPEN,
      CaseStatus.IN_PROGRESS,
      CaseStatus.ON_HOLD,
      CaseStatus.REOPENED,
      CaseStatus.CLOSED,
    ]) {
      caseRepository.findOne.mockResolvedValueOnce(makeCase(status));
      await expect(
        access.getCaseForDocumentLinking(manager, 30),
      ).resolves.toMatchObject({ id: 30, status });
    }
  });

  it('rejects Cancelled Cases in the linking-specific loader', async () => {
    const access = makeAccess();
    const manager: any = {
      getRepository: jest.fn(() => ({
        findOne: jest.fn(async () => makeCase(CaseStatus.CANCELLED)),
      })),
    };

    await expect(
      access.getCaseForDocumentLinking(manager, 30),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('keeps the default routing policy Active-only', async () => {
    const access = makeAccess();
    const closedCase = makeCase(CaseStatus.CLOSED);
    jest
      .spyOn(access, 'getActiveCase')
      .mockRejectedValue(new NotFoundException('Active Case not found.'));
    jest
      .spyOn(access, 'getCaseForDocumentLinking')
      .mockResolvedValue(closedCase as any);
    jest
      .spyOn(access, 'getActiveDepartment')
      .mockResolvedValue({ id: 1 } as any);
    jest
      .spyOn(access, 'getActiveSection')
      .mockResolvedValue({ id: 2, department_id: 1 } as any);

    await expect(
      access.validateRoutingTarget({} as any, {
        departmentId: 1,
        sectionId: 2,
        caseId: 30,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(access.getActiveCase).toHaveBeenCalled();
    expect(access.getCaseForDocumentLinking).not.toHaveBeenCalled();
  });

  it('uses the linking policy for document routing validation', async () => {
    const access = makeAccess();
    jest
      .spyOn(access, 'getCaseForDocumentLinking')
      .mockResolvedValue(makeCase(CaseStatus.CLOSED) as any);
    jest
      .spyOn(access, 'getActiveDepartment')
      .mockResolvedValue({ id: 1 } as any);
    jest
      .spyOn(access, 'getActiveSection')
      .mockResolvedValue({ id: 2, department_id: 1 } as any);

    const target = await access.validateRoutingTarget(
      {} as any,
      { departmentId: 1, sectionId: 2, caseId: 30 },
      { casePolicy: 'document-linking' },
    );

    expect(target).toMatchObject({ departmentId: 1, sectionId: 2 });
    expect(access.getCaseForDocumentLinking).toHaveBeenCalled();
  });

  it('resolves a Closed parent through the document-specific validator', async () => {
    const access: any = {
      getCaseFileForDocumentLinking: jest.fn(),
      getCaseForDocumentLinking: jest.fn(),
      getActiveCase: jest.fn(),
      assertReadScope: jest.fn(),
      isDepartmentInScope: jest.fn(() => true),
      getActiveSection: jest.fn(async () => ({ id: 2, department_id: 1 })),
      validateRoutingTarget: jest.fn(async () => ({
        departmentId: 1,
        sectionId: 2,
        caseId: 30,
        assigneeId: null,
      })),
    };
    const parentCase = makeCase(CaseStatus.CLOSED);
    access.getCaseFileForDocumentLinking.mockResolvedValue(
      makeCaseFile(parentCase),
    );
    access.getCaseForDocumentLinking.mockResolvedValue(parentCase);

    const service = makeDocumentsService(access);
    const target = await (service as any).resolveDocumentTarget(
      {},
      makeScope(),
      { caseFileId: 40 },
    );

    expect(target).toMatchObject({ caseId: 30, caseFileId: 40 });
    expect(access.getCaseForDocumentLinking).toHaveBeenCalled();
    expect(access.getActiveCase).not.toHaveBeenCalled();
    // Document routing is owned by the Case File's Responsible Section,
    // which may differ from the parent Case's legacy section field. The
    // document-specific loader validates the parent Case; this path separately
    // validates the Case File owner Section rather than using the generic
    // Case routing validator (which enforces the Case's own section).
    expect(access.getActiveSection).toHaveBeenCalledWith({}, 2);
    expect(access.validateRoutingTarget).not.toHaveBeenCalled();
  });

  it('rejects a Cancelled parent during document target resolution', async () => {
    const access: any = {
      getCaseFileForDocumentLinking: jest.fn(),
      getCaseForDocumentLinking: jest.fn(),
      getActiveCase: jest.fn(),
      assertReadScope: jest.fn(),
      validateRoutingTarget: jest.fn(),
    };
    access.getCaseFileForDocumentLinking.mockResolvedValue(
      makeCaseFile(makeCase(CaseStatus.CANCELLED)),
    );
    access.getCaseForDocumentLinking.mockRejectedValue(
      new NotFoundException('Linkable Case not found.'),
    );

    const service = makeDocumentsService(access);
    await expect(
      (service as any).resolveDocumentTarget({}, makeScope(), {
        caseFileId: 40,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(access.validateRoutingTarget).not.toHaveBeenCalled();
  });

  it('requires Assistant Secretary approval for Document classification changes', async () => {
    const access: any = {
      validateNotes: jest.fn(),
      resolveScope: jest.fn().mockResolvedValue(makeScope()),
      assertOperational: jest.fn(),
      assertDescription: jest.fn(),
      assertWriteScope: jest.fn(),
      isDepartmentInScope: jest.fn(() => true),
    };
    const service = makeDocumentsService(access);
    jest.spyOn(service as any, 'getCaseFileOwnerSectionId').mockResolvedValue(2);
    const manager = {};
    (service as any).dataSource = {
      transaction: (work: (value: any) => Promise<any>) => work(manager),
    };
    const document = {
      id: 51,
      status: 'active',
      department_id: 1,
      section_id: 2,
      assigned_to_id: 7,
      created_by: 7,
      classification: SecurityClassification.INTERNAL,
    };
    jest
      .spyOn(service as any, 'getDocumentForMutation')
      .mockResolvedValue(document);

    await expect(
      (service as any).update(
        {
          documentId: 51,
          classification: SecurityClassification.TOP_SECRET,
        },
        { userId: 7, roleCode: 'officer', departmentId: 1 },
      ),
    ).rejects.toThrow(
      'Document classification can only be changed through the Assistant Secretary approval workflow.',
    );

    expect(document.classification).toBe(SecurityClassification.INTERNAL);
  });

  it('enforces organizational scope for unclassified containers', async () => {
    const realAccess = makeAccess();

    expect(() =>
      realAccess.assertReadScope(
        {
          department_id: 2,
          section_id: 2,
          assigned_to_id: 7,
          created_by: 7,
        },
        makeScope(),
      ),
    ).toThrow(ForbiddenException);

    expect(() =>
      realAccess.assertReadScope(
        {
          department_id: 1,
          section_id: 2,
          assigned_to_id: 7,
          created_by: 7,
        },
        makeScope({
          roleCode: 'system_administrator',
          unrestricted: true,
          departmentId: null,
        }),
      ),
    ).not.toThrow();
  });
});
