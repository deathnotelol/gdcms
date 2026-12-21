import { ForbiddenException, NotFoundException } from '@nestjs/common';

import {
  AssignmentRequestAction,
  AssignmentRequestStatus,
  AssignmentRequestType,
} from './assignment-request.enums';
import { AssignmentRequest } from './assignment-request.entity/assignment-request.entity';
import { AssignmentRequestsService } from './assignment-requests.service';

const REVIEWER_ID = 1;
const REQUESTER_ID = 7;
const TARGET_ID = 42;

function buildService() {
  const manager = {
    save: jest.fn().mockResolvedValue(undefined),
    create: jest.fn((_entity, value) => value),
    getRepository: jest.fn(),
  };
  const auditService = {
    create: jest.fn().mockResolvedValue(undefined),
    createCritical: jest.fn().mockResolvedValue(undefined),
  };
  const dataSource = {
    transaction: jest.fn((callback: (m: unknown) => unknown) =>
      callback(manager),
    ),
  };
  const service = new AssignmentRequestsService(
    {} as any,
    {} as any,
    dataSource as any,
    auditService as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
  );

  return { service, manager, auditService, dataSource };
}

function buildRequest(overrides: Partial<AssignmentRequest> = {}): AssignmentRequest {
  return {
    id: 88,
    request_type: AssignmentRequestType.SECTION_ASSIGNMENT,
    action: AssignmentRequestAction.TRANSFER,
    status: AssignmentRequestStatus.PENDING,
    user_id: TARGET_ID,
    source_department_id: 6,
    target_department_id: 6,
    source_section_id: 2,
    target_section_id: 3,
    assignment_id: 16,
    mapping_id: null,
    is_responsible_officer: false,
    reason: 'Same-Department Officer transfer',
    notes: null,
    approval_evidence: null,
    requested_by: REQUESTER_ID,
    requested_at: new Date('2026-11-29T00:00:00Z'),
    ...overrides,
  } as AssignmentRequest;
}

describe('F11 requester authority revalidation at decision time', () => {
  it('rebuilds origination scope from the requester current database record', async () => {
    const { service } = buildService();
    const requester = {
      id: REQUESTER_ID,
      departmentId: 6,
      role: { code: 'officer' },
    } as any;
    const targetUser = {
      id: TARGET_ID,
      departmentId: 6,
      role: { code: 'officer' },
    } as any;
    const assertSubmissionScope = jest
      .spyOn(service as any, 'assertSubmissionScope')
      .mockResolvedValue(undefined);
    jest
      .spyOn(service as any, 'getActiveUser')
      .mockResolvedValue(requester);

    await expect(
      (service as any).assertRequesterAuthorityAtDecision(
        {} as any,
        buildRequest(),
        targetUser,
      ),
    ).resolves.toBeUndefined();

    expect(assertSubmissionScope).toHaveBeenCalledWith(
      expect.anything(),
      {
        userId: REQUESTER_ID,
        roleCode: 'officer',
        departmentId: 6,
      },
      requester,
      targetUser,
      expect.objectContaining({ sourceSectionId: 2, targetSectionId: 3 }),
      expect.objectContaining({
        requestType: AssignmentRequestType.SECTION_ASSIGNMENT,
        action: AssignmentRequestAction.TRANSFER,
        userId: TARGET_ID,
      }),
    );
  });

  it('fails closed when the original requester is no longer active', async () => {
    const { service } = buildService();
    jest
      .spyOn(service as any, 'getActiveUser')
      .mockRejectedValue(new NotFoundException('Active user not found.'));

    await expect(
      (service as any).assertRequesterAuthorityAtDecision(
        {} as any,
        buildRequest(),
        {} as any,
      ),
    ).rejects.toThrow(/no longer active/i);
  });

  it('fails closed when the requester current scope is stale', async () => {
    const { service } = buildService();
    jest.spyOn(service as any, 'getActiveUser').mockResolvedValue({
      id: REQUESTER_ID,
      departmentId: 9,
      role: { code: 'officer' },
    });
    jest
      .spyOn(service as any, 'assertSubmissionScope')
      .mockRejectedValue(new ForbiddenException('Outside your Department scope.'));

    await expect(
      (service as any).assertRequesterAuthorityAtDecision(
        {} as any,
        buildRequest(),
        { id: TARGET_ID, departmentId: 6, role: { code: 'officer' } } as any,
      ),
    ).rejects.toThrow(/authority is no longer valid/i);
  });

  it('blocks approve before any request mutation and audits the reason', async () => {
    const { service, manager, auditService } = buildService();
    const request = buildRequest();
    jest.spyOn(service as any, 'getActiveUser').mockImplementation(
      (_manager: unknown, userId: number) =>
        Promise.resolve({ id: userId, role: { code: 'assistant_secretary' } }),
    );
    jest
      .spyOn(service as any, 'getRequestForDecision')
      .mockResolvedValue(request);
    jest.spyOn(service as any, 'assertReviewer').mockResolvedValue(undefined);
    jest
      .spyOn(service as any, 'assertRequesterAuthorityAtDecision')
      .mockRejectedValue(
        new ForbiddenException('Approval blocked: authority is no longer valid.'),
      );

    await expect(
      service.approve(
        request.id,
        {
          userId: REVIEWER_ID,
          roleCode: 'assistant_secretary',
          departmentId: 6,
        },
        'QA stale requester approval',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(manager.save).not.toHaveBeenCalled();
    expect(request.status).toBe(AssignmentRequestStatus.PENDING);
    expect(auditService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'ASSIGNMENT_REQUEST_APPROVAL_BLOCKED',
        entity_id: request.id,
        new_values: expect.objectContaining({
          status: AssignmentRequestStatus.PENDING,
          reason: expect.stringContaining('authority is no longer valid'),
        }),
      }),
    );
  });
});
