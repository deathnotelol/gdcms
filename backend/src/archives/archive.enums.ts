/** Record types that can be placed under archive control. */
export enum ArchiveSourceType {
  SUBMISSION = 'submission',
  DOCUMENT = 'document',
}

/** Archive ledger state. History rows are append-only. */
export enum ArchiveStatus {
  ARCHIVED = 'archived',
  RESTORED = 'restored',
}

/** Append-only actions recorded against an archive. */
export enum ArchiveAction {
  ARCHIVED = 'archived',
  RESTORED = 'restored',
  RETRIEVED = 'retrieved',
  DOWNLOADED = 'downloaded',
}

/** Retention policy attached to the archive at creation time. */
export enum RetentionPolicy {
  STANDARD = 'standard',
  LEGAL_HOLD = 'legal_hold',
  PERMANENT = 'permanent',
}
