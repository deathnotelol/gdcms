import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import {
  Alert,
  EmptyState,
  ErrorNotice,
  Icon,
  PageHeader,
  Pagination,
  TableSkeleton,
} from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { getErrorMessage } from '../../lib/api';
import { buildDateRangeQuery, formatUtcDateTime, validateDateRange } from '../../lib/date';
import { t } from '../../lib/i18n';
import type { PaginationMeta } from '../../types/api';
import { AccessDeniedPage } from '../AccessDeniedPage';
import {
  securityApi,
  type AuditExportRow,
  type AuditTrailRow,
  type IntegrityCheckRow,
  type SecurityEventRow,
  type SecurityListQuery,
  type SecurityPage,
  type SecurityRuleRow,
} from '../../services/securityApi';

type WorkspaceTab = 'overview' | 'events' | 'rules' | 'audit' | 'exports' | 'integrity';

const PAGE_SIZE = 20;

function StatusText({ value }: { value: string }) {
  const tone =
    value === 'critical' || value === 'failed' || value === 'open'
      ? 'danger'
      : value === 'high' || value === 'investigating'
        ? 'warning'
        : value === 'passed' || value === 'resolved' || value === 'completed'
          ? 'success'
          : 'neutral';
  return <span className={`badge badge-${tone}`}>{value.replaceAll('_', ' ')}</span>;
}

function DataTableFrame({ children }: { children: ReactNode }) {
  return <div className="table-wrap"><table className="data-table">{children}</table></div>;
}

export function SecurityPage() {
  const { session } = useAuth();
  const role = session?.user.roleCode;
  const isAdmin = role === 'system_administrator';
  const isExecutive = role === 'executive_officer';
  const isAssistantSecretary = role === 'assistant_secretary';
  const canReadSecurity = isAdmin || isExecutive || isAssistantSecretary;
  const canReadRules = isAdmin || isExecutive;
  const canReadIntegrity = isAdmin || isExecutive;

  const [tab, setTab] = useState<WorkspaceTab>('overview');
  const [page, setPage] = useState(1);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const dateRange = useMemo(() => validateDateRange({ fromDate, toDate }), [fromDate, toDate]);
  const [reloadToken, setReloadToken] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [events, setEvents] = useState<SecurityPage<SecurityEventRow> | null>(null);
  const [rules, setRules] = useState<SecurityPage<SecurityRuleRow> | null>(null);
  const [auditTrail, setAuditTrail] = useState<SecurityPage<AuditTrailRow> | null>(null);
  const [exports, setExports] = useState<SecurityPage<AuditExportRow> | null>(null);
  const [checks, setChecks] = useState<SecurityPage<IntegrityCheckRow> | null>(null);
  const [exportFormat, setExportFormat] = useState<'json' | 'csv'>('csv');
  const [exportReason, setExportReason] = useState('');
  const [exportBusy, setExportBusy] = useState(false);
  const [integrityBusy, setIntegrityBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const query: SecurityListQuery = useMemo(() => ({ page, limit: PAGE_SIZE, ...buildDateRangeQuery({ fromDate, toDate }) }), [page, fromDate, toDate]);

  const reload = useCallback(() => setReloadToken((value) => value + 1), []);

  useEffect(() => {
    if (!canReadSecurity) return;
    const controller = new AbortController();
    let active = true;
    if (dateRange.error) {
      setError(dateRange.error);
      setLoading(false);
      return () => controller.abort();
    }
    setLoading(true);
    setError(null);
    setActionMessage(null);

    const requests: Promise<unknown>[] = [
      securityApi.events(query, controller.signal).then((value) => {
        if (active) setEvents(value);
      }),
      securityApi.exports(query, controller.signal).then((value) => {
        if (active) setExports(value);
      }),
    ];
    if (canReadRules) {
      requests.push(securityApi.rules({ ...query, action: 'block' }, controller.signal).then((value) => {
        if (active) setRules(value);
      }));
    } else {
      setRules(null);
    }
    if (canReadIntegrity) {
      requests.push(securityApi.integrityChecks(query, controller.signal).then((value) => {
        if (active) setChecks(value);
      }));
    } else {
      setChecks(null);
    }

    Promise.all(requests)
      .catch((caught: unknown) => {
        if (active && !controller.signal.aborted) setError(getErrorMessage(caught));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [canReadSecurity, canReadRules, canReadIntegrity, query, reloadToken, dateRange.error]);

  if (!canReadSecurity) return <AccessDeniedPage />;

  const tabs: { id: WorkspaceTab; label: string; available: boolean }[] = [
    { id: 'overview', label: t('ဝင်ရောက်ခွင့် အကျဉ်းချုပ်'), available: true },
    { id: 'events', label: t('Security Events'), available: true },
    { id: 'audit', label: t('Audit Trail'), available: true },
    { id: 'rules', label: t('BLOCK Rules'), available: canReadRules },
    { id: 'exports', label: t('Audit Exports'), available: true },
    { id: 'integrity', label: t('Integrity Checks'), available: canReadIntegrity },
  ];

  const activeData = tab === 'events' ? events : tab === 'audit' ? auditTrail : tab === 'rules' ? rules : tab === 'exports' ? exports : checks;
  const paginationSource = activeData?.pagination;
  const pagination: PaginationMeta = {
    page: paginationSource?.page ?? page,
    limit: paginationSource?.limit ?? PAGE_SIZE,
    total: paginationSource?.total ?? 0,
    totalPages: paginationSource?.totalPages ?? 1,
    hasPreviousPage: paginationSource?.hasPreviousPage ?? false,
    hasNextPage: paginationSource?.hasNextPage ?? false,
  };

  async function createExport() {
    if (exportReason.trim().length < 3) {
      setError(t('Export ပြုလုပ်ရသည့် အကြောင်းပြချက် အနည်းဆုံး ၃ လုံး ထည့်ပါ။'));
      return;
    }
    setExportBusy(true);
    setError(null);
    setActionMessage(null);
    try {
      const result = await securityApi.createExport({ format: exportFormat, reason: exportReason.trim(), limit: 100, ...buildDateRangeQuery({ fromDate, toDate }) });
      const fileContent = exportFormat === 'csv' ? (result.content ?? '') : JSON.stringify(result.records, null, 2);
      const fileBlob = new Blob([fileContent], { type: exportFormat === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8' });
      const fileUrl = URL.createObjectURL(fileBlob);
      const anchor = document.createElement('a');
      anchor.href = fileUrl;
      anchor.download = `${result.log.export_number}.${exportFormat}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
      setExportReason('');
      setActionMessage(t('Audit Export တောင်းဆိုမှု ပြီးဆုံးပါပြီ။ မှတ်တမ်းအမှတ် {p0}၊ Records {p1}', {
        p0: result.log.export_number,
        p1: result.log.record_count,
      }));
      reload();
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setExportBusy(false);
    }
  }

  async function runIntegrityCheck() {
    setIntegrityBusy(true);
    setError(null);
    setActionMessage(null);
    try {
      const result = await securityApi.runIntegrityCheck();
      setActionMessage(t('Integrity Check ပြီးဆုံးပါပြီ။ Status: {p0} · စစ်ဆေးထားသော Records: {p1}', {
        p0: result.status,
        p1: result.records_checked,
      }));
      reload();
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setIntegrityBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow={t('စနစ် စီမံခန့်ခွဲမှု')}
        title={t('ကြီးကြပ်ရေးနှင့် စာရင်းစစ်')}
        description={t('Security Events၊ BLOCK Rules၊ Audit Exports နှင့် Audit Integrity ကို စောင့်ကြည့်ရန်။')}
        actions={
          <button type="button" className="button button-secondary" onClick={reload} disabled={loading}>
            <Icon name="refresh" size={15} /> {t('ပြန်လည်ရယူရန်')}
          </button>
        }
      />

      <Alert variant="info" title={t('လုံခြုံရေး အာမခံချက်')}>
        {t('ဤမျက်နှာပြင်သည် ကြည့်ရှုခြင်းနှင့် ခွင့်ပြုထားသော စာရင်းစစ်လုပ်ဆောင်ချက်များအတွက်သာ ဖြစ်သည်။ Role၊ Department/Section Scope နှင့် Classification ကို Backend ကသာ အတည်ပြုပါသည်။')}
      </Alert>

      <div className="module-grid" style={{ margin: '1rem 0' }}>
        <div className="field"><label htmlFor="security-from-date">{t('စတင်ရက်')}</label><input id="security-from-date" type="date" value={fromDate} onChange={(event) => { setFromDate(event.target.value); setPage(1); }} /></div>
        <div className="field"><label htmlFor="security-to-date">{t('ဆုံးရက်')}</label><input id="security-to-date" type="date" value={toDate} onChange={(event) => { setToDate(event.target.value); setPage(1); }} /></div>
        <div className="record-actions" style={{ alignItems: 'end' }}><button type="button" className="button button-secondary" onClick={() => { setFromDate(''); setToDate(''); setPage(1); }}>{t('ရက်စွဲ ရှင်းလင်းရန်')}</button></div>
      </div>
      {dateRange.error ? <Alert variant="error">{dateRange.error}</Alert> : null}

      <div className="record-actions" role="tablist" aria-label={t('Security workspace')}>
        {tabs.filter((item) => item.available).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={tab === item.id ? 'button button-primary' : 'button button-secondary'}
            onClick={() => { setTab(item.id); setPage(1); }}
          >
            {item.label}
          </button>
        ))}
      </div>

      <ErrorNotice error={error} onRetry={reload} />
      {actionMessage ? <Alert variant="success">{actionMessage}</Alert> : null}

      {tab === 'overview' ? (
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">{t('ဝင်ရောက်ခွင့်နှင့် လုံခြုံရေး အခြေခံမူ')}</h2>
              <p className="card-subtitle">{t('သတ်မှတ်ထားသော Role များနှင့် သီးခြားစစ်ဆေးသည့် လုံခြုံရေးအလွှာများ။')}</p>
            </div>
            <Icon name="shield" />
          </div>
          <div className="card-body">
            <DataTableFrame>
              <thead><tr><th>{t('အခန်းကဏ္ဍ')}</th><th>{t('အဓိကတာဝန်')}</th><th>{t('ကန့်သတ်ချက်')}</th></tr></thead>
              <tbody>
                <tr><td>System Administrator</td><td>{t('စနစ်တပ်ဆင်မှုနှင့် စီမံခန့်ခွဲမှု')}</td><td>{t('Top Secret အကြောင်းအရာကို ဝင်မကြည့်နိုင်ပါ။')}</td></tr>
                <tr><td>Executive Officer</td><td>{t('ဌာနအားလုံးကို ဖတ်ရှုကြီးကြပ်ခြင်း')}</td><td>{t('Top Secret ကို အတည်ပြုထားသော မူဝါဒအရသာ ဖတ်ရှုနိုင်သည်။')}</td></tr>
                <tr><td>Assistant Secretary</td><td>{t('သတ်မှတ်ထားသော ဌာနအတွင်း စီမံခန့်ခွဲမှု')}</td><td>{t('မိမိဌာန၏ Scope အတွင်းသာ။')}</td></tr>
              </tbody>
            </DataTableFrame>
            <div className="module-grid" style={{ marginTop: '1rem' }}>
              <Alert variant="info" title={t('Role')}>{t('လုပ်ဆောင်ချက်အမျိုးအစားကို သတ်မှတ်သည်။')}</Alert>
              <Alert variant="info" title={t('Scope')}>{t('Department၊ Section နှင့် Case အလိုက် ကန့်သတ်သည်။')}</Alert>
              <Alert variant="info" title={t('Classification')}>{t('လျှို့ဝှက်အဆင့်ကို သီးခြားစစ်ဆေးသည်။')}</Alert>
              <Alert variant="warning" title={t('BLOCK Rules')}>{t('ခွင့်ပြုထားသော လုပ်ဆောင်ချက်ကို ထပ်မံပိတ်ပင်နိုင်သော်လည်း ခွင့်ပြုချက် မပေးနိုင်ပါ။')}</Alert>
            </div>
            <p className="field-hint" style={{ marginTop: '1rem' }}>
              {t('Audit Trail ဖတ်ရှုမှုကို သီးခြား Read-only API တည်ဆောက်ပြီးနောက် ထည့်သွင်းပါမည်။')}
            </p>
          </div>
        </section>
      ) : null}

      {tab === 'events' ? (
        <section className="card">
          <div className="card-header"><div><h2 className="card-title">{t('Security Events')}</h2><p className="card-subtitle">{t('လုံခြုံရေးဖြစ်ရပ်များနှင့် ၎င်းတို့၏ လက်ရှိအခြေအနေ။')}</p></div></div>
          {loading ? <TableSkeleton rows={6} columns={6} /> : events?.data.length ? (
            <DataTableFrame><thead><tr><th>ID</th><th>{t('ဖြစ်ရပ်')}</th><th>{t('ပြင်းထန်မှု')}</th><th>{t('အခြေအနေ')}</th><th>{t('ဖြစ်ပွားမှု')}</th><th>{t('နောက်ဆုံးတွေ့ရှိချိန်')}</th></tr></thead>
              <tbody>{events.data.map((event) => <tr key={event.id}><td>{event.id}</td><td><strong>{event.event_type}</strong><div className="cell-muted">{event.reason}</div></td><td><StatusText value={event.severity} /></td><td><StatusText value={event.status} /></td><td>{event.occurrence_count}</td><td>{formatUtcDateTime(event.last_seen_at)}</td></tr>)}</tbody>
            </DataTableFrame>
          ) : <EmptyState title={t('Security Event မရှိသေးပါ')} description={t('သတ်မှတ်ထားသော Scope အတွင်း ဖြစ်ရပ်မှတ်တမ်း မတွေ့ပါ။')} />}
          <Pagination pagination={pagination} onPageChange={setPage} />
        </section>
      ) : null}


      {tab === 'audit' ? (
        <section className="card">
          <div className="card-header"><div><h2 className="card-title">{t('Audit Trail')}</h2><p className="card-subtitle">{t('ပြင်ဆင်မှုများနှင့် လုပ်ဆောင်မှုများ၏ Read-only မှတ်တမ်း။ Sensitive values များကို Backend မှ ဖယ်ရှား/ဖုံးကွယ်ထားသည်။')}</p></div></div>
          {loading ? <TableSkeleton rows={6} columns={6} /> : auditTrail?.data.length ? (
            <DataTableFrame><thead><tr><th>ID</th><th>{t('လုပ်ဆောင်ချက်')}</th><th>{t('အချက်အလက်အမျိုးအစား')}</th><th>{t('Record ID')}</th><th>{t('အသုံးပြုသူ ID')}</th><th>{t('ဖော်ပြချက်')}</th><th>{t('ရက်စွဲ')}</th></tr></thead>
              <tbody>{auditTrail.data.map((item) => <tr key={item.id}><td>{item.id}</td><td><strong>{item.action}</strong></td><td>{item.entity_type}</td><td>{item.entity_id ?? '—'}</td><td>{item.user_id ?? '—'}</td><td>{item.description ?? '—'}</td><td>{formatUtcDateTime(item.created_at)}</td></tr>)}</tbody>
            </DataTableFrame>
          ) : <EmptyState title={t('Audit မှတ်တမ်း မရှိသေးပါ')} description={t('ရွေးချယ်ထားသော ရက်စွဲနှင့် Scope အတွင်း မှတ်တမ်း မတွေ့ပါ။')} />}
          <Pagination pagination={pagination} onPageChange={setPage} />
        </section>
      ) : null}

      {tab === 'rules' ? (
        <section className="card">
          <div className="card-header"><div><h2 className="card-title">{t('Security BLOCK Rules')}</h2><p className="card-subtitle">{t('စည်းမျဉ်းများသည် ထပ်ဆောင်း Deny-only ကာကွယ်မှုဖြစ်သည်။')}</p></div></div>
          {loading ? <TableSkeleton rows={6} columns={6} /> : rules?.data.length ? (
            <DataTableFrame><thead><tr><th>{t('ကုဒ်')}</th><th>{t('စည်းမျဉ်း')}</th><th>{t('ဖြစ်ရပ်အမျိုးအစား')}</th><th>{t('Action')}</th><th>{t('အခြေအနေ')}</th><th>{t('Trigger')}</th></tr></thead>
              <tbody>{rules.data.map((rule) => <tr key={rule.id}><td>{rule.code}</td><td><strong>{rule.name}</strong><div className="cell-muted">{rule.description ?? '—'}</div></td><td>{rule.event_type}</td><td><StatusText value={rule.action} /></td><td><StatusText value={rule.is_active ? 'active' : 'inactive'} /></td><td>{rule.trigger_count}</td></tr>)}</tbody>
            </DataTableFrame>
          ) : <EmptyState title={t('Security Rule မရှိသေးပါ')} description={t('သတ်မှတ်ထားသော စည်းမျဉ်းများ မတွေ့ပါ။')} />}
          <Pagination pagination={pagination} onPageChange={setPage} />
          <div className="card-body"><Alert variant="warning">{t('Rule အသစ်ဖန်တီးခြင်းနှင့် ပြင်ဆင်ခြင်းကို Backend မူဝါဒအတိုင်း System Administrator သာ လုပ်ဆောင်နိုင်သည်။ ဤပထမ UI အဆင့်တွင် စာရင်းကို ဖတ်ရှုနိုင်ရန်သာ ချိတ်ဆက်ထားသည်။')}</Alert></div>
        </section>
      ) : null}

      {tab === 'exports' ? (
        <section className="card">
          <div className="card-header"><div><h2 className="card-title">{t('Audit Exports')}</h2><p className="card-subtitle">{t('အကြောင်းပြချက်ဖြင့် မှတ်တမ်းတင်ထားသော ထုတ်ယူမှုများ။')}</p></div></div>
          <div className="card-body">
            <div className="module-grid">
              <div className="field"><label htmlFor="audit-export-format">{t('ဖိုင်ပုံစံ')}</label><select id="audit-export-format" value={exportFormat} onChange={(event) => setExportFormat(event.target.value as 'json' | 'csv')}><option value="csv">CSV</option><option value="json">JSON</option></select></div>
              <div className="field"><label htmlFor="audit-export-reason">{t('ထုတ်ယူရသည့် အကြောင်းပြချက်')}</label><input id="audit-export-reason" value={exportReason} onChange={(event) => setExportReason(event.target.value)} maxLength={500} placeholder={t('အကြောင်းပြချက် ထည့်ပါ')} /></div>
            </div>
            <div className="record-actions" style={{ marginTop: '.75rem' }}><button type="button" className="button button-primary" onClick={createExport} disabled={exportBusy || exportReason.trim().length < 3}>{exportBusy ? t('လုပ်ဆောင်နေသည်…') : t('Audit Export ပြုလုပ်ရန်')}</button></div>
          </div>
          {loading ? <TableSkeleton rows={5} columns={5} /> : exports?.data.length ? (
            <DataTableFrame><thead><tr><th>{t('Export အမှတ်')}</th><th>{t('Format')}</th><th>{t('အခြေအနေ')}</th><th>{t('Records')}</th><th>{t('ရက်စွဲ')}</th></tr></thead>
              <tbody>{exports.data.map((item) => <tr key={item.id}><td>{item.export_number}</td><td>{item.format.toUpperCase()}</td><td><StatusText value={item.status} /></td><td>{item.record_count}</td><td>{formatUtcDateTime(item.exported_at)}</td></tr>)}</tbody>
            </DataTableFrame>
          ) : <EmptyState title={t('Audit Export မှတ်တမ်း မရှိသေးပါ')} description={t('Export တောင်းဆိုမှုများကို ဤနေရာတွင် ပြသပါမည်။')} />}
          <Pagination pagination={pagination} onPageChange={setPage} />
        </section>
      ) : null}

      {tab === 'integrity' ? (
        <section className="card">
          <div className="card-header"><div><h2 className="card-title">{t('Audit Integrity Checks')}</h2><p className="card-subtitle">{t('Audit Log များ၏ Hash Integrity ကို စစ်ဆေးခြင်း။')}</p></div></div>
          {isAdmin ? <div className="card-body"><button type="button" className="button button-primary" onClick={runIntegrityCheck} disabled={integrityBusy}>{integrityBusy ? t('စစ်ဆေးနေသည်…') : t('ယခု စစ်ဆေးရန်')}</button></div> : <div className="card-body"><Alert variant="info">{t('Integrity Check အသစ်လုပ်ဆောင်ခွင့်ကို System Administrator သာ ရရှိပါသည်။')}</Alert></div>}
          {loading ? <TableSkeleton rows={5} columns={5} /> : checks?.data.length ? (
            <DataTableFrame><thead><tr><th>ID</th><th>{t('အမျိုးအစား')}</th><th>{t('အခြေအနေ')}</th><th>{t('စစ်ဆေးထားသော Records')}</th><th>{t('မကိုက်ညီမှု')}</th><th>{t('ပြီးဆုံးချိန်')}</th></tr></thead>
              <tbody>{checks.data.map((check) => <tr key={check.id}><td>{check.id}</td><td>{check.trigger}</td><td><StatusText value={check.status} /></td><td>{check.records_checked}</td><td>{check.mismatch_count}</td><td>{formatUtcDateTime(check.completed_at)}</td></tr>)}</tbody>
            </DataTableFrame>
          ) : <EmptyState title={t('Integrity Check မှတ်တမ်း မရှိသေးပါ')} description={t('စစ်ဆေးမှုရလဒ်များကို ဤနေရာတွင် ပြသပါမည်။')} />}
          <Pagination pagination={pagination} onPageChange={setPage} />
        </section>
      ) : null}
    </>
  );
}
