import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';

import { redactSensitive, redactText } from './audit-redaction.util';
import { AuditLog } from './audit-log.entity/audit-log.entity';

export interface AuditCreateData {
  user_id?: number | null;
  action: string;
  entity_type: string;
  entity_id?: number | null;
  description?: string | null;
  old_values?: Record<string, any> | null;
  new_values?: Record<string, any> | null;
  ip_address?: string | null;
  user_agent?: string | null;
}

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>,
  ) {}

  async create(
    data: AuditCreateData,
    manager?: EntityManager,
  ): Promise<AuditLog> {
    const repository = manager
      ? manager.getRepository(AuditLog)
      : this.auditLogRepository;

    const auditLog = repository.create({
      user_id: data.user_id ?? null,
      action: redactText(data.action) ?? '',
      entity_type: redactText(data.entity_type) ?? '',
      entity_id: data.entity_id ?? null,
      description: redactText(data.description),
      old_values: data.old_values ? redactSensitive(data.old_values) : null,
      new_values: data.new_values ? redactSensitive(data.new_values) : null,
      ip_address: data.ip_address ?? null,
      user_agent: redactText(data.user_agent),
    });

    return repository.save(auditLog);
  }

  /**
   * Critical operations must never continue when their audit record cannot be
   * written. Callers must pass the active transaction manager so a failure
   * rolls back the protected state change as well.
   */
  async createCritical(
    data: AuditCreateData,
    manager: EntityManager,
  ): Promise<AuditLog> {
    try {
      return await this.create(data, manager);
    } catch {
      throw new InternalServerErrorException(
        'Critical audit logging failed. The operation was aborted.',
      );
    }
  }
}
