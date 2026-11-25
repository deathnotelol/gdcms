/** The primary record a Submission is about. */
export enum SubmissionType {
  CASE = 'case',
  CASE_FILE = 'case_file',
  DOCUMENT = 'document',
  GENERAL = 'general',
}

/** Submission lifecycle state. */
export enum SubmissionStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  IN_REVIEW = 'in_review',
  RETURNED = 'returned',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  ARCHIVED = 'archived',
  CANCELLED = 'cancelled',
}
