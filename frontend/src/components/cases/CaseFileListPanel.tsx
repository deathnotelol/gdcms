import { t } from '../../lib/i18n';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  DataTable,
  ErrorNotice,
  Field,
  FilterBar,
  Pagination,
  TableSkeleton,
  type DataTableColumn,
} from '../ui';
import {
  CaseCategoryBadge,
  CaseFileStatusBadge,
  CaseScopeNotice,
  CaseStatusBadge,
  CellStack,
  SafeProjectionNotice,
  SafeUserCell,
} from './CaseBits';
import {
  ChangeCaseFileStatusDialog,
  UpdateCaseFileDialog,
} from './CaseForms';
import { CaseFileDetailDialog } from './CaseFileDetailDialog';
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
  canManageCaseFileWorkflow,
  canManageCaseFiles,
  canUpdateCaseFile,
  caseFileStatusLabel,
  caseSummaryLabel,
  classificationLabel,
  generatedFileNumberLabel,
  isCaseStatusMutable,
} from '../../lib/case-management';
import {
  caseFilesApi,
  normalizeCaseFileListQuery,
} from '../../services/caseManagementApi';
import type {
  CaseFileCategory,
  CaseFileListQuery,
  CaseFileRecord,
  CaseFileStatus,
} from '../../types/case-management';
import { CASE_FILE_STATUSES } from '../../types/case-management';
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
  category: '',
  classification: '',
  fromDate: '',
  toDate: '',
  page: 1,
  limit: 20,
};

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
        label={t('အမှုဖိုင်နံပါတ်ဖြင့် ရှာဖွေရန်')}
        htmlFor="file-filter-number"
      >
        <input
          id="file-filter-number"
          type="search"
          value={filters.file_number ?? ''}
          placeholder={t('ဖိုင်နံပါတ်')}
          onChange={(event) =>
            onChange({ file_number: event.target.value, page: 1 })
          }
        />
      </Field>
      <Field
        label={t('အမှုဖိုင်ခေါင်းစဉ်ဖြင့် ရှာဖွေရန်')}
        htmlFor="file-filter-name"
      >
        <input
          id="file-filter-name"
          type="search"
          value={filters.file_name ?? ''}
          placeholder={t('ဖိုင်အမည်')}
          onChange={(event) =>
            onChange({ file_name: event.target.value, page: 1 })
          }
        />
      </Field>
      <Field label={t('အမှု')} htmlFor="file-filter-case">
        <select
          id="file-filter-case"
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
      <Field label={t('ဌာန')} htmlFor="file-filter-department">
        <select
          id="file-filter-department"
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
      <Field label={t('ဌာနခွဲ')} htmlFor="file-filter-section">
        <select
          id="file-filter-section"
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
      <Field label={t('ဖန်တီးသူ')} htmlFor="file-filter-creator">
        <select
          id="file-filter-creator"
          value={filters.created_by ?? ''}
          disabled={lookups.loading}
          onChange={(event) =>
            onChange({
              created_by: event.target.value ? Number(event.target.value) : '',
              page: 1,
            })
          }
        >
          <option value="">{t('ဖန်တီးသူ အားလုံး')}</option>
          {lookups.users.map((user) => (
            <option key={user.id} value={user.id}>
              {user.fullName || user.username}
            </option>
          ))}
        </select>
      </Field>
      <Field label={COPY.status} htmlFor="file-filter-status">
        <select
          id="file-filter-status"
          value={filters.status ?? ''}
          onChange={(event) =>
            onChange({
              status: event.target.value as CaseFileStatus | '',
              page: 1,
            })
          }
        >
          <option value="">{t('အခြေအနေ အားလုံး')}</option>
          {CASE_FILE_STATUSES.map((status) => (
            <option key={status} value={status}>
              {CASE_FILE_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </Field>
      <Field label={COPY.classification} htmlFor="file-filter-classification">
        <select
          id="file-filter-classification"
          value={filters.classification ?? ''}
          onChange={(event) =>
            onChange({
              classification: event.target.value as CaseFileListQuery['classification'],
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
      <Field label={t('အမျိုးအစား')} htmlFor="file-filter-category">
        <select
          id="file-filter-category"
          value={filters.category ?? ''}
          onChange={(event) =>
            onChange({
              category: event.target.value as CaseFileCategory | '',
              page: 1,
            })
          }
        >
          <option value="">{t('အမျိုးအစား အားလုံး')}</option>
          <option value="document">{t('စာရွက်စာတမ်း')}</option>
          <option value="evidence">{t('အထောက်အထား')}</option>
          <option value="correspondence">{t('စာပေးစာယူ')}</option>
          <option value="other">{t('အခြား')}</option>
        </select>
      </Field>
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
          onChange={(event) => onChange({ toDate: event.target.value, page: 1 })}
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
    </FilterBar>
  );
}

export function CaseFileListPanel({
  roleCode,
  userId,
  reloadSignal,
  onCreateFile,
}: {
  roleCode: string | null | undefined;
  userId: number | undefined;
  reloadSignal: number;
  onCreateFile: () => void;
}) {
  const [filters, setFilters] = useState<CaseFileListQuery>(DEFAULT_FILTERS);
  const [selectedFileId, setSelectedFileId] = useState<number | null>(null);
  const [detailVersion, setDetailVersion] = useState(0);
  const [editing, setEditing] = useState<CaseFileRecord | null>(null);
  const [statusChanging, setStatusChanging] = useState<CaseFileRecord | null>(null);

  const manager = canManageCaseFiles(roleCode);

  const serverQuery = useMemo(
    () => ({
      file_number: filters.file_number,
      file_name: filters.file_name,
      case_id: filters.case_id,
      department_id: filters.department_id,
      section_id: filters.section_id,
      created_by: filters.created_by,
      status: filters.status,
      category: filters.category,
      classification: filters.classification,
      fromDate: filters.fromDate,
      toDate: filters.toDate,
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
      filters.category,
      filters.classification,
      filters.fromDate,
      filters.toDate,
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
      header: t("အမှုဖိုင်"),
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
          secondary={t("အစဉ် #{p0}", { p0: row.sequence_no })}
        />
      ),
    },
    {
      key: 'case',
      header: t("အမှု"),
      render: (row) => (
        <span className="cell-stack">
          <span>{caseSummaryLabel(row.case)}</span>
          {row.case ? <CaseStatusBadge status={row.case.status} /> : null}
        </span>
      ),
    },
    {
      key: 'category',
      header: t("အမျိုးအစား"),
      render: (row) => <CaseCategoryBadge category={row.category} />,
    },
    {
      key: 'fileNumber',
      header: COPY.fileNumber,
      render: (row) => (
        <CellStack
          primary={generatedFileNumberLabel(row.file_number, row.file_reference)}
          secondary={t("အစဉ် #{p0}", { p0: row.sequence_no })}
        />
      ),
    },
    {
      key: 'classification',
      header: COPY.classification,
      render: (row) => (
        <span className="badge">{classificationLabel(row.classification)}</span>
      ),
    },
    {
      key: 'dueDate',
      header: COPY.fileDueDate,
      render: (row) =>
        row.due_date ? formatUtcDate(row.due_date) : COPY.none,
    },
    {
      key: 'status',
      header: COPY.workflowStatus,
      render: (row) => <CaseFileStatusBadge status={row.status} />,
    },
    {
      key: 'creator',
      header: t("ဖန်တီးသူ"),
      render: (row) => <SafeUserCell user={row.creator} />,
    },
    {
      key: 'created',
      header: t("ဖန်တီးချိန်"),
      render: (row) => formatUtcDateTime(row.created_at),
    },
    {
      key: 'actions',
      header: COPY.actions,
      align: 'right',
      render: (row) => {
        const parentMutable = row.case
          ? isCaseStatusMutable(row.case.status)
          : false;
        const canUpdate =
          canUpdateCaseFile(row, roleCode, userId) &&
          canManageCaseFileWorkflow(row.status, roleCode) &&
          parentMutable;
        const canChange =
          canManageCaseFileWorkflow(row.status, roleCode) && parentMutable;
        return (
          <div className="record-actions record-actions-right">
            <button
              type="button"
              className="button button-ghost button-small"
              onClick={() => setSelectedFileId(row.id)}
            >
              {COPY.view}
            </button>
            {canUpdate ? (
              <button
                type="button"
                className="button button-secondary button-small"
                onClick={() => setEditing(row)}
              >
                {COPY.update}
              </button>
            ) : null}
            {canChange ? (
              <button
                type="button"
                className="button button-primary button-small"
                onClick={() => setStatusChanging(row)}
              >
                {t("အခြေအနေ")}</button>
            ) : null}
          </div>
        );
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

      {!manager ? <CaseScopeNotice roleCode={roleCode} /> : null}

      <section className="card case-card">
        <div className="card-header">
          <div>
            <h2 className="card-title">{t("အမှုဖိုင် မှတ်တမ်း")}</h2>
            <p className="card-subtitle">
              {caseFileStatusLabel('active')} / {caseFileStatusLabel('archived')} {t("အခြေအနေ ပြောင်းလဲမှုများကို မှတ်တမ်းတင်ပါသည်။ ဖိုင်အပ်လုဒ်မပါဝင်သော မက်တာဒေတာသာ ဖြစ်ပါသည်။")}</p>
          </div>
          <button
            type="button"
            className="button button-primary button-small"
            onClick={onCreateFile}
          >
            {t("အမှုဖိုင် ထည့်သွင်းရန်")}</button>
        </div>
        <div className="card-body case-card-body">
          {list.error ? <ErrorNotice error={list.error} onRetry={list.reload} /> : null}
          {list.loading ? <TableSkeleton rows={6} columns={7} /> : null}
          {!list.loading && !list.error ? (
            <DataTable
              columns={columns}
              data={list.data}
              rowKey={(row) => row.id}
              emptyTitle={t("အမှုဖိုင် မတွေ့ပါ")}
              emptyDescription={t("စစ်ထုတ်မှုများကို ပြင်ဆင်ပြီး ထပ်မံကြည့်ရှုပါ။")}
            />
          ) : null}
          <SafeProjectionNotice />
        </div>
        <Pagination
          pagination={list.pagination}
          onPageChange={(page) => patchFilters({ page })}
          disabled={list.loading}
        />
      </section>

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
