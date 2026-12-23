import 'reflect-metadata';

import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { CaseQueryDto } from './dto/case-query.dto/case-query.dto';
import { CaseManagementService } from './case-management.service';

describe('CaseQueryDto optional Case filters', () => {
  it('accepts and transforms Case type and numbering filters', () => {
    const dto = plainToInstance(CaseQueryDto, {
      case_type_id: '12',
      numbering_year: '2026',
      sequence_no: '38',
    });

    expect(dto.case_type_id).toBe(12);
    expect(dto.numbering_year).toBe(2026);
    expect(dto.sequence_no).toBe(38);
    expect(validateSync(dto)).toHaveLength(0);
  });

  it('allows all optional filters to be omitted', () => {
    const dto = plainToInstance(CaseQueryDto, {});
    expect(validateSync(dto)).toHaveLength(0);
  });

  it.each([
    ['case_type_id', '0'],
    ['case_type_id', '2.25'],
    ['case_type_id', 'not-a-number'],
    ['numbering_year', '0'],
    ['numbering_year', '2.25'],
    ['numbering_year', 'not-a-number'],
    ['sequence_no', '0'],
    ['sequence_no', '2.25'],
    ['sequence_no', 'not-a-number'],
  ])('rejects invalid numeric filter %s=%s', (field, value) => {
    const dto = plainToInstance(CaseQueryDto, { [field]: value });
    expect(validateSync(dto).length).toBeGreaterThan(0);
  });

  it('does not accept Classification as a Case container filter', () => {
    const dto = plainToInstance(CaseQueryDto, {
      classification: 'confidential',
    });
    expect(validateSync(dto, { whitelist: true, forbidNonWhitelisted: true }).length)
      .toBeGreaterThan(0);
  });
});

describe('Case list domain QueryBuilder filters', () => {
  function applyFilters(query: Partial<CaseQueryDto>) {
    const qb: any = { andWhere: jest.fn() };
    qb.andWhere.mockReturnValue(qb);
    (CaseManagementService.prototype as any).applyCaseDomainFilters.call(
      {} as any,
      qb,
      query,
    );
    return qb;
  }

  it('adds parameterized predicates for Case type and numbering filters only', () => {
    const qb = applyFilters({
      case_type_id: 12,
      numbering_year: 2026,
      sequence_no: 38,
    });

    expect(qb.andWhere).toHaveBeenCalledTimes(3);
    expect(qb.andWhere).toHaveBeenNthCalledWith(
      1,
      'caseRecord.case_type_id = :filterCaseTypeId',
      { filterCaseTypeId: 12 },
    );
    expect(qb.andWhere).toHaveBeenNthCalledWith(
      2,
      'caseRecord.numbering_year = :filterCaseNumberingYear',
      { filterCaseNumberingYear: 2026 },
    );
    expect(qb.andWhere).toHaveBeenNthCalledWith(
      3,
      'caseRecord.sequence_no = :filterCaseSequenceNo',
      { filterCaseSequenceNo: 38 },
    );
  });
});
