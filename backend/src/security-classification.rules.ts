import { BadRequestException } from '@nestjs/common';

import {
  SENSITIVE_CLASSIFICATIONS,
  SecurityClassification,
} from './security-classification.enum';

/**
 * Ordering used for downward inheritance. "normal" is treated as the legacy
 * alias of INTERNAL; SECRET sits between CONFIDENTIAL and TOP_SECRET.
 */
export const CLASSIFICATION_RANK: Record<SecurityClassification, number> = {
  [SecurityClassification.UNCLASSIFIED]: 0,
  [SecurityClassification.PUBLIC]: 0,
  [SecurityClassification.INTERNAL]: 1,
  [SecurityClassification.RESTRICTED]: 2,
  [SecurityClassification.CONFIDENTIAL]: 3,
  [SecurityClassification.SECRET]: 4,
  [SecurityClassification.TOP_SECRET]: 5,
};

const CLASSIFICATION_ALIASES: Record<string, SecurityClassification> = {
  normal: SecurityClassification.INTERNAL,
  standard: SecurityClassification.INTERNAL,
  restricted: SecurityClassification.RESTRICTED,
  internal: SecurityClassification.INTERNAL,
  confidential: SecurityClassification.CONFIDENTIAL,
  secret: SecurityClassification.SECRET,
  top_secret: SecurityClassification.TOP_SECRET,
  topsecret: SecurityClassification.TOP_SECRET,
  unclassified: SecurityClassification.UNCLASSIFIED,
  public: SecurityClassification.PUBLIC,
};

/** Normalize legacy aliases (for example "normal") without widening access. */
export function normalizeClassification(
  value?: string | null,
): SecurityClassification | undefined {
  if (!value) {
    return undefined;
  }

  return CLASSIFICATION_ALIASES[value.trim().toLowerCase()];
}

export function classificationRank(
  classification: SecurityClassification,
): number {
  return CLASSIFICATION_RANK[classification] ?? CLASSIFICATION_RANK[SecurityClassification.INTERNAL];
}

/** Pure comparison used by inheritance and downward-protection checks. */
export function isClassificationAtLeast(
  parent: SecurityClassification,
  child: SecurityClassification,
): boolean {
  return classificationRank(child) >= classificationRank(parent);
}

/** Returns the stricter of two classifications using the central ranking. */
export function stricterClassification(
  left: SecurityClassification,
  right: SecurityClassification,
): SecurityClassification {
  return classificationRank(left) >= classificationRank(right) ? left : right;
}

/** Single source of truth for the top-secret visibility boundary. */
export function isTopSecretClassification(
  classification: SecurityClassification,
): boolean {
  return classification === SecurityClassification.TOP_SECRET;
}

/**
 * Enforce downward inheritance: a child classification can equal or exceed
 * its parent, but can never be looser.
 */
export function assertClassificationAtLeast(
  parent: SecurityClassification,
  child: SecurityClassification,
  label = 'Classification',
): void {
  if (!isClassificationAtLeast(parent, child)) {
    throw new BadRequestException(
      `${label} must be equal to or stricter than the parent classification (${parent}).`,
    );
  }
}

export function isSensitiveClassification(
  classification: SecurityClassification,
): boolean {
  return SENSITIVE_CLASSIFICATIONS.includes(classification);
}
