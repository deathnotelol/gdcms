import {
  Alert,
  Field,
  SearchableSelect,
  type SearchableSelectOption,
} from '../ui';
import { validateDateRange } from '../../lib/date';
import { classificationLabel } from '../../lib/case-management';
import { COPY, t } from '../../lib/i18n';
import {
  ProgressiveFilterBar,
  filterChip,
  type ActiveFilterChip,
} from '../organization/ProgressiveFilters';
import type { DocumentOptionsState } from '../../hooks/useDocumentOptions';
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

function SearchField({
  id,
  label,
  value,
  placeholder,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field label={label} htmlFor={id}>
      <input
        id={id}
        type="search"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

export function DocumentFilters({
  filters,
  options,
  onChange,
  onReset,
  onReload,
}: {
  filters: DocumentListQuery;
  options: DocumentOptionsState;
  onChange: (patch: Partial<DocumentListQuery>) => void;
  onReset: () => void;
  onReload: () => void;
}) {
  const validation = validateDateRange({
    fromDate: filters.fromDate,
    toDate: filters.toDate,
  });

  const statusOptions: SearchableSelectOption[] = DOCUMENT_STATUSES.map(
    (status) => ({ value: status, label: STATUS_LABELS[status] }),
  );
  const classificationOptions: SearchableSelectOption[] =
    SECURITY_CLASSIFICATIONS.map((classification) => ({
      value: classification,
      label: classificationLabel(classification),
    }));
  const caseOptions: SearchableSelectOption[] = options.cases.map((item) => ({
    value: String(item.id),
    label: item.label,
    searchText: String(item.id),
  }));
  const caseFileOptions: SearchableSelectOption[] = options.caseFiles
    .filter(
      (item) =>
        filters.case_id === '' || item.caseId === filters.case_id,
    )
    .map((item) => ({
      value: String(item.id),
      label: item.label,
      searchText: String(item.id),
    }));
  const letterOptions: SearchableSelectOption[] = options.letters.map(
    (item) => ({
      value: String(item.id),
      label: item.label,
      searchText: String(item.id),
    }),
  );

  const selectedCase = options.cases.find(
    (item) => String(item.id) === String(filters.case_id),
  );
  const selectedCaseFile = options.caseFiles.find(
    (item) => String(item.id) === String(filters.case_file_id),
  );
  const selectedLetter = options.letters.find(
    (item) => String(item.id) === String(filters.incoming_letter_id),
  );

  const activeFilters: Array<ActiveFilterChip | null> = [
    filterChip('case_number', t('အမှုနံပါတ်'), filters.case_number, () =>
      onChange({ case_number: '', page: 1 }),
    ),
    filterChip(
      'case_file_number',
      t('အမှုဖိုင်နံပါတ်'),
      filters.case_file_number,
      () => onChange({ case_file_number: '', page: 1 }),
    ),
    filterChip('title', t('စာရွက်စာတမ်းခေါင်းစဉ်'), filters.title, () =>
      onChange({ title: '', page: 1 }),
    ),
    filterChip(
      'status',
      COPY.status,
      filters.status ? STATUS_LABELS[filters.status] : '',
      () => onChange({ status: '', page: 1 }),
    ),
    filterChip(
      'classification',
      COPY.classification,
      filters.classification ? classificationLabel(filters.classification) : '',
      () => onChange({ classification: '', page: 1 }),
    ),
    filterChip(
      'original_filename',
      t('မူရင်းဖိုင်အမည်'),
      filters.original_filename,
      () => onChange({ original_filename: '', page: 1 }),
    ),
    filterChip(
      'case_id',
      t('အမှု'),
      selectedCase?.label ?? filters.case_id,
      () => onChange({ case_id: '', case_file_id: '', page: 1 }),
    ),
    filterChip(
      'case_file_id',
      t('အမှုဖိုင်'),
      selectedCaseFile?.label ?? filters.case_file_id,
      () => onChange({ case_file_id: '', page: 1 }),
    ),
    filterChip(
      'incoming_letter_id',
      t('Incoming Letter'),
      selectedLetter?.label ?? filters.incoming_letter_id,
      () => onChange({ incoming_letter_id: '', page: 1 }),
    ),
    filterChip('fromDate', COPY.fromDate, filters.fromDate, () =>
      onChange({ fromDate: '', page: 1 }),
    ),
    filterChip('toDate', COPY.toDate, filters.toDate, () =>
      onChange({ toDate: '', page: 1 }),
    ),
  ];

  function resetAdvancedFilters() {
    onChange({
      original_filename: '',
      incoming_letter_id: '',
      case_id: '',
      case_file_id: '',
      fromDate: '',
      toDate: '',
      limit: 20,
      page: 1,
    });
  }

  return (
    <>
      {options.error ? (
        <Alert
          variant="warning"
          density="compact"
          title={t('ရွေးချယ်စရာ အချက်အလက် မတင်နိုင်ပါ')}
        >
          {options.error}
        </Alert>
      ) : null}

      <ProgressiveFilterBar
        search={
          <div className="document-search-fields">
            <SearchField
              id="doc-filter-case-number"
              label={t('အမှုနံပါတ်ဖြင့် ရှာဖွေရန်')}
              value={filters.case_number ?? ''}
              placeholder={t('အမှုနံပါတ်')}
              onChange={(value) =>
                onChange({ case_number: value, page: 1 })
              }
            />
            <SearchField
              id="doc-filter-file-number"
              label={t('အမှုဖိုင်နံပါတ်ဖြင့် ရှာဖွေရန်')}
              value={filters.case_file_number ?? ''}
              placeholder={t('ဖိုင်နံပါတ်')}
              onChange={(value) =>
                onChange({ case_file_number: value, page: 1 })
              }
            />
            <SearchField
              id="doc-filter-title"
              label={t('စာရွက်စာတမ်းခေါင်းစဉ်ဖြင့် ရှာဖွေရန်')}
              value={filters.title ?? ''}
              placeholder={t('စာရွက်စာတမ်းခေါင်းစဉ်')}
              onChange={(value) => onChange({ title: value, page: 1 })}
            />
          </div>
        }
        quickFilters={
          <>
            <Field label={COPY.status} htmlFor="doc-filter-status">
              <SearchableSelect
                id="doc-filter-status"
                value={filters.status ?? ''}
                onChange={(value) =>
                  onChange({ status: value as DocumentStatus | '', page: 1 })
                }
                options={statusOptions}
                placeholder={t('အခြေအနေ အားလုံး')}
              />
            </Field>
            <Field
              label={COPY.classification}
              htmlFor="doc-filter-classification"
            >
              <SearchableSelect
                id="doc-filter-classification"
                value={filters.classification ?? ''}
                onChange={(value) =>
                  onChange({
                    classification: value as SecurityClassification | '',
                    page: 1,
                  })
                }
                options={classificationOptions}
                placeholder={t('အမျိုးအစားခွဲခြားမှု အားလုံး')}
              />
            </Field>
          </>
        }
        advancedFilters={
          <>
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
            <Field
              label={t('အမှု')}
              htmlFor="doc-filter-case"
              hint={options.loading ? t('ရွေးချယ်စရာများ တင်နေသည်') : undefined}
            >
              <SearchableSelect
                id="doc-filter-case"
                value={String(filters.case_id ?? '')}
                onChange={(value) =>
                  onChange({
                    case_id: value ? Number(value) : '',
                    case_file_id: '',
                    page: 1,
                  })
                }
                options={caseOptions}
                placeholder={t('အမှုအားလုံး')}
                disabled={options.loading}
              />
            </Field>
            <Field label={t('အမှုဖိုင်')} htmlFor="doc-filter-case-file">
              <SearchableSelect
                id="doc-filter-case-file"
                value={String(filters.case_file_id ?? '')}
                onChange={(value) =>
                  onChange({
                    case_file_id: value ? Number(value) : '',
                    page: 1,
                  })
                }
                options={caseFileOptions}
                placeholder={t('အမှုဖိုင်အားလုံး')}
                disabled={options.loading}
              />
            </Field>
            <Field
              label={t('Incoming Letter')}
              htmlFor="doc-filter-letter"
            >
              <SearchableSelect
                id="doc-filter-letter"
                value={String(filters.incoming_letter_id ?? '')}
                onChange={(value) =>
                  onChange({
                    incoming_letter_id: value ? Number(value) : '',
                    page: 1,
                  })
                }
                options={letterOptions}
                placeholder={t('Incoming Letter အားလုံး')}
                disabled={options.loading}
              />
            </Field>
            <Field
              label={COPY.fromDate}
              htmlFor="doc-filter-from"
              error={validation.error}
            >
              <input
                id="doc-filter-from"
                type="date"
                value={filters.fromDate ?? ''}
                onChange={(event) =>
                  onChange({ fromDate: event.target.value, page: 1 })
                }
              />
            </Field>
            <Field label={COPY.toDate} htmlFor="doc-filter-to">
              <input
                id="doc-filter-to"
                type="date"
                value={filters.toDate ?? ''}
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
          </>
        }
        activeFilters={activeFilters}
        onClearAll={onReset}
        onResetAdvanced={resetAdvancedFilters}
        actions={
          <button
            type="button"
            className="button button-secondary"
            onClick={() => {
              onReload();
              if (filters.page !== 1) {
                onChange({ page: 1 });
              }
            }}
          >
            {COPY.refresh}
          </button>
        }
      />
    </>
  );
}
