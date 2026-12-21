import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { GuardsModule } from '../auth/guards/guards.module';
import { DocumentAccessModule } from '../document-access/document-access.module';
import { SecurityEvent } from '../security-events/security-event.entity/security-event.entity';
import { SecurityEventOccurrence } from '../security-events/security-event.entity/security-event-occurrence.entity/security-event-occurrence.entity';

import { AuditService } from './audit.service';
import { AuditLog } from './audit-log.entity/audit-log.entity';
import { AuditLogIntegrityCheck } from './audit-log-integrity-check.entity/audit-log-integrity-check.entity';
import { AuditExportLog } from './audit-export-log.entity/audit-export-log.entity';
import { AuditIntegrityController } from './audit-integrity.controller';
import { AuditIntegrityService } from './audit-integrity.service';
import { AuditExportsController } from './audit-exports.controller';
import { AuditExportsService } from './audit-exports.service';
import { AuditTrailController } from './audit-trail.controller';
import { AuditTrailService } from './audit-trail.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AuditLog,
      AuditLogIntegrityCheck,
      AuditExportLog,
      // The integrity service appends immutable security events on failure.
      // Registering the entities directly avoids a circular module import.
      SecurityEvent,
      SecurityEventOccurrence,
    ]),
    DocumentAccessModule,
    GuardsModule,
  ],
  controllers: [AuditIntegrityController, AuditExportsController, AuditTrailController],
  providers: [AuditService, AuditIntegrityService, AuditExportsService, AuditTrailService],
  exports: [AuditService, AuditIntegrityService, AuditExportsService, AuditTrailService],
})
export class AuditModule {}
