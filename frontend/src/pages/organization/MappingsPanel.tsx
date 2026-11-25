import { t } from '../../lib/i18n';
import { useCallback, useState } from 'react';

import {
  ActiveBadge,
  AssignmentSourceBadge,
} from '../../components/organization/DomainBadges';
import {
  DepartmentPicker,
  DetailGrid,
  NotesField,
  PageSection,
  ReadOnlyNotice,
  ScopeNote,
  UserPicker,
} from '../../components/organization/OrganizationBits';
import { HistoryToolbar } from '../../components/organization/HistoryToolbar';
import {
  ConfirmDialog,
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
import {
  formatUtcDate,
  formatUtcDateTime,
  validateDateRange,
} from '../../lib/date';
import {
  departmentLabel,
  userLabel,
  userSubLabel,
} from '../../lib/organization';
import { assistantSecretaryMappingsApi } from '../../services/organizationApi';
import type { QueryParams } from '../../types/api';
import type {
  AssistantSecretaryMapping,
  HistoryQuery,
  MappingScopeQuery,
} from '../../types/organization';

type ActionKind = 'create' | 'reassign' | 'end' | null;

export function MappingsPanel({ directory }: { directory: OrganizationDirectory }) {
  const { departments, users } = directory;
  const { hasRole } = useAuth();
  const isAdmin = hasRole('system_administrator');
  const { busy, error: actionError, run, clearError } = useAction();

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [userId, setUserId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [mine, setMine] = useState(false);
  const [detail, setDetail] = useState<AssistantSecretaryMapping | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [action, setAction] = useState<ActionKind>(null);
  const [target, setTarget] = useState<AssistantSecretaryMapping | null>(null);
  const [form, setForm] = useState({
    userId: '',
    departmentId: '',
    reason: '',
    notes: '',
  });

  const dateRange = validateDateRange({ fromDate, toDate });
  const query = {
    from_date: dateRange.fromDate,
    to_date: dateRange.toDate,
    page,
    limit,
    ...(mine
      ? {}
      : {
          user_id: userId ? Number(userId) : undefined,
          department_id: departmentId ? Number(departmentId) : undefined,
        }),
  };

  const fetcher = useCallback(
    (apiQuery: QueryParams, signal: AbortSignal) =>
      mine
        ? assistantSecretaryMappingsApi.mine(apiQuery as HistoryQuery, signal)
        : assistantSecretaryMappingsApi.list(apiQuery as MappingScopeQuery, signal),
    [mine],
  );

  const { data, pagination, loading, error, reload } = usePaginatedList(
    fetcher,
    query,
  );

  function openAction(kind: Exclude<ActionKind, null>, row?: AssistantSecretaryMapping): void {
    clearError();
    setAction(kind);
    setTarget(row ?? null);
    setForm({
      userId: row ? String(row.user_id) : '',
      departmentId: '',
        reason: '',
      notes: '',
    });
  }

  async function openDetail(row: AssistantSecretaryMapping): Promise<void> {
    setDetailLoading(true);
    const result = await run(
      () =>
        mine
          ? assistantSecretaryMappingsApi.mineById(row.id)
          : assistantSecretaryMappingsApi.get(row.id, query as MappingScopeQuery),
      undefined,
    );
    setDetailLoading(false);
    if (result) {
      setDetail(result);
    }
  }

  async function submitAction(): Promise<void> {
    const reason = form.reason.trim();
    if (!reason) {
      return;
    }

    let request: (() => Promise<AssistantSecretaryMapping>) | null = null;
    if (action === 'create' && form.userId && form.departmentId) {
      request = () =>
        assistantSecretaryMappingsApi.create({
          user_id: Number(form.userId),
          department_id: Number(form.departmentId),
          reason,
          ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
        });
    } else if (action === 'reassign' && target && form.userId && form.departmentId) {
      request = () =>
        assistantSecretaryMappingsApi.reassign({
          user_id: Number(form.userId),
          target_department_id: Number(form.departmentId),
          reason,
          ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
        });
    } else if (action === 'end' && target) {
      request = () =>
        assistantSecretaryMappingsApi.end(target.id, {
          reason,
          ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
        });
    }

    if (!request) {
      return;
    }

    const result = await run(request, {
      title:
        action === 'create'
          ? t("လက်ထောက်အတွင်းရေးမှူး သတ်မှတ်ပြီး")
          : action === 'reassign'
            ? t("လက်ထောက်အတွင်းရေးမှူး ပြန်လည်သတ်မှတ်ပြီး")
            : t("လက်ထောက်အတွင်းရေးမှူး သတ်မှတ်မှု ဆုံးသပ်ပြီး"),
    });
    if (result) {
      setAction(null);
      setTarget(null);
      reload();
    }
  }

  return (
    <>
      <PageHeader
        eyebrow={t("ဖွဲ့စည်းပုံ အဆင့် 2")}
        title={t("လက်ထောက်အတွင်းရေးမှူး သတ်မှတ်မှုများ")}
        description={t("စီမံအုပ်ချုပ်ရေး သတ်မှတ်ခြင်း၊ ပြန်လည်သတ်မှတ်ခြင်းနှင့် ဆုံးသပ်ခြင်းတို့ ပါဝင်သော ဌာန သတ်မှတ်မှု မှတ်တမ်း။")}
        actions={
          isAdmin ? (
            <button
              type="button"
              className="button button-primary"
              onClick={() => openAction('create')}
            >
              {t("လက်ထောက်အတွင်းရေးမှူး သတ်မှတ်ရန်")}</button>
          ) : undefined
        }
      />

      <ScopeNote>
        {t("လက်ထောက်အတွင်းရေးမှူး 1 ဦးနှင့် ဌာန 1 ဌာနအတွက် အသက်ဝင်သော သတ်မှတ်မှု 1 ခုသာ ခွင့်ပြုပါသည်။ ပစ်မှတ်အသုံးပြုသူသည် လက်ထောက်အတွင်းရေးမှူး အခန်းကဏ္ဍ ရှိရမည်ဖြစ်ပြီး ကွဲလွဲသော တာဝန်ခွဲဝေမှု မှတ်တမ်းများကို ဆာဗာမှ ငြင်းပယ်ပါသည်။")}</ScopeNote>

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
      >
        <UserPicker
          id="mapping-user"
          label={t("ဆိုင်ရာ အသုံးပြုသူ")}
          value={userId}
          onChange={(value) => {
            setPage(1);
            setUserId(value);
          }}
          users={users}
          disabled={mine}
        />
        <Field label={t("ဌာန")} htmlFor="mapping-department">
          <select
            id="mapping-department"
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
      </HistoryToolbar>

      <ErrorNotice error={error} onRetry={reload} />

      <PageSection
        title={t("သတ်မှတ်မှု မှတ်တမ်း")}
        subtitle={t("ရင်းမြစ်တန်ဖိုးများဖြင့် ကနဦး သတ်မှတ်မှု၊ အတည်ပြုထားသော တောင်းဆိုမှုနှင့် စီမံအုပ်ချုပ်ရေး ပြင်ဆင်ချက်တို့ကို ခွဲခြားပြသပါသည်။")}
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
                  key: 'user',
                  header: t("လက်ထောက်အတွင်းရေးမှူး"),
                  render: (row) => (
                    <div className="cell-stack">
                      <strong>{userLabel(row.user)}</strong>
                      <span className="cell-muted">{userSubLabel(row.user)}</span>
                    </div>
                  ),
                },
                {
                  key: 'department',
                  header: t("ဌာန"),
                  render: (row) => departmentLabel(row.department, row.department_id),
                },
                {
                  key: 'status',
                  header: t("အခြေအနေ"),
                  render: (row) => <ActiveBadge active={row.is_active} />,
                },
                {
                  key: 'source',
                  header: t("ရင်းမြစ်"),
                  render: (row) => (
                    <AssignmentSourceBadge source={row.mapping_source} />
                  ),
                },
                {
                  key: 'dates',
                  header: t("စတင် / ဆုံး (MMT)"),
                  render: (row) => (
                    <div className="cell-stack">
                      <span>{formatUtcDate(row.start_date)}</span>
                      <span className="cell-muted">
                        {row.end_date ? formatUtcDate(row.end_date) : t("ဆုံးရက် မရှိပါ")}
                      </span>
                    </div>
                  ),
                },
                {
                  key: 'reason',
                  header: t("အကြောင်းပြချက် / မှတ်ချက်"),
                  render: (row) => (
                    <div className="cell-stack">
                      <span className="cell-clamp">{row.change_reason}</span>
                      {row.notes ? (
                        <span className="cell-muted cell-clamp">{row.notes}</span>
                      ) : null}
                    </div>
                  ),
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
                      {isAdmin && row.is_active ? (
                        <>
                          <button
                            type="button"
                            className="button button-ghost button-small"
                            onClick={() => openAction('reassign', row)}
                          >
                            {t("ပြန်လည်သတ်မှတ်ရန်")}</button>
                          <button
                            type="button"
                            className="button button-ghost button-small"
                            onClick={() => openAction('end', row)}
                          >
                            {t("ဆုံးသပ်ရန်")}</button>
                        </>
                      ) : null}
                    </div>
                  ),
                },
              ]}
              emptyTitle={t("သတ်မှတ်မှု မတွေ့ပါ")}
              emptyDescription={t("စစ်ထုတ်မှုများ ညှိပါ သို့မဟုတ် ကနဦး သတ်မှတ်မှု ပြုလုပ်ပါ။")}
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
        open={action === 'create' || action === 'reassign'}
        onClose={() => setAction(null)}
        title={
          action === 'create'
            ? t("လက်ထောက်အတွင်းရေးမှူးကို ဌာနသို့ သတ်မှတ်ရန်")
            : t("လက်ထောက်အတွင်းရေးမှူး ပြန်လည်သတ်မှတ်ရန်")
        }
        footer={
          <>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setAction(null)}
              disabled={busy}
            >
              {t("ပယ်ဖျက်ရန်")}</button>
            <button
              type="button"
              className="button button-primary"
              onClick={submitAction}
              disabled={busy || !form.userId || !form.departmentId || !form.reason.trim()}
            >
              {busy ? <span className="spinner" aria-hidden="true" /> : null}
              {action === 'create' ? t("သတ်မှတ်ရန်") : t("ပြန်လည်သတ်မှတ်ရန်")}
            </button>
          </>
        }
      >
        <ErrorNotice error={actionError} />
        <div className="form-grid">
          <UserPicker
            id="mapping-action-user"
            value={form.userId}
            onChange={(value) => setForm((current) => ({ ...current, userId: value }))}
            users={users}
            required
            hint={t("လက်ထောက်အတွင်းရေးမှူး အခန်းကဏ္ဍ ရှိရမည်။")}
          />
          <DepartmentPicker
            id="mapping-action-department"
            value={form.departmentId}
            onChange={(value) =>
              setForm((current) => ({ ...current, departmentId: value }))
            }
            departments={departments}
            label={action === 'reassign' ? t("ပစ်မှတ်ဌာန") : t("ဌာန")}
            required
          />
          <Field label={t("အကြောင်းပြချက်")} htmlFor="mapping-action-reason" required>
            <textarea
              id="mapping-action-reason"
              value={form.reason}
              maxLength={500}
              onChange={(event) =>
                setForm((current) => ({ ...current, reason: event.target.value }))
              }
            />
          </Field>
          <NotesField
            id="mapping-action-notes"
            value={form.notes}
            onChange={(value) => setForm((current) => ({ ...current, notes: value }))}
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={action === 'end'}
        title={t("လက်ထောက်အတွင်းရေးမှူး သတ်မှတ်မှု ဆုံးသပ်ရန်")}
        message={
          <>
            <p>
              {target ? userLabel(target.user) : t("ဤသတ်မှတ်မှု")} {t("ကို အကြောင်းပြချက်နှင့် ရွေးချယ်စရာ မှတ်ချက်များဖြင့် ပိတ်ပါမည်။ သတ်မှတ်မှုကို မှတ်တမ်းတွင် ဆက်လက်ထားရှိပါမည်။")}</p>
            <Field label={t("အကြောင်းပြချက်")} htmlFor="mapping-end-reason" required>
              <textarea
                id="mapping-end-reason"
                value={form.reason}
                maxLength={500}
                onChange={(event) =>
                  setForm((current) => ({ ...current, reason: event.target.value }))
                }
              />
            </Field>
            <NotesField
              id="mapping-end-notes"
              value={form.notes}
              onChange={(value) =>
                setForm((current) => ({ ...current, notes: value }))
              }
            />
            <ErrorNotice error={actionError} />
          </>
        }
        confirmLabel={t("သတ်မှတ်မှု ဆုံးသပ်ရန်")}
        destructive
        busy={busy}
        onConfirm={submitAction}
        onClose={() => setAction(null)}
      />

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={t("လက်ထောက်အတွင်းရေးမှူး သတ်မှတ်မှု အသေးစိတ်")}
        wide
      >
        {detail ? (
          <>
            <ReadOnlyNotice />
            <DetailGrid
              rows={[
                { label: t("မှတ်တမ်း ID"), value: detail.id },
                { label: t("အသုံးပြုသူ"), value: userLabel(detail.user) },
                { label: t("လုံခြုံသော အသုံးပြုသူ အချက်အလက်"), value: userSubLabel(detail.user) },
                {
                  label: t("ဌာန"),
                  value: departmentLabel(detail.department, detail.department_id),
                },
                { label: t("အခြေအနေ"), value: <ActiveBadge active={detail.is_active} /> },
                {
                  label: t("ရင်းမြစ်"),
                  value: <AssignmentSourceBadge source={detail.mapping_source} />,
                },
                { label: t("တာဝန်ပေးသူ"), value: userLabel(detail.assigner) },
                {
                  label: t("လုံခြုံသော တာဝန်ပေးသူ အချက်အလက်"),
                  value: userSubLabel(detail.assigner),
                },
                { label: t("ပြောင်းလဲရန် အကြောင်းပြချက်"), value: detail.change_reason },
                { label: t("မှတ်ချက်"), value: detail.notes ?? '—' },
                {
                  label: t("တာဝန်ခွဲဝေမှု တောင်းဆိုချက်"),
                  value: detail.assignment_request_id ?? '—',
                },
                { label: t("စတင်"), value: formatUtcDateTime(detail.start_date) },
                {
                  label: t("ဆုံး"),
                  value: detail.end_date ? formatUtcDateTime(detail.end_date) : '—',
                },
                { label: t("ဖန်တီးသည့်အချိန်"), value: formatUtcDateTime(detail.created_at) },
                { label: t("ပြင်ဆင်သည့်အချိန်"), value: formatUtcDateTime(detail.updated_at) },
              ]}
            />
          </>
        ) : null}
      </Modal>
    </>
  );
}
