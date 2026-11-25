import { t } from './i18n';
/**
 * UTC storage / Asia/Yangon display helpers.
 *
 * Backend timestamps are UTC ISO strings. Every user-facing date in GDCMS must
 * be converted with Intl using the `Asia/Yangon` time zone (UTC+06:30).
 */
import { getLocale } from './i18n';

export const DISPLAY_TIME_ZONE = 'Asia/Yangon';
/** Burmese labels with Latin numerals for stable record/date references. */
export const DISPLAY_LOCALE = 'my-MM-u-nu-latn';
const EN_DISPLAY_LOCALE = 'en-GB';

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIMEZONE_SUFFIX_PATTERN = /(?:Z|[+-]\d{2}:?\d{2})$/i;

export type DateInput = string | number | Date | null | undefined;

export interface DateRangeInput {
  fromDate?: string | null;
  toDate?: string | null;
}

export interface ValidatedDateRange {
  fromDate?: string;
  toDate?: string;
  error?: string;
}

/** Parse UTC dates safely, including date-only strings from filter inputs. */
export function parseUtcDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : new Date(value.getTime());
  }

  if (typeof value === 'number') {
    const numericDate = new Date(value);
    return Number.isNaN(numericDate.getTime()) ? null : numericDate;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  if (DATE_ONLY_PATTERN.test(trimmed)) {
    const day = new Date(`${trimmed}T00:00:00.000Z`);
    return Number.isNaN(day.getTime()) ? null : day;
  }

  const isoLike = trimmed.replace(' ', 'T');
  const normalized = TIMEZONE_SUFFIX_PATTERN.test(isoLike)
    ? isoLike
    : `${isoLike}Z`;
  const parsed = new Date(normalized);

  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatter(
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat(
    getLocale() === 'en' ? EN_DISPLAY_LOCALE : DISPLAY_LOCALE,
    {
      timeZone: DISPLAY_TIME_ZONE,
      ...options,
    },
  );
}

function dateTimeFormatter(includeSeconds: boolean): Intl.DateTimeFormat {
  return formatter({
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {}),
    hour12: false,
  });
}

/** e.g. "23 Nov 2026, 10:45 MMT" */
export function formatUtcDateTime(
  value: DateInput,
  options: { includeSeconds?: boolean; withZone?: boolean } = {},
): string {
  const date = parseUtcDate(value);
  if (!date) {
    return '—';
  }

  const formatted = dateTimeFormatter(Boolean(options.includeSeconds)).format(
    date,
  );
  return options.withZone === false ? formatted : `${formatted} MMT`;
}

/** e.g. "23 Nov 2026" */
export function formatUtcDate(value: DateInput): string {
  const date = parseUtcDate(value);
  if (!date) {
    return '—';
  }

  return formatter({ day: '2-digit', month: 'short', year: 'numeric' }).format(
    date,
  );
}

/** e.g. "10:45 MMT" */
export function formatUtcTime(
  value: DateInput,
  options: { includeSeconds?: boolean } = {},
): string {
  const date = parseUtcDate(value);
  if (!date) {
    return '—';
  }

  const formatted = formatter({
    hour: '2-digit',
    minute: '2-digit',
    ...(options.includeSeconds ? { second: '2-digit' } : {}),
    hour12: false,
  }).format(date);

  return `${formatted} MMT`;
}

/** Convert a UTC timestamp to a `YYYY-MM-DD` value for date inputs. */
export function toUtcDateInputValue(value: DateInput): string {
  const date = parseUtcDate(value);
  return date ? date.toISOString().slice(0, 10) : '';
}

export function isValidIsoDate(value: string): boolean {
  if (!DATE_ONLY_PATTERN.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

/** Validate strict `YYYY-MM-DD` ranges before calling date-filtered endpoints. */
export function validateDateRange(range: DateRangeInput): ValidatedDateRange {
  const fromDate = range.fromDate?.trim() || undefined;
  const toDate = range.toDate?.trim() || undefined;

  if (!fromDate && !toDate) {
    return {};
  }

  if (fromDate && !isValidIsoDate(fromDate)) {
    return { error: t("စတင်ရက်သည် YYYY-MM-DD ပုံစံဖြစ်ရပါမည်။") };
  }

  if (toDate && !isValidIsoDate(toDate)) {
    return { error: t("ဆုံးရက်သည် YYYY-MM-DD ပုံစံဖြစ်ရပါမည်။") };
  }

  if (fromDate && toDate && fromDate > toDate) {
    return { error: t("စတင်ရက်သည် ဆုံးရက်မတိုင်မီ သို့မဟုတ် ထိုရက်တွင် ဖြစ်ရပါမည်။") };
  }

  return { fromDate, toDate };
}

/** Build UTC exclusive bounds: [start of fromDate, start of day after toDate). */
export function buildUtcDayBounds(
  fromDate: string,
  toDate: string,
): { dayStartUtc: string; dayEndExclusiveUtc: string } | null {
  const validated = validateDateRange({ fromDate, toDate });
  if (!validated.fromDate || !validated.toDate || validated.error) {
    return null;
  }

  const nextDay = new Date(`${validated.toDate}T00:00:00.000Z`);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);

  return {
    dayStartUtc: `${validated.fromDate}T00:00:00.000Z`,
    dayEndExclusiveUtc: nextDay.toISOString(),
  };
}

/** Query params accepted by the backend (camelCase alias avoids conflicts). */
export function buildDateRangeQuery(
  range: DateRangeInput,
): { fromDate?: string; toDate?: string } {
  const validated = validateDateRange(range);
  return {
    ...(validated.fromDate ? { fromDate: validated.fromDate } : {}),
    ...(validated.toDate ? { toDate: validated.toDate } : {}),
  };
}

export function formatDateRangeLabel(range: DateRangeInput): string {
  const validated = validateDateRange(range);
  if (validated.error) {
    return validated.error;
  }
  if (!validated.fromDate && !validated.toDate) {
    return t("ရက်စွဲအားလုံး");
  }
  return t("{p0} မှ {p1} (UTC)", { p0: validated.fromDate ?? '…', p1: validated.toDate ?? '…' });
}
