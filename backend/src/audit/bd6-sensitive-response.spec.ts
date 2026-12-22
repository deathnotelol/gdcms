import { firstValueFrom, of } from 'rxjs';

import { InternalResponseSanitizerInterceptor } from '../internal-response-sanitizer.interceptor';
import { sanitizeInternalResponseMetadata } from '../internal-response-sanitizer.util';

import { AuditExportsService } from './audit-exports.service';
import { AuditExportFormat } from './audit-security.enums';
import { AuditService } from './audit.service';
import {
  toSafeAuditExportLog,
  toSafeAuditIntegrityCheck,
  toSafeAuditLog,
} from './audit-security.mapper';
import { redactSensitive } from './audit-redaction.util';

const CHECKSUM = 'a'.repeat(64);

function expectNoInternalMetadata(value: unknown): void {
  const serialized = JSON.stringify(value);
  expect(serialized).not.toContain(CHECKSUM);
  expect(serialized).not.toContain('storage-key');
  expect(serialized).not.toContain('secret-bucket');
}

describe('BD-6 internal metadata response protection', () => {
  it('recursively removes internal keys without mutating the source', () => {
    const source = {
      safe: 'visible',
      sha256_checksum: CHECKSUM,
      expected_hash: CHECKSUM,
      nested: [
        {
          'SHA256-Checksum': CHECKSUM,
          storage_key: 'storage-key',
          children: [{ Checksum: CHECKSUM, label: 'safe' }],
        },
      ],
    };
    const original = JSON.stringify(source);

    const sanitized = sanitizeInternalResponseMetadata(source);

    expect(sanitized).toEqual({
      safe: 'visible',
      nested: [{ children: [{ label: 'safe' }] }],
    });
    expect(JSON.stringify(source)).toBe(original);
  });

  it('applies the sanitizer to every HTTP response body', async () => {
    const interceptor = new InternalResponseSanitizerInterceptor();
    const handler = {
      handle: () =>
        of({
          safe: 'visible',
          sha256_checksum: CHECKSUM,
          nested: [{ storage_path: '/internal/path', label: 'safe' }],
        }),
    };

    const result = await firstValueFrom(
      interceptor.intercept({} as any, handler as any),
    );

    expect(result).toEqual({
      safe: 'visible',
      nested: [{ label: 'safe' }],
    });
  });

  it('redacts checksum keys before audit payload persistence', () => {
    const redacted = redactSensitive({
      sha256_checksum: CHECKSUM,
      nested: { checksum: CHECKSUM, label: 'safe' },
    }) as any;

    expect(redacted.sha256_checksum).toBe('[REDACTED]');
    expect(redacted.nested.checksum).toBe('[REDACTED]');
    expect(redacted.nested.label).toBe('safe');
  });

  it('removes checksums and storage coordinates from generic audit values', () => {
    const mapped = toSafeAuditLog({
      id: 1,
      action: 'DOCUMENT_VERSION_CREATED',
      entity_type: 'document_version',
      description: 'version created',
      old_values: null,
      new_values: {
        sha256_checksum: CHECKSUM,
        storage_bucket: 'secret-bucket',
        classification: 'internal',
        nested: [{ expected_hash: CHECKSUM, version_number: 1 }],
      },
    } as any);

    expectNoInternalMetadata(mapped);
    expect(mapped.new_values).toEqual({
      classification: 'internal',
      nested: [{ version_number: 1 }],
    });
  });

  it('removes hash fields from audit integrity and export responses', () => {
    const integrity = toSafeAuditIntegrityCheck({
      id: 2,
      status: 'passed',
      expected_hash: CHECKSUM,
      actual_hash: CHECKSUM,
      details: { previous_hash: CHECKSUM, records_checked: 1 },
    } as any);
    const exportLog = toSafeAuditExportLog({
      id: 3,
      export_number: 'AUDIT-1',
      checksum: CHECKSUM,
      filters: { checksum: CHECKSUM, format: 'json' },
      details: { export_checksum: CHECKSUM },
    } as any);

    expectNoInternalMetadata(integrity);
    expectNoInternalMetadata(exportLog);
    expect(integrity).not.toHaveProperty('expected_hash');
    expect(integrity).not.toHaveProperty('actual_hash');
    expect(exportLog).not.toHaveProperty('checksum');
    expect(exportLog.filters).toEqual({ format: 'json' });
  });

  it('omits checksum from a successful audit export response', async () => {
    const auditRow = {
      id: 9,
      action: 'DOCUMENT_VERSION_CREATED',
      entity_type: 'document_version',
      entity_id: 21,
      description: 'version created',
      old_values: null,
      new_values: { sha256_checksum: CHECKSUM, version_number: 1 },
      created_at: new Date('2026-01-01T00:00:00.000Z'),
    };
    const auditQuery = {
      select: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([auditRow]),
    };
    const exportNumberQuery = {
      setLock: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(null),
    };
    const manager: any = {
      getRepository: jest.fn((entity: { name?: string }) =>
        entity.name === 'AuditExportLog'
          ? { createQueryBuilder: () => exportNumberQuery }
          : {},
      ),
      create: jest.fn((_entity: unknown, value: any) => value),
      save: jest.fn(async (_entity: unknown, value: any) => ({
        ...value,
        id: 17,
      })),
    };
    const dataSource: any = {
      transaction: jest.fn(async (work: (value: any) => Promise<any>) =>
        work(manager),
      ),
    };
    const auditService: any = {
      createCritical: jest.fn().mockResolvedValue({ id: 99 }),
    };
    const access: any = {
      validateReason: jest.fn(),
      normalizePagination: jest.fn().mockReturnValue({ page: 1, limit: 25 }),
      resolveScope: jest.fn().mockResolvedValue({
        user: { id: 1 },
        roleCode: 'system_administrator',
        departmentId: null,
        mappedDepartmentId: null,
        sectionId: null,
        unrestricted: true,
        topSecretCrossDepartment: false,
      }),
      applyDateFilters: jest.fn(),
      paginate: jest.fn().mockResolvedValue({
        items: [auditRow],
        pagination: { page: 1, limit: 25, total: 1 },
      }),
    };
    const service = new AuditExportsService(
      {} as any,
      { createQueryBuilder: () => auditQuery } as any,
      dataSource,
      auditService,
      access,
    );

    const result = await service.export(
      { format: AuditExportFormat.JSON, reason: 'compliance review' },
      { userId: 1, roleCode: 'system_administrator', departmentId: null },
    );

    expect(result).not.toHaveProperty('checksum');
    expect(result.log).not.toHaveProperty('checksum');
    expectNoInternalMetadata(result.records);
  });

  it('redacts internal keys before AuditService persists a critical record', async () => {
    const repository = {
      create: jest.fn((value: any) => value),
      save: jest.fn(async (value: any) => value),
    };
    const service = new AuditService(repository as any);

    const saved = await service.createCritical(
      {
        action: 'AUDIT_EXPORT_CREATED',
        entity_type: 'audit_export_log',
        new_values: {
          checksum: CHECKSUM,
          nested: { sha256_checksum: CHECKSUM },
          format: 'json',
        },
      },
      { getRepository: () => repository } as any,
    );

    expect(saved.new_values).toEqual({
      checksum: '[REDACTED]',
      nested: { sha256_checksum: '[REDACTED]' },
      format: 'json',
    });
  });
});
