export enum SecurityEventType {
  AUTHENTICATION_FAILURE = 'authentication_failure',
  AUTHORIZATION_DENIED = 'authorization_denied',
  SENSITIVE_ACCESS = 'sensitive_access',
  CLASSIFICATION_VIOLATION = 'classification_violation',
  AUDIT_TAMPERING = 'audit_tampering',
  AUDIT_EXPORT = 'audit_export',
  CONFIGURATION_CHANGE = 'configuration_change',
  RULE_TRIGGERED = 'rule_triggered',
  CRITICAL_AUDIT_FAILURE = 'critical_audit_failure',
  OTHER = 'other',
}

export enum SecurityEventSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum SecurityEventStatus {
  OPEN = 'open',
  INVESTIGATING = 'investigating',
  RESOLVED = 'resolved',
  DISMISSED = 'dismissed',
}

export enum SecurityRuleAction {
  LOG = 'log',
  FLAG = 'flag',
  BLOCK = 'block',
}
