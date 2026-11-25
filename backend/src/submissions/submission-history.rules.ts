import { SubmissionStatus } from './submission.enums';

/**
 * A RETURNED record is a prior version: the only supported continuation is a
 * new superseding row via `resubmit`. It must never be updated in place.
 *
 * ARCHIVED/CANCELLED rows are intentionally not listed here because the
 * archive restore workflow transitions them back to their previous status.
 */
export const HISTORICAL_SUBMISSION_STATUSES: readonly SubmissionStatus[] = [
  SubmissionStatus.RETURNED,
];

export interface SubmissionStatusLike {
  status: SubmissionStatus;
}

export function isHistoricalSubmission(
  submission: SubmissionStatusLike,
): boolean {
  return HISTORICAL_SUBMISSION_STATUSES.includes(submission.status);
}
