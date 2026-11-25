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
  Modal,
  Pagination,
  Tabs,
  TableSkeleton,
  type DataTableColumn,
} from '../ui';
import {
  CaseCategoryBadge,
  CaseDetailGrid,
  CaseFileStatusBadge,
  CasePriorityBadge,
  CaseScopeNotice,
  CaseStatusBadge,
  HistoryTimeline,
  HistoryToolbar,
  SafeProjectionNotice,
  SafeUserCell,
  type ToolbarQuery,
} from './CaseBits';
import {
  AssignCaseDialog,
  ChangeCaseStatusDialog,
  UnassignCaseDialog,
  UpdateCaseDialog,
} from './CaseForms';
import { CaseFileDetailDialog } from './CaseFileDetailDialog';
import { RecordContextTrail } from '../workflow/WorkflowTrail';
import { usePaginatedList } from '../../hooks/usePaginatedList';
import { usePhase4Lookups } from '../../hooks/usePhase4Lookups';
import { getErrorMessage } from '../../lib/api';
import {
  formatUtcDate,
  formatUtcDateTime,
} from '../../lib/date';
import { COPY } from '../../lib/i18n';
import { formatRoleLabel } from '../../lib/navigation';
import {
  CASE_STATUS_LABELS,
  canManageCases,
  caseDepartmentLabel,
  casePriorityLabel,
  caseSectionLabel,
  caseTypeLabel,
  caseStatusLabel,
  classificationLabel,
  generatedFileNumberLabel,
  isCaseMutable,
  safeUserLabel,
  transitionTargets,
} from '../../lib/case-management';
import {
  casesApi,
  normalizeCaseFileListQuery,
  normalizeHistoryListQuery,
} from '../../services/caseManagementApi';
import type {
  CaseAssignmentHistory,
  CaseDueDateHistory,
  CaseFileRecord,
  CaseRecord,
  CaseStatus,
  CaseStatusHistory,
} from '../../types/case-management';
import type { QueryParams } from '../../types/api';

type CaseTab = 'overview' | 'status' | 'assignments' | 'dueDates' | 'files';

const DEFAULT_QUERY: ToolbarQuery = {
  fromDate: '',
  toDate: '',
  page: 1,
  limit: 20,
};

function numericFilter(value: string): number | '' {
  if (!value.trim()) {
    return '';
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : '';
}

export function CaseDetailDialog({
  caseId,
  roleCode,
  userId,
  version = 0,
  reloadSignal = 0,
  onClose,
  onChanged,
  onCreateFile,
}: {
  caseId: number;
  roleCode: string | null | undefined;
  userId: number | undefined;
  version?: number;
  reloadSignal?: number;
  onClose: () => void;
  onChanged: () => void;
  onCreateFile: (caseId: number) => void;
}) {
  const [record, setRecord] = useState<CaseRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [localVersion, setLocalVersion] = useState(0);
  const [tab, setTab] = useState<CaseTab>('overview');

  const [historyQuery, setHistoryQuery] = useState<ToolbarQuery>(DEFAULT_QUERY);
  const [historyStatus, setHistoryStatus] = useState<CaseStatus | ''>('');
  const [assignmentQuery, setAssignmentQuery] = useState<ToolbarQuery>(DEFAULT_QUERY);
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [dueDateQuery, setDueDateQuery] = useState<ToolbarQuery>(DEFAULT_QUERY);
  const [filesQuery, setFilesQuery] = useState<ToolbarQuery>(DEFAULT_QUERY);

  const [editOpen, setEditOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [unassignOpen, setUnassignOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [selectedFileId, setSelectedFileId] = useState<number | null>(null);

  const manager = canManageCases(roleCode);
  const lookups = usePhase4Lookups();

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setLoadError(null);

    casesApi
      .get(caseId, controller.signal)
      .then((result) => {
        if (active) {
          setRecord(result);
        }
      })
      .catch((caught: unknown) => {
        if (active && !controller.signal.aborted) {
          setRecord(null);
          setLoadError(getErrorMessage(caught));
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [caseId, version, localVersion]);

  const historyFetcher = useCallback(
    (query: QueryParams, signal: AbortSignal) =>
      casesApi.history(
        caseId,
        { ...normalizeHistoryListQuery(query), status: historyStatus },
        signal,
      ),
    [caseId, historyStatus],
  );

  const assignmentFetcher = useCallback(
    (query: QueryParams, signal: AbortSignal) =>
      casesApi.assignments(
        caseId,
        {
          ...normalizeHistoryListQuery(query),
          assignee_id: numericFilter(assigneeFilter),
        },
        signal,
      ),
    [caseId, assigneeFilter],
  );

  const dueDateFetcher = useCallback(
    (query: QueryParams, signal: AbortSignal) =>
      casesApi.dueDateHistory(caseId, normalizeHistoryListQuery(query), signal),
    [caseId],
  );

  const filesFetcher = useCallback(
    (query: QueryParams, signal: AbortSignal) =>
      casesApi.files(caseId, normalizeCaseFileListQuery(query), signal),
    [caseId],
  );

  const historyParams = useMemo(() => ({ ...historyQuery }), [historyQuery]);
  const assignmentParams = useMemo(() => ({ ...assignmentQuery }), [assignmentQuery]);
  const dueDateParams = useMemo(() => ({ ...dueDateQuery }), [dueDateQuery]);
  const fileParams = useMemo(() => ({ ...filesQuery }), [filesQuery]);

  const history = usePaginatedList<CaseStatusHistory>(historyFetcher, historyParams);
  const assignments = usePaginatedList<CaseAssignmentHistory>(assignmentFetcher, assignmentParams);
  const dueDates = usePaginatedList<CaseDueDateHistory>(dueDateFetcher, dueDateParams);
  const files = usePaginatedList<CaseFileRecord>(filesFetcher, fileParams);

  useEffect(() => {
    if (reloadSignal > 0) {
      files.reload();
    }
  }, [reloadSignal, files.reload]);

  function refreshAll() {
    setLocalVersion((value) => value + 1);
    onChanged();
    history.reload();
    assignments.reload();
    dueDates.reload();
    files.reload();
  }

  function patchQuery(setter: (updater: (current: ToolbarQuery) => ToolbarQuery) => void) {
    return (patch: Partial<ToolbarQuery>) =>
      setter((current) => ({ ...current, ...patch }));
  }

  const mutable = record ? isCaseMutable(record) : false;
  const canStatus = record ? transitionTargets(record.status).length > 0 : false;
  const canMutate = manager && mutable;

  const fileColumns: DataTableColumn<CaseFileRecord>[] = [
    {
      key: 'file',
      header: t("ဖိုင်"),
      render: (row) => (
        <span className="cell-stack">
          <button
            type="button"
            className="record-link"
            onClick={() => setSelectedFileId(row.id)}
          >
            {generatedFileNumberLabel(row.file_number, row.file_reference)}
          </button>
          <span className="cell-muted">{row.file_name}</span>
        </span>
      ),
    },
    {
      key: 'category',
      header: t("အမျိုးအစား"),
      render: (row) => <CaseCategoryBadge category={row.category} />,
    },
    {
      key: 'status',
      header: COPY.status,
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
  ];

  return (
    <>
      <Modal
        open
        onClose={onClose}
        title={record ? `${record.case_number} — ${record.title}` : t("အမှု အသေးစိတ်")}
        wide
        footer={
          <button type="button" className="button button-secondary" onClick={onClose}>
            {COPY.close}
          </button>
        }
      >
        {loadError ? (
          <ErrorNotice error={loadError} onRetry={() => setLocalVersion((v) => v + 1)} />
        ) : null}
        {loading ? <TableSkeleton rows={6} columns={4} /> : null}

        {!loading && record ? (
          <>
            <RecordContextTrail
              items={[
                { label: t('အမှုများ'), to: '/cases' },
                { label: record.case_number },
              ]}
            />
            <div className="case-detail-toolbar">
              <div className="case-detail-badges">
                <CaseStatusBadge status={record.status} />
                <CasePriorityBadge priority={record.priority} />
              </div>
              <div className="record-actions">
                <button
                  type="button"
                  className="button button-secondary button-small"
                  onClick={() => setEditOpen(true)}
                  disabled={!canMutate}
                >
                  {COPY.update}
                </button>
                <button
                  type="button"
                  className="button button-secondary button-small"
                  onClick={() => setAssignOpen(true)}
                  disabled={!canMutate}
                >
                  {t("တာဝန်ခွဲဝေရန်")}</button>
                <button
                  type="button"
                  className="button button-secondary button-small"
                  onClick={() => setUnassignOpen(true)}
                  disabled={!canMutate || !record.assigned_to_id}
                >
                  {t("တာဝန်ဖယ်ရှားရန်")}</button>
                <button
                  type="button"
                  className="button button-primary button-small"
                  onClick={() => setStatusOpen(true)}
                  disabled={!manager || !canStatus}
                >
                  {t("အခြေအနေ ပြောင်းလဲရန်")}</button>
              </div>
            </div>

            {!manager ? <CaseScopeNotice roleCode={roleCode} /> : null}

            <Tabs
              items={[
                { id: 'overview', label: t("အမျဉ်းအချက်အလက်") },
                { id: 'status', label: t("အခြေအနေ မှတ်တမ်း") },
                { id: 'assignments', label: t("တာဝန်ခွဲဝေ မှတ်တမ်း") },
                { id: 'dueDates', label: COPY.dueDateHistory },
                { id: 'files', label: t("အမှုဖိုင်များ ({p0})", { p0: files.pagination.total }) },
              ]}
              active={tab}
              onChange={setTab}
              ariaLabel={t("အမှု အသေးစိတ် ကဏ္ဍများ")}
            />

            {tab === 'overview' ? (
              <div className="case-detail-pane">
                <CaseDetailGrid
                  rows={[
                    { label: COPY.caseNumber, value: record.case_number },
                    { label: COPY.caseType, value: caseTypeLabel(record.case_type, record.case_type_id) },
                    { label: COPY.classification, value: classificationLabel(record.classification) },
                    { label: COPY.caseNumberingYear, value: record.numbering_year },
                    { label: COPY.caseSequence, value: record.sequence_no },
                    { label: t("ခေါင်းစဉ်"), value: record.title },
                    { label: COPY.status, value: caseStatusLabel(record.status) },
                    { label: t("ဦးစားပေး"), value: casePriorityLabel(record.priority) },
                    { label: t("ဌာန"), value: caseDepartmentLabel(record.department, record.department_id) },
                    { label: t("ဌာနခွဲ"), value: caseSectionLabel(record.section, record.section_id) },
                    { label: t("ဖန်တီးသူ"), value: <SafeUserCell user={record.creator} /> },
                    { label: t("လက်ရှိ တာဝန်ခံ"), value: <SafeUserCell user={record.assignee} fallback={COPY.none} /> },
                    { label: t("တာဝန်ခွဲဝေသူ"), value: <SafeUserCell user={record.assigner} fallback={COPY.none} /> },
                    { label: t("တာဝန်ခွဲဝေချိန်"), value: record.assigned_at ? formatUtcDateTime(record.assigned_at) : COPY.none },
                    { label: t("ဖွင့်ချိန်"), value: formatUtcDateTime(record.opened_at) },
                    { label: t("သတ်မှတ်ရက်"), value: record.due_date ? formatUtcDate(record.due_date) : COPY.none },
                    { label: t("ပိတ်သိမ်းချိန်"), value: record.closed_at ? formatUtcDateTime(record.closed_at) : COPY.none },
                    { label: t("ပြန်လည်ဖွင့်ချိန်"), value: record.reopened_at ? formatUtcDateTime(record.reopened_at) : COPY.none },
                    { label: t("ဖော်ပြချက်"), value: record.description ?? COPY.none },
                    { label: t("ဖန်တီးချိန်"), value: formatUtcDateTime(record.created_at) },
                    { label: t("ပြင်ဆင်ချိန်"), value: formatUtcDateTime(record.updated_at) },
                  ]}
                />
                <div className="case-notice-stack">
                  <SafeProjectionNotice />
                  {record.status === 'cancelled' ? (
                    <div className="case-notice-line">
                      {t("ဤအမှုသည် နောက်ဆုံးအခြေအနေဖြစ်သော ပယ်ဖျက်ပြီး ဖြစ်ပါသည်။")}</div>
                  ) : null}
                  {record.status === 'closed' ? (
                    <div className="case-notice-line">
                      {t("ပိတ်သိမ်းပြီး အမှုကို ပြန်လည်ဖွင့်ခြင်းမှသာ နောက်ထပ် လုပ်ဆောင်နိုင်ပါသည်။")}</div>
                  ) : null}
                </div>
              </div>
            ) : null}

            {tab === 'status' ? (
              <div className="case-detail-pane">
                <HistoryToolbar
                  query={historyQuery}
                  onChange={patchQuery(setHistoryQuery)}
                  onReset={() => {
                    setHistoryQuery(DEFAULT_QUERY);
                    setHistoryStatus('');
                  }}
                  onReload={history.reload}
                  actions={
                    <Field label={COPY.status} htmlFor="case-history-status">
                      <select
                        id="case-history-status"
                        value={historyStatus}
                        onChange={(event) => {
                          setHistoryStatus(event.target.value as CaseStatus | '');
                          setHistoryQuery((current) => ({ ...current, page: 1 }));
                        }}
                      >
                        <option value="">{t("အခြေအနေအားလုံး")}</option>
                        {Object.entries(CASE_STATUS_LABELS).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </Field>
                  }
                />
                {history.error ? <ErrorNotice error={history.error} onRetry={history.reload} /> : null}
                {history.loading ? <TableSkeleton rows={4} columns={3} /> : null}
                <HistoryTimeline
                  items={history.data.map((item) => ({
                    id: item.id,
                    title: (
                      <>
                        {item.from_status ? caseStatusLabel(item.from_status) : COPY.none}
                        {' → '}
                        {caseStatusLabel(item.to_status)}
                      </>
                    ),
                    meta: <SafeUserCell user={item.actor} />,
                    details: (
                      <>
                        <strong>{COPY.reason} — </strong>
                        {item.reason ?? COPY.none}
                        {item.notes ? ` · ${COPY.notes} — ${item.notes}` : ''}
                      </>
                    ),
                    createdAt: item.created_at,
                  }))}
                />
                <Pagination
                  pagination={history.pagination}
                  onPageChange={(page) => setHistoryQuery((current) => ({ ...current, page }))}
                  disabled={history.loading}
                />
              </div>
            ) : null}

            {tab === 'assignments' ? (
              <div className="case-detail-pane">
                <HistoryToolbar
                  query={assignmentQuery}
                  onChange={patchQuery(setAssignmentQuery)}
                  onReset={() => setAssignmentQuery(DEFAULT_QUERY)}
                  onReload={assignments.reload}
                  actions={
                    <Field label={t('တာဝန်ခံ')} htmlFor="case-assignment-assignee">
                      <select
                        id="case-assignment-assignee"
                        value={assigneeFilter}
                        disabled={lookups.loading}
                        onChange={(event) => {
                          setAssigneeFilter(event.target.value);
                          setAssignmentQuery((current) => ({ ...current, page: 1 }));
                        }}
                      >
                        <option value="">{t('တာဝန်ခံ အားလုံး')}</option>
                        {lookups.users.map((user) => (
                          <option key={user.id} value={user.id}>
                            {user.fullName || user.username} (@{user.username} ·{' '}
                            {formatRoleLabel(user.roleCode)})
                          </option>
                        ))}
                      </select>
                    </Field>
                  }
                />
                <SafeProjectionNotice />
                {assignments.error ? <ErrorNotice error={assignments.error} onRetry={assignments.reload} /> : null}
                {assignments.loading ? <TableSkeleton rows={4} columns={3} /> : null}
                <HistoryTimeline
                  items={assignments.data.map((item) => ({
                    id: item.id,
                    title: (
                      <>
                        {item.to_assignee_id
                          ? safeUserLabel(item.to_assignee)
                          : t("တာဝန်ဖယ်ရှားပြီး")}
                      </>
                    ),
                    meta: (
                      <>
                        <SafeUserCell user={item.actor} />
                        <span className="cell-muted">
                          {item.from_department || item.to_department
                            ? `${caseDepartmentLabel(item.from_department, item.from_department_id)} → ${caseDepartmentLabel(item.to_department, item.to_department_id)}`
                            : ''}
                          {' · '}
                          {item.from_section || item.to_section
                            ? `${caseSectionLabel(item.from_section, item.from_section_id)} → ${caseSectionLabel(item.to_section, item.to_section_id)}`
                            : ''}
                        </span>
                      </>
                    ),
                    details: (
                      <>
                        <strong>{COPY.reason} — </strong>
                        {item.reason}
                        {item.notes ? ` · ${COPY.notes} — ${item.notes}` : ''}
                      </>
                    ),
                    createdAt: item.created_at,
                  }))}
                />
                <Pagination
                  pagination={assignments.pagination}
                  onPageChange={(page) => setAssignmentQuery((current) => ({ ...current, page }))}
                  disabled={assignments.loading}
                />
              </div>
            ) : null}

            {tab === 'dueDates' ? (
              <div className="case-detail-pane">
                <HistoryToolbar
                  query={dueDateQuery}
                  onChange={patchQuery(setDueDateQuery)}
                  onReset={() => setDueDateQuery(DEFAULT_QUERY)}
                  onReload={dueDates.reload}
                />
                {dueDates.error ? (
                  <ErrorNotice error={dueDates.error} onRetry={dueDates.reload} />
                ) : null}
                {dueDates.loading ? <TableSkeleton rows={4} columns={3} /> : null}
                <HistoryTimeline
                  items={dueDates.data.map((item) => ({
                    id: item.id,
                    title: (
                      <>
                        {item.old_due_date ? formatUtcDate(item.old_due_date) : COPY.none}
                        {' → '}
                        {item.new_due_date ? formatUtcDate(item.new_due_date) : COPY.none}
                      </>
                    ),
                    meta: <SafeUserCell user={item.changer} fallback={COPY.unknown} />,
                    details: (
                      <>
                        <strong>{COPY.reason} — </strong>
                        {item.reason ?? COPY.none}
                      </>
                    ),
                    createdAt: item.changed_at,
                  }))}
                />
                <Pagination
                  pagination={dueDates.pagination}
                  onPageChange={(page) => setDueDateQuery((current) => ({ ...current, page }))}
                  disabled={dueDates.loading}
                />
              </div>
            ) : null}

            {tab === 'files' ? (
              <div className="case-detail-pane">
                <div className="case-toolbar-row">
                  <p className="case-helper-text">
                    {t("ဖိုင်များသည် မက်တာဒေတာ မှတ်တမ်းများဖြစ်ပါသည်။ ဖိုင်အပ်လုဒ် မပါဝင်သေးပါ။")}</p>
                  <button
                    type="button"
                    className="button button-primary button-small"
                    onClick={() => onCreateFile(record.id)}
                    disabled={!mutable}
                    title={
                      mutable
                        ? undefined
                        : t("ပိတ်သိမ်းပြီး သို့မဟုတ် ပယ်ဖျက်ပြီး အမှုတွင် ဖိုင် ထည့်သွင်း၍ မရပါ။")
                    }
                  >
                    {t("အမှုဖိုင် ထည့်သွင်းရန်")}</button>
                </div>
                <HistoryToolbar
                  query={filesQuery}
                  onChange={patchQuery(setFilesQuery)}
                  onReset={() => setFilesQuery(DEFAULT_QUERY)}
                  onReload={files.reload}
                />
                {files.error ? <ErrorNotice error={files.error} onRetry={files.reload} /> : null}
                {files.loading ? <TableSkeleton rows={4} columns={4} /> : null}
                <DataTable
                  columns={fileColumns}
                  data={files.data}
                  rowKey={(row) => row.id}
                  emptyDescription={t("ဤအမှုအတွက် အမှုဖိုင် မရှိသေးပါ။")}
                />
                <Pagination
                  pagination={files.pagination}
                  onPageChange={(page) => setFilesQuery((current) => ({ ...current, page }))}
                  disabled={files.loading}
                />
              </div>
            ) : null}
          </>
        ) : null}
      </Modal>

      <UpdateCaseDialog
        open={editOpen}
        record={record}
        onClose={() => setEditOpen(false)}
        onUpdated={refreshAll}
      />
      <AssignCaseDialog
        open={assignOpen}
        record={record}
        onClose={() => setAssignOpen(false)}
        onChanged={refreshAll}
      />
      <UnassignCaseDialog
        open={unassignOpen}
        record={record}
        onClose={() => setUnassignOpen(false)}
        onChanged={refreshAll}
      />
      <ChangeCaseStatusDialog
        open={statusOpen}
        record={record}
        onClose={() => setStatusOpen(false)}
        onChanged={refreshAll}
      />
      {selectedFileId ? (
        <CaseFileDetailDialog
          fileId={selectedFileId}
          roleCode={roleCode}
          userId={userId}
          version={localVersion}
          reloadSignal={reloadSignal}
          onClose={() => setSelectedFileId(null)}
          onChanged={refreshAll}
        />
      ) : null}
    </>
  );
}
