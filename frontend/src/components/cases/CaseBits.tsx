import { t } from '../../lib/i18n';
import type { ReactNode } from 'react';

import {
  Alert,
  Badge,
  Field,
  type BadgeVariant,
} from '../ui';
import {
  formatUtcDateTime,
  validateDateRange,
} from '../../lib/date';
import { COPY } from '../../lib/i18n';
import {
  caseCategoryLabel,
  caseCategoryVariant,
  caseFileStatusLabel,
  caseFileStatusVariant,
  casePriorityLabel,
  casePriorityVariant,
  caseRoleContext,
  caseStatusLabel,
  caseStatusVariant,
  safeUserSubLabel,
} from '../../lib/case-management';
import type {
  CaseFileCategory,
  CaseFileStatus,
  CasePriority,
  CaseStatus,
  SafeCaseUser,
} from '../../types/case-management';

export function CaseStatusBadge({ status }: { status: CaseStatus }) {
  return (
    <Badge variant={caseStatusVariant(status)}>{caseStatusLabel(status)}</Badge>
  );
}

export function CasePriorityBadge({ priority }: { priority: CasePriority }) {
  return (
    <Badge variant={casePriorityVariant(priority)}>
      {casePriorityLabel(priority)}
    </Badge>
  );
}

export function CaseFileStatusBadge({ status }: { status: CaseFileStatus }) {
  return (
    <Badge variant={caseFileStatusVariant(status)}>
      {caseFileStatusLabel(status)}
    </Badge>
  );
}

export function CaseCategoryBadge({
  category,
}: {
  category: CaseFileCategory;
}) {
  return (
    <Badge variant={caseCategoryVariant(category)}>
      {caseCategoryLabel(category)}
    </Badge>
  );
}

export function StatusBadge({
  label,
  variant = 'neutral',
}: {
  label: string;
  variant?: BadgeVariant;
}) {
  return <Badge variant={variant}>{label}</Badge>;
}

export function SafeUserCell({
  user,
  fallback = COPY.unknown,
}: {
  user: SafeCaseUser | null | undefined;
  fallback?: string;
}) {
  if (!user) {
    return <span className="cell-muted">{fallback}</span>;
  }
  return (
    <span className="cell-stack">
      <strong>{user.fullName || user.username}</strong>
      <span className="cell-muted">{safeUserSubLabel(user)}</span>
    </span>
  );
}

export function CellStack({
  primary,
  secondary,
}: {
  primary: ReactNode;
  secondary?: ReactNode;
}) {
  return (
    <span className="cell-stack">
      <span>{primary}</span>
      {secondary ? <span className="cell-muted">{secondary}</span> : null}
    </span>
  );
}

export function CaseDetailGrid({
  rows,
}: {
  rows: Array<{ label: string; value: ReactNode }>;
}) {
  return (
    <dl className="detail-grid">
      {rows.map((row) => (
        <div className="detail-row" key={row.label}>
          <dt>{row.label}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function CaseSectionTitle({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="case-section-title">
      <h3>{title}</h3>
      {subtitle ? <p>{subtitle}</p> : null}
    </div>
  );
}

export function CaseScopeNotice({
  roleCode,
}: {
  roleCode: string | null | undefined;
}) {
  const context = caseRoleContext(roleCode);
  return (
    <Alert variant={context.variant} title={context.title}>
      <span>{context.note}</span>
      <span className="scope-chip-row">
        {context.chips.map((chip) => (
          <span className="scope-chip" key={chip}>
            {chip}
          </span>
        ))}
      </span>
      <span className="case-notice-footnote">{COPY.scopeProtected}</span>
    </Alert>
  );
}

export function SafeProjectionNotice() {
  return (
    <Alert variant="info" title={t("လုံခြုံသော အသုံးပြုသူ အချက်အလက်")}>
      {COPY.safeProjectionNote}
    </Alert>
  );
}

export interface ToolbarQuery {
  fromDate: string;
  toDate: string;
  page: number;
  limit: number;
}

const PAGE_LIMITS = [10, 20, 50, 100] as const;

export function HistoryToolbar({
  query,
  onChange,
  onReset,
  onReload,
  actions,
}: {
  query: ToolbarQuery;
  onChange: (patch: Partial<ToolbarQuery>) => void;
  onReset: () => void;
  onReload?: () => void;
  actions?: ReactNode;
}) {
  const validation = validateDateRange({
    fromDate: query.fromDate,
    toDate: query.toDate,
  });

  return (
    <div className="case-history-toolbar">
      <Field
        label={COPY.fromDate}
        htmlFor="case-history-from"
        error={validation.error}
      >
        <input
          id="case-history-from"
          type="date"
          value={query.fromDate}
          onChange={(event) => onChange({ fromDate: event.target.value })}
        />
      </Field>
      <Field label={COPY.toDate} htmlFor="case-history-to">
        <input
          id="case-history-to"
          type="date"
          value={query.toDate}
          onChange={(event) => onChange({ toDate: event.target.value })}
        />
      </Field>
      <Field label={COPY.rowsPerPage} htmlFor="case-history-limit">
        <select
          id="case-history-limit"
          value={query.limit}
          onChange={(event) =>
            onChange({ limit: Number(event.target.value), page: 1 })
          }
        >
          {PAGE_LIMITS.map((limit) => (
            <option key={limit} value={limit}>
              {limit}
            </option>
          ))}
        </select>
      </Field>
      <div className="case-history-actions">
        {actions}
        <button
          type="button"
          className="button button-secondary button-small"
          onClick={() => {
            onReload?.();
            if (query.page !== 1) {
              onChange({ page: 1 });
            }
          }}
          disabled={!onReload && query.page === 1}
        >
          {COPY.refresh}
        </button>
        <button
          type="button"
          className="button button-ghost button-small"
          onClick={onReset}
          disabled={
            !query.fromDate && !query.toDate && query.page === 1 && query.limit === 20
          }
        >
          {COPY.clearDates}
        </button>
        {onReload ? (
          <button
            type="button"
            className="button button-ghost button-small"
            onClick={onReload}
          >
            {COPY.retry}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export interface TimelineItem {
  id: number;
  title: ReactNode;
  meta?: ReactNode;
  details?: ReactNode;
  createdAt: string;
}

export function HistoryTimeline({ items }: { items: TimelineItem[] }) {
  if (items.length === 0) {
    return <p className="case-empty-line">{COPY.noRecords}</p>;
  }

  return (
    <div className="case-timeline">
      {items.map((item) => (
        <div className="case-timeline-item" key={item.id}>
          <span className="case-timeline-dot" aria-hidden="true" />
          <div className="case-timeline-content">
            <div className="case-timeline-head">
              <strong>{item.title}</strong>
              <time dateTime={item.createdAt}>
                {formatUtcDateTime(item.createdAt)}
              </time>
            </div>
            {item.meta ? <div className="case-timeline-meta">{item.meta}</div> : null}
            {item.details ? (
              <div className="case-timeline-details">{item.details}</div>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}
