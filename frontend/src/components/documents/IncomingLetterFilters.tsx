import { Field, FilterBar } from '../ui';
import { usePhase4Lookups } from '../../hooks/usePhase4Lookups';
import { validateDateRange } from '../../lib/date';
import { classificationLabel } from '../../lib/case-management';
import { COPY, t } from '../../lib/i18n';
import { letterStatusLabel } from '../../lib/step6';
import {
  INCOMING_LETTER_STATUSES,
  SECURITY_CLASSIFICATIONS,
  type IncomingLetterListQuery,
  type IncomingLetterStatus,
  type SecurityClassification,
} from '../../types/documents';

const PAGE_LIMITS = [10, 20, 50, 100] as const;

export function IncomingLetterFilters({
  filters,
  onChange,
  onReset,
  onReload,
}: {
  filters: IncomingLetterListQuery;
  onChange: (patch: Partial<IncomingLetterListQuery>) => void;
  onReset: () => void;
  onReload: () => void;
}) {
  const lookups = usePhase4Lookups();
  const validation = validateDateRange({
    fromDate: filters.fromDate,
    toDate: filters.toDate,
  });

  return (
    <FilterBar
      actions={
        <>
          <button
            type="button"
            className="button button-secondary button-small"
            onClick={() => {
              onReload();
              if (filters.page !== 1) {
                onChange({ page: 1 });
              }
            }}
          >
            {COPY.refresh}
          </button>
          <button
            type="button"
            className="button button-ghost button-small"
            onClick={onReset}
          >
            {t('စစ်ထုတ်မှု ရှင်းလင်းရန်')}
          </button>
        </>
      }
    >
      <Field
        label={t('ရှာဖွေရန် (လက်ရှိ စာမျက်နှာ)')}
        htmlFor="letter-filter-search"
        hint={t('မှတ်ပုံတင်နံပါတ်၊ ပေးပို့သူ သို့မဟုတ် အကြောင်းအရာ')}
      >
        <input
          id="letter-filter-search"
          type="search"
          value={filters.search ?? ''}
          placeholder={t('မှတ်ပုံတင်နံပါတ် သို့မဟုတ် အကြောင်းအရာ')}
          onChange={(event) =>
            onChange({ search: event.target.value, page: 1 })
          }
        />
      </Field>

      <Field label={COPY.status} htmlFor="letter-filter-status">
        <select
          id="letter-filter-status"
          value={filters.status}
          onChange={(event) =>
            onChange({
              status: event.target.value as IncomingLetterStatus | '',
              page: 1,
            })
          }
        >
          <option value="">{t('အခြေအနေ အားလုံး')}</option>
          {INCOMING_LETTER_STATUSES.map((status) => (
            <option key={status} value={status}>
              {letterStatusLabel(status)}
            </option>
          ))}
        </select>
      </Field>

      <Field label={COPY.classification} htmlFor="letter-filter-classification">
        <select
          id="letter-filter-classification"
          value={filters.classification}
          onChange={(event) =>
            onChange({
              classification: event.target.value as SecurityClassification | '',
              page: 1,
            })
          }
        >
          <option value="">{t('အမျိုးအစားခွဲခြားမှု အားလုံး')}</option>
          {SECURITY_CLASSIFICATIONS.map((classification) => (
            <option key={classification} value={classification}>
              {classificationLabel(classification)}
            </option>
          ))}
        </select>
      </Field>

      <Field label={t('ဌာန')} htmlFor="letter-filter-department">
        <select
          id="letter-filter-department"
          value={filters.department_id ?? ''}
          disabled={lookups.loading}
          onChange={(event) =>
            onChange({
              department_id: event.target.value ? Number(event.target.value) : '',
              page: 1,
            })
          }
        >
          <option value="">{t('ဌာန အားလုံး')}</option>
          {lookups.departments.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name} ({department.code})
            </option>
          ))}
        </select>
      </Field>

      <Field label={t('ဌာနခွဲ')} htmlFor="letter-filter-section">
        <select
          id="letter-filter-section"
          value={filters.section_id ?? ''}
          disabled={lookups.loading}
          onChange={(event) =>
            onChange({
              section_id: event.target.value ? Number(event.target.value) : '',
              page: 1,
            })
          }
        >
          <option value="">{t('ဌာနခွဲ အားလုံး')}</option>
          {lookups.sections
            .filter(
              (section) =>
                filters.department_id === '' ||
                section.department_id === filters.department_id,
            )
            .map((section) => (
              <option key={section.id} value={section.id}>
                {section.name} ({section.code})
              </option>
            ))}
        </select>
      </Field>

      <Field label={t('အမှု')} htmlFor="letter-filter-case">
        <select
          id="letter-filter-case"
          value={filters.case_id ?? ''}
          disabled={lookups.loading}
          onChange={(event) =>
            onChange({
              case_id: event.target.value ? Number(event.target.value) : '',
              page: 1,
            })
          }
        >
          <option value="">{t('အမှု အားလုံး')}</option>
          {lookups.cases.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </Field>

      <Field
        label={COPY.fromDate}
        htmlFor="letter-filter-from"
        error={validation.error}
      >
        <input
          id="letter-filter-from"
          type="date"
          value={filters.fromDate}
          onChange={(event) =>
            onChange({ fromDate: event.target.value, page: 1 })
          }
        />
      </Field>

      <Field label={COPY.toDate} htmlFor="letter-filter-to">
        <input
          id="letter-filter-to"
          type="date"
          value={filters.toDate}
          onChange={(event) =>
            onChange({ toDate: event.target.value, page: 1 })
          }
        />
      </Field>

      <Field label={COPY.rowsPerPage} htmlFor="letter-filter-limit">
        <select
          id="letter-filter-limit"
          value={filters.limit}
          onChange={(event) =>
            onChange({ limit: Number(event.target.value), page: 1 })
          }
        >
          {PAGE_LIMITS.map((limit) => (
            <option key={limit} value={limit}>
              {limit}
            </option>
          ))}
        </select>
      </Field>
    </FilterBar>
  );
}
