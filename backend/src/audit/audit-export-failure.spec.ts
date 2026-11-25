import { ForbiddenException } from '@nestjs/common';

import { AuditExportFormat, AuditExportStatus } from './audit-security.enums';
import { AuditExportsService } from './audit-exports.service';

describe('AuditExportsService failed exports (F22)', () => {
  it('appends a redacted FAILED record and critical audit event', async () => {
    const savedLog = {
      id: 17,
      export_number: 'EXP-VERIFY',
      format: AuditExportFormat.JSON,
      status: AuditExportStatus.FAILED,
      filters: null,
      record_count: 0,
      checksum: 'checksum',
    };

    let call = 0;
    let created: any;
    let auditEntry: any;

    const failureManager = {
      create: jest.fn((_entity: unknown, value: any) => {
        created = value;
        return value;
      }),
      save: jest.fn().mockResolvedValue(savedLog),
    };

    const dataSource = {
      transaction: jest.fn(async (callback: (value: any) => unknown) => {
        call += 1;
        if (call === 1) {
          // Scope resolves, but authorization is denied inside the export.
          return callback({
            create: jest.fn(),
            save: jest.fn(),
          });
        }
        return callback(failureManager);
      }),
    };

    const access = {
      validateReason: jest.fn(),
      normalizePagination: jest.fn().mockReturnValue({ page: 1, limit: 25 }),
      resolveScope: jest.fn().mockResolvedValue({
        user: { id: 4, username: 'auditor' },
        roleCode: 'assistant_secretary',
        departmentId: 1,
        // No active Assistant Secretary mapping: the export must be denied
        // before the audit-log query is built.
        mappedDepartmentId: null,
      }),
      assertAuditReader: jest.fn().mockImplementation(() => {
        throw new ForbiddenException('Export denied.');
      }),
    };

    const auditService = {
      createCritical: jest.fn(async (entry: any) => {
        auditEntry = entry;
        return { id: 99 };
      }),
    };

    const service = new AuditExportsService(
      {} as any,
      {} as any,
      dataSource as any,
      auditService as any,
      access as any,
    );

    await expect(
      service.export(
        {
          format: AuditExportFormat.JSON,
          reason: 'reason password=hunter2',
          from_date: '2026-01-01',
          entityType: 'SecretEntityType',
          userId: 55,
        },
        { userId: 4, roleCode: 'assistant_secretary', departmentId: 1 },
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(dataSource.transaction).toHaveBeenCalledTimes(2);
    expect(created.status).toBe(AuditExportStatus.FAILED);
    expect(created.reason).not.toContain('hunter2');
    expect(created.filters.from_date).toBe('2026-01-01');
    // buildFilters() stores filter keys in snake_case.
    expect(created.filters.entity_type).toBe('[REDACTED]');
    expect(created.filters.user_id).toBe('[REDACTED]');
    expect(created.error_message).toContain('Details redacted.');
    expect(created.error_message).not.toContain('Export denied.');
    expect(auditEntry.action).toBe('AUDIT_EXPORT_FAILED');
    expect(JSON.stringify(auditEntry.new_values)).not.toContain('hunter2');
    expect(JSON.stringify(auditEntry.new_values)).not.toContain(
      'SecretEntityType',
    );
  });
});
