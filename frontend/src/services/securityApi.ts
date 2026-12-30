import { apiRequest } from '../lib/api';

export interface SecurityPage<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

export interface FortigateNetworkOverview {
  deviceCount: number;
  vlanCount: number;
  vlans: Array<{ name: string; vlanId: string | null; deviceCount: number }>;
  devices: Array<{ ip: string | null; mac: string | null; hostname: string | null; networkInterface: string | null; vlanId: string | null }>;
}

export interface SecurityEventRow {
  id: number;
  event_type: string;
  severity: string;
  status: string;
  actor_username: string | null;
  actor_role: string | null;
  reason: string;
  description: string;
  occurrence_count: number;
  first_seen_at: string;
  last_seen_at: string;
}

export interface SecurityRuleRow {
  id: number;
  code: string;
  name: string;
  description: string | null;
  event_type: string;
  severity: string;
  action: string;
  threshold_count: number;
  window_minutes: number;
  is_active: boolean;
  trigger_count: number;
  last_triggered_at: string | null;
  updated_at: string;
}

export interface AuditTrailRow {
  id: number;
  user_id: number | null;
  actor: { id: number; username: string; fullName: string; position: string | null; roleCode: string | null; departmentId: number | null; departmentName: string | null; sectionName: string | null } | null;
  action: string;
  entity_type: string;
  entity_id: number | null;
  description: string | null;
  created_at: string;
  old_values?: Record<string, unknown> | null;
  new_values?: Record<string, unknown> | null;
  ip_address?: string | null;
  user_agent?: string | null;
}

export interface AuditExportRow {
  id: number;
  export_number: string;
  format: string;
  status: string;
  reason: string;
  record_count: number;
  exported_at: string;
  error_message: string | null;
}

export interface IntegrityCheckRow {
  id: number;
  trigger: string;
  status: string;
  records_checked: number;
  mismatch_count: number;
  started_at: string;
  completed_at: string | null;
  error_message: string | null;
}

export interface SecurityListQuery {
  page?: number;
  limit?: number;
  fromDate?: string;
  toDate?: string;
  action?: string;
}

export const securityApi = {
  networkOverview(signal?: AbortSignal) {
    return apiRequest<FortigateNetworkOverview>('/documents/network-overview', { signal });
  },
  events(query: SecurityListQuery = {}, signal?: AbortSignal) {
    return apiRequest<SecurityPage<SecurityEventRow>>('/security-events', { query: { ...query }, signal });
  },
  auditTrail(query: SecurityListQuery = {}, signal?: AbortSignal) {
    return apiRequest<SecurityPage<AuditTrailRow>>('/audit-trail', { query: { ...query }, signal });
  },
  auditTrailDetail(id: number, signal?: AbortSignal) {
    return apiRequest<AuditTrailRow>(`/audit-trail/${id}`, { signal });
  },
  rules(query: SecurityListQuery = {}, signal?: AbortSignal) {
    return apiRequest<SecurityPage<SecurityRuleRow>>('/security-event-rules', { query: { ...query }, signal });
  },
  exports(query: SecurityListQuery = {}, signal?: AbortSignal) {
    return apiRequest<SecurityPage<AuditExportRow>>('/audit-exports', { query: { ...query }, signal });
  },
  integrityChecks(query: SecurityListQuery = {}, signal?: AbortSignal) {
    return apiRequest<SecurityPage<IntegrityCheckRow>>('/audit-integrity-checks', { query: { ...query }, signal });
  },

  updateEventStatus(id: number, body: { status: string; reason: string; notes?: string }) {
    return apiRequest<SecurityEventRow>(`/security-events/${id}/status`, { method: 'PATCH', body });
  },
  createRule(body: {
    code: string; name: string; description?: string; event_type: string;
    severity: string; action: string; threshold_count: number; window_minutes: number;
    is_active?: boolean; reason: string;
  }) {
    return apiRequest<SecurityRuleRow>('/security-event-rules', { method: 'POST', body });
  },
  updateRule(id: number, body: {
    name?: string; description?: string; severity?: string; action?: string;
    threshold_count?: number; window_minutes?: number; is_active?: boolean; reason: string;
  }) {
    return apiRequest<SecurityRuleRow>(`/security-event-rules/${id}`, { method: 'PATCH', body });
  },
  createExport(body: { format: 'json' | 'csv'; reason: string; page?: number; limit?: number; fromDate?: string; toDate?: string }) {
    return apiRequest<{ log: AuditExportRow; records: unknown[]; content?: string }>('/audit-exports', {
      method: 'POST',
      body,
    });
  },
  runIntegrityCheck(body: { fromDate?: string; toDate?: string } = {}) {
    return apiRequest<IntegrityCheckRow>('/audit-integrity-checks', {
      method: 'POST',
      body,
    });
  },
};
