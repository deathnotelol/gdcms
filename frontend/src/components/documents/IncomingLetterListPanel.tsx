import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  DataTable,
  ErrorNotice,
  Pagination,
  TableSkeleton,
  type DataTableColumn,
} from '../ui';
import { usePaginatedList } from '../../hooks/usePaginatedList';
import { COPY, t } from '../../lib/i18n';
import { formatUtcDateTime } from '../../lib/date';
import {
  canPerformRoutineStep6,
  caseLabel,
  departmentLabel,
  isIncomingLetterMutable,
  letterTransitionTargets,
  sectionLabel,
} from '../../lib/step6';
import {
  incomingLettersApi,
  normalizeIncomingLetterListQuery,
} from '../../services/documentsApi';
import type { QueryParams } from '../../types/api';
import type {
  IncomingLetter,
  IncomingLetterListQuery,
} from '../../types/documents';
import { IncomingLetterFilters } from './IncomingLetterFilters';
import {
  ClassificationBadge,
  LetterStatusBadge,
  SafeStep6UserCell,
  Step6CellStack,
  Step6ScopeNotice,
} from './Step6Bits';
import { IncomingLetterDetailDialog } from './IncomingLetterDetailDialog';
import {
  ChangeIncomingLetterStatusDialog,
  RouteIncomingLetterDialog,
  UpdateIncomingLetterDialog,
} from './IncomingLetterForms';

const DEFAULT_FILTERS: IncomingLetterListQuery = {
  search: '',
  status: '',
  classification: '',
  department_id: '',
  section_id: '',
  case_id: '',
  fromDate: '',
  toDate: '',
  page: 1,
  limit: 20,
};

export function IncomingLetterListPanel({
  roleCode,
  reloadSignal,
}: {
  roleCode: string | null | undefined;
  reloadSignal: number;
}) {
  const [filters, setFilters] = useState<IncomingLetterListQuery>(DEFAULT_FILTERS);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detailVersion, setDetailVersion] = useState(0);
  const [editing, setEditing] = useState<IncomingLetter | null>(null);
  const [routing, setRouting] = useState<IncomingLetter | null>(null);
  const [statusChanging, setStatusChanging] = useState<IncomingLetter | null>(null);

  const canMutate = canPerformRoutineStep6(roleCode);

  const serverQuery = useMemo(
    () => ({
      status: filters.status,
      classification: filters.classification,
      department_id: filters.department_id,
      section_id: filters.section_id,
      case_id: filters.case_id,
      fromDate: filters.fromDate,
      toDate: filters.toDate,
      page: filters.page,
      limit: filters.limit,
    }),
    [
      filters.status,
      filters.classification,
      filters.department_id,
      filters.section_id,
      filters.case_id,
      filters.fromDate,
      filters.toDate,
      filters.page,
      filters.limit,
    ],
  );

  const fetcher = useCallback(
    (query: QueryParams, signal: AbortSignal) =>
      incomingLettersApi.list(normalizeIncomingLetterListQuery(query), signal),
    [],
  );

  const list = usePaginatedList<IncomingLetter>(fetcher, serverQuery);

  useEffect(() => {
    if (reloadSignal > 0) {
      list.reload();
    }
  }, [reloadSignal, list.reload]);

  const visibleRows = useMemo(() => {
    const needle = filters.search?.trim().toLowerCase();
    if (!needle) return list.data;
    return list.data.filter((row) =>
      [row.registry_number, row.reference_number, row.sender, row.subject]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(needle),
    );
  }, [filters.search, list.data]);

  function patchFilters(patch: Partial<IncomingLetterListQuery>) {
    setFilters((current) => ({ ...current, ...patch }));
  }

  function refreshAll() {
    list.reload();
    setDetailVersion((value) => value + 1);
  }

  const columns: DataTableColumn<IncomingLetter>[] = [
    {
      key: 'registry',
      header: t('မှတ်ပုံတင်နံပါတ်'),
      render: (row) => (
        <Step6CellStack
          primary={
            <button type="button" className="record-link" onClick={() => setSelectedId(row.id)}>
              {row.registry_number}
            </button>
          }
          secondary={row.reference_number ?? t('ရည်ညွှန်းနံပါတ် မရှိပါ')}
        />
      ),
    },
    {
      key: 'sender',
      header: t('ပေးပို့သူ / အကြောင်းအရာ'),
      render: (row) => <Step6CellStack primary={row.sender} secondary={row.subject} />,
    },
    {
      key: 'classification',
      header: t('အမျိုးအစားခွဲခြားမှု / အခြေအနေ'),
      render: (row) => (
        <Step6CellStack
          primary={<ClassificationBadge classification={row.classification} />}
          secondary={<LetterStatusBadge status={row.status} />}
        />
      ),
    },
    {
      key: 'scope',
      header: t('Department / Section / Case'),
      render: (row) => (
        <Step6CellStack
          primary={departmentLabel(row.department, row.department_id)}
          secondary={`${sectionLabel(row.section, row.section_id)} · ${caseLabel(row.case, row.case_id)}`}
        />
      ),
    },
    {
      key: 'received',
      header: t('လက်ခံချိန် (MMT)'),
      render: (row) => (
        <Step6CellStack
          primary={formatUtcDateTime(row.received_at)}
          secondary={<SafeStep6UserCell user={row.assignee} fallback={t('တာဝန်ခံ မရှိပါ')} />}
        />
      ),
    },
    {
      key: 'actions',
      header: COPY.actions,
      align: 'right',
      render: (row) => {
        const mutable = isIncomingLetterMutable(row);
        const canStatus = letterTransitionTargets(row.status).length > 0;
        return (
          <div className="record-actions record-actions-right">
            <button type="button" className="button button-ghost button-small" onClick={() => setSelectedId(row.id)}>
              {COPY.view}
            </button>
            {canMutate ? (
              <>
                <button type="button" className="button button-secondary button-small" onClick={() => setEditing(row)} disabled={!mutable}>
                  {COPY.update}
                </button>
                <button type="button" className="button button-secondary button-small" onClick={() => setRouting(row)} disabled={!mutable}>
                  {t('လမ်းကြောင်း')}
                </button>
                <button type="button" className="button button-primary button-small" onClick={() => setStatusChanging(row)} disabled={!canStatus}>
                  {COPY.status}
                </button>
              </>
            ) : null}
          </div>
        );
      },
    },
  ];

  return (
    <>
      <IncomingLetterFilters
        filters={filters}
        onChange={patchFilters}
        onReset={() => setFilters(DEFAULT_FILTERS)}
        onReload={list.reload}
      />
      <Step6ScopeNotice roleCode={roleCode} />
      {filters.search ? (
        <p className="case-helper-text">
          “{filters.search}” {t('ရှာဖွေမှုသည် လက်ရှိ စာမျက်နှာအတွင်းသာ ဖြစ်ပါသည်။ ဆာဗာစစ်ထုတ်မှုအတွက် အခြေအနေ၊ အမျိုးအစားခွဲခြားမှု၊ ID နှင့် ရက်စွဲများကို အသုံးပြုပါ။')}
        </p>
      ) : null}
      <section className="card case-card">
        <div className="card-header">
          <div>
            <h2 className="card-title">{t('အဝင်စာများ')}</h2>
            <p className="card-subtitle">
              {t('ဆာဗာမှ စာမျက်နှာခွဲ၍ ပြန်လည်ရရှိသော အဝင်စာများ။ ဖော်ပြချိန်များကို Asia/Yangon (MMT) ဖြင့် ပြသထားပါသည်။')}
            </p>
          </div>
        </div>
        <div className="card-body case-card-body">
          {list.error ? <ErrorNotice error={list.error} onRetry={list.reload} /> : null}
          {list.loading ? <TableSkeleton rows={6} columns={6} /> : null}
          {!list.loading && !list.error ? (
            <DataTable
              columns={columns}
              data={visibleRows}
              rowKey={(row) => row.id}
              emptyTitle={t('အဝင်စာ မတွေ့ပါ')}
              emptyDescription={t('စစ်ထုတ်မှုများကို ပြင်ဆင်ပြီး ထပ်မံကြည့်ရှုပါ။')}
            />
          ) : null}
        </div>
        <Pagination pagination={list.pagination} onPageChange={(page) => patchFilters({ page })} disabled={list.loading} />
      </section>

      {selectedId ? (
        <IncomingLetterDetailDialog
          letterId={selectedId}
          roleCode={roleCode}
          version={detailVersion}
          onClose={() => setSelectedId(null)}
          onChanged={refreshAll}
        />
      ) : null}

      <UpdateIncomingLetterDialog open={Boolean(editing)} record={editing} onClose={() => setEditing(null)} onUpdated={refreshAll} />
      <RouteIncomingLetterDialog open={Boolean(routing)} record={routing} onClose={() => setRouting(null)} onChanged={refreshAll} />
      <ChangeIncomingLetterStatusDialog open={Boolean(statusChanging)} record={statusChanging} onClose={() => setStatusChanging(null)} onChanged={refreshAll} />
    </>
  );
}
