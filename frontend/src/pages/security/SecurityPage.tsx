import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';

import {
  Alert,
  EmptyState,
  ErrorNotice,
  Icon,
  Modal,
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

interface RuleDraft {
  code: string;
  name: string;
  description: string;
  event_type: string;
  severity: string;
  threshold_count: number;
  window_minutes: number;
  is_active: boolean;
  reason: string;
}

const EMPTY_RULE_DRAFT: RuleDraft = {
  code: '',
  name: '',
  description: '',
  event_type: 'authorization_denied',
  severity: 'high',
  threshold_count: 5,
  window_minutes: 15,
  is_active: true,
  reason: '',
};

const PAGE_SIZE = 20;
const AUDIT_FIELD_LABELS: Record<string, string> = {
  document_number: 'Document number',
  document_id: 'Document ID',
  document_version_id: 'Document version ID',
  version_number: 'Version',
  classification: 'Classification',
  document_classification: 'Document classification',
  version_classification: 'Version classification',
  access_mode: 'Access method',
  accessed_at: 'Access time',
  reason: 'Reason',
  original_filename: 'File name',
  status: 'Status',
  title: 'Title',
  case_number: 'Case number',
  case_file_number: 'Case File number',
  client_ip: 'Client IP Address',
  client_mac: 'MAC Address',
  client_hostname: 'Hostname',
  network_interface: 'FortiGate Interface / VLAN',
  vlan_id: 'VLAN ID',
  network_metadata_status: 'Network Metadata',
};

function auditDisplayEntries(values: Record<string, unknown> | null | undefined) {
  if (!values) return [];
  return Object.entries(values)
    .filter(([key, value]) => value !== null && value !== undefined && !/(storage|hash|path|uploaded_by|mime_type|file_size|ocr|source_of_truth|token|password|secret)/i.test(key))
    .map(([key, value]) => ({
      label: AUDIT_FIELD_LABELS[key] ?? key.replaceAll('_', ' '),
      value: key.endsWith('_at') ? formatUtcDateTime(String(value)) : typeof value === 'object' ? JSON.stringify(value) : String(value),
    }));
}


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
  const [auditDetail, setAuditDetail] = useState<AuditTrailRow | null>(null);
  const [auditDetailBusy, setAuditDetailBusy] = useState(false);
  const [exports, setExports] = useState<SecurityPage<AuditExportRow> | null>(null);
  const [checks, setChecks] = useState<SecurityPage<IntegrityCheckRow> | null>(null);
  const [exportFormat, setExportFormat] = useState<'json' | 'csv'>('csv');
  const [exportReason, setExportReason] = useState('');
  const [exportBusy, setExportBusy] = useState(false);
  const [integrityBusy, setIntegrityBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<SecurityRuleRow | null>(null);
  const [ruleDraft, setRuleDraft] = useState<RuleDraft>(EMPTY_RULE_DRAFT);
  const [ruleBusy, setRuleBusy] = useState(false);
  const [eventToUpdate, setEventToUpdate] = useState<SecurityEventRow | null>(null);
  const [eventStatusDraft, setEventStatusDraft] = useState('investigating');
  const [eventReasonDraft, setEventReasonDraft] = useState('');
  const [eventNotesDraft, setEventNotesDraft] = useState('');
  const [eventBusy, setEventBusy] = useState(false);

  const query: SecurityListQuery = useMemo(() => ({ page, limit: PAGE_SIZE, ...buildDateRangeQuery({ fromDate, toDate }) }), [page, fromDate, toDate]);

  const reload = useCallback(() => setReloadToken((value) => value + 1), []);

  useEffect(() => {
    if (!canReadSecurity || tab === 'overview') return;
    const controller = new AbortController();
    let active = true;
    if (dateRange.error) {
      setError(dateRange.error);
      setLoading(false);
      return () => controller.abort();
    }

    setLoading(true);
    setError(null);

    const request =
      tab === 'events'
        ? securityApi.events(query, controller.signal).then((value) => {
            if (active) setEvents(value);
          })
        : tab === 'audit'
          ? securityApi.auditTrail(query, controller.signal).then((value) => {
              if (active) setAuditTrail(value);
            })
          : tab === 'rules' && canReadRules
            ? securityApi.rules({ ...query, action: 'block' }, controller.signal).then((value) => {
                if (active) setRules(value);
              })
            : tab === 'exports'
              ? securityApi.exports(query, controller.signal).then((value) => {
                  if (active) setExports(value);
                })
              : tab === 'integrity' && canReadIntegrity
                ? securityApi.integrityChecks(query, controller.signal).then((value) => {
                    if (active) setChecks(value);
                  })
                : Promise.resolve();

    request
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
  }, [canReadSecurity, canReadRules, canReadIntegrity, tab, query, reloadToken, dateRange.error]);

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


  function openCreateRule() {
    setEditingRule(null);
    setRuleDraft(EMPTY_RULE_DRAFT);
    setRuleModalOpen(true);
  }

  function openEditRule(rule: SecurityRuleRow) {
    setEditingRule(rule);
    setRuleDraft({
      code: rule.code,
      name: rule.name,
      description: rule.description ?? '',
      event_type: rule.event_type,
      severity: rule.severity,
      threshold_count: rule.threshold_count,
      window_minutes: rule.window_minutes,
      is_active: rule.is_active,
      reason: '',
    });
    setRuleModalOpen(true);
  }

  async function saveRule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (ruleDraft.reason.trim().length < 3) return;
    setRuleBusy(true);
    setError(null);
    try {
      if (editingRule) {
        await securityApi.updateRule(editingRule.id, {
          name: ruleDraft.name.trim(),
          description: ruleDraft.description.trim() || undefined,
          severity: ruleDraft.severity,
          action: 'block',
          threshold_count: ruleDraft.threshold_count,
          window_minutes: ruleDraft.window_minutes,
          is_active: ruleDraft.is_active,
          reason: ruleDraft.reason.trim(),
        });
        setActionMessage(t('BLOCK Rule ကို ပြင်ဆင်ပြီး မှတ်တမ်းတင်ထားပါသည်။'));
      } else {
        await securityApi.createRule({
          code: ruleDraft.code.trim(),
          name: ruleDraft.name.trim(),
          description: ruleDraft.description.trim() || undefined,
          event_type: ruleDraft.event_type,
          severity: ruleDraft.severity,
          action: 'block',
          threshold_count: ruleDraft.threshold_count,
          window_minutes: ruleDraft.window_minutes,
          is_active: ruleDraft.is_active,
          reason: ruleDraft.reason.trim(),
        });
        setActionMessage(t('BLOCK Rule အသစ်ကို ဖန်တီးပြီး မှတ်တမ်းတင်ထားပါသည်။'));
      }
      setRuleModalOpen(false);
      reload();
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setRuleBusy(false);
    }
  }

  async function openAuditDetail(id: number) {
    setAuditDetailBusy(true);
    setError(null);
    try {
      const detail = await securityApi.auditTrailDetail(id);
      setAuditDetail(detail);
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setAuditDetailBusy(false);
    }
  }

  async function saveEventStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!eventToUpdate || eventReasonDraft.trim().length < 3) return;
    setEventBusy(true);
    setError(null);
    try {
      await securityApi.updateEventStatus(eventToUpdate.id, {
        status: eventStatusDraft,
        reason: eventReasonDraft.trim(),
        notes: eventNotesDraft.trim() || undefined,
      });
      setEventToUpdate(null);
      setEventReasonDraft('');
      setEventNotesDraft('');
      setActionMessage(t('Security Event အခြေအနေ ပြောင်းလဲမှုကို မှတ်တမ်းတင်ပြီးပါပြီ။'));
      reload();
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setEventBusy(false);
    }
  }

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
      const result = await securityApi.runIntegrityCheck(buildDateRangeQuery({ fromDate, toDate }));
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
        actions={tab !== 'overview' ? (
          <button type="button" className="button button-secondary" onClick={reload} disabled={loading}>
            <Icon name="refresh" size={15} /> {t('ပြန်လည်ရယူရန်')}
          </button>
        ) : undefined}
      />

      <Alert variant="info" title={t('လုံခြုံရေး အာမခံချက်')}>
        {t('ဤမျက်နှာပြင်သည် ကြည့်ရှုခြင်းနှင့် ခွင့်ပြုထားသော စာရင်းစစ်လုပ်ဆောင်ချက်များအတွက်သာ ဖြစ်သည်။ Role၊ Department/Section Scope နှင့် Classification ကို Backend ကသာ အတည်ပြုပါသည်။')}
      </Alert>

      {tab !== 'overview' ? (
        <>
          <div className="module-grid" style={{ margin: '1rem 0' }}>
            <div className="field"><label htmlFor="security-from-date">{t('စတင်ရက်')}</label><input id="security-from-date" type="date" value={fromDate} onChange={(event) => { setFromDate(event.target.value); setPage(1); }} /></div>
            <div className="field"><label htmlFor="security-to-date">{t('ဆုံးရက်')}</label><input id="security-to-date" type="date" value={toDate} onChange={(event) => { setToDate(event.target.value); setPage(1); }} /></div>
            <div className="record-actions" style={{ alignItems: 'end' }}><button type="button" className="button button-secondary" onClick={() => { setFromDate(''); setToDate(''); setPage(1); }}>{t('ရက်စွဲ ရှင်းလင်းရန်')}</button></div>
          </div>
          {dateRange.error ? <Alert variant="error">{dateRange.error}</Alert> : null}
        </>
      ) : null}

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
                <tr><td>Officer</td><td>{t('သတ်မှတ်ထားသော Section အတွင်း Case စီမံခန့်ခွဲမှု')}</td><td>{t('Active Section တစ်ခုတည်းတွင်သာ လုပ်ဆောင်နိုင်သည်။')}</td></tr>
                <tr><td>Staff</td><td>{t('တာဝန်ပေးအပ်ထားသော Case များကို လုပ်ဆောင်ခြင်း')}</td><td>{t('မိမိထံ တာဝန်ပေးထားသော Case များကိုသာ ဝင်ရောက်နိုင်သည်။')}</td></tr>
              </tbody>
            </DataTableFrame>
            <div className="module-grid" style={{ marginTop: '1rem' }}>
              <Alert variant="info" title={t('Role')}>{t('လုပ်ဆောင်ချက်အမျိုးအစားကို သတ်မှတ်သည်။')}</Alert>
              <Alert variant="info" title={t('Scope')}>{t('Department၊ Section နှင့် Case အလိုက် ကန့်သတ်သည်။')}</Alert>
              <Alert variant="info" title={t('Classification')}>{t('လျှို့ဝှက်အဆင့်ကို သီးခြားစစ်ဆေးသည်။')}</Alert>
              <Alert variant="warning" title={t('BLOCK Rules')}>{t('ခွင့်ပြုထားသော လုပ်ဆောင်ချက်ကို ထပ်မံပိတ်ပင်နိုင်သော်လည်း ခွင့်ပြုချက် မပေးနိုင်ပါ။')}</Alert>
            </div>
          </div>
        </section>
      ) : null}

      {tab === 'events' ? (
        <section className="card">
          <div className="card-header"><div><h2 className="card-title">{t('Security Events')}</h2><p className="card-subtitle">{t('လုံခြုံရေးဖြစ်ရပ်များနှင့် ၎င်းတို့၏ လက်ရှိအခြေအနေ။')}</p></div></div>
          {loading ? <TableSkeleton rows={6} columns={6} /> : events?.data.length ? (
            <DataTableFrame><thead><tr><th>ID</th><th>{t('ဖြစ်ရပ်')}</th><th>{t('ပြင်းထန်မှု')}</th><th>{t('အခြေအနေ')}</th><th>{t('ဖြစ်ပွားမှု')}</th><th>{t('နောက်ဆုံးတွေ့ရှိချိန်')}</th>{(isAdmin || isExecutive) ? <th>{t('လုပ်ဆောင်ချက်')}</th> : null}</tr></thead>
              <tbody>{events.data.map((event) => <tr key={event.id}><td>{event.id}</td><td><strong>{event.event_type}</strong><div className="cell-muted">{event.reason}</div></td><td><StatusText value={event.severity} /></td><td><StatusText value={event.status} /></td><td>{event.occurrence_count}</td><td>{formatUtcDateTime(event.last_seen_at)}</td>{(isAdmin || isExecutive) ? <td>{event.status === 'open' || event.status === 'investigating' ? <button type="button" className="button button-secondary" onClick={() => { setEventToUpdate(event); setEventStatusDraft(event.status === 'open' ? 'investigating' : 'resolved'); setEventReasonDraft(''); setEventNotesDraft(''); }}>{t('အခြေအနေ ပြောင်းရန်')}</button> : '—'}</td> : null}</tr>)}</tbody>
            </DataTableFrame>
          ) : <EmptyState title={t('Security Event မရှိသေးပါ')} description={t('သတ်မှတ်ထားသော Scope အတွင်း ဖြစ်ရပ်မှတ်တမ်း မတွေ့ပါ။')} />}
          <Pagination pagination={pagination} onPageChange={setPage} />
        </section>
      ) : null}


      {tab === 'audit' ? (
        <section className="card">
          <div className="card-header"><div><h2 className="card-title">{t('Audit Trail')}</h2><p className="card-subtitle">{t('ပြင်ဆင်မှုများနှင့် လုပ်ဆောင်မှုများ၏ Read-only မှတ်တမ်း။ Sensitive values များကို Backend မှ ဖယ်ရှား/ဖုံးကွယ်ထားသည်။')}</p></div></div>
          {loading ? <TableSkeleton rows={6} columns={6} /> : auditTrail?.data.length ? (
            <DataTableFrame><thead><tr><th>ID</th><th>{t('လုပ်ဆောင်ချက်')}</th><th>{t('အချက်အလက်အမျိုးအစား')}</th><th>{t('Record ID')}</th><th>{t('လုပ်ဆောင်သူ')}</th><th>{t('ဖော်ပြချက်')}</th><th>{t('ရက်စွဲ')}</th><th>{t('အသေးစိတ်')}</th></tr></thead>
              <tbody>{auditTrail.data.map((item) => <tr key={item.id}><td>{item.id}</td><td><strong>{item.action}</strong></td><td>{item.entity_type}</td><td>{item.entity_id ?? '—'}</td><td>{item.actor ? <><strong>{item.actor.fullName}</strong><div className="cell-muted">@{item.actor.username}</div><div className="cell-muted">{item.actor.departmentName ?? t('ဌာန မသတ်မှတ်ထားပါ')} · {item.actor.sectionName ?? t('Section မသတ်မှတ်ထားပါ')}</div><div className="cell-muted">{item.actor.roleCode ?? '—'}</div></> : t('System / မသိရှိပါ')}</td><td>{item.description ?? '—'}</td><td>{formatUtcDateTime(item.created_at)}</td><td><button type="button" className="button button-secondary" onClick={() => openAuditDetail(item.id)}>{t('ကြည့်ရန်')}</button></td></tr>)}</tbody>
            </DataTableFrame>
          ) : <EmptyState title={t('Audit မှတ်တမ်း မရှိသေးပါ')} description={t('ရွေးချယ်ထားသော ရက်စွဲနှင့် Scope အတွင်း မှတ်တမ်း မတွေ့ပါ။')} />}
          <Pagination pagination={pagination} onPageChange={setPage} />
        </section>
      ) : null}

      {tab === 'rules' ? (
        <section className="card">
          <div className="card-header"><div><h2 className="card-title">{t('Security BLOCK Rules')}</h2><p className="card-subtitle">{t('စည်းမျဉ်းများသည် ထပ်ဆောင်း Deny-only ကာကွယ်မှုဖြစ်သည်။')}</p></div>{isAdmin ? <button type="button" className="button button-primary" onClick={openCreateRule}><Icon name="plus" size={15} />{t('BLOCK Rule အသစ်')}</button> : null}</div>
          {loading ? <TableSkeleton rows={6} columns={6} /> : rules?.data.length ? (
            <DataTableFrame><thead><tr><th>{t('ကုဒ်')}</th><th>{t('စည်းမျဉ်း')}</th><th>{t('ဖြစ်ရပ်အမျိုးအစား')}</th><th>{t('Action')}</th><th>{t('အခြေအနေ')}</th><th>{t('Trigger')}</th>{isAdmin ? <th>{t('လုပ်ဆောင်ချက်')}</th> : null}</tr></thead>
              <tbody>{rules.data.map((rule) => <tr key={rule.id}><td>{rule.code}</td><td><strong>{rule.name}</strong><div className="cell-muted">{rule.description ?? '—'}</div></td><td>{rule.event_type}</td><td><StatusText value={rule.action} /></td><td><StatusText value={rule.is_active ? 'active' : 'inactive'} /></td><td>{rule.trigger_count}</td>{isAdmin ? <td><button type="button" className="button button-secondary" onClick={() => openEditRule(rule)}>{t('ပြင်ဆင်ရန်')}</button></td> : null}</tr>)}</tbody>
            </DataTableFrame>
          ) : <EmptyState title={t('Security Rule မရှိသေးပါ')} description={t('သတ်မှတ်ထားသော စည်းမျဉ်းများ မတွေ့ပါ။')} />}
          <Pagination pagination={pagination} onPageChange={setPage} />
          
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


      <Modal
        open={auditDetailBusy || Boolean(auditDetail)}
        onClose={() => setAuditDetail(null)}
        title={t('Audit မှတ်တမ်း အသေးစိတ်')}
        wide
      >
        {auditDetailBusy ? <TableSkeleton rows={4} columns={2} /> : auditDetail ? (
          <div className="form-stack audit-detail-workspace">
            <section className="audit-detail-overview">
              <div className="audit-detail-heading">
                <div><span className="cell-muted">{t('လုပ်ဆောင်ချက်')}</span><h3>{auditDetail.action.replaceAll('_', ' ')}</h3></div>
                <span className="badge badge-neutral">#{auditDetail.id}</span>
              </div>
              <div className="module-grid">
                <div><strong>{t('လုပ်ဆောင်သူ')}</strong><div>{auditDetail.actor?.fullName ?? t('System / မသိရှိပါ')}</div><div className="cell-muted">{auditDetail.actor ? '@' + auditDetail.actor.username : '—'}</div></div>
                <div><strong>{t('ဌာန')}</strong><div>{auditDetail.actor?.departmentName ?? t('ဌာန မသတ်မှတ်ထားပါ')}</div></div>
                <div><strong>{t('Section')}</strong><div>{auditDetail.actor?.sectionName ?? t('Section မသတ်မှတ်ထားပါ')}</div></div>
                <div><strong>{t('ရာထူး')}</strong><div>{auditDetail.actor?.position ?? '—'}</div><div className="cell-muted">{auditDetail.actor?.roleCode ?? '—'}</div></div>
                <div><strong>{t('Record')}</strong><div>{auditDetail.entity_type} · {auditDetail.entity_id ?? '—'}</div></div>
                <div><strong>{t('ရက်စွဲ')}</strong><div>{formatUtcDateTime(auditDetail.created_at)}</div></div>
                <div><strong>{t('IP Address')}</strong><div>{auditDetail.ip_address ?? '—'}</div></div>
              </div>
            </section>
            <section className="audit-detail-section">
              <h3>{t('လုပ်ဆောင်ချက် အသေးစိတ်')}</h3>
              <p>{auditDetail.action.includes('DOWNLOADED') ? t('Document ကို Download လုပ်ခဲ့သည်။') : auditDetail.action.includes('ACCESSED') ? t('Document ကို Preview / Access ပြုလုပ်ခဲ့သည်။') : auditDetail.description ?? '—'}</p>
              {auditDetail.action.startsWith('DOCUMENT_') && (auditDetail.action.includes('DOWNLOADED') || auditDetail.action.includes('ACCESSED')) ? (
                <div className="module-grid audit-detail-facts">
                  {auditDisplayEntries(auditDetail.new_values).map((entry) => <div key={entry.label}><span className="cell-muted">{t(entry.label)}</span><strong>{entry.value}</strong></div>)}
                </div>
              ) : null}
            </section>
            {auditDisplayEntries(auditDetail.old_values).length || auditDisplayEntries(auditDetail.new_values).length ? (
              <details className="audit-detail-changes">
                <summary>{t('ပြောင်းလဲမှု မှတ်တမ်း')}</summary>
                <div className="module-grid">
                  {auditDisplayEntries(auditDetail.old_values).length ? <div><strong>{t('အရင်တန်ဖိုးများ')}</strong>{auditDisplayEntries(auditDetail.old_values).map((entry) => <p key={entry.label}><span className="cell-muted">{t(entry.label)}: </span>{entry.value}</p>)}</div> : null}
                  {auditDisplayEntries(auditDetail.new_values).length ? <div><strong>{t('အသစ်တန်ဖိုးများ')}</strong>{auditDisplayEntries(auditDetail.new_values).map((entry) => <p key={entry.label}><span className="cell-muted">{t(entry.label)}: </span>{entry.value}</p>)}</div> : null}
                </div>
              </details>
            ) : null}
            <details className="audit-detail-technical">
              <summary>{t('နည်းပညာဆိုင်ရာ အချက်အလက်')}</summary>
              <div className="module-grid">
                <div><strong>{t('User Agent')}</strong><p>{auditDetail.user_agent ?? '—'}</p></div>
              </div>
            </details>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={ruleModalOpen}
        onClose={() => setRuleModalOpen(false)}
        title={editingRule ? t('BLOCK Rule ပြင်ဆင်ရန်') : t('BLOCK Rule အသစ် ဖန်တီးရန်')}
        wide
      >
        <form onSubmit={saveRule} className="form-stack">
          <div className="module-grid">
            {!editingRule ? <div className="field"><label htmlFor="security-rule-code">{t('Rule ကုဒ်')}</label><input id="security-rule-code" value={ruleDraft.code} onChange={(event) => setRuleDraft({ ...ruleDraft, code: event.target.value })} required maxLength={100} /></div> : null}
            <div className="field"><label htmlFor="security-rule-name">{t('Rule အမည်')}</label><input id="security-rule-name" value={ruleDraft.name} onChange={(event) => setRuleDraft({ ...ruleDraft, name: event.target.value })} required maxLength={200} /></div>
            {!editingRule ? <div className="field"><label htmlFor="security-rule-event">{t('ဖြစ်ရပ်အမျိုးအစား')}</label><select id="security-rule-event" value={ruleDraft.event_type} onChange={(event) => setRuleDraft({ ...ruleDraft, event_type: event.target.value })}><option value="authentication_failure">authentication_failure</option><option value="authorization_denied">authorization_denied</option><option value="sensitive_access">sensitive_access</option><option value="classification_violation">classification_violation</option><option value="audit_tampering">audit_tampering</option><option value="audit_export">audit_export</option><option value="configuration_change">configuration_change</option><option value="rule_triggered">rule_triggered</option><option value="critical_audit_failure">critical_audit_failure</option><option value="other">other</option></select></div> : null}
            <div className="field"><label htmlFor="security-rule-severity">{t('ပြင်းထန်မှု')}</label><select id="security-rule-severity" value={ruleDraft.severity} onChange={(event) => setRuleDraft({ ...ruleDraft, severity: event.target.value })}><option value="low">low</option><option value="medium">medium</option><option value="high">high</option><option value="critical">critical</option></select></div>
            <div className="field"><label htmlFor="security-rule-threshold">{t('Trigger အရေအတွက်')}</label><input id="security-rule-threshold" type="number" min={1} max={1000} value={ruleDraft.threshold_count} onChange={(event) => setRuleDraft({ ...ruleDraft, threshold_count: Number(event.target.value) })} required /></div>
            <div className="field"><label htmlFor="security-rule-window">{t('အချိန်ကာလ (မိနစ်)')}</label><input id="security-rule-window" type="number" min={1} max={10080} value={ruleDraft.window_minutes} onChange={(event) => setRuleDraft({ ...ruleDraft, window_minutes: Number(event.target.value) })} required /></div>
            <div className="field"><label htmlFor="security-rule-active">{t('အခြေအနေ')}</label><select id="security-rule-active" value={ruleDraft.is_active ? 'true' : 'false'} onChange={(event) => setRuleDraft({ ...ruleDraft, is_active: event.target.value === 'true' })}><option value="true">{t('အသက်ဝင်')}</option><option value="false">{t('ပိတ်ထားသည်')}</option></select></div>
          </div>
          <div className="field"><label htmlFor="security-rule-description">{t('ဖော်ပြချက်')}</label><textarea id="security-rule-description" value={ruleDraft.description} onChange={(event) => setRuleDraft({ ...ruleDraft, description: event.target.value })} maxLength={2000} rows={2} /></div>
          <div className="field"><label htmlFor="security-rule-reason">{t('ပြင်ဆင်/ဖန်တီးရသည့် အကြောင်းပြချက်')}</label><textarea id="security-rule-reason" value={ruleDraft.reason} onChange={(event) => setRuleDraft({ ...ruleDraft, reason: event.target.value })} required minLength={3} maxLength={500} rows={2} /></div>
          <Alert variant="warning">{t('BLOCK Rule သည် လက်ရှိ Role၊ Scope နှင့် Classification ခွင့်ပြုချက်များကို အစားမထိုးပါ။ ထပ်ဆောင်း ပိတ်ပင်မှုအဖြစ်သာ သက်ရောက်သည်။')}</Alert>
          <div className="record-actions"><button type="button" className="button button-secondary" onClick={() => setRuleModalOpen(false)}>{t('မလုပ်တော့ပါ')}</button><button type="submit" className="button button-primary" disabled={ruleBusy || ruleDraft.reason.trim().length < 3}>{ruleBusy ? t('သိမ်းဆည်းနေသည်…') : t('သိမ်းဆည်းရန်')}</button></div>
        </form>
      </Modal>

      <Modal
        open={Boolean(eventToUpdate)}
        onClose={() => setEventToUpdate(null)}
        title={t('Security Event အခြေအနေ ပြောင်းရန်')}
        wide
      >
        <form onSubmit={saveEventStatus} className="form-stack">
          <div className="field"><label htmlFor="security-event-status">{t('အခြေအနေ')}</label><select id="security-event-status" value={eventStatusDraft} onChange={(event) => setEventStatusDraft(event.target.value)}><option value="investigating">investigating</option><option value="resolved">resolved</option><option value="dismissed">dismissed</option></select></div>
          <div className="field"><label htmlFor="security-event-reason">{t('ပြောင်းလဲရသည့် အကြောင်းပြချက်')}</label><textarea id="security-event-reason" value={eventReasonDraft} onChange={(event) => setEventReasonDraft(event.target.value)} required minLength={3} maxLength={500} rows={2} /></div>
          <div className="field"><label htmlFor="security-event-notes">{t('မှတ်ချက်')}</label><textarea id="security-event-notes" value={eventNotesDraft} onChange={(event) => setEventNotesDraft(event.target.value)} maxLength={2000} rows={2} /></div>
          <Alert variant="info">{t('ပြောင်းလဲမှုကို immutable Security Event Transition နှင့် Critical Audit မှတ်တမ်းအဖြစ် သိမ်းဆည်းပါမည်။')}</Alert>
          <div className="record-actions"><button type="button" className="button button-secondary" onClick={() => setEventToUpdate(null)}>{t('မလုပ်တော့ပါ')}</button><button type="submit" className="button button-primary" disabled={eventBusy || eventReasonDraft.trim().length < 3}>{eventBusy ? t('သိမ်းဆည်းနေသည်…') : t('အတည်ပြုရန်')}</button></div>
        </form>
      </Modal>
    </>
  );
}
