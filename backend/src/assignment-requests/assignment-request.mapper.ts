import { AssignmentRequest } from './assignment-request.entity/assignment-request.entity';
import { AssignmentRequestStatusHistory } from './assignment-request.entity/assignment-request-status-history.entity/assignment-request-status-history.entity';
import { AssignmentRequestDetailedResponseDto } from './dto/assignment-request-detailed-response.dto/assignment-request-detailed-response.dto';
import {
  AssignmentRequestResponseDto,
  PaginatedAssignmentRequestResponseDto,
  SafeAssignmentRequestDepartmentDto,
  SafeAssignmentRequestSectionDto,
  SafeAssignmentRequestStatusHistoryDto,
  SafeAssignmentRequestUserDto,
} from './dto/assignment-request-response.dto/assignment-request-response.dto';

/** Explicit user projection; untrusted entities cannot leak extra fields. */
export function toSafeRequestUser(user: any): SafeAssignmentRequestUserDto | null {
  if (!user) {
    return null;
  }

  return {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    email: user.email ?? null,
    departmentId: user.departmentId ?? null,
    roleCode: user.role?.code ?? null,
  };
}

function toSafeDepartment(
  department: any,
): SafeAssignmentRequestDepartmentDto | null {
  if (!department) {
    return null;
  }

  return {
    id: department.id,
    name: department.name,
    code: department.code,
    unitType: department.unitType,
    isActive: department.isActive,
  };
}

function toSafeSection(section: any): SafeAssignmentRequestSectionDto | null {
  if (!section) {
    return null;
  }

  return {
    id: section.id,
    department_id: section.department_id,
    name: section.name,
    code: section.code,
    is_active: section.is_active,
  };
}

export function toStatusHistoryResponse(
  history: AssignmentRequestStatusHistory,
): SafeAssignmentRequestStatusHistoryDto {
  return {
    id: history.id,
    request_id: history.request_id,
    from_status: history.from_status ?? null,
    to_status: history.to_status,
    actor_id: history.actor_id,
    actor: toSafeRequestUser(history.actor),
    reason: history.reason ?? null,
    notes: history.notes ?? null,
    created_at: history.created_at,
  };
}

export function toAssignmentRequestResponse(
  request: AssignmentRequest,
  statusHistory: AssignmentRequestStatusHistory[] = [],
): AssignmentRequestResponseDto {
  return {
    id: request.id,
    request_type: request.request_type,
    action: request.action,
    status: request.status,
    user_id: request.user_id ?? null,
    user: toSafeRequestUser(request.user),
    external_officer_full_name: request.external_officer_full_name ?? null,
    external_officer_email: request.external_officer_email ?? null,
    external_officer_username: request.external_officer_username ?? null,
    source_department_id: request.source_department_id ?? null,
    source_department: toSafeDepartment(request.sourceDepartment),
    target_department_id: request.target_department_id ?? null,
    target_department: toSafeDepartment(request.targetDepartment),
    source_section_id: request.source_section_id ?? null,
    source_section: toSafeSection(request.sourceSection),
    target_section_id: request.target_section_id ?? null,
    target_section: toSafeSection(request.targetSection),
    assignment_id: request.assignment_id ?? null,
    mapping_id: request.mapping_id ?? null,
    is_responsible_officer: request.is_responsible_officer ?? null,
    reason: request.reason,
    notes: request.notes ?? null,
    evidence_verified_by: request.evidence_verified_by ?? null,
    evidenceVerifier: toSafeRequestUser(request.evidenceVerifier),
    evidence_verified_at: request.evidence_verified_at ?? null,
    decision_reason: request.decision_reason ?? null,
    decision_notes: request.decision_notes ?? null,
    requested_by: request.requested_by,
    requester: toSafeRequestUser(request.requester),
    requested_at: request.requested_at,
    reviewed_by: request.reviewed_by ?? null,
    reviewer: toSafeRequestUser(request.reviewer),
    reviewed_at: request.reviewed_at ?? null,
    cancelled_by: request.cancelled_by ?? null,
    cancelledBy: toSafeRequestUser(request.cancelledBy),
    cancelled_at: request.cancelled_at ?? null,
    applied_by: request.applied_by ?? null,
    appliedBy: toSafeRequestUser(request.appliedBy),
    applied_at: request.applied_at ?? null,
    applied_record_id: request.applied_record_id ?? null,
    last_actor_id: request.last_actor_id ?? null,
    lastActor: toSafeRequestUser(request.lastActor),
    status_history: statusHistory.map(toStatusHistoryResponse),
    created_at: request.created_at,
    updated_at: request.updated_at,
  };
}

/**
 * Explicit detailed mapper. Only call after the evidence endpoint has
 * authorized the actor (System Administrator or relevant Assistant Secretary
 * within Department scope).
 */
export function toAssignmentRequestDetailedResponse(
  request: AssignmentRequest,
  statusHistory: AssignmentRequestStatusHistory[] = [],
): AssignmentRequestDetailedResponseDto {
  return {
    ...toAssignmentRequestResponse(request, statusHistory),
    approval_evidence: request.approval_evidence ?? null,
  };
}

export function toPaginatedAssignmentRequestResponse(
  data: AssignmentRequest[],
  pagination: PaginatedAssignmentRequestResponseDto['pagination'],
): PaginatedAssignmentRequestResponseDto {
  return {
    data: data.map((request) => toAssignmentRequestResponse(request)),
    pagination,
  };
}
