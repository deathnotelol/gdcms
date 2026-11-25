import { SecurityClassification } from '../../../security-classification.enum';
import { Step6PaginationDto } from '../../../document-access/dto/step6-shared-response.dto/step6-shared-response.dto';
import {
  SafeStep6CaseSummaryDto,
  SafeStep6DepartmentDto,
  SafeStep6SectionDto,
  SafeStep6UserDto,
} from '../../../document-access/dto/step6-shared-response.dto/step6-shared-response.dto';
import { IncomingLetterStatus } from '../../incoming-letter.enums';

export interface IncomingLetterStatusHistoryResponseDto {
  id: number;
  letter_id: number;
  from_status: IncomingLetterStatus | null;
  to_status: IncomingLetterStatus;
  actor_id: number;
  actor: SafeStep6UserDto | null;
  reason: string;
  notes: string | null;
  created_at: Date;
}

export interface IncomingLetterRoutingHistoryResponseDto {
  id: number;
  letter_id: number;
  from_department_id: number | null;
  from_department: SafeStep6DepartmentDto | null;
  to_department_id: number | null;
  to_department: SafeStep6DepartmentDto | null;
  from_section_id: number | null;
  from_section: SafeStep6SectionDto | null;
  to_section_id: number | null;
  to_section: SafeStep6SectionDto | null;
  from_case_id: number | null;
  from_case: SafeStep6CaseSummaryDto | null;
  to_case_id: number | null;
  to_case: SafeStep6CaseSummaryDto | null;
  from_assignee_id: number | null;
  from_assignee: SafeStep6UserDto | null;
  to_assignee_id: number | null;
  to_assignee: SafeStep6UserDto | null;
  actor_id: number;
  actor: SafeStep6UserDto | null;
  reason: string;
  notes: string | null;
  created_at: Date;
}

export interface IncomingLetterResponseDto {
  id: number;
  registry_number: string;
  reference_number: string | null;
  sender: string;
  subject: string;
  description: string | null;
  classification: SecurityClassification;
  status: IncomingLetterStatus;
  received_at: Date;
  department_id: number;
  department: SafeStep6DepartmentDto | null;
  section_id: number | null;
  section: SafeStep6SectionDto | null;
  case_id: number | null;
  case: SafeStep6CaseSummaryDto | null;
  assigned_to_id: number | null;
  assignee: SafeStep6UserDto | null;
  created_by: number;
  creator: SafeStep6UserDto | null;
  last_actor_id: number | null;
  last_actor: SafeStep6UserDto | null;
  routed_at: Date | null;
  resolved_at: Date | null;
  closed_at: Date | null;
  status_history: IncomingLetterStatusHistoryResponseDto[];
  routing_history: IncomingLetterRoutingHistoryResponseDto[];
  created_at: Date;
  updated_at: Date;
}

export interface PaginatedIncomingLetterResponseDto {
  data: IncomingLetterResponseDto[];
  pagination: Step6PaginationDto;
}

export interface PaginatedIncomingLetterStatusHistoryResponseDto {
  data: IncomingLetterStatusHistoryResponseDto[];
  pagination: Step6PaginationDto;
}

export interface PaginatedIncomingLetterRoutingHistoryResponseDto {
  data: IncomingLetterRoutingHistoryResponseDto[];
  pagination: Step6PaginationDto;
}
