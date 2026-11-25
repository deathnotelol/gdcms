/** Domain scope of an assignment request. */
export enum AssignmentRequestType {
  DEPARTMENT_ASSIGNMENT = 'department_assignment',
  SECTION_ASSIGNMENT = 'section_assignment',
  ASSISTANT_SECRETARY_MAPPING = 'assistant_secretary_mapping',
}

/** Requested lifecycle transition. */
export enum AssignmentRequestAction {
  ASSIGN = 'assign',
  TRANSFER = 'transfer',
  UNASSIGN = 'unassign',
}

/** Request approval state. */
export enum AssignmentRequestStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  CANCELLED = 'cancelled',
}
