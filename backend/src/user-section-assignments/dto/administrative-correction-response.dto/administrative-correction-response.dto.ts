import { AssignmentSource } from '../../user-section-assignment.entity/user-section-assignment.entity';
import { SafeAssignmentUserDto } from '../assignment-response.dto/assignment-response.dto';

/** Safe summary of the Section being corrected. */
export interface AdministrativeCorrectionSectionDto {
  id: number;
  name: string;
  code: string;
  is_active: boolean;
  department_id: number;
}

/** One currently active member, taken from the active assignment ledger. */
export interface AdministrativeCorrectionRosterMemberDto {
  assignment_id: number;
  user: SafeAssignmentUserDto | null;
  is_responsible_officer: boolean;
  assignment_source: AssignmentSource;
  start_date: Date;
}

export interface AdministrativeCorrectionRosterDto {
  section: AdministrativeCorrectionSectionDto;
  members: AdministrativeCorrectionRosterMemberDto[];
}

/**
 * Eligible same-Department user. `is_current_member` keeps an already-assigned
 * Officer selectable as the Responsible Officer candidate without treating
 * them as a new member.
 */
export interface AdministrativeCorrectionCandidateDto {
  user: SafeAssignmentUserDto | null;
  is_current_member: boolean;
  assignment_id: number | null;
}

export interface AdministrativeCorrectionCandidatesDto {
  candidates: AdministrativeCorrectionCandidateDto[];
}
