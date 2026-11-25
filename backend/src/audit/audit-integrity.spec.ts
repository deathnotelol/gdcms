import { AuditIntegrityService } from './audit-integrity.service';
import {
  AuditIntegrityStatus,
  AuditIntegrityTrigger,
} from './audit-security.enums';
import {
  SecurityEventSeverity,
  SecurityEventType,
} from '../security-events/security-event.enums';

describe('AuditIntegrityService integrity failures (F23/F24)', () => {
  it('appends a CRITICAL audit_tampering security event on hash mismatch', async () => {
    const created: Record<string, any[]> = {};
    let checkQueryCalls = 0;

    const auditRowQb = {
      select: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([
        {
          id: 1,
          action: 'TEST',
          entity_type: 'verification',
          created_at: new Date('2026-01-01T00:00:00.000Z'),
        },
      ]),
    };

    const checkQb = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      leftJoin: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      getOne: jest.fn(async () => {
        checkQueryCalls += 1;
        if (checkQueryCalls === 1) {
          return {
            id: 3,
            status: AuditIntegrityStatus.PASSED,
            actual_hash: 'previous-hash',
            details: { row_count: 1, last_audit_id: 1 },
          };
        }
        return {
          id: 12,
          status: AuditIntegrityStatus.FAILED,
          trigger: AuditIntegrityTrigger.ON_DEMAND,
          mismatch_count: 1,
          expected_hash: 'previous-hash',
          actual_hash: 'new-hash',
          records_checked: 1,
          from_date: null,
          to_date: null,
          started_at: new Date(),
          completed_at: new Date(),
          created_at: new Date(),
        };
      }),
    };

    const manager = {
      getRepository: jest.fn((entity: { name?: string }) => {
        if (entity.name === 'AuditLog') {
          return { createQueryBuilder: () => auditRowQb };
        }
        return { createQueryBuilder: () => checkQb };
      }),
      create: jest.fn((entity: { name?: string }, value: any) => {
        created[entity.name] = created[entity.name] ?? [];
        created[entity.name].push(value);
        return value;
      }),
      save: jest.fn(async (entity: { name?: string }, value: any) => {
        if (entity.name === 'AuditLogIntegrityCheck') {
          return { ...value, id: 12 };
        }
        if (entity.name === 'SecurityEvent') {
          return { ...value, id: 77 };
        }
        return value;
      }),
    };

    const dataSource = {
      transaction: jest.fn(async (callback: (value: any) => unknown) =>
        callback(manager),
      ),
    };

    const auditService = {
      createCritical: jest.fn().mockResolvedValue({ id: 1 }),
    };

    const access = {
      applyDateFilters: jest.fn(),
      safeUserSelect: jest.fn().mockReturnValue([]),
    };

    const service = new AuditIntegrityService(
      {} as any,
      dataSource as any,
      auditService as any,
      access as any,
    );

    const result = await (service as any).runInternal(
      AuditIntegrityTrigger.ON_DEMAND,
      1,
      'system_administrator',
      {},
    );

    expect(result.status).toBe(AuditIntegrityStatus.FAILED);
    expect(created.AuditLogIntegrityCheck?.[0].status).toBe(
      AuditIntegrityStatus.FAILED,
    );
    expect(created.SecurityEvent?.[0]).toEqual(
      expect.objectContaining({
        event_type: SecurityEventType.AUDIT_TAMPERING,
        severity: SecurityEventSeverity.CRITICAL,
        target_type: 'audit_log_integrity_check',
      }),
    );
    expect(created.SecurityEventOccurrence?.[0].source).toBe('integrity_check');
    expect(auditService.createCritical).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'AUDIT_INTEGRITY_CHECK_FAILED' }),
      expect.anything(),
    );
  });
});
