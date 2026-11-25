import { Step6PaginationDto } from '../document-access/dto/step6-shared-response.dto/step6-shared-response.dto';
import {
  toSafeStep6CaseSummary,
  toSafeStep6Department,
  toSafeStep6Section,
  toSafeStep6User,
} from '../document-access/step6-shared.mapper';

import { IncomingLetter } from './incoming-letter.entity/incoming-letter.entity';
import { IncomingLetterRoutingHistory } from './incoming-letter.entity/incoming-letter-routing-history.entity/incoming-letter-routing-history.entity';
import { IncomingLetterStatusHistory } from './incoming-letter.entity/incoming-letter-status-history.entity/incoming-letter-status-history.entity';
import {
  IncomingLetterResponseDto,
  IncomingLetterRoutingHistoryResponseDto,
  IncomingLetterStatusHistoryResponseDto,
  PaginatedIncomingLetterResponseDto,
  PaginatedIncomingLetterRoutingHistoryResponseDto,
  PaginatedIncomingLetterStatusHistoryResponseDto,
} from './dto/incoming-letter-response.dto/incoming-letter-response.dto';

export function toIncomingLetterStatusHistoryResponse(
  history: IncomingLetterStatusHistory,
): IncomingLetterStatusHistoryResponseDto {
  return {
    id: history.id,
    letter_id: history.letter_id,
    from_status: history.from_status ?? null,
    to_status: history.to_status,
    actor_id: history.actor_id,
    actor: toSafeStep6User((history as any).actor),
    reason: history.reason,
    notes: history.notes ?? null,
    created_at: history.created_at,
  };
}

export function toIncomingLetterRoutingHistoryResponse(
  history: IncomingLetterRoutingHistory,
): IncomingLetterRoutingHistoryResponseDto {
  return {
    id: history.id,
    letter_id: history.letter_id,
    from_department_id: history.from_department_id ?? null,
    from_department: toSafeStep6Department((history as any).fromDepartment),
    to_department_id: history.to_department_id ?? null,
    to_department: toSafeStep6Department((history as any).toDepartment),
    from_section_id: history.from_section_id ?? null,
    from_section: toSafeStep6Section((history as any).fromSection),
    to_section_id: history.to_section_id ?? null,
    to_section: toSafeStep6Section((history as any).toSection),
    from_case_id: history.from_case_id ?? null,
    from_case: toSafeStep6CaseSummary((history as any).fromCase),
    to_case_id: history.to_case_id ?? null,
    to_case: toSafeStep6CaseSummary((history as any).toCase),
    from_assignee_id: history.from_assignee_id ?? null,
    from_assignee: toSafeStep6User((history as any).fromAssignee),
    to_assignee_id: history.to_assignee_id ?? null,
    to_assignee: toSafeStep6User((history as any).toAssignee),
    actor_id: history.actor_id,
    actor: toSafeStep6User((history as any).actor),
    reason: history.reason,
    notes: history.notes ?? null,
    created_at: history.created_at,
  };
}

export function toIncomingLetterResponse(
  value: IncomingLetter,
  statusHistory: IncomingLetterStatusHistory[] = [],
  routingHistory: IncomingLetterRoutingHistory[] = [],
): IncomingLetterResponseDto {
  return {
    id: value.id,
    registry_number: value.registry_number,
    reference_number: value.reference_number ?? null,
    sender: value.sender,
    subject: value.subject,
    description: value.description ?? null,
    classification: value.classification,
    status: value.status,
    received_at: value.received_at,
    department_id: value.department_id,
    department: toSafeStep6Department((value as any).department),
    section_id: value.section_id ?? null,
    section: toSafeStep6Section((value as any).section),
    case_id: value.case_id ?? null,
    case: toSafeStep6CaseSummary((value as any).case),
    assigned_to_id: value.assigned_to_id ?? null,
    assignee: toSafeStep6User((value as any).assignee),
    created_by: value.created_by,
    creator: toSafeStep6User((value as any).creator),
    last_actor_id: value.last_actor_id ?? null,
    last_actor: toSafeStep6User((value as any).lastActor),
    routed_at: value.routed_at ?? null,
    resolved_at: value.resolved_at ?? null,
    closed_at: value.closed_at ?? null,
    status_history: statusHistory.map(toIncomingLetterStatusHistoryResponse),
    routing_history: routingHistory.map(toIncomingLetterRoutingHistoryResponse),
    created_at: value.created_at,
    updated_at: value.updated_at,
  };
}

export function toPaginatedIncomingLetterResponse(
  data: IncomingLetter[],
  pagination: Step6PaginationDto,
): PaginatedIncomingLetterResponseDto {
  return {
    data: data.map((value) => toIncomingLetterResponse(value)),
    pagination,
  };
}

export function toPaginatedIncomingLetterStatusHistoryResponse(
  data: IncomingLetterStatusHistory[],
  pagination: Step6PaginationDto,
): PaginatedIncomingLetterStatusHistoryResponseDto {
  return {
    data: data.map(toIncomingLetterStatusHistoryResponse),
    pagination,
  };
}

export function toPaginatedIncomingLetterRoutingHistoryResponse(
  data: IncomingLetterRoutingHistory[],
  pagination: Step6PaginationDto,
): PaginatedIncomingLetterRoutingHistoryResponseDto {
  return {
    data: data.map(toIncomingLetterRoutingHistoryResponse),
    pagination,
  };
}
