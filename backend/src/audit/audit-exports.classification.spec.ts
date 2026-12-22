import { AuditExportFormat } from './audit-security.enums';
import { AuditExportsService } from './audit-exports.service';
import { AuditLog } from './audit-log.entity/audit-log.entity';
import { AuditExportLog } from './audit-export-log.entity/audit-export-log.entity';

function auditRow(id: number, values: Record<string, any>): AuditLog {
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

function createService(roleCode: string, rows: AuditLog[]) {
  const auditQuery = {
    select: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue(rows),
  };
  const exportNumberQuery = {
    setLock: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(null),
  };
  const auditLogRepository = {
    createQueryBuilder: jest.fn().mockReturnValue(auditQuery),
  };
  const manager = {
    create: jest.fn((_entity: unknown, value: any) => value),
    save: jest.fn(async (_entity: unknown, value: any) => ({
      ...value,
      id: 31,
      requester: null,
      department: null,
      created_at: new Date('2026-12-22T00:00:00.000Z'),
    })),
    getRepository: jest.fn((entity: unknown) => {
      expect(entity).toBe(AuditExportLog);
      return {
        createQueryBuilder: jest.fn().mockReturnValue(exportNumberQuery),
      };
    }),
  };
  const dataSource = {
    transaction: jest.fn(async (callback: (value: any) => unknown) =>
      callback(manager)),
  };
  const access = {
    validateReason: jest.fn(),
    normalizePagination: jest.fn().mockReturnValue({ page: 1, limit: 20 }),
    resolveScope: jest.fn().mockResolvedValue({
      user: { id: 1, username: 'auditor' },
      roleCode,
      departmentId: null,
      mappedDepartmentId: null,
    }),
    applyDateFilters: jest.fn(),
  };
  const auditService = { createCritical: jest.fn().mockResolvedValue({ id: 99 }) };
  const service = new AuditExportsService(
    {} as any,
    auditLogRepository as any,
    dataSource as any,
    auditService as any,
    access as any,
  );

  return { service, auditQuery, auditService, manager };
}

describe('AuditExportsService classification policy', () => {
  const ordinary = auditRow(1, {
    classification: 'confidential',
    title: 'Ordinary metadata',
  });
  const topSecret = auditRow(2, {
    classification: 'top_secret',
    title: 'Classified metadata',
    content: 'classified document contents',
  });

  it('excludes Top Secret rows for System Administrators before export pagination', async () => {
    const { service, auditService } = createService(
      'system_administrator',
      [ordinary, topSecret],
    );

    const result = await service.export(
      { format: AuditExportFormat.JSON, reason: 'Approved audit review' },
      { userId: 1, roleCode: 'system_administrator', departmentId: null },
    );

    expect(result.records).toHaveLength(1);
    expect(result.records[0].id).toBe(1);
    expect(JSON.stringify(result.records)).not.toContain('classified document contents');
    expect(auditService.createCritical).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'AUDIT_EXPORT_COMPLETED' }),
      expect.anything(),
    );
  });

  it('redacts Top Secret payloads for Executive Officers while preserving accountability metadata', async () => {
    const { service } = createService('executive_officer', [
      ordinary,
      topSecret,
    ]);

    const result = await service.export(
      { format: AuditExportFormat.JSON, reason: 'Approved oversight review' },
      { userId: 1, roleCode: 'executive_officer', departmentId: null },
    );

    expect(result.records).toHaveLength(2);
    expect(result.records[1].new_values.classification).toBe('top_secret');
    expect(result.records[1].new_values.title).toBe('Classified metadata');
    expect(result.records[1].new_values.content).toBe('[REDACTED]');
    expect(JSON.stringify(result.records)).not.toContain('classified document contents');
  });
});
