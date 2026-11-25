import { BadRequestException } from '@nestjs/common';

import {
  CLASSIFICATION_RANK,
  assertClassificationAtLeast,
  classificationRank,
  isClassificationAtLeast,
  isTopSecretClassification,
  normalizeClassification,
  stricterClassification,
} from '../security-classification.rules';
import { SecurityClassification } from '../security-classification.enum';

describe('centralized classification rules (F26)', () => {
  it('preserves the canonical ranking exactly', () => {
    expect(CLASSIFICATION_RANK).toEqual({
      [SecurityClassification.UNCLASSIFIED]: 0,
      [SecurityClassification.PUBLIC]: 0,
      [SecurityClassification.INTERNAL]: 1,
      [SecurityClassification.RESTRICTED]: 2,
      [SecurityClassification.CONFIDENTIAL]: 3,
      [SecurityClassification.SECRET]: 4,
      [SecurityClassification.TOP_SECRET]: 5,
    });
    expect(classificationRank(SecurityClassification.SECRET)).toBe(4);
    expect(
      classificationRank('legacy-unknown-value' as SecurityClassification),
    ).toBe(CLASSIFICATION_RANK[SecurityClassification.INTERNAL]);
  });

  it('uses the same comparison for downward-inheritance checks', () => {
    expect(
      isClassificationAtLeast(
        SecurityClassification.CONFIDENTIAL,
        SecurityClassification.TOP_SECRET,
      ),
    ).toBe(true);
    expect(
      isClassificationAtLeast(
        SecurityClassification.SECRET,
        SecurityClassification.CONFIDENTIAL,
      ),
    ).toBe(false);
    expect(() =>
      assertClassificationAtLeast(
        SecurityClassification.RESTRICTED,
        SecurityClassification.INTERNAL,
      ),
    ).toThrow(BadRequestException);
  });

  it('selects the stricter classification without a local rank map', () => {
    expect(
      stricterClassification(
        SecurityClassification.CONFIDENTIAL,
        SecurityClassification.SECRET,
      ),
    ).toBe(SecurityClassification.SECRET);
    expect(
      stricterClassification(
        SecurityClassification.SECRET,
        SecurityClassification.CONFIDENTIAL,
      ),
    ).toBe(SecurityClassification.SECRET);
    expect(
      stricterClassification(
        SecurityClassification.INTERNAL,
        SecurityClassification.INTERNAL,
      ),
    ).toBe(SecurityClassification.INTERNAL);
  });

  it('shares the top-secret visibility boundary', () => {
    expect(isTopSecretClassification(SecurityClassification.TOP_SECRET)).toBe(
      true,
    );
    expect(isTopSecretClassification(SecurityClassification.SECRET)).toBe(
      false,
    );
  });

  it('keeps legacy classification aliases normalized', () => {
    expect(normalizeClassification('normal')).toBe(
      SecurityClassification.INTERNAL,
    );
    expect(normalizeClassification('TOP_SECRET')).toBe(
      SecurityClassification.TOP_SECRET,
    );
  });
});
