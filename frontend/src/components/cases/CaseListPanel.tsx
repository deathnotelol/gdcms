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
  Pagination,
  TableSkeleton,
  type DataTableColumn,
} from '../ui';
import {
  CasePriorityBadge,
  CaseScopeNotice,
  CaseStatusBadge,
  CellStack,
  SafeProjectionNotice,
  SafeUserCell,
} from './CaseBits';
import { CaseFilters } from './CaseFilters';
import { CaseDetailDialog } from './CaseDetailDialog';
import {
  AssignCaseDialog,
  ChangeCaseStatusDialog,
  UnassignCaseDialog,
  UpdateCaseDialog,
} from './CaseForms';
import { usePaginatedList } from '../../hooks/usePaginatedList';
import {
  formatUtcDate,
  formatUtcDateTime,
} from '../../lib/date';
import { COPY } from '../../lib/i18n';
import {
  canManageCases,
  caseDepartmentLabel,
  caseSectionLabel,
  caseTypeLabel,
  classificationLabel,
  generatedCaseNumberLabel,
  isCaseMutable,
  transitionTargets,
} from '../../lib/case-management';
import {
  casesApi,
  normalizeCaseListQuery,
} from '../../services/caseManagementApi';
import type {
  CaseListQuery,
  CaseRecord,
} from '../../types/case-management';
import type { QueryParams } from '../../types/api';

const DEFAULT_FILTERS: CaseListQuery = {
  case_number: '',
  title: '',
  status: '',
  priority: '',
  case_type_id: '',
  classification: '',
  numbering_year: '',
  sequence_no: '',
  department_id: '',
  section_id: '',
  assignee_id: '',
  fromDate: '',
  toDate: '',
  page: 1,
  limit: 20,
};

export function CaseListPanel({
  roleCode,
  userId,
  reloadSignal,
  onCreateFile,
}: {
  roleCode: string | null | undefined;
  userId: number | undefined;
  reloadSignal: number;
  onCreateFile: (caseId: number) => void;
}) {
  const [filters, setFilters] = useState<CaseListQuery>(DEFAULT_FILTERS);
  const [selectedCaseId, setSelectedCaseId] = useState<number | null>(null);
  const [detailVersion, setDetailVersion] = useState(0);
  const [editing, setEditing] = useState<CaseRecord | null>(null);
  const [assigning, setAssigning] = useState<CaseRecord | null>(null);
  const [unassigning, setUnassigning] = useState<CaseRecord | null>(null);
  const [statusChanging, setStatusChanging] = useState<CaseRecord | null>(null);

  const manager = canManageCases(roleCode);

  const serverQuery = useMemo(
    () => ({
      case_number: filters.case_number,
      title: filters.title,
      status: filters.status,
      priority: filters.priority,
      case_type_id: filters.case_type_id,
      classification: filters.classification,
      numbering_year: filters.numbering_year,
      sequence_no: filters.sequence_no,
      department_id: filters.department_id,
      section_id: filters.section_id,
      assignee_id: filters.assignee_id,
      fromDate: filters.fromDate,
      toDate: filters.toDate,
      page: filters.page,
      limit: filters.limit,
    }),
    [
      filters.case_number,
      filters.title,
      filters.status,
      filters.priority,
      filters.case_type_id,
      filters.classification,
      filters.numbering_year,
      filters.sequence_no,
      filters.department_id,
      filters.section_id,
      filters.assignee_id,
      filters.fromDate,
      filters.toDate,
      filters.page,
      filters.limit,
    ],
  );

  const fetcher = useCallback(
    (query: QueryParams, signal: AbortSignal) =>
      casesApi.list(normalizeCaseListQuery(query), signal),
    [],
  );

  const list = usePaginatedList<CaseRecord>(fetcher, serverQuery);

  useEffect(() => {
    if (reloadSignal > 0) {
      list.reload();
    }
  }, [reloadSignal, list.reload]);

  function patchFilters(patch: Partial<CaseListQuery>) {
    setFilters((current) => ({ ...current, ...patch }));
  }

  function refreshAll() {
    list.reload();
    setDetailVersion((value) => value + 1);
  }

  const columns: DataTableColumn<CaseRecord>[] = [
    {
      key: 'case',
      header: t("အမှု"),
      render: (row) => (
        <CellStack
          primary={
            <button
              type="button"
              className="record-link"
              onClick={() => setSelectedCaseId(row.id)}
            >
              {row.case_number}
            </button>
          }
          secondary={`${generatedCaseNumberLabel(row)} · ${row.title}`}
        />
      ),
    },
    {
      key: 'caseType',
      header: COPY.caseType,
      render: (row) => caseTypeLabel(row.case_type, row.case_type_id),
    },
    {
      key: 'classification',
      header: COPY.classification,
      render: (row) => (
        <span className="badge">{classificationLabel(row.classification)}</span>
      ),
    },
    {
      key: 'status',
      header: COPY.status,
      render: (row) => (
        <CellStack
          primary={<CaseStatusBadge status={row.status} />}
          secondary={<CasePriorityBadge priority={row.priority} />}
        />
      ),
    },
    {
      key: 'scope',
      header: t("ဌာန / ဌာနခွဲ"),
      render: (row) => (
        <CellStack
          primary={caseDepartmentLabel(row.department, row.department_id)}
          secondary={caseSectionLabel(row.section, row.section_id)}
        />
      ),
    },
    {
      key: 'assignee',
      header: t("တာဝန်ခံ"),
      render: (row) => <SafeUserCell user={row.assignee} fallback={COPY.none} />,
    },
    {
      key: 'dates',
      header: t("ဖွင့်ချိန် / သတ်မှတ်ရက်"),
      render: (row) => (
        <CellStack
          primary={formatUtcDateTime(row.opened_at)}
          secondary={
            row.due_date
              ? t("သတ်မှတ်ရက် {p0}", { p0: formatUtcDate(row.due_date) })
              : t("သတ်မှတ်ရက် မရှိပါ")
          }
        />
      ),
    },
    {
      key: 'actions',
      header: COPY.actions,
      align: 'right',
      render: (row) => {
        const mutable = isCaseMutable(row);
        const canStatus = transitionTargets(row.status).length > 0;
        return (
          <div className="record-actions record-actions-right">
            <button
              type="button"
              className="button button-ghost button-small"
              onClick={() => setSelectedCaseId(row.id)}
            >
              {COPY.view}
            </button>
            {manager ? (
              <button
                type="button"
                className="button button-secondary button-small"
                onClick={() => setEditing(row)}
                disabled={!mutable}
              >
                {COPY.update}
              </button>
            ) : null}
            {manager ? (
              <button
                type="button"
                className="button button-secondary button-small"
                onClick={() => setAssigning(row)}
                disabled={!mutable}
              >
                {t("တာဝန်ခွဲဝေရန်")}</button>
            ) : null}
            {manager ? (
              <button
                type="button"
                className="button button-secondary button-small"
                onClick={() => setUnassigning(row)}
                disabled={!mutable || !row.assigned_to_id}
              >
                {t("ဖယ်ရှားရန်")}</button>
            ) : null}
            {manager ? (
              <button
                type="button"
                className="button button-primary button-small"
                onClick={() => setStatusChanging(row)}
                disabled={!canStatus}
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
      <CaseFilters
        filters={filters}
        onChange={patchFilters}
        onReset={() => setFilters(DEFAULT_FILTERS)}
        onReload={list.reload}
      />

      {!manager ? <CaseScopeNotice roleCode={roleCode} /> : null}

      <p className="case-helper-text">
        {t('အမှုနံပါတ်နှင့် ခေါင်းစဉ် ရှာဖွေမှုများကို ဆာဗာတွင် စစ်ထုတ်ပါသည်။ ရလဒ်များသည် သင့်ဌာနနှင့် တာဝန်ခွဲဝေမှုအတွင်းသာ ဖြစ်ပါသည်။')}
      </p>

      <section className="card case-card">
        <div className="card-header">
          <div>
            <h2 className="card-title">{t("အမှု မှတ်တမ်း")}</h2>
            <p className="card-subtitle">
              {t("ဆာဗာမှ စာမျက်နှာခွဲ၍ ပြန်လည်ရရှိသော အမှုများ။ အချိန်များကို Asia/Yangon (MMT) ဖြင့် ပြသထားပါသည်။")}</p>
          </div>
        </div>
        <div className="card-body case-card-body">
          {list.error ? <ErrorNotice error={list.error} onRetry={list.reload} /> : null}
          {list.loading ? <TableSkeleton rows={6} columns={6} /> : null}
          {!list.loading && !list.error ? (
            <DataTable
              columns={columns}
              data={list.data}
              rowKey={(row) => row.id}
              emptyTitle={t("အမှု မတွေ့ပါ")}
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

      {selectedCaseId ? (
        <CaseDetailDialog
          caseId={selectedCaseId}
          roleCode={roleCode}
          userId={userId}
          version={detailVersion}
          reloadSignal={reloadSignal}
          onClose={() => setSelectedCaseId(null)}
          onChanged={refreshAll}
          onCreateFile={onCreateFile}
        />
      ) : null}

      <UpdateCaseDialog
        open={Boolean(editing)}
        record={editing}
        onClose={() => setEditing(null)}
        onUpdated={refreshAll}
      />
      <AssignCaseDialog
        open={Boolean(assigning)}
        record={assigning}
        onClose={() => setAssigning(null)}
        onChanged={refreshAll}
      />
      <UnassignCaseDialog
        open={Boolean(unassigning)}
        record={unassigning}
        onClose={() => setUnassigning(null)}
        onChanged={refreshAll}
      />
      <ChangeCaseStatusDialog
        open={Boolean(statusChanging)}
        record={statusChanging}
        onClose={() => setStatusChanging(null)}
        onChanged={refreshAll}
      />
    </>
  );
}
