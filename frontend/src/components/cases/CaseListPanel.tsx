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
  CaseStatusBadge,
  CellStack,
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
  RequestCaseCancellationDialog,
  ReviewCaseCancellationRequestsDialog,
} from './CaseForms';
import { CaseFileInlinePanel } from './CaseFileInlinePanel';
import { usePaginatedList } from '../../hooks/usePaginatedList';
import {
  formatUtcDateTime,
  validateDateRange,
} from '../../lib/date';
import { COPY } from '../../lib/i18n';
import {
  canManageCases,
  canEditCases,
  caseDepartmentLabel,
  caseSectionLabel,
  caseTypeLabel,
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
  case_type_id: '',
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

export function CaseListPanel({
  roleCode,
  userId,
  reloadSignal,
}: {
  roleCode: string | null | undefined;
  /** Retained for compatibility with existing list panel callers. */
  userId?: number | null;
  reloadSignal: number;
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
  const [createCaseFor, setCreateCaseFor] = useState<CaseRecord | null>(null);
  const [cancellationCase, setCancellationCase] = useState<CaseRecord | null>(null);
  const [reviewCancellationsOpen, setReviewCancellationsOpen] = useState(false);

  const manager = canManageCases(roleCode);
  const editor = canEditCases(roleCode);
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
      case_type_id: filters.case_type_id,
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
      filters.case_type_id,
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
                className="case-title-link"
                onClick={() => openCase(row.id)}
              >
                {row.title}
              </button>
            }
            secondary={`${row.case_number} · ${row.numbering_year}/${row.sequence_no}`}
          />
        </div>
      ),
    },
    {
      key: 'caseType',
      header: COPY.caseType,
      dataLabel: COPY.caseType,
      width: '14%',
      render: (row) => (
        <span className="badge">{caseTypeLabel(row.case_type, row.case_type_id)}</span>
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
      header: t('ဖွင့်ချိန်'),
      dataLabel: t('ရက်စွဲ'),
      width: '16%',
      render: (row) => (
        <CellStack
          primary={formatUtcDateTime(row.opened_at)}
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

        if (editor && (roleCode !== 'staff' || Number(row.assigned_to_id) === Number(userId))) {
          actions.push({
              label: COPY.update,
              icon: 'edit',
              onClick: () => setEditing(row),
              disabled: !mutable,
            });
        }

        if (roleCode === 'staff' && Number(row.assigned_to_id) === Number(userId)) {
          actions.push({
            label: t('ပယ်ဖျက်ရန် တောင်းဆို'),
            icon: 'deactivate',
            onClick: () => setCancellationCase(row),
            disabled: !mutable,
          });
        }

        if (manager) {
          actions.push(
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
        onOpenFile={(fileId) => navigate(`/case-files/${fileId}`)}
      />
    );
  }

  return (
    <>
      {roleCode === 'officer' ? (
        <div className="case-cancellation-toolbar">
          <button type="button" className="button button-primary" onClick={() => setReviewCancellationsOpen(true)}>
            {t('ပယ်ဖျက်ရန် တောင်းဆိုချက်များကို စီမံရန် (Approve / Reject)')}
          </button>
          <p className="field-hint">{t('ဝန်ထမ်းများ တင်ထားသော Case ပယ်ဖျက်ရန် တောင်းဆိုချက်များကို ဤနေရာမှ စစ်ဆေးပြီး အတည်ပြုနိုင်ပါသည်။')}</p>
        </div>
      ) : null}
      <CaseFilters
        filters={filters}
        onChange={patchFilters}
        onReset={() => setFilters(DEFAULT_FILTERS)}
        onReload={list.reload}
      />

      <PageSection
        variant="workspace"
        title={t('အမှုစာရင်း')}
        subtitle={t('စုစုပေါင်း {p0} မှတ်တမ်း · အချိန်ကို မြန်မာစံတော်ချိန်ဖြင့် ပြသထားပါသည်။', {
          p0: list.pagination.total,
        })}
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
      <RequestCaseCancellationDialog
        open={Boolean(cancellationCase)}
        record={cancellationCase}
        onClose={() => setCancellationCase(null)}
        onChanged={refreshAll}
      />
      <ReviewCaseCancellationRequestsDialog
        open={reviewCancellationsOpen}
        onClose={() => setReviewCancellationsOpen(false)}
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
    </>
  );
}
