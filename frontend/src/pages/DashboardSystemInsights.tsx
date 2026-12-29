import { useEffect, useState } from 'react';

import { Badge, ErrorNotice, Icon, Skeleton } from '../components/ui';
import { formatUtcDateTime } from '../lib/date';
import { t } from '../lib/i18n';
import { securityApi, type AuditTrailRow, type FortigateNetworkOverview } from '../services/securityApi';

export function DashboardSystemInsights() {
  const [audit, setAudit] = useState<AuditTrailRow[]>([]);
  const [auditLoading, setAuditLoading] = useState(true);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [network, setNetwork] = useState<FortigateNetworkOverview | null>(null);
  const [networkLoading, setNetworkLoading] = useState(true);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setAuditLoading(true);
    setNetworkLoading(true);
    const auditTask = securityApi.auditTrail({ page: 1, limit: 8 }, controller.signal)
      .then((result) => { setAudit(result.data); setAuditError(null); })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setAuditError(error instanceof Error ? error.message : t('အချက်အလက် ရယူ၍ မရပါ။'));
      })
      .finally(() => { if (!controller.signal.aborted) setAuditLoading(false); });
    const networkTask = securityApi.networkOverview(controller.signal)
      .then((result) => { setNetwork(result); setNetworkError(null); })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setNetworkError(error instanceof Error ? error.message : t('အချက်အလက် ရယူ၍ မရပါ။'));
      })
      .finally(() => { if (!controller.signal.aborted) setNetworkLoading(false); });
    void Promise.all([auditTask, networkTask]);
    return () => controller.abort();
  }, [reload]);

  return (
    <div className="admin-panel-grid dashboard-system-insights">
      <section className="card admin-panel" aria-labelledby="dashboard-network-title">
        <div className="card-header admin-panel-header">
          <div>
            <h2 className="card-title" id="dashboard-network-title">{t('Network Overview')}</h2>
            <p className="card-subtitle">{t('FortiGate DHCP မှ ရရှိသော Device အချက်အလက်များ')}</p>
          </div>
          <Badge variant={networkError ? 'warning' : 'success'}>{networkError ? t('မရနိုင်ပါ') : t('FortiGate')}</Badge>
        </div>
        <div className="card-body">
          {networkLoading ? <Skeleton lines={3} /> : networkError ? (
            <ErrorNotice error={networkError} onRetry={() => setReload((value) => value + 1)} />
          ) : network ? (
            <>
              <div className="dashboard-network-stats">
                <div><span>{t('DHCP Device များ')}</span><strong>{network.deviceCount}</strong></div>
                <div><span>{t('Interface / VLAN များ')}</span><strong>{network.vlanCount}</strong></div>
              </div>
              <div className="dashboard-vlan-list">
                {network.vlans.map((vlan) => (
                  <div className="dashboard-vlan-row" key={vlan.name}>
                    <span><strong>{vlan.name}</strong>{vlan.vlanId ? <small>VLAN {vlan.vlanId}</small> : null}</span>
                    <strong>{vlan.deviceCount}</strong>
                  </div>
                ))}
              </div>
              <p className="admin-chart-note">{t('DHCP Lease တွင် တွေ့ရှိသော Device များသာ ပါဝင်သည်။ Static IP နှင့် Offline အခြေအနေကို ဤစာရင်းမှ မဆုံးဖြတ်ပါ။')}</p>
            </>
          ) : null}
        </div>
      </section>

      <section className="card admin-panel" aria-labelledby="dashboard-activity-title">
        <div className="card-header admin-panel-header">
          <div>
            <h2 className="card-title" id="dashboard-activity-title">{t('Recent System Activities')}</h2>
            <p className="card-subtitle">{t('Audit Trail မှ နောက်ဆုံးလုပ်ဆောင်ချက်များ')}</p>
          </div>
          <Badge variant="success">{t('API အချက်အလက် အမှန်')}</Badge>
        </div>
        <div className="card-body">
          {auditLoading ? <Skeleton lines={4} /> : auditError ? (
            <ErrorNotice error={auditError} onRetry={() => setReload((value) => value + 1)} />
          ) : audit.length ? (
            <ul className="dashboard-activity-list">
              {audit.map((item) => (
                <li key={item.id}>
                  <span className="dashboard-activity-icon"><Icon name="dashboard" size={16} /></span>
                  <div>
                    <strong>{item.description || item.action}</strong>
                    <small>{item.actor?.fullName || item.actor?.username || t('System')} · {item.entity_type}{item.entity_id ? ` #${item.entity_id}` : ''}</small>
                    <small>{formatUtcDateTime(item.created_at)}{item.ip_address ? ` · ${item.ip_address}` : ''}</small>
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="admin-chart-note">{t('ပြသရန် လုပ်ဆောင်ချက် မရှိသေးပါ။')}</p>}
        </div>
      </section>
    </div>
  );
}
