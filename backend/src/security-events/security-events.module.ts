import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuditModule } from '../audit/audit.module';
import { GuardsModule } from '../auth/guards/guards.module';
import { DocumentAccessModule } from '../document-access/document-access.module';

import { SecurityEvent } from './security-event.entity/security-event.entity';
import { SecurityEventRule } from './security-event.entity/security-event-rule.entity/security-event-rule.entity';
import { SecurityEventOccurrence } from './security-event.entity/security-event-occurrence.entity/security-event-occurrence.entity';
import { SecurityEventRuleVersion } from './security-event.entity/security-event-rule-version.entity/security-event-rule-version.entity';
import { SecurityEventRuleTrigger } from './security-event.entity/security-event-rule-trigger.entity/security-event-rule-trigger.entity';
import { SecurityEventStatusTransition } from './security-event.entity/security-event-status-transition.entity/security-event-status-transition.entity';
import { SecurityEventRulesController } from './security-event-rules.controller';
import { SecurityEventRulesService } from './security-event-rules.service';
import { SecurityEventsController } from './security-events.controller';
import { SecurityEventsService } from './security-events.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SecurityEvent,
      SecurityEventRule,
      SecurityEventOccurrence,
      SecurityEventStatusTransition,
      SecurityEventRuleVersion,
      SecurityEventRuleTrigger,
    ]),
    DocumentAccessModule,
    AuditModule,
    GuardsModule,
  ],
  controllers: [SecurityEventsController, SecurityEventRulesController],
  providers: [SecurityEventsService, SecurityEventRulesService],
  exports: [SecurityEventsService, SecurityEventRulesService],
})
export class SecurityEventsModule {}
