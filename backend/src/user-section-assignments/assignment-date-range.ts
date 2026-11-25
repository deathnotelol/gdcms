import { BadRequestException } from '@nestjs/common';

/**
 * Shared UTC date validation for assignment/mapping ledger writes (F38/F40).
 *
 * DATETIME columns and all assignment periods are UTC instants. This helper is
 * applied only to new writes; historical rows are read as-is and are never
 * rewritten to satisfy a newer rule. Generated active-uniqueness columns are
 * untouched.
 */
export type AssignmentDateInput = Date | string | null | undefined;

export interface ResolvedAssignmentDateRange {
  startDate: Date;
  endDate: Date | null;
}

function parseUtcInstant(value: Date | string, fieldName: string): Date {
  let parsed: Date;

  if (value instanceof Date) {
    parsed = value;
  } else if (typeof value === 'string' && value.trim()) {
    parsed = new Date(value);
  } else {
    throw new BadRequestException(`${fieldName} must be a valid UTC datetime.`);
  }

  const time = parsed.getTime();

  if (!Number.isFinite(time)) {
    throw new BadRequestException(`${fieldName} must be a valid UTC datetime.`);
  }

  return new Date(time);
}

/** end_date must be null or greater than or equal to start_date (UTC). */
export function assertValidAssignmentDateRange(
  startDate: Date,
  endDate: Date | null | undefined,
): void {
  const start = parseUtcInstant(startDate, 'start_date').getTime();
  const end =
    endDate === null || endDate === undefined
      ? null
      : parseUtcInstant(endDate, 'end_date').getTime();

  if (end !== null && end < start) {
    throw new BadRequestException(
      'end_date must be null or greater than or equal to start_date.',
    );
  }
}

/**
 * Resolve optional DTO/service date inputs for a new active ledger row.
 *
 * - omitted start_date/end_date keep the existing behavior (start now, no end);
 * - a future start_date is rejected, so generated active-uniqueness columns
 *   cannot be bypassed by pre-dating "active" state into the future;
 * - end_date is validated against start_date and preserved when supplied.
 */
export function resolveAssignmentDateRange(
  startDateInput: AssignmentDateInput,
  endDateInput: AssignmentDateInput,
  now: Date = new Date(),
): ResolvedAssignmentDateRange {
  const nowTime = now.getTime();
  if (!Number.isFinite(nowTime)) {
    throw new BadRequestException('A valid UTC reference time is required.');
  }

  const startDate =
    startDateInput === null || startDateInput === undefined
      ? new Date(nowTime)
      : parseUtcInstant(startDateInput, 'start_date');

  if (startDate.getTime() > nowTime) {
    throw new BadRequestException(
      'start_date must not be in the future (UTC).',
    );
  }

  const endDate =
    endDateInput === null || endDateInput === undefined
      ? null
      : parseUtcInstant(endDateInput, 'end_date');

  assertValidAssignmentDateRange(startDate, endDate);

  return { startDate, endDate };
}
