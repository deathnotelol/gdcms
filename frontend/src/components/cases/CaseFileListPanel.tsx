import { t } from '../../lib/i18n';
import { useNavigate } from 'react-router-dom';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  Alert,
  DataTable,
  ErrorNotice,
  Field,
  Pagination,
  RowActions,
  SearchableSelect,
  TableSkeleton,
  type ActionItem,
  type DataTableColumn,
  type SearchableSelectOption,
} from '../ui';
import {
  CaseFileStatusBadge,
  CaseStatusBadge,
  CellStack,
} from './CaseBits';
import {
  ChangeCaseFileStatusDialog,
  UpdateCaseFileDialog,
} from './CaseForms';
import { CaseFileDetailDialog } from './CaseFileDetailDialog';
import {
  DepartmentPicker,
  PageSection,
  SectionPicker,
  UserPicker,
} from '../organization/OrganizationBits';
import {
  ProgressiveFilterBar,
  filterChip,
  type ActiveFilterChip,
} from '../organization/ProgressiveFilters';
import { usePaginatedList } from '../../hooks/usePaginatedList';
import { usePhase4Lookups } from '../../hooks/usePhase4Lookups';
import {
  formatUtcDate,
  formatUtcDateTime,
  validateDateRange,
} from '../../lib/date';
import { COPY } from '../../lib/i18n';
import {
  CASE_FILE_STATUS_LABELS,
  canEditCaseFileMetadata,
  canManageCaseFileWorkflow,
  caseFileStatusLabel,
  caseSummaryLabel,
  classificationLabel,
  generatedFileNumberLabel,
} from '../../lib/case-management';
import {
  caseFilesApi,
  normalizeCaseFileListQuery,
} from '../../services/caseManagementApi';
import type {
  CaseFileListQuery,
  CaseFileRecord,
  CaseFileStatus,
} from '../../types/case-management';
import { SECURITY_CLASSIFICATIONS } from '../../types/documents';
import type { QueryParams } from '../../types/api';

const PAGE_LIMITS = [10, 20, 50, 100] as const;

const DEFAULT_FILTERS: CaseFileListQuery = {
  file_number: '',
  file_name: '',
  case_id: '',
  department_id: '',
  section_id: '',
  created_by: '',
  status: '',
  classification: '',
  fromDate: '',
  toDate: '',
  page: 1,
  limit: 20,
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

function optionsFromEntries(
  entries: Array<[string, string]>,
): SearchableSelectOption[] {
  return entries.map(([value, label]) => ({ value, label }));
}

function CaseFileFilters({
  filters,
  onChange,
  onReset,
  onReload,
}: {
  filters: CaseFileListQuery;
  onChange: (patch: Partial<CaseFileListQuery>) => void;
  onReset: () => void;
  onReload: () => void;
}) {
  const lookups = usePhase4Lookups();
  const validation = validateDateRange({
    fromDate: filters.fromDate,
    toDate: filters.toDate,
  });

  const statusOptions = optionsFromEntries(Object.entries(CASE_FILE_STATUS_LABELS));
  const classificationOptions: SearchableSelectOption[] = SECURITY_CLASSIFICATIONS.map(
    (value) => ({ value, label: classificationLabel(value) }),
  );
  const caseOptions: SearchableSelectOption[] = lookups.cases.map((item) => ({
    value: String(item.id),
    label: item.label,
    searchText: [item.label, String(item.id)].join(' '),
  }));

  const selectedCase = lookups.cases.find(
    (item) => String(item.id) === String(filters.case_id),
  );
  const selectedDepartment = lookups.departments.find(
    (department) => String(department.id) === String(filters.department_id),
  );
  const selectedSection = lookups.sections.find(
    (section) => String(section.id) === String(filters.section_id),
  );
  const selectedCreator = lookups.users.find(
    (user) => String(user.id) === String(filters.created_by),
  );

  const activeFilters: Array<ActiveFilterChip | null> = [
    filterChip('file_number', t('ဖိုင်နံပါတ်'), filters.file_number, () =>
      onChange({ file_number: '', page: 1 }),
    ),
    filterChip('file_name', t('အမှုဖိုင်ခေါင်းစဉ် / အကြောင်းအရာ'), filters.file_name, () =>
      onChange({ file_name: '', page: 1 }),
    ),
    filterChip(
      'case_id',
      t('မိဘအမှု'),
      selectedCase ? selectedCase.label : filters.case_id,
      () => onChange({ case_id: '', page: 1 }),
    ),
    filterChip(
      'status',
      COPY.status,
      filters.status ? caseFileStatusLabel(filters.status) : '',
      () => onChange({ status: '', page: 1 }),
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
      'created_by',
      t('ဖန်တီးသူ'),
      selectedCreator
        ? selectedCreator.fullName || selectedCreator.username
        : filters.created_by,
      () => onChange({ created_by: '', page: 1 }),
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
      {lookups.error ? (
        <Alert
          variant="warning"
          density="compact"
          title={t('ရွေးချယ်စရာ အချက်အလက် မတင်နိုင်ပါ')}
        >
          {lookups.error}
        </Alert>
      ) : null}

      <ProgressiveFilterBar
        search={
          <div className="case-search-fields">
            <SearchField
              id="file-filter-number"
              label={t('အမှုဖိုင်နံပါတ်ဖြင့် ရှာဖွေရန်')}
              value={filters.file_number ?? ''}
              placeholder={t('ဖိုင်နံပါတ်')}
              onChange={(value) => onChange({ file_number: value, page: 1 })}
            />
            <SearchField
              id="file-filter-name"
              label={t('အမှုဖိုင်ခေါင်းစဉ်ဖြင့် ရှာဖွေရန်')}
              value={filters.file_name ?? ''}
              placeholder={t('ဖိုင်အမည်')}
              onChange={(value) => onChange({ file_name: value, page: 1 })}
            />
          </div>
        }
        quickFilters={
          <>
            <Field label={COPY.status} htmlFor="file-filter-status">
              <SearchableSelect
                id="file-filter-status"
                value={filters.status ?? ''}
                onChange={(value) =>
                  onChange({ status: value as CaseFileStatus | '', page: 1 })
                }
                options={statusOptions}
                placeholder={t('အခြေအနေ အားလုံး')}
              />
            </Field>
            <Field label={COPY.classification} htmlFor="file-filter-classification">
              <SearchableSelect
                id="file-filter-classification"
                value={filters.classification ?? ''}
                onChange={(value) =>
                  onChange({
                    classification: value as CaseFileListQuery['classification'],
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
            <Field label={t('မိဘအမှု')} htmlFor="file-filter-case">
              <SearchableSelect
                id="file-filter-case"
                value={String(filters.case_id ?? '')}
                onChange={(value) =>
                  onChange({ case_id: value ? Number(value) : '', page: 1 })
                }
                options={caseOptions}
                placeholder={t('အမှု အားလုံး')}
                disabled={lookups.loading}
              />
            </Field>
            <DepartmentPicker
              id="file-filter-department"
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
              id="file-filter-section"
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
              id="file-filter-creator"
              value={String(filters.created_by ?? '')}
              onChange={(value) =>
                onChange({
                  created_by: value ? Number(value) : '',
                  page: 1,
                })
              }
              users={lookups.users}
              disabled={lookups.loading}
              label={t('ဖန်တီးသူ')}
              placeholder={t('ဖန်တီးသူ အားလုံး')}
            />
            <Field
              label={COPY.fromDate}
              htmlFor="file-filter-from"
              error={validation.error}
            >
              <input
                id="file-filter-from"
                type="date"
                value={filters.fromDate ?? ''}
                onChange={(event) =>
                  onChange({ fromDate: event.target.value, page: 1 })
                }
              />
            </Field>
            <Field label={COPY.toDate} htmlFor="file-filter-to">
              <input
                id="file-filter-to"
                type="date"
                value={filters.toDate ?? ''}
                onChange={(event) =>
                  onChange({ toDate: event.target.value, page: 1 })
                }
              />
            </Field>
            <Field label={COPY.rowsPerPage} htmlFor="file-filter-limit">
              <select
                id="file-filter-limit"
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

export function CaseFileListPanel({
  roleCode,
  userId,
  reloadSignal,
}: {
  roleCode: string | null | undefined;
  userId: number | undefined;
  reloadSignal: number;
}) {
  const navigate = useNavigate();
  const [filters, setFilters] = useState<CaseFileListQuery>(DEFAULT_FILTERS);
  const [selectedFileId, setSelectedFileId] = useState<number | null>(null);
  const [detailVersion, setDetailVersion] = useState(0);
  const [editing, setEditing] = useState<CaseFileRecord | null>(null);
  const [statusChanging, setStatusChanging] = useState<CaseFileRecord | null>(null);

  const validation = validateDateRange({
    fromDate: filters.fromDate,
    toDate: filters.toDate,
  });
  const fromDate = validation.error ? '' : validation.fromDate ?? '';
  const toDate = validation.error ? '' : validation.toDate ?? '';

  const serverQuery = useMemo(
    () => ({
      file_number: filters.file_number,
      file_name: filters.file_name,
      case_id: filters.case_id,
      department_id: filters.department_id,
      section_id: filters.section_id,
      created_by: filters.created_by,
      status: filters.status,
      classification: filters.classification,
      fromDate,
      toDate,
      page: filters.page,
      limit: filters.limit,
    }),
    [
      filters.file_number,
      filters.file_name,
      filters.case_id,
      filters.department_id,
      filters.section_id,
      filters.created_by,
      filters.status,
      filters.classification,
      fromDate,
      toDate,
      filters.page,
      filters.limit,
    ],
  );

  const fetcher = useCallback(
    (query: QueryParams, signal: AbortSignal) =>
      caseFilesApi.list(normalizeCaseFileListQuery(query), signal),
    [],
  );

  const list = usePaginatedList<CaseFileRecord>(fetcher, serverQuery);

  useEffect(() => {
    if (reloadSignal > 0) {
      list.reload();
    }
  }, [reloadSignal, list.reload]);

  function patchFilters(patch: Partial<CaseFileListQuery>) {
    setFilters((current) => ({ ...current, ...patch }));
  }

  function refreshAll() {
    list.reload();
    setDetailVersion((value) => value + 1);
  }

  const columns: DataTableColumn<CaseFileRecord>[] = [
    {
      key: 'file',
      header: t('အမှုဖိုင်'),
      dataLabel: t('အမှုဖိုင်'),
      width: '26%',
      title: (row) => `${row.file_name} · ${generatedFileNumberLabel(row.file_number, row.file_reference)}`,
      render: (row) => (
        <CellStack
          primary={
            <button
              type="button"
              className="record-link"
              onClick={() => setSelectedFileId(row.id)}
            >
              {generatedFileNumberLabel(row.file_number, row.file_reference)}
            </button>
          }
          secondary={row.file_name}
        />
      ),
    },
    {
      key: 'case',
      header: t('မိဘအမှု'),
      dataLabel: t('မိဘအမှု'),
      width: '20%',
      render: (row) => (
        <CellStack
          primary={
            row.case ? (
              <button
                type="button"
                className="record-link"
                onClick={() => navigate(`/cases/${row.case_id}`)}
                title={t('မိဘအမှု အသေးစိတ်ကို ကြည့်ရန်')}
              >
                {caseSummaryLabel(row.case)}
              </button>
            ) : (
              caseSummaryLabel(row.case)
            )
          }
          secondary={row.case ? <CaseStatusBadge status={row.case.status} /> : null}
        />
      ),
    },
    {
      key: 'status',
      header: COPY.status,
      dataLabel: COPY.status,
      width: '14%',
      render: (row) => (
        <div className="cell-badges">
          <CaseFileStatusBadge status={row.status} />
        </div>
      ),
    },
    {
      key: 'classification',
      header: COPY.classification,
      dataLabel: COPY.classification,
      width: '12%',
      render: (row) => (
        <span className="badge">{classificationLabel(row.classification)}</span>
      ),
    },
    {
      key: 'dates',
      header: t('သတ်မှတ်ရက် / ဖန်တီးချိန်'),
      dataLabel: t('ရက်စွဲ'),
      width: '16%',
      render: (row) => (
        <CellStack
          primary={
            row.due_date
              ? formatUtcDate(row.due_date)
              : COPY.none
          }
          secondary={formatUtcDateTime(row.created_at)}
        />
      ),
    },
    {
      key: 'actions',
      header: COPY.actions,
      dataLabel: '',
      align: 'right',
      width: '12%',
      render: (row) => {
        const canUpdate = canEditCaseFileMetadata(row, roleCode, userId);
        const canChange = canManageCaseFileWorkflow(row, roleCode);
        const actions: ActionItem[] = [
          {
            label: COPY.view,
            icon: 'eye',
            tone: 'view',
            onClick: () => setSelectedFileId(row.id),
          },
        ];
        if (canUpdate) {
          actions.push({
            label: COPY.update,
            icon: 'edit',
            onClick: () => setEditing(row),
          });
        }
        if (canChange) {
          actions.push({
            label: t('အခြေအနေ ပြောင်းလဲရန်'),
            tone: 'success',
            onClick: () => setStatusChanging(row),
          });
        }
        return <RowActions items={actions} visibleCount={2} />;
      },
    },
  ];

  return (
    <>
      <CaseFileFilters
        filters={filters}
        onChange={patchFilters}
        onReset={() => setFilters(DEFAULT_FILTERS)}
        onReload={list.reload}
      />

      <PageSection
        variant="workspace"
        title={t('အမှုဖိုင်စာရင်း')}
        subtitle={t('မိဘအမှုတစ်ခုစီအောက်တွင် ဖွင့်ထားသော အမှုဖိုင်များကို ဒီနေရာတွင် စီမံနိုင်ပါသည်။')}
      >
        {list.error ? (
          <ErrorNotice error={list.error} onRetry={list.reload} variant="workspace" />
        ) : null}
        {list.loading ? (
          <TableSkeleton rows={6} columns={6} variant="workspace" />
        ) : (
          <>
            <DataTable
              variant="workspace"
              columns={columns}
              data={list.data}
              rowKey={(row) => row.id}
              emptyTitle={t('အမှုဖိုင် မတွေ့ပါ')}
              emptyDescription={t('စစ်ထုတ်မှုများကို ပြင်ဆင်ပြီး ထပ်မံကြည့်ရှုပါ။')}
            />
            <Pagination
              variant="workspace"
              pagination={list.pagination}
              onPageChange={(page) => patchFilters({ page })}
              disabled={list.loading}
            />
          </>
        )}
      </PageSection>

      {selectedFileId ? (
        <CaseFileDetailDialog
          fileId={selectedFileId}
          roleCode={roleCode}
          userId={userId}
          version={detailVersion}
          reloadSignal={reloadSignal}
          onClose={() => setSelectedFileId(null)}
          onChanged={refreshAll}
        />
      ) : null}

      <UpdateCaseFileDialog
        open={Boolean(editing)}
        record={editing}
        onClose={() => setEditing(null)}
        onUpdated={refreshAll}
      />
      <ChangeCaseFileStatusDialog
        open={Boolean(statusChanging)}
        record={statusChanging}
        roleCode={roleCode}
        onClose={() => setStatusChanging(null)}
        onChanged={refreshAll}
      />
    </>
  );
}
