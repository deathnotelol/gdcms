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
import { DateRangeFilter } from '../../components/organization/DateRangeFilter';
import {
  HistoryPagingFields,
  HistoryToolbar,
} from '../../components/organization/HistoryToolbar';
import {
  QuickSearchField,
  directoryUserLabel,
  filterChip,
  matchesQuickSearch,
} from '../../components/organization/ProgressiveFilters';
import {
  ConfirmDialog,
  DataTable,
  ErrorNotice,
  Field,
  Modal,
  Pagination,
  RowActions,
  TableSkeleton,
  type ActionItem,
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

  const [search, setSearch] = useState('');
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

  const visibleData = search.trim()
    ? data.filter((row) =>
        matchesQuickSearch(
          [
            userLabel(row.user),
            userSubLabel(row.user),
            departmentLabel(row.department, row.department_id),
            row.change_reason,
            userLabel(row.assigner),
            row.assignment_source,
            row.start_date,
            row.end_date,
          ],
          search,
        ),
      )
    : data;

  const selectedUser = users.find((user) => String(user.id) === userId);
  const selectedDepartment = departments.find(
    (department) => String(department.id) === departmentId,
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
      {isAdmin ? (
        <div className="org-panel-actions">
          <button
            type="button"
            className="button button-primary"
            onClick={() => openAction('assign')}
          >
            {t("ဌာန တာဝန်ပေးရန်")}
          </button>
        </div>
      ) : null}

      <ScopeNote variant="workspace">
        {t("နယ်နိမိတ်အတွင်း ဖတ်ရှုမှုသည် သင့်ဌာနနှင့် အခန်းကဏ္ဍပေါ် မူတည်ပါသည်။ ဝန်ထမ်းများသည် မိမိတို့၏ မှတ်တမ်းကိုသာ မြင်နိုင်ပါသည်။ အပြောင်းအလဲအားလုံးကို စီမံအုပ်ချုပ်သူများသာ ဆောင်ရွက်နိုင်ပြီး စာရင်းစစ် မှတ်တမ်းတင်ထားပါသည်။")}</ScopeNote>

      <HistoryToolbar
        search={
          <QuickSearchField
            id="dept-assignment-search"
            value={search}
            onChange={(value) => setSearch(value)}
          />
        }
        quickFilters={
          <DepartmentPicker
            id="dept-assignment-department"
            label={t("ဌာန")}
            value={departmentId}
            onChange={(value) => {
              setPage(1);
              setDepartmentId(value);
            }}
            departments={departments}
            placeholder={t("ဌာနအားလုံး")}
            disabled={mine}
          />
        }
        advancedFilters={
          <>
            <DateRangeFilter
              idPrefix="history-range"
              fromDate={fromDate}
              toDate={toDate}
              onChange={(range) => {
                setPage(1);
                setFromDate(range.fromDate);
                setToDate(range.toDate);
              }}
              onReset={() => {
                setPage(1);
                setFromDate('');
                setToDate('');
              }}
            />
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
            <HistoryPagingFields
              page={page}
              limit={limit}
              onPageChange={setPage}
              onLimitChange={setLimit}
            />
          </>
        }
        activeFilters={[
          filterChip('search', t("ရှာဖွေရန်"), search, () => setSearch('')),
          filterChip(
            'mine',
            t("ကျွန်ုပ်၏ မှတ်တမ်း"),
            mine ? t("ဟုတ်ပါသည်") : '',
            () => {
              setPage(1);
              setMine(false);
            },
          ),
          filterChip(
            'dates',
            t("ရက်စွဲများ"),
            [fromDate, toDate].filter(Boolean).join(' – '),
            () => {
              setPage(1);
              setFromDate('');
              setToDate('');
            },
          ),
          mine
            ? null
            : filterChip(
                'user',
                t("ဆိုင်ရာ အသုံးပြုသူ"),
                directoryUserLabel(selectedUser, userId),
                () => {
                  setPage(1);
                  setUserId('');
                },
              ),
          mine
            ? null
            : filterChip(
                'department',
                t("ဌာန"),
                selectedDepartment
                  ? departmentLabel(selectedDepartment, null)
                  : departmentId,
                () => {
                  setPage(1);
                  setDepartmentId('');
                },
              ),
        ]}
        onClearAll={() => {
          setPage(1);
          setLimit(20);
          setSearch('');
          setMine(false);
          setFromDate('');
          setToDate('');
          setUserId('');
          setDepartmentId('');
        }}
        onResetAdvanced={() => {
          setPage(1);
          setLimit(20);
          setFromDate('');
          setToDate('');
          setUserId('');
        }}
        mine={mine}
        onMineChange={(next) => {
          setPage(1);
          setMine(next);
        }}
      />

      <ErrorNotice error={error} onRetry={reload} variant="workspace" />

      <PageSection
        variant="workspace"
        title={t("တာဝန်ခွဲဝေမှု မှတ်တမ်း")}
        subtitle={t("စတင်ရက်များကို UTC ဖြင့် စစ်ထုတ်ပြီး Asia/Yangon (MMT) ဖြင့် ပြသပါသည်။")}
      >
        {loading ? (
          <TableSkeleton rows={5} columns={5} variant="workspace" />
        ) : (
          <>
            <DataTable
              variant="workspace"
              rowKey={(row) => row.id}
              data={visibleData}
              columns={[
                {
                  key: 'user',
                  header: t("အသုံးပြုသူ"),
                  dataLabel: t("အသုံးပြုသူ"),
                  width: '20%',
                  render: (row) => (
                    <div className="cell-stack">
                      <strong>{userLabel(row.user)}</strong>
                      <span className="cell-muted">{userSubLabel(row.user)}</span>
                    </div>
                  ),
                },
                {
                  key: 'assignment',
                  header: t("ဌာနနှင့် အခြေအနေ"),
                  dataLabel: t("ဌာနနှင့် အခြေအနေ"),
                  width: '27%',
                  render: (row) => (
                    <div className="cell-stack">
                      <strong>{departmentLabel(row.department, row.department_id)}</strong>
                      <div className="cell-badges">
                        <ActiveBadge active={row.is_active} />
                        <AssignmentSourceBadge source={row.assignment_source} />
                      </div>
                    </div>
                  ),
                },
                {
                  key: 'dates',
                  header: t("စတင် / ဆုံး (MMT)"),
                  dataLabel: t("စတင် / ဆုံး (MMT)"),
                  width: '19%',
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
                  key: 'details',
                  header: t("အကြောင်းပြချက် / တာဝန်ပေးသူ"),
                  dataLabel: t("အကြောင်းပြချက် / တာဝန်ပေးသူ"),
                  width: '24%',
                  title: (row) => row.change_reason || undefined,
                  render: (row) => (
                    <div className="cell-stack">
                      <span className="cell-clamp">{row.change_reason}</span>
                      <span className="cell-muted">
                        {t("တာဝန်ပေးသူ")}: {userLabel(row.assigner)}
                      </span>
                    </div>
                  ),
                },
                {
                  key: 'actions',
                  header: t("လုပ်ဆောင်ချက်များ"),
                  dataLabel: '',
                  align: 'right',
                  width: '10%',
                  render: (row) => {
                    const actions: ActionItem[] = [
                      {
                        label: t("ကြည့်ရှုရန်"),
                        icon: 'eye',
                        tone: 'view',
                        onClick: () => openDetail(row),
                        disabled: detailLoading,
                      },
                    ];
                    if (isAdmin && row.is_active) {
                      actions.push(
                        {
                          label: t("လွှဲပြောင်းရန်"),
                          tone: 'warning',
                          onClick: () => openAction('transfer', row),
                        },
                        {
                          label: t("ဆုံးသပ်ရန်"),
                          tone: 'danger',
                          onClick: () => openAction('end', row),
                        },
                      );
                    }
                    return <RowActions items={actions} visibleCount={1} />;
                  },
                },
              ]}
              emptyTitle={t("ဌာန တာဝန်ခွဲဝေမှု မရှိပါ")}
              emptyDescription={t("စစ်ထုတ်မှုများ ညှိပါ သို့မဟုတ် စီမံအုပ်ချုပ်ရေး တာဝန်ခွဲဝေမှု အသစ် မှတ်တမ်းတင်ပါ။")}
            />
            <Pagination
              pagination={pagination}
              onPageChange={setPage}
              disabled={loading}
              variant="workspace"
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
