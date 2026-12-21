import { AuditLog } from './audit-log.entity/audit-log.entity';
import { applyAuditTrailClassificationPolicy } from './audit-trail.service';

function auditRow(id: number, values: Record<string, any> | null): AuditLog {
  return {
    id,
    user_id: 7,
    action: 'DOCUMENT_UPDATED',
    entity_type: 'document',
    entity_id: id,
    description: 'Updated record.',
    old_values: null,
    new_values: values,
    ip_address: null,
    user_agent: null,
    created_at: new Date('2026-12-01T00:00:00.000Z'),
  } as AuditLog;
}

describe('Audit Trail classification policy', () => {
  const publicRow = auditRow(1, { classification: 'confidential', title: 'Public metadata' });
  const topSecretRow = auditRow(2, {
    classification: 'top_secret',
    title: 'Accountability metadata',
    content: 'classified content',
  });

  it('excludes Top Secret audit rows for System Administrators', () => {
    const result = applyAuditTrailClassificationPolicy(
      { roleCode: 'system_administrator' },
      [publicRow, topSecretRow],
    );

    expect(result.map((row) => row.id)).toEqual([1]);
  });

  it('keeps Executive Officer accountability metadata but redacts Top Secret payloads', () => {
    const result = applyAuditTrailClassificationPolicy(
      { roleCode: 'executive_officer' },
      [publicRow, topSecretRow],
    );

    expect(result).toHaveLength(2);
    expect(result[1].new_values?.classification).toBe('top_secret');
    expect(result[1].new_values?.title).toBe('Accountability metadata');
    expect(result[1].new_values?.content).toBe('[REDACTED]');
  });

  it('does not broaden Assistant Secretary scope in the classification policy', () => {
    const result = applyAuditTrailClassificationPolicy(
      { roleCode: 'assistant_secretary' },
      [publicRow, topSecretRow],
    );

    expect(result).toHaveLength(2);
    expect(result[1].new_values?.content).toBe('classified content');
  });
});
