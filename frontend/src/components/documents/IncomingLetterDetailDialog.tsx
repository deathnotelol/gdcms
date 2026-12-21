import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  ErrorNotice,
  Modal,
  Pagination,
  TableSkeleton,
  Tabs,
} from '../ui';
import { usePaginatedList } from '../../hooks/usePaginatedList';
import { getErrorMessage } from '../../lib/api';
import { formatUtcDateTime } from '../../lib/date';
import { COPY, t } from '../../lib/i18n';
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
  normalizeIncomingLetterHistoryQuery,
  normalizeIncomingLetterRoutingQuery,
} from '../../services/documentsApi';
import type { QueryParams } from '../../types/api';
import type {
  IncomingLetter,
  IncomingLetterRoutingHistory,
  IncomingLetterStatusHistory,
} from '../../types/documents';
import {
  ClassificationBadge,
  LetterStatusBadge,
  SafeStep6UserCell,
  Step6DetailGrid,
  Step6HistoryToolbar,
  Step6Timeline,
  type Step6HistoryQuery,
} from './Step6Bits';
import {
  ChangeIncomingLetterStatusDialog,
  RouteIncomingLetterDialog,
  UpdateIncomingLetterDialog,
} from './IncomingLetterForms';

type TabId = 'overview' | 'status' | 'routing';

const DEFAULT_QUERY: Step6HistoryQuery = {
  fromDate: '',
  toDate: '',
  page: 1,
  limit: 20,
};

export function IncomingLetterDetailDialog({
  letterId,
  roleCode,
  version = 0,
  onClose,
  onChanged,
}: {
  letterId: number;
  roleCode: string | null | undefined;
  version?: number;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [record, setRecord] = useState<IncomingLetter | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [localVersion, setLocalVersion] = useState(0);
  const [tab, setTab] = useState<TabId>('overview');
  const [statusQuery, setStatusQuery] = useState<Step6HistoryQuery>(DEFAULT_QUERY);
  const [routingQuery, setRoutingQuery] = useState<Step6HistoryQuery>(DEFAULT_QUERY);
  const [editOpen, setEditOpen] = useState(false);
  const [routeOpen, setRouteOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);

  const canMutate = canPerformRoutineStep6(roleCode);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setLoadError(null);
    incomingLettersApi
      .get(letterId, controller.signal)
      .then((result) => {
        if (active) setRecord(result);
      })
      .catch((caught: unknown) => {
        if (active && !controller.signal.aborted) {
          setRecord(null);
          setLoadError(getErrorMessage(caught));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [letterId, version, localVersion]);

  const statusFetcher = useCallback(
    (query: QueryParams, signal: AbortSignal) =>
      incomingLettersApi.statusHistory(
        letterId,
        normalizeIncomingLetterHistoryQuery(query),
        signal,
      ),
    [letterId],
  );
  const routingFetcher = useCallback(
    (query: QueryParams, signal: AbortSignal) =>
      incomingLettersApi.routingHistory(
        letterId,
        normalizeIncomingLetterRoutingQuery(query),
        signal,
      ),
    [letterId],
  );

  const statusHistory = usePaginatedList<IncomingLetterStatusHistory>(
    statusFetcher,
    useMemo(() => ({ ...statusQuery }), [statusQuery]),
  );
  const routingHistory = usePaginatedList<IncomingLetterRoutingHistory>(
    routingFetcher,
    useMemo(() => ({ ...routingQuery }), [routingQuery]),
  );

  function refreshAll() {
    setLocalVersion((value) => value + 1);
    statusHistory.reload();
    routingHistory.reload();
    onChanged();
  }

  const mutable = record ? isIncomingLetterMutable(record) : false;
  const canStatus = record ? letterTransitionTargets(record.status).length > 0 : false;

  return (
    <>
      <Modal
        open
        onClose={onClose}
        title={record ? `${record.registry_number} — ${record.subject}` : t('Incoming Letter အသေးစိတ်')}
        wide
        footer={
          <button type="button" className="button button-secondary" onClick={onClose}>
            {COPY.close}
          </button>
        }
      >
        {loadError ? <ErrorNotice error={loadError} onRetry={() => setLocalVersion((v) => v + 1)} /> : null}
        {loading ? <TableSkeleton rows={6} columns={4} /> : null}
        {!loading && record ? (
          <>
            <div className="case-detail-toolbar">
              <div className="case-detail-badges">
                <ClassificationBadge classification={record.classification} />
                <LetterStatusBadge status={record.status} />
              </div>
              {canMutate ? (
                <div className="record-actions">
                  <button type="button" className="button button-secondary button-small" onClick={() => setEditOpen(true)} disabled={!mutable}>
                    {COPY.update}
                  </button>
                  <button type="button" className="button button-secondary button-small" onClick={() => setRouteOpen(true)} disabled={!mutable}>
                    {t('လမ်းကြောင်းပြောင်းရန်')}
                  </button>
                  <button type="button" className="button button-primary button-small" onClick={() => setStatusOpen(true)} disabled={!canStatus}>
                    {t('Status ပြောင်းလဲရန်')}
                  </button>
                </div>
              ) : null}
            </div>

            <Tabs
              items={[
                { id: 'overview', label: t('အကျဉ်းချုပ်') },
                { id: 'status', label: t('Status မှတ်တမ်း') },
                { id: 'routing', label: t('လမ်းကြောင်း မှတ်တမ်း') },
              ]}
              active={tab}
              onChange={setTab}
              ariaLabel={t('Incoming Letter အသေးစိတ် ကဏ္ဍများ')}
            />

            {tab === 'overview' ? (
              <div className="case-detail-pane">
                <Step6DetailGrid
                  rows={[
                    { label: t('မှတ်ပုံတင်နံပါတ်'), value: record.registry_number },
                    { label: t('ရည်ညွှန်းနံပါတ်'), value: record.reference_number ?? COPY.none },
                    { label: t('ပေးပို့သူ'), value: record.sender },
                    { label: t('အကြောင်းအရာ'), value: record.subject },
                    { label: 'Classification', value: record.classification },
                    { label: 'Status', value: record.status },
                    { label: t('လက်ခံချိန် (MMT)'), value: formatUtcDateTime(record.received_at) },
                    { label: 'Department', value: departmentLabel(record.department, record.department_id) },
                    { label: 'Section', value: sectionLabel(record.section, record.section_id) },
                    { label: 'Case', value: caseLabel(record.case, record.case_id) },
                    { label: t('တာဝန်ခံ'), value: <SafeStep6UserCell user={record.assignee} fallback={COPY.none} /> },
                    { label: t('ဖန်တီးသူ'), value: <SafeStep6UserCell user={record.creator} /> },
                    { label: t('နောက်ဆုံး လုပ်ဆောင်သူ'), value: <SafeStep6UserCell user={record.last_actor} fallback={COPY.none} /> },
                    { label: t('လမ်းကြောင်းပြောင်းချိန်'), value: record.routed_at ? formatUtcDateTime(record.routed_at) : COPY.none },
                    { label: t('ဖြေရှင်းချိန်'), value: record.resolved_at ? formatUtcDateTime(record.resolved_at) : COPY.none },
                    { label: t('ပိတ်သိမ်းချိန်'), value: record.closed_at ? formatUtcDateTime(record.closed_at) : COPY.none },
                    { label: t('ဖော်ပြချက်'), value: record.description ?? COPY.none },
                    { label: t('ဖန်တီးချိန်'), value: formatUtcDateTime(record.created_at) },
                    { label: t('ပြင်ဆင်ချိန်'), value: formatUtcDateTime(record.updated_at) },
                  ]}
                />
              </div>
            ) : null}

            {tab === 'status' ? (
              <div className="case-detail-pane">
                <Step6HistoryToolbar
                  query={statusQuery}
                  onChange={(patch) => setStatusQuery((c) => ({ ...c, ...patch }))}
                  onReset={() => setStatusQuery(DEFAULT_QUERY)}
                  onReload={statusHistory.reload}
                />
                {statusHistory.error ? <ErrorNotice error={statusHistory.error} onRetry={statusHistory.reload} /> : null}
                {statusHistory.loading ? <TableSkeleton rows={4} columns={3} /> : null}
                {!statusHistory.loading ? (
                  <Step6Timeline
                    items={statusHistory.data.map((item) => ({
                      id: item.id,
                      title: `${item.from_status ?? '—'} → ${item.to_status}`,
                      meta: <SafeStep6UserCell user={item.actor} />,
                      details: (
                        <>
                          <strong>{COPY.reason} — </strong>{item.reason}
                          {item.notes ? ` · ${COPY.notes} — ${item.notes}` : ''}
                        </>
                      ),
                      createdAt: item.created_at,
                    }))}
                  />
                ) : null}
                <Pagination pagination={statusHistory.pagination} onPageChange={(page) => setStatusQuery((c) => ({ ...c, page }))} disabled={statusHistory.loading} />
              </div>
            ) : null}

            {tab === 'routing' ? (
              <div className="case-detail-pane">
                <Step6HistoryToolbar
                  query={routingQuery}
                  onChange={(patch) => setRoutingQuery((c) => ({ ...c, ...patch }))}
                  onReset={() => setRoutingQuery(DEFAULT_QUERY)}
                  onReload={routingHistory.reload}
                />
                {routingHistory.error ? <ErrorNotice error={routingHistory.error} onRetry={routingHistory.reload} /> : null}
                {routingHistory.loading ? <TableSkeleton rows={4} columns={3} /> : null}
                {!routingHistory.loading ? (
                  <Step6Timeline
                    items={routingHistory.data.map((item) => ({
                      id: item.id,
                      title: t('လမ်းကြောင်း ပြောင်းလဲမှု'),
                      meta: <SafeStep6UserCell user={item.actor} />,
                      details: (
                        <div className="step6-timeline-lines">
                          <div>Department: {departmentLabel(item.from_department, item.from_department_id)} → {departmentLabel(item.to_department, item.to_department_id)}</div>
                          <div>Section: {sectionLabel(item.from_section, item.from_section_id)} → {sectionLabel(item.to_section, item.to_section_id)}</div>
                          <div>Case: {caseLabel(item.from_case, item.from_case_id)} → {caseLabel(item.to_case, item.to_case_id)}</div>
                          <div>{t('တာဝန်ခံ')}: <SafeStep6UserCell user={item.from_assignee} fallback={COPY.none} /> → <SafeStep6UserCell user={item.to_assignee} fallback={COPY.none} /></div>
                          <div><strong>{COPY.reason} — </strong>{item.reason}{item.notes ? ` · ${COPY.notes} — ${item.notes}` : ''}</div>
                        </div>
                      ),
                      createdAt: item.created_at,
                    }))}
                  />
                ) : null}
                <Pagination pagination={routingHistory.pagination} onPageChange={(page) => setRoutingQuery((c) => ({ ...c, page }))} disabled={routingHistory.loading} />
              </div>
            ) : null}
          </>
        ) : null}
      </Modal>

      <UpdateIncomingLetterDialog open={editOpen} record={record} onClose={() => setEditOpen(false)} onUpdated={refreshAll} />
      <RouteIncomingLetterDialog open={routeOpen} record={record} onClose={() => setRouteOpen(false)} onChanged={refreshAll} />
      <ChangeIncomingLetterStatusDialog open={statusOpen} record={record} onClose={() => setStatusOpen(false)} onChanged={refreshAll} />
    </>
  );
}
