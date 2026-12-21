import { useId, useState, type ReactNode } from 'react';

import { t } from '../../lib/i18n';
import { Field, FilterBar } from '../ui';

export interface ActiveFilterChip {
  key: string;
  label: string;
  value: string;
  onClear: () => void;
}

/** Builds a chip only when a filter has a meaningful value. */
export function filterChip(
  key: string,
  label: string,
  value: string | number | null | undefined,
  onClear: () => void,
): ActiveFilterChip | null {
  const normalized = String(value ?? '').trim();
  return normalized
    ? { key, label, value: normalized, onClear }
    : null;
}

/** Human-readable label for a directory user projected into filter options. */
export function directoryUserLabel(
  user: { fullName?: string; username?: string } | undefined,
  fallback: string,
): string {
  return user?.fullName || user?.username || fallback;
}

/** Client-side record search used by the compact workspace tables. */
export function matchesQuickSearch(
  values: Array<string | number | null | undefined>,
  query: string,
): boolean {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) {
    return true;
  }
  return values.some((value) =>
    String(value ?? '').toLocaleLowerCase().includes(needle),
  );
}

export function QuickSearchField({
  id,
  value,
  onChange,
  hint,
  placeholder,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  placeholder?: string;
}) {
  const hintId = useId();
  const scopeHint = t("လက်ရှိ စာမျက်နှာတွင်သာ ရှာဖွေပါသည်");
  const description = hint ? `${hint} · ${scopeHint}` : scopeHint;
  return (
    <Field label={t("ရှာဖွေရန်")} htmlFor={id}>
      <input
        id={id}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder ?? t("မှတ်တမ်းတွင် ရှာဖွေရန်")}
        aria-describedby={hintId}
      />
      <span id={hintId} className="org-visually-hidden">
        {description}
      </span>
    </Field>
  );
}

/**
 * Shared progressive-disclosure toolbar: search and a few quick filters stay
 * visible while secondary filters live behind an explicit advanced panel.
 * Filter values are applied by their owning controls; Apply only collapses the
 * panel so query and pagination behavior remain unchanged.
 */
export function ProgressiveFilterBar({
  search,
  quickFilters,
  advancedFilters,
  activeFilters,
  onClearAll,
  onResetAdvanced,
  actions,
  advancedLabel,
}: {
  search: ReactNode;
  quickFilters?: ReactNode;
  advancedFilters: ReactNode;
  activeFilters: Array<ActiveFilterChip | null | false | undefined>;
  onClearAll: () => void;
  onResetAdvanced: () => void;
  actions?: ReactNode;
  advancedLabel?: string;
}) {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const panelId = `advanced-filters-${useId()}`;
  const chips = activeFilters.filter(
    (chip): chip is ActiveFilterChip => Boolean(chip),
  );

  return (
    <section className="progressive-filters" aria-label={t("စစ်ထုတ်မှုများ")}>
      <FilterBar
        variant="workspace"
        actions={
          <>
            <button
              type="button"
              className="button button-secondary"
              aria-expanded={advancedOpen}
              aria-controls={panelId}
              onClick={() => setAdvancedOpen((current) => !current)}
            >
              {advancedLabel ?? t("အဆင့်မြင့် စစ်ထုတ်မှုများ")}
              <span aria-hidden="true" className="filter-disclosure-caret">
                {advancedOpen ? '⌃' : '⌄'}
              </span>
            </button>
            {actions}
          </>
        }
      >
        <div className="filter-search-slot">{search}</div>
        {quickFilters ? (
          <div className="filter-quick-slot">{quickFilters}</div>
        ) : null}
      </FilterBar>

      {chips.length > 0 ? (
        <div className="filter-summary" aria-live="polite">
          <span className="filter-count">
            {t("သုံးထားသော စစ်ထုတ်မှုများ")} <strong>{chips.length}</strong>
          </span>
          {chips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              className="filter-chip"
              onClick={chip.onClear}
              title={`${chip.label}: ${chip.value}`}
              aria-label={`${t("ဖယ်ရှားရန်")} ${chip.label}: ${chip.value}`}
            >
              <span className="filter-chip-label">{chip.label}</span>
              <span className="filter-chip-value">{chip.value}</span>
              <span aria-hidden="true" className="filter-chip-clear">×</span>
            </button>
          ))}
          <button
            type="button"
            className="button button-ghost button-small filter-clear-all"
            onClick={onClearAll}
          >
            {t("အားလုံး ရှင်းလင်းပါ")}
          </button>
        </div>
      ) : null}

      {advancedOpen ? (
        <div id={panelId} className="advanced-filter-panel">
          <div className="advanced-filter-fields">{advancedFilters}</div>
          <div className="advanced-filter-actions">
            <button
              type="button"
              className="button button-secondary"
              onClick={onResetAdvanced}
            >
              {t("စစ်ထုတ်မှုများ ပြန်လည်သတ်မှတ်ရန်")}
            </button>
            <button
              type="button"
              className="button button-primary"
              onClick={() => setAdvancedOpen(false)}
            >
              {t("စစ်ထုတ်မှုများ သုံးပါ")}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
