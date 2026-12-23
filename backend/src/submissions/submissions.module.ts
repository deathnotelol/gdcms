import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuditModule } from '../audit/audit.module';
import { GuardsModule } from '../auth/guards/guards.module';
import { Document } from '../documents/document.entity/document.entity';
import { DocumentVersion } from '../documents/document.entity/document-version.entity/document-version.entity';
import { DocumentAccessModule } from '../document-access/document-access.module';
import { DocumentStorageModule } from '../storage/document-storage.module';

import { Submission } from './submission.entity/submission.entity';
import { SubmissionRoutingHistory } from './submission.entity/submission-routing-history.entity/submission-routing-history.entity';
import { SubmissionStatusHistory } from './submission.entity/submission-status-history.entity/submission-status-history.entity';
import { SubmissionsController } from './submissions.controller';
import { SubmissionsService } from './submissions.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Submission,
      SubmissionStatusHistory,
      SubmissionRoutingHistory,
      Document,
      DocumentVersion,
    ]),
    DocumentAccessModule,
    DocumentStorageModule,
    AuditModule,
    GuardsModule,
  ],
  controllers: [SubmissionsController],
  providers: [SubmissionsService],
  exports: [SubmissionsService],
})
export class SubmissionsModule {}
