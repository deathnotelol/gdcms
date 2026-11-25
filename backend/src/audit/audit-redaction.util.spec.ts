import {
  redactExportFilters,
  redactedErrorSummary,
  redactText,
} from './audit-redaction.util';

describe('audit redaction helpers', () => {
  it('keeps only allowlisted export filter metadata', () => {
    const result = redactExportFilters({
      format: 'json',
      from_date: '2026-01-01',
      to_date: '2026-01-31',
      page: 1,
      limit: 50,
      userId: 9,
      entityType: 'SecretEntity',
      reason: 'password=hunter2',
    });

    expect(result).toEqual({
      format: 'json',
      from_date: '2026-01-01',
      to_date: '2026-01-31',
      page: 1,
      limit: 50,
      userId: '[REDACTED]',
      entityType: '[REDACTED]',
      reason: '[REDACTED]',
    });
  });

  it('never echoes raw exception messages', () => {
    const summary = redactedErrorSummary(
      new Error('SELECT * FROM secrets WHERE password=hunter2'),
    );

    expect(summary).not.toContain('hunter2');
    expect(summary).not.toContain('SELECT');
    expect(summary).toContain('Details redacted.');
  });

  it('redacts inline credentials in free text', () => {
    expect(redactText('token=abc123')).toBe('token= [REDACTED]');
    expect(redactText('Authorization: Bearer abc.def.ghi')).toContain(
      '[REDACTED]',
    );
  });
});
