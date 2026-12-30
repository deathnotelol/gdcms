import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';

import {
  Alert,
  Badge,
  DataTable,
  ErrorNotice,
  Field,
  FilterBar,
  Modal,
  Pagination,
  TableSkeleton,
  Tabs,
  type BadgeVariant,
  type DataTableColumn,
} from '../../components/ui';
import {
  ClassificationBadge,
  SafeStep6UserCell,
  Step6CellStack,
  Step6DetailGrid,
  Step6HistoryToolbar,
  Step6Timeline,
  type Step6HistoryQuery,
} from '../../components/documents/Step6Bits';
import { useAction } from '../../hooks/useAction';
import { usePaginatedList } from '../../hooks/usePaginatedList';
import { useAuth } from '../../context/AuthContext';
import {
  formatUtcDate,
  formatUtcDateTime,
  validateDateRange,
} from '../../lib/date';
import { COPY, t } from '../../lib/i18n';
import { formatRoleLabel } from '../../lib/navigation';
import {
  canManageSubmissionWorkflow,
  canReviewSubmission,
  submissionLineageLabel,
  submissionStatusLabel,
  submissionStatusVariant,
  submissionTypeLabel,
} from '../../lib/submissions';
import {
  normalizeSubmissionHistoryQuery,
  normalizeSubmissionListQuery,
  submissionsApi,
} from '../../services/submissionsApi';
import { SECURITY_CLASSIFICATIONS } from '../../types/documents';
import type { SecurityClassification } from '../../types/documents';
import type {
  ResubmitSubmissionDto,
  SubmissionLineageSummary,
  SubmissionListQuery,
  SubmissionRecord,
  SubmissionRoutingHistory,
  SubmissionStatus,
  SubmissionStatusHistory,
  SubmissionType,
} from '../../types/submissions';
import type { QueryParams } from '../../types/api';
import { useSearchParams } from 'react-router-dom';

const DEFAULT_FILTERS: SubmissionListQuery = {
  search: '',
  status: '',
  submission_type: '',
  classification: '',
  case_id: '',
  case_file_id: '',
  document_id: '',
  department_id: '',
  section_id: '',
  fromDate: '',
  toDate: '',
  page: 1,
  limit: 20,
};

const DEFAULT_HISTORY_QUERY: Step6HistoryQuery = {
  fromDate: '',
  toDate: '',
  page: 1,
  limit: 20,
};

const STATUSES: readonly SubmissionStatus[] = [
  'draft',
  'submitted',
  'in_review',
  'returned',
  'approved',
  'rejected',
  'archived',
  'cancelled',
];

const TYPES: readonly SubmissionType[] = [
  'case',
  'case_file',
  'document',
  'general',
];

function optionalText(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed || undefined;
}

function optionalNumber(value: string): number | undefined {
  if (!value.trim()) {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : undefined;
}

function roleBadgeVariant(roleCode: string | null | undefined): BadgeVariant {
  if (roleCode === 'system_administrator') return 'warning';
  if (roleCode === 'executive_officer') return 'accent';
  if (canManageSubmissionWorkflow(roleCode)) return 'brand';
  return 'info';
}

function lineageDecision(item: SubmissionLineageSummary | null | undefined) {
  if (!item) {
    return COPY.none;
  }
  return item.decision_reason
    ? `${item.decision_reason}${item.decided_at ? ` · ${formatUtcDateTime(item.decided_at)}` : ''}`
    : COPY.none;
}

export function SubmissionsPage() {
  const { session } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const roleCode = session?.user.roleCode;
  const [filters, setFilters] = useState<SubmissionListQuery>(DEFAULT_FILTERS);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detailVersion, setDetailVersion] = useState(0);
  const [resubmitting, setResubmitting] = useState<SubmissionRecord | null>(null);

  useEffect(() => {
    const openId = Number(searchParams.get('open'));
    if (Number.isInteger(openId) && openId > 0) {
      setSelectedId(openId);
      const next = new URLSearchParams(searchParams);
      next.delete('open');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const canMutate = canManageSubmissionWorkflow(roleCode);
  const canReview = canReviewSubmission(roleCode);
  const dateValidation = validateDateRange({
    fromDate: filters.fromDate,
    toDate: filters.toDate,
  });

  const serverQuery = useMemo(
    () => ({
      status: filters.status,
      submission_type: filters.submission_type,
      classification: filters.classification,
      case_id: filters.case_id,
      case_file_id: filters.case_file_id,
      document_id: filters.document_id,
      department_id: filters.department_id,
      section_id: filters.section_id,
      fromDate: filters.fromDate,
      toDate: filters.toDate,
      page: filters.page,
      limit: filters.limit,
    }),
    [
      filters.status,
      filters.submission_type,
      filters.classification,
      filters.case_id,
      filters.case_file_id,
      filters.document_id,
      filters.department_id,
      filters.section_id,
      filters.fromDate,
      filters.toDate,
      filters.page,
      filters.limit,
    ],
  );

  const fetcher = useCallback(
    (query: QueryParams, signal: AbortSignal) =>
      submissionsApi.list(normalizeSubmissionListQuery(query), signal),
    [],
  );

  const list = usePaginatedList<SubmissionRecord>(fetcher, serverQuery);

  const visibleRows = useMemo(() => {
    const needle = filters.search?.trim().toLowerCase();
    if (!needle) {
      return list.data;
    }
    return list.data.filter((row) =>
      [
        row.submission_number,
        row.title,
        submissionStatusLabel(row.status),
        submissionTypeLabel(row.submission_type),
        row.classification,
        row.requested_classification ?? '',
        `v${row.version_number}`,
        `seq ${row.sequence_no}`,
        row.case?.case_number ?? '',
        row.case_file?.file_number ?? row.case_file?.file_reference ?? '',
        row.decision_reason ?? '',
        submissionLineageLabel(row.parent_submission),
        submissionLineageLabel(row.supersedes_submission),
      ]
        .join(' ')
        .toLowerCase()
        .includes(needle),
    );
  }, [filters.search, list.data]);

  function patchFilters(patch: Partial<SubmissionListQuery>) {
    setFilters((current) => ({ ...current, ...patch }));
  }

  function refreshAll() {
    list.reload();
    setDetailVersion((value) => value + 1);
  }

  const columns: DataTableColumn<SubmissionRecord>[] = [
    {
      key: 'number',
      header: 'Submission',
      render: (row) => (
        <Step6CellStack
          primary={
            <button
              type="button"
              className="link-button"
              onClick={() => setSelectedId(row.id)}
            >
              {row.submission_number}
            </button>
          }
          secondary={`v${row.version_number} · seq ${row.sequence_no}`}
        />
      ),
    },
    {
      key: 'title',
      header: 'Title',
      render: (row) => (
        <Step6CellStack
          primary={row.title}
          secondary={submissionTypeLabel(row.submission_type)}
        />
      ),
    },
    {
      key: 'status',
      header: COPY.status,
      render: (row) => (
        <Badge variant={submissionStatusVariant(row.status)}>
          {submissionStatusLabel(row.status)}
        </Badge>
      ),
    },
    {
      key: 'classification',
      header: COPY.classification,
      render: (row) => (
        <span className="cell-stack">
          <ClassificationBadge classification={row.classification} />
          {row.requested_classification ? (
            <span className="cell-stack">
              <span className="cell-muted">{t('တောင်းခံထားသည့် အဆင့်')}</span>
              <ClassificationBadge classification={row.requested_classification} />
            </span>
          ) : null}
        </span>
      ),
    },
    {
      key: 'lineage',
      header: 'Lineage',
      render: (row) => (
        <span className="cell-stack">
          <span className="cell-muted">
            Parent: {submissionLineageLabel(row.parent_submission)}
          </span>
          <span className="cell-muted">
            Supersedes: {submissionLineageLabel(row.supersedes_submission)}
          </span>
        </span>
      ),
    },
    {
      key: 'dates',
      header: 'Dates',
      render: (row) => (
        <span className="cell-stack">
          <span>{row.submitted_at ? formatUtcDate(row.submitted_at) : COPY.none}</span>
          <span className="cell-muted">
            {row.decided_at ? `Decided ${formatUtcDate(row.decided_at)}` : COPY.none}
          </span>
        </span>
      ),
    },
    {
      key: 'actions',
      header: COPY.actions,
      render: (row) => (
        <div className="record-actions">
          <button
            type="button"
            className="button button-ghost button-small"
            onClick={() => setSelectedId(row.id)}
          >
            {COPY.view}
          </button>
          {row.status === 'returned' && canMutate && !row.requested_classification ? (
            <button
              type="button"
              className="button button-primary button-small"
              onClick={() => setResubmitting(row)}
            >
              {COPY.resubmit}
            </button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <>
      <div className="page-header">
        <div>
          <p className="eyebrow">{t('တင်သွင်းမှု စီမံခန့်ခွဲမှု · UI အဆင့် ၁၀')}</p>
          <h1>Submissions</h1>
          <p>
            {t(
              'တင်သွင်းမှုများကို ရှာဖွေပြီး အခြေအနေ၊ လမ်းကြောင်းနှင့် မျိုးရိုး မှတ်တမ်းများ ကြည့်ရှုပါ။ ပြန်လွှဲထားသော မှတ်တမ်းကိုသာ ပြန်လည်တင်ပြနိုင်ပါသည်။',
            )}
          </p>
        </div>
        <div className="page-header-actions">
          <Badge variant={roleBadgeVariant(roleCode)}>{formatRoleLabel(roleCode)}</Badge>
          <button
            type="button"
            className="button button-secondary"
            onClick={refreshAll}
          >
            {COPY.refresh}
          </button>
        </div>
      </div>

      <Alert variant="info" title={COPY.scopeProtected}>
        {canMutate
          ? t(
              'ပြန်လည်တင်ပြခြင်း အပါအဝင် လုပ်ဆောင်ချက်များသည် လမ်းညွှန်ချက်သာ ဖြစ်ပါသည်။ ဆာဗာမှ နောက်ဆုံး ဆုံးဖြတ်ပါသည်။',
            )
          : t('လုပ်ဆောင်ချက် ခလုတ်များကို သင့် Role အတွက် ပုံမှန်လုပ်ဆောင်ချက်အဖြစ် မပြသပါ။')}
      </Alert>

      <FilterBar
        actions={
          <>
            <button
              type="button"
              className="button button-secondary button-small"
              onClick={refreshAll}
              disabled={list.loading}
            >
              {COPY.refresh}
            </button>
            <button
              type="button"
              className="button button-ghost button-small"
              onClick={() => setFilters(DEFAULT_FILTERS)}
              disabled={filters === DEFAULT_FILTERS}
            >
              {t('စစ်ထုတ်မှု ရှင်းလင်းရန်')}
            </button>
          </>
        }
      >
        <Field
          label={t('ရှာဖွေရန်')}
          htmlFor="submission-filter-search"
          hint={t('လက်ရှိ စာမျက်နှာအတွင်းသာ ရှာဖွေပါသည်။')}
        >
          <input
            id="submission-filter-search"
            type="search"
            value={filters.search ?? ''}
            onChange={(event) =>
              patchFilters({ search: event.target.value, page: 1 })
            }
            placeholder={t('နံပါတ်၊ ခေါင်းစဉ် သို့မဟုတ် ဆုံးဖြတ်ချက်')}
          />
        </Field>
        <Field label={COPY.status} htmlFor="submission-filter-status">
          <select
            id="submission-filter-status"
            value={filters.status ?? ''}
            onChange={(event) =>
              patchFilters({
                status: event.target.value as SubmissionListQuery['status'],
                page: 1,
              })
            }
          >
            <option value="">{t('အခြေအနေအားလုံး')}</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {submissionStatusLabel(status)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('တင်သွင်းမှု အမျိုးအစား')} htmlFor="submission-filter-type">
          <select
            id="submission-filter-type"
            value={filters.submission_type ?? ''}
            onChange={(event) =>
              patchFilters({
                submission_type: event.target
                  .value as SubmissionListQuery['submission_type'],
                page: 1,
              })
            }
          >
            <option value="">{t('အမျိုးအစားအားလုံး')}</option>
            {TYPES.map((type) => (
              <option key={type} value={type}>
                {submissionTypeLabel(type)}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label={COPY.classification}
          htmlFor="submission-filter-classification"
        >
          <select
            id="submission-filter-classification"
            value={filters.classification ?? ''}
            onChange={(event) =>
              patchFilters({
                classification: event.target
                  .value as SubmissionListQuery['classification'],
                page: 1,
              })
            }
          >
            <option value="">{t('အမျိုးအစားခွဲခြားမှုအားလုံး')}</option>
            {SECURITY_CLASSIFICATIONS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label={COPY.fromDate}
          htmlFor="submission-filter-from"
          error={dateValidation.error}
        >
          <input
            id="submission-filter-from"
            type="date"
            value={filters.fromDate ?? ''}
            onChange={(event) =>
              patchFilters({ fromDate: event.target.value, page: 1 })
            }
          />
        </Field>
        <Field label={COPY.toDate} htmlFor="submission-filter-to">
          <input
            id="submission-filter-to"
            type="date"
            value={filters.toDate ?? ''}
            onChange={(event) =>
              patchFilters({ toDate: event.target.value, page: 1 })
            }
          />
        </Field>
        <Field label={COPY.rowsPerPage} htmlFor="submission-filter-limit">
          <select
            id="submission-filter-limit"
            value={filters.limit}
            onChange={(event) =>
              patchFilters({ limit: Number(event.target.value), page: 1 })
            }
          >
            {[10, 20, 50, 100].map((limit) => (
              <option key={limit} value={limit}>
                {limit}
              </option>
            ))}
          </select>
        </Field>
      </FilterBar>

      {list.error ? (
        <ErrorNotice error={list.error} onRetry={list.reload} />
      ) : null}
      {list.loading ? <TableSkeleton rows={6} columns={7} /> : null}
      {!list.loading ? (
        <DataTable
          columns={columns}
          data={visibleRows}
          rowKey={(row) => row.id}
        />
      ) : null}
      <Pagination
        pagination={list.pagination}
        onPageChange={(page) => patchFilters({ page })}
        disabled={list.loading}
      />

      {selectedId !== null ? (
        <SubmissionDetailDialog
          id={selectedId}
          version={detailVersion}
          canMutate={canMutate}
          canReview={canReview}
          isAssistantSecretary={roleCode === 'assistant_secretary'}
          onClose={() => setSelectedId(null)}
          onChanged={refreshAll}
          onResubmit={(record) => setResubmitting(record)}
        />
      ) : null}

      <ResubmitSubmissionDialog
        open={Boolean(resubmitting)}
        record={resubmitting}
        onClose={() => setResubmitting(null)}
        onSubmitted={(created) => {
          setResubmitting(null);
          setSelectedId(created.id);
          refreshAll();
        }}
      />

      <p className="case-page-footer">
        {COPY.scopeProtected} {t('ရက်စွဲ စစ်ထုတ်မှုများကို UTC YYYY-MM-DD ဖြင့် ပို့ပါသည်။')}
      </p>
    </>
  );
}

type DetailTab = 'overview' | 'status' | 'routing' | 'lineage';

function SubmissionDetailDialog({
  id,
  version,
  canMutate,
  canReview,
  onClose,
  onChanged,
  onResubmit,
  isAssistantSecretary,
}: {
  id: number;
  version: number;
  canMutate: boolean;
  canReview: boolean;
  isAssistantSecretary: boolean;
  onClose: () => void;
  onChanged: () => void;
  onResubmit: (record: SubmissionRecord) => void;
}) {
  const [record, setRecord] = useState<SubmissionRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [localVersion, setLocalVersion] = useState(0);
  const [tab, setTab] = useState<DetailTab>('overview');
  const [historyQuery, setHistoryQuery] =
    useState<Step6HistoryQuery>(DEFAULT_HISTORY_QUERY);
  const [routingQuery, setRoutingQuery] =
    useState<Step6HistoryQuery>(DEFAULT_HISTORY_QUERY);
  const [lineageQuery, setLineageQuery] =
    useState<Step6HistoryQuery>(DEFAULT_HISTORY_QUERY);
  const [decisionAction, setDecisionAction] = useState<'approve' | 'reject' | 'return' | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [decisionNotes, setDecisionNotes] = useState('');
  const [decisionValidationError, setDecisionValidationError] = useState<string | null>(null);
  const { busy: decisionBusy, error: decisionError, run: runDecision } = useAction();

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setLoadError(null);
    submissionsApi
      .get(id, controller.signal)
      .then((result) => {
        if (active) {
          setRecord(result);
        }
      })
      .catch((caught: unknown) => {
        if (active && !controller.signal.aborted) {
          setRecord(null);
          setLoadError(
            caught instanceof Error ? caught.message : String(caught),
          );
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
  }, [id, version, localVersion]);

  const historyFetcher = useCallback(
    (query: QueryParams, signal: AbortSignal) =>
      submissionsApi.history(
        id,
        normalizeSubmissionHistoryQuery(query),
        signal,
      ),
    [id],
  );
  const routingFetcher = useCallback(
    (query: QueryParams, signal: AbortSignal) =>
      submissionsApi.routingHistory(
        id,
        normalizeSubmissionHistoryQuery(query),
        signal,
      ),
    [id],
  );
  const lineageFetcher = useCallback(
    (query: QueryParams, signal: AbortSignal) =>
      submissionsApi.lineage(
        id,
        normalizeSubmissionHistoryQuery(query),
        signal,
      ),
    [id],
  );

  const historyParams = useMemo(() => ({ ...historyQuery }), [historyQuery]);
  const routingParams = useMemo(() => ({ ...routingQuery }), [routingQuery]);
  const lineageParams = useMemo(() => ({ ...lineageQuery }), [lineageQuery]);

  const statusHistory = usePaginatedList<SubmissionStatusHistory>(
    historyFetcher,
    historyParams,
  );
  const routingHistory = usePaginatedList<SubmissionRoutingHistory>(
    routingFetcher,
    routingParams,
  );
  const lineage = usePaginatedList<SubmissionLineageSummary>(
    lineageFetcher,
    lineageParams,
  );

  function refreshDetail() {
    setLocalVersion((value) => value + 1);
    statusHistory.reload();
    routingHistory.reload();
    lineage.reload();
    onChanged();
  }

  const isClassificationRequest = Boolean(record?.requested_classification);
  const canReviewThisRecord = isClassificationRequest
    ? isAssistantSecretary
    : canReview;
  const canResubmit = Boolean(
    record && record.status === 'returned' && canMutate && !isClassificationRequest,
  );

  async function handleClassificationDecision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDecisionValidationError(null);
    if (!record || !decisionAction || !decisionReason.trim()) {
      setDecisionValidationError(t('ဆုံးဖြတ်ချက်အတွက် အကြောင်းပြချက် မဖြစ်မနေ လိုအပ်ပါသည်။'));
      return;
    }
    const body = {
      reason: decisionReason.trim(),
      ...(decisionNotes.trim() ? { notes: decisionNotes.trim() } : {}),
    };
    const operation = decisionAction === 'approve'
      ? submissionsApi.approve(record.id, body)
      : decisionAction === 'reject'
        ? submissionsApi.reject(record.id, body)
        : submissionsApi.returnToSubmitter(record.id, body);
    const completed = await runDecision(
      () => operation,
      { title: decisionAction === 'approve' ? t('Classification အတည်ပြုပြီး') : decisionAction === 'reject' ? t('တောင်းခံမှု ပယ်ချပြီး') : t('ပြင်ဆင်ရန် ပြန်ပို့ပြီး') },
    );
    if (completed) {
      setDecisionAction(null);
      setDecisionReason('');
      setDecisionNotes('');
      refreshDetail();
      onChanged();
    }
  }

  return (
    <>
      <Modal
      open
      onClose={onClose}
      wide
      title={record ? record.submission_number : 'Submission detail'}
      footer={
        <>
          <button
            type="button"
            className="button button-secondary"
            onClick={onClose}
          >
            {COPY.close}
          </button>
          {isClassificationRequest && isAssistantSecretary && record?.status === 'in_review' ? (
            <>
              <button type="button" className="button button-secondary" onClick={() => {
                  setDecisionReason('');
                  setDecisionNotes('');
                  setDecisionValidationError(null);
                  setDecisionAction('return');
                }}>
                {t('ပြင်ဆင်ရန် ပြန်ပို့မည်')}
              </button>
              <button type="button" className="button button-danger" onClick={() => {
                  setDecisionReason('');
                  setDecisionNotes('');
                  setDecisionValidationError(null);
                  setDecisionAction('reject');
                }}>
                {t('ပယ်ချရန်')}
              </button>
              <button type="button" className="button button-primary" onClick={() => {
                  setDecisionReason('');
                  setDecisionNotes('');
                  setDecisionValidationError(null);
                  setDecisionAction('approve');
                }}>
                {t('အတည်ပြုရန်')}
              </button>
            </>
          ) : null}
          {canResubmit && record ? (
            <button
              type="button"
              className="button button-primary"
              onClick={() => onResubmit(record)}
            >
              {COPY.resubmit}
            </button>
          ) : null}
        </>
      }
    >
      {loadError ? <ErrorNotice error={loadError} onRetry={refreshDetail} /> : null}
      {loading ? <TableSkeleton rows={6} columns={3} /> : null}

      {record ? (
        <>
          <Tabs
            items={[
              { id: 'overview', label: t('အကျဉ်းချုပ်') },
              { id: 'status', label: COPY.status },
              { id: 'routing', label: t('လမ်းကြောင်း မှတ်တမ်း') },
              { id: 'lineage', label: t('မျိုးရိုး မှတ်တမ်း') },
            ]}
            active={tab}
            onChange={setTab}
            ariaLabel={t('တင်သွင်းမှု အသေးစိတ် ကဏ္ဍများ')}
          />

          {tab === 'overview' ? (
            <div className="case-detail-pane">
              <Step6DetailGrid
                rows={[
                  { label: 'Submission', value: record.submission_number },
                  { label: 'Title', value: record.title },
                  {
                    label: 'Type',
                    value: submissionTypeLabel(record.submission_type),
                  },
                  {
                    label: COPY.status,
                    value: (
                      <Badge variant={submissionStatusVariant(record.status)}>
                        {submissionStatusLabel(record.status)}
                      </Badge>
                    ),
                  },
                  {
                    label: COPY.classification,
                    value: (
                      <span className="cell-stack">
                        <ClassificationBadge classification={record.classification} />
                        {record.requested_classification ? (
                          <span className="cell-stack">
                            <span className="cell-muted">{t('တောင်းခံထားသည့် အဆင့်')}</span>
                            <ClassificationBadge classification={record.requested_classification} />
                          </span>
                        ) : null}
                      </span>
                    ),
                  },
                  {
                    label: 'Version / sequence',
                    value: `v${record.version_number} · seq ${record.sequence_no}`,
                  },
                  { label: COPY.reason, value: record.reason },
                  {
                    label: 'Parent',
                    value: submissionLineageLabel(record.parent_submission),
                  },
                  {
                    label: 'Supersedes',
                    value: submissionLineageLabel(record.supersedes_submission),
                  },
                  {
                    label: 'Case',
                    value: record.case
                      ? `${record.case.case_number} — ${record.case.title}`
                      : COPY.none,
                  },
                  {
                    label: 'Case file',
                    value: record.case_file
                      ? `${record.case_file.file_number ?? record.case_file.file_reference} — ${record.case_file.file_name}`
                      : COPY.none,
                  },
                  {
                    label: 'Assignee',
                    value: <SafeStep6UserCell user={record.assignee} />,
                  },
                  {
                    label: 'Creator',
                    value: <SafeStep6UserCell user={record.creator} />,
                  },
                  {
                    label: 'Submitted',
                    value: record.submitted_at
                      ? formatUtcDateTime(record.submitted_at)
                      : COPY.none,
                  },
                  {
                    label: 'Decided',
                    value: record.decided_at
                      ? formatUtcDateTime(record.decided_at)
                      : COPY.none,
                  },
                ]}
              />

              {record.status === 'returned' || record.decision_reason ? (
                <Alert variant="warning" title={COPY.returnedDecision}>
                  <span>{record.decision_reason ?? COPY.none}</span>
                  {record.decided_at ? (
                    <span className="cell-muted">
                      {' · '}
                      {formatUtcDateTime(record.decided_at)}
                    </span>
                  ) : null}
                  {record.decision_notes ? (
                    <span className="cell-stack">
                      <span className="cell-muted">{record.decision_notes}</span>
                    </span>
                  ) : null}
                </Alert>
              ) : null}

              {record.parent_submission || record.supersedes_submission ? (
                <Step6DetailGrid
                  rows={[
                    {
                      label: 'Parent decision',
                      value: lineageDecision(record.parent_submission),
                    },
                    {
                      label: 'Superseded decision',
                      value: lineageDecision(record.supersedes_submission),
                    },
                  ]}
                />
              ) : null}

              {canResubmit ? (
                <Alert variant="info" title={COPY.resubmit}>
                  {t(
                    'ပြန်လည်တင်ပြသည့်အခါ အကြောင်းပြချက် မဖြစ်မနေ လိုအပ်ပါသည်။ မူရင်း ဆုံးဖြတ်ချက်ကို မျိုးရိုး မှတ်တမ်းတွင် ထိန်းသိမ်းပါသည်။',
                  )}
                </Alert>
              ) : null}

              {isClassificationRequest ? (
                <Alert variant="info" title={t('Document Classification တောင်းခံမှု')}>
                  {t('Officer သို့မဟုတ် Staff က တင်ပြထားသော အဆင့်မြှင့်တောင်းခံမှု ဖြစ်ပါသည်။ သက်ဆိုင်ရာ Department ၏ Assistant Secretary ကသာ အတည်ပြု၊ ပယ်ချ သို့မဟုတ် ပြန်ပို့နိုင်ပါသည်။')}
                </Alert>
              ) : canReviewThisRecord ? (
                <p className="case-notice-footnote">
                  {t('ဆုံးဖြတ်ချက် လုပ်ဆောင်ချက်များကို ဆာဗာမှသာ အတည်ပြုပါသည်။')}
                </p>
              ) : null}
            </div>
          ) : null}

          {tab === 'status' ? (
            <div className="case-detail-pane">
              <Step6HistoryToolbar
                query={historyQuery}
                onChange={(patch) =>
                  setHistoryQuery((current) => ({ ...current, ...patch }))
                }
                onReset={() => setHistoryQuery(DEFAULT_HISTORY_QUERY)}
                onReload={statusHistory.reload}
              />
              {statusHistory.error ? (
                <ErrorNotice
                  error={statusHistory.error}
                  onRetry={statusHistory.reload}
                />
              ) : null}
              {statusHistory.loading ? <TableSkeleton rows={4} columns={3} /> : null}
              <Step6Timeline
                items={statusHistory.data.map((item) => ({
                  id: item.id,
                  title: `${submissionStatusLabel(item.from_status ?? 'draft')} → ${submissionStatusLabel(item.to_status)}`,
                  meta: <SafeStep6UserCell user={item.actor} />,
                  details: (
                    <>
                      <strong>{COPY.reason} — </strong>
                      {item.reason}
                    </>
                  ),
                  createdAt: item.created_at,
                }))}
              />
              <Pagination
                pagination={statusHistory.pagination}
                onPageChange={(page) =>
                  setHistoryQuery((current) => ({ ...current, page }))
                }
                disabled={statusHistory.loading}
              />
            </div>
          ) : null}

          {tab === 'routing' ? (
            <div className="case-detail-pane">
              <Step6HistoryToolbar
                query={routingQuery}
                onChange={(patch) =>
                  setRoutingQuery((current) => ({ ...current, ...patch }))
                }
                onReset={() => setRoutingQuery(DEFAULT_HISTORY_QUERY)}
                onReload={routingHistory.reload}
              />
              {routingHistory.error ? (
                <ErrorNotice
                  error={routingHistory.error}
                  onRetry={routingHistory.reload}
                />
              ) : null}
              {routingHistory.loading ? <TableSkeleton rows={4} columns={3} /> : null}
              <Step6Timeline
                items={routingHistory.data.map((item) => ({
                  id: item.id,
                  title: `Department ${item.from_department_id ?? '—'} → ${item.to_department_id}`,
                  meta: <SafeStep6UserCell user={item.actor} />,
                  details: (
                    <>
                      <strong>{COPY.reason} — </strong>
                      {item.reason}
                    </>
                  ),
                  createdAt: item.created_at,
                }))}
              />
              <Pagination
                pagination={routingHistory.pagination}
                onPageChange={(page) =>
                  setRoutingQuery((current) => ({ ...current, page }))
                }
                disabled={routingHistory.loading}
              />
            </div>
          ) : null}

          {tab === 'lineage' ? (
            <div className="case-detail-pane">
              <Step6HistoryToolbar
                query={lineageQuery}
                onChange={(patch) =>
                  setLineageQuery((current) => ({ ...current, ...patch }))
                }
                onReset={() => setLineageQuery(DEFAULT_HISTORY_QUERY)}
                onReload={lineage.reload}
              />
              {lineage.error ? (
                <ErrorNotice error={lineage.error} onRetry={lineage.reload} />
              ) : null}
              {lineage.loading ? <TableSkeleton rows={4} columns={3} /> : null}
              <Step6Timeline
                items={[
                  ...(record.parent_submission
                    ? [
                        {
                          id: -record.parent_submission.id,
                          title: `Parent · ${submissionLineageLabel(record.parent_submission)}`,
                          details: `Decision: ${lineageDecision(record.parent_submission)}`,
                          createdAt: record.parent_submission.created_at,
                        },
                      ]
                    : []),
                  ...(record.supersedes_submission
                    ? [
                        {
                          id: -record.supersedes_submission.id - 1_000_000,
                          title: `Supersedes · ${submissionLineageLabel(record.supersedes_submission)}`,
                          details: `Decision: ${lineageDecision(record.supersedes_submission)}`,
                          createdAt: record.supersedes_submission.created_at,
                        },
                      ]
                    : []),
                  ...lineage.data.map((item) => ({
                    id: item.id,
                    title: submissionLineageLabel(item),
                    details: `Decision: ${lineageDecision(item)}`,
                    createdAt: item.created_at,
                  })),
                ]}
              />
              <Pagination
                pagination={lineage.pagination}
                onPageChange={(page) =>
                  setLineageQuery((current) => ({ ...current, page }))
                }
                disabled={lineage.loading}
              />
            </div>
          ) : null}
        </>
      ) : null}
    </Modal>
      <Modal
        open={decisionAction !== null}
        onClose={() => setDecisionAction(null)}
        title={decisionAction === 'approve' ? t('Classification အတည်ပြုရန်') : decisionAction === 'reject' ? t('တောင်းခံမှု ပယ်ချရန်') : t('ပြင်ဆင်ရန် ပြန်ပို့ရန်')}
        footer={
          <>
            <button type="button" className="button button-secondary" onClick={() => setDecisionAction(null)} disabled={decisionBusy}>{COPY.cancel}</button>
            <button type="submit" form="classification-decision-form" className="button button-primary" disabled={decisionBusy}>
              {decisionBusy ? <span className="spinner" aria-hidden="true" /> : null}
              {decisionAction === 'approve' ? t('အတည်ပြုရန်') : decisionAction === 'reject' ? t('ပယ်ချရန်') : t('ပြန်ပို့ရန်')}
            </button>
          </>
        }
      >
        <form id="classification-decision-form" className="form-grid" onSubmit={handleClassificationDecision}>
          {decisionValidationError || decisionError ? <Alert variant="error" title={COPY.actionFailedTitle}>{decisionValidationError ?? decisionError}</Alert> : null}
          <Alert variant={decisionAction === 'approve' ? 'info' : 'warning'} title={t('အကြောင်းပြချက်')}>
            {decisionAction === 'approve'
              ? t('Approve လုပ်ပါက မူရင်းဖိုင် bytes မပြောင်းဘဲ Version အသစ်တစ်ခု ဖန်တီးပြီး Document နှင့် Version Classification ကို တစ်ပြိုင်နက် အဆင့်မြှင့်ပါမည်။')
              : t('ဤဆုံးဖြတ်ချက်သည် Document Classification ကို မပြောင်းလဲပါ။')}
          </Alert>
          <Field label={COPY.reason} htmlFor="classification-decision-reason" required>
            <textarea id="classification-decision-reason" value={decisionReason} maxLength={500} onChange={(event) => setDecisionReason(event.target.value)} />
          </Field>
          <Field label={COPY.notes} htmlFor="classification-decision-notes">
            <textarea id="classification-decision-notes" value={decisionNotes} maxLength={2000} onChange={(event) => setDecisionNotes(event.target.value)} />
          </Field>
        </form>
      </Modal>
    </>
  );
}

const EMPTY_RESUBMIT_FORM = {
  submission_number: '',
  title: '',
  description: '',
  notes: '',
  classification: 'internal' as SecurityClassification,
  section_id: '',
  assignee_id: '',
  reason: '',
};

function ResubmitSubmissionDialog({
  open,
  record,
  onClose,
  onSubmitted,
}: {
  open: boolean;
  record: SubmissionRecord | null;
  onClose: () => void;
  onSubmitted: (created: SubmissionRecord) => void;
}) {
  const [form, setForm] = useState(EMPTY_RESUBMIT_FORM);
  const [validationError, setValidationError] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  useEffect(() => {
    if (open && record) {
      setForm({
        submission_number: '',
        title: record.title,
        description: record.description ?? '',
        notes: '',
        classification: record.classification,
        section_id: record.section_id ? String(record.section_id) : '',
        assignee_id: record.assigned_to_id ? String(record.assigned_to_id) : '',
        reason: '',
      });
      setValidationError(null);
    }
  }, [open, record]);

  function patch(key: keyof typeof EMPTY_RESUBMIT_FORM, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!record) {
      return;
    }
    if (!form.reason.trim()) {
      setValidationError(t('ပြန်လည်တင်ပြရန် အကြောင်းပြချက် လိုအပ်ပါသည်။'));
      return;
    }

    const body: ResubmitSubmissionDto = {
      reason: form.reason.trim(),
      ...(optionalText(form.submission_number)
        ? { submission_number: optionalText(form.submission_number) }
        : {}),
      ...(optionalText(form.title) ? { title: optionalText(form.title) } : {}),
      ...(optionalText(form.description)
        ? { description: optionalText(form.description) }
        : {}),
      ...(optionalText(form.notes) ? { notes: optionalText(form.notes) } : {}),
      classification: form.classification,
      ...(optionalNumber(form.section_id)
        ? { section_id: optionalNumber(form.section_id) }
        : {}),
      ...(optionalNumber(form.assignee_id)
        ? { assignee_id: optionalNumber(form.assignee_id) }
        : {}),
    };

    const created = await run(
      () => submissionsApi.resubmit(record.id, body),
      { title: COPY.resubmit },
    );
    if (created) {
      onSubmitted(created);
    }
  }

  return (
    <Modal
      open={open && Boolean(record)}
      onClose={onClose}
      wide
      title={record ? `${COPY.resubmit} · ${record.submission_number}` : COPY.resubmit}
      footer={
        <>
          <button
            type="button"
            className="button button-secondary"
            onClick={onClose}
            disabled={busy}
          >
            {COPY.cancel}
          </button>
          <button
            type="submit"
            form="resubmit-submission-form"
            className="button button-primary"
            disabled={busy}
          >
            {busy ? <span className="spinner" aria-hidden="true" /> : null}
            {COPY.resubmit}
          </button>
        </>
      }
    >
      <form
        id="resubmit-submission-form"
        className="form-grid"
        onSubmit={handleSubmit}
      >
        {validationError || error ? (
          <Alert variant="error" title={COPY.actionFailedTitle}>
            {validationError ?? error}
          </Alert>
        ) : null}
        <Alert variant="warning" title={COPY.returnedDecision}>
          {record?.decision_reason ?? COPY.none}
          {record?.decided_at ? (
            <span className="cell-muted">
              {' · '}
              {formatUtcDateTime(record.decided_at)}
            </span>
          ) : null}
        </Alert>
        <Alert variant="info" title={COPY.resubmit}>
          {t(
            'မူရင်း မှတ်တမ်းကို မပြောင်းပါ။ ပြန်လည်တင်ပြမှုသည် မျိုးရိုး အသစ်တွင် ဗားရှင်းအသစ်အဖြစ် သိမ်းဆည်းပါသည်။',
          )}
        </Alert>
        <Field
          label={COPY.resubmissionReason}
          htmlFor="resubmit-reason"
          required
        >
          <textarea
            id="resubmit-reason"
            value={form.reason}
            maxLength={500}
            onChange={(event) => patch('reason', event.target.value)}
            placeholder={t('ပြန်လည်တင်ပြရန် အကြောင်းပြချက် ရေးပါ')}
          />
        </Field>
        <Field label="Submission number" htmlFor="resubmit-number">
          <input
            id="resubmit-number"
            value={form.submission_number}
            maxLength={100}
            onChange={(event) => patch('submission_number', event.target.value)}
            placeholder={t('ထားခဲ့လျှင် ဆာဗာမှ ဖန်တီးပါသည်')}
          />
        </Field>
        <Field label="Title" htmlFor="resubmit-title">
          <input
            id="resubmit-title"
            value={form.title}
            maxLength={255}
            onChange={(event) => patch('title', event.target.value)}
          />
        </Field>
        <Field label={COPY.classification} htmlFor="resubmit-classification">
          <select
            id="resubmit-classification"
            value={form.classification}
            onChange={(event) =>
              patch('classification', event.target.value)
            }
          >
            {SECURITY_CLASSIFICATIONS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Section ID" htmlFor="resubmit-section">
          <input
            id="resubmit-section"
            type="number"
            min={1}
            value={form.section_id}
            onChange={(event) => patch('section_id', event.target.value)}
          />
        </Field>
        <Field label="Assignee ID" htmlFor="resubmit-assignee">
          <input
            id="resubmit-assignee"
            type="number"
            min={1}
            value={form.assignee_id}
            onChange={(event) => patch('assignee_id', event.target.value)}
          />
        </Field>
        <Field label="Description" htmlFor="resubmit-description">
          <textarea
            id="resubmit-description"
            value={form.description}
            maxLength={5000}
            onChange={(event) => patch('description', event.target.value)}
          />
        </Field>
        <Field label={COPY.notes} htmlFor="resubmit-notes">
          <textarea
            id="resubmit-notes"
            value={form.notes}
            maxLength={2000}
            onChange={(event) => patch('notes', event.target.value)}
          />
        </Field>
      </form>
    </Modal>
  );
}
