import { t } from '../../lib/i18n';
import {
  Fragment,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { Link } from 'react-router-dom';

import { COPY } from '../../lib/i18n';
import type { IconName } from '../../lib/navigation';
import type { PaginationMeta } from '../../types/api';
import { acquireScrollLock, releaseScrollLock } from './scroll-lock';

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
  density = 'default',
}: {
  variant?: AlertVariant;
  title?: string;
  children: ReactNode;
  density?: 'default' | 'compact';
}) {
  return (
    <div
      className={`alert alert-${variant}${density === 'compact' ? ' alert-compact' : ''}`}
      role="alert"
    >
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
  variant = 'default',
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  variant?: 'default' | 'workspace';
}) {
  return (
    <header
      className={`page-header${variant === 'workspace' ? ' page-header-workspace' : ''}`}
    >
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
  variant = 'default',
}: {
  title: string;
  description: string;
  action?: ReactNode;
  variant?: 'default' | 'workspace';
}) {
  return (
    <div
      className={`empty-state${variant === 'workspace' ? ' empty-state-workspace' : ''}`}
    >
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
  /** Opt-in label for the workspace card layout; empty hides the label. */
  dataLabel?: string;
  /** Optional table column width, applied through a colgroup. */
  width?: string;
  /** Optional class applied to both the header and body cells. */
  className?: string;
  /** Full-value tooltip for compact or clamped cells. */
  title?: (row: T) => string | undefined;
}

export function DataTable<T,>({
  columns,
  data,
  rowKey,
  emptyTitle = COPY.noRecords,
  emptyDescription = COPY.noRecordsDescription,
  variant = 'default',
  isRowExpanded,
  renderExpandedRow,
}: {
  columns: DataTableColumn<T>[];
  data: T[];
  rowKey: (row: T) => string | number;
  emptyTitle?: string;
  emptyDescription?: string;
  variant?: 'default' | 'workspace';
  /** Optional expandable-row support for parent/child workspaces. */
  isRowExpanded?: (row: T) => boolean;
  renderExpandedRow?: (row: T) => ReactNode | null;
}) {
  const isWorkspace = variant === 'workspace';
  const hasExpandedRows =
    Boolean(renderExpandedRow) &&
    data.some((row) => Boolean(isRowExpanded?.(row)));

  if (data.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        variant={isWorkspace ? 'workspace' : 'default'}
      />
    );
  }

  return (
    <div className={isWorkspace ? 'table-wrap table-wrap-workspace' : 'table-wrap'}>
      <table
        className={[
          'data-table',
          isWorkspace ? 'data-table-workspace' : '',
          hasExpandedRows ? 'data-table-has-expanded' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {columns.some((column) => column.width) ? (
          <colgroup>
            {columns.map((column) => (
              <col
                key={column.key}
                className={column.className}
                style={column.width ? { width: column.width } : undefined}
              />
            ))}
          </colgroup>
        ) : null}
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope={isWorkspace ? 'col' : undefined}
                className={column.className}
                style={{ textAlign: column.align ?? 'left' }}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row) => {
            const expanded =
              Boolean(renderExpandedRow) && Boolean(isRowExpanded?.(row));
            return (
              <Fragment key={rowKey(row)}>
                <tr>
                  {columns.map((column, columnIndex) => (
                    <td
                      key={column.key}
                      className={`${columnIndex === 0 ? 'record-primary-cell' : ''}${column.className ? ` ${column.className}` : ''}`.trim()}
                      data-label={isWorkspace ? column.dataLabel ?? column.header : undefined}
                      style={{ textAlign: column.align ?? 'left' }}
                      title={column.title?.(row)}
                    >
                      {column.render(row)}
                    </td>
                  ))}
                </tr>
                {expanded ? (
                  <tr className="data-table-expanded-row">
                    <td
                      className="data-table-expanded-cell"
                      colSpan={columns.length}
                      data-label=""
                    >
                      {renderExpandedRow?.(row) ?? null}
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export type ActionTone =
  | 'neutral'
  | 'view'
  | 'primary'
  | 'success'
  | 'warning'
  | 'danger'
  | 'delete';

export interface ActionItem {
  label: string;
  onClick: () => void;
  tone?: ActionTone;
  icon?: IconName;
  disabled?: boolean;
}

/** Compact row actions with a neutral overflow menu for secondary actions. */
export function RowActions({
  items,
  visibleCount = 2,
  align = 'right',
}: {
  items: ActionItem[];
  visibleCount?: number;
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const visibleItems = items.slice(0, visibleCount);
  const overflowItems = items.slice(visibleCount);

  useEffect(() => {
    if (!open || overflowItems.length === 0) {
      return;
    }
    function handlePointerDown(event: PointerEvent): void {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, overflowItems.length]);

  function renderAction(item: ActionItem, inMenu = false): ReactNode {
    return (
      <button
        key={`${item.label}-${inMenu ? 'menu' : 'inline'}`}
        type="button"
        role={inMenu ? 'menuitem' : undefined}
        className={`button button-small row-action${item.tone ? ` row-action-${item.tone}` : ''}`}
        title={item.label}
        aria-label={item.label}
        disabled={item.disabled}
        onClick={() => {
          setOpen(false);
          item.onClick();
        }}
      >
        {item.icon ? <Icon name={item.icon} size={14} /> : null}
        <span>{item.label}</span>
      </button>
    );
  }

  return (
    <div
      ref={rootRef}
      className={`row-actions${align === 'right' ? ' row-actions-right' : ''}`}
    >
      {visibleItems.map((item) => renderAction(item))}
      {overflowItems.length > 0 ? (
        <div className="action-menu">
          <button
            ref={triggerRef}
            type="button"
            className="button button-small row-action row-action-neutral action-menu-trigger"
            title={t("အခြား လုပ်ဆောင်ချက်များ")}
            aria-label={t("အခြား လုပ်ဆောင်ချက်များ")}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-controls={menuId}
            onClick={() => setOpen((current) => !current)}
          >
            <span aria-hidden="true" className="action-menu-glyph">⋯</span>
          </button>
          <div
            id={menuId}
            className="action-menu-popover"
            role="menu"
            hidden={!open}
          >
            {overflowItems.map((item) => renderAction(item, true))}
          </div>
        </div>
      ) : null}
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
  variant = 'default',
}: {
  pagination: PaginationMeta;
  onPageChange: (page: number) => void;
  disabled?: boolean;
  variant?: 'default' | 'workspace';
}) {
  const start =
    pagination.total === 0
      ? 0
      : (pagination.page - 1) * pagination.limit + 1;
  const end = Math.min(pagination.page * pagination.limit, pagination.total);
  const pages = visiblePages(pagination.page, pagination.totalPages);

  return (
    <div className={`pagination${variant === 'workspace' ? ' pagination-workspace' : ''}`}>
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
  const defaultDrawerWidth = wide ? 720 : 560;
  const [drawerWidth, setDrawerWidth] = useState<number | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startWidth: number;
  } | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) {
      return;
    }

    setDrawerWidth(null);
    dragRef.current = null;
    document.body.classList.remove('is-resizing-drawer');

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        onCloseRef.current();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    const scrollLock = acquireScrollLock();

    return () => {
      releaseScrollLock(scrollLock);
      document.removeEventListener('keydown', handleKeyDown);
      setDrawerWidth(null);
      dragRef.current = null;
      document.body.classList.remove('is-resizing-drawer');
    };
  }, [open]);

  if (!open) {
    return null;
  }

  function clampDrawerWidth(width: number): number {
    const viewportWidth = window.innerWidth;
    const max = Math.min(viewportWidth * 0.85, 1100, viewportWidth);
    const min = Math.min(420, max);
    return Math.min(max, Math.max(min, width));
  }

  function currentDrawerWidth(): number {
    return drawerWidth ?? defaultDrawerWidth;
  }

  function handleResizePointerDown(
    event: ReactPointerEvent<HTMLDivElement>,
  ): void {
    if (window.matchMedia('(max-width: 640px)').matches) {
      return;
    }
    event.preventDefault();
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: currentDrawerWidth(),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    document.body.classList.add('is-resizing-drawer');
  }

  function handleResizePointerMove(
    event: ReactPointerEvent<HTMLDivElement>,
  ): void {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    setDrawerWidth(
      clampDrawerWidth(drag.startWidth + drag.startX - event.clientX),
    );
  }

  function handleResizePointerEnd(
    event: ReactPointerEvent<HTMLDivElement>,
  ): void {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragRef.current = null;
    document.body.classList.remove('is-resizing-drawer');
  }

  function handleResizeKeyDown(
    event: ReactKeyboardEvent<HTMLDivElement>,
  ): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
      return;
    }
    event.preventDefault();
    const delta = event.key === 'ArrowLeft' ? 24 : -24;
    setDrawerWidth(clampDrawerWidth(currentDrawerWidth() + delta));
  }

  const modalStyle = {
    '--drawer-width': `${drawerWidth ?? defaultDrawerWidth}px`,
  } as CSSProperties;

  return (
    <div className="modal-overlay" onMouseDown={onClose}>
      <div
        className={`modal${wide ? ' modal-wide' : ''}`}
        style={modalStyle}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div
          className="modal-resize-handle"
          role="separator"
          aria-orientation="vertical"
          aria-label={t('ဘေးဘောင်အနိမ့် ချိန်ညှိရန်')}
          tabIndex={0}
          onPointerDown={handleResizePointerDown}
          onPointerMove={handleResizePointerMove}
          onPointerUp={handleResizePointerEnd}
          onPointerCancel={handleResizePointerEnd}
          onLostPointerCapture={handleResizePointerEnd}
          onKeyDown={handleResizeKeyDown}
        />
        <div className="modal-header">
          <h2 id={titleId}>{title}</h2>
          <button
            type="button"
            className="button button-ghost button-icon modal-close"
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

export interface SearchableSelectOption {
  value: string;
  label: string;
  /** Extra case-insensitive search text, such as a code or username. */
  searchText?: string;
  disabled?: boolean;
}

/**
 * Accessible, client-side filterable select. Options are filtered locally, so
 * it works with the scoped directory data already loaded by Organization.
 */
export function SearchableSelect({
  id,
  value,
  onChange,
  options,
  placeholder = t('ရွေးချယ်ပါ'),
  noOptionsLabel = t('ရွေးချယ်စရာ မရှိပါ'),
  noResultsLabel = t('ကိုက်ညီမှု မရှိပါ'),
  clearLabel = t('ရွေးချယ်မှု ရှင်းလင်းရန်'),
  disabled = false,
  required = false,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  options: SearchableSelectOption[];
  placeholder?: string;
  noOptionsLabel?: string;
  noResultsLabel?: string;
  clearLabel?: string;
  disabled?: boolean;
  required?: boolean;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLLIElement | null>>([]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const listId = `${id}-listbox`;

  const selected = options.find((option) => option.value === value) ?? null;
  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    if (!needle) {
      return options;
    }
    return options.filter((option) =>
      `${option.label} ${option.searchText ?? ''}`
        .toLocaleLowerCase()
        .includes(needle),
    );
  }, [options, query]);

  const optionKey = options.map((option) => option.value).join('|');

  useEffect(() => {
    const firstEnabled = filtered.findIndex((option) => !option.disabled);
    setActiveIndex(firstEnabled >= 0 ? firstEnabled : 0);
  }, [query, open, optionKey]);

  useEffect(() => {
    if (!open) {
      return;
    }
    optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    function handlePointerDown(event: PointerEvent): void {
      if (
        rootRef.current &&
        !rootRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
        setQuery('');
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open]);

  function focusInput(): void {
    inputRef.current?.focus();
  }

  function close(): void {
    setOpen(false);
    setQuery('');
  }

  function selectOption(option: SearchableSelectOption): void {
    if (option.disabled) {
      return;
    }
    onChange(option.value);
    close();
    focusInput();
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLInputElement>): void {
    if (disabled) {
      return;
    }

    if (event.key === 'Escape') {
      if (open) {
        event.preventDefault();
        event.stopPropagation();
        close();
        focusInput();
      }
      return;
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const selectable = filtered.flatMap((option, index) =>
        option.disabled ? [] : [index],
      );
      if (selectable.length === 0) {
        return;
      }
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      setActiveIndex((current) => {
        const position = selectable.indexOf(current);
        if (position === -1) {
          return delta > 0 ? selectable[0] : selectable[selectable.length - 1];
        }
        const next = (position + delta + selectable.length) % selectable.length;
        return selectable[next];
      });
      return;
    }

    if (event.key === 'Home' || event.key === 'End') {
      if (!open) {
        return;
      }
      const selectable = filtered.flatMap((option, index) =>
        option.disabled ? [] : [index],
      );
      if (selectable.length === 0) {
        return;
      }
      event.preventDefault();
      setActiveIndex(
        event.key === 'Home' ? selectable[0] : selectable[selectable.length - 1],
      );
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const option = filtered[activeIndex];
      if (option && !option.disabled) {
        selectOption(option);
      }
    }
  }

  const activeDescendant =
    open && filtered.length > 0 ? `${id}-option-${activeIndex}` : undefined;

  return (
    <div
      ref={rootRef}
      className="searchable-select"
      onBlur={(event) => {
        if (
          !event.currentTarget.contains(event.relatedTarget as Node | null)
        ) {
          close();
        }
      }}
    >
      <div
        className={`searchable-select-control${disabled ? ' is-disabled' : ''}`}
      >
        <input
          ref={inputRef}
          id={id}
          type="text"
          className="searchable-select-input"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeDescendant}
          aria-required={required || undefined}
          autoComplete="off"
          disabled={disabled}
          value={open ? query : selected?.label ?? ''}
          placeholder={placeholder}
          onFocus={() => {
            if (!disabled) {
              setOpen(true);
            }
          }}
          onClick={() => {
            if (!disabled) {
              setOpen(true);
            }
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
        />
        {value && !disabled ? (
          <button
            type="button"
            className="searchable-select-clear"
            aria-label={clearLabel}
            title={clearLabel}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              onChange('');
              close();
              focusInput();
            }}
          >
            ×
          </button>
        ) : null}
      </div>
      {open ? (
        <ul
          id={listId}
          className="searchable-select-menu"
          role="listbox"
          aria-label={placeholder}
        >
          {options.length === 0 ? (
            <li className="searchable-select-empty" role="status">
              {noOptionsLabel}
            </li>
          ) : filtered.length === 0 ? (
            <li className="searchable-select-empty" role="status">
              {noResultsLabel}
            </li>
          ) : (
            filtered.map((option, index) => (
              <li
                key={option.value}
                id={`${id}-option-${index}`}
                ref={(node) => {
                  optionRefs.current[index] = node;
                }}
                className={`searchable-select-option${
                  index === activeIndex ? ' is-active' : ''
                }`}
                role="option"
                aria-selected={option.value === value}
                aria-disabled={option.disabled || undefined}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => selectOption(option)}
              >
                {option.label}
              </li>
            ))
          )}
        </ul>
      ) : null}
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
  variant = 'default',
}: {
  children: ReactNode;
  actions?: ReactNode;
  variant?: 'default' | 'workspace';
}) {
  return (
    <div
      className={`filter-bar${variant === 'workspace' ? ' filter-bar-workspace' : ''}`}
    >
      <div className="filter-fields">{children}</div>
      {actions ? <div className="filter-actions">{actions}</div> : null}
    </div>
  );
}

export function TableSkeleton({
  rows = 5,
  columns = 4,
  variant = 'default',
}: {
  rows?: number;
  columns?: number;
  variant?: 'default' | 'workspace';
}) {
  return (
    <div
      className={`table-skeleton${variant === 'workspace' ? ' table-skeleton-workspace' : ''}`}
      aria-label={COPY.loadingRecords}
      role="status"
    >
      {Array.from({ length: rows }, (_, rowIndex) => (
        <div
          className="table-skeleton-row"
          key={rowIndex}
          style={{ '--skeleton-columns': columns } as CSSProperties}
        >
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
  variant = 'default',
}: {
  error: string | null;
  onRetry?: () => void;
  variant?: 'default' | 'workspace';
}) {
  if (!error) {
    return null;
  }

  const isWorkspace = variant === 'workspace';

  return (
    <div
      className={isWorkspace ? 'notice-stack' : undefined}
      style={isWorkspace ? undefined : { marginBottom: '1rem' }}
    >
      <Alert variant="error" title={COPY.loadErrorTitle}>{error}</Alert>
      {onRetry ? (
        <button
          type="button"
          className="button button-secondary"
          onClick={onRetry}
          style={isWorkspace ? undefined : { marginTop: '0.75rem' }}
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
