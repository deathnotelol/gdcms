import { CaseFileStatus } from './case-management.enums';

/**
 * Status-level Case File rules. These are business facts, not authorization:
 * role, scope, parent status, and creator checks remain in the service. The
 * same values are exposed as read-only response hints so the UI can hide
 * actions without duplicating the transition graph.
 */
export const CASE_FILE_APPROVAL_STATUSES: readonly CaseFileStatus[] = [
  CaseFileStatus.COMPLETED,
  CaseFileStatus.CLOSED,
  CaseFileStatus.REOPENED,
  CaseFileStatus.ARCHIVED,
  CaseFileStatus.ACTIVE,
];

export const CASE_FILE_METADATA_MUTABLE_STATUSES: readonly CaseFileStatus[] = [
  CaseFileStatus.ACTIVE,
  CaseFileStatus.DRAFT,
  CaseFileStatus.IN_PROGRESS,
  CaseFileStatus.PENDING,
  CaseFileStatus.PENDING_EXTERNAL,
  CaseFileStatus.REOPENED,
];

export const CASE_FILE_TRANSITIONS: Readonly<
  Record<CaseFileStatus, readonly CaseFileStatus[]>
> = {
  [CaseFileStatus.ACTIVE]: [
    CaseFileStatus.ARCHIVED,
    CaseFileStatus.DRAFT,
    CaseFileStatus.IN_PROGRESS,
    CaseFileStatus.PENDING,
    CaseFileStatus.PENDING_EXTERNAL,
    CaseFileStatus.COMPLETED,
    CaseFileStatus.CLOSED,
  ],
  [CaseFileStatus.DRAFT]: [
    CaseFileStatus.IN_PROGRESS,
    CaseFileStatus.PENDING,
    CaseFileStatus.PENDING_EXTERNAL,
    CaseFileStatus.COMPLETED,
    CaseFileStatus.CLOSED,
    CaseFileStatus.ARCHIVED,
  ],
  [CaseFileStatus.IN_PROGRESS]: [
    CaseFileStatus.DRAFT,
    CaseFileStatus.PENDING,
    CaseFileStatus.PENDING_EXTERNAL,
    CaseFileStatus.COMPLETED,
    CaseFileStatus.CLOSED,
    CaseFileStatus.ARCHIVED,
  ],
  [CaseFileStatus.PENDING]: [
    CaseFileStatus.DRAFT,
    CaseFileStatus.IN_PROGRESS,
    CaseFileStatus.PENDING_EXTERNAL,
    CaseFileStatus.COMPLETED,
    CaseFileStatus.CLOSED,
    CaseFileStatus.ARCHIVED,
  ],
  [CaseFileStatus.PENDING_EXTERNAL]: [
    CaseFileStatus.DRAFT,
    CaseFileStatus.IN_PROGRESS,
    CaseFileStatus.PENDING,
    CaseFileStatus.COMPLETED,
    CaseFileStatus.CLOSED,
    CaseFileStatus.ARCHIVED,
  ],
  [CaseFileStatus.COMPLETED]: [
    CaseFileStatus.REOPENED,
    CaseFileStatus.CLOSED,
    CaseFileStatus.ARCHIVED,
  ],
  [CaseFileStatus.CLOSED]: [CaseFileStatus.REOPENED, CaseFileStatus.ARCHIVED],
  [CaseFileStatus.REOPENED]: [
    CaseFileStatus.DRAFT,
    CaseFileStatus.IN_PROGRESS,
    CaseFileStatus.PENDING,
    CaseFileStatus.PENDING_EXTERNAL,
    CaseFileStatus.COMPLETED,
    CaseFileStatus.CLOSED,
    CaseFileStatus.ARCHIVED,
  ],
  [CaseFileStatus.ARCHIVED]: [CaseFileStatus.ACTIVE, CaseFileStatus.REOPENED],
};
