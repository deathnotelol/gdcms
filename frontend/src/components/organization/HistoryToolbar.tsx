import type { ReactNode } from 'react';

import { COPY, t } from '../../lib/i18n';
import { Field } from '../ui';
import {
  ProgressiveFilterBar,
  type ActiveFilterChip,
} from './ProgressiveFilters';

/** Compact, progressive toolbar shared by the organization history panels. */
export function HistoryToolbar({
  search,
  quickFilters,
  advancedFilters,
  activeFilters,
  onClearAll,
  onResetAdvanced,
  mine,
  onMineChange,
  mineLabel = t("ကျွန်ုပ်၏ မှတ်တမ်း"),
  actions,
}: {
  search: ReactNode;
  quickFilters?: ReactNode;
  advancedFilters: ReactNode;
  activeFilters: Array<ActiveFilterChip | null | false | undefined>;
  onClearAll: () => void;
  onResetAdvanced: () => void;
  mine: boolean;
  onMineChange: (mine: boolean) => void;
  mineLabel?: string;
  actions?: ReactNode;
}) {
  return (
    <ProgressiveFilterBar
      search={search}
      quickFilters={
        <>
          <button
            type="button"
            className={`button ${mine ? 'button-primary' : 'button-secondary'} quick-mine-toggle`}
            aria-pressed={mine}
            onClick={() => onMineChange(!mine)}
          >
            {mineLabel}
          </button>
          {quickFilters}
        </>
      }
      advancedFilters={advancedFilters}
      activeFilters={activeFilters}
      onClearAll={onClearAll}
      onResetAdvanced={onResetAdvanced}
      actions={actions}
    />
  );
}

/** Pagination fields kept inside the advanced panel to preserve behavior. */
export function HistoryPagingFields({
  page,
  limit,
  onPageChange,
  onLimitChange,
}: {
  page: number;
  limit: number;
  onPageChange: (page: number) => void;
  onLimitChange: (limit: number) => void;
}) {
  return (
    <>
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
    </>
  );
}
