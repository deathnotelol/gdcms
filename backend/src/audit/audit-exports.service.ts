import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  Repository,
  SelectQueryBuilder,
} from 'typeorm';
import { createHash, randomUUID } from 'crypto';

import {
  DocumentAccessService,
  Step6Actor,
  Step6Scope,
} from '../document-access/document-access.service';
import { User } from '../users/user.entity';

import { AuditExportFormat, AuditExportStatus } from './audit-security.enums';
import {
  containsTopSecret,
  redactExportFilters,
  redactSensitive,
  redactText,
  redactedErrorSummary,
  redactTopSecretValues,
  stableStringify,
} from './audit-redaction.util';
import { AuditLog } from './audit-log.entity/audit-log.entity';
import { AuditExportLog } from './audit-export-log.entity/audit-export-log.entity';
import { AuditService } from './audit.service';
import { AuditExportQueryDto } from './dto/audit-export-query.dto/audit-export-query.dto';
import {
  toPaginatedAuditExportLogResponse,
  toSafeAuditExportLog,
  toSafeAuditLog,
} from './audit-security.mapper';

const AUDIT_ENTITY_TYPE = 'audit_export_log';
const SYSTEM_ADMINISTRATOR = 'system_administrator';
const EXECUTIVE_OFFICER = 'executive_officer';
const ASSISTANT_SECRETARY = 'assistant_secretary';

export interface CreateAuditExportInput {
  format: AuditExportFormat;
  reason: string;
  fromDate?: string;
  toDate?: string;
  from_date?: string;
  to_date?: string;
  page?: number;
  limit?: number;
  action?: string;
  entityType?: string;
  entityId?: number;
  userId?: number;
}

@Injectable()
export class AuditExportsService {
  private readonly logger = new Logger(AuditExportsService.name);

  constructor(
    @InjectRepository(AuditExportLog)
    private readonly exportLogRepository: Repository<AuditExportLog>,
    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly access: DocumentAccessService,
  ) {}

  async export(input: CreateAuditExportInput, actor: Step6Actor): Promise<any> {
    this.access.validateReason(
      input.reason,
      'A reason is required for an audit export.',
    );
    const { page, limit } = this.access.normalizePagination(input);

    try {
      return await this.dataSource.transaction(async (manager) => {
        const scope = await this.access.resolveScope(actor, manager);
      this.assertAuditReader(scope);

      const filters = this.buildFilters(input);
      const qb = this.buildAuditQuery();
      this.access.applyDateFilters(
        qb,
        {
          from_date: input.from_date,
          to_date: input.to_date,
          fromDate: input.fromDate,
          toDate: input.toDate,
        },
        'log.created_at',
      );

      if (input.action) {
        qb.andWhere('log.action = :action', { action: input.action });
      }
      if (input.entityType) {
        qb.andWhere('log.entity_type = :entityType', {
          entityType: input.entityType,
        });
      }
      if (input.entityId !== undefined) {
        qb.andWhere('log.entity_id = :entityId', { entityId: input.entityId });
      }
      if (input.userId !== undefined) {
        qb.andWhere('log.user_id = :userId', { userId: input.userId });
      }

      await this.applyExportScope(manager, qb, scope);

      const { items, pagination } = await this.access.paginate(
        qb,
        page,
        limit,
        'log.created_at',
        'log.id',
      );

      const visibleItems = this.applyClassificationPolicy(scope, items);
      const redactedRecords = visibleItems.map((item) =>
        toSafeAuditLog(redactSensitive(item) as AuditLog),
      );
      const checksum = createHash('sha256')
        .update(stableStringify(redactedRecords))
        .digest('hex');

      const exportNumber = this.buildExportNumber();
      await this.ensureExportNumberAvailable(manager, exportNumber);

      const exportLog = manager.create(AuditExportLog, {
        export_number: exportNumber,
        requested_by: scope.user.id,
        actor_role: scope.roleCode,
        department_id:
          scope.roleCode === ASSISTANT_SECRETARY
            ? (scope.mappedDepartmentId ?? scope.departmentId)
            : null,
        format: input.format,
        status: AuditExportStatus.COMPLETED,
        reason: input.reason.trim(),
        filters: redactExportFilters(filters),
        record_count: redactedRecords.length,
        checksum,
        exported_at: new Date(),
        error_message: null,
        details: {
          pagination,
          admin_classification_filter_applied:
            scope.roleCode === SYSTEM_ADMINISTRATOR,
          executive_top_secret_values_redacted:
            scope.roleCode === EXECUTIVE_OFFICER,
        },
      });
      const savedLog = await manager.save(AuditExportLog, exportLog);

      await this.auditService.createCritical(
        {
          user_id: scope.user.id,
          action: 'AUDIT_EXPORT_COMPLETED',
          entity_type: AUDIT_ENTITY_TYPE,
          entity_id: savedLog.id,
          description: 'Audit export completed with redacted records.',
          old_values: null,
          new_values: {
            id: savedLog.id,
            export_number: savedLog.export_number,
            format: savedLog.format,
            record_count: savedLog.record_count,
            filters: savedLog.filters,
            checksum: savedLog.checksum,
          },
        },
        manager,
      );

      return {
        log: toSafeAuditExportLog(savedLog),
        records: redactedRecords,
        checksum,
        content:
          input.format === AuditExportFormat.CSV
            ? this.toCsv(redactedRecords)
            : undefined,
      };
      });
    } catch (error) {
      // The original transaction rolled back. Persist the failure record and
      // critical audit event in a separate transaction, then rethrow the
      // original error so the caller still sees the real outcome.
      await this.recordFailedExport(input, actor, error, page, limit);
      throw error;
    }
  }

  /**
   * F22: every failed or denied export writes an append-only FAILED record and
   * a critical audit event. Filters, reasons and error messages are redacted
   * before persistence; raw exception messages are never stored.
   */
  private async recordFailedExport(
    input: CreateAuditExportInput,
    actor: Step6Actor,
    error: unknown,
    page: number,
    limit: number,
  ): Promise<void> {
    let scope: Step6Scope | null = null;
    try {
      scope = await this.access.resolveScope(actor);
    } catch {
      // Scope resolution itself may be the reason the export failed.
      scope = null;
    }

    let filters: Record<string, any> | null;
    try {
      filters = redactExportFilters(this.buildFilters(input));
    } catch {
      // Conflicting date aliases must not leak into the failure record.
      filters = { format: input.format, page, limit, filters_redacted: true };
    }

    const errorSummary = redactedErrorSummary(error);
    const reason = redactText(input.reason) ?? '';
    const exportedAt = new Date();
    const checksum = createHash('sha256')
      .update(
        stableStringify({
          status: AuditExportStatus.FAILED,
          filters,
          error: errorSummary,
          exported_at: exportedAt.toISOString(),
        }),
      )
      .digest('hex');

    try {
      await this.dataSource.transaction(async (manager) => {
        const exportLog = manager.create(AuditExportLog, {
          export_number: this.buildExportNumber(),
          requested_by: scope?.user?.id ?? actor.userId,
          actor_role: scope?.roleCode ?? actor.roleCode ?? null,
          department_id:
            scope?.roleCode === ASSISTANT_SECRETARY
              ? (scope.mappedDepartmentId ?? scope.departmentId)
              : (scope?.departmentId ?? actor.departmentId ?? null),
          format: input.format,
          status: AuditExportStatus.FAILED,
          reason,
          filters,
          record_count: 0,
          checksum,
          exported_at: exportedAt,
          error_message: errorSummary,
          details: {
            failure: true,
            filters_redacted: true,
            error_message_redacted: true,
          },
        });
        const savedLog = await manager.save(AuditExportLog, exportLog);

        await this.auditService.createCritical(
          {
            user_id: scope?.user?.id ?? actor.userId,
            action: 'AUDIT_EXPORT_FAILED',
            entity_type: AUDIT_ENTITY_TYPE,
            entity_id: savedLog.id,
            description: 'Audit export failed. Sensitive details redacted.',
            old_values: null,
            new_values: {
              id: savedLog.id,
              export_number: savedLog.export_number,
              status: savedLog.status,
              format: savedLog.format,
              record_count: savedLog.record_count,
              filters: savedLog.filters,
              checksum: savedLog.checksum,
            },
          },
          manager,
        );
      });
    } catch (loggingError) {
      // The original export error is still returned to the caller.
      this.logger.error(
        `Could not persist failed audit export record: ${
          loggingError instanceof Error ? loggingError.message : 'unknown error'
        }`,
      );
    }
  }

  async findAll(actor: Step6Actor, query: AuditExportQueryDto): Promise<any> {
    const { page, limit } = this.access.normalizePagination(query);
    const scope = await this.access.resolveScope(actor);
    this.assertAuditReader(scope);

    const qb = this.buildExportQuery();
    this.access.applyDateFilters(qb, query, 'log.exported_at');

    if (query.format !== undefined) {
      qb.andWhere('log.format = :format', { format: query.format });
    }
    if (query.status !== undefined) {
      qb.andWhere('log.status = :status', { status: query.status });
    }
    if (query.requested_by !== undefined) {
      qb.andWhere('log.requested_by = :requestedBy', {
        requestedBy: query.requested_by,
      });
    }
    if (query.department_id !== undefined) {
      this.assertRequestedDepartment(scope, query.department_id);
      qb.andWhere('log.department_id = :departmentId', {
        departmentId: query.department_id,
      });
    }
    this.applyExportLogScope(qb, scope, 'log');

    const { items, pagination } = await this.access.paginate(
      qb,
      page,
      limit,
      'log.exported_at',
      'log.id',
    );

    return toPaginatedAuditExportLogResponse(items, pagination);
  }

  async findOne(actor: Step6Actor, logId: number): Promise<any> {
    const scope = await this.access.resolveScope(actor);
    this.assertAuditReader(scope);

    const qb = this.buildExportQuery().where('log.id = :logId', { logId });
    this.applyExportLogScope(qb, scope, 'log');
    const log = await qb.getOne();

    if (!log) {
      throw new NotFoundException('Audit export log not found.');
    }

    return toSafeAuditExportLog(log);
  }

  private assertAuditReader(scope: Step6Scope): void {
    const role = scope.roleCode;
    if (
      role !== SYSTEM_ADMINISTRATOR &&
      role !== EXECUTIVE_OFFICER &&
      role !== ASSISTANT_SECRETARY
    ) {
      throw new ForbiddenException(
        'Your role cannot access audit export operations.',
      );
    }
    if (role === ASSISTANT_SECRETARY && !scope.mappedDepartmentId) {
      throw new ForbiddenException(
        'An active Assistant Secretary mapping is required for audit export.',
      );
    }
  }

  private assertRequestedDepartment(
    scope: Step6Scope,
    departmentId: number,
  ): void {
    if (
      scope.roleCode === ASSISTANT_SECRETARY &&
      !this.access.isDepartmentInScope(scope, departmentId)
    ) {
      throw new ForbiddenException(
        'The requested Department is outside your audit export scope.',
      );
    }
  }

  private resolveDateAlias(
    snakeCase: string | undefined,
    camelCase: string | undefined,
    snakeName: string,
    camelName: string,
  ): string | null {
    if (
      snakeCase !== undefined &&
      camelCase !== undefined &&
      snakeCase !== camelCase
    ) {
      throw new BadRequestException(
        `Conflicting values provided for ${snakeName} and ${camelName}.`,
      );
    }

    return snakeCase ?? camelCase ?? null;
  }

  private buildFilters(input: CreateAuditExportInput): Record<string, any> {
    return {
      format: input.format,
      from_date: this.resolveDateAlias(
        input.from_date,
        input.fromDate,
        'from_date',
        'fromDate',
      ),
      to_date: this.resolveDateAlias(
        input.to_date,
        input.toDate,
        'to_date',
        'toDate',
      ),
      page: input.page ?? 1,
      limit: input.limit ?? 20,
      action: input.action ?? null,
      entity_type: input.entityType ?? null,
      entity_id: input.entityId ?? null,
      user_id: input.userId ?? null,
    };
  }

  private buildAuditQuery(): SelectQueryBuilder<AuditLog> {
    return this.auditLogRepository
      .createQueryBuilder('log')
      .select([
        'log.id',
        'log.user_id',
        'log.action',
        'log.entity_type',
        'log.entity_id',
        'log.description',
        'log.old_values',
        'log.new_values',
        'log.ip_address',
        'log.user_agent',
        'log.created_at',
      ]);
  }

  private async applyExportScope(
    manager: EntityManager,
    qb: SelectQueryBuilder<AuditLog>,
    scope: Step6Scope,
  ): Promise<void> {
    if (scope.roleCode !== ASSISTANT_SECRETARY) {
      return;
    }

    const departmentIds = [scope.departmentId, scope.mappedDepartmentId].filter(
      (value): value is number => value !== null && value !== undefined,
    );
    const userIds = await manager
      .getRepository(User)
      .createQueryBuilder('user')
      .select('user.id')
      .where('user.department_id IN (:...departmentIds)', {
        departmentIds: departmentIds.length ? departmentIds : [0],
      })
      .getMany();

    if (!userIds.length) {
      qb.andWhere('1 = 0');
      return;
    }

    qb.andWhere('log.user_id IN (:...exportUserIds)', {
      exportUserIds: userIds.map((user) => user.id),
    });
  }

  private applyExportLogScope(
    qb: SelectQueryBuilder<AuditExportLog>,
    scope: Step6Scope,
    alias: string,
  ): void {
    if (scope.roleCode !== ASSISTANT_SECRETARY) {
      return;
    }

    const departmentIds = [scope.departmentId, scope.mappedDepartmentId].filter(
      (value): value is number => value !== null && value !== undefined,
    );
    qb.andWhere(`${alias}.department_id IN (:...exportDepartmentIds)`, {
      exportDepartmentIds: departmentIds.length ? departmentIds : [0],
    });
  }

  /**
   * System administrators cannot see Top Secret records at all, so those audit
   * rows are excluded. Executive officers keep the audit metadata for
   * accountability, but Top Secret payloads are redacted before export.
   * Operational Top Secret document access rules are unchanged.
   */
  private applyClassificationPolicy(
    scope: Step6Scope,
    items: AuditLog[],
  ): AuditLog[] {
    if (scope.roleCode === SYSTEM_ADMINISTRATOR) {
      return items.filter((item) => {
        const values = [item.old_values, item.new_values];
        return !values.some((value) => containsTopSecret(value));
      });
    }

    if (scope.roleCode === EXECUTIVE_OFFICER) {
      return items.map(
        (item) =>
          ({
            ...item,
            old_values: item.old_values
              ? redactTopSecretValues(item.old_values)
              : null,
            new_values: item.new_values
              ? redactTopSecretValues(item.new_values)
              : null,
          }) as AuditLog,
      );
    }

    return items;
  }

  private buildExportNumber(): string {
    const stamp = new Date()
      .toISOString()
      .replace(/[-:TZ.]/g, '')
      .slice(0, 14);
    return `AUDIT-${stamp}-${randomUUID().slice(0, 8).toUpperCase()}`;
  }

  private async ensureExportNumberAvailable(
    manager: EntityManager,
    exportNumber: string,
  ): Promise<void> {
    const existing = await manager
      .getRepository(AuditExportLog)
      .createQueryBuilder('log')
      .setLock('pessimistic_write')
      .where('log.export_number = :exportNumber', { exportNumber })
      .getOne();

    if (existing) {
      throw new ConflictException('Audit export number collision detected.');
    }
  }

  private buildExportQuery(): SelectQueryBuilder<AuditExportLog> {
    return this.exportLogRepository
      .createQueryBuilder('log')
      .leftJoin('log.requester', 'requester')
      .addSelect(this.access.safeUserSelect('requester'))
      .leftJoin('requester.role', 'requesterRole')
      .addSelect(['requesterRole.id', 'requesterRole.code'])
      .leftJoin('log.department', 'department')
      .addSelect(this.access.safeDepartmentSelect('department'));
  }

  private toCsv(records: ReturnType<typeof toSafeAuditLog>[]): string {
    const headers = [
      'id',
      'user_id',
      'action',
      'entity_type',
      'entity_id',
      'description',
      'created_at',
    ];
    const escape = (value: unknown): string => {
      const text = value === null || value === undefined ? '' : String(value);
      return `"${text.replace(/"/g, '""')}"`;
    };
    const rows = records.map((record) =>
      headers.map((header) => escape((record as any)[header])).join(','),
    );
    return [headers.join(','), ...rows].join('\n');
  }
}
