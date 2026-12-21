import { t } from '../../lib/i18n';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';

import {
  DataTable,
  ErrorNotice,
  Pagination,
  RowActions,
  TableSkeleton,
  type ActionItem,
  type DataTableColumn,
} from '../ui';
import {
  CasePriorityBadge,
  CaseStatusBadge,
  CellStack,
  SafeProjectionNotice,
  SafeUserCell,
} from './CaseBits';
import { PageSection } from '../organization/OrganizationBits';
import { CaseFilters } from './CaseFilters';
import {
  AssignCaseDialog,
  ChangeCaseStatusDialog,
  CreateCaseFileDialog,
  UnassignCaseDialog,
  UpdateCaseDialog,
} from './CaseForms';
import { CaseFileDetailDialog } from './CaseFileDetailDialog';
import { CaseFileInlinePanel } from './CaseFileInlinePanel';
import { usePaginatedList } from '../../hooks/usePaginatedList';
import {
  formatUtcDate,
  formatUtcDateTime,
  validateDateRange,
} from '../../lib/date';
import { COPY } from '../../lib/i18n';
import {
  canManageCases,
  caseDepartmentLabel,
  caseSectionLabel,
  caseTypeLabel,
  classificationLabel,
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

const FILTER_STORAGE_KEY = 'gdcms.case-list.filters';

function readStoredFilters(): CaseListQuery {
  if (typeof window === 'undefined') {
    return DEFAULT_FILTERS;
  }
  try {
    const raw = window.sessionStorage.getItem(FILTER_STORAGE_KEY);
    if (!raw) {
      return DEFAULT_FILTERS;
    }
    const parsed = JSON.parse(raw) as Partial<CaseListQuery>;
    return {
      ...DEFAULT_FILTERS,
      ...parsed,
      page: Number(parsed.page) > 0 ? Number(parsed.page) : 1,
      limit: Number(parsed.limit) > 0 ? Number(parsed.limit) : 20,
    };
  } catch {
    return DEFAULT_FILTERS;
  }
}

export interface CaseListSummary {
  total: number | null;
  visible: number | null;
  page: number | null;
  totalPages: number | null;
}

export function CaseListPanel({
  roleCode,
  userId,
  reloadSignal,
  onSummaryChange,
}: {
  roleCode: string | null | undefined;
  userId?: number | null;
  reloadSignal: number;
  onSummaryChange?: (summary: CaseListSummary) => void;
}) {
  const navigate = useNavigate();
  const [filters, setFilters] = useState<CaseListQuery>(readStoredFilters);
  const [editing, setEditing] = useState<CaseRecord | null>(null);
  const [assigning, setAssigning] = useState<CaseRecord | null>(null);
  const [unassigning, setUnassigning] = useState<CaseRecord | null>(null);
  const [statusChanging, setStatusChanging] = useState<CaseRecord | null>(null);
  const [expandedCaseIds, setExpandedCaseIds] = useState<Set<number>>(
    () => new Set(),
  );
  const [caseFileReloads, setCaseFileReloads] = useState<
    Record<number, number>
  >({});
  const [selectedFile, setSelectedFile] = useState<{
    id: number;
    caseId: number;
  } | null>(null);
  const [createCaseFor, setCreateCaseFor] = useState<CaseRecord | null>(null);

  const manager = canManageCases(roleCode);
  const dateValidation = validateDateRange({
    fromDate: filters.fromDate,
    toDate: filters.toDate,
  });
  const fromDate = dateValidation.error ? '' : dateValidation.fromDate ?? '';
  const toDate = dateValidation.error ? '' : dateValidation.toDate ?? '';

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
      fromDate,
      toDate,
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
      fromDate,
      toDate,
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
    if (typeof window === 'undefined') {
      return;
    }
    try {
      window.sessionStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(filters));
    } catch {
      // Session storage is a convenience only; filtering still works without it.
    }
  }, [filters]);

  useEffect(() => {
    if (reloadSignal > 0) {
      list.reload();
    }
  }, [reloadSignal, list.reload]);

  useEffect(() => {
    const ready = !list.loading && !list.error;
    onSummaryChange?.({
      total: ready ? list.pagination.total : null,
      visible: ready ? list.data.length : null,
      page: ready ? list.pagination.page : null,
      totalPages: ready ? list.pagination.totalPages : null,
    });
  }, [
    list.loading,
    list.error,
    list.pagination.total,
    list.pagination.page,
    list.pagination.totalPages,
    list.data.length,
    onSummaryChange,
  ]);

  function patchFilters(patch: Partial<CaseListQuery>) {
    setFilters((current) => ({ ...current, ...patch }));
  }

  function openCase(caseId: number) {
    navigate(`/cases/${caseId}`);
  }

  function refreshAll() {
    list.reload();
  }

  function toggleCase(caseId: number) {
    setExpandedCaseIds((current) => {
      const next = new Set(current);
      if (next.has(caseId)) {
        next.delete(caseId);
      } else {
        next.add(caseId);
      }
      return next;
    });
  }

  function refreshCaseFiles(caseId: number) {
    setCaseFileReloads((current) => ({
      ...current,
      [caseId]: (current[caseId] ?? 0) + 1,
    }));
  }

  const columns: DataTableColumn<CaseRecord>[] = [
    {
      key: 'case',
      header: t('အမှု'),
      dataLabel: t('အမှု'),
      width: '24%',
      title: (row) =>
        [row.case_number, row.title, `${row.numbering_year}/${row.sequence_no}`]
          .filter(Boolean)
          .join(' · '),
      render: (row) => (
        <div className="case-expand-cell">
          <button
            type="button"
            className="case-expand-toggle"
            aria-expanded={expandedCaseIds.has(row.id)}
            aria-label={
              expandedCaseIds.has(row.id)
                ? t('အမှုဖိုင်များကို ပိတ်ရန်')
                : t('အမှုဖိုင်များကို ဖွင့်ရန်')
            }
            onClick={() => toggleCase(row.id)}
          >
            <span aria-hidden="true">
              {expandedCaseIds.has(row.id) ? '▾' : '▸'}
            </span>
          </button>
          <CellStack
            primary={
              <button
                type="button"
                className="record-link"
                onClick={() => openCase(row.id)}
              >
                {row.case_number}
              </button>
            }
            secondary={`${row.numbering_year}/${row.sequence_no} · ${row.title}`}
          />
        </div>
      ),
    },
    {
      key: 'classification',
      header: COPY.classification,
      dataLabel: COPY.classification,
      width: '14%',
      render: (row) => (
        <CellStack
          primary={<span className="badge">{classificationLabel(row.classification)}</span>}
          secondary={caseTypeLabel(row.case_type, row.case_type_id)}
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
          <CaseStatusBadge status={row.status} />
          <CasePriorityBadge priority={row.priority} />
        </div>
      ),
    },
    {
      key: 'scope',
      header: t('ဌာန / တာဝန်ခံ'),
      dataLabel: t('ဌာန / တာဝန်ခံ'),
      width: '22%',
      render: (row) => (
        <CellStack
          primary={`${caseDepartmentLabel(row.department, row.department_id)} · ${caseSectionLabel(row.section, row.section_id)}`}
          secondary={<SafeUserCell user={row.assignee} fallback={COPY.none} />}
        />
      ),
    },
    {
      key: 'dates',
      header: t('ဖွင့်ချိန် / သတ်မှတ်ရက်'),
      dataLabel: t('ရက်စွဲ'),
      width: '16%',
      render: (row) => (
        <CellStack
          primary={formatUtcDateTime(row.opened_at)}
          secondary={
            row.due_date
              ? t('သတ်မှတ်ရက် {p0}', { p0: formatUtcDate(row.due_date) })
              : t('သတ်မှတ်ရက် မရှိပါ')
          }
        />
      ),
    },
    {
      key: 'actions',
      header: COPY.actions,
      dataLabel: '',
      align: 'right',
      width: '10%',
      render: (row) => {
        const mutable = isCaseMutable(row);
        const actions: ActionItem[] = [
          {
            label: t('ကြည့်ရှုရန်'),
            icon: 'eye',
            tone: 'view',
            onClick: () => openCase(row.id),
          },
        ];

        if (manager) {
          actions.push(
            {
              label: COPY.update,
              icon: 'edit',
              onClick: () => setEditing(row),
              disabled: !mutable,
            },
            {
              label: t('တာဝန်ခွဲဝေရန်'),
              onClick: () => setAssigning(row),
              disabled: !mutable,
            },
            {
              label: t('ဖယ်ရှားရန်'),
              onClick: () => setUnassigning(row),
              disabled: !mutable || !row.assigned_to_id,
            },
            {
              label: t('အခြေအနေ'),
              tone: 'success',
              onClick: () => setStatusChanging(row),
              disabled: transitionTargets(row.status).length === 0,
            },
          );
        }

        return <RowActions items={actions} visibleCount={2} />;
      },
    },
  ];

  function renderExpandedRow(row: CaseRecord) {
    if (!expandedCaseIds.has(row.id)) {
      return null;
    }
    return (
      <CaseFileInlinePanel
        caseRecord={row}
        roleCode={roleCode}
        reloadSignal={caseFileReloads[row.id] ?? 0}
        onCreate={() => setCreateCaseFor(row)}
        onOpenFile={(fileId) => setSelectedFile({ id: fileId, caseId: row.id })}
      />
    );
  }

  return (
    <>
      <CaseFilters
        filters={filters}
        onChange={patchFilters}
        onReset={() => setFilters(DEFAULT_FILTERS)}
        onReload={list.reload}
      />

      <p className="case-helper-text">
        {t('အမှုနံပါတ်နှင့် ခေါင်းစဉ် ရှာဖွေမှုများကို ဆာဗာတွင် စစ်ထုတ်ပါသည်။ ရလဒ်များသည် သင့်ဌာနနှင့် တာဝန်ခွဲဝေမှုအတွင်းသာ ဖြစ်ပါသည်။')}
      </p>

      <PageSection
        variant="workspace"
        title={t('အမှု မှတ်တမ်း')}
        subtitle={t('ဆာဗာမှ စာမျက်နှာခွဲ၍ ပြန်လည်ရရှိသော အမှုများ။ အချိန်များကို Asia/Yangon (MMT) ဖြင့် ပြသထားပါသည်။')}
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
              isRowExpanded={(row) => expandedCaseIds.has(row.id)}
              renderExpandedRow={renderExpandedRow}
              emptyTitle={t('အမှု မတွေ့ပါ')}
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
        <SafeProjectionNotice />
      </PageSection>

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
      <CreateCaseFileDialog
        open={Boolean(createCaseFor)}
        defaultCaseId={createCaseFor?.id ?? null}
        defaultCase={createCaseFor}
        onClose={() => setCreateCaseFor(null)}
        onCreated={() => {
          if (createCaseFor) {
            refreshCaseFiles(createCaseFor.id);
          }
          refreshAll();
        }}
      />
      {selectedFile ? (
        <CaseFileDetailDialog
          fileId={selectedFile.id}
          roleCode={roleCode}
          userId={userId ?? undefined}
          reloadSignal={caseFileReloads[selectedFile.caseId] ?? 0}
          onClose={() => setSelectedFile(null)}
          onChanged={() => refreshCaseFiles(selectedFile.caseId)}
        />
      ) : null}
    </>
  );
}
