import 'reflect-metadata';

import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import {
  assertValidAssignmentDateRange,
  resolveAssignmentDateRange,
} from './assignment-date-range';
import { InitialSectionAssignmentDto } from './dto/initial-section-assignment.dto/initial-section-assignment.dto';
import { UserSectionAssignmentsService } from './user-section-assignments.service';

describe('assignment date hardening (F38/F40)', () => {
  const referenceNow = new Date('2026-11-23T10:00:00.000Z');

  it('keeps current behavior when no start_date is supplied', () => {
    const resolved = resolveAssignmentDateRange(
      undefined,
      undefined,
      referenceNow,
    );

    expect(resolved.startDate.toISOString()).toBe('2026-11-23T10:00:00.000Z');
    expect(resolved.endDate).toBeNull();
  });

  it('accepts a backdated active start_date', () => {
    const resolved = resolveAssignmentDateRange(
      '2026-11-22T08:30:00.000Z',
      undefined,
      referenceNow,
    );

    expect(resolved.startDate.toISOString()).toBe('2026-11-22T08:30:00.000Z');
  });

  it('rejects a future-dated active start_date', () => {
    expect(() =>
      resolveAssignmentDateRange(
        '2026-11-23T10:00:01.000Z',
        undefined,
        referenceNow,
      ),
    ).toThrow(BadRequestException);
  });

  it('rejects an end_date earlier than start_date', () => {
    expect(() =>
      assertValidAssignmentDateRange(
        new Date('2026-11-23T10:00:00.000Z'),
        new Date('2026-11-22T10:00:00.000Z'),
      ),
    ).toThrow(/end_date must be null or greater than or equal to start_date/);
  });

  it('rejects malformed start_date values at the DTO boundary', async () => {
    const dto = plainToInstance(InitialSectionAssignmentDto, {
      user_id: 1,
      section_id: 2,
      reason: 'initial setup',
      start_date: 'not-a-date',
    });

    const errors = await validate(dto);

    expect(errors.some((error) => error.property === 'start_date')).toBe(true);
  });

  it('uses exclusive UTC day boundaries for history filters', () => {
    const service = new UserSectionAssignmentsService(
      {} as any,
      {} as any,
      {} as any,
    );

    expect((service as any).parseUtcDay('2026-11-23', 'from_date')).toEqual({
      dayStartUtc: '2026-11-23 00:00:00',
      dayEndExclusiveUtc: '2026-11-24 00:00:00',
    });
  });

  it('rejects reversed and conflicting UTC date ranges', () => {
    const service = new UserSectionAssignmentsService(
      {} as any,
      {} as any,
      {} as any,
    );
    const queryBuilder = { andWhere: jest.fn().mockReturnThis() };

    expect(() =>
      (service as any).applyDateFilters(queryBuilder, {
        from_date: '2026-11-24',
        to_date: '2026-11-23',
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      (service as any).applyDateFilters(queryBuilder, {
        from_date: '2026-11-23',
        fromDate: '2026-11-24',
      }),
    ).toThrow(/Conflicting values/);
  });
});
