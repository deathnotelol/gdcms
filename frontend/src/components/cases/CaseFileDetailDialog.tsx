import { Link, useSearchParams } from 'react-router-dom';
import { t } from '../../lib/i18n';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  ErrorNotice,
  Field,
  Modal,
  Pagination,
  Tabs,
  TableSkeleton,
} from '../ui';
import {
  CaseDetailGrid,
  CaseFileStatusBadge,
  HistoryTimeline,
  HistoryToolbar,
  SafeUserCell,
  type ToolbarQuery,
} from './CaseBits';
import {
  ChangeCaseFileStatusDialog,
  UpdateCaseFileDialog,
} from './CaseForms';
import { CaseFileDocumentUploadDialog } from './CaseFileDocumentUploadDialog';
import { CaseFileTransferDialog } from './CaseFileTransferDialog';
import { CaseFileDocumentsPanel } from './CaseFileDocumentsPanel';
import { RecordContextTrail } from '../workflow/WorkflowTrail';
import { usePaginatedList } from '../../hooks/usePaginatedList';
import { getErrorMessage } from '../../lib/api';
import { formatUtcDate, formatUtcDateTime } from '../../lib/date';
import { COPY } from '../../lib/i18n';
import {
  canEditCaseFileMetadata,
  canManageCaseFileWorkflow,
  canMutateCaseFileUnderCase,
  CASE_FILE_STATUS_LABELS,
  CASE_PRIORITY_LABELS,
  caseFileStatusLabel,
  caseSectionLabel,
  caseSummaryLabel,
  generatedFileNumberLabel,
} from '../../lib/case-management';
import { canPerformRoutineStep6 } from '../../lib/step6';
import {
  caseFilesApi,
  normalizeHistoryListQuery,
} from '../../services/caseManagementApi';
import type {
  CaseFileDueDateHistory,
  CaseFileOwnershipHistory,
  CaseFileRecord,
  CaseFileStatus,
} from '../../types/case-management';
import type { QueryParams } from '../../types/api';

type FileTab = 'overview' | 'documents' | 'history' | 'dueDates';

type DetailContainerProps = {
  pageMode: boolean;
  title: string;
  onClose: () => void;
  backTo?: string;
  children: React.ReactNode;
};

function CaseFileDetailContainer({
  pageMode,
  title,
  onClose,
  backTo,
  children,
}: DetailContainerProps) {
  if (pageMode) {
    return (
      <section className="org-workspace org-workspace-exec case-workspace case-file-detail-page">
        <div className="page-header">
          <div>
            <p className="page-eyebrow">{t('အမှုဖိုင် စီမံခန့်ခွဲမှု')}</p>
            <h1 className="case-file-page-title">{title}</h1>
          </div>
          <Link className="button button-secondary" to={backTo ?? '/case-files'}>
            {t('အမှုသို့ ပြန်သွားရန်')}
          </Link>
        </div>
        {children}
      </section>
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      wide
      footer={
        <button type="button" className="button button-secondary" onClick={onClose}>
          {COPY.close}
        </button>
      }
    >
      {children}
    </Modal>
  );
}

const DEFAULT_HISTORY_QUERY: ToolbarQuery = {
  fromDate: '',
  toDate: '',
  page: 1,
  limit: 20,
};

export function CaseFileDetailDialog({
  fileId,
  roleCode,
  userId,
  version = 0,
  reloadSignal = 0,
  onClose,
  onChanged,
  pageMode = false,
}: {
  fileId: number;
  roleCode: string | null | undefined;
  userId: number | undefined;
  version?: number;
  reloadSignal?: number;
  onClose: () => void;
  onChanged: () => void;
  pageMode?: boolean;
}) {
  const [record, setRecord] = useState<CaseFileRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [localVersion, setLocalVersion] = useState(0);
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const initialTab: FileTab =
    pageMode &&
    (requestedTab === 'documents' ||
      requestedTab === 'history' ||
      requestedTab === 'dueDates')
      ? requestedTab
      : 'overview';
  const [tab, setTab] = useState<FileTab>(initialTab);
  const [historyQuery, setHistoryQuery] = useState<ToolbarQuery>(DEFAULT_HISTORY_QUERY);
  const [historyStatus, setHistoryStatus] = useState<CaseFileStatus | ''>('');
  const [dueDateQuery, setDueDateQuery] = useState<ToolbarQuery>(DEFAULT_HISTORY_QUERY);
  const [editOpen, setEditOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [documentUploadOpen, setDocumentUploadOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [ownershipHistory, setOwnershipHistory] = useState<CaseFileOwnershipHistory[]>([]);
  const [ownershipHistoryError, setOwnershipHistoryError] = useState<string | null>(null);
  const [ownershipHistoryLoading, setOwnershipHistoryLoading] = useState(false);
  const [documentReload, setDocumentReload] = useState(0);

  useEffect(() => {
    setTab(initialTab);
  }, [fileId, initialTab, pageMode]);

  function changeTab(nextValue: string) {
    if (
      nextValue !== 'overview' &&
      nextValue !== 'documents' &&
      nextValue !== 'history' &&
      nextValue !== 'dueDates'
    ) {
      return;
    }

    const nextTab = nextValue as FileTab;
    setTab(nextTab);
    if (!pageMode) {
      return;
    }

    const nextParams = new URLSearchParams(searchParams);
    if (nextTab === 'overview') {
      nextParams.delete('tab');
    } else {
      nextParams.set('tab', nextTab);
    }
    setSearchParams(nextParams, { replace: true });
  }

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setLoadError(null);

    caseFilesApi
      .get(fileId, controller.signal)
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
  }, [fileId, version, reloadSignal, localVersion]);

  useEffect(() => {
    if (tab !== 'history' || !record) return;
    const controller = new AbortController();
    setOwnershipHistoryLoading(true);
    setOwnershipHistory([]);
    setOwnershipHistoryError(null);
    caseFilesApi.ownershipHistory(record.id, controller.signal)
      .then(setOwnershipHistory)
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) {
          setOwnershipHistoryError(getErrorMessage(caught));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setOwnershipHistoryLoading(false);
      });
    return () => controller.abort();
  }, [tab, record?.id, localVersion, reloadSignal]);

  const historyFetcher = useCallback(
    (query: QueryParams, signal: AbortSignal) =>
      caseFilesApi.history(
        fileId,
        { ...normalizeHistoryListQuery(query), status: historyStatus },
        signal,
      ),
    [fileId, historyStatus],
  );

  const dueDateFetcher = useCallback(
    (query: QueryParams, signal: AbortSignal) =>
      caseFilesApi.dueDateHistory(fileId, normalizeHistoryListQuery(query), signal),
    [fileId],
  );

  const historyQueryParams = useMemo(
    () => ({ ...historyQuery }),
    [historyQuery],
  );
  const dueDateQueryParams = useMemo(
    () => ({ ...dueDateQuery }),
    [dueDateQuery],
  );

  const history = usePaginatedList(historyFetcher, historyQueryParams);
  const dueDates = usePaginatedList<CaseFileDueDateHistory>(
    dueDateFetcher,
    dueDateQueryParams,
  );

  function refreshDetail() {
    setLocalVersion((value) => value + 1);
    onChanged();
  }

  function patchHistory(patch: Partial<ToolbarQuery>) {
    setHistoryQuery((current) => ({ ...current, ...patch }));
  }

  function resetHistory() {
    setHistoryQuery(DEFAULT_HISTORY_QUERY);
    setHistoryStatus('');
  }

  const canUpdate = canEditCaseFileMetadata(record, roleCode, userId);
  const canChangeStatus = record
    ? canManageCaseFileWorkflow(record, roleCode)
    : false;
  // Keep the upload action aligned with DocumentAccessService's
  // getCaseFileForDocumentLinking allow-list. The API remains authoritative.
  const documentLinkableStatuses: readonly CaseFileStatus[] = [
    'active',
    'draft',
    'in_progress',
    'pending',
    'pending_external',
    'completed',
    'reopened',
  ];
  const canAddDocuments =
    Boolean(record) &&
    documentLinkableStatuses.includes(record!.status) &&
    canPerformRoutineStep6(roleCode) &&
    canMutateCaseFileUnderCase(record?.case?.status ?? 'open');

  return (
    <>
      <CaseFileDetailContainer pageMode={pageMode} onClose={onClose} backTo={record ? `/cases/${record.case_id}?tab=files` : '/case-files'} title={record ? `${generatedFileNumberLabel(record.file_number, record.file_reference)} — ${record.file_name}` : t('အမှုဖိုင် အသေးစိတ်')}>
        {loadError ? <ErrorNotice error={loadError} onRetry={() => setLocalVersion((v) => v + 1)} /> : null}
        {loading ? <TableSkeleton rows={5} columns={3} /> : null}

        {!loading && record ? (
          <>
            <RecordContextTrail
              items={[
                { label: t('အမှုများ'), to: '/cases' },
                {
                  label: caseSummaryLabel(record.case),
                  to: `/cases/${record.case_id}?tab=files`,
                },
                {
                  label: generatedFileNumberLabel(
                    record.file_number,
                    record.file_reference,
                  ),
                },
                {
                  label: t('စာရွက်စာတမ်း'),
                  to:
                    tab === 'documents'
                      ? undefined
                      : `/case-files/${record.id}?tab=documents`,
                },
              ]}
            />
            <div className="case-detail-toolbar">
              <div className="case-detail-badges">
                <CaseFileStatusBadge status={record.status} />
              </div>
              <div className="record-actions">
                <button
                  type="button"
                  className="button button-secondary button-small"
                  onClick={() => setEditOpen(true)}
                  disabled={!canUpdate}
                  title={canUpdate ? undefined : t("ဤဖိုင်ကို ပြင်ဆင်ရန် ခွင့်ပြုချက် မရှိပါ။")}
                >
                  {COPY.update}
                </button>
                {roleCode === 'officer' ? (
                  <button
                    type="button"
                    className="button button-secondary button-small"
                    onClick={() => setTransferOpen(true)}
                    disabled={!record.responsible_section_id}
                    title={
                      record.responsible_section_id
                        ? t('လက်ရှိတာဝန်ခံဌာနခွဲမှ အခြားဌာနခွဲသို့ လွှဲပြောင်းရန်')
                        : t('ဤအမှုဖိုင်တွင် တာဝန်ခံဌာနခွဲ သတ်မှတ်ထားခြင်း မရှိသေးပါ။ လွှဲပြောင်းရန် မဖြစ်နိုင်သေးပါ။')
                    }
                  >
                    {t('တာဝန်ခံဌာနခွဲ ပြောင်းရန်')}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="button button-primary button-small"
                  onClick={() => setStatusOpen(true)}
                  disabled={!canChangeStatus}
                  title={canChangeStatus ? undefined : t("အခြေအနေ ပြောင်းလဲရန် ခွင့်ပြုချက် သို့မဟုတ် မိခင်အမှု အခြေအနေ မပြည့်စုံပါ။")}
                >
                  {t("အခြေအနေ ပြောင်းလဲရန်")}</button>
              </div>
            </div>
            {roleCode === 'officer' && !record.responsible_section_id ? (
              <div className="alert alert-warning" role="status">
                {t('ဤအမှုဖိုင်တွင် တာဝန်ခံဌာနခွဲ မသတ်မှတ်ရသေးသောကြောင့် Transfer မလုပ်နိုင်သေးပါ။ အသစ်ဖန်တီးသော Case File များတွင် ဖန်တီးသူ၏ လက်ရှိဌာနခွဲကို အလိုအလျောက် သတ်မှတ်ပေးပါသည်။')}
              </div>
            ) : null}

            <Tabs
              items={[
                { id: 'overview', label: t("အကျဉ်းချုပ်") },
                { id: 'documents', label: t("Document များ") },
                { id: 'history', label: COPY.workflowStatus },
                { id: 'dueDates', label: COPY.dueDateHistory },
              ]}
              active={tab}
              onChange={changeTab}
              ariaLabel={t("အမှုဖိုင် အသေးစိတ် ကဏ္ဍများ")}
            />

            {tab === 'overview' ? (
              <div className="case-detail-pane">
                <CaseDetailGrid
                  rows={[
                    { label: COPY.fileNumber, value: generatedFileNumberLabel(record.file_number, record.file_reference) },
                    { label: COPY.caseSequence, value: record.sequence_no },
                    { label: t("ဖိုင်အမည်"), value: record.file_name },
                    { label: t("အမှု"), value: caseSummaryLabel(record.case) },
                    { label: t("တာဝန်ခံဌာနခွဲ"), value: record.responsible_section ? caseSectionLabel(record.responsible_section) : COPY.none },
                    { label: t('ဦးစားပေး'), value: CASE_PRIORITY_LABELS[record.priority] },
                    { label: COPY.fileDueDate, value: record.due_date ? formatUtcDate(record.due_date) : COPY.none },
                    { label: t('သတ်မှတ်ရက် မှတ်ချက်'), value: record.due_date_notes ?? COPY.none },
                    { label: COPY.status, value: caseFileStatusLabel(record.status) },
                    { label: t("ဖော်ပြချက်"), value: record.description ?? COPY.none },
                    { label: t("ဖန်တီးသူ"), value: <SafeUserCell user={record.creator} /> },
                    { label: t("နောက်ဆုံး ပြင်ဆင်သူ"), value: <SafeUserCell user={record.updater} /> },
                    { label: t("မော်ကွန်းတင်သူ"), value: <SafeUserCell user={record.archiver} fallback={COPY.none} /> },
                    { label: t("မော်ကွန်းတင်သည့်အချိန်"), value: record.archived_at ? formatUtcDateTime(record.archived_at) : COPY.none },
                    { label: t("ဖန်တီးချိန်"), value: formatUtcDateTime(record.created_at) },
                    { label: t("ပြင်ဆင်ချိန်"), value: formatUtcDateTime(record.updated_at) },
                  ]}
                />
              </div>
            ) : null}

            {tab === 'documents' ? (
              <CaseFileDocumentsPanel
                caseId={record.case_id}
                caseFileId={record.id}
                roleCode={roleCode}
                reloadSignal={documentReload}
                canAddDocuments={canAddDocuments}
                onAddDocuments={() => setDocumentUploadOpen(true)}
              />
            ) : null}

            {tab === 'history' ? (
              <div className="case-detail-pane">
                <HistoryToolbar
                  query={historyQuery}
                  onChange={patchHistory}
                  onReset={resetHistory}
                  onReload={history.reload}
                  actions={
                    <Field label={COPY.status} htmlFor="file-history-status">
                      <select
                        id="file-history-status"
                        value={historyStatus}
                        onChange={(event) => {
                          setHistoryStatus(event.target.value as CaseFileStatus | '');
                          setHistoryQuery((current) => ({ ...current, page: 1 }));
                        }}
                      >
                        <option value="">{t("အခြေအနေအားလုံး")}</option>
                        {Object.entries(CASE_FILE_STATUS_LABELS).map(([value, label]) => (
                          <option key={value} value={value}>{label}</option>
                        ))}
                      </select>
                    </Field>
                  }
                />
                {history.error ? (
                  <ErrorNotice error={history.error} onRetry={history.reload} />
                ) : null}
                {history.loading ? <TableSkeleton rows={4} columns={3} /> : null}
                <h3>{t('ပိုင်ဆိုင်မှုမှတ်တမ်း')}</h3>
                {ownershipHistoryError ? <ErrorNotice error={ownershipHistoryError} onRetry={() => setLocalVersion((value) => value + 1)} /> : null}
                {ownershipHistoryLoading ? <TableSkeleton rows={2} columns={3} /> : null}
                {!ownershipHistoryLoading && !ownershipHistoryError && ownershipHistory.length === 0 ? (
                  <p>{t('တာဝန်ခံဌာနခွဲ ပြောင်းရွှေ့မှု မှတ်တမ်း မရှိသေးပါ။')}</p>
                ) : null}
                <HistoryTimeline
                  items={ownershipHistory.map((item) => ({
                    id: item.id,
                    title: <>{item.from_section_name} {' → '} {item.to_section_name}</>,
                    meta: item.actor_name,
                    details: <><strong>{COPY.reason} — </strong>{item.reason}</>,
                    createdAt: item.created_at,
                  }))}
                />
                <HistoryTimeline
                  items={history.data.map((item) => ({
                    id: item.id,
                    title: (
                      <>
                        {item.from_status ? caseFileStatusLabel(item.from_status) : COPY.none}
                        {' → '}
                        {caseFileStatusLabel(item.to_status)}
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
                  onPageChange={(page) =>
                    setHistoryQuery((current) => ({ ...current, page }))
                  }
                  disabled={history.loading}
                />
              </div>
            ) : null}

            {tab === 'dueDates' ? (
              <div className="case-detail-pane">
                <HistoryToolbar
                  query={dueDateQuery}
                  onChange={(patch) =>
                    setDueDateQuery((current) => ({ ...current, ...patch }))
                  }
                  onReset={() => setDueDateQuery(DEFAULT_HISTORY_QUERY)}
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
                        {item.notes ? ` · ${COPY.notes} — ${item.notes}` : ''}
                      </>
                    ),
                    createdAt: item.changed_at,
                  }))}
                />
                <Pagination
                  pagination={dueDates.pagination}
                  onPageChange={(page) =>
                    setDueDateQuery((current) => ({ ...current, page }))
                  }
                  disabled={dueDates.loading}
                />
              </div>
            ) : null}
          </>
        ) : null}
      </CaseFileDetailContainer>

      <UpdateCaseFileDialog
        open={editOpen}
        record={record}
        onClose={() => setEditOpen(false)}
        onUpdated={refreshDetail}
      />
      <ChangeCaseFileStatusDialog
        open={statusOpen}
        record={record}
        roleCode={roleCode}
        onClose={() => setStatusOpen(false)}
        onChanged={refreshDetail}
      />
      <CaseFileDocumentUploadDialog
        open={documentUploadOpen}
        caseFile={record}
        onClose={() => setDocumentUploadOpen(false)}
        onUploaded={() => setDocumentReload((value) => value + 1)}
      />
      <CaseFileTransferDialog
        open={transferOpen}
        record={record}
        onClose={() => setTransferOpen(false)}
        onTransferred={refreshDetail}
      />
    </>
  );
}
