import 'reflect-metadata';

import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { SecurityClassification } from '../security-classification.enum';
import { CaseQueryDto } from './dto/case-query.dto/case-query.dto';
import { CaseManagementService } from './case-management.service';

describe('CaseQueryDto additional Case filters', () => {
  it('accepts and transforms all four optional filters', () => {
    const dto = plainToInstance(CaseQueryDto, {
      case_type_id: '12',
      classification: 'confidential',
      numbering_year: '2026',
      sequence_no: '38',
    });

    expect(dto.case_type_id).toBe(12);
    expect(dto.numbering_year).toBe(2026);
    expect(dto.sequence_no).toBe(38);
    expect(dto.classification).toBe(SecurityClassification.CONFIDENTIAL);
    expect(validateSync(dto)).toHaveLength(0);
  });

  it('allows all four filters to be omitted', () => {
    const dto = plainToInstance(CaseQueryDto, {});
    expect(validateSync(dto)).toHaveLength(0);
  });

  it.each([
    ['case_type_id', '0'],
    ['case_type_id', '1.5'],
    ['numbering_year', '-1'],
    ['numbering_year', '2026.5'],
    ['sequence_no', '0'],
    ['sequence_no', '2.25'],
    ['sequence_no', 'not-a-number'],
  ])('rejects invalid numeric filter %s=%s', (field, value) => {
    const dto = plainToInstance(CaseQueryDto, { [field]: value });
    expect(validateSync(dto).length).toBeGreaterThan(0);
  });

  it('rejects a classification outside the enum', () => {
    const dto = plainToInstance(CaseQueryDto, {
      classification: 'ultra_secret',
    });
    expect(validateSync(dto).length).toBeGreaterThan(0);
  });
});

describe('Case list domain QueryBuilder filters', () => {
  function applyFilters(query: Partial<CaseQueryDto>) {
    const qb: any = { andWhere: jest.fn() };
    qb.andWhere.mockReturnValue(qb);
    (CaseManagementService.prototype as any).applyCaseDomainFilters.call(
      {},
      qb,
      query,
    );
    return qb;
  }

  it('adds parameterized predicates for all four filters', () => {
    const qb = applyFilters({
      case_type_id: 12,
      classification: SecurityClassification.CONFIDENTIAL,
      numbering_year: 2026,
      sequence_no: 38,
    });

    expect(qb.andWhere).toHaveBeenCalledTimes(4);
    expect(qb.andWhere).toHaveBeenNthCalledWith(
      1,
      'caseRecord.case_type_id = :filterCaseTypeId',
      { filterCaseTypeId: 12 },
    );
    expect(qb.andWhere).toHaveBeenNthCalledWith(
      2,
      'caseRecord.classification = :filterCaseClassification',
      { filterCaseClassification: SecurityClassification.CONFIDENTIAL },
    );
    expect(qb.andWhere).toHaveBeenNthCalledWith(
      3,
      'caseRecord.numbering_year = :filterCaseNumberingYear',
      { filterCaseNumberingYear: 2026 },
    );
    expect(qb.andWhere).toHaveBeenNthCalledWith(
      4,
      'caseRecord.sequence_no = :filterCaseSequenceNo',
      { filterCaseSequenceNo: 38 },
    );
  });

  it('does not add any domain predicate when the filters are omitted', () => {
    const qb = applyFilters({});
    expect(qb.andWhere).not.toHaveBeenCalled();
  });
});
