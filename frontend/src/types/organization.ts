/**
 * Frontend mirrors of the Step 2 backend response/DTO contracts.
 *
 * Field casing intentionally matches the API: most ledger columns are
 * snake_case, while the explicitly allow-listed user/department projections
 * from the assignment modules are camelCase.
 */

export type UnitType = 'department' | 'office';

/** Safe user projection shared by assignment and request responses. */
export interface OrganizationUser {
  id: number;
  username: string;
  fullName: string;
  email: string | null;
  departmentId: number | null;
  roleCode: string | null;
  /** Present on Section assignment projections; absent on other safe projections. */
  is_active?: boolean;
}

/** Limited user fields returned by `GET /api/departments` (admin only). */
export interface DirectoryUser {
  id: number;
  username: string;
  fullName: string;
  roleId: number;
  isActive: boolean;
  /** Present on scoped assignment projections; optional on admin directory rows. */
  roleCode?: string | null;
  sectionId?: number | null;
  departmentId?: number | null;
}

export interface SafeDepartment {
  id: number;
  name: string;
  code: string;
  unitType: UnitType;
  isActive: boolean;
}

/** Full department entity returned by `GET /api/departments` (admin only). */
export interface Department extends SafeDepartment {
  createdAt: string;
  updatedAt: string;
  users: DirectoryUser[];
}

export interface SectionDepartment {
  id: number;
  name: string;
  code: string;
}

/** Section entity returned by `GET /api/sections` (admin only). */
export interface Section {
  id: number;
  department_id: number;
  department: SectionDepartment | null;
  name: string;
  code: string;
  description: string | null;
  is_active: boolean;
  created_by: number | null;
  updated_by: number | null;
  created_at: string;
  updated_at: string;
}

export type AssignmentSource =
  | 'initial_setup'
  | 'approved_request'
  | 'administrative_correction';

export interface UserDepartmentAssignment {
  id: number;
  user_id: number;
  user: OrganizationUser | null;
  department_id: number;
  department: SafeDepartment | null;
  start_date: string;
  end_date: string | null;
  is_active: boolean;
  assignment_source: AssignmentSource;
  change_reason: string;
  assignment_request_id: number | null;
  assigned_by: number;
  assigner: OrganizationUser | null;
  created_at: string;
  updated_at: string;
}

export interface AssignmentSection {
  id: number;
  name: string;
  code: string;
  is_active: boolean;
  department: SectionDepartment | null;
}

export interface UserSectionAssignment {
  id: number;
  user_id: number;
  user: OrganizationUser | null;
  section_id: number;
  section: AssignmentSection | null;
  start_date: string;
  end_date: string | null;
  is_active: boolean;
  is_responsible_officer: boolean;
  assignment_source: AssignmentSource;
  change_reason: string;
  assignment_request_id: number | null;
  assigned_by: number;
  assigner: OrganizationUser | null;
  created_at: string;
  updated_at: string;
}

/** Admin-only correction options returned by the assignment module. */
export interface AdministrativeCorrectionSection {
  id: number;
  name: string;
  code: string;
  is_active: boolean;
  department_id: number;
}

export interface AdministrativeCorrectionRosterMember {
  assignment_id: number;
  user: OrganizationUser | null;
  is_responsible_officer: boolean;
  assignment_source: AssignmentSource;
  start_date: string;
}

export interface AdministrativeCorrectionRosterResponse {
  section: AdministrativeCorrectionSection;
  members: AdministrativeCorrectionRosterMember[];
}

export interface AdministrativeCorrectionCandidate {
  user: OrganizationUser | null;
  /** True for an existing member of the selected Section. */
  is_current_member: boolean;
  assignment_id: number | null;
}

export interface AdministrativeCorrectionCandidatesResponse {
  candidates: AdministrativeCorrectionCandidate[];
}

export interface AssistantSecretaryMapping {
  id: number;
  user_id: number;
  user: OrganizationUser | null;
  department_id: number;
  department: SafeDepartment | null;
  start_date: string;
  end_date: string | null;
  is_active: boolean;
  mapping_source: AssignmentSource;
  change_reason: string;
  notes: string | null;
  assignment_request_id: number | null;
  assigned_by: number;
  assigner: OrganizationUser | null;
  created_at: string;
  updated_at: string;
}

export type AssignmentRequestType =
  | 'department_assignment'
  | 'section_assignment'
  | 'assistant_secretary_mapping';

export type AssignmentRequestAction = 'assign' | 'transfer' | 'unassign';

export type AssignmentRequestStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'cancelled';

export interface RequestSectionProjection {
  id: number;
  department_id: number;
  name: string;
  code: string;
  is_active: boolean;
}

export interface RequestStatusHistory {
  id: number;
  request_id: number;
  from_status: AssignmentRequestStatus | null;
  to_status: AssignmentRequestStatus;
  actor_id: number;
  actor: OrganizationUser | null;
  reason: string | null;
  notes: string | null;
  created_at: string;
}

export interface AssignmentRequest {
  id: number;
  request_type: AssignmentRequestType;
  action: AssignmentRequestAction;
  status: AssignmentRequestStatus;
  user_id: number | null;
  user: OrganizationUser | null;
  external_officer_full_name: string | null;
  external_officer_email: string | null;
  external_officer_username: string | null;
  source_department_id: number | null;
  source_department: SafeDepartment | null;
  target_department_id: number | null;
  target_department: SafeDepartment | null;
  source_section_id: number | null;
  source_section: RequestSectionProjection | null;
  target_section_id: number | null;
  target_section: RequestSectionProjection | null;
  assignment_id: number | null;
  mapping_id: number | null;
  is_responsible_officer: boolean | null;
  reason: string;
  notes: string | null;
  evidence_verified_by: number | null;
  evidenceVerifier: OrganizationUser | null;
  evidence_verified_at: string | null;
  decision_reason: string | null;
  decision_notes: string | null;
  requested_by: number;
  requester: OrganizationUser | null;
  requested_at: string;
  reviewed_by: number | null;
  reviewer: OrganizationUser | null;
  reviewed_at: string | null;
  cancelled_by: number | null;
  cancelledBy: OrganizationUser | null;
  cancelled_at: string | null;
  applied_by: number | null;
  appliedBy: OrganizationUser | null;
  applied_at: string | null;
  applied_record_id: number | null;
  last_actor_id: number | null;
  lastActor: OrganizationUser | null;
  status_history: RequestStatusHistory[];
  created_at: string;
  updated_at: string;
}

/**
 * Detailed projection returned only by GET /assignment-requests/:id/evidence.
 * Generic list/detail responses intentionally omit approval_evidence.
 */
export interface AssignmentRequestEvidence extends AssignmentRequest {
  approval_evidence: string | null;
}

/* -------------------------------------------------------------------------- */
/* Request bodies                                                             */
/* -------------------------------------------------------------------------- */

export interface CreateDepartmentBody {
  name: string;
  code: string;
  unitType: UnitType;
}

export interface UpdateDepartmentBody {
  name?: string;
  code?: string;
  unitType?: UnitType;
}

export interface DepartmentStatusBody {
  reason: string;
}

export interface CreateSectionBody {
  department_id: number;
  name: string;
  code: string;
  description?: string;
}

export interface UpdateSectionBody {
  name?: string;
  code?: string;
  description?: string;
  reason: string;
}

export interface SectionStatusBody {
  reason: string;
}

export interface AssignDepartmentBody {
  user_id: number;
  department_id: number;
  reason: string;
}

export interface TransferDepartmentBody {
  user_id: number;
  target_department_id: number;
  reason: string;
}

export interface ReasonBody {
  reason: string;
}

export interface InitialSectionAssignmentBody {
  user_id: number;
  section_id: number;
  is_responsible_officer?: boolean;
  reason: string;
}

/** Full replacement roster used by the Admin-only Section correction route. */
export interface AdministrativeSectionCorrectionBody {
  section_id: number;
  assignments: Array<{
    user_id: number;
    is_responsible_officer?: boolean;
  }>;
  reason: string;
}

export interface CreateMappingBody {
  user_id: number;
  department_id: number;
  reason: string;
  notes?: string;
}

export interface ReassignMappingBody {
  user_id: number;
  target_department_id: number;
  reason: string;
  notes?: string;
}

export interface EndMappingBody {
  reason: string;
  notes?: string;
}

export interface CreateAssignmentRequestBody {
  request_type: AssignmentRequestType;
  action: AssignmentRequestAction;
  /** Omit only when submitting the provisional identity of an external Officer. */
  user_id?: number;
  external_officer_full_name?: string;
  external_officer_email?: string;
  external_officer_username?: string;
  target_department_id?: number;
  target_section_id?: number;
  assignment_id?: number;
  mapping_id?: number;
  is_responsible_officer?: boolean;
  reason: string;
  notes?: string;
  approval_evidence?: string;
}

export interface DecisionBody {
  reason: string;
  notes?: string;
}

/* -------------------------------------------------------------------------- */
/* List queries                                                               */
/* -------------------------------------------------------------------------- */

export interface HistoryQuery {
  from_date?: string;
  to_date?: string;
  page?: number;
  limit?: number;
}

export interface AssignmentScopeQuery extends HistoryQuery {
  user_id?: number;
  department_id?: number;
  section_id?: number;
}

export interface MappingScopeQuery extends HistoryQuery {
  user_id?: number;
  department_id?: number;
}

export interface RequestHistoryQuery extends HistoryQuery {
  status?: AssignmentRequestStatus;
  request_type?: AssignmentRequestType;
  action?: AssignmentRequestAction;
}

export interface RequestScopeQuery extends RequestHistoryQuery {
  user_id?: number;
  requester_id?: number;
  department_id?: number;
  section_id?: number;
}
