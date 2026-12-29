import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';

import { DocumentAccessService, Step6Actor, Step6Scope } from '../document-access/document-access.service';
import { User } from '../users/user.entity';
import { UserDepartmentAssignment } from '../user-department-assignments/user-department-assignment.entity/user-department-assignment.entity';
import { UserSectionAssignment } from '../user-section-assignments/user-section-assignment.entity/user-section-assignment.entity';

import { applyAuditClassificationPolicy, redactSensitive } from './audit-redaction.util';
import { AuditLog } from './audit-log.entity/audit-log.entity';
import { toSafeAuditLog } from './audit-security.mapper';
import { AuditTrailQueryDto } from './dto/audit-trail-query.dto/audit-trail-query.dto';

const SYSTEM_ADMINISTRATOR = 'system_administrator';
const EXECUTIVE_OFFICER = 'executive_officer';
const ASSISTANT_SECRETARY = 'assistant_secretary';
const MAX_AUDIT_TRAIL_SCAN = 10000;

@Injectable()
export class AuditTrailService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>,
    private readonly access: DocumentAccessService,
  ) {}

  async findAll(actor: Step6Actor, query: AuditTrailQueryDto): Promise<any> {
    const { page, limit } = this.access.normalizePagination(query);
    const scope = await this.access.resolveScope(actor);
    this.assertAuditReader(scope);

    const qb = this.buildAuditQuery();
    this.access.applyDateFilters(qb, query, 'log.created_at');

    if (query.action) qb.andWhere('log.action = :action', { action: query.action });
    if (query.entity_type) qb.andWhere('log.entity_type = :entityType', { entityType: query.entity_type });
    if (query.entity_id !== undefined) qb.andWhere('log.entity_id = :entityId', { entityId: query.entity_id });
    if (query.user_id !== undefined) qb.andWhere('log.user_id = :userId', { userId: query.user_id });

    await this.applyDepartmentScope(qb, scope);

    // Classification filtering must happen before pagination and count are
    // returned; otherwise hidden Top Secret rows could leak through totals.
    // Bound the in-memory policy scan and require narrower filters above the cap.
    const rows = await qb
      .orderBy('log.created_at', 'DESC')
      .addOrderBy('log.id', 'DESC')
      .take(MAX_AUDIT_TRAIL_SCAN + 1)
      .getMany();

    if (rows.length > MAX_AUDIT_TRAIL_SCAN) {
      throw new BadRequestException(
        'Audit trail query matches too many records. Add a narrower date range or additional filters.',
      );
    }

    const visibleRows = applyAuditClassificationPolicy(scope, rows);
    const total = visibleRows.length;
    const start = (page - 1) * limit;
    const items = visibleRows.slice(start, start + limit);
    await this.attachActorAssignmentContext(items);

    return {
      data: items.map((row) => toSafeAuditLog(redactSensitive(row) as AuditLog)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNextPage: start + limit < total,
        hasPreviousPage: page > 1,
      },
    };
  }

  async findOne(actor: Step6Actor, id: number): Promise<any> {
    const scope = await this.access.resolveScope(actor);
    this.assertAuditReader(scope);
    const qb = this.buildAuditQuery().where('log.id = :id', { id });
    await this.applyDepartmentScope(qb, scope);
    const row = await qb.getOne();
    if (!row) throw new ForbiddenException('Audit record is not available in your scope.');

    const visible = applyAuditClassificationPolicy(scope, [row]);
    if (!visible.length) {
      throw new ForbiddenException('Audit record is not available under your classification access.');
    }
    await this.attachActorAssignmentContext(visible);
    return toSafeAuditLog(redactSensitive(visible[0]) as AuditLog);
  }



  private async attachActorAssignmentContext(rows: AuditLog[]): Promise<void> {
    const userIds = [...new Set(rows.map((row) => row.user_id).filter(
      (id): id is number => id !== null && id !== undefined,
    ))];
    if (!userIds.length || !rows.length) return;

    const eventDates = rows.map((row) => new Date(row.created_at).getTime()).filter(Number.isFinite);
    if (!eventDates.length) return;
    const earliestEvent = new Date(Math.min(...eventDates));
    const latestEvent = new Date(Math.max(...eventDates));

    const [departments, sections] = await Promise.all([
      this.auditLogRepository.manager
        .getRepository(UserDepartmentAssignment)
        .createQueryBuilder('assignment')
        .innerJoin('assignment.department', 'department')
        .select('assignment.user_id', 'user_id')
        .addSelect('assignment.start_date', 'start_date')
        .addSelect('assignment.end_date', 'end_date')
        .addSelect('department.name', 'department_name')
        .where('assignment.user_id IN (:...userIds)', { userIds })
        .andWhere('assignment.start_date <= :latestEvent', { latestEvent })
        .andWhere('(assignment.end_date IS NULL OR assignment.end_date > :earliestEvent)', { earliestEvent })
        .getRawMany<{ user_id: number; start_date: Date | string; end_date: Date | string | null; department_name: string }>(),
      this.auditLogRepository.manager
        .getRepository(UserSectionAssignment)
        .createQueryBuilder('assignment')
        .innerJoin('assignment.section', 'section')
        .select('assignment.user_id', 'user_id')
        .addSelect('assignment.start_date', 'start_date')
        .addSelect('assignment.end_date', 'end_date')
        .addSelect('section.name', 'section_name')
        .where('assignment.user_id IN (:...userIds)', { userIds })
        .andWhere('assignment.start_date <= :latestEvent', { latestEvent })
        .andWhere('(assignment.end_date IS NULL OR assignment.end_date > :earliestEvent)', { earliestEvent })
        .getRawMany<{ user_id: number; start_date: Date | string; end_date: Date | string | null; section_name: string }>(),
    ]);

    const isEffectiveAt = (assignment: { start_date: Date | string; end_date: Date | string | null }, at: Date) => {
      const start = new Date(assignment.start_date).getTime();
      const end = assignment.end_date ? new Date(assignment.end_date).getTime() : null;
      const time = at.getTime();
      return start <= time && (end === null || end > time);
    };

    for (const row of rows) {
      if (!row.user || !row.user_id) continue;
      const eventAt = new Date(row.created_at);
      const department = departments
        .filter((item) => Number(item.user_id) === row.user_id && isEffectiveAt(item, eventAt))
        .sort((a, b) => new Date(b.start_date).getTime() - new Date(a.start_date).getTime())[0];
      const section = sections
        .filter((item) => Number(item.user_id) === row.user_id && isEffectiveAt(item, eventAt))
        .sort((a, b) => new Date(b.start_date).getTime() - new Date(a.start_date).getTime())[0];
      (row.user as any).auditDepartmentName = department?.department_name ?? null;
      (row.user as any).auditSectionName = section?.section_name ?? null;
    }
  }

  private assertAuditReader(scope: Step6Scope): void {
    if (![SYSTEM_ADMINISTRATOR, EXECUTIVE_OFFICER, ASSISTANT_SECRETARY].includes(scope.roleCode)) {
      throw new ForbiddenException('Your role cannot access the audit trail.');
    }
    if (scope.roleCode === ASSISTANT_SECRETARY && !scope.mappedDepartmentId) {
      throw new ForbiddenException('An active Assistant Secretary mapping is required for audit trail access.');
    }
  }

  private async applyDepartmentScope(
    qb: SelectQueryBuilder<AuditLog>,
    scope: Step6Scope,
  ): Promise<void> {
    if (scope.roleCode !== ASSISTANT_SECRETARY) return;
    const departmentIds = [scope.departmentId, scope.mappedDepartmentId].filter(
      (value): value is number => value !== null && value !== undefined,
    );
    if (!departmentIds.length) {
      qb.andWhere('1 = 0');
      return;
    }
    const users = await this.auditLogRepository.manager
      .getRepository(User)
      .createQueryBuilder('user')
      .select('user.id', 'id')
      .where('user.department_id IN (:...departmentIds)', { departmentIds })
      .getRawMany<{ id: number }>();
    const userIds = users.map((item) => Number(item.id)).filter(Number.isInteger);
    if (!userIds.length) {
      qb.andWhere('1 = 0');
      return;
    }
    qb.andWhere('log.user_id IN (:...auditUserIds)', { auditUserIds: userIds });
  }

  private buildAuditQuery(): SelectQueryBuilder<AuditLog> {
    return this.auditLogRepository
      .createQueryBuilder('log')
      .leftJoinAndSelect('log.user', 'actor')
      .leftJoinAndSelect('actor.role', 'actorRole')
      .leftJoinAndSelect('actor.department', 'actorDepartment')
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
      'actor.id',
      'actor.username',
      'actor.fullName',
      'actor.position',
      'actor.email',
      'actor.departmentId',
      'actor.roleId',
      'actorRole.id',
      'actorRole.code',
      'actorDepartment.id',
      'actorDepartment.name',
      'actorDepartment.code',
    ]);
  }
}
