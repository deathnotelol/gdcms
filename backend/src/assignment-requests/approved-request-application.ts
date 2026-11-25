import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { EntityManager } from 'typeorm';

import {
  AssignmentRequestAction,
  AssignmentRequestStatus,
  AssignmentRequestType,
} from './assignment-request.enums';
import { AssignmentRequest } from './assignment-request.entity/assignment-request.entity';

/**
 * Trusted context passed only by AssignmentRequestsService after it has
 * resolved the reviewer and the request decision. Domain assignment services
 * re-validate the request from the active transaction before applying it.
 */
export interface ApprovedApplicationContext {
  requestId: number;
  reviewerUserId: number;
  requestType: AssignmentRequestType;
  action: AssignmentRequestAction;
  userId?: number;
  targetDepartmentId?: number;
  targetSectionId?: number;
  assignmentId?: number;
  mappingId?: number;
}

export async function assertApprovedRequestApplication(
  manager: EntityManager,
  context: ApprovedApplicationContext,
): Promise<AssignmentRequest> {
  const request = await manager
    .getRepository(AssignmentRequest)
    .createQueryBuilder('request')
    .setLock('pessimistic_write')
    .where('request.id = :requestId', { requestId: context.requestId })
    .getOne();

  if (!request) {
    throw new NotFoundException('Approved assignment request not found.');
  }

  if (request.status !== AssignmentRequestStatus.APPROVED) {
    throw new ForbiddenException(
      'Only an approved assignment request can be applied.',
    );
  }

  if (Number(request.reviewed_by) !== Number(context.reviewerUserId)) {
    throw new ForbiddenException(
      'The approved request was not reviewed by the current actor.',
    );
  }

  if (request.applied_at || request.applied_record_id) {
    throw new ConflictException(
      'This assignment request has already been applied.',
    );
  }

  if (request.request_type !== context.requestType) {
    throw new ForbiddenException(
      'The approved request type does not match this operation.',
    );
  }

  if (request.action !== context.action) {
    throw new ForbiddenException(
      'The approved request action does not match this operation.',
    );
  }

  assertMatchingId(request.user_id, context.userId, 'user');
  assertMatchingId(
    request.target_department_id,
    context.targetDepartmentId,
    'target Department',
  );
  assertMatchingId(
    request.target_section_id,
    context.targetSectionId,
    'target Section',
  );
  assertMatchingId(
    request.assignment_id,
    context.assignmentId,
    'source assignment',
  );
  assertMatchingId(request.mapping_id, context.mappingId, 'source mapping');

  return request;
}

function assertMatchingId(
  actual: string | number | null | undefined,
  expected: number | undefined,
  label: string,
): void {
  if (expected === undefined) {
    return;
  }

  if (actual === null || actual === undefined || Number(actual) !== expected) {
    throw new ForbiddenException(
      `The approved request ${label} does not match this operation.`,
    );
  }
}
