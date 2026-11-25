/** Incoming Letter workflow state. */
export enum IncomingLetterStatus {
  REGISTERED = 'registered',
  ROUTED = 'routed',
  IN_PROGRESS = 'in_progress',
  RESOLVED = 'resolved',
  CLOSED = 'closed',
  REOPENED = 'reopened',
  CANCELLED = 'cancelled',
}
