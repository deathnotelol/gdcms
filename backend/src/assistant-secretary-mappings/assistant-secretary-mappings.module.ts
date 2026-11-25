import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AssistantSecretaryMapping } from './assistant-secretary-mapping.entity/assistant-secretary-mapping.entity';
import { AssistantSecretaryMappingsService } from './assistant-secretary-mappings.service';
import { AssistantSecretaryMappingsController } from './assistant-secretary-mappings.controller';
import { AuditModule } from '../audit/audit.module';
import { GuardsModule } from '../auth/guards/guards.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([AssistantSecretaryMapping]),
    AuditModule,
    GuardsModule,
  ],
  controllers: [AssistantSecretaryMappingsController],
  providers: [AssistantSecretaryMappingsService],
  exports: [AssistantSecretaryMappingsService],
})
export class AssistantSecretaryMappingsModule {}
