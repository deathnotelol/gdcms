import { t } from '../../lib/i18n';
import { useCallback, useState } from 'react';

import {
  ActiveBadge,
  AssignmentSourceBadge,
  BooleanBadge,
} from '../../components/organization/DomainBadges';
import {
  DetailGrid,
  PageSection,
  ReadOnlyNotice,
  ScopeNote,
  SectionPicker,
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
  sectionLabel,
  userLabel,
  userSubLabel,
} from '../../lib/organization';
import { userSectionAssignmentsApi } from '../../services/organizationApi';
import type { QueryParams } from '../../types/api';
import type {
  AssignmentScopeQuery,
  HistoryQuery,
  UserSectionAssignment,
} from '../../types/organization';

export function SectionAssignmentsPanel({
  directory,
}: {
  directory: OrganizationDirectory;
}) {
  const { sections, departments, users } = directory;
  const { hasRole } = useAuth();
  const isAdmin = hasRole('system_administrator');
  const { busy, error: actionError, run, clearError } = useAction();

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [userId, setUserId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [mine, setMine] = useState(false);
  const [detail, setDetail] = useState<UserSectionAssignment | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [initialOpen, setInitialOpen] = useState(false);
  const [ending, setEnding] = useState<UserSectionAssignment | null>(null);
  const [form, setForm] = useState({
    userId: '',
    sectionId: '',
    responsible: false,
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
          section_id: sectionId ? Number(sectionId) : undefined,
          department_id: departmentId ? Number(departmentId) : undefined,
        }),
  };

  const fetcher = useCallback(
    (apiQuery: QueryParams, signal: AbortSignal) =>
      mine
        ? userSectionAssignmentsApi.mine(apiQuery as HistoryQuery, signal)
        : userSectionAssignmentsApi.list(apiQuery as AssignmentScopeQuery, signal),
    [mine],
  );

  const { data, pagination, loading, error, reload } = usePaginatedList(
    fetcher,
    query,
  );

  async function openDetail(row: UserSectionAssignment): Promise<void> {
    setDetailLoading(true);
    const result = await run(
      () =>
        mine
          ? userSectionAssignmentsApi.mineById(row.id)
          : userSectionAssignmentsApi.get(row.id, query as AssignmentScopeQuery),
      undefined,
    );
    setDetailLoading(false);
    if (result) {
      setDetail(result);
    }
  }

  function openInitial(): void {
    clearError();
    setForm({ userId: '', sectionId: '', responsible: false, reason: '' });
    setInitialOpen(true);
  }

  function openEnd(row: UserSectionAssignment): void {
    clearError();
    setEnding(row);
    setForm((current) => ({ ...current, reason: '' }));
  }

  async function submitInitial(): Promise<void> {
    if (!form.userId || !form.sectionId || !form.reason.trim()) {
      return;
    }
    const result = await run(
      () =>
        userSectionAssignmentsApi.initialSetup({
          user_id: Number(form.userId),
          section_id: Number(form.sectionId),
          is_responsible_officer: form.responsible,
          reason: form.reason.trim(),
        }),
      { title: t("ဌာနခွဲ ကနဦး တာဝန်ခွဲဝေမှု မှတ်တမ်းတင်ပြီး") },
    );
    if (result) {
      setInitialOpen(false);
      reload();
    }
  }

  async function submitEnd(): Promise<void> {
    if (!ending || !form.reason.trim()) {
      return;
    }
    const result = await run(
      () =>
        userSectionAssignmentsApi.deactivate(ending.id, {
          reason: form.reason.trim(),
        }),
      { title: t("ဌာနခွဲ တာဝန်ခွဲဝေမှု အသက်မဝင်ဖြစ်ပြီး") },
    );
    if (result) {
      setEnding(null);
      reload();
    }
  }

  return (
    <>
      <PageHeader
        eyebrow={t("ဖွဲ့စည်းပုံ အဆင့် 2")}
        title={t("ဌာနခွဲ တာဝန်ခွဲဝေမှုများ")}
        description={t("ကနဦး ဝန်ထမ်းခွဲဝေမှု၊ တာဝန်ခံအရာရှိ မြင်ကွင်းနှင့် ပြည့်စုံသော တာဝန်ခွဲဝေမှု မှတ်တမ်း။")}
        actions={
          isAdmin ? (
            <button type="button" className="button button-primary" onClick={openInitial}>
              {t("ကနဦး တာဝန်ခွဲဝေမှု")}</button>
          ) : undefined
        }
      />

      <ScopeNote>
        {t("ဌာနခွဲ လွှဲပြောင်းမှုများကို တိုက်ရိုက် API ခေါ်ဆိုမှုမဟုတ်ဘဲ တာဝန်ခွဲဝေမှု တောင်းဆိုမှုများမှတစ်ဆင့် ဆောင်ရွက်ပါသည်။ ဌာနခွဲ အသက်ဝင်နေချိန်တွင် နောက်ဆုံး အသက်ဝင်ဝန်ထမ်း သို့မဟုတ် တာဝန်ခံအရာရှိကို အသက်မဝင်စေခြင်းကို ဆာဗာမှ တားဆီးပါသည်။")}</ScopeNote>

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
          id="section-assignment-user"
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
        <Field label={t("ဌာနခွဲ")} htmlFor="section-assignment-section">
          <select
            id="section-assignment-section"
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
        <Field label={t("ဌာန")} htmlFor="section-assignment-department">
          <select
            id="section-assignment-department"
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
        title={t("ဌာနခွဲ တာဝန်ခွဲဝေမှု မှတ်တမ်း")}
        subtitle={t("လုံခြုံသော အသုံးပြုသူနှင့် တာဝန်ပေးသူ အချက်အလက်များသာ ပါဝင်ပါသည်။ ရက်စွဲများကို Asia/Yangon (MMT) ဖြင့် ပြသပါသည်။")}
      >
        {loading ? (
          <TableSkeleton rows={6} columns={7} />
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
                  key: 'section',
                  header: t("ဌာနခွဲ / ဌာန"),
                  render: (row) => (
                    <div className="cell-stack">
                      <strong>{sectionLabel(row.section, row.section_id)}</strong>
                      <span className="cell-muted">
                        {row.section?.department
                          ? `${row.section.department.code} — ${row.section.department.name}`
                          : t("ဌာန အချက်အလက် မရနိုင်ပါ")}
                      </span>
                    </div>
                  ),
                },
                {
                  key: 'responsible',
                  header: t("တာဝန်ခံ အရာရှိ"),
                  render: (row) => (
                    <BooleanBadge
                      value={row.is_responsible_officer}
                      trueLabel={t("ဟုတ်ပါသည်")}
                      falseLabel={t("မဟုတ်ပါ")}
                      variant="brand"
                    />
                  ),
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
                        <button
                          type="button"
                          className="button button-ghost button-small"
                          onClick={() => openEnd(row)}
                        >
                          {t("အသက်မဝင်စေရန်")}</button>
                      ) : null}
                    </div>
                  ),
                },
              ]}
              emptyTitle={t("ဌာနခွဲ တာဝန်ခွဲဝေမှု မရှိပါ")}
              emptyDescription={t("ကနဦး တာဝန်ခွဲဝေမှု မှတ်တမ်းတင်ပါ သို့မဟုတ် စစ်ထုတ်မှုများ ညှိပါ။")}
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
        open={initialOpen}
        onClose={() => setInitialOpen(false)}
        title={t("ဌာနခွဲ ကနဦး တာဝန်ခွဲဝေမှု")}
        footer={
          <>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setInitialOpen(false)}
              disabled={busy}
            >
              {t("ပယ်ဖျက်ရန်")}</button>
            <button
              type="button"
              className="button button-primary"
              onClick={submitInitial}
              disabled={busy || !form.userId || !form.sectionId || !form.reason.trim()}
            >
              {busy ? <span className="spinner" aria-hidden="true" /> : null}
              {t("တာဝန်ခွဲဝေမှု မှတ်တမ်းတင်ရန်")}</button>
          </>
        }
      >
        <ErrorNotice error={actionError} />
        <AlertBox>
          {t("လုပ်ငန်းလည်ပတ်နေသော ဌာနခွဲသို့ အရာရှိနှင့် ဝန်ထမ်းများကိုသာ တာဝန်ပေးနိုင်ပါသည်။ အသုံးပြုသူနှင့် ဌာနခွဲတို့သည် အမြဲတမ်း ဌာနတူညီရမည်။")}</AlertBox>
        <div className="form-grid">
          <UserPicker
            id="section-initial-user"
            value={form.userId}
            onChange={(value) => setForm((current) => ({ ...current, userId: value }))}
            users={users}
            required
          />
          <SectionPicker
            id="section-initial-section"
            value={form.sectionId}
            onChange={(value) =>
              setForm((current) => ({ ...current, sectionId: value }))
            }
            sections={sections}
            required
          />
          <div className="checkbox-row">
            <input
              id="section-initial-responsible"
              type="checkbox"
              checked={form.responsible}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  responsible: event.target.checked,
                }))
              }
            />
            <label htmlFor="section-initial-responsible">
              {t("တာဝန်ခံ အရာရှိအဖြစ် တာဝန်ပေးရန် (အရာရှိ အခန်းကဏ္ဍသာ)")}</label>
          </div>
          <Field label={t("အကြောင်းပြချက်")} htmlFor="section-initial-reason" required>
            <textarea
              id="section-initial-reason"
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
        open={Boolean(ending)}
        title={t("ဌာနခွဲ တာဝန်ခွဲဝေမှု အသက်မဝင်စေရန်")}
        message={
          <>
            <p>
              {t("အသက်ဝင်သော ဌာနခွဲအတွက် ဆာဗာမှ နောက်ဆုံး အသက်ဝင်ဝန်ထမ်းကို ထားရှိပေးပြီး ဖယ်ရှားမီ အစားထိုး တာဝန်ခံအရာရှိ လိုအပ်ပါသည်။")}</p>
            <Field label={t("အကြောင်းပြချက်")} htmlFor="section-end-reason" required>
              <textarea
                id="section-end-reason"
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
        confirmLabel={t("အသက်မဝင်စေရန်")}
        destructive
        busy={busy}
        onConfirm={submitEnd}
        onClose={() => setEnding(null)}
      />

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={t("ဌာနခွဲ တာဝန်ခွဲဝေမှု အသေးစိတ်")}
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
                  label: t("ဌာနခွဲ"),
                  value: sectionLabel(detail.section, detail.section_id),
                },
                {
                  label: t("ဌာန"),
                  value: detail.section?.department
                    ? `${detail.section.department.code} — ${detail.section.department.name}`
                    : t("ဌာန အချက်အလက် မရနိုင်ပါ"),
                },
                {
                  label: t("တာဝန်ခံ အရာရှိ"),
                  value: (
                    <BooleanBadge
                      value={detail.is_responsible_officer}
                      trueLabel={t("ဟုတ်ပါသည်")}
                      falseLabel={t("မဟုတ်ပါ")}
                    />
                  ),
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

function AlertBox({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: '1rem' }}>
      <ScopeNote>{children}</ScopeNote>
    </div>
  );
}
