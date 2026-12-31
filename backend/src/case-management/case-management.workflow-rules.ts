import { CaseFileStatus } from './case-management.enums';

/**
 * Status-level Case File rules. These are business facts, not authorization:
 * role, scope, parent status, and creator checks remain in the service. The
 * same values are exposed as read-only response hints so the UI can hide
 * actions without duplicating the transition graph.
 */
export const CASE_FILE_APPROVAL_STATUSES: readonly CaseFileStatus[] = [CaseFileStatus.COMPLETED];

export const CASE_FILE_METADATA_MUTABLE_STATUSES: readonly CaseFileStatus[] = [CaseFileStatus.IN_PROGRESS];

export const CASE_FILE_TRANSITIONS: Readonly<
  Record<CaseFileStatus, readonly CaseFileStatus[]>
> = {
  [CaseFileStatus.ACTIVE]: [CaseFileStatus.IN_PROGRESS, CaseFileStatus.COMPLETED],
  [CaseFileStatus.DRAFT]: [CaseFileStatus.IN_PROGRESS, CaseFileStatus.COMPLETED],
  [CaseFileStatus.IN_PROGRESS]: [CaseFileStatus.COMPLETED],
  [CaseFileStatus.PENDING]: [CaseFileStatus.IN_PROGRESS, CaseFileStatus.COMPLETED],
  [CaseFileStatus.PENDING_EXTERNAL]: [CaseFileStatus.IN_PROGRESS, CaseFileStatus.COMPLETED],
  [CaseFileStatus.COMPLETED]: [],
  [CaseFileStatus.CLOSED]: [CaseFileStatus.IN_PROGRESS, CaseFileStatus.COMPLETED],
  [CaseFileStatus.REOPENED]: [CaseFileStatus.IN_PROGRESS, CaseFileStatus.COMPLETED],
  [CaseFileStatus.ARCHIVED]: [CaseFileStatus.IN_PROGRESS, CaseFileStatus.COMPLETED],
};
