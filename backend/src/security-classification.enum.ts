/** Cross-module security classification levels used by Incoming Letters and Documents. */
export enum SecurityClassification {
  UNCLASSIFIED = 'unclassified',
  PUBLIC = 'public',
  INTERNAL = 'internal',
  RESTRICTED = 'restricted',
  CONFIDENTIAL = 'confidential',
  SECRET = 'secret',
  TOP_SECRET = 'top_secret',
}

/** Classifications whose download must always be audit logged. */
export const SENSITIVE_CLASSIFICATIONS: SecurityClassification[] = [
  SecurityClassification.RESTRICTED,
  SecurityClassification.CONFIDENTIAL,
  SecurityClassification.SECRET,
  SecurityClassification.TOP_SECRET,
];
