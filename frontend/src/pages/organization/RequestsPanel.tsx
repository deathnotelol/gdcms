import { t } from '../../lib/i18n';
import { useCallback, useEffect, useState } from 'react';

import { BooleanBadge } from '../../components/organization/DomainBadges';
import {
  DepartmentPicker,
  DetailGrid,
  NotesField,
  PageSection,
  ReadOnlyNotice,
  ScopeNote,
  SectionPicker,
  UserPicker,
} from '../../components/organization/OrganizationBits';
import { HistoryToolbar } from '../../components/organization/HistoryToolbar';
import {
  Badge,
  DataTable,
  ErrorNotice,
  Field,
  Modal,
  PageHeader,
  Pagination,
  TableSkeleton,
} from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useAction } from '../../hooks/useAction';
import type { OrganizationDirectory } from '../../hooks/useOrganizationDirectory';
import { usePaginatedList } from '../../hooks/usePaginatedList';
import { getErrorMessage } from '../../lib/api';
import { formatUtcDateTime, validateDateRange } from '../../lib/date';
import { localizeMap } from '../../lib/i18n';
import {
  REQUEST_ACTION_LABELS,
  REQUEST_STATUS_LABELS,
  REQUEST_TYPE_LABELS,
  canCancelRequest,
  canReviewRequest,
  departmentLabel,
  isCrossDepartmentOfficerEntry,
  requestActionVariant,
  requestStatusVariant,
  requestTargetLabel,
  requestTypeVariant,
  sectionLabel,
  userLabel,
  userSubLabel,
} from '../../lib/organization';
import {
  assignmentRequestsApi,
  userSectionAssignmentsApi,
} from '../../services/organizationApi';
import type { QueryParams } from '../../types/api';
import type {
  AssignmentRequest,
  AssignmentRequestAction,
  AssignmentRequestStatus,
  AssignmentRequestType,
  CreateAssignmentRequestBody,
  HistoryQuery,
  RequestScopeQuery,
} from '../../types/organization';

type DecisionKind = 'approve' | 'reject' | 'cancel';

/** Generic detail plus evidence only when the restricted endpoint succeeds. */
type RequestDetail = AssignmentRequest & { approval_evidence?: string | null };

const CONFIRM_DECISION_LABELS: Record<DecisionKind, string> = localizeMap({
  approve: 'အတည်ပြုရန်',
  reject: 'ငြင်းပယ်ကြောင်း အတည်ပြုရန်',
  cancel: 'ပယ်ဖျက်ကြောင်း အတည်ပြုရန်',
});

const REQUEST_TYPES: AssignmentRequestType[] = [
  'department_assignment',
  'section_assignment',
  'assistant_secretary_mapping',
];
const OFFICER_REQUEST_TYPES: AssignmentRequestType[] = ['section_assignment'];
const REQUEST_ACTIONS: AssignmentRequestAction[] = ['assign', 'transfer', 'unassign'];
const REQUEST_STATUSES: AssignmentRequestStatus[] = [
  'pending',
  'approved',
  'rejected',
  'cancelled',
];

export function RequestsPanel({ directory }: { directory: OrganizationDirectory }) {
  const { departments, sections, users } = directory;
  const { session, hasRole } = useAuth();
  const isStaff = hasRole('staff');
  const isAssistantSecretary = hasRole('assistant_secretary');
  const isOfficer = hasRole('officer');
  const isAdmin = hasRole('system_administrator');
  const canCreateRequest = isAdmin || isAssistantSecretary || isOfficer || isStaff;
  const roleCode = session?.user.roleCode ?? null;
  const currentUserId = session?.user.id;
  const currentDepartmentId = session?.user.departmentId ?? null;
  const requestTypeOptions = isOfficer ? OFFICER_REQUEST_TYPES : REQUEST_TYPES;
  const canViewEvidence =
    roleCode === 'system_administrator' || isAssistantSecretary;
  const { busy, error: actionError, run, clearError } = useAction();

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [status, setStatus] = useState('');
  const [requestType, setRequestType] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [userId, setUserId] = useState('');
  const [requesterId, setRequesterId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [mine, setMine] = useState(false);
  const [detail, setDetail] = useState<RequestDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [evidenceError, setEvidenceError] = useState<string | null>(null);
  const [ownSectionId, setOwnSectionId] = useState<number | null>(null);
  const [ownSectionLoading, setOwnSectionLoading] = useState(false);
  const [ownSectionError, setOwnSectionError] = useState<string | null>(null);
  const [decision, setDecision] = useState<{
    request: AssignmentRequest;
    kind: DecisionKind;
  } | null>(null);
  const [decisionForm, setDecisionForm] = useState({ reason: '', notes: '' });
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    requestType: 'department_assignment' as AssignmentRequestType,
    action: 'assign' as AssignmentRequestAction,
    userId: currentUserId ? String(currentUserId) : '',
    targetDepartmentId: '',
    targetSectionId: '',
    responsible: false,
    reason: '',
    notes: '',
    approvalEvidence: '',
    externalEntry: false,
    externalFullName: '',
    externalEmail: '',
    externalUsername: '',
    selfTransfer: false,
  });

  const isSelfTransfer = isStaff || (isOfficer && form.selfTransfer);
  const subjectUserId = isSelfTransfer
    ? currentUserId
    : form.userId
      ? Number(form.userId)
      : undefined;

  const dateRange = validateDateRange({ fromDate, toDate });
  const query = {
    from_date: dateRange.fromDate,
    to_date: dateRange.toDate,
    status: status ? (status as AssignmentRequestStatus) : undefined,
    request_type: requestType ? (requestType as AssignmentRequestType) : undefined,
    action: actionFilter ? (actionFilter as AssignmentRequestAction) : undefined,
    page,
    limit,
    ...(mine
      ? {}
      : {
          user_id: userId ? Number(userId) : undefined,
          requester_id: requesterId ? Number(requesterId) : undefined,
          department_id: departmentId ? Number(departmentId) : undefined,
          section_id: sectionId ? Number(sectionId) : undefined,
        }),
  };

  const fetcher = useCallback(
    (apiQuery: QueryParams, signal: AbortSignal) =>
      mine
        ? assignmentRequestsApi.mine(apiQuery as HistoryQuery, signal)
        : assignmentRequestsApi.list(apiQuery as RequestScopeQuery, signal),
    [mine],
  );

  const { data, pagination, loading, error, reload } = usePaginatedList(
    fetcher,
    query,
  );

  useEffect(() => {
    if (!isOfficer || !currentUserId) {
      setOwnSectionId(null);
      setOwnSectionError(null);
      return undefined;
    }

    const controller = new AbortController();
    setOwnSectionLoading(true);
    setOwnSectionError(null);
    userSectionAssignmentsApi
      .mine({ page: 1, limit: 100 }, controller.signal)
      .then((result) => {
        const active = result.data.find(
          (row) => row.is_active && !row.end_date,
        );
        if (!active) {
          return;
        }
        setOwnSectionId(active.section_id);
        setForm((current) =>
          current.targetSectionId || current.selfTransfer
            ? current
            : { ...current, targetSectionId: String(active.section_id) },
        );
      })
      .catch((caught) => {
        if (caught instanceof DOMException && caught.name === 'AbortError') {
          return;
        }
        setOwnSectionError(getErrorMessage(caught));
      })
      .finally(() => setOwnSectionLoading(false));

    return () => controller.abort();
  }, [isOfficer, currentUserId]);

  const isExternalEntryMode =
    form.externalEntry &&
    isAssistantSecretary &&
    form.requestType === 'department_assignment' &&
    form.action === 'assign';
  const needsTarget = form.action !== 'unassign';
  const targetReady =
    !needsTarget ||
    (form.requestType === 'section_assignment'
      ? Boolean(form.targetSectionId)
      : Boolean(form.targetDepartmentId));
  const externalIdentityReady = Boolean(
    form.externalFullName.trim() && form.externalEmail.trim(),
  );
  const createReady =
    Boolean(form.reason.trim()) &&
    targetReady &&
    (isExternalEntryMode
      ? externalIdentityReady && Boolean(form.approvalEvidence.trim())
      : Boolean(subjectUserId));

  const scopedSections =
    currentDepartmentId && (isStaff || isOfficer || isAssistantSecretary)
      ? sections.filter(
          (section) => section.department_id === currentDepartmentId,
        )
      : sections;

  const availableSections = isSelfTransfer
    ? scopedSections
    : isOfficer
      ? ownSectionId
        ? sections.filter((section) => section.id === ownSectionId)
        : []
      : isAssistantSecretary
        ? scopedSections
        : sections;

  const availableUsers =
    isOfficer && !isSelfTransfer && ownSectionId
      ? users.filter((user) => user.sectionId === ownSectionId)
      : users;

  useEffect(() => {
    if (
      !isAssistantSecretary ||
      !currentDepartmentId ||
      form.requestType !== 'department_assignment' ||
      form.targetDepartmentId
    ) {
      return;
    }
    setForm((current) => ({
      ...current,
      targetDepartmentId: String(currentDepartmentId),
    }));
  }, [
    isAssistantSecretary,
    currentDepartmentId,
    form.requestType,
    form.targetDepartmentId,
  ]);

  useEffect(() => {
    if (!form.targetSectionId || !form.targetDepartmentId) {
      return;
    }
    const selected = sections.find(
      (section) => String(section.id) === form.targetSectionId,
    );
    if (
      selected &&
      String(selected.department_id) !== form.targetDepartmentId
    ) {
      setForm((current) => ({ ...current, targetSectionId: '' }));
    }
  }, [form.targetSectionId, form.targetDepartmentId, sections]);

  function toggleSelfTransfer(checked: boolean): void {
    setForm((current) => ({
      ...current,
      selfTransfer: checked,
      requestType: checked ? 'section_assignment' : current.requestType,
      action: checked ? 'transfer' : current.action,
      userId: checked
        ? currentUserId
          ? String(currentUserId)
          : ''
        : '',
      targetDepartmentId: '',
      targetSectionId: '',
    }));
  }

  function openCreate(): void {
    clearError();
    setForm({
      requestType:
        isStaff || isOfficer ? 'section_assignment' : 'department_assignment',
      action: isStaff ? 'transfer' : 'assign',
      userId: isStaff && currentUserId ? String(currentUserId) : '',
      targetDepartmentId: '',
      targetSectionId: '',
      responsible: false,
      reason: '',
      notes: '',
      approvalEvidence: '',
      externalEntry: false,
      externalFullName: '',
      externalEmail: '',
      externalUsername: '',
      selfTransfer: isStaff,
    });
    setCreateOpen(true);
  }

  async function openDetail(row: AssignmentRequest): Promise<void> {
    setDetailLoading(true);
    setEvidenceError(null);
    const result = await run(
      () =>
        mine
          ? assignmentRequestsApi.mineById(row.id)
          : assignmentRequestsApi.get(row.id, query as RequestScopeQuery),
      undefined,
    );

    if (!result) {
      setDetailLoading(false);
      return;
    }

    let detailed: RequestDetail = result;
    if (canViewEvidence) {
      try {
        detailed = await assignmentRequestsApi.evidence(result.id);
      } catch (caught) {
        // The generic detail remains usable when this request is outside the
        // reviewer's Department scope. Surface the backend error, not internals.
        setEvidenceError(getErrorMessage(caught));
      }
    }

    setDetail(detailed);
    setDetailLoading(false);
  }

  function openDecision(request: AssignmentRequest, kind: DecisionKind): void {
    clearError();
    setDecision({ request, kind });
    setDecisionForm({ reason: '', notes: '' });
  }

  function buildCreateBody(): CreateAssignmentRequestBody | null {
    if (!form.reason.trim() || !targetReady) {
      return null;
    }

    if (isExternalEntryMode) {
      if (!externalIdentityReady || !form.approvalEvidence.trim()) {
        return null;
      }
    } else if (!subjectUserId) {
      return null;
    }

    const body: CreateAssignmentRequestBody = {
      request_type: form.requestType,
      action: form.action,
      reason: form.reason.trim(),
      ...(isExternalEntryMode
        ? {
            external_officer_full_name: form.externalFullName.trim(),
            external_officer_email: form.externalEmail.trim().toLowerCase(),
            ...(form.externalUsername.trim()
              ? { external_officer_username: form.externalUsername.trim() }
              : {}),
          }
        : { user_id: subjectUserId }),
    };

    if (form.action !== 'unassign') {
      if (form.requestType === 'section_assignment') {
        if (!form.targetSectionId) {
          return null;
        }
        body.target_section_id = Number(form.targetSectionId);
        if (form.responsible) {
          body.is_responsible_officer = true;
        }
      } else {
        if (!form.targetDepartmentId) {
          return null;
        }
        body.target_department_id = Number(form.targetDepartmentId);
      }
    }

    if (
      form.requestType === 'department_assignment' &&
      form.action !== 'unassign' &&
      form.approvalEvidence.trim()
    ) {
      body.approval_evidence = form.approvalEvidence.trim();
    }
    if (form.notes.trim()) {
      body.notes = form.notes.trim();
    }

    return body;
  }

  async function submitCreate(): Promise<void> {
    const body = buildCreateBody();
    if (!body) {
      return;
    }
    const result = await run(() => assignmentRequestsApi.create(body), {
      title: t("တာဝန်ခွဲဝေမှု တောင်းဆိုချက် တင်သွင်းပြီး"),
      message: t("တောင်းဆိုချက်သည် ပြန်လည်သုံးသပ်မှု ဆိုင်းငံ့အခြေအနေသို့ ရောက်ရှိပါသည်။"),
    });
    if (result) {
      setCreateOpen(false);
      setDetail(result);
      reload();
    }
  }

  async function submitDecision(): Promise<void> {
    if (!decision || !decisionForm.reason.trim()) {
      return;
    }
    const body = {
      reason: decisionForm.reason.trim(),
      ...(decisionForm.notes.trim() ? { notes: decisionForm.notes.trim() } : {}),
    };
    const request =
      decision.kind === 'approve'
        ? () => assignmentRequestsApi.approve(decision.request.id, body)
        : decision.kind === 'reject'
          ? () => assignmentRequestsApi.reject(decision.request.id, body)
          : () => assignmentRequestsApi.cancel(decision.request.id, body);
    const result = await run(request, {
      title:
        decision.kind === 'approve'
          ? t("တောင်းဆိုချက် အတည်ပြုပြီး")
          : decision.kind === 'reject'
            ? t("တောင်းဆိုချက် ငြင်းပယ်ထားသည်")
            : t("တောင်းဆိုချက် ပယ်ဖျက်ထားသည်"),
    });
    if (result) {
      setDetail(result);
      setDecision(null);
      reload();
    }
  }

  return (
    <>
      <PageHeader
        eyebrow={t("ဖွဲ့စည်းပုံ အဆင့် 2")}
        title={t("တာဝန်ခွဲဝေမှု တောင်းဆိုချက်များ")}
        description={t("ဌာန၊ ဌာနခွဲနှင့် လက်ထောက်အတွင်းရေးမှူး သတ်မှတ်မှု တောင်းဆိုချက်များ တင်သွင်းခြင်း၊ ပြန်လည်သုံးသပ်ခြင်းနှင့် ခြေရာခံခြင်း။")}
        actions={
          canCreateRequest ? (
            <button type="button" className="button button-primary" onClick={openCreate}>
              {t("တောင်းဆိုချက် အသစ်")}</button>
          ) : null
        }
      />

      <ScopeNote>
        {t("လွှဲပြောင်းမှုနှင့် တာဝန်ဖယ်ရှားမှုများအတွက် တောင်းဆိုချက်များမှတစ်ဆင့် ဆောင်ရွက်ရပါမည်။ အသုံးပြုသူ 1 ဦး၊ တောင်းဆိုမှု အမျိုးအစား 1 ခုနှင့် လုပ်ဆောင်ချက် 1 ခုအတွက် ဆိုင်းငံ့တောင်းဆိုချက် 1 ခုသာ ခွင့်ပြုပါသည်။ ဆာဗာမှ ချမှတ်သော ဌာန နယ်နိမိတ်နှင့် ပြန်လည်သုံးသပ်သူ စည်းမျဉ်းများသာ အတည်ဖြစ်ပါသည်။")}</ScopeNote>

      <HistoryToolbar
        fromDate={fromDate}
        toDate={toDate}
        onDateChange={(range) => {
          setFromDate(range.fromDate);
          setToDate(range.toDate);
        }}
        onDateReset={() => {
          setFromDate('');
          setToDate('');
        }}
        page={page}
        limit={limit}
        onPageChange={setPage}
        onLimitChange={setLimit}
        mine={mine}
        onMineChange={setMine}
        mineLabel={t("ကျွန်ုပ်၏ တောင်းဆိုချက်များ")}
      >
        <Field label={t("အခြေအနေ")} htmlFor="request-status">
          <select
            id="request-status"
            value={status}
            onChange={(event) => {
              setPage(1);
              setStatus(event.target.value);
            }}
          >
            <option value="">{t("အခြေအနေအားလုံး")}</option>
            {REQUEST_STATUSES.map((value) => (
              <option value={value} key={value}>
                {REQUEST_STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("အမျိုးအစား")} htmlFor="request-type">
          <select
            id="request-type"
            value={requestType}
            onChange={(event) => {
              setPage(1);
              setRequestType(event.target.value);
            }}
          >
            <option value="">{t("အမျိုးအစားအားလုံး")}</option>
            {REQUEST_TYPES.map((value) => (
              <option value={value} key={value}>
                {REQUEST_TYPE_LABELS[value]}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("လုပ်ဆောင်ချက်")} htmlFor="request-action">
          <select
            id="request-action"
            value={actionFilter}
            onChange={(event) => {
              setPage(1);
              setActionFilter(event.target.value);
            }}
          >
            <option value="">{t("လုပ်ဆောင်ချက်အားလုံး")}</option>
            {REQUEST_ACTIONS.map((value) => (
              <option value={value} key={value}>
                {REQUEST_ACTION_LABELS[value]}
              </option>
            ))}
          </select>
        </Field>
        <UserPicker
          id="request-user"
          label={t("ဆိုင်ရာ အသုံးပြုသူ")}
          value={userId}
          onChange={(value) => {
            setPage(1);
            setUserId(value);
          }}
          users={users}
          sections={sections}
          disabled={mine}
        />
        <UserPicker
          id="request-requester"
          label={t("တောင်းဆိုသူ")}
          value={requesterId}
          onChange={(value) => {
            setPage(1);
            setRequesterId(value);
          }}
          users={users}
          sections={sections}
          disabled={mine}
        />
        <Field label={t("ဌာန")} htmlFor="request-department">
          <select
            id="request-department"
            value={departmentId}
            onChange={(event) => {
              setPage(1);
              setDepartmentId(event.target.value);
            }}
            disabled={mine || departments.length === 0}
          >
            <option value="">{t("ဌာနအားလုံး")}</option>
            {departments.map((department) => (
              <option value={String(department.id)} key={department.id}>
                {department.code} — {department.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("ဌာနခွဲ")} htmlFor="request-section">
          <select
            id="request-section"
            value={sectionId}
            onChange={(event) => {
              setPage(1);
              setSectionId(event.target.value);
            }}
            disabled={mine || sections.length === 0}
          >
            <option value="">{t("ဌာနခွဲအားလုံး")}</option>
            {sections.map((section) => (
              <option value={String(section.id)} key={section.id}>
                {section.code} — {section.name}
              </option>
            ))}
          </select>
        </Field>
      </HistoryToolbar>

      <ErrorNotice error={error} onRetry={reload} />

      <PageSection
        title={t("တောင်းဆိုချက် စာရင်း")}
        subtitle={t("စစ်ထုတ်မှုများကို requested_at (UTC) အပေါ် အသုံးပြုပြီး Asia/Yangon (MMT) ဖြင့် ပြသပါသည်။")}
      >
        {loading ? (
          <TableSkeleton rows={6} columns={6} />
        ) : (
          <>
            <DataTable
              rowKey={(row) => row.id}
              data={data}
              columns={[
                {
                  key: 'id',
                  header: t("တောင်းဆိုချက်"),
                  render: (row) => (
                    <div className="cell-stack">
                      <strong>#{row.id}</strong>
                      <span className="cell-muted">
                        {formatUtcDateTime(row.requested_at)}
                      </span>
                    </div>
                  ),
                },
                {
                  key: 'type',
                  header: t("အမျိုးအစား / လုပ်ဆောင်ချက်"),
                  render: (row) => (
                    <div className="record-actions">
                      <Badge variant={requestTypeVariant(row.request_type)}>
                        {REQUEST_TYPE_LABELS[row.request_type]}
                      </Badge>
                      <Badge variant={requestActionVariant(row.action)}>
                        {REQUEST_ACTION_LABELS[row.action]}
                      </Badge>
                    </div>
                  ),
                },
                {
                  key: 'user',
                  header: t("ဆိုင်ရာ အသုံးပြုသူ"),
                  render: (row) => (
                    <div className="cell-stack">
                      <strong>{userLabel(row.user)}</strong>
                      <span className="cell-muted">{userSubLabel(row.user)}</span>
                    </div>
                  ),
                },
                {
                  key: 'target',
                  header: t("ပစ်မှတ်"),
                  render: (row) => requestTargetLabel(row),
                },
                {
                  key: 'status',
                  header: t("အခြေအနေ"),
                  render: (row) => (
                    <Badge variant={requestStatusVariant(row.status)}>
                      {REQUEST_STATUS_LABELS[row.status]}
                    </Badge>
                  ),
                },
                {
                  key: 'reason',
                  header: t("အကြောင်းပြချက်"),
                  render: (row) => <span className="cell-clamp">{row.reason}</span>,
                },
                {
                  key: 'actions',
                  header: t("လုပ်ဆောင်ချက်များ"),
                  align: 'right',
                  render: (row) => (
                    <div className="record-actions record-actions-right">
                      <button
                        type="button"
                        className="button button-ghost button-small"
                        onClick={() => openDetail(row)}
                        disabled={detailLoading}
                      >
                        {t("ကြည့်ရှုရန်")}</button>
                      {canCancelRequest(row, roleCode, currentUserId) ? (
                        <button
                          type="button"
                          className="button button-ghost button-small"
                          onClick={() => openDecision(row, 'cancel')}
                        >
                          {t("ပယ်ဖျက်ရန်")}</button>
                      ) : null}
                    </div>
                  ),
                },
              ]}
              emptyTitle={t("တာဝန်ခွဲဝေမှု တောင်းဆိုချက် မရှိပါ")}
              emptyDescription={t("တောင်းဆိုချက် တင်သွင်းပါ သို့မဟုတ် စစ်ထုတ်မှုများ ညှိပါ။")}
            />
            <Pagination
              pagination={pagination}
              onPageChange={setPage}
              disabled={loading}
            />
          </>
        )}
      </PageSection>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t("တာဝန်ခွဲဝေမှု တောင်းဆိုချက် တင်သွင်းရန်")}
        wide
        footer={
          <>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setCreateOpen(false)}
              disabled={busy}
            >
              {t("ပယ်ဖျက်ရန်")}</button>
            <button
              type="button"
              className="button button-primary"
              onClick={submitCreate}
              disabled={busy || !createReady}
            >
              {busy ? <span className="spinner" aria-hidden="true" /> : null}
              {t("တောင်းဆိုချက် တင်သွင်းရန်")}</button>
          </>
        }
      >
        <ErrorNotice error={actionError} />
        <ErrorNotice error={ownSectionError} />
        <div className="form-grid">
          <Field label={t("တောင်းဆိုမှု အမျိုးအစား")} htmlFor="create-request-type" required>
            <select
              id="create-request-type"
              value={form.requestType}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  requestType: event.target.value as AssignmentRequestType,
                }))
              }
            >
              {requestTypeOptions.map((value) => (
                <option value={value} key={value}>
                  {REQUEST_TYPE_LABELS[value]}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t("လုပ်ဆောင်ချက်")} htmlFor="create-request-action" required>
            <select
              id="create-request-action"
              value={form.action}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  action: event.target.value as AssignmentRequestAction,
                }))
              }
            >
              {REQUEST_ACTIONS.map((value) => (
                <option value={value} key={value}>
                  {REQUEST_ACTION_LABELS[value]}
                </option>
              ))}
            </select>
          </Field>
          {isAssistantSecretary &&
          form.requestType === 'department_assignment' &&
          form.action === 'assign' ? (
            <div className="checkbox-row">
              <input
                id="create-request-external"
                type="checkbox"
                checked={form.externalEntry}
                onChange={(event) =>
                  setForm((current) => ({ ...current, externalEntry: event.target.checked }))
                }
              />
              <label htmlFor="create-request-external">
                {t("အကောင့်မရှိသေးသော ပြင်ပအရာရှိအတွက် တင်သွင်းရန်")}
              </label>
            </div>
          ) : null}
          {isOfficer && !isExternalEntryMode ? (
            <div className="checkbox-row">
              <input
                id="create-request-self-transfer"
                type="checkbox"
                checked={form.selfTransfer}
                onChange={(event) => toggleSelfTransfer(event.target.checked)}
              />
              <label htmlFor="create-request-self-transfer">
                {t("ကိုယ့်ဌာနခွဲ ကိုယ်တိုင် လွှဲပြောင်းရန်")}
              </label>
            </div>
          ) : null}
          {isSelfTransfer ? (
            <Field
              label={t("ဆိုင်ရာ အသုံးပြုသူ")}
              htmlFor="create-request-self-user"
              hint={t("အသုံးပြုသူကို လက်ရှိအကောင့်မှ အလိုအလျောက် သတ်မှတ်ပါသည်။")}
            >
              <input
                id="create-request-self-user"
                readOnly
                value={
                  session
                    ? `${session.user.fullName} · @${session.user.username}`
                    : ''
                }
              />
            </Field>
          ) : isExternalEntryMode ? null : (
            <UserPicker
              id="create-request-user"
              label={t("ဆိုင်ရာ အသုံးပြုသူ")}
              value={form.userId}
              onChange={(value) => setForm((current) => ({ ...current, userId: value }))}
              users={availableUsers}
              sections={sections}
              required
              hint={
                isOfficer && ownSectionId
                  ? t("အရာရှိများသည် မိမိဌာနခွဲရှိ Staff အတွက်သာ တာဝန်ပေးရန် တောင်းဆိုနိုင်ပါသည်။")
                  : t("ဤတောင်းဆိုချက်နှင့် ဆိုင်သော အသုံးပြုသူ။")
              }
            />
          )}
          {isExternalEntryMode ? (
            <>
              <Field
                label={t("ပြင်ပအရာရှိ အမည်အပြည့်အစုံ")}
                htmlFor="create-request-external-name"
                required
              >
                <input
                  id="create-request-external-name"
                  value={form.externalFullName}
                  maxLength={150}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      externalFullName: event.target.value,
                    }))
                  }
                />
              </Field>
              <Field
                label={t("ပြင်ပအရာရှိ အီးမေးလ်")}
                htmlFor="create-request-external-email"
                required
              >
                <input
                  id="create-request-external-email"
                  type="email"
                  value={form.externalEmail}
                  maxLength={150}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      externalEmail: event.target.value,
                    }))
                  }
                />
              </Field>
              <Field
                label={t("ပြင်ပအရာရှိ အသုံးပြုသူအမည်")}
                htmlFor="create-request-external-username"
                hint={t("ရွေးချယ်စရာ။ ဖြည့်မထားပါက စနစ်မှ ထုတ်ပေးပါသည်။")}
              >
                <input
                  id="create-request-external-username"
                  value={form.externalUsername}
                  maxLength={100}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      externalUsername: event.target.value,
                    }))
                  }
                />
              </Field>
            </>
          ) : null}

          {needsTarget && form.requestType === 'section_assignment' ? (
            <SectionPicker
              id="create-request-section"
              value={form.targetSectionId}
              onChange={(value) =>
                setForm((current) => ({ ...current, targetSectionId: value }))
              }
              sections={availableSections}
              required
              hint={
                isOfficer && !isSelfTransfer
                  ? ownSectionLoading
                    ? t("ကိုယ်ပိုင် ဌာနခွဲ အချက်အလက် ရယူနေပါသည်။")
                    : t("အရာရှိများသည် မိမိ အသက်ဝင်ဌာနခွဲသို့သာ Staff တာဝန်ပေးနိုင်ပါသည်။")
                  : isSelfTransfer
                    ? t("ခွင့်ပြုထားသော ဌာနခွဲများကိုသာ ရွေးချယ်နိုင်ပါသည်။")
                    : undefined
              }
            />
          ) : null}
          {needsTarget && form.requestType !== 'section_assignment' ? (
            <DepartmentPicker
              id="create-request-department"
              value={form.targetDepartmentId}
              onChange={(value) =>
                setForm((current) => ({ ...current, targetDepartmentId: value }))
              }
              departments={departments}
              required
              disabled={isAssistantSecretary}
              hint={
                isAssistantSecretary
                  ? t("သင့်ဌာနကို အလိုအလျောက် သတ်မှတ်ပါသည်။")
                  : undefined
              }
            />
          ) : null}

          {form.requestType === 'section_assignment' && needsTarget ? (
            <div className="checkbox-row">
              <input
                id="create-request-responsible"
                type="checkbox"
                checked={form.responsible}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    responsible: event.target.checked,
                  }))
                }
              />
              <label htmlFor="create-request-responsible">
                {t("တာဝန်ခံ အရာရှိအဖြစ် မှတ်သားရန် (အရာရှိ အခန်းကဏ္ဍသာ)")}</label>
            </div>
          ) : null}

          {form.requestType === 'department_assignment' && needsTarget ? (
            <Field
              label={t("အတည်ပြုချက် အထောက်အထား")}
              htmlFor="create-request-evidence"
              hint={
                isExternalEntryMode
                  ? t("ပြင်ပအရာရှိ ဝင်ရောက်မှုအတွက် တရားဝင် အထောက်အထား မဖြစ်မနေ ထည့်ပါ။ စနစ်စီမံအုပ်ချုပ်သူက စစ်ဆေးပါသည်။")
                  : t("ဌာနအချင်းချင်း အရာရှိ ဝင်ရောက်မှုအတွက် မဖြစ်မနေ လိုအပ်ပါသည်။ စနစ်စီမံအုပ်ချုပ်သူသာ ၎င်းကို အတည်ပြုနိုင်ပါသည်။")
              }
            >
              <textarea
                id="create-request-evidence"
                value={form.approvalEvidence}
                maxLength={2000}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    approvalEvidence: event.target.value,
                  }))
                }
              />
            </Field>
          ) : null}

          <Field label={t("အကြောင်းပြချက်")} htmlFor="create-request-reason" required>
            <textarea
              id="create-request-reason"
              value={form.reason}
              maxLength={500}
              onChange={(event) =>
                setForm((current) => ({ ...current, reason: event.target.value }))
              }
            />
          </Field>
          <NotesField
            id="create-request-notes"
            value={form.notes}
            onChange={(value) => setForm((current) => ({ ...current, notes: value }))}
          />
        </div>
      </Modal>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? t("တာဝန်ခွဲဝေမှု တောင်းဆိုချက် #{p0}", { p0: detail.id }) : t("တာဝန်ခွဲဝေမှု တောင်းဆိုချက်")}
        wide
        footer={
          detail ? (
            <div className="record-actions">
              {canReviewRequest(detail, {
                roleCode,
                userId: currentUserId,
                departmentId: currentDepartmentId,
              }) ? (
                <>
                  <button
                    type="button"
                    className="button button-primary"
                    onClick={() => openDecision(detail, 'approve')}
                    disabled={busy}
                  >
                    {isCrossDepartmentOfficerEntry(detail)
                      ? t("အထောက်အထား စစ်ဆေး၍ စနစ်သို့ ထည့်သွင်းရန်")
                      : t("အတည်ပြုရန်")}</button>
                  <button
                    type="button"
                    className="button button-danger"
                    onClick={() => openDecision(detail, 'reject')}
                    disabled={busy}
                  >
                    {t("ငြင်းပယ်ရန်")}</button>
                </>
              ) : null}
              {canCancelRequest(detail, roleCode, currentUserId) ? (
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => openDecision(detail, 'cancel')}
                  disabled={busy}
                >
                  {t("တောင်းဆိုချက် ပယ်ဖျက်ရန်")}</button>
              ) : null}
            </div>
          ) : undefined
        }
      >
        {detail ? (
          <>
            <ReadOnlyNotice />
            <ErrorNotice error={evidenceError} />
            <div className="record-actions" style={{ marginBottom: '1rem' }}>
              <Badge variant={requestTypeVariant(detail.request_type)}>
                {REQUEST_TYPE_LABELS[detail.request_type]}
              </Badge>
              <Badge variant={requestActionVariant(detail.action)}>
                {REQUEST_ACTION_LABELS[detail.action]}
              </Badge>
              <Badge variant={requestStatusVariant(detail.status)}>
                {REQUEST_STATUS_LABELS[detail.status]}
              </Badge>
              <BooleanBadge
                value={detail.is_responsible_officer}
                trueLabel={t("တာဝန်ခံ အရာရှိ")}
                falseLabel={t("တာဝန်ခံ အရာရှိ မဟုတ်ပါ")}
              />
            </div>
            <DetailGrid
              rows={[
                { label: t("ဆိုင်ရာ အသုံးပြုသူ"), value: userLabel(detail.user) },
                { label: t("လုံခြုံသော အသုံးပြုသူ အချက်အလက်"), value: userSubLabel(detail.user) },
                ...(detail.external_officer_full_name
                  ? [
                      {
                        label: t("ပြင်ပအရာရှိ အမည်အပြည့်အစုံ"),
                        value: detail.external_officer_full_name,
                      },
                      {
                        label: t("ပြင်ပအရာရှိ အီးမေးလ်"),
                        value: detail.external_officer_email ?? '—',
                      },
                      {
                        label: t("ပြင်ပအရာရှိ အသုံးပြုသူအမည်"),
                        value: detail.external_officer_username ?? '—',
                      },
                    ]
                  : []),
                { label: t("တောင်းဆိုသူ"), value: userLabel(detail.requester) },
                { label: t("လုံခြုံသော တောင်းဆိုသူ အချက်အလက်"), value: userSubLabel(detail.requester) },
                {
                  label: t("မူရင်းဌာန"),
                  value: departmentLabel(detail.source_department, detail.source_department_id),
                },
                {
                  label: t("ပစ်မှတ်ဌာန"),
                  value: departmentLabel(detail.target_department, detail.target_department_id),
                },
                {
                  label: t("မူရင်းဌာနခွဲ"),
                  value: sectionLabel(detail.source_section, detail.source_section_id),
                },
                {
                  label: t("ပစ်မှတ်ဌာနခွဲ"),
                  value: sectionLabel(detail.target_section, detail.target_section_id),
                },
                {
                  label: t("ချိတ်ဆက်ထားသော တာဝန်ခွဲဝေမှု မှတ်တမ်း"),
                  value: detail.assignment_id
                    ? t("အသက်ဝင်မှတ်တမ်းမှ အလိုအလျောက် ရွေးချယ်ထားသည်")
                    : '—',
                },
                {
                  label: t("ချိတ်ဆက်ထားသော သတ်မှတ်မှု မှတ်တမ်း"),
                  value: detail.mapping_id
                    ? t("အသက်ဝင်မှတ်တမ်းမှ အလိုအလျောက် ရွေးချယ်ထားသည်")
                    : '—',
                },
                { label: t("အကြောင်းပြချက်"), value: detail.reason },
                { label: t("မှတ်ချက်"), value: detail.notes ?? '—' },
                {
                  label: t("အတည်ပြုချက် အထောက်အထား"),
                  value:
                    detail.approval_evidence ??
                    t("အထောက်အထားကို လုံခြုံသော ဆောင်ရွက်သူများသာ ကြည့်ရှုနိုင်ပါသည်။"),
                },
                {
                  label: t("အထောက်အထား စစ်ဆေးသူ"),
                  value: detail.evidenceVerifier
                    ? userLabel(detail.evidenceVerifier)
                    : t("အထောက်အထား စစ်ဆေးသူ အချက်အလက် မရနိုင်ပါ"),
                },
                {
                  label: t("အထောက်အထား စစ်ဆေးသည့်အချိန်"),
                  value: detail.evidence_verified_at
                    ? formatUtcDateTime(detail.evidence_verified_at)
                    : '—',
                },
                { label: t("ဆုံးဖြတ်ချက် အကြောင်းပြချက်"), value: detail.decision_reason ?? '—' },
                { label: t("ဆုံးဖြတ်ချက် မှတ်ချက်"), value: detail.decision_notes ?? '—' },
                { label: t("ပြန်လည်သုံးသပ်သူ"), value: userLabel(detail.reviewer) },
                {
                  label: t("ပြန်လည်သုံးသပ်သည့်အချိန်"),
                  value: detail.reviewed_at ? formatUtcDateTime(detail.reviewed_at) : '—',
                },
                { label: t("ပယ်ဖျက်သူ"), value: userLabel(detail.cancelledBy) },
                {
                  label: t("ထည့်သွင်းအသုံးပြုထားသော မှတ်တမ်း"),
                  value: detail.applied_record_id
                    ? t("တာဝန်ခွဲဝေမှု မှတ်တမ်းတွင် မှတ်သားပြီး")
                    : '—',
                },
                {
                  label: t("တောင်းဆိုသည့်အချိန်"),
                  value: formatUtcDateTime(detail.requested_at),
                },
                { label: t("ဖန်တီးသည့်အချိန်"), value: formatUtcDateTime(detail.created_at) },
                { label: t("ပြင်ဆင်သည့်အချိန်"), value: formatUtcDateTime(detail.updated_at) },
              ]}
            />

            <h3 className="subheading">{t("အခြေအနေ မှတ်တမ်း")}</h3>
            {detail.status_history.length === 0 ? (
              <p className="cell-muted">{t("အခြေအနေ မှတ်တမ်း ပြန်လက်ချရမှာ မရှိပါ။")}</p>
            ) : (
              <div className="timeline">
                {detail.status_history.map((entry) => (
                  <div className="timeline-item" key={entry.id}>
                    <div className="timeline-dot" aria-hidden="true" />
                    <div>
                      <strong>
                        {entry.from_status
                          ? REQUEST_STATUS_LABELS[entry.from_status]
                          : t("ဖန်တီးထားသည်")}{' '}
                        → {REQUEST_STATUS_LABELS[entry.to_status]}
                      </strong>
                      <p className="cell-muted">
                        {userLabel(entry.actor)} ·{' '}
                        {formatUtcDateTime(entry.created_at)}
                      </p>
                      {entry.reason ? <p>{entry.reason}</p> : null}
                      {entry.notes ? (
                        <p className="cell-muted">{entry.notes}</p>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(decision)}
        onClose={() => setDecision(null)}
        title={
          decision?.kind === 'approve'
            ? t("တာဝန်ခွဲဝေမှု တောင်းဆိုချက် အတည်ပြုရန်")
            : decision?.kind === 'reject'
              ? t("တာဝန်ခွဲဝေမှု တောင်းဆိုချက် ငြင်းပယ်ရန်")
              : t("တာဝန်ခွဲဝေမှု တောင်းဆိုချက် ပယ်ဖျက်ရန်")
        }
        footer={
          <>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setDecision(null)}
              disabled={busy}
            >
              {t("နောက်သို့")}</button>
            <button
              type="button"
              className={`button ${
                decision?.kind === 'reject' ? 'button-danger' : 'button-primary'
              }`}
              onClick={submitDecision}
              disabled={busy || !decisionForm.reason.trim()}
            >
              {busy ? <span className="spinner" aria-hidden="true" /> : null}
              {decision?.kind
                ? CONFIRM_DECISION_LABELS[decision.kind]
                : t("ဆုံးဖြတ်ချက် အတည်ပြုရန်")}
            </button>
          </>
        }
      >
        <ErrorNotice error={actionError} />
        <Field label={t("အကြောင်းပြချက်")} htmlFor="decision-reason" required>
          <textarea
            id="decision-reason"
            value={decisionForm.reason}
            maxLength={500}
            onChange={(event) =>
              setDecisionForm((current) => ({
                ...current,
                reason: event.target.value,
              }))
            }
          />
        </Field>
        <NotesField
          id="decision-notes"
          value={decisionForm.notes}
          onChange={(value) =>
            setDecisionForm((current) => ({ ...current, notes: value }))
          }
        />
      </Modal>
    </>
  );
}
