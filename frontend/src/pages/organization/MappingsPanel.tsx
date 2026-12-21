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

  const [search, setSearch] = useState('');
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

  const eligibleMappingUsers = users.filter(
    (user) => user.isActive && user.roleCode === 'assistant_secretary',
  );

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

  const visibleData = search.trim()
    ? data.filter((row) =>
        matchesQuickSearch(
          [
            userLabel(row.user),
            userSubLabel(row.user),
            departmentLabel(row.department, row.department_id),
            row.change_reason,
            row.notes,
            row.mapping_source,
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
      {isAdmin ? (
        <div className="org-panel-actions">
          <button
            type="button"
            className="button button-primary"
            onClick={() => openAction('create')}
          >
            {t("လက်ထောက်အတွင်းရေးမှူး သတ်မှတ်ရန်")}
          </button>
        </div>
      ) : null}

      <ScopeNote variant="workspace">
        {t("လက်ထောက်အတွင်းရေးမှူး 1 ဦးနှင့် ဌာန 1 ဌာနအတွက် အသက်ဝင်သော သတ်မှတ်မှု 1 ခုသာ ခွင့်ပြုပါသည်။ ပစ်မှတ်အသုံးပြုသူသည် လက်ထောက်အတွင်းရေးမှူး အခန်းကဏ္ဍ ရှိရမည်ဖြစ်ပြီး ကွဲလွဲသော တာဝန်ခွဲဝေမှု မှတ်တမ်းများကို ဆာဗာမှ ငြင်းပယ်ပါသည်။")}</ScopeNote>

      <HistoryToolbar
        search={
          <QuickSearchField
            id="mapping-search"
            value={search}
            onChange={(value) => setSearch(value)}
          />
        }
        quickFilters={
          <DepartmentPicker
            id="mapping-department"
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
        title={t("သတ်မှတ်မှု မှတ်တမ်း")}
        subtitle={t("ရင်းမြစ်တန်ဖိုးများဖြင့် ကနဦး သတ်မှတ်မှု၊ အတည်ပြုထားသော တောင်းဆိုမှုနှင့် စီမံအုပ်ချုပ်ရေး ပြင်ဆင်ချက်တို့ကို ခွဲခြားပြသပါသည်။")}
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
                  header: t("လက်ထောက်အတွင်းရေးမှူး"),
                  dataLabel: t("လက်ထောက်အတွင်းရေးမှူး"),
                  width: '21%',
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
                  dataLabel: t("ဌာန"),
                  width: '18%',
                  render: (row) => departmentLabel(row.department, row.department_id),
                },
                {
                  key: 'status',
                  header: t("အခြေအနေ"),
                  dataLabel: t("အခြေအနေ"),
                  width: '23%',
                  render: (row) => (
                    <div className="cell-badges">
                      <ActiveBadge active={row.is_active} />
                      <AssignmentSourceBadge source={row.mapping_source} />
                    </div>
                  ),
                },
                {
                  key: 'details',
                  header: t("ရက်စွဲနှင့် မှတ်ချက်"),
                  dataLabel: t("ရက်စွဲနှင့် မှတ်ချက်"),
                  width: '28%',
                  title: (row) => [row.change_reason, row.notes].filter(Boolean).join(' · ') || undefined,
                  render: (row) => (
                    <div className="cell-stack">
                      <span>{formatUtcDate(row.start_date)}</span>
                      <span className="cell-muted">
                        {row.end_date ? formatUtcDate(row.end_date) : t("ဆုံးရက် မရှိပါ")}
                      </span>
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
                          label: t("ပြန်လည်သတ်မှတ်ရန်"),
                          tone: 'primary',
                          onClick: () => openAction('reassign', row),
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
              emptyTitle={t("သတ်မှတ်မှု မတွေ့ပါ")}
              emptyDescription={t("စစ်ထုတ်မှုများ ညှိပါ သို့မဟုတ် ကနဦး သတ်မှတ်မှု ပြုလုပ်ပါ။")}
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
            users={eligibleMappingUsers}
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
