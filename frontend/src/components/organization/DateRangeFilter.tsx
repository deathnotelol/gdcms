import { Field } from '../ui';
import { validateDateRange } from '../../lib/date';
import { COPY } from '../../lib/i18n';

export function DateRangeFilter({
  fromDate,
  toDate,
  onChange,
  onReset,
  idPrefix,
}: {
  fromDate: string;
  toDate: string;
  onChange: (range: { fromDate: string; toDate: string }) => void;
  onReset: () => void;
  idPrefix: string;
}) {
  const validation = validateDateRange({ fromDate, toDate });

  return (
    <>
      <Field
        label={COPY.fromDate}
        htmlFor={`${idPrefix}-from`}
        error={validation.error}
      >
        <input
          id={`${idPrefix}-from`}
          type="date"
          value={fromDate}
          onChange={(event) =>
            onChange({ fromDate: event.target.value, toDate })
          }
        />
      </Field>
      <Field label={COPY.toDate} htmlFor={`${idPrefix}-to`}>
        <input
          id={`${idPrefix}-to`}
          type="date"
          value={toDate}
          onChange={(event) =>
            onChange({ fromDate, toDate: event.target.value })
          }
        />
      </Field>
      <button
        type="button"
        className="button button-secondary"
        onClick={onReset}
        disabled={!fromDate && !toDate}
      >
        {COPY.clearDates}
      </button>
    </>
  );
}
