import 'reflect-metadata';

import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { CaseFileQueryDto } from './case-management/dto/case-file-query.dto/case-file-query.dto';
import { CaseQueryDto } from './case-management/dto/case-query.dto/case-query.dto';
import { SecurityClassification } from './security-classification.enum';
import { toSafeStep6CaseFileSummary } from './document-access/step6-shared.mapper';
import { DocumentQueryDto } from './documents/dto/document-query.dto/document-query.dto';
import { buildEscapedLikePattern } from './query-text-filter.util';

type DtoType = new () => object;

function expectValid<T extends object>(
  type: new () => T,
  plain: Record<string, unknown>,
): T {
  const dto = plainToInstance(type, plain);
  expect(validateSync(dto)).toEqual([]);
  return dto;
}

const overlongCases: Array<[DtoType, string, number]> = [
  [CaseQueryDto, 'case_number', 101],
  [CaseQueryDto, 'title', 256],
  [CaseFileQueryDto, 'file_number', 101],
  [CaseFileQueryDto, 'file_name', 256],
  [DocumentQueryDto, 'case_number', 101],
  [DocumentQueryDto, 'case_file_number', 101],
  [DocumentQueryDto, 'title', 256],
  [DocumentQueryDto, 'original_filename', 256],
];

describe('Phase 4 workflow list text filters', () => {
  it('accepts and trims Case list text filters', () => {
    const dto = expectValid(CaseQueryDto, {
      case_number: '  GDCMS/2026/000001  ',
      title: '  Boundary dispute  ',
    });

    expect(dto.case_number).toBe('GDCMS/2026/000001');
    expect(dto.title).toBe('Boundary dispute');
  });

  it('accepts and trims Case File list text filters', () => {
    const dto = expectValid(CaseFileQueryDto, {
      file_number: '  GDCMS/2026/000001/01  ',
      file_name: '  Survey report  ',
    });

    expect(dto.file_number).toBe('GDCMS/2026/000001/01');
    expect(dto.file_name).toBe('Survey report');
  });

  it('accepts canonical and legacy Case File classification filters', () => {
    const canonical = expectValid(CaseFileQueryDto, {
      classification: 'confidential',
    });
    const legacy = expectValid(CaseFileQueryDto, { classification: 'normal' });

    expect(canonical.classification).toBe(SecurityClassification.CONFIDENTIAL);
    expect(legacy.classification).toBe(SecurityClassification.INTERNAL);
  });

  it('accepts and trims all Document list text filters', () => {
    const dto = expectValid(DocumentQueryDto, {
      case_number: '  GDCMS/2026/000001  ',
      case_file_number: '  GDCMS/2026/000001/01  ',
      title: '  Routing note  ',
      original_filename: '  note.pdf  ',
    });

    expect(dto.case_number).toBe('GDCMS/2026/000001');
    expect(dto.case_file_number).toBe('GDCMS/2026/000001/01');
    expect(dto.title).toBe('Routing note');
    expect(dto.original_filename).toBe('note.pdf');
  });

  it.each(overlongCases)(
    'rejects overlong text filters (%p.%p)',
    (type, property, length) => {
      const errors = validateSync(
        plainToInstance(type, { [property]: 'x'.repeat(length) }),
      );

      expect(errors.some((error) => error.property === property)).toBe(true);
    },
  );

  it('escapes LIKE wildcards and normalizes search text', () => {
    expect(buildEscapedLikePattern(' A%b_c!d ')).toBe('%a!%b!_c!!d%');
  });
});

describe('Step 6 Case File summary mapping', () => {
  const baseCaseFile = {
    id: 7,
    case_id: 3,
    file_reference: 'LEGACY-REF',
    file_name: 'Annex A',
    status: 'active',
  };

  it('maps the canonical file_number when present', () => {
    const mapped = toSafeStep6CaseFileSummary({
      ...baseCaseFile,
      file_number: 'GDCMS/2026/000003/01',
    });

    expect(mapped?.file_number).toBe('GDCMS/2026/000003/01');
  });

  it('falls back to file_reference when file_number is missing', () => {
    expect(toSafeStep6CaseFileSummary(baseCaseFile)?.file_number).toBe(
      'LEGACY-REF',
    );
    expect(
      toSafeStep6CaseFileSummary({ ...baseCaseFile, file_number: null })
        ?.file_number,
    ).toBe('LEGACY-REF');
  });

  it('does not expose storage or checksum fields beyond the allow-list', () => {
    const mapped = toSafeStep6CaseFileSummary({
      ...baseCaseFile,
      file_number: 'GDCMS/2026/000003/01',
      storage_key: 'secret/key',
      storage_bucket: 'secret-bucket',
      sha256_checksum: 'deadbeef',
    });

    expect(mapped).not.toHaveProperty('storage_key');
    expect(mapped).not.toHaveProperty('storage_bucket');
    expect(mapped).not.toHaveProperty('sha256_checksum');
  });
});
