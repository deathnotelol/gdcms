import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  Repository,
  SelectQueryBuilder,
} from 'typeorm';
import { createHash } from 'crypto';

import {
  DocumentAccessService,
  Step6Actor,
  Step6DateQuery,
  Step6Scope,
} from '../document-access/document-access.service';
import { createIntegrityFailureSecurityEvent } from '../security-events/security-event-append.util';

import {
  AuditIntegrityStatus,
  AuditIntegrityTrigger,
} from './audit-security.enums';
import { stableStringify } from './audit-redaction.util';
import { AuditLog } from './audit-log.entity/audit-log.entity';
import { AuditLogIntegrityCheck } from './audit-log-integrity-check.entity/audit-log-integrity-check.entity';
import { AuditService } from './audit.service';
import { AuditIntegrityQueryDto } from './dto/audit-integrity-query.dto/audit-integrity-query.dto';
import {
  toPaginatedAuditIntegrityCheckResponse,
  toSafeAuditIntegrityCheck,
} from './audit-security.mapper';

const AUDIT_ENTITY_TYPE = 'audit_log_integrity_check';
const SYSTEM_ADMINISTRATOR = 'system_administrator';
const EXECUTIVE_OFFICER = 'executive_officer';

interface IntegrityRowQuery extends Step6DateQuery {
  maxAuditId?: number;
}

@Injectable()
export class AuditIntegrityService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AuditIntegrityService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    @InjectRepository(AuditLogIntegrityCheck)
    private readonly checkRepository: Repository<AuditLogIntegrityCheck>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly access: DocumentAccessService,
  ) {}

  /**
   * Integrity-check policy (F23/F24):
   * - Startup: enabled by default; set AUDIT_INTEGRITY_STARTUP_CHECK=false to
   *   opt out. One full-history check runs with the `startup` trigger.
   * - Scheduled: AUDIT_INTEGRITY_INTERVAL_MS enables recurring checks when it
   *   is a finite value of at least 60_000 ms; unset/invalid disables it.
   * - On demand: system administrators may run a scoped check through the API.
   *
   * Every failed check appends both a critical audit log and a CRITICAL
   * `audit_tampering` security event inside the same transaction. Process-level
   * failures (for example, a check that cannot complete) append the same kind
   * of security event after their failed transaction rolls back.
   */
  onModuleInit(): void {
    const startupCheck = (
      process.env.AUDIT_INTEGRITY_STARTUP_CHECK ?? 'true'
    ).toLowerCase();
    if (startupCheck !== 'false' && startupCheck !== '0' && startupCheck !== 'no') {
      void this.runStartup();
    }

    const intervalMs = Number(process.env.AUDIT_INTEGRITY_INTERVAL_MS ?? 0);
    if (!Number.isFinite(intervalMs) || intervalMs < 60_000) {
      return;
    }

    this.timer = setInterval(() => {
      void this.runScheduled();
    }, intervalMs);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async run(actor: Step6Actor, query: AuditIntegrityQueryDto): Promise<any> {
    const scope = await this.access.resolveScope(actor);
    this.assertIntegrityReader(scope);
    if (scope.roleCode !== SYSTEM_ADMINISTRATOR) {
      throw new ForbiddenException(
        'Only system administrators may run audit integrity checks.',
      );
    }

    try {
      return await this.runInternal(
        AuditIntegrityTrigger.ON_DEMAND,
        scope.user.id,
        scope.roleCode,
        query,
      );
    } catch (error) {
      await this.emitIntegrityProcessFailure(
        AuditIntegrityTrigger.ON_DEMAND,
        error,
      );
      throw error;
    }
  }

  async findAll(
    actor: Step6Actor,
    query: AuditIntegrityQueryDto,
  ): Promise<any> {
    const { page, limit } = this.access.normalizePagination(query);
    const scope = await this.access.resolveScope(actor);
    this.assertIntegrityReader(scope);

    const qb = this.buildCheckQuery();
    this.access.applyDateFilters(qb, query, 'check.completed_at');

    if (query.status !== undefined) {
      qb.andWhere('check.status = :status', { status: query.status });
    }
    if (query.trigger !== undefined) {
      qb.andWhere('check.trigger = :trigger', { trigger: query.trigger });
    }

    const { items, pagination } = await this.access.paginate(
      qb,
      page,
      limit,
      'check.completed_at',
      'check.id',
    );

    return toPaginatedAuditIntegrityCheckResponse(items, pagination);
  }

  async findOne(actor: Step6Actor, checkId: number): Promise<any> {
    const scope = await this.access.resolveScope(actor);
    this.assertIntegrityReader(scope);

    const check = await this.buildCheckQuery()
      .where('check.id = :checkId', { checkId })
      .getOne();

    if (!check) {
      throw new NotFoundException('Audit integrity check not found.');
    }

    return toSafeAuditIntegrityCheck(check);
  }

  private assertIntegrityReader(scope: Step6Scope): void {
    if (
      scope.roleCode !== SYSTEM_ADMINISTRATOR &&
      scope.roleCode !== EXECUTIVE_OFFICER
    ) {
      throw new ForbiddenException(
        'Your role cannot access audit integrity records.',
      );
    }
  }

  private async runInternal(
    trigger: AuditIntegrityTrigger,
    actorUserId: number | null,
    actorRole: string | null,
    query: AuditIntegrityQueryDto,
  ): Promise<any> {
    if (this.running) {
      throw new ForbiddenException(
        'An audit integrity check is already running.',
      );
    }
    this.running = true;

    try {
      const startedAt = new Date();
      const fromDate = this.resolveDateValue(
        query.from_date,
        query.fromDate,
        'from_date',
        'fromDate',
      );
      const toDate = this.resolveDateValue(
        query.to_date,
        query.toDate,
        'to_date',
        'toDate',
      );

      return await this.dataSource.transaction(async (manager) => {
        const rows = await this.loadAuditRows(manager, query);
        const actualHash = this.hashRows(rows);
        const previous = await this.findPreviousCheck(
          manager,
          fromDate,
          toDate,
        );
        const expectedHash = previous?.actual_hash ?? null;
        const previousLastAuditId = this.previousLastAuditId(previous);

        let mismatchCount = 0;
        if (previous && expectedHash !== null) {
          const verifiedRows =
            previousLastAuditId !== null
              ? await this.loadAuditRows(manager, {
                  from_date: previous.from_date ?? undefined,
                  to_date: previous.to_date ?? undefined,
                  maxAuditId: previousLastAuditId,
                })
              : rows;
          const verifiedHash = this.hashRows(verifiedRows);
          mismatchCount = verifiedHash === expectedHash ? 0 : 1;
        }

        const status =
          mismatchCount > 0
            ? AuditIntegrityStatus.FAILED
            : AuditIntegrityStatus.PASSED;

        const check = manager.create(AuditLogIntegrityCheck, {
          trigger,
          status,
          from_date: fromDate,
          to_date: toDate,
          records_checked: rows.length,
          mismatch_count: mismatchCount,
          expected_hash: expectedHash,
          actual_hash: actualHash,
          started_at: startedAt,
          completed_at: new Date(),
          actor_user_id: actorUserId,
          actor_role: actorRole,
          error_message:
            mismatchCount > 0
              ? 'Previously verified audit records differ from the last successful check.'
              : null,
          details: {
            row_count: rows.length,
            first_audit_id: rows[0]?.id ?? null,
            last_audit_id: rows[rows.length - 1]?.id ?? null,
            previous_check_id: previous?.id ?? null,
            verified_last_audit_id: previousLastAuditId,
          },
        });
        const saved = await manager.save(AuditLogIntegrityCheck, check);

        await this.auditService.createCritical(
          {
            user_id: actorUserId,
            action:
              status === AuditIntegrityStatus.PASSED
                ? 'AUDIT_INTEGRITY_CHECK_PASSED'
                : 'AUDIT_INTEGRITY_CHECK_FAILED',
            entity_type: AUDIT_ENTITY_TYPE,
            entity_id: saved.id,
            description:
              status === AuditIntegrityStatus.PASSED
                ? 'Audit log integrity check passed.'
                : 'Audit log integrity check detected a hash mismatch.',
            old_values: null,
            new_values: {
              id: saved.id,
              trigger: saved.trigger,
              status: saved.status,
              records_checked: saved.records_checked,
              mismatch_count: saved.mismatch_count,
              previous_check_id: previous?.id ?? null,
              expected_hash: saved.expected_hash,
              actual_hash: saved.actual_hash,
            },
          },
          manager,
        );

        // F23/F24: a failed integrity verification is a critical security
        // signal, not merely an audit row. The append-only security event is
        // committed in the same transaction as the failed check and its
        // critical audit record.
        if (status === AuditIntegrityStatus.FAILED) {
          await createIntegrityFailureSecurityEvent(manager, {
            reason: 'Audit log integrity verification failed.',
            description:
              'A previously verified audit log hash no longer matches the stored records.',
            details: {
              check_id: saved.id,
              trigger: saved.trigger,
              status: saved.status,
              mismatch_count: saved.mismatch_count,
              expected_hash: saved.expected_hash,
              actual_hash: saved.actual_hash,
              previous_check_id: previous?.id ?? null,
              source: 'audit_integrity_check',
            },
            checkId: saved.id,
          });
        }

        return this.loadDetail(manager, saved.id);
      });
    } finally {
      this.running = false;
    }
  }

  private async runStartup(): Promise<void> {
    try {
      await this.runInternal(AuditIntegrityTrigger.STARTUP, null, null, {});
    } catch (error) {
      this.logger.error(
        `Startup audit integrity check failed: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
      await this.emitIntegrityProcessFailure(
        AuditIntegrityTrigger.STARTUP,
        error,
      );
    }
  }

  private async runScheduled(): Promise<void> {
    try {
      await this.runInternal(AuditIntegrityTrigger.SCHEDULED, null, null, {});
    } catch (error) {
      this.logger.error(
        `Scheduled audit integrity check failed: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
      await this.emitIntegrityProcessFailure(
        AuditIntegrityTrigger.SCHEDULED,
        error,
      );
    }
  }

  /**
   * The failed check transaction has already rolled back here, so append a
   * standalone immutable security event without echoing the raw error text.
   */
  private async emitIntegrityProcessFailure(
    trigger: AuditIntegrityTrigger,
    error: unknown,
  ): Promise<void> {
    try {
      await this.dataSource.transaction(async (manager) => {
        await createIntegrityFailureSecurityEvent(manager, {
          reason: 'Audit integrity check could not complete.',
          description:
            'An automated audit integrity check failed before a verification result could be stored.',
          details: {
            trigger,
            status: 'process_failure',
            error_type:
              error instanceof Error ? error.constructor.name : 'UnknownError',
            source: 'audit_integrity_check',
          },
          checkId: 0,
        });
      });
    } catch (eventError) {
      this.logger.error(
        `Could not append audit integrity failure security event: ${
          eventError instanceof Error ? eventError.message : 'unknown error'
        }`,
      );
    }
  }

  private async loadAuditRows(
    manager: EntityManager,
    query: IntegrityRowQuery,
  ): Promise<AuditLog[]> {
    const qb = manager
      .getRepository(AuditLog)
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
      ])
      .orderBy('log.id', 'ASC');

    this.access.applyDateFilters(qb, query, 'log.created_at');

    if (query.maxAuditId !== undefined) {
      qb.andWhere('log.id <= :maxAuditId', { maxAuditId: query.maxAuditId });
    }

    return qb.getMany();
  }

  private hashRows(rows: AuditLog[]): string {
    const rowHashes = rows.map((row) =>
      createHash('sha256').update(stableStringify(row)).digest('hex'),
    );

    return createHash('sha256').update(rowHashes.join('|')).digest('hex');
  }

  private previousLastAuditId(
    check: AuditLogIntegrityCheck | null,
  ): number | null {
    const details = check?.details;
    if (details?.row_count === 0) {
      return 0;
    }

    const value = details?.last_audit_id;
    const id = typeof value === 'string' ? Number(value) : value;

    return typeof id === 'number' && Number.isInteger(id) && id > 0 ? id : null;
  }

  private resolveDateValue(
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

  private async findPreviousCheck(
    manager: EntityManager,
    fromDate: string | null,
    toDate: string | null,
  ): Promise<AuditLogIntegrityCheck | null> {
    const qb = manager
      .getRepository(AuditLogIntegrityCheck)
      .createQueryBuilder('check')
      .where('check.status = :status', {
        status: AuditIntegrityStatus.PASSED,
      })
      .andWhere('check.expected_hash IS NULL OR check.actual_hash IS NOT NULL')
      .orderBy('check.completed_at', 'DESC')
      .addOrderBy('check.id', 'DESC');

    if (fromDate === null) {
      qb.andWhere('check.from_date IS NULL');
    } else {
      qb.andWhere('check.from_date = :fromDate', { fromDate });
    }
    if (toDate === null) {
      qb.andWhere('check.to_date IS NULL');
    } else {
      qb.andWhere('check.to_date = :toDate', { toDate });
    }

    return qb.getOne();
  }

  private buildCheckQuery(): SelectQueryBuilder<AuditLogIntegrityCheck> {
    return this.checkRepository
      .createQueryBuilder('check')
      .leftJoin('check.actor', 'actor')
      .addSelect(this.access.safeUserSelect('actor'))
      .leftJoin('actor.role', 'actorRole')
      .addSelect(['actorRole.id', 'actorRole.code']);
  }

  private async loadDetail(
    manager: EntityManager,
    checkId: number,
  ): Promise<any> {
    const check = await manager
      .getRepository(AuditLogIntegrityCheck)
      .createQueryBuilder('check')
      .leftJoin('check.actor', 'actor')
      .addSelect(this.access.safeUserSelect('actor'))
      .leftJoin('actor.role', 'actorRole')
      .addSelect(['actorRole.id', 'actorRole.code'])
      .where('check.id = :checkId', { checkId })
      .getOne();

    if (!check) {
      throw new NotFoundException('Audit integrity check not found.');
    }

    return toSafeAuditIntegrityCheck(check);
  }
}
