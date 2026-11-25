import { t } from '../../lib/i18n';
import {
  useEffect,
  useId,
  type ReactNode,
} from 'react';
import { Link } from 'react-router-dom';

import { COPY } from '../../lib/i18n';
import type { IconName } from '../../lib/navigation';
import type { PaginationMeta } from '../../types/api';

/* -------------------------------------------------------------------------- */
/* Icons                                                                      */
/* -------------------------------------------------------------------------- */

const ICON_PATHS: Record<IconName, ReactNode> = {
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </>
  ),
  organization: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="8.5" y="14" width="7" height="7" rx="1.5" />
      <path d="M6.5 10v4M17.5 10v4M6.5 14h11" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
      <path d="M16 5.5a3 3 0 0 1 0 5.5M17 14a5 5 0 0 1 3.5 5" />
    </>
  ),
  cases: (
    <>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 12h18" />
    </>
  ),
  documents: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M9 13h6M9 17h6" />
    </>
  ),
  submissions: (
    <>
      <path d="M4 7h16M4 12h16M4 17h10" />
      <path d="m16 17 2 2 3-4" />
    </>
  ),
  security: (
    <>
      <path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.4 7.5 9.5 4.4-1.1 7.5-4.9 7.5-9.5V6z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  roles: (
    <>
      <circle cx="12" cy="8" r="3" />
      <path d="M5.5 19a6.5 6.5 0 0 1 13 0" />
      <path d="M12 2.5v1.5M4.8 6l1 1M19.2 6l-1 1" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  logout: (
    <>
      <path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" />
      <path d="M15 16l4-4-4-4M19 12H9" />
    </>
  ),
  chevron: <path d="m9 18 6-6-6-6" />,
  check: <path d="m5 13 4 4L19 7" />,
  shield: (
    <>
      <path d="M12 3 5 6v5c0 4.4 2.9 8 7 9 4.1-1 7-4.6 7-9V6z" />
      <path d="M12 8v5" />
    </>
  ),
  inbox: (
    <>
      <path d="M4 13h4l2 3h4l2-3h4" />
      <path d="M5 5h14l2 8v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5z" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  edit: (
    <>
      <path d="M4 20h4l11-11-4-4L4 16z" />
      <path d="m14 6 4 4" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  activate: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m8.5 12 2.3 2.3 4.7-5" />
    </>
  ),
  deactivate: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9 12h6" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="m15 15 4.5 4.5" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 11a8 8 0 1 0-2.3 5.7" />
      <path d="M20 5v6h-6" />
    </>
  ),
};

export function Icon({
  name,
  size = 18,
}: {
  name: IconName;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Alerts & badges                                                            */
/* -------------------------------------------------------------------------- */

export type AlertVariant = 'info' | 'success' | 'warning' | 'error';

export function Alert({
  variant = 'info',
  title,
  children,
}: {
  variant?: AlertVariant;
  title?: string;
  children: ReactNode;
}) {
  return (
    <div className={`alert alert-${variant}`} role="alert">
      <span className="alert-icon" aria-hidden="true">
        <span>{variant === 'success' ? '✓' : variant === 'info' ? 'i' : '!'}</span>
      </span>
      <div>
        {title ? <strong>{title}</strong> : null}
        {title ? <br /> : null}
        {children}
      </div>
    </div>
  );
}

export type BadgeVariant =
  | 'neutral'
  | 'brand'
  | 'accent'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info';

export function Badge({
  variant = 'neutral',
  children,
}: {
  variant?: BadgeVariant;
  children: ReactNode;
}) {
  return <span className={`badge badge-${variant}`}>{children}</span>;
}

/** Restrained semantic labels for the status values used by the backend. */
export function StatusBadge({
  status,
}: {
  status: string | boolean | null | undefined;
}) {
  const value =
    typeof status === 'boolean'
      ? status ? 'active' : 'inactive'
      : (status ?? 'inactive');

  const labels: Record<string, string> = {
    active: COPY.active,
    inactive: COPY.inactive,
    pending: t('ဆိုင်းငံ့'),
    approved: t('အတည်ပြုပြီး'),
    rejected: t('ငြင်းပယ်ထားသည်'),
    cancelled: t('ပယ်ဖျက်ထားသည်'),
  };
  const variants: Record<string, BadgeVariant> = {
    active: 'success',
    inactive: 'neutral',
    pending: 'warning',
    approved: 'success',
    rejected: 'danger',
    cancelled: 'neutral',
  };

  return (
    <Badge variant={variants[value] ?? 'neutral'}>
      {labels[value] ?? value.replace(/_/g, ' ')}
    </Badge>
  );
}

/* -------------------------------------------------------------------------- */
/* Page structure                                                             */
/* -------------------------------------------------------------------------- */

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h1>{title}</h1>
        {description ? <p>{description}</p> : null}
      </div>
      {actions ? <div className="page-header-actions">{actions}</div> : null}
    </header>
  );
}

/** Lightweight navigation context. Backend authorization remains authoritative. */
export interface BreadcrumbItem {
  label: string;
  to?: string;
}

export function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  return (
    <nav className="breadcrumbs" aria-label={COPY.breadcrumb}>
      <ol>
        {items.map((item, index) => {
          const isCurrent = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`}>
              {item.to && !isCurrent ? (
                <Link to={item.to}>{item.label}</Link>
              ) : (
                <span aria-current={isCurrent ? 'page' : undefined}>
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/* -------------------------------------------------------------------------- */
/* Empty & loading states                                                     */
/* -------------------------------------------------------------------------- */

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon name="inbox" size={24} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function Skeleton({
  lines = 3,
  className = '',
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <div className={className} aria-hidden="true">
      {Array.from({ length: lines }, (_, index) => (
        <div key={index} className="skeleton skeleton-line" />
      ))}
    </div>
  );
}

export function SkeletonCard() {
  return <div className="skeleton skeleton-card" aria-hidden="true" />;
}

/* -------------------------------------------------------------------------- */
/* Data table & pagination                                                    */
/* -------------------------------------------------------------------------- */

export interface DataTableColumn<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  align?: 'left' | 'center' | 'right';
}

export function DataTable<T,>({
  columns,
  data,
  rowKey,
  emptyTitle = COPY.noRecords,
  emptyDescription = COPY.noRecordsDescription,
}: {
  columns: DataTableColumn<T>[];
  data: T[];
  rowKey: (row: T) => string | number;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  if (data.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} style={{ textAlign: column.align ?? 'left' }}>
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((column) => (
                <td
                  key={column.key}
                  style={{ textAlign: column.align ?? 'left' }}
                >
                  {column.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function visiblePages(current: number, total: number): number[] {
  if (total <= 0) {
    return [];
  }

  const start = Math.max(1, Math.min(current - 2, total - 4));
  const end = Math.min(total, Math.max(start + 4, current + 2));
  const pages: number[] = [];

  for (let page = start; page <= end; page += 1) {
    pages.push(page);
  }
  return pages;
}

export function Pagination({
  pagination,
  onPageChange,
  disabled = false,
}: {
  pagination: PaginationMeta;
  onPageChange: (page: number) => void;
  disabled?: boolean;
}) {
  const start =
    pagination.total === 0
      ? 0
      : (pagination.page - 1) * pagination.limit + 1;
  const end = Math.min(pagination.page * pagination.limit, pagination.total);
  const pages = visiblePages(pagination.page, pagination.totalPages);

  return (
    <div className="pagination">
      <p className="pagination-summary">
        {pagination.total === 0
          ? COPY.noRecords
          : `${COPY.showingRange} ${start}–${end} / ${pagination.total}`}
      </p>
      <div className="pagination-controls" aria-label={t("စာမျက်နှာ ရွေးချယ်မှု")}>
        <button
          type="button"
          className="pagination-page"
          onClick={() => onPageChange(pagination.page - 1)}
          disabled={disabled || !pagination.hasPreviousPage}
          aria-label={t("အရင် စာမျက်နှာ")}
        >
          ‹
        </button>
        {pages.map((page) => (
          <button
            key={page}
            type="button"
            className={`pagination-page${page === pagination.page ? ' pagination-page-active' : ''}`}
            onClick={() => onPageChange(page)}
            disabled={disabled}
            aria-current={page === pagination.page ? 'page' : undefined}
          >
            {page}
          </button>
        ))}
        <button
          type="button"
          className="pagination-page"
          onClick={() => onPageChange(pagination.page + 1)}
          disabled={disabled || !pagination.hasNextPage}
          aria-label={t("နောက် စာမျက်နှာ")}
        >
          ›
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Modal                                                                      */
/* -------------------------------------------------------------------------- */

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const titleId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return (
    <div className="modal-overlay" onMouseDown={onClose}>
      <div
        className={`modal${wide ? ' modal-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id={titleId}>{title}</h2>
          <button
            type="button"
            className="button button-ghost button-icon"
            onClick={onClose}
            aria-label={COPY.close}
          >
            ×
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer ? (
          <div
            className="modal-footer"
            onClick={(event) => {
              const target = event.target as HTMLElement;
              if (!target.closest('button[type="submit"]')) return;
              const form = event.currentTarget
                .closest('.modal')
                ?.querySelector('.modal-body form') as HTMLFormElement | null;
              if (!form) return;
              event.preventDefault();
              form.requestSubmit();
            }}
          >
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Tabs, fields, filters, and feedback                                        */
/* -------------------------------------------------------------------------- */

export interface TabItem<T extends string> {
  id: T;
  label: string;
  count?: number;
}

export function Tabs<T extends string,>({
  items,
  active,
  onChange,
  ariaLabel,
}: {
  items: TabItem<T>[];
  active: T;
  onChange: (id: T) => void;
  ariaLabel: string;
}) {
  return (
    <div className="tabs" role="tablist" aria-label={ariaLabel}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={item.id === active}
          className={`tab${item.id === active ? ' tab-active' : ''}`}
          onClick={() => onChange(item.id)}
        >
          {item.label}
          {item.count !== undefined ? (
            <span className="tab-count">{item.count}</span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required = false,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="field">
      <label htmlFor={htmlFor}>
        {label}
        {required ? <span className="field-required"> *</span> : null}
      </label>
      {children}
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="field-hint">{hint}</p>
      ) : null}
    </div>
  );
}

export function FilterBar({
  children,
  actions,
}: {
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="filter-bar">
      <div className="filter-fields">{children}</div>
      {actions ? <div className="filter-actions">{actions}</div> : null}
    </div>
  );
}

export function TableSkeleton({
  rows = 5,
  columns = 4,
}: {
  rows?: number;
  columns?: number;
}) {
  return (
    <div className="table-skeleton" aria-label={COPY.loadingRecords} role="status">
      {Array.from({ length: rows }, (_, rowIndex) => (
        <div className="table-skeleton-row" key={rowIndex}>
          {Array.from({ length: columns }, (_, columnIndex) => (
            <div className="skeleton" key={columnIndex} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function ErrorNotice({
  error,
  onRetry,
}: {
  error: string | null;
  onRetry?: () => void;
}) {
  if (!error) {
    return null;
  }

  return (
    <div style={{ marginBottom: '1rem' }}>
      <Alert
        variant="error"
        title={COPY.loadErrorTitle}
        >{error}</Alert>
      {onRetry ? (
        <button
          type="button"
          className="button button-secondary"
          onClick={onRetry}
          style={{ marginTop: '0.75rem' }}
        >
          {COPY.retry}
        </button>
      ) : null}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = COPY.confirm,
  destructive = false,
  busy = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <button
            type="button"
            className="button button-secondary"
            onClick={onClose}
            disabled={busy}
          >
            {COPY.cancel}
          </button>
          <button
            type="button"
            className={`button ${destructive ? 'button-danger' : 'button-primary'}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? <span className="spinner" aria-hidden="true" /> : null}
            {confirmLabel}
          </button>
        </>
      }
    >
      {message}
    </Modal>
  );
}
