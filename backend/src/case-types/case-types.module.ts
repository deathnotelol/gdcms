import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuditModule } from '../audit/audit.module';
import { GuardsModule } from '../auth/guards/guards.module';
import { Case } from '../case-management/case.entity/case.entity';

import { CaseType } from './case-type.entity/case-type.entity';
import { CaseTypesController } from './case-types.controller';
import { CaseTypesService } from './case-types.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([CaseType, Case]),
    AuditModule,
    GuardsModule,
  ],
  controllers: [CaseTypesController],
  providers: [CaseTypesService],
  exports: [CaseTypesService],
})
export class CaseTypesModule {}
