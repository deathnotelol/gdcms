import { t } from '../../lib/i18n';
import type { ReactNode } from 'react';

import { Field, FilterBar } from '../ui';
import { COPY } from '../../lib/i18n';
import { DateRangeFilter } from './DateRangeFilter';

export function HistoryToolbar({
  fromDate,
  toDate,
  onDateChange,
  onDateReset,
  page,
  limit,
  onPageChange,
  onLimitChange,
  mine,
  onMineChange,
  mineLabel = t("ကျွန်ုပ်၏ မှတ်တမ်း"),
  children,
  actions,
}: {
  fromDate: string;
  toDate: string;
  onDateChange: (range: { fromDate: string; toDate: string }) => void;
  onDateReset: () => void;
  page: number;
  limit: number;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: number) => void;
  mine: boolean;
  onMineChange: (mine: boolean) => void;
  mineLabel?: string;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <>
      <FilterBar
        actions={
          <>
            <button
              type="button"
              className={`button ${mine ? 'button-primary' : 'button-secondary'}`}
              onClick={() => {
                onPageChange(1);
                onMineChange(!mine);
              }}
              aria-pressed={mine}
            >
              {mineLabel}
            </button>
            {actions}
          </>
        }
      >
        <DateRangeFilter
          idPrefix="history-range"
          fromDate={fromDate}
          toDate={toDate}
          onChange={(range) => {
            onPageChange(1);
            onDateChange(range);
          }}
          onReset={() => {
            onPageChange(1);
            onDateReset();
          }}
        />
        {children}
        <Field label={COPY.page} htmlFor="history-page">
          <input
            id="history-page"
            type="number"
            min={1}
            value={page}
            onChange={(event) => {
              const next = Number(event.target.value);
              onPageChange(Number.isInteger(next) && next > 0 ? next : 1);
            }}
          />
        </Field>
        <Field label={COPY.rowsPerPage} htmlFor="history-limit">
          <select
            id="history-limit"
            value={limit}
            onChange={(event) => {
              onPageChange(1);
              onLimitChange(Number(event.target.value));
            }}
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
        </Field>
      </FilterBar>
    </>
  );
}
