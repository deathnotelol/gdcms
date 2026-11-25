/** Case lifecycle state. */
export enum CaseStatus {
  OPEN = 'open',
  IN_PROGRESS = 'in_progress',
  ON_HOLD = 'on_hold',
  CLOSED = 'closed',
  REOPENED = 'reopened',
  CANCELLED = 'cancelled',
}

/** Case handling priority. */
export enum CasePriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  URGENT = 'urgent',
}

/**
 * Case file lifecycle state.
 *
 * ACTIVE is retained only for legacy rows created before the workflow was
 * expanded; new Case Files start in DRAFT.
 */
export enum CaseFileStatus {
  ACTIVE = 'active',
  DRAFT = 'draft',
  IN_PROGRESS = 'in_progress',
  PENDING = 'pending',
  PENDING_EXTERNAL = 'pending_external',
  COMPLETED = 'completed',
  CLOSED = 'closed',
  REOPENED = 'reopened',
  ARCHIVED = 'archived',
}

/** Classification of a case file attachment. */
export enum CaseFileCategory {
  DOCUMENT = 'document',
  EVIDENCE = 'evidence',
  CORRESPONDENCE = 'correspondence',
  OTHER = 'other',
}
