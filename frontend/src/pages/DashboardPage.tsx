import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type DependencyList,
  type ReactNode,
} from 'react';
import { Link } from 'react-router-dom';

import {
  Alert,
  Badge,
  EmptyState,
  ErrorNotice,
  Icon,
  PageHeader,
  Skeleton,
  StatusBadge,
} from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { DashboardSystemInsights } from './DashboardSystemInsights';
import { apiRequest, getErrorMessage } from '../lib/api';
import {
  DISPLAY_TIME_ZONE,
  formatUtcDate,
  formatUtcDateTime,
} from '../lib/date';
import { t } from '../lib/i18n';
import {
  formatRoleLabel,
  getNavItem,
  getOrganizationWorkspace,
  type IconName,
  type NavItemId,
  type OrganizationWorkspaceId,
} from '../lib/navigation';
import {
  assistantSecretaryMappingsApi,
  assignmentRequestsApi,
  departmentsApi,
  sectionsApi,
  userDepartmentAssignmentsApi,
  userSectionAssignmentsApi,
} from '../services/organizationApi';
import { rolesApi, usersApi } from '../services/usersApi';
import type { PaginatedResponse } from '../types/api';
import type {
  AssistantSecretaryMapping,
  AssignmentRequest,
  AssignmentRequestStatus,
  RequestScopeQuery,
  Section,
  UserDepartmentAssignment,
  UserSectionAssignment,
} from '../types/organization';

/* -------------------------------------------------------------------------- */
/* Data loading — each widget degrades independently                          */
/* -------------------------------------------------------------------------- */

export interface ResourceState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export function useDashboardResource<T>(
  load: (signal: AbortSignal) => Promise<T>,
  deps: DependencyList,
): ResourceState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setError(null);

    load(controller.signal)
      .then((result) => {
        if (!active || controller.signal.aborted) {
          return;
        }
        setData(result);
        setLoading(false);
      })
      .catch((caught: unknown) => {
        if (!active || controller.signal.aborted) {
          return;
        }
        setData(null);
        setError(getErrorMessage(caught));
        setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
    // The loader is intentionally keyed by the explicit dependency list below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, reloadToken]);

  const reload = useCallback(() => {
    setReloadToken((value) => value + 1);
  }, []);

  return { data, loading, error, reload };
}

/* -------------------------------------------------------------------------- */
/* Date windows — Asia/Yangon calendar days, UTC day filters on the API       */
/* -------------------------------------------------------------------------- */

type RangeKey = '7d' | '30d' | '90d' | 'year';

interface DateWindow {
  from: string;
  to: string;
}

interface TimeBucket extends DateWindow {
  label: string;
}

function yangonToday(): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: DISPLAY_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const part = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((item) => item.type === type)?.value ?? 0);

  return {
    year: part('year'),
    month: part('month'),
    day: part('day'),
  };
}

function isoDate(year: number, month: number, day: number): string {
  return new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
}

function addDays(day: string, amount: number): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function buildWindow(key: RangeKey): DateWindow {
  const today = yangonToday();
  const to = isoDate(today.year, today.month, today.day);

  if (key === 'year') {
    return { from: isoDate(today.year, 1, 1), to };
  }

  const days = key === '7d' ? 7 : key === '30d' ? 30 : 90;
  return { from: addDays(to, -(days - 1)), to };
}

function rangeLabel(key: RangeKey): string {
  if (key === '7d') {
    return t('ပြီးခဲ့သော ၇ ရက်');
  }
  if (key === '30d') {
    return t('ပြီးခဲ့သော ၃၀ ရက်');
  }
  if (key === '90d') {
    return t('ပြီးခဲ့သော ၉၀ ရက်');
  }
  return t('ယခုနှစ်');
}

function bucketLabel(from: string, to: string): string {
  const start = formatUtcDate(`${from}T00:00:00.000Z`);
  return from === to ? start : `${start} – ${formatUtcDate(`${to}T00:00:00.000Z`)}`;
}

function buildBuckets(key: RangeKey, window: DateWindow): TimeBucket[] {
  if (key === '7d') {
    return Array.from({ length: 7 }, (_, index) => {
      const day = addDays(window.from, index);
      return { from: day, to: day, label: bucketLabel(day, day) };
    });
  }

  if (key === '30d' || key === '90d') {
    const step = key === '30d' ? 5 : 15;
    return Array.from({ length: 6 }, (_, index) => {
      const from = addDays(window.from, index * step);
      const to = addDays(from, step - 1);
      return { from, to, label: bucketLabel(from, to) };
    });
  }

  const year = Number(window.from.slice(0, 4));
  const endMonth = Number(window.to.slice(5, 7));
  const buckets: TimeBucket[] = [];

  for (let month = 1; month <= endMonth; month += 1) {
    const from = isoDate(year, month, 1);
    const to =
      month === 12
        ? isoDate(year, 12, 31)
        : addDays(isoDate(year, month + 1, 1), -1);
    const effectiveTo = to > window.to ? window.to : to;
    buckets.push({
      from,
      to: effectiveTo,
      label: formatUtcDate(`${from}T00:00:00.000Z`),
    });
  }

  return buckets;
}

/* -------------------------------------------------------------------------- */
/* API-derived snapshots                                                      */
/* -------------------------------------------------------------------------- */

interface RequestSnapshot {
  counts: Record<AssignmentRequestStatus, number>;
  recent: AssignmentRequest[];
}

const REQUEST_STATUSES: readonly AssignmentRequestStatus[] = [
  'pending',
  'approved',
  'rejected',
  'cancelled',
];

function requestStatusLabel(status: AssignmentRequestStatus): string {
  if (status === 'pending') {
    return t('ဆိုင်းငံ့');
  }
  if (status === 'approved') {
    return t('အတည်ပြုပြီး');
  }
  if (status === 'rejected') {
    return t('ငြင်းပယ်ထားသည်');
  }
  return t('ပယ်ဖျက်ထားသည်');
}

function requestTypeLabel(type: AssignmentRequest['request_type']): string {
  if (type === 'department_assignment') {
    return t('ဌာန တာဝန်ခွဲဝေမှု');
  }
  if (type === 'section_assignment') {
    return t('ဌာနခွဲ တာဝန်ခွဲဝေမှု');
  }
  return t('အတွင်းရေးမှူး သတ်မှတ်မှု');
}

function requestActionLabel(action: AssignmentRequest['action']): string {
  if (action === 'assign') {
    return t('သတ်မှတ်ရန်');
  }
  if (action === 'transfer') {
    return t('လွှဲပြောင်းရန်');
  }
  return t('ရုပ်သိမ်းရန်');
}

async function loadRequestSnapshot(
  window: DateWindow,
  signal: AbortSignal,
): Promise<RequestSnapshot> {
  const query = { from_date: window.from, to_date: window.to };
  const [pending, approved, rejected, cancelled, recent] = await Promise.all([
    assignmentRequestsApi.list(
      { ...query, status: 'pending', page: 1, limit: 1 },
      signal,
    ),
    assignmentRequestsApi.list(
      { ...query, status: 'approved', page: 1, limit: 1 },
      signal,
    ),
    assignmentRequestsApi.list(
      { ...query, status: 'rejected', page: 1, limit: 1 },
      signal,
    ),
    assignmentRequestsApi.list(
      { ...query, status: 'cancelled', page: 1, limit: 1 },
      signal,
    ),
    assignmentRequestsApi.list(
      { ...query, page: 1, limit: 5 },
      signal,
    ),
  ]);

  return {
    counts: {
      pending: pending.pagination.total,
      approved: approved.pagination.total,
      rejected: rejected.pagination.total,
      cancelled: cancelled.pagination.total,
    },
    recent: recent.data,
  };
}

interface TrendPoint extends TimeBucket {
  value: number | null;
}

async function loadTrend(
  buckets: TimeBucket[],
  signal: AbortSignal,
): Promise<TrendPoint[]> {
  return Promise.all(
    buckets.map(async (bucket) => {
      try {
        const response = await assignmentRequestsApi.list(
          {
            from_date: bucket.from,
            to_date: bucket.to,
            page: 1,
            limit: 1,
          },
          signal,
        );
        return { ...bucket, value: response.pagination.total };
      } catch {
        // A failed bucket remains explicitly unavailable; it is never zero.
        return { ...bucket, value: null };
      }
    }),
  );
}

/* -------------------------------------------------------------------------- */
/* Presentational building blocks                                             */
/* -------------------------------------------------------------------------- */

const CHART_COLORS = [
  '#1D4ED8',
  '#0891B2',
  '#7C3AED',
  '#16A34A',
  '#D97706',
  '#DB2777',
  '#0F2744',
  '#64748B',
];

interface KpiTileProps {
  icon: IconName;
  label: string;
  value: number | string | null;
  note?: string;
  tone?: 'blue' | 'green' | 'amber' | 'cyan' | 'purple' | 'slate';
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

function KpiTile({
  icon,
  label,
  value,
  note,
  tone = 'blue',
  loading = false,
  error = null,
  onRetry,
}: KpiTileProps) {
  return (
    <article
      className={`admin-kpi admin-kpi-${tone}`}
      aria-busy={loading}
      aria-label={label}
    >
      <span className="admin-kpi-icon" aria-hidden="true">
        <Icon name={icon} size={18} />
      </span>
      <div className="admin-kpi-body">
        <span className="admin-kpi-label">{label}</span>
        {loading ? (
          <Skeleton lines={1} className="admin-kpi-skeleton" />
        ) : error ? (
          <div className="admin-kpi-error">
            <strong>{t('မရနိုင်ပါ')}</strong>
            {onRetry ? (
              <button
                type="button"
                className="button button-small button-ghost"
                onClick={onRetry}
              >
                {t('ပြန်ကြိုးစားရန်')}
              </button>
            ) : null}
          </div>
        ) : (
          <strong>{value ?? '—'}</strong>
        )}
        {note ? <span className="admin-kpi-note">{note}</span> : null}
      </div>
    </article>
  );
}

function DashboardPanel({
  id,
  title,
  subtitle,
  action,
  className = '',
  children,
}: {
  id: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={`card admin-panel ${className}`.trim()}
      aria-labelledby={id}
    >
      <div className="card-header admin-panel-header">
        <div>
          <h2 className="card-title" id={id}>
            {title}
          </h2>
          {subtitle ? <p className="card-subtitle">{subtitle}</p> : null}
        </div>
        {action}
      </div>
      <div className="card-body">{children}</div>
    </section>
  );
}

function ResourceContent({
  loading,
  error,
  onRetry,
  empty,
  emptyTitle,
  emptyDescription,
  children,
}: {
  loading: boolean;
  error: string | null;
  onRetry?: () => void;
  empty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  children: ReactNode;
}) {
  if (loading) {
    return <Skeleton lines={4} />;
  }
  if (error) {
    return <ErrorNotice error={error} onRetry={onRetry} />;
  }
  if (empty) {
    return (
      <EmptyState
        variant="workspace"
        title={emptyTitle ?? t('အချက်အလက် မရှိသေးပါ')}
        description={emptyDescription ?? t("ပြသရန် မှတ်တမ်း မရှိသေးပါ။")}
      />
    );
  }
  return <>{children}</>;
}

interface ChartSegment {
  label: string;
  count: number;
  color: string;
}

function DonutChart({ segments }: { segments: ChartSegment[] }) {
  const total = segments.reduce((sum, segment) => sum + segment.count, 0);
  let cursor = 0;
  const stops = segments.map((segment) => {
    const start = cursor;
    cursor += (segment.count / total) * 100;
    return `${segment.color} ${start.toFixed(2)}% ${cursor.toFixed(2)}%`;
  });

  return (
    <div className="admin-donut-wrap">
      <div
        className="admin-donut"
        style={{ background: `conic-gradient(${stops.join(', ')})` }}
        role="img"
        aria-label={segments
          .map((segment) => `${segment.label}: ${segment.count}`)
          .join(', ')}
      >
        <div className="admin-donut-center">
          <strong>{total}</strong>
          <span>{t('စုစုပေါင်း')}</span>
        </div>
      </div>
      <ul className="admin-legend">
        {segments.map((segment) => (
          <li key={segment.label}>
            <span
              className="admin-legend-dot"
              style={{ background: segment.color }}
              aria-hidden="true"
            />
            <span className="admin-legend-label">{segment.label}</span>
            <strong>{segment.count}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface SectionRow {
  key: string;
  label: string;
  code: string | null;
  total: number;
  active: number;
}

function SectionBarChart({ rows }: { rows: SectionRow[] }) {
  const max = Math.max(1, ...rows.map((row) => row.total));

  return (
    <ul className="admin-bars">
      {rows.map((row) => {
        const activeWidth = (row.active / max) * 100;
        const inactiveWidth = ((row.total - row.active) / max) * 100;
        return (
          <li key={row.key}>
            <div className="admin-bar-head">
              <span>
                {row.label}
                {row.code ? <small> · {row.code}</small> : null}
              </span>
              <strong>{row.total}</strong>
            </div>
            <div
              className="admin-bar-track"
              role="img"
              aria-label={t('အသက်ဝင် {p0} · အသက်မဝင် {p1}', {
                p0: row.active,
                p1: row.total - row.active,
              })}
            >
              <span
                className="admin-bar-fill admin-bar-fill-active"
                style={{ width: `${activeWidth}%` }}
              />
              <span
                className="admin-bar-fill admin-bar-fill-inactive"
                style={{ width: `${inactiveWidth}%`, left: `${activeWidth}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function TrendChart({ points }: { points: TrendPoint[] }) {
  const max = Math.max(1, ...points.map((point) => point.value ?? 0));
  const available = points.filter((point) => point.value !== null);
  const total = available.reduce((sum, point) => sum + (point.value ?? 0), 0);
  const unavailable = points.length - available.length;
  const allZero = available.length > 0 && total === 0 && unavailable === 0;

  return (
    <div className="admin-trend">
      <div className="admin-trend-summary">
        <div className="admin-trend-total">
          <span>{t('ရွေးထားသော ကာလအတွင်း Assignment Requests')}</span>
          <strong>{total}</strong>
          <small>{t('အချိန်ကာလ {p0} ခုအနက် {p1} ခု ရရှိနိုင်ပါသည်', { p0: points.length, p1: available.length })}</small>
        </div>
        <div className="admin-trend-coverage">
          <span>{t('ဒေတာ ရရှိမှု')}</span>
          <strong>{available.length} / {points.length}</strong>
          <small>
            {unavailable > 0
              ? t('အချိန်ကာလ {p0} ခုအတွက် ဒေတာ မရနိုင်ပါ', { p0: unavailable })
              : t('အချိန်ကာလအားလုံး ရရှိနိုင်ပါသည်')}
          </small>
        </div>
      </div>
      {allZero ? (
        <div className="admin-trend-zero-state" role="status">
          <strong>{t('တောင်းဆိုမှု ၀ ခု')}</strong>
          <span>{t('ရွေးထားသော ကာလအတွင်း တောင်းဆိုမှု မရှိပါ။')}</span>
        </div>
      ) : null}
      <div className="admin-trend-chart-shell">
        <div className="admin-trend-axis" aria-hidden="true">
          <span>{max}</span>
          <span>{max > 1 ? Math.ceil(max / 2) : ''}</span>
          <span>0</span>
        </div>
        <div className="admin-trend-bars" role="group" aria-label={t('အချိန်ကာလအလိုက် Assignment Request အရေအတွက်')}>
          {points.map((point) => (
            <div className="admin-trend-col" key={`${point.from}-${point.to}`}>
              <div className="admin-trend-bar-area">
                <span className="admin-trend-value">
                  {point.value === null ? '—' : point.value}
                </span>
                <div className={`admin-trend-bar-wrap ${point.value === 0 ? 'is-zero' : ''}`}>
                  {point.value === null ? (
                    <span className="admin-trend-bar admin-trend-bar-unavailable" title={t('ဒေတာ မရနိုင်ပါ')} />
                  ) : point.value > 0 ? (
                    <span
                      className="admin-trend-bar"
                      style={{ height: `${Math.max(5, (point.value / max) * 100)}%` }}
                      title={`${point.value} ${t('တောင်းဆိုမှုများ')}`}
                    />
                  ) : null}
                </div>
              </div>
              <span className="admin-trend-label" title={point.label}>{point.label}</span>
            </div>
          ))}
        </div>
      </div>
      <ul className="admin-trend-mobile-list" aria-label={t('အချိန်ကာလအလိုက် Assignment Request အရေအတွက်')}>
        {points.map((point) => (
          <li key={`mobile-${point.from}-${point.to}`}>
            <span>{point.label}</span>
            <strong className={point.value === null ? 'is-unavailable' : ''}>
              {point.value === null ? t('မရနိုင်ပါ') : point.value}
            </strong>
          </li>
        ))}
      </ul>
      <div className="admin-trend-legend">
        <span>
          <i className="admin-trend-swatch admin-trend-swatch-actual" aria-hidden="true" />
          {t('Assignment Requests')}
        </span>
        <span>
          <i className="admin-trend-swatch admin-trend-swatch-unavailable" aria-hidden="true" />
          {t('ဒေတာ မရနိုင်သော ကာလ')}
        </span>
      </div>
    </div>
  );
}

function FutureCard({
  icon,
  title,
  label,
}: {
  icon: IconName;
  title: string;
  label: string;
}) {
  return (
    <article className="admin-future-card">
      <span className="admin-future-icon" aria-hidden="true">
        <Icon name={icon} size={17} />
      </span>
      <div className="admin-future-copy">
        <strong>{title}</strong>
        <span>{label}</span>
      </div>
    </article>
  );
}

/* -------------------------------------------------------------------------- */
/* Role-scoped dashboards                                                     */
/* -------------------------------------------------------------------------- */

type RequestListFetcher = (
  query: RequestScopeQuery,
  signal: AbortSignal,
) => Promise<PaginatedResponse<AssignmentRequest>>;

async function fetchRequestPage(
  fetcher: RequestListFetcher,
  query: RequestScopeQuery,
  signal: AbortSignal,
): Promise<PaginatedResponse<AssignmentRequest>> {
  try {
    return await fetcher(query, signal);
  } catch (caught) {
    if (signal.aborted) {
      throw caught;
    }
    // The status queries are sequential; one transient proxy failure should not
    // hide real data. Retry once, then surface the error honestly if it persists.
    await new Promise((resolve) => setTimeout(resolve, 120));
    if (signal.aborted) {
      throw caught;
    }
    return fetcher(query, signal);
  }
}

async function loadRoleRequestSnapshot(
  fetcher: RequestListFetcher,
  baseQuery: RequestScopeQuery,
  window: DateWindow,
  signal: AbortSignal,
): Promise<RequestSnapshot> {
  const query: RequestScopeQuery = {
    ...baseQuery,
    from_date: window.from,
    to_date: window.to,
  };
  // Let the independent section/assignment widgets settle before the status
  // queries; their simultaneous first requests can trip the local API proxy.
  await new Promise((resolve) => setTimeout(resolve, 120));
  const pending = await fetchRequestPage(
    fetcher,
    { ...query, status: 'pending', page: 1, limit: 1 },
    signal,
  );
  const approved = await fetchRequestPage(
    fetcher,
    { ...query, status: 'approved', page: 1, limit: 1 },
    signal,
  );
  const rejected = await fetchRequestPage(
    fetcher,
    { ...query, status: 'rejected', page: 1, limit: 1 },
    signal,
  );
  const cancelled = await fetchRequestPage(
    fetcher,
    { ...query, status: 'cancelled', page: 1, limit: 1 },
    signal,
  );
  const recent = await fetchRequestPage(
    fetcher,
    { ...query, page: 1, limit: 5 },
    signal,
  );

  return {
    counts: {
      pending: pending.pagination.total,
      approved: approved.pagination.total,
      rejected: rejected.pagination.total,
      cancelled: cancelled.pagination.total,
    },
    recent: recent.data,
  };
}

function requestSnapshotTotal(snapshot: RequestSnapshot | null): number | null {
  if (!snapshot) {
    return null;
  }
  return REQUEST_STATUSES.reduce(
    (sum, status) => sum + snapshot.counts[status],
    0,
  );
}

function requestSegments(snapshot: RequestSnapshot | null): ChartSegment[] {
  if (!snapshot || requestSnapshotTotal(snapshot) === 0) {
    return [];
  }
  return REQUEST_STATUSES.map((status, index) => ({
    label: requestStatusLabel(status),
    count: snapshot.counts[status],
    color: CHART_COLORS[index % CHART_COLORS.length],
  })).filter((segment) => segment.count > 0);
}

function countActive<T extends { is_active: boolean }>(items: T[]): number {
  return items.filter((item) => item.is_active).length;
}

function sectionStatusRows(sections: Section[]): SectionRow[] {
  const rows = new Map<
    number,
    { label: string; code: string | null; total: number; active: number }
  >();

  for (const section of sections) {
    const current = rows.get(section.department_id) ?? {
      label: section.department?.name ?? t('ဌာန မသတ်မှတ်ရ'),
      code: section.department?.code ?? null,
      total: 0,
      active: 0,
    };
    current.total += 1;
    if (section.is_active) {
      current.active += 1;
    }
    rows.set(section.department_id, current);
  }

  return [...rows.entries()]
    .map(([key, row]) => ({ key: String(key), ...row }))
    .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));
}

interface DashboardShortcut {
  id: string;
  label: string;
  path: string;
  icon: IconName;
  note?: string;
}

function DashboardShortcutsPanel({
  id,
  title,
  subtitle,
  items,
}: {
  id: string;
  title: string;
  subtitle: string;
  items: DashboardShortcut[];
}) {
  return (
    <DashboardPanel id={id} title={title} subtitle={subtitle}>
      <ul className="admin-shortcut-list">
        {items.map((item) => (
          <li key={item.id}>
            <Link to={item.path} className="admin-shortcut-link">
              <span aria-hidden="true">
                <Icon name={item.icon} size={17} />
              </span>
              <strong>{item.label}</strong>
              {item.note ? (
                <small className="admin-shortcut-note">{item.note}</small>
              ) : (
                <Icon name="chevron" size={15} />
              )}
            </Link>
          </li>
        ))}
      </ul>
    </DashboardPanel>
  );
}

interface DashboardPlaceholderCard {
  title: string;
  icon: IconName;
  planned?: boolean;
}

/** Shared honest placeholders — these cards never render numeric analytics. */
const ROLE_FUTURE_CARDS: readonly DashboardPlaceholderCard[] = [
  { title: 'Application Monitoring', icon: 'dashboard' },
  { title: 'Database Monitoring', icon: 'shield' },
  { title: 'Storage Monitoring', icon: 'documents' },
  { title: 'Backup Monitoring', icon: 'inbox' },
  { title: 'OCR Processing', icon: 'documents', planned: true },
  { title: 'AI Document Search', icon: 'search', planned: true },
  { title: 'AI Document Summarization', icon: 'eye', planned: true },
  { title: 'Advanced Reporting', icon: 'submissions', planned: true },
];

function DashboardPlaceholderPanel({
  id,
  title,
  subtitle,
}: {
  id: string;
  title: string;
  subtitle: string;
}) {
  return (
    <DashboardPanel id={id} className="admin-panel-full" title={title} subtitle={subtitle}>
      <div className="admin-role-stack">
        <Alert variant="warning" density="compact">
          {t('အမှုနှင့် စာရွက်စာတမ်း ခွဲခြမ်းစိတ်ဖြာမှု မရနိုင်ပါ')}
        </Alert>
        <div className="admin-future-grid">
          {ROLE_FUTURE_CARDS.map((card) => (
            <FutureCard
              key={card.title}
              icon={card.icon}
              title={t(card.title)}
              label={
                card.planned
                  ? t('စီမံထားသော လုပ်ဆောင်ချက်')
                  : t('လာမည့် လုပ်ဆောင်ချက်')
              }
            />
          ))}
        </div>
      </div>
    </DashboardPanel>
  );
}

function DashboardDateBar({
  id,
  rangeKey,
  onRangeChange,
  note,
}: {
  id: string;
  rangeKey: RangeKey;
  onRangeChange: (key: RangeKey) => void;
  note: string;
}) {
  return (
    <div className="admin-date-bar">
      <div className="admin-current-date">
        <span className="eyebrow">{t('လက်ရှိရက်စွဲ')}</span>
        <strong>{formatUtcDate(new Date())}</strong>
        <small>{note}</small>
      </div>
      <div className="field admin-range-field">
        <label htmlFor={id}>{t('ရက်စွဲ အတိုင်းအတာ')}</label>
        <select
          id={id}
          value={rangeKey}
          onChange={(event) => onRangeChange(event.target.value as RangeKey)}
        >
          <option value="7d">{t('ပြီးခဲ့သော ၇ ရက်')}</option>
          <option value="30d">{t('ပြီးခဲ့သော ၃၀ ရက်')}</option>
          <option value="90d">{t('ပြီးခဲ့သော ၉၀ ရက်')}</option>
          <option value="year">{t('ယခုနှစ်')}</option>
        </select>
      </div>
    </div>
  );
}

function RoleDashboardHeader({
  roleLabel,
  eyebrow,
  description,
  scopeBadge,
  dateNote,
  rangeKey,
  onRangeChange,
  rangeId,
}: {
  roleLabel: string;
  eyebrow: string;
  description: string;
  scopeBadge: string;
  dateNote: string;
  rangeKey: RangeKey;
  onRangeChange: (key: RangeKey) => void;
  rangeId: string;
}) {
  return (
    <div className="admin-dashboard-header">
      <PageHeader
        eyebrow={eyebrow}
        title={t('ပြန်လည်ကြိုဆိုပါသည်၊ {p0}', { p0: roleLabel })}
        description={description}
        actions={
          <div className="admin-header-badges">
            <Badge variant="success">{t('API အချက်အလက် အမှန်')}</Badge>
            <Badge variant="warning">{scopeBadge}</Badge>
          </div>
        }
      />
      <DashboardDateBar
        id={rangeId}
        rangeKey={rangeKey}
        onRangeChange={onRangeChange}
        note={dateNote}
      />
    </div>
  );
}

function RoleDataPolicy({ children }: { children: ReactNode }) {
  return (
    <Alert variant="info" density="compact" title={t('အချက်အလက် မူဝါဒ')}>
      {children}
    </Alert>
  );
}

function RequestSummaryPanel({
  id,
  title,
  subtitle,
  resource,
  scopeNote,
  className,
}: {
  id: string;
  title: string;
  subtitle: string;
  resource: ResourceState<RequestSnapshot>;
  scopeNote?: string;
  className?: string;
}) {
  const counts = resource.data?.counts;
  const recent = resource.data?.recent ?? [];
  const segments = requestSegments(resource.data);

  return (
    <DashboardPanel
      id={id}
      className={className}
      title={title}
      subtitle={subtitle}
      action={<Badge variant="success">{t('API အချက်အလက် အမှန်')}</Badge>}
    >
      <ResourceContent
        loading={resource.loading}
        error={resource.error}
        onRetry={resource.reload}
        empty={recent.length === 0}
        emptyTitle={t('တောင်းဆိုမှု မရှိသေးပါ')}
        emptyDescription={t('ရွေးထားသော ရက်စွဲ အတိုင်းအတာတွင် တောင်းဆိုမှု မရှိပါ။')}
      >
        <div className="admin-role-stack">
          {scopeNote ? (
            <Alert variant="info" density="compact">
              {scopeNote}
            </Alert>
          ) : null}
          <div className="admin-request-stats">
            {REQUEST_STATUSES.map((status) => (
              <div key={status} className="admin-request-stat">
                <span>{requestStatusLabel(status)}</span>
                <strong>{counts?.[status] ?? '—'}</strong>
              </div>
            ))}
          </div>
          {segments.length > 0 ? <DonutChart segments={segments} /> : null}
          <ul className="admin-request-list">
            {recent.map((request) => (
              <li key={request.id}>
                <div className="admin-request-row">
                  <strong>
                    {t('တောင်းဆိုမှု အမှတ် {p0}', { p0: request.id })}
                  </strong>
                  <StatusBadge status={request.status} />
                </div>
                <span className="admin-request-meta">
                  {requestTypeLabel(request.request_type)} ·{' '}
                  {requestActionLabel(request.action)} ·{' '}
                  {request.user?.fullName ??
                    request.external_officer_full_name ??
                    t('အသုံးပြုသူ မသတ်မှတ်ရ')}
                </span>
                <span className="admin-request-meta">
                  {formatUtcDateTime(request.requested_at)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </ResourceContent>
    </DashboardPanel>
  );
}

type ScopedAssignment =
  | UserSectionAssignment
  | UserDepartmentAssignment
  | AssistantSecretaryMapping;

function assignmentTitle(
  item: ScopedAssignment,
  kind: 'section' | 'department' | 'mapping',
): string {
  if (kind === 'section') {
    return (item as UserSectionAssignment).section?.name ?? t('ဌာနခွဲ မရနိုင်ပါ');
  }
  if (kind === 'mapping') {
    return (
      (item as AssistantSecretaryMapping).department?.name ??
      t('ဌာန မရနိုင်ပါ')
    );
  }
  return (
    (item as UserDepartmentAssignment).department?.name ?? t('ဌာန မရနိုင်ပါ')
  );
}

function assignmentMeta(
  item: ScopedAssignment,
  kind: 'section' | 'department' | 'mapping',
): string {
  const source =
    kind === 'mapping'
      ? (item as AssistantSecretaryMapping).mapping_source
      : (item as UserSectionAssignment | UserDepartmentAssignment)
          .assignment_source;
  const end = item.end_date ? formatUtcDate(item.end_date) : t('ဆက်လက်အသက်ဝင်');
  const responsible =
    kind === 'section' &&
    (item as UserSectionAssignment).is_responsible_officer
      ? ` · ${t('တာဝန်ခံ အရာရှိ')}`
      : '';
  return `${formatUtcDate(item.start_date)} – ${end} · ${t(source)}${responsible}`;
}

function ScopedAssignmentPanel({
  id,
  title,
  subtitle,
  kind,
  loading,
  error,
  onRetry,
  items,
  emptyTitle,
  emptyDescription,
}: {
  id: string;
  title: string;
  subtitle: string;
  kind: 'section' | 'department' | 'mapping';
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  items: ScopedAssignment[] | null;
  emptyTitle: string;
  emptyDescription: string;
}) {
  return (
    <DashboardPanel id={id} title={title} subtitle={subtitle}>
      <ResourceContent
        loading={loading}
        error={error}
        onRetry={onRetry}
        empty={!items || items.length === 0}
        emptyTitle={emptyTitle}
        emptyDescription={emptyDescription}
      >
        <ul className="admin-request-list">
          {(items ?? []).map((item) => (
            <li key={item.id}>
              <div className="admin-request-row">
                <strong>{assignmentTitle(item, kind)}</strong>
                <StatusBadge status={item.is_active} />
              </div>
              <span className="admin-request-meta">
                {assignmentMeta(item, kind)}
              </span>
            </li>
          ))}
        </ul>
      </ResourceContent>
    </DashboardPanel>
  );
}

function navShortcut(
  id: NavItemId,
  icon: IconName,
  note?: string,
): DashboardShortcut {
  const item = getNavItem(id);
  return { id, label: item.label, path: item.path, icon, note };
}

function workspaceShortcut(
  id: OrganizationWorkspaceId,
  icon: IconName,
  note?: string,
): DashboardShortcut {
  const item = getOrganizationWorkspace(id);
  return { id, label: item.label, path: item.path, icon, note };
}

function ExecutiveOfficerDashboard() {
  const { session } = useAuth();
  const [rangeKey, setRangeKey] = useState<RangeKey>('30d');
  const window = useMemo(() => buildWindow(rangeKey), [rangeKey]);
  const requestsResource = useDashboardResource(
    (signal) =>
      loadRoleRequestSnapshot(assignmentRequestsApi.mine, {}, window, signal),
    [window.from, window.to],
  );

  const snapshot = requestsResource.data;
  const total = requestSnapshotTotal(snapshot);
  const shortcuts: DashboardShortcut[] = [
    navShortcut('cases', 'cases'),
    navShortcut('documents', 'documents'),
    navShortcut('archive', 'documents'),
    {
      id: 'profile',
      label: t('ကျွန်ုပ်၏ ပရိုဖိုင်'),
      path: '/profile',
      icon: 'users',
    },
    navShortcut('security', 'shield', t('စီမံထားသော လုပ်ဆောင်ချက်')),
  ];

  if (!session) {
    return null;
  }

  return (
    <div className="admin-dashboard">
      <RoleDashboardHeader
        roleLabel={formatRoleLabel(session.user.roleCode)}
        eyebrow={t('ဖတ်ရှုရုံသာ ကြီးကြပ်ရေး')}
        description={t(
          'ကြီးကြပ်ရေးအတွက် ဖတ်ရှုရုံသာ မြင်ကွင်း။ ဌာနအလိုက် အချက်အလက်များ မပြသပါ။',
        )}
        scopeBadge={t('ဌာန နယ်နိမိတ် မရှိပါ')}
        dateNote={t('ကျွန်ုပ်နှင့် ဆက်စပ်သော တောင်းဆိုမှုများအတွက် UTC ရက်စွဲ')}
        rangeId="executive-dashboard-range"
        rangeKey={rangeKey}
        onRangeChange={setRangeKey}
      />

      <RoleDataPolicy>
        {t(
          'ဤအကောင့်တွင် ဌာန နယ်နိမိတ် မရှိပါသဖြင့် ဌာနအလိုက် အချက်အလက်များကို မပြသပါ။ ကျွန်ုပ်နှင့် ဆက်စပ်သော တောင်းဆိုမှုများကိုသာ API မှ ရယူပါသည်။',
        )}
      </RoleDataPolicy>

      <section aria-labelledby="executive-real-kpis">
        <div className="admin-section-heading">
          <h2 id="executive-real-kpis">{t('ကျွန်ုပ်၏ တောင်းဆိုမှု အကျဉ်းချုပ်')}</h2>
          <Badge variant="success">{t('API အချက်အလက် အမှန်')}</Badge>
        </div>
        <div className="admin-kpi-grid">
          <KpiTile
            icon="inbox"
            label={t('ကျွန်ုပ်နှင့် ဆက်စပ်သော တောင်းဆိုမှုများ')}
            value={total}
            note={t('ရွေးထားသော ရက်စွဲ အတိုင်းအတာအတွင်း')}
            loading={requestsResource.loading}
            error={requestsResource.error}
            onRetry={requestsResource.reload}
          />
          <KpiTile
            icon="dashboard"
            label={t('ဆိုင်းငံ့ထားသော တာဝန်ခွဲဝေ တောင်းဆိုမှုများ')}
            value={snapshot?.counts.pending ?? null}
            tone="amber"
            loading={requestsResource.loading}
            error={requestsResource.error}
            onRetry={requestsResource.reload}
          />
          <KpiTile
            icon="shield"
            label={t('ဌာန အချက်အလက်')}
            value={t('မရနိုင်ပါ')}
            tone="slate"
            note={t('ဌာန နယ်နိမိတ် မရှိပါ')}
          />
          <KpiTile
            icon="cases"
            label={t('စုစုပေါင်း အမှု')}
            value={t('လာမည့် လုပ်ဆောင်ချက်')}
            tone="slate"
            note={t('ယုံကြည်စိတ်ချရသော စနစ်တကျ API မရနိုင်ပါ')}
          />
        </div>
      </section>

      <div className="admin-panel-grid">
        <DashboardPanel
          id="executive-readonly-scope"
          title={t('ဖတ်ရှုရုံသာ ကြီးကြပ်ရေး မြင်ကွင်း')}
          subtitle={t('မည်သည့် လုပ်ဆောင်ချက်ကိုမျှ ဤနေရာတွင် မပြုလုပ်ပါ။')}
        >
          <div className="admin-role-stack">
            <Alert variant="warning" density="compact">
              {t(
                'အမှုနှင့် စာရွက်စာတမ်း လုပ်ငန်းဆောင်ရွက်မှုများကို ဤအကောင့်မှ မပြုလုပ်နိုင်ပါ။',
              )}
            </Alert>
            <EmptyState
              variant="workspace"
              title={t('ဌာန အချက်အလက် မရနိုင်ပါ')}
              description={t(
                'ဤအကောင့်အတွက် ဌာန နယ်နိမိတ် မရှိပါ။ မှန်းဆထားသော ကိန်းဂဏန်းများ မပြသပါ။',
              )}
            />
          </div>
        </DashboardPanel>

        <RequestSummaryPanel
          id="executive-request-summary"
          title={t('ကျွန်ုပ်၏ တောင်းဆိုမှုများ')}
          subtitle={t('အတည်ပြုချက် မပါဝင်သော ဖတ်ရှုရုံသာ မြင်ကွင်း')}
          resource={requestsResource}
          scopeNote={t(
            'တောင်းဆိုမှုများကို အကြောင်းအရာ သို့မဟုတ် တောင်းဆိုသူအဖြစ် ကျွန်ုပ်နှင့် ဆက်စပ်မှုရှိပါကသာ ပြသပါသည်။',
          )}
        />
      </div>

      <DashboardShortcutsPanel
        id="executive-workspaces"
        title={t('မော်ဂျူး လင့်ခ်များ')}
        subtitle={t('ဤ Role အတွက် ခွင့်ပြုထားသော လမ်းကြောင်းများသာ ပါဝင်ပါသည်။')}
        items={shortcuts}
      />

      <DashboardPlaceholderPanel
        id="executive-future-capabilities"
        title={t('နောက်ထပ် ခွဲခြမ်းစိတ်ဖြာမှု')}
        subtitle={t('လုပ်ငန်းဆောင်ရွက်မှု ခွဲခြမ်းစိတ်ဖြာမှု — လာမည့် လုပ်ဆောင်ချက်')}
      />
    </div>
  );
}

function AssistantSecretaryDashboard() {
  const { session } = useAuth();
  const [rangeKey, setRangeKey] = useState<RangeKey>('30d');
  const window = useMemo(() => buildWindow(rangeKey), [rangeKey]);
  const departmentId = session?.user.departmentId ?? null;

  const mappingsResource = useDashboardResource(
    (signal) =>
      assistantSecretaryMappingsApi.mine({ page: 1, limit: 100 }, signal),
    [],
  );
  const sectionsResource = useDashboardResource(
    (signal) => sectionsApi.list(undefined, signal),
    [],
  );
  const requestsResource = useDashboardResource(
    (signal) =>
      departmentId
        ? loadRoleRequestSnapshot(
            assignmentRequestsApi.list,
            { department_id: departmentId },
            window,
            signal,
          )
        : loadRoleRequestSnapshot(assignmentRequestsApi.mine, {}, window, signal),
    [departmentId, window.from, window.to],
  );

  const mappings = mappingsResource.data?.data ?? [];
  const sections = sectionsResource.data ?? [];
  const snapshot = requestsResource.data;
  const rows = sectionStatusRows(sections);
  const activeMappings = countActive(mappings);
  const departmentName =
    mappings.find((mapping) => mapping.is_active)?.department?.name ??
    sections[0]?.department?.name ??
    t('ဌာန မသတ်မှတ်ရ');

  const shortcuts: DashboardShortcut[] = [
    navShortcut('organization', 'organization'),
    workspaceShortcut('departments-sections', 'organization'),
    workspaceShortcut('department-assignments', 'users'),
    workspaceShortcut('section-assignments', 'roles'),
    workspaceShortcut('assistant-secretary-mappings', 'shield'),
    workspaceShortcut('assignment-requests', 'inbox'),
    navShortcut('cases', 'cases'),
    navShortcut('documents', 'documents'),
    navShortcut('archive', 'documents'),
    {
      id: 'profile',
      label: t('ကျွန်ုပ်၏ ပရိုဖိုင်'),
      path: '/profile',
      icon: 'users',
    },
  ];

  if (!session) {
    return null;
  }

  return (
    <div className="admin-dashboard">
      <RoleDashboardHeader
        roleLabel={formatRoleLabel(session.user.roleCode)}
        eyebrow={t('ကိုယ်ပိုင် ဌာန နယ်နိမိတ်')}
        description={t(
          'သတ်မှတ်ထားသော ဌာနအတွင်း ဖွဲ့စည်းပုံနှင့် တောင်းဆိုမှုများကိုသာ ပြသပါသည်။',
        )}
        scopeBadge={departmentName}
        dateNote={`${DISPLAY_TIME_ZONE} · ${t('ကိုယ်ပိုင် ဌာန နယ်နိမိတ်')}`}
        rangeId="assistant-secretary-dashboard-range"
        rangeKey={rangeKey}
        onRangeChange={setRangeKey}
      />

      <RoleDataPolicy>
        {t(
          'ဌာနခွဲများကို လက်ရှိ သတ်မှတ်မှုအတိုင်း ဆာဗာမှ ကန့်သတ်ပါသည်။ တောင်းဆိုမှုများကို ကျွန်ုပ်၏ ဌာနအတွင်းသာ စစ်ထုတ်ပါသည်။ အတည်ပြုချက်များကို ဤနေရာတွင် မပြုလုပ်ပါ။',
        )}
      </RoleDataPolicy>

      <section aria-labelledby="assistant-secretary-real-kpis">
        <div className="admin-section-heading">
          <h2 id="assistant-secretary-real-kpis">{t('ကိုယ်ပိုင် ဌာန အကျဉ်းချုပ်')}</h2>
          <Badge variant="success">{t('API အချက်အလက် အမှန်')}</Badge>
        </div>
        <div className="admin-kpi-grid">
          <KpiTile
            icon="shield"
            label={t('နယ်နိမိတ်အတွင်း ဌာနခွဲများ')}
            value={sections.length}
            note={t('အသက်ဝင် {p0} · အသက်မဝင် {p1}', {
              p0: countActive(sections),
              p1: sections.length - countActive(sections),
            })}
            loading={sectionsResource.loading}
            error={sectionsResource.error}
            onRetry={sectionsResource.reload}
          />
          <KpiTile
            icon="users"
            label={t('အသက်ဝင် လက်ထောက်အတွင်းရေးမှူး သတ်မှတ်မှုများ')}
            value={activeMappings}
            tone="purple"
            note={t('ကျွန်ုပ်၏ မှတ်တမ်းများမှ')}
            loading={mappingsResource.loading}
            error={mappingsResource.error}
            onRetry={mappingsResource.reload}
          />
          <KpiTile
            icon="dashboard"
            label={t('ဆိုင်းငံ့ထားသော တာဝန်ခွဲဝေ တောင်းဆိုမှုများ')}
            value={snapshot?.counts.pending ?? null}
            tone="amber"
            loading={requestsResource.loading}
            error={requestsResource.error}
            onRetry={requestsResource.reload}
          />
          <KpiTile
            icon="inbox"
            label={t('ကျွန်ုပ်၏ ဌာန တောင်းဆိုမှုများ')}
            value={requestSnapshotTotal(snapshot)}
            tone="cyan"
            note={t('ရွေးထားသော ရက်စွဲ အတိုင်းအတာအတွင်း')}
            loading={requestsResource.loading}
            error={requestsResource.error}
            onRetry={requestsResource.reload}
          />
        </div>
      </section>

      <div className="admin-panel-grid">
        <DashboardPanel
          id="assistant-secretary-sections"
          title={t('နယ်နိမိတ်အတွင်း ဌာနခွဲများ')}
          subtitle={t('ဌာနအလိုက် အသက်ဝင်/အသက်မဝင် ဌာနခွဲများ (API အချက်အလက်)')}
        >
          <ResourceContent
            loading={sectionsResource.loading}
            error={sectionsResource.error}
            onRetry={sectionsResource.reload}
            empty={rows.length === 0}
            emptyTitle={t('ဌာနခွဲ မရှိသေးပါ')}
            emptyDescription={t('ဌာနခွဲ မှတ်တမ်း မရှိသေးပါ။')}
          >
            <SectionBarChart rows={rows} />
          </ResourceContent>
        </DashboardPanel>

        <ScopedAssignmentPanel
          id="assistant-secretary-mappings"
          title={t('လက်ထောက်အတွင်းရေးမှူး သတ်မှတ်မှု မှတ်တမ်း')}
          subtitle={t('ကျွန်ုပ်၏ မှတ်တမ်းများမှ နောက်ဆုံး {p0} ခု', { p0: 100 })}
          kind="mapping"
          loading={mappingsResource.loading}
          error={mappingsResource.error}
          onRetry={mappingsResource.reload}
          items={mappingsResource.data?.data ?? null}
          emptyTitle={t('သတ်မှတ်မှု မရှိသေးပါ')}
          emptyDescription={t('ကျွန်ုပ်အတွက် မှတ်တမ်း မရှိသေးပါ။')}
        />
      </div>

      <RequestSummaryPanel
        id="assistant-secretary-request-summary"
        className="admin-panel-full"
        title={t('ကျွန်ုပ်၏ ဌာန တောင်းဆိုမှုများ')}
        subtitle={t('စီမံခန့်ခွဲမှုအတွက် မြင်ကွင်းသာ ဖြစ်ပါသည်။ ဤနေရာမှ အတည်ပြုချက် မပြုလုပ်ပါ။')}
        resource={requestsResource}
        scopeNote={t(
          'ဆာဗာမှ ဌာန နယ်နိမိတ်ကို အတည်ပြုပါသည်။ ဤနေရာတွင် အတည်ပြုချက် မပြုလုပ်ပါ။',
        )}
      />

      <DashboardShortcutsPanel
        id="assistant-secretary-workspaces"
        title={t('မော်ဂျူး လင့်ခ်များ')}
        subtitle={t('ဤ Role အတွက် ခွင့်ပြုထားသော လမ်းကြောင်းများသာ ပါဝင်ပါသည်။')}
        items={shortcuts}
      />

      <DashboardPlaceholderPanel
        id="assistant-secretary-future-capabilities"
        title={t('နောက်ထပ် ခွဲခြမ်းစိတ်ဖြာမှု')}
        subtitle={t('လုပ်ငန်းဆောင်ရွက်မှု ခွဲခြမ်းစိတ်ဖြာမှု — လာမည့် လုပ်ဆောင်ချက်')}
      />
    </div>
  );
}

function OfficerDashboard() {
  const { session } = useAuth();
  const [rangeKey, setRangeKey] = useState<RangeKey>('30d');
  const window = useMemo(() => buildWindow(rangeKey), [rangeKey]);

  const sectionAssignmentsResource = useDashboardResource(
    (signal) =>
      userSectionAssignmentsApi.mine({ page: 1, limit: 100 }, signal),
    [],
  );
  const departmentAssignmentsResource = useDashboardResource(
    (signal) =>
      userDepartmentAssignmentsApi.mine({ page: 1, limit: 100 }, signal),
    [],
  );

  const sectionAssignments = sectionAssignmentsResource.data?.data ?? [];
  const activeSectionAssignments = sectionAssignments.filter(
    (assignment) => assignment.is_active,
  );
  const primarySectionId = activeSectionAssignments[0]?.section_id ?? null;
  const primarySectionName =
    activeSectionAssignments[0]?.section?.name ?? t('ဌာနခွဲ မရနိုင်ပါ');

  const requestsResource = useDashboardResource(
    (signal) =>
      primarySectionId
        ? loadRoleRequestSnapshot(
            assignmentRequestsApi.list,
            { section_id: primarySectionId },
            window,
            signal,
          )
        : loadRoleRequestSnapshot(assignmentRequestsApi.mine, {}, window, signal),
    [primarySectionId, window.from, window.to],
  );

  const snapshot = requestsResource.data;
  const shortcuts: DashboardShortcut[] = [
    navShortcut('organization', 'organization'),
    workspaceShortcut('section-assignments', 'roles'),
    workspaceShortcut('assignment-requests', 'inbox'),
    workspaceShortcut('department-assignments', 'users'),
    workspaceShortcut('assistant-secretary-mappings', 'shield'),
    navShortcut('cases', 'cases'),
    navShortcut('documents', 'documents'),
    navShortcut('archive', 'documents'),
    {
      id: 'profile',
      label: t('ကျွန်ုပ်၏ ပရိုဖိုင်'),
      path: '/profile',
      icon: 'users',
    },
  ];

  if (!session) {
    return null;
  }

  return (
    <div className="admin-dashboard">
      <RoleDashboardHeader
        roleLabel={formatRoleLabel(session.user.roleCode)}
        eyebrow={t('တာဝန်ပေးထားသော ဌာနခွဲ')}
        description={t(
          'တာဝန်ပေးထားသော ဌာနခွဲနှင့် ဆက်စပ်သော တောင်းဆိုမှုများကိုသာ ပြသပါသည်။',
        )}
        scopeBadge={primarySectionName}
        dateNote={`${DISPLAY_TIME_ZONE} · ${t('တာဝန်ပေးထားသော ဌာနခွဲ')}`}
        rangeId="officer-dashboard-range"
        rangeKey={rangeKey}
        onRangeChange={setRangeKey}
      />

      <RoleDataPolicy>
        {t(
          'ဆာဗာမှ ဌာန နယ်နိမိတ်ကို အတည်ပြုပါသည်။ တာဝန်ပေးထားသော ဌာနခွဲရှိပါက ထိုဌာနခွဲ၏ တောင်းဆိုမှုများကိုသာ စစ်ထုတ်ပါသည်။ မရှိပါက ကျွန်ုပ်၏ တောင်းဆိုမှုများကိုသာ ပြသပါသည်။',
        )}
      </RoleDataPolicy>

      <section aria-labelledby="officer-real-kpis">
        <div className="admin-section-heading">
          <h2 id="officer-real-kpis">{t('တာဝန်ခွဲဝေမှု အကျဉ်းချုပ်')}</h2>
          <Badge variant="success">{t('API အချက်အလက် အမှန်')}</Badge>
        </div>
        <div className="admin-kpi-grid">
          <KpiTile
            icon="roles"
            label={t('တာဝန်ပေးထားသော ပင်မ ဌာနခွဲ')}
            value={primarySectionId ? primarySectionName : t('မရနိုင်ပါ')}
            tone="purple"
            note={t('ကျွန်ုပ်၏ တာဝန်ခွဲဝေမှုများမှ')}
            loading={sectionAssignmentsResource.loading}
            error={sectionAssignmentsResource.error}
            onRetry={sectionAssignmentsResource.reload}
          />
          <KpiTile
            icon="activate"
            label={t('အသက်ဝင် ဌာနခွဲ တာဝန်ခွဲဝေမှု')}
            value={activeSectionAssignments.length}
            tone="green"
            note={t('ကျွန်ုပ်၏ မှတ်တမ်းများမှ')}
            loading={sectionAssignmentsResource.loading}
            error={sectionAssignmentsResource.error}
            onRetry={sectionAssignmentsResource.reload}
          />
          <KpiTile
            icon="dashboard"
            label={t('ဆိုင်းငံ့ထားသော တာဝန်ခွဲဝေ တောင်းဆိုမှုများ')}
            value={snapshot?.counts.pending ?? null}
            tone="amber"
            loading={requestsResource.loading}
            error={requestsResource.error}
            onRetry={requestsResource.reload}
          />
          <KpiTile
            icon="inbox"
            label={t('တာဝန်ခွဲဝေမှု မှတ်တမ်းများ')}
            value={sectionAssignmentsResource.data?.pagination.total ?? null}
            tone="cyan"
            note={t('ကျွန်ုပ်၏ မှတ်တမ်းများမှ')}
            loading={sectionAssignmentsResource.loading}
            error={sectionAssignmentsResource.error}
            onRetry={sectionAssignmentsResource.reload}
          />
        </div>
      </section>

      <div className="admin-panel-grid">
        <ScopedAssignmentPanel
          id="officer-section-assignments"
          title={t('ကျွန်ုပ်၏ ဌာနခွဲ တာဝန်ခွဲဝေမှုများ')}
          subtitle={t('ကျွန်ုပ်၏ မှတ်တမ်းများမှ နောက်ဆုံး {p0} ခု', { p0: 100 })}
          kind="section"
          loading={sectionAssignmentsResource.loading}
          error={sectionAssignmentsResource.error}
          onRetry={sectionAssignmentsResource.reload}
          items={sectionAssignmentsResource.data?.data ?? null}
          emptyTitle={t('တာဝန်ခွဲဝေမှု မရှိသေးပါ')}
          emptyDescription={t('ကျွန်ုပ်အတွက် မှတ်တမ်း မရှိသေးပါ။')}
        />
        <ScopedAssignmentPanel
          id="officer-department-assignments"
          title={t('ကျွန်ုပ်၏ ဌာန တာဝန်ခွဲဝေမှုများ')}
          subtitle={t('ကျွန်ုပ်၏ မှတ်တမ်းများမှ နောက်ဆုံး {p0} ခု', { p0: 100 })}
          kind="department"
          loading={departmentAssignmentsResource.loading}
          error={departmentAssignmentsResource.error}
          onRetry={departmentAssignmentsResource.reload}
          items={departmentAssignmentsResource.data?.data ?? null}
          emptyTitle={t('တာဝန်ခွဲဝေမှု မရှိသေးပါ')}
          emptyDescription={t('ကျွန်ုပ်အတွက် မှတ်တမ်း မရှိသေးပါ။')}
        />
      </div>

      <RequestSummaryPanel
        id="officer-request-summary"
        className="admin-panel-full"
        title={
          primarySectionId
            ? t('အသက်ဝင် ဌာနခွဲ တောင်းဆိုမှုများ')
            : t('ကျွန်ုပ်၏ တောင်းဆိုမှုများ')
        }
        subtitle={t('စီမံခန့်ခွဲမှုအတွက် မြင်ကွင်းသာ ဖြစ်ပါသည်။ ဤနေရာမှ အတည်ပြုချက် မပြုလုပ်ပါ။')}
        resource={requestsResource}
        scopeNote={
          primarySectionId
            ? t('တာဝန်ပေးထားသော ဌာနခွဲအတွင်း ဆာဗာမှ စစ်ထုတ်ပါသည်။')
            : t('တာဝန်ပေးထားသော ဌာနခွဲ မရှိပါသဖြင့် ကျွန်ုပ်၏ တောင်းဆိုမှုများကိုသာ ပြသပါသည်။')
        }
      />

      <DashboardShortcutsPanel
        id="officer-workspaces"
        title={t('မော်ဂျူး လင့်ခ်များ')}
        subtitle={t('ဤ Role အတွက် ခွင့်ပြုထားသော လမ်းကြောင်းများသာ ပါဝင်ပါသည်။')}
        items={shortcuts}
      />

      <DashboardPlaceholderPanel
        id="officer-future-capabilities"
        title={t('နောက်ထပ် ခွဲခြမ်းစိတ်ဖြာမှု')}
        subtitle={t('လုပ်ငန်းဆောင်ရွက်မှု ခွဲခြမ်းစိတ်ဖြာမှု — လာမည့် လုပ်ဆောင်ချက်')}
      />
    </div>
  );
}

function StaffDashboard() {
  const { session } = useAuth();
  const [rangeKey, setRangeKey] = useState<RangeKey>('30d');
  const window = useMemo(() => buildWindow(rangeKey), [rangeKey]);

  const departmentAssignmentsResource = useDashboardResource(
    (signal) =>
      userDepartmentAssignmentsApi.mine({ page: 1, limit: 100 }, signal),
    [],
  );
  const sectionAssignmentsResource = useDashboardResource(
    (signal) =>
      userSectionAssignmentsApi.mine({ page: 1, limit: 100 }, signal),
    [],
  );
  const requestsResource = useDashboardResource(
    (signal) =>
      loadRoleRequestSnapshot(assignmentRequestsApi.mine, {}, window, signal),
    [window.from, window.to],
  );

  const snapshot = requestsResource.data;

  const shortcuts: DashboardShortcut[] = [
    navShortcut('organization', 'organization'),
    workspaceShortcut('department-assignments', 'users'),
    workspaceShortcut('section-assignments', 'roles'),
    workspaceShortcut('assignment-requests', 'inbox'),
    workspaceShortcut('assistant-secretary-mappings', 'shield'),
    navShortcut('cases', 'cases'),
    navShortcut('documents', 'documents'),
    navShortcut('archive', 'documents'),
    {
      id: 'profile',
      label: t('ကျွန်ုပ်၏ ပရိုဖိုင်'),
      path: '/profile',
      icon: 'users',
    },
  ];

  if (!session) {
    return null;
  }

  return (
    <div className="admin-dashboard">
      <RoleDashboardHeader
        roleLabel={formatRoleLabel(session.user.roleCode)}
        eyebrow={t('မိမိအား တာဝန်ပေးထားသော လုပ်ဆောင်ချက်')}
        description={t('ကျွန်ုပ်အား တာဝန်ပေးထားသော မှတ်တမ်းများနှင့် တောင်းဆိုမှုများကိုသာ ပြသပါသည်။')}
        scopeBadge={t('မိမိအား တာဝန်ပေးထားသော လုပ်ဆောင်ချက်')}
        dateNote={`${DISPLAY_TIME_ZONE} · ${t('ကျွန်ုပ်၏ တောင်းဆိုမှုများ')}`}
        rangeId="staff-dashboard-range"
        rangeKey={rangeKey}
        onRangeChange={setRangeKey}
      />

      <RoleDataPolicy>
        {t(
          'ဌာန၊ ဌာနခွဲနှင့် တောင်းဆိုမှု အချက်အလက်အားလုံးကို ကျွန်ုပ်၏ ကိုယ်ပိုင် /me မှတ်တမ်းများမှသာ ရယူပါသည်။ အခြားအသုံးပြုသူ၏ အချက်အလက် မပါဝင်ပါ။',
        )}
      </RoleDataPolicy>

      <section aria-labelledby="staff-real-kpis">
        <div className="admin-section-heading">
          <h2 id="staff-real-kpis">{t('ကျွန်ုပ်၏ အလုပ် အကျဉ်းချုပ်')}</h2>
          <Badge variant="success">{t('API အချက်အလက် အမှန်')}</Badge>
        </div>
        <div className="admin-kpi-grid">
          <KpiTile
            icon="organization"
            label={t('ဌာန တာဝန်ခွဲဝေမှု မှတ်တမ်းများ')}
            value={departmentAssignmentsResource.data?.pagination.total ?? null}
            tone="cyan"
            note={t('ကျွန်ုပ်၏ မှတ်တမ်းများမှ')}
            loading={departmentAssignmentsResource.loading}
            error={departmentAssignmentsResource.error}
            onRetry={departmentAssignmentsResource.reload}
          />
          <KpiTile
            icon="shield"
            label={t('ဌာနခွဲ တာဝန်ခွဲဝေမှု မှတ်တမ်းများ')}
            value={sectionAssignmentsResource.data?.pagination.total ?? null}
            tone="purple"
            note={t('ကျွန်ုပ်၏ မှတ်တမ်းများမှ')}
            loading={sectionAssignmentsResource.loading}
            error={sectionAssignmentsResource.error}
            onRetry={sectionAssignmentsResource.reload}
          />
          <KpiTile
            icon="dashboard"
            label={t('ဆိုင်းငံ့ထားသော တာဝန်ခွဲဝေ တောင်းဆိုမှုများ')}
            value={snapshot?.counts.pending ?? null}
            tone="amber"
            loading={requestsResource.loading}
            error={requestsResource.error}
            onRetry={requestsResource.reload}
          />
          <KpiTile
            icon="inbox"
            label={t('ကျွန်ုပ်၏ တောင်းဆိုမှုများ')}
            value={requestSnapshotTotal(snapshot)}
            tone="green"
            note={t('ရွေးထားသော ရက်စွဲ အတိုင်းအတာအတွင်း')}
            loading={requestsResource.loading}
            error={requestsResource.error}
            onRetry={requestsResource.reload}
          />
        </div>
      </section>

      <div className="admin-panel-grid">
        <ScopedAssignmentPanel
          id="staff-department-assignments"
          title={t('ကျွန်ုပ်၏ ဌာန တာဝန်ခွဲဝေမှုများ')}
          subtitle={t('ကျွန်ုပ်၏ မှတ်တမ်းများမှ နောက်ဆုံး {p0} ခု', { p0: 100 })}
          kind="department"
          loading={departmentAssignmentsResource.loading}
          error={departmentAssignmentsResource.error}
          onRetry={departmentAssignmentsResource.reload}
          items={departmentAssignmentsResource.data?.data ?? null}
          emptyTitle={t('တာဝန်ခွဲဝေမှု မရှိသေးပါ')}
          emptyDescription={t('ကျွန်ုပ်အတွက် မှတ်တမ်း မရှိသေးပါ။')}
        />
        <ScopedAssignmentPanel
          id="staff-section-assignments"
          title={t('ကျွန်ုပ်၏ ဌာနခွဲ တာဝန်ခွဲဝေမှုများ')}
          subtitle={t('ကျွန်ုပ်၏ မှတ်တမ်းများမှ နောက်ဆုံး {p0} ခု', { p0: 100 })}
          kind="section"
          loading={sectionAssignmentsResource.loading}
          error={sectionAssignmentsResource.error}
          onRetry={sectionAssignmentsResource.reload}
          items={sectionAssignmentsResource.data?.data ?? null}
          emptyTitle={t('တာဝန်ခွဲဝေမှု မရှိသေးပါ')}
          emptyDescription={t('ကျွန်ုပ်အတွက် မှတ်တမ်း မရှိသေးပါ။')}
        />
      </div>

      <RequestSummaryPanel
        id="staff-request-summary"
        className="admin-panel-full"
        title={t('ကျွန်ုပ်၏ တောင်းဆိုမှုများ')}
        subtitle={t('စီမံခန့်ခွဲမှုအတွက် မြင်ကွင်းသာ ဖြစ်ပါသည်။ ဤနေရာမှ အတည်ပြုချက် မပြုလုပ်ပါ။')}
        resource={requestsResource}
        scopeNote={t(
          'တောင်းဆိုမှုများကို အကြောင်းအရာ သို့မဟုတ် တောင်းဆိုသူအဖြစ် ကျွန်ုပ်နှင့် ဆက်စပ်မှုရှိပါကသာ ပြသပါသည်။',
        )}
      />

      <DashboardShortcutsPanel
        id="staff-workspaces"
        title={t('မော်ဂျူး လင့်ခ်များ')}
        subtitle={t('ခွင့်ပြုထားသော စာမျက်နှာများသာ')}
        items={shortcuts}
      />

      <DashboardPlaceholderPanel
        id="staff-future-capabilities"
        title={t('နောက်ထပ် ခွဲခြမ်းစိတ်ဖြာမှု')}
        subtitle={t('လုပ်ငန်းဆောင်ရွက်မှု ခွဲခြမ်းစိတ်ဖြာမှု — လာမည့် လုပ်ဆောင်ချက်')}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Page                                                                       */
/* -------------------------------------------------------------------------- */

function AdminDashboardPage() {
  const { session } = useAuth();
  const [rangeKey, setRangeKey] = useState<RangeKey>('30d');

  const window = useMemo(() => buildWindow(rangeKey), [rangeKey]);
  const buckets = useMemo(
    () => buildBuckets(rangeKey, window),
    [rangeKey, window.from, window.to],
  );

  const usersResource = useDashboardResource(
    (signal) => usersApi.list(signal),
    [],
  );
  const rolesResource = useDashboardResource(
    (signal) => rolesApi.list(signal),
    [],
  );
  const departmentsResource = useDashboardResource(
    (signal) => departmentsApi.list(signal, true),
    [],
  );
  const sectionsResource = useDashboardResource(
    (signal) => sectionsApi.list(undefined, signal),
    [],
  );
  const requestsResource = useDashboardResource(
    (signal) => loadRequestSnapshot(window, signal),
    [window.from, window.to],
  );
  const trendResource = useDashboardResource(
    (signal) => loadTrend(buckets, signal),
    [rangeKey, window.from, window.to],
  );
  const casesCountResource = useDashboardResource(
    (signal) => apiRequest<PaginatedResponse<unknown>>('/cases', { query: { page: 1, limit: 1 }, signal }),
    [],
  );
  const caseFilesCountResource = useDashboardResource(
    (signal) => apiRequest<PaginatedResponse<unknown>>('/case-files', { query: { page: 1, limit: 1 }, signal }),
    [],
  );
  const documentsCountResource = useDashboardResource(
    (signal) => apiRequest<PaginatedResponse<unknown>>('/documents', { query: { page: 1, limit: 1 }, signal }),
    [],
  );

  const users = usersResource.data ?? [];
  const departments = departmentsResource.data ?? [];
  const sections = sectionsResource.data ?? [];
  const activeUsers = users.filter((user) => user.isActive).length;
  const activeDepartments = departments.filter((item) => item.isActive).length;
  const activeSections = sections.filter((item) => item.is_active).length;
  const requestCounts = requestsResource.data?.counts;
  const recentRequests = requestsResource.data?.recent ?? [];
  const trendPoints = trendResource.data ?? [];
  const unavailableBuckets = trendPoints.filter(
    (point) => point.value === null,
  ).length;

  const roleSegments = useMemo(() => {
    const roleById = new Map(
      (rolesResource.data ?? []).map((role) => [role.id, role]),
    );
    const counts = new Map<string, { label: string; count: number }>();

    for (const user of users) {
      const role = user.role ?? roleById.get(user.roleId ?? -1);
      const key = role?.code ?? 'unassigned';
      const label = role
        ? formatRoleLabel(role.code)
        : t('Role မသတ်မှတ်ရ');
      const current = counts.get(key) ?? { label, count: 0 };
      counts.set(key, { label, count: current.count + 1 });
    }

    return [...counts.values()]
      .sort((a, b) => b.count - a.count)
      .map((entry, index) => ({
        ...entry,
        color: CHART_COLORS[index % CHART_COLORS.length],
      }));
  }, [users, rolesResource.data]);

  const sectionRows = useMemo(() => {
    const departmentById = new Map(
      departments.map((department) => [department.id, department]),
    );
    const rows = new Map<
      number,
      { label: string; code: string | null; total: number; active: number }
    >();

    for (const section of sections) {
      const department =
        departmentById.get(section.department_id) ?? section.department;
      const key = section.department_id || 0;
      const current = rows.get(key) ?? {
        label: department?.name ?? t('ဌာန မသတ်မှတ်ရ'),
        code: department?.code ?? null,
        total: 0,
        active: 0,
      };
      current.total += 1;
      if (section.is_active) {
        current.active += 1;
      }
      rows.set(key, current);
    }

    return [...rows.entries()]
      .map(([key, row]) => ({ key: String(key), ...row }))
      .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));
  }, [departments, sections]);

  const shortcuts = [
    { id: 'users', item: getNavItem('users'), icon: 'users' as const },
    { id: 'roles', item: getNavItem('roles'), icon: 'roles' as const },
    {
      id: 'organization',
      item: getNavItem('organization'),
      icon: 'organization' as const,
    },
    {
      id: 'requests',
      item: getOrganizationWorkspace('assignment-requests'),
      icon: 'inbox' as const,
    },
  ];

  const futureCards: Array<{
    title: string;
    icon: IconName;
    planned?: boolean;
  }> = [
    { title: 'Application Monitoring', icon: 'dashboard' },
    { title: 'Database Monitoring', icon: 'shield' },
    { title: 'Storage Monitoring', icon: 'documents' },
    { title: 'Backup Monitoring', icon: 'inbox' },
    { title: 'OCR Processing', icon: 'documents', planned: true },
    { title: 'AI Document Search', icon: 'search', planned: true },
    { title: 'AI Document Summarization', icon: 'eye', planned: true },
    { title: 'Advanced Reporting', icon: 'submissions', planned: true },
  ];

  if (!session) {
    return null;
  }

  return (
    <div className="admin-dashboard">
      <div className="admin-dashboard-header">
        <PageHeader
          eyebrow={t('စနစ် စီမံခန့်ခွဲမှု')}
          title={t('ပြန်လည်ကြိုဆိုပါသည်၊ {p0}', {
            p0: formatRoleLabel(session.user.roleCode),
          })}
          description={t(
            'စနစ်တကျ စီမံခန့်ခွဲမှုနှင့် ဖွဲ့စည်းပုံ အကျဉ်းချုပ်',
          )}
          actions={
            <div className="admin-header-badges">
              <Badge variant="success">{t('API အချက်အလက် အမှန်')}</Badge>
              <Badge variant="warning">
                {formatRoleLabel(session.user.roleCode)}
              </Badge>
            </div>
          }
        />

        <div className="admin-date-bar">
          <div className="admin-current-date">
            <span className="eyebrow">{t('လက်ရှိရက်စွဲ')}</span>
            <strong>{formatUtcDate(new Date())}</strong>
            <small>{DISPLAY_TIME_ZONE}</small>
          </div>
          <div className="field admin-range-field">
            <label htmlFor="admin-dashboard-range">
              {t('ရက်စွဲ အတိုင်းအတာ')}
            </label>
            <select
              id="admin-dashboard-range"
              value={rangeKey}
              onChange={(event) => setRangeKey(event.target.value as RangeKey)}
            >
              <option value="7d">{t('ပြီးခဲ့သော ၇ ရက်')}</option>
              <option value="30d">{t('ပြီးခဲ့သော ၃၀ ရက်')}</option>
              <option value="90d">{t('ပြီးခဲ့သော ၉၀ ရက်')}</option>
              <option value="year">{t('ယခုနှစ်')}</option>
            </select>
          </div>
        </div>
      </div>

      <Alert variant="info" density="compact" title={t('အချက်အလက် မူဝါဒ')}>
        {t(
          'ရက်စွဲ အတိုင်းအတာသည် Assignment Request အချက်အလက်များကိုသာ စစ်ထုတ်ပါသည်။ အသုံးပြုသူနှင့် ဖွဲ့စည်းပုံ ကိန်းဂဏန်းများသည် လက်ရှိ အခြေအနေမှ ရယူထားသော API အချက်အလက်များ ဖြစ်ပါသည်။ မပြီးဆုံးသော မော်ဂျူးများအတွက် မှန်းဆထားသော ကိန်းဂဏန်းများ မပြသပါ။',
        )}
      </Alert>

      <section aria-labelledby="admin-real-kpis">
        <div className="admin-section-heading">
          <h2 id="admin-real-kpis">{t('အသုံးပြုသူနှင့် ဖွဲ့စည်းပုံ')}</h2>
          <Badge variant="success">{t('API အချက်အလက် အမှန်')}</Badge>
        </div>
        <div className="admin-kpi-grid">
          <KpiTile
            icon="users"
            label={t('စုစုပေါင်း အသုံးပြုသူ')}
            value={users.length}
            note={t('အသက်ဝင် {p0} · အသက်မဝင် {p1}', {
              p0: activeUsers,
              p1: users.length - activeUsers,
            })}
            loading={usersResource.loading}
            error={usersResource.error}
            onRetry={usersResource.reload}
          />
          <KpiTile
            icon="activate"
            label={t('အသက်ဝင် အသုံးပြုသူ')}
            value={activeUsers}
            tone="green"
            note={t('စုစုပေါင်း {p0} တွင်', { p0: users.length })}
            loading={usersResource.loading}
            error={usersResource.error}
            onRetry={usersResource.reload}
          />
          <KpiTile
            icon="organization"
            label={t('စုစုပေါင်း ဌာန')}
            value={departments.length}
            tone="cyan"
            note={t('အသက်ဝင် {p0} · အသက်မဝင် {p1}', {
              p0: activeDepartments,
              p1: departments.length - activeDepartments,
            })}
            loading={departmentsResource.loading}
            error={departmentsResource.error}
            onRetry={departmentsResource.reload}
          />
          <KpiTile
            icon="shield"
            label={t('စုစုပေါင်း ဌာနခွဲ')}
            value={sections.length}
            tone="purple"
            note={t('အသက်ဝင် {p0} · အသက်မဝင် {p1}', {
              p0: activeSections,
              p1: sections.length - activeSections,
            })}
            loading={sectionsResource.loading}
            error={sectionsResource.error}
            onRetry={sectionsResource.reload}
          />
        </div>
      </section>

      <section aria-labelledby="admin-future-kpis">
        <div className="admin-section-heading">
          <h2 id="admin-future-kpis">{t('လုပ်ငန်းဆောင်ရွက်မှု အကျဉ်းချုပ်')}</h2>
        </div>
        <div className="admin-kpi-grid">
          <KpiTile
            icon="cases"
            label={t('စုစုပေါင်း အမှု')}
            value={casesCountResource.data?.pagination.total ?? null}
            tone="slate"
            loading={casesCountResource.loading}
            error={casesCountResource.error}
            onRetry={casesCountResource.reload}
          />
          <KpiTile
            icon="inbox"
            label={t('စုစုပေါင်း အမှုဖိုင်')}
            value={caseFilesCountResource.data?.pagination.total ?? null}
            tone="slate"
            loading={caseFilesCountResource.loading}
            error={caseFilesCountResource.error}
            onRetry={caseFilesCountResource.reload}
          />
          <KpiTile
            icon="documents"
            label={t('မြင်ခွင့်ရှိသော စာရွက်စာတမ်း')}
            value={documentsCountResource.data?.pagination.total ?? null}
            tone="slate"
            note={t('လက်ရှိ Role ၏ ခွင့်ပြုချက်အတွင်း')}
            loading={documentsCountResource.loading}
            error={documentsCountResource.error}
            onRetry={documentsCountResource.reload}
          />
          <KpiTile
            icon="inbox"
            label={t('ဆိုင်းငံ့ထားသော တာဝန်ခွဲဝေ တောင်းဆိုမှုများ')}
            value={requestCounts?.pending ?? null}
            tone="amber"
            note={t('ရွေးထားသော ရက်စွဲ အတိုင်းအတာအတွင်း')}
            loading={requestsResource.loading}
            error={requestsResource.error}
            onRetry={requestsResource.reload}
          />
        </div>
      </section>

      <div className="admin-panel-grid">
        <DashboardPanel
          id="admin-role-distribution"
          title={t('အသုံးပြုသူ Role ဖြန့်ဝေမှု')}
          subtitle={t('Role အလိုက် အသုံးပြုသူ အရေအတွက် (API အချက်အလက်)')}
          action={<Badge variant="success">{t('API အချက်အလက် အမှန်')}</Badge>}
        >
          <ResourceContent
            loading={usersResource.loading}
            error={usersResource.error}
            onRetry={usersResource.reload}
            empty={roleSegments.length === 0}
            emptyTitle={t('အချက်အလက် မရှိသေးပါ')}
            emptyDescription={t('အသုံးပြုသူ မရှိသေးပါ။')}
          >
            <DonutChart segments={roleSegments} />
          </ResourceContent>
        </DashboardPanel>

        <DashboardPanel
          id="admin-organization-overview"
          title={t('ဖွဲ့စည်းပုံ အကျဉ်းချုပ်')}
          subtitle={t('ဌာနအလိုက် အသက်ဝင်/အသက်မဝင် ဌာနခွဲများ (API အချက်အလက်)')}
          action={
            <div className="admin-chart-legend">
              <span>
                <i className="admin-legend-dot admin-legend-active" aria-hidden="true" />
                {t('အသက်ဝင်')}
              </span>
              <span>
                <i className="admin-legend-dot admin-legend-inactive" aria-hidden="true" />
                {t('အသက်မဝင်')}
              </span>
            </div>
          }
        >
          <ResourceContent
            loading={departmentsResource.loading || sectionsResource.loading}
            error={departmentsResource.error ?? sectionsResource.error}
            onRetry={() => {
              departmentsResource.reload();
              sectionsResource.reload();
            }}
            empty={sectionRows.length === 0}
            emptyTitle={t('ဌာနခွဲ မရှိသေးပါ')}
            emptyDescription={t('ဌာနခွဲ မှတ်တမ်း မရှိသေးပါ။')}
          >
            <SectionBarChart rows={sectionRows} />
          </ResourceContent>
        </DashboardPanel>
      </div>

      <DashboardPanel
        id="admin-operational-trend"
        className="admin-panel-full"
        title={t('အဆင့်မြင့် ခွဲခြမ်းစိတ်ဖြာမှု')}
        subtitle={t('Assignment Request လမ်းကြောင်း — ရရှိနိုင်သော အချက်အလက်သာ ပြသပါသည်')}
        action={
          <Badge variant={unavailableBuckets > 0 ? 'warning' : 'success'}>
            {unavailableBuckets > 0
              ? t('အချို့ ဒေတာ မရနိုင်ပါ')
              : t('API အချက်အလက် အမှန်')}
          </Badge>
        }
      >
        <ResourceContent
          loading={trendResource.loading}
          error={trendResource.error}
          onRetry={trendResource.reload}
          empty={trendPoints.length === 0}
          emptyTitle={t('အဆင့်မြင့် ခွဲခြမ်းစိတ်ဖြာမှု — လာမည့် လုပ်ဆောင်ချက်')}
          emptyDescription={t('ယုံကြည်စိတ်ချရသော သမိုင်းအချက်အလက် မရှိသေးပါ။')}
        >
          <TrendChart points={trendPoints} />
          <p className="admin-chart-note">
            {unavailableBuckets > 0
              ? t('{p0} ခုသော အချိန်ပိုင်းအတွက် ဒေတာ မရနိုင်ပါ။ တန်ဖိုး ၀ အဖြစ် မပြပါ။', {
                  p0: unavailableBuckets,
                })
              : t('ရက်စွဲ အတိုင်းအတာ — {p0}', { p0: rangeLabel(rangeKey) })}
          </p>
        </ResourceContent>
      </DashboardPanel>

      <DashboardSystemInsights />

      <div className="admin-panel-grid">
        <DashboardPanel
          id="admin-assignment-overview"
          title={t('တာဝန်ခွဲဝေမှုနှင့် တောင်းဆိုမှု အကျဉ်းချုပ်')}
          subtitle={t('စီမံခန့်ခွဲမှုအတွက် မြင်ကွင်းသာ ဖြစ်ပါသည်။ ဤနေရာမှ အတည်ပြုချက် မပြုလုပ်ပါ။')}
          action={<Badge variant="success">{t('API အချက်အလက် အမှန်')}</Badge>}
        >
          <ResourceContent
            loading={requestsResource.loading}
            error={requestsResource.error}
            onRetry={requestsResource.reload}
            empty={recentRequests.length === 0}
            emptyTitle={t('တောင်းဆိုမှု မရှိသေးပါ')}
            emptyDescription={t('ရွေးထားသော ရက်စွဲ အတိုင်းအတာတွင် တောင်းဆိုမှု မရှိပါ။')}
          >
            <div className="admin-request-stats">
              {REQUEST_STATUSES.map((status) => (
                <div key={status} className="admin-request-stat">
                  <span>{requestStatusLabel(status)}</span>
                  <strong>{requestCounts?.[status] ?? '—'}</strong>
                </div>
              ))}
            </div>
            <ul className="admin-request-list">
              {recentRequests.map((request) => (
                <li key={request.id}>
                  <div className="admin-request-row">
                    <strong>{t('တောင်းဆိုမှု အမှတ် {p0}', { p0: request.id })}</strong>
                    <Badge variant={request.status === 'pending' ? 'warning' : 'neutral'}>
                      {requestStatusLabel(request.status)}
                    </Badge>
                  </div>
                  <span className="admin-request-meta">
                    {requestTypeLabel(request.request_type)} ·{' '}
                    {requestActionLabel(request.action)} ·{' '}
                    {request.user?.fullName ?? t('အသုံးပြုသူ မသတ်မှတ်ရ')}
                  </span>
                  <span className="admin-request-meta">
                    {formatUtcDateTime(request.requested_at)}
                  </span>
                </li>
              ))}
            </ul>
          </ResourceContent>
        </DashboardPanel>
      </div>

      <DashboardPanel
        id="admin-future-capabilities"
        className="admin-panel-full"
        title={t('စနစ် စီမံခန့်ခွဲမှုနှင့် လာမည့် လုပ်ဆောင်ချက်များ')}
        subtitle={t('လက်ရှိတွင် ဖတ်ရှုနိုင်သော စနစ် ကျန်းမာရေး API မရှိပါ။ အောက်ပါကတ်များသည် စီမံထားသော လုပ်ဆောင်ချက်များသာ ဖြစ်ပါသည်။')}
      >
        <Alert variant="warning" density="compact">
          {t('စနစ် ကျန်းမာရေး အချက်အလက် မရနိုင်ပါ')}
        </Alert>
        <div className="admin-future-grid">
          {futureCards.map((card) => (
            <FutureCard
              key={card.title}
              icon={card.icon}
              title={t(card.title)}
              label={
                card.planned
                  ? t('စီမံထားသော လုပ်ဆောင်ချက်')
                  : t('လာမည့် လုပ်ဆောင်ချက်')
              }
            />
          ))}
        </div>
      </DashboardPanel>

      <div className="admin-panel-grid">
        <DashboardPanel
          id="admin-shortcuts"
          title={t('လျှင်မြန်စွာ ဝင်ရောက်ရန်')}
          subtitle={t('ခွင့်ပြုထားသော စာမျက်နှာများသာ')}
        >
          <ul className="admin-shortcut-list">
            {shortcuts.map((shortcut) => (
              <li key={shortcut.id}>
                <Link to={shortcut.item.path} className="admin-shortcut-link">
                  <span aria-hidden="true">
                    <Icon name={shortcut.icon} size={17} />
                  </span>
                  <strong>{shortcut.item.label}</strong>
                  <Icon name="chevron" size={15} />
                </Link>
              </li>
            ))}
          </ul>
        </DashboardPanel>

        <DashboardPanel
          id="admin-reminders"
          title={t('စီမံခန့်ခွဲမှု သတိပေးချက်များ')}
          subtitle={t('သတိပေးချက် ရင်းမြစ် မရှိသေးပါ')}
          action={<Badge variant="neutral">{t('လာမည့် လုပ်ဆောင်ချက်')}</Badge>}
        >
          <EmptyState
            variant="workspace"
            title={t('သတိပေးချက် ရင်းမြစ် မရှိသေးပါ')}
            description={t('လာမည့် ပြင်ဆင်မှု သို့မဟုတ် ရက်မှတ်တို့ကို မှန်းဆ၍ မပြသပါ။')}
          />
        </DashboardPanel>
      </div>
    </div>
  );
}

export function DashboardPage() {
  const { session } = useAuth();
  const roleCode = session?.user.roleCode;

  if (roleCode === 'system_administrator') {
    return <AdminDashboardPage />;
  }
  if (roleCode === 'executive_officer') {
    return <ExecutiveOfficerDashboard />;
  }
  if (roleCode === 'assistant_secretary') {
    return <AssistantSecretaryDashboard />;
  }
  if (roleCode === 'officer') {
    return <OfficerDashboard />;
  }
  if (roleCode === 'staff') {
    return <StaffDashboard />;
  }
  return null;
}
