import { useEffect, useState } from 'react';

import { Field, FilterBar } from '../ui';
import { usePhase4Lookups } from '../../hooks/usePhase4Lookups';
import { validateDateRange } from '../../lib/date';
import { COPY, t } from '../../lib/i18n';
import {
  CASE_PRIORITY_LABELS,
  CASE_STATUS_LABELS,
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
  const lookups = usePhase4Lookups();
  const validation = validateDateRange({
    fromDate: filters.fromDate,
    toDate: filters.toDate,
  });

  useEffect(() => {
    const controller = new AbortController();
    caseTypesApi
      .list({ is_active: true, page: 1, limit: 100 }, controller.signal)
      .then((result) => setCaseTypes(result.data))
      .catch(() => setCaseTypes([]));
    return () => controller.abort();
  }, []);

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
            {t('ရှာဖွေမှု ရှင်းလင်းရန်')}
          </button>
        </>
      }
    >
      <Field
        label={t('အမှုနံပါတ်ဖြင့် ရှာဖွေရန်')}
        htmlFor="case-filter-case-number"
      >
        <input
          id="case-filter-case-number"
          type="search"
          value={filters.case_number ?? ''}
          placeholder={t('အမှုနံပါတ်')}
          onChange={(event) =>
            onChange({ case_number: event.target.value, page: 1 })
          }
        />
      </Field>

      <Field
        label={t('အမှုခေါင်းစဉ်ဖြင့် ရှာဖွေရန်')}
        htmlFor="case-filter-title"
      >
        <input
          id="case-filter-title"
          type="search"
          value={filters.title ?? ''}
          placeholder={t('အမှုခေါင်းစဉ် / အကြောင်းအရာ')}
          onChange={(event) => onChange({ title: event.target.value, page: 1 })}
        />
      </Field>

      <Field label={COPY.status} htmlFor="case-filter-status">
        <select
          id="case-filter-status"
          value={filters.status ?? ''}
          onChange={(event) =>
            onChange({ status: event.target.value as CaseStatus | '', page: 1 })
          }
        >
          <option value="">{t('အခြေအနေ အားလုံး')}</option>
          {Object.entries(CASE_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </Field>

      <Field label={t('ဦးစားပေး')} htmlFor="case-filter-priority">
        <select
          id="case-filter-priority"
          value={filters.priority ?? ''}
          onChange={(event) =>
            onChange({
              priority: event.target.value as CasePriority | '',
              page: 1,
            })
          }
        >
          <option value="">{t('ဦးစားပေး အားလုံး')}</option>
          {Object.entries(CASE_PRIORITY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </Field>

      <Field label={COPY.caseType} htmlFor="case-filter-type">
        <select
          id="case-filter-type"
          value={filters.case_type_id ?? ''}
          onChange={(event) =>
            onChange({
              case_type_id: event.target.value ? Number(event.target.value) : '',
              page: 1,
            })
          }
        >
          <option value="">{t('အမှုအမျိုးအစား အားလုံး')}</option>
          {caseTypes.map((caseType) => (
            <option key={caseType.id} value={caseType.id}>
              {caseType.code} — {caseType.name}
            </option>
          ))}
        </select>
      </Field>

      <Field label={COPY.classification} htmlFor="case-filter-classification">
        <select
          id="case-filter-classification"
          value={filters.classification ?? ''}
          onChange={(event) =>
            onChange({
              classification: event.target.value as CaseListQuery['classification'],
              page: 1,
            })
          }
        >
          <option value="">{t('အမျိုးအစားခွဲခြားမှု အားလုံး')}</option>
          {SECURITY_CLASSIFICATIONS.map((value) => (
            <option key={value} value={value}>
              {classificationLabel(value)}
            </option>
          ))}
        </select>
      </Field>

      <Field label={t('ဌာန')} htmlFor="case-filter-department">
        <select
          id="case-filter-department"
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

      <Field label={t('ဌာနခွဲ')} htmlFor="case-filter-section">
        <select
          id="case-filter-section"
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

      <Field label={t('တာဝန်ခံ')} htmlFor="case-filter-assignee">
        <select
          id="case-filter-assignee"
          value={filters.assignee_id ?? ''}
          disabled={lookups.loading}
          onChange={(event) =>
            onChange({
              assignee_id: event.target.value ? Number(event.target.value) : '',
              page: 1,
            })
          }
        >
          <option value="">{t('တာဝန်ခံ အားလုံး')}</option>
          {lookups.users.map((user) => (
            <option key={user.id} value={user.id}>
              {user.fullName || user.username}
            </option>
          ))}
        </select>
      </Field>

      <Field label={COPY.caseNumberingYear} htmlFor="case-filter-year">
        <input
          id="case-filter-year"
          type="number"
          min={1}
          value={filters.numbering_year ?? ''}
          onChange={(event) =>
            onChange({
              numbering_year: event.target.value ? Number(event.target.value) : '',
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
              sequence_no: event.target.value ? Number(event.target.value) : '',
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
          onChange={(event) => onChange({ toDate: event.target.value, page: 1 })}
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
    </FilterBar>
  );
}
