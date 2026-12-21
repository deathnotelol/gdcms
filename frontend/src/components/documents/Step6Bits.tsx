import type { ReactNode } from 'react';

import { Alert, Badge, Field } from '../ui';
import { classificationLabel } from '../../lib/case-management';
import { COPY, t } from '../../lib/i18n';
import { formatUtcDateTime, validateDateRange } from '../../lib/date';
import { formatRoleLabel } from '../../lib/navigation';
import {
  canDownloadStep6,
  classificationVariant,
  documentStatusLabel,
  documentStatusVariant,
  letterStatusLabel,
  letterStatusVariant,
  ocrStatusLabel,
  ocrStatusVariant,
  step6UserPrimary,
  step6UserSecondary,
} from '../../lib/step6';
import type {
  DocumentStatus,
  IncomingLetterStatus,
  OcrStatus,
  SafeStep6User,
  SecurityClassification,
} from '../../types/documents';

export function ClassificationBadge({
  classification,
}: {
  classification: SecurityClassification;
}) {
  if (classification === 'top_secret') {
    return (
      <span className="badge badge-critical">
        {classificationLabel(classification)}
      </span>
    );
  }
  return (
    <Badge variant={classificationVariant(classification)}>
      {classificationLabel(classification)}
    </Badge>
  );
}

export function OcrStatusBadge({ status }: { status: OcrStatus }) {
  return (
    <Badge variant={ocrStatusVariant(status)}>{ocrStatusLabel(status)}</Badge>
  );
}

export function LetterStatusBadge({
  status,
}: {
  status: IncomingLetterStatus;
}) {
  return (
    <Badge variant={letterStatusVariant(status)}>{letterStatusLabel(status)}</Badge>
  );
}

export function DocumentStatusBadge({ status }: { status: DocumentStatus }) {
  return (
    <Badge variant={documentStatusVariant(status)}>
      {documentStatusLabel(status)}
    </Badge>
  );
}

export function SafeStep6UserCell({
  user,
  fallback = COPY.unknown,
}: {
  user: SafeStep6User | null | undefined;
  fallback?: string;
}) {
  if (!user) {
    return <span className="cell-muted">{fallback}</span>;
  }
  return (
    <span className="cell-stack">
      <strong>{step6UserPrimary(user)}</strong>
      <span className="cell-muted">{step6UserSecondary(user)}</span>
    </span>
  );
}

export function Step6CellStack({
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

export function ClassificationNotice({
  roleCode,
  classification,
}: {
  roleCode: string | null | undefined;
  classification?: SecurityClassification;
}) {
  const downloadAllowed = classification
    ? canDownloadStep6(roleCode, classification)
    : canDownloadStep6(roleCode, 'public');

  return (
    <Alert variant="info" title={COPY.classification}>
      {t(
        'Classification နှင့် download လုပ်ဆောင်ချက်များကို ဆာဗာမှ အတည်ပြုပါသည်။',
      )}
      {classification ? (
        <>
          {' '}
          {t('လက်ရှိ Classification')}: {classificationLabel(classification)}.{' '}
        </>
      ) : null}
      {downloadAllowed
        ? t('Download တိုင်းအတွက် အကြောင်းပြချက် မဖြစ်မနေ လိုအပ်ပါသည်။')
        : t('သင့် Role အတွက် download လုပ်ဆောင်ချက် ကန့်သတ်ထားပါသည်။')}
    </Alert>
  );
}

export function Step6ScopeNotice({
  roleCode,
}: {
  roleCode: string | null | undefined;
}) {
  if (roleCode === 'system_administrator') {
    return (
      <Alert variant="warning" title={formatRoleLabel('system_administrator')}>
        {t(
          'System Administrator သည် top_secret အရင်းအမြစ်များကို မကြည့်ရှုနိုင်ပါ။ ပုံမှန် လုပ်ဆောင်ချက်များနှင့် download လုပ်ဆောင်ချက်များကိုလည်း မပြုလုပ်နိုင်ပါ။',
        )}
      </Alert>
    );
  }
  if (roleCode === 'executive_officer') {
    return (
      <Alert variant="info" title={formatRoleLabel('executive_officer')}>
        {t(
          'Executive Officer သည် top_secret အရင်းအမြစ်များကို ဌာနဖြတ်ကျော် ကြည့်ရှုနိုင်ပါသည်။ ပုံမှန် လုပ်ဆောင်ချက်များနှင့် download လုပ်ဆောင်ချက်များကို မပြုလုပ်နိုင်ပါ။',
        )}
      </Alert>
    );
  }
  if (roleCode === 'assistant_secretary') {
    return (
      <Alert variant="info" title={formatRoleLabel('assistant_secretary')}>
        {t(
          'Assistant Secretary သည် သတ်မှတ်ထားသော Department အတွင်းရှိ top_secret အရင်းအမြစ်များကိုသာ ကြည့်ရှုနိုင်ပါသည်။',
        )}
      </Alert>
    );
  }
  if (roleCode === 'staff') {
    return (
      <Alert variant="info" title={formatRoleLabel('staff')}>
        {t(
          'Staff သည် top_secret စာရွက်စာတမ်းများကို download မလုပ်နိုင်ပါ။ တာဝန်ခွဲဝေမှုနှင့် Section နယ်နိမိတ်အတွင်းသာ လုပ်ဆောင်နိုင်ပါသည်။',
        )}
      </Alert>
    );
  }
  return (
    <Alert variant="info" title={COPY.restrictedByScope}>
      {t(
        'Department၊ Section၊ Case နှင့် Classification စည်းမျဉ်းများကို ဆာဗာမှ အတည်ပြုပါသည်။',
      )}
    </Alert>
  );
}

export function SecureFileNotice() {
  return (
    <Alert variant="warning" title={t('လုံခြုံသော ဖိုင်ဝင်ရောက်ခွင့်')}>
      {t(
        'ဖိုင် bytes ကို ခွင့်ပြုချက်ရှိသူသို့သာ backend မှတစ်ဆင့် ပေးပို့ပါသည်။ Preview နှင့် Download ကို သီးခြား စာရင်းစစ် မှတ်တမ်းတင်ပါသည်။',
      )}
    </Alert>
  );
}

export function Step6SectionTitle({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="step6-section-title">
      <div>
        <h2>{title}</h2>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      {actions ? <div className="record-actions">{actions}</div> : null}
    </div>
  );
}

export function Step6DetailGrid({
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

export interface Step6HistoryQuery {
  fromDate: string;
  toDate: string;
  page: number;
  limit: number;
}

const PAGE_LIMITS = [10, 20, 50, 100] as const;

export function Step6HistoryToolbar({
  query,
  onChange,
  onReset,
  onReload,
  actions,
}: {
  query: Step6HistoryQuery;
  onChange: (patch: Partial<Step6HistoryQuery>) => void;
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
        htmlFor="step6-history-from"
        error={validation.error}
      >
        <input
          id="step6-history-from"
          type="date"
          value={query.fromDate}
          onChange={(event) =>
            onChange({ fromDate: event.target.value, page: 1 })
          }
        />
      </Field>
      <Field label={COPY.toDate} htmlFor="step6-history-to">
        <input
          id="step6-history-to"
          type="date"
          value={query.toDate}
          onChange={(event) =>
            onChange({ toDate: event.target.value, page: 1 })
          }
        />
      </Field>
      <Field label={COPY.rowsPerPage} htmlFor="step6-history-limit">
        <select
          id="step6-history-limit"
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
        >
          {COPY.refresh}
        </button>
        <button
          type="button"
          className="button button-ghost button-small"
          onClick={onReset}
          disabled={
            !query.fromDate &&
            !query.toDate &&
            query.page === 1 &&
            query.limit === 20
          }
        >
          {COPY.clearDates}
        </button>
      </div>
    </div>
  );
}

export interface Step6TimelineItem {
  id: number;
  title: ReactNode;
  meta?: ReactNode;
  details?: ReactNode;
  createdAt: string;
}

export function Step6Timeline({ items }: { items: Step6TimelineItem[] }) {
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
            {item.meta ? (
              <div className="case-timeline-meta">{item.meta}</div>
            ) : null}
            {item.details ? (
              <div className="case-timeline-details">{item.details}</div>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}
