import { useEffect, useState } from 'react';

import {
  Alert,
  Field,
  SearchableSelect,
  type SearchableSelectOption,
} from '../ui';
import {
  DepartmentPicker,
  SectionPicker,
  UserPicker,
} from '../organization/OrganizationBits';
import {
  ProgressiveFilterBar,
  filterChip,
  type ActiveFilterChip,
} from '../organization/ProgressiveFilters';
import { usePhase4Lookups } from '../../hooks/usePhase4Lookups';
import { getErrorMessage } from '../../lib/api';
import { validateDateRange } from '../../lib/date';
import { COPY, t } from '../../lib/i18n';
import {
  CASE_PRIORITY_LABELS,
  CASE_STATUS_LABELS,
  casePriorityLabel,
  caseStatusLabel,
  classificationLabel,
} from '../../lib/case-management';
import { caseTypesApi } from '../../services/caseManagementApi';
import type {
  CaseListQuery,
  CasePriority,
  CaseStatus,
  CaseTypeResponseDto,
} from '../../types/case-management';
import { SECURITY_CLASSIFICATIONS } from '../../types/documents';

const PAGE_LIMITS = [10, 20, 50, 100] as const;

function optionsFromEntries(entries: Array<[string, string]>): SearchableSelectOption[] {
  return entries.map(([value, label]) => ({ value, label }));
}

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
      <span className="case-search-control">
        <input
          id={id}
          type="search"
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
        {value ? (
          <button
            type="button"
            className="case-search-clear"
            aria-label={t('ရှာဖွေမှု ရှင်းလင်းရန်')}
            title={t('ရှာဖွေမှု ရှင်းလင်းရန်')}
            onClick={() => onChange('')}
          >
            ×
          </button>
        ) : null}
      </span>
    </Field>
  );
}

export function CaseFilters({
  filters,
  onChange,
  onReset,
  onReload,
}: {
  filters: CaseListQuery;
  onChange: (patch: Partial<CaseListQuery>) => void;
  onReset: () => void;
  onReload: () => void;
}) {
  const [caseTypes, setCaseTypes] = useState<CaseTypeResponseDto[]>([]);
  const [caseTypeError, setCaseTypeError] = useState<string | null>(null);
  const lookups = usePhase4Lookups();
  const validation = validateDateRange({
    fromDate: filters.fromDate,
    toDate: filters.toDate,
  });

  useEffect(() => {
    const controller = new AbortController();
    caseTypesApi
      .list({ is_active: true, page: 1, limit: 100 }, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setCaseTypes(result.data);
          setCaseTypeError(null);
        }
      })
      .catch((caught) => {
        if (!controller.signal.aborted) {
          setCaseTypes([]);
          setCaseTypeError(getErrorMessage(caught));
        }
      });
    return () => controller.abort();
  }, []);

  const statusOptions = optionsFromEntries(Object.entries(CASE_STATUS_LABELS));
  const priorityOptions = optionsFromEntries(Object.entries(CASE_PRIORITY_LABELS));
  const classificationOptions: SearchableSelectOption[] = SECURITY_CLASSIFICATIONS.map(
    (value) => ({ value, label: classificationLabel(value) }),
  );
  const caseTypeOptions: SearchableSelectOption[] = caseTypes.map((caseType) => ({
    value: String(caseType.id),
    label: `${caseType.code} — ${caseType.name}`,
    searchText: [caseType.code, caseType.name, String(caseType.id)].join(' '),
  }));
  if (
    filters.case_type_id !== '' &&
    !caseTypeOptions.some(
      (option) => option.value === String(filters.case_type_id),
    )
  ) {
    caseTypeOptions.unshift({
      value: String(filters.case_type_id),
      label: t('ရွေးထားသော အချက်အလက် မရနိုင်ပါ'),
      searchText: String(filters.case_type_id),
      disabled: true,
    });
  }

  const selectedCaseType = caseTypes.find(
    (caseType) => String(caseType.id) === String(filters.case_type_id),
  );
  const selectedDepartment = lookups.departments.find(
    (department) => String(department.id) === String(filters.department_id),
  );
  const selectedSection = lookups.sections.find(
    (section) => String(section.id) === String(filters.section_id),
  );
  const selectedAssignee = lookups.users.find(
    (user) => String(user.id) === String(filters.assignee_id),
  );
  const lookupError = lookups.error ?? caseTypeError;

  const activeFilters: Array<ActiveFilterChip | null> = [
    filterChip('case_number', COPY.caseNumber, filters.case_number, () =>
      onChange({ case_number: '', page: 1 }),
    ),
    filterChip('title', t('အမှုခေါင်းစဉ် / အကြောင်းအရာ'), filters.title, () =>
      onChange({ title: '', page: 1 }),
    ),
    filterChip(
      'status',
      COPY.status,
      filters.status ? caseStatusLabel(filters.status) : '',
      () => onChange({ status: '', page: 1 }),
    ),
    filterChip(
      'priority',
      t('ဦးစားပေး'),
      filters.priority ? casePriorityLabel(filters.priority) : '',
      () => onChange({ priority: '', page: 1 }),
    ),
    filterChip(
      'case_type_id',
      COPY.caseType,
      selectedCaseType
        ? `${selectedCaseType.code} — ${selectedCaseType.name}`
        : filters.case_type_id,
      () => onChange({ case_type_id: '', page: 1 }),
    ),
    filterChip(
      'classification',
      COPY.classification,
      filters.classification ? classificationLabel(filters.classification) : '',
      () => onChange({ classification: '', page: 1 }),
    ),
    filterChip(
      'department_id',
      t('ဌာန'),
      selectedDepartment
        ? `${selectedDepartment.code} — ${selectedDepartment.name}`
        : filters.department_id,
      () => onChange({ department_id: '', page: 1 }),
    ),
    filterChip(
      'section_id',
      t('ဌာနခွဲ'),
      selectedSection
        ? `${selectedSection.code} — ${selectedSection.name}`
        : filters.section_id,
      () => onChange({ section_id: '', page: 1 }),
    ),
    filterChip(
      'assignee_id',
      t('တာဝန်ခံ'),
      selectedAssignee
        ? selectedAssignee.fullName || selectedAssignee.username
        : filters.assignee_id,
      () => onChange({ assignee_id: '', page: 1 }),
    ),
    filterChip('numbering_year', COPY.caseNumberingYear, filters.numbering_year, () =>
      onChange({ numbering_year: '', page: 1 }),
    ),
    filterChip('sequence_no', COPY.caseSequence, filters.sequence_no, () =>
      onChange({ sequence_no: '', page: 1 }),
    ),
    filterChip('fromDate', COPY.fromDate, filters.fromDate, () =>
      onChange({ fromDate: '', page: 1 }),
    ),
    filterChip('toDate', COPY.toDate, filters.toDate, () =>
      onChange({ toDate: '', page: 1 }),
    ),
  ];

  return (
    <>
      {lookupError ? (
        <Alert
          variant="warning"
          density="compact"
          title={t('ရွေးချယ်စရာ အချက်အလက် မတင်နိုင်ပါ')}
        >
          {lookupError}
        </Alert>
      ) : null}

      <ProgressiveFilterBar
        search={
          <div className="case-search-fields">
            <SearchField
              id="case-filter-case-number"
              label={t('အမှုနံပါတ်ဖြင့် ရှာဖွေရန်')}
              value={filters.case_number ?? ''}
              placeholder={COPY.caseNumber}
              onChange={(value) => onChange({ case_number: value, page: 1 })}
            />
            <SearchField
              id="case-filter-title"
              label={t('အမှုခေါင်းစဉ်ဖြင့် ရှာဖွေရန်')}
              value={filters.title ?? ''}
              placeholder={t('အမှုခေါင်းစဉ် / အကြောင်းအရာ')}
              onChange={(value) => onChange({ title: value, page: 1 })}
            />
          </div>
        }
        quickFilters={
          <>
            <Field label={COPY.status} htmlFor="case-filter-status">
              <SearchableSelect
                id="case-filter-status"
                value={filters.status ?? ''}
                onChange={(value) =>
                  onChange({ status: value as CaseStatus | '', page: 1 })
                }
                options={statusOptions}
                placeholder={t('အခြေအနေ အားလုံး')}
              />
            </Field>
            <Field label={COPY.caseType} htmlFor="case-filter-type">
              <SearchableSelect
                id="case-filter-type"
                value={String(filters.case_type_id ?? '')}
                onChange={(value) =>
                  onChange({
                    case_type_id: value ? Number(value) : '',
                    page: 1,
                  })
                }
                options={caseTypeOptions}
                placeholder={t('အမှုအမျိုးအစား အားလုံး')}
              />
            </Field>
          </>
        }
        advancedFilters={
          <>
            <Field label={t('ဦးစားပေး')} htmlFor="case-filter-priority">
              <SearchableSelect
                id="case-filter-priority"
                value={filters.priority ?? ''}
                onChange={(value) =>
                  onChange({
                    priority: value as CasePriority | '',
                    page: 1,
                  })
                }
                options={priorityOptions}
                placeholder={t('ဦးစားပေး အားလုံး')}
              />
            </Field>

            <Field
              label={COPY.classification}
              htmlFor="case-filter-classification"
            >
              <SearchableSelect
                id="case-filter-classification"
                value={filters.classification ?? ''}
                onChange={(value) =>
                  onChange({
                    classification: value as CaseListQuery['classification'],
                    page: 1,
                  })
                }
                options={classificationOptions}
                placeholder={t('အမျိုးအစားခွဲခြားမှု အားလုံး')}
              />
            </Field>

            <DepartmentPicker
              id="case-filter-department"
              value={String(filters.department_id ?? '')}
              onChange={(value) =>
                onChange({
                  department_id: value ? Number(value) : '',
                  page: 1,
                })
              }
              departments={lookups.departments}
              disabled={lookups.loading}
              label={t('ဌာန')}
              placeholder={t('ဌာန အားလုံး')}
            />

            <SectionPicker
              id="case-filter-section"
              value={String(filters.section_id ?? '')}
              onChange={(value) =>
                onChange({
                  section_id: value ? Number(value) : '',
                  page: 1,
                })
              }
              sections={lookups.sections.filter(
                (section) =>
                  filters.department_id === '' ||
                  section.department_id === filters.department_id,
              )}
              disabled={lookups.loading}
              label={t('ဌာနခွဲ')}
              placeholder={t('ဌာနခွဲ အားလုံး')}
            />

            <UserPicker
              id="case-filter-assignee"
              value={String(filters.assignee_id ?? '')}
              onChange={(value) =>
                onChange({
                  assignee_id: value ? Number(value) : '',
                  page: 1,
                })
              }
              users={lookups.users}
              disabled={lookups.loading}
              label={t('တာဝန်ခံ')}
              placeholder={t('တာဝန်ခံ အားလုံး')}
            />

            <Field label={COPY.caseNumberingYear} htmlFor="case-filter-year">
              <input
                id="case-filter-year"
                type="number"
                min={1}
                value={filters.numbering_year ?? ''}
                onChange={(event) =>
                  onChange({
                    numbering_year: event.target.value
                      ? Number(event.target.value)
                      : '',
                    page: 1,
                  })
                }
              />
            </Field>

            <Field label={COPY.caseSequence} htmlFor="case-filter-sequence">
              <input
                id="case-filter-sequence"
                type="number"
                min={1}
                value={filters.sequence_no ?? ''}
                onChange={(event) =>
                  onChange({
                    sequence_no: event.target.value
                      ? Number(event.target.value)
                      : '',
                    page: 1,
                  })
                }
              />
            </Field>

            <Field
              label={COPY.fromDate}
              htmlFor="case-filter-from"
              error={validation.error}
            >
              <input
                id="case-filter-from"
                type="date"
                value={filters.fromDate ?? ''}
                onChange={(event) =>
                  onChange({ fromDate: event.target.value, page: 1 })
                }
              />
            </Field>

            <Field label={COPY.toDate} htmlFor="case-filter-to">
              <input
                id="case-filter-to"
                type="date"
                value={filters.toDate ?? ''}
                onChange={(event) =>
                  onChange({ toDate: event.target.value, page: 1 })
                }
              />
            </Field>

            <Field label={COPY.rowsPerPage} htmlFor="case-filter-limit">
              <select
                id="case-filter-limit"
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
        onResetAdvanced={onReset}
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
