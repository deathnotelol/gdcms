import { Field, FilterBar } from '../ui';
import { useDocumentOptions } from '../../hooks/useDocumentOptions';
import { validateDateRange } from '../../lib/date';
import { classificationLabel } from '../../lib/case-management';
import { COPY, t } from '../../lib/i18n';
import {
  DOCUMENT_STATUSES,
  SECURITY_CLASSIFICATIONS,
  type DocumentListQuery,
  type DocumentStatus,
  type SecurityClassification,
} from '../../types/documents';

const PAGE_LIMITS = [10, 20, 50, 100] as const;

const STATUS_LABELS: Record<DocumentStatus, string> = {
  active: t('အသက်ဝင်'),
  archived: t('မော်ကွန်းတင်'),
};

export function DocumentFilters({
  filters,
  onChange,
  onReset,
  onReload,
  optionsEnabled = true,
}: {
  filters: DocumentListQuery;
  onChange: (patch: Partial<DocumentListQuery>) => void;
  onReset: () => void;
  onReload: () => void;
  optionsEnabled?: boolean;
}) {
  const validation = validateDateRange({
    fromDate: filters.fromDate,
    toDate: filters.toDate,
  });
  const options = useDocumentOptions(optionsEnabled);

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
        label={t('အမှုနံပါတ်ဖြင့် ရှာဖွေရန်')}
        htmlFor="doc-filter-case-number"
      >
        <input
          id="doc-filter-case-number"
          type="search"
          value={filters.case_number ?? ''}
          placeholder={t('အမှုနံပါတ်')}
          onChange={(event) =>
            onChange({ case_number: event.target.value, page: 1 })
          }
        />
      </Field>

      <Field
        label={t('အမှုဖိုင်နံပါတ်ဖြင့် ရှာဖွေရန်')}
        htmlFor="doc-filter-file-number"
      >
        <input
          id="doc-filter-file-number"
          type="search"
          value={filters.case_file_number ?? ''}
          placeholder={t('ဖိုင်နံပါတ်')}
          onChange={(event) =>
            onChange({ case_file_number: event.target.value, page: 1 })
          }
        />
      </Field>

      <Field
        label={t('စာရွက်စာတမ်းခေါင်းစဉ်ဖြင့် ရှာဖွေရန်')}
        htmlFor="doc-filter-title"
      >
        <input
          id="doc-filter-title"
          type="search"
          value={filters.title ?? ''}
          placeholder={t('စာရွက်စာတမ်းခေါင်းစဉ်')}
          onChange={(event) => onChange({ title: event.target.value, page: 1 })}
        />
      </Field>

      <Field
        label={t('မူရင်းဖိုင်အမည်ဖြင့် ရှာဖွေရန်')}
        htmlFor="doc-filter-original-name"
      >
        <input
          id="doc-filter-original-name"
          type="search"
          value={filters.original_filename ?? ''}
          placeholder={t('မူရင်း ဖိုင်အမည်')}
          onChange={(event) =>
            onChange({ original_filename: event.target.value, page: 1 })
          }
        />
      </Field>

      <Field label={COPY.classification} htmlFor="doc-filter-classification">
        <select
          id="doc-filter-classification"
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

      <Field label={COPY.status} htmlFor="doc-filter-status">
        <select
          id="doc-filter-status"
          value={filters.status}
          onChange={(event) =>
            onChange({
              status: event.target.value as DocumentStatus | '',
              page: 1,
            })
          }
        >
          <option value="">{t('အခြေအနေ အားလုံး')}</option>
          {DOCUMENT_STATUSES.map((status) => (
            <option key={status} value={status}>
              {STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </Field>

      <Field
        label={t('အမှု')}
        htmlFor="doc-filter-case"
        error={options.error}
        hint={options.loading ? t('ရွေးချယ်စရာများ တင်နေသည်') : undefined}
      >
        <select
          id="doc-filter-case"
          value={filters.case_id}
          disabled={options.loading}
          onChange={(event) =>
            onChange({ case_id: event.target.value ? Number(event.target.value) : '', page: 1 })
          }
        >
          <option value="">{t('အမှုအားလုံး')}</option>
          {options.cases.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </Field>

      <Field
        label={t('အမှုဖိုင်')}
        htmlFor="doc-filter-case-file"
        error={options.error}
      >
        <select
          id="doc-filter-case-file"
          value={filters.case_file_id}
          disabled={options.loading}
          onChange={(event) =>
            onChange({
              case_file_id: event.target.value ? Number(event.target.value) : '',
              page: 1,
            })
          }
        >
          <option value="">{t('အမှုဖိုင်အားလုံး')}</option>
          {options.caseFiles
            .filter(
              (item) =>
                filters.case_id === '' || item.caseId === filters.case_id,
            )
            .map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
        </select>
      </Field>

      <Field
        label={t('Incoming Letter')}
        htmlFor="doc-filter-letter"
        error={options.error}
      >
        <select
          id="doc-filter-letter"
          value={filters.incoming_letter_id}
          disabled={options.loading}
          onChange={(event) =>
            onChange({
              incoming_letter_id: event.target.value
                ? Number(event.target.value)
                : '',
              page: 1,
            })
          }
        >
          <option value="">{t('Incoming Letter အားလုံး')}</option>
          {options.letters.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </Field>

      <Field
        label={COPY.fromDate}
        htmlFor="doc-filter-from"
        error={validation.error}
      >
        <input
          id="doc-filter-from"
          type="date"
          value={filters.fromDate}
          onChange={(event) =>
            onChange({ fromDate: event.target.value, page: 1 })
          }
        />
      </Field>

      <Field label={COPY.toDate} htmlFor="doc-filter-to">
        <input
          id="doc-filter-to"
          type="date"
          value={filters.toDate}
          onChange={(event) =>
            onChange({ toDate: event.target.value, page: 1 })
          }
        />
      </Field>

      <Field label={COPY.rowsPerPage} htmlFor="doc-filter-limit">
        <select
          id="doc-filter-limit"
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
