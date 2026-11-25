import { t } from '../../lib/i18n';
import { useCallback, useState } from 'react';

import {
  ActiveBadge,
  AssignmentSourceBadge,
} from '../../components/organization/DomainBadges';
import {
  DepartmentPicker,
  DetailGrid,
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
import { userDepartmentAssignmentsApi } from '../../services/organizationApi';
import type { QueryParams } from '../../types/api';
import type {
  AssignmentScopeQuery,
  HistoryQuery,
  UserDepartmentAssignment,
} from '../../types/organization';

type ActionKind = 'assign' | 'transfer' | 'end' | null;

export function DepartmentAssignmentsPanel({
  directory,
}: {
  directory: OrganizationDirectory;
}) {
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
  const [detail, setDetail] = useState<UserDepartmentAssignment | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [action, setAction] = useState<ActionKind>(null);
  const [target, setTarget] = useState<UserDepartmentAssignment | null>(null);

  const [form, setForm] = useState({
    userId: '',
    departmentId: '',
    reason: '',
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
        ? userDepartmentAssignmentsApi.mine(apiQuery as HistoryQuery, signal)
        : userDepartmentAssignmentsApi.list(apiQuery as AssignmentScopeQuery, signal),
    [mine],
  );

  const { data, pagination, loading, error, reload } = usePaginatedList(
    fetcher,
    query,
  );

  function openAction(kind: Exclude<ActionKind, null>, row?: UserDepartmentAssignment): void {
    clearError();
    setAction(kind);
    setTarget(row ?? null);
    setForm({
      userId: row ? String(row.user_id) : '',
      departmentId: '',
        reason: '',
    });
  }

  async function openDetail(row: UserDepartmentAssignment): Promise<void> {
    setDetailLoading(true);
    const result = await run(
      () =>
        mine
          ? userDepartmentAssignmentsApi.mineById(row.id)
          : userDepartmentAssignmentsApi.get(row.id, query as AssignmentScopeQuery),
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

    let request: (() => Promise<UserDepartmentAssignment>) | null = null;
    if (action === 'assign' && form.userId && form.departmentId) {
      request = () =>
        userDepartmentAssignmentsApi.assign({
          user_id: Number(form.userId),
          department_id: Number(form.departmentId),
          reason,
        });
    } else if (action === 'transfer' && target && form.userId && form.departmentId) {
      request = () =>
        userDepartmentAssignmentsApi.transfer({
          user_id: Number(form.userId),
          target_department_id: Number(form.departmentId),
          reason,
        });
    } else if (action === 'end' && target) {
      request = () => userDepartmentAssignmentsApi.end(target.id, { reason });
    }

    if (!request) {
      return;
    }

    const result = await run(request, {
      title:
        action === 'assign'
          ? t("ဌာန တာဝန်ခွဲဝေပြီး")
          : action === 'transfer'
            ? t("ဌာန တာဝန်ခွဲဝေမှု လွှဲပြောင်းပြီး")
            : t("ဌာန တာဝန်ခွဲဝေမှု ဆုံးသပ်ပြီး"),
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
        title={t("ဌာန တာဝန်ခွဲဝေမှုများ")}
        description={t("UTC ရက်စွဲ စစ်ထုတ်မှုနှင့် လုံခြုံသော ဆောင်ရွက်သူ အချက်အလက်များ ပါဝင်သည့် စာမျက်နှာခွဲထားသော ဌာန တာဝန်ခွဲဝေမှု မှတ်တမ်းများ။")}
        actions={
          isAdmin ? (
            <button
              type="button"
              className="button button-primary"
              onClick={() => openAction('assign')}
            >
              {t("ဌာန တာဝန်ပေးရန်")}</button>
          ) : undefined
        }
      />

      <ScopeNote>
        {t("နယ်နိမိတ်အတွင်း ဖတ်ရှုမှုသည် သင့်ဌာနနှင့် အခန်းကဏ္ဍပေါ် မူတည်ပါသည်။ ဝန်ထမ်းများသည် မိမိတို့၏ မှတ်တမ်းကိုသာ မြင်နိုင်ပါသည်။ အပြောင်းအလဲအားလုံးကို စီမံအုပ်ချုပ်သူများသာ ဆောင်ရွက်နိုင်ပြီး စာရင်းစစ် မှတ်တမ်းတင်ထားပါသည်။")}</ScopeNote>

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
          id="dept-assignment-user"
          label={t("ဆိုင်ရာ အသုံးပြုသူ")}
          value={userId}
          onChange={(value) => {
            setPage(1);
            setUserId(value);
          }}
          users={users}
          disabled={mine}
          hint={t("နယ်နိမိတ်အတွင်း စစ်ထုတ်မှု")}
        />
        <Field label={t("ဌာန")} htmlFor="dept-assignment-department">
          <select
            id="dept-assignment-department"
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
        title={t("တာဝန်ခွဲဝေမှု မှတ်တမ်း")}
        subtitle={t("စတင်ရက်များကို UTC ဖြင့် စစ်ထုတ်ပြီး Asia/Yangon (MMT) ဖြင့် ပြသပါသည်။")}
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
                  header: t("အသုံးပြုသူ"),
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
                    <AssignmentSourceBadge source={row.assignment_source} />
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
                  header: t("ပြောင်းလဲရန် အကြောင်းပြချက်"),
                  render: (row) => <span className="cell-clamp">{row.change_reason}</span>,
                },
                {
                  key: 'assigner',
                  header: t("တာဝန်ပေးသူ"),
                  render: (row) => userLabel(row.assigner),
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
                            onClick={() => openAction('transfer', row)}
                          >
                            {t("လွှဲပြောင်းရန်")}</button>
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
              emptyTitle={t("ဌာန တာဝန်ခွဲဝေမှု မရှိပါ")}
              emptyDescription={t("စစ်ထုတ်မှုများ ညှိပါ သို့မဟုတ် စီမံအုပ်ချုပ်ရေး တာဝန်ခွဲဝေမှု အသစ် မှတ်တမ်းတင်ပါ။")}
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
        open={action === 'assign' || action === 'transfer'}
        onClose={() => setAction(null)}
        title={
          action === 'assign'
            ? t("အသုံးပြုသူကို ဌာနသို့ တာဝန်ပေးရန်")
            : t("ဌာန တာဝန်ခွဲဝေမှု လွှဲပြောင်းရန်")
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
              disabled={
                busy || !form.userId || !form.departmentId || !form.reason.trim()
              }
            >
              {busy ? <span className="spinner" aria-hidden="true" /> : null}
              {action === 'assign' ? t("တာဝန်ပေးရန်") : t("လွှဲပြောင်းရန်")}
            </button>
          </>
        }
      >
        <ErrorNotice error={actionError} />
        <div className="form-grid">
          <UserPicker
            id="dept-action-user"
            value={form.userId}
            onChange={(value) => setForm((current) => ({ ...current, userId: value }))}
            users={users}
            required
          />
          <DepartmentPicker
            id="dept-action-department"
            value={form.departmentId}
            onChange={(value) =>
              setForm((current) => ({ ...current, departmentId: value }))
            }
            departments={departments}
            label={action === 'transfer' ? t("ပစ်မှတ်ဌာန") : t("ဌာန")}
            required
            hint={action === 'transfer' ? t("လက်ရှိဌာနနှင့် ကွဲပြားရမည်။") : undefined}
          />
          <Field label={t("အကြောင်းပြချက်")} htmlFor="dept-action-reason" required>
            <textarea
              id="dept-action-reason"
              value={form.reason}
              maxLength={500}
              onChange={(event) =>
                setForm((current) => ({ ...current, reason: event.target.value }))
              }
            />
          </Field>
        </div>
      </Modal>

      <ConfirmDialog
        open={action === 'end'}
        title={t("ဌာန တာဝန်ခွဲဝေမှု ဆုံးသပ်ရန်")}
        message={
          <>
            <p>
              {target ? userLabel(target.user) : t("ဤတာဝန်ခွဲဝေမှု")} {t("အတွက် တာဝန်ဆုံးသပ်ရန် အကြောင်းပြချက် လိုအပ်ပါသည်။ ထိုဌာနတွင် အသက်ဝင်သော ဌာနခွဲ တာဝန်ခွဲဝေမှု ရှိနေသေးပါက ဆာဗာမှ တားဆီးပါသည်။")}</p>
            <Field label={t("အကြောင်းပြချက်")} htmlFor="dept-end-reason" required>
              <textarea
                id="dept-end-reason"
                value={form.reason}
                maxLength={500}
                onChange={(event) =>
                  setForm((current) => ({ ...current, reason: event.target.value }))
                }
              />
            </Field>
            <ErrorNotice error={actionError} />
          </>
        }
        confirmLabel={t("တာဝန်ဆုံးသပ်ရန်")}
        destructive
        busy={busy}
        onConfirm={submitAction}
        onClose={() => setAction(null)}
      />

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={t("ဌာန တာဝန်ခွဲဝေမှု အသေးစိတ်")}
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
                  value: <AssignmentSourceBadge source={detail.assignment_source} />,
                },
                { label: t("တာဝန်ပေးသူ"), value: userLabel(detail.assigner) },
                {
                  label: t("လုံခြုံသော တာဝန်ပေးသူ အချက်အလက်"),
                  value: userSubLabel(detail.assigner),
                },
                { label: t("ပြောင်းလဲရန် အကြောင်းပြချက်"), value: detail.change_reason },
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
