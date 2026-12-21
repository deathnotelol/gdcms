import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

import {
  Alert,
  DataTable,
  EmptyState,
  ErrorNotice,
  Field,
  Pagination,
  TableSkeleton,
  Tabs,
  type DataTableColumn,
} from '../ui';
import {
  CaseClassificationBadge,
  CaseDetailGrid,
  CaseFileStatusBadge,
  CasePriorityBadge,
  CaseSectionTitle,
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
  CreateCaseFileDialog,
  UnassignCaseDialog,
  UpdateCaseDialog,
} from './CaseForms';
import { CaseFileDetailDialog } from './CaseFileDetailDialog';
import { PageSection } from '../organization/OrganizationBits';
import { RecordContextTrail } from '../workflow/WorkflowTrail';
import {
  CASE_DETAIL_DEFAULT_QUERY,
  useCaseDetailData,
} from '../../hooks/useCaseDetailData';
import { phase4UserLabel } from '../../hooks/usePhase4Lookups';
import {
  formatUtcDate,
  formatUtcDateTime,
} from '../../lib/date';
import { COPY, t } from '../../lib/i18n';
import {
  CASE_STATUS_LABELS,
  canCreateCaseFiles,
  canManageCases,
  canMutateCaseFileUnderCase,
  caseDepartmentLabel,
  casePriorityLabel,
  caseSectionLabel,
  caseStatusLabel,
  caseTypeLabel,
  classificationLabel,
  generatedFileNumberLabel,
  isCaseMutable,
  safeUserLabel,
  transitionTargets,
} from '../../lib/case-management';
import type {
  CaseFileRecord,
  CaseRecord,
  CaseStatus,
} from '../../types/case-management';

type CaseTab = 'overview' | 'status' | 'assignments' | 'dueDates' | 'files';

function BackToCasesLink() {
  return (
    <Link className="button button-secondary button-small" to="/cases">
      {t('အမှုများသို့ ပြန်သွားရန်')}
    </Link>
  );
}

function DetailSection({
  title,
  subtitle,
  variant,
  children,
}: {
  title: string;
  subtitle: string;
  variant: 'page' | 'dialog';
  children: ReactNode;
}) {
  if (variant === 'page') {
    return (
      <PageSection variant="workspace" title={title} subtitle={subtitle}>
        {children}
      </PageSection>
    );
  }
  return (
    <section className="case-detail-pane">
      <CaseSectionTitle title={title} subtitle={subtitle} />
      {children}
    </section>
  );
}

/**
 * Shared Case detail rendering. The route page and the compatibility drawer
 * use it, so metadata, history, pagination, and refresh behaviour stay in one
 * place. The related-files tab lists linked Case Files and can create a new
 * file in this Case only when the backend-supported context is available.
 */
export function CaseDetailWorkspace({
  caseId,
  roleCode,
  userId,
  version = 0,
  reloadSignal = 0,
  variant = 'page',
  onChanged,
  onRecordChange,
}: {
  caseId: number;
  roleCode: string | null | undefined;
  userId: number | undefined;
  version?: number;
  reloadSignal?: number;
  variant?: 'page' | 'dialog';
  onChanged?: () => void;
  onRecordChange?: (record: CaseRecord | null) => void;
}) {
  const [tab, setTab] = useState<CaseTab>('overview');
  const [editOpen, setEditOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [unassignOpen, setUnassignOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [selectedFileId, setSelectedFileId] = useState<number | null>(null);
  const [createFileOpen, setCreateFileOpen] = useState(false);

  const manager = canManageCases(roleCode);
  const workspaceVariant = variant === 'page' ? 'workspace' : 'default';

  const {
    record,
    loading,
    loadError,
    loadStatus,
    localVersion,
    reloadDetail,
    refreshAll,
    historyQuery,
    setHistoryQuery,
    historyStatus,
    setHistoryStatus,
    history,
    assignmentQuery,
    setAssignmentQuery,
    assigneeFilter,
    setAssigneeFilter,
    assignments,
    dueDateQuery,
    setDueDateQuery,
    dueDates,
    filesQuery,
    setFilesQuery,
    files,
    lookups,
  } = useCaseDetailData({
    caseId,
    version,
    reloadSignal,
    activeSection: tab,
    onChanged,
  });

  useEffect(() => {
    setTab('overview');
  }, [caseId]);

  useEffect(() => {
    onRecordChange?.(record);
  }, [record, onRecordChange]);

  if (loadStatus === 404) {
    return (
      <EmptyState
        variant={workspaceVariant}
        title={t('အမှု မတွေ့ပါ')}
        description={loadError ?? COPY.noRecordsDescription}
        action={<BackToCasesLink />}
      />
    );
  }

  if (loadStatus === 403) {
    return (
      <EmptyState
        variant={workspaceVariant}
        title={t('ဝင်ရောက်ခွင့် ကန့်သတ်ထားသည်')}
        description={loadError ?? COPY.scopeProtected}
        action={<BackToCasesLink />}
      />
    );
  }

  if (loadError) {
    return (
      <ErrorNotice
        error={loadError}
        onRetry={reloadDetail}
        variant={workspaceVariant}
      />
    );
  }

  if (loading) {
    return <TableSkeleton rows={8} columns={4} variant={workspaceVariant} />;
  }

  if (!record) {
    return (
      <EmptyState
        variant={workspaceVariant}
        title={t('အမှု မတွေ့ပါ')}
        description={COPY.noRecordsDescription}
        action={<BackToCasesLink />}
      />
    );
  }

  const mutable = isCaseMutable(record);
  const canMutate = manager && mutable;
  const canStatus = manager && transitionTargets(record.status).length > 0;
  const canCreateFile =
    canCreateCaseFiles(roleCode) && canMutateCaseFileUnderCase(record.status);

  function patchQuery(
    setter: (updater: (current: ToolbarQuery) => ToolbarQuery) => void,
  ) {
    return (patch: Partial<ToolbarQuery>) =>
      setter((current) => ({ ...current, ...patch }));
  }

  const fileColumns: DataTableColumn<CaseFileRecord>[] = [
    {
      key: 'file',
      header: t('အမှုဖိုင်'),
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
      key: 'status',
      header: COPY.status,
      render: (row) => (
        <div className="cell-badges">
          <CaseFileStatusBadge status={row.status} />
        </div>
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
      key: 'created',
      header: t('ဖန်တီးချိန်'),
      render: (row) => formatUtcDateTime(row.created_at),
    },
    {
      key: 'actions',
      header: COPY.actions,
      align: 'right',
      render: (row) => (
        <button
          type="button"
          className="button button-ghost button-small"
          onClick={() => setSelectedFileId(row.id)}
        >
          {COPY.view}
        </button>
      ),
    },
  ];

  const content = (
    <div className={`case-detail-workspace case-detail-workspace-${variant}`}>
      {variant === 'dialog' ? (
        <RecordContextTrail
          items={[
            { label: t('အမှုများ'), to: '/cases' },
            { label: record.case_number },
          ]}
        />
      ) : null}

      <div className="case-detail-toolbar">
        <div className="case-detail-badges">
          <CaseStatusBadge status={record.status} />
          <CasePriorityBadge priority={record.priority} />
          <CaseClassificationBadge classification={record.classification} />
        </div>
        <div className="record-actions">
          {variant === 'page' ? <BackToCasesLink /> : null}
          {canMutate ? (
            <>
              <button
                type="button"
                className="button button-secondary button-small"
                onClick={() => setEditOpen(true)}
              >
                {COPY.update}
              </button>
              <button
                type="button"
                className="button button-secondary button-small"
                onClick={() => setAssignOpen(true)}
              >
                {t('တာဝန်ခွဲဝေရန်')}
              </button>
              <button
                type="button"
                className="button button-secondary button-small"
                onClick={() => setUnassignOpen(true)}
                disabled={!record.assigned_to_id}
              >
                {t('တာဝန်ဖယ်ရှားရန်')}
              </button>
            </>
          ) : null}
          {canStatus ? (
            <button
              type="button"
              className="button button-primary button-small"
              onClick={() => setStatusOpen(true)}
            >
              {t('အခြေအနေ ပြောင်းလဲရန်')}
            </button>
          ) : null}
        </div>
      </div>

      <Tabs
        items={[
          { id: 'overview', label: t('အမျဉ်းအချက်အလက်') },
          { id: 'status', label: t('အခြေအနေ မှတ်တမ်း') },
          { id: 'assignments', label: t('တာဝန်ခွဲဝေ မှတ်တမ်း') },
          { id: 'dueDates', label: COPY.dueDateHistory },
          {
            id: 'files',
            label: t('ဆက်စပ် အမှုဖိုင်များ ({p0})', {
              p0: files.pagination.total,
            }),
          },
        ]}
        active={tab}
        onChange={setTab}
        ariaLabel={t('အမှု အသေးစိတ် ကဏ္ဍများ')}
      />

      {tab === 'overview' ? (
        <DetailSection
          variant={variant}
          title={t('အမျဉ်းအချက်အလက်')}
          subtitle={t('အမှု အကြောင်းအရာ အသေးစိတ်')}
        >
          <div className="case-detail-pane">
            <CaseDetailGrid
              rows={[
                { label: COPY.caseNumber, value: record.case_number },
                {
                  label: COPY.caseType,
                  value: caseTypeLabel(record.case_type, record.case_type_id),
                },
                {
                  label: COPY.classification,
                  value: classificationLabel(record.classification),
                },
                {
                  label: COPY.caseNumberingYear,
                  value: record.numbering_year,
                },
                { label: COPY.caseSequence, value: record.sequence_no },
                { label: t('ခေါင်းစဉ်'), value: record.title },
                { label: COPY.status, value: caseStatusLabel(record.status) },
                {
                  label: t('ဦးစားပေး'),
                  value: casePriorityLabel(record.priority),
                },
                {
                  label: t('ဌာန'),
                  value: caseDepartmentLabel(
                    record.department,
                    record.department_id,
                  ),
                },
                {
                  label: t('ဌာနခွဲ'),
                  value: caseSectionLabel(record.section, record.section_id),
                },
                {
                  label: t('ဖန်တီးသူ'),
                  value: <SafeUserCell user={record.creator} />,
                },
                {
                  label: t('လက်ရှိ တာဝန်ခံ'),
                  value: (
                    <SafeUserCell user={record.assignee} fallback={COPY.none} />
                  ),
                },
                {
                  label: t('တာဝန်ခွဲဝေသူ'),
                  value: (
                    <SafeUserCell user={record.assigner} fallback={COPY.none} />
                  ),
                },
                {
                  label: t('တာဝန်ခွဲဝေချိန်'),
                  value: record.assigned_at
                    ? formatUtcDateTime(record.assigned_at)
                    : COPY.none,
                },
                {
                  label: t('ဖွင့်ချိန်'),
                  value: formatUtcDateTime(record.opened_at),
                },
                {
                  label: t('သတ်မှတ်ရက်'),
                  value: record.due_date
                    ? formatUtcDate(record.due_date)
                    : COPY.none,
                },
                {
                  label: t('သတ်မှတ်ရက် မှတ်ချက်'),
                  value: record.due_date_notes ?? COPY.none,
                },
                {
                  label: t('ပိတ်သိမ်းချိန်'),
                  value: record.closed_at
                    ? formatUtcDateTime(record.closed_at)
                    : COPY.none,
                },
                {
                  label: t('ပြန်လည်ဖွင့်ချိန်'),
                  value: record.reopened_at
                    ? formatUtcDateTime(record.reopened_at)
                    : COPY.none,
                },
                {
                  label: t('ဖော်ပြချက်'),
                  value: record.description ?? COPY.none,
                },
                {
                  label: t('ဖန်တီးချိန်'),
                  value: formatUtcDateTime(record.created_at),
                },
                {
                  label: t('ပြင်ဆင်ချိန်'),
                  value: formatUtcDateTime(record.updated_at),
                },
              ]}
            />
            <div className="case-notice-stack">
              <SafeProjectionNotice />
              {record.status === 'cancelled' ? (
                <div className="case-notice-line">
                  {t('ဤအမှုသည် နောက်ဆုံးအခြေအနေဖြစ်သော ပယ်ဖျက်ပြီး ဖြစ်ပါသည်။')}
                </div>
              ) : null}
              {record.status === 'closed' ? (
                <div className="case-notice-line">
                  {t('ပိတ်သိမ်းပြီး အမှု၏ ကိုယ်ပိုင် အချက်အလက်နှင့် တာဝန်ခံမှုကို ပြင်ဆင်၍ မရပါ။ အမှုကို ပြန်လည်ဖွင့်မှသာ Case အဆင့် လုပ်ဆောင်ချက်များ ဆက်လက်နိုင်ပါသည်။ အမှုဖိုင်များကိုမူ ဆက်လက် ထည့်သွင်း ပြင်ဆင်နိုင်ပါသည်။')}
                </div>
              ) : null}
            </div>
          </div>
        </DetailSection>
      ) : null}

      {tab === 'status' ? (
        <DetailSection
          variant={variant}
          title={t('အခြေအနေ မှတ်တမ်း')}
          subtitle={t('ရက်စွဲ စစ်ထုတ်မှုများနှင့် အခြေအနေ ပြောင်းလဲမှုများ။')}
        >
          <div className="case-detail-pane">
            <HistoryToolbar
              query={historyQuery}
              onChange={patchQuery(setHistoryQuery)}
              onReset={() => {
                setHistoryQuery(CASE_DETAIL_DEFAULT_QUERY);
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
                    <option value="">{t('အခြေအနေအားလုံး')}</option>
                    {Object.entries(CASE_STATUS_LABELS).map(
                      ([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ),
                    )}
                  </select>
                </Field>
              }
            />
            {history.error ? (
              <ErrorNotice error={history.error} onRetry={history.reload} />
            ) : null}
            {history.loading ? <TableSkeleton rows={4} columns={3} /> : null}
            <HistoryTimeline
              items={history.data.map((item) => ({
                id: item.id,
                title: (
                  <>
                    {item.from_status
                      ? caseStatusLabel(item.from_status)
                      : COPY.none}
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
              onPageChange={(page) =>
                setHistoryQuery((current) => ({ ...current, page }))
              }
              disabled={history.loading}
            />
          </div>
        </DetailSection>
      ) : null}

      {tab === 'assignments' ? (
        <DetailSection
          variant={variant}
          title={t('တာဝန်ခွဲဝေ မှတ်တမ်း')}
          subtitle={t('တာဝန်ခံ၊ ဌာနနှင့် ဌာနခွဲ ပြောင်းလဲမှုများ။')}
        >
          <div className="case-detail-pane">
            <HistoryToolbar
              query={assignmentQuery}
              onChange={patchQuery(setAssignmentQuery)}
              onReset={() => setAssignmentQuery(CASE_DETAIL_DEFAULT_QUERY)}
              onReload={assignments.reload}
              actions={
                <Field label={t('တာဝန်ခံ')} htmlFor="case-assignment-assignee">
                  <select
                    id="case-assignment-assignee"
                    value={assigneeFilter}
                    disabled={lookups.loading}
                    onChange={(event) => {
                      setAssigneeFilter(event.target.value);
                      setAssignmentQuery((current) => ({
                        ...current,
                        page: 1,
                      }));
                    }}
                  >
                    <option value="">{t('တာဝန်ခံ အားလုံး')}</option>
                    {lookups.users.map((user) => (
                      <option key={user.id} value={user.id}>
                        {phase4UserLabel(user)}
                      </option>
                    ))}
                  </select>
                </Field>
              }
            />
            <SafeProjectionNotice />
            {assignments.error ? (
              <ErrorNotice
                error={assignments.error}
                onRetry={assignments.reload}
              />
            ) : null}
            {assignments.loading ? (
              <TableSkeleton rows={4} columns={3} />
            ) : null}
            <HistoryTimeline
              items={assignments.data.map((item) => ({
                id: item.id,
                title: item.to_assignee_id ? (
                  <>{safeUserLabel(item.to_assignee)}</>
                ) : (
                  <>{t('တာဝန်ဖယ်ရှားပြီး')}</>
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
              onPageChange={(page) =>
                setAssignmentQuery((current) => ({ ...current, page }))
              }
              disabled={assignments.loading}
            />
          </div>
        </DetailSection>
      ) : null}

      {tab === 'dueDates' ? (
        <DetailSection
          variant={variant}
          title={COPY.dueDateHistory}
          subtitle={t('သတ်မှတ်ရက် ပြောင်းလဲမှုများနှင့် မှတ်ချက်များ။')}
        >
          <div className="case-detail-pane">
            <HistoryToolbar
              query={dueDateQuery}
              onChange={patchQuery(setDueDateQuery)}
              onReset={() => setDueDateQuery(CASE_DETAIL_DEFAULT_QUERY)}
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
                    {item.old_due_date
                      ? formatUtcDate(item.old_due_date)
                      : COPY.none}
                    {' → '}
                    {item.new_due_date
                      ? formatUtcDate(item.new_due_date)
                      : COPY.none}
                  </>
                ),
                meta: (
                  <SafeUserCell user={item.changer} fallback={COPY.unknown} />
                ),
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
        </DetailSection>
      ) : null}

      {tab === 'files' ? (
        <DetailSection
          variant={variant}
          title={t('ဆက်စပ် အမှုဖိုင်များ')}
          subtitle={t('ဤအမှုနှင့် ချိတ်ဆက်ထားသော အမှုဖိုင် မှတ်တမ်းများ။')}
        >
          <div className="case-detail-pane">
            <div className="case-toolbar-row">
              <Alert variant="info" density="compact">
                {t('ရှိပြီးသား အမှုဖိုင်ကို နောက်မှ ချိတ်ဆက်ခြင်း သို့မဟုတ် ဖယ်ရှားခြင်းကို လက်ရှိ API မပံ့ပိုးပါ။ အသစ်ဖန်တီးသော ဖိုင်ကိုသာ ဤအမှုနှင့် ချိတ်ဆက်ပါသည်။')}
              </Alert>
              <div className="record-actions">
                {record.status === 'cancelled' ? (
                  <span className="case-helper-text">
                    {t('ပယ်ဖျက်ထားသော အမှုတွင် အမှုဖိုင် အသစ် မထည့်နိုင်ပါ။')}
                  </span>
                ) : null}
                {canCreateFile ? (
                  <button
                    type="button"
                    className="button button-primary button-small"
                    onClick={() => setCreateFileOpen(true)}
                  >
                    {t('အမှုဖိုင်အသစ် ဖန်တီးပြီး ချိတ်ဆက်ရန်')}
                  </button>
                ) : null}
              </div>
            </div>

            <div className="case-related-search">
              <Field
                label={t('အမှုဖိုင်နံပါတ်ဖြင့် ရှာဖွေရန်')}
                htmlFor="case-related-file-number"
              >
                <input
                  id="case-related-file-number"
                  type="search"
                  value={filesQuery.file_number ?? ''}
                  placeholder={t('ဖိုင်နံပါတ်')}
                  onChange={(event) =>
                    setFilesQuery((current) => ({
                      ...current,
                      file_number: event.target.value,
                      page: 1,
                    }))
                  }
                />
              </Field>
              <Field
                label={t('အမှုဖိုင်ခေါင်းစဉ်ဖြင့် ရှာဖွေရန်')}
                htmlFor="case-related-file-name"
              >
                <input
                  id="case-related-file-name"
                  type="search"
                  value={filesQuery.file_name ?? ''}
                  placeholder={t('ဖိုင်အမည်')}
                  onChange={(event) =>
                    setFilesQuery((current) => ({
                      ...current,
                      file_name: event.target.value,
                      page: 1,
                    }))
                  }
                />
              </Field>
            </div>

            <HistoryToolbar
              query={filesQuery}
              onChange={patchQuery(setFilesQuery)}
              onReset={() => setFilesQuery(CASE_DETAIL_DEFAULT_QUERY)}
              onReload={files.reload}
            />
            {files.error ? (
              <ErrorNotice
                error={files.error}
                onRetry={files.reload}
                variant={workspaceVariant}
              />
            ) : null}
            {files.loading ? (
              <TableSkeleton rows={4} columns={5} variant={workspaceVariant} />
            ) : null}
            <DataTable
              variant={workspaceVariant}
              columns={fileColumns}
              data={files.data}
              rowKey={(row) => row.id}
              emptyTitle={t('အမှုဖိုင် မတွေ့ပါ')}
              emptyDescription={t('ဤအမှုအတွက် အမှုဖိုင် မရှိသေးပါ။')}
            />
            <Pagination
              variant={workspaceVariant}
              pagination={files.pagination}
              onPageChange={(page) =>
                setFilesQuery((current) => ({ ...current, page }))
              }
              disabled={files.loading}
            />
          </div>
        </DetailSection>
      ) : null}
    </div>
  );

  const dialogs = (
    <>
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
          version={version + localVersion}
          reloadSignal={reloadSignal}
          onClose={() => setSelectedFileId(null)}
          onChanged={refreshAll}
        />
      ) : null}
      <CreateCaseFileDialog
        open={createFileOpen}
        defaultCaseId={caseId}
        onClose={() => setCreateFileOpen(false)}
        onCreated={refreshAll}
      />
    </>
  );

  return (
    <>
      {content}
      {dialogs}
    </>
  );
}
