export enum AuditIntegrityStatus {
  PASSED = 'passed',
  FAILED = 'failed',
}

export enum AuditIntegrityTrigger {
  ON_DEMAND = 'on_demand',
  SCHEDULED = 'scheduled',
  STARTUP = 'startup',
}

export enum AuditExportFormat {
  JSON = 'json',
  CSV = 'csv',
}

export enum AuditExportStatus {
  COMPLETED = 'completed',
  FAILED = 'failed',
}
