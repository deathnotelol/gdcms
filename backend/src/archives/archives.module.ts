import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuditModule } from '../audit/audit.module';
import { GuardsModule } from '../auth/guards/guards.module';
import { DocumentAccessModule } from '../document-access/document-access.module';
import { Document } from '../documents/document.entity/document.entity';
import { DocumentVersion } from '../documents/document.entity/document-version.entity/document-version.entity';
import { Submission } from '../submissions/submission.entity/submission.entity';

import { Archive } from './archive.entity/archive.entity';
import { ArchiveHistory } from './archive.entity/archive-history.entity/archive-history.entity';
import { ArchivesController } from './archives.controller';
import { ArchivesService } from './archives.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Archive,
      ArchiveHistory,
      Document,
      DocumentVersion,
      Submission,
    ]),
    DocumentAccessModule,
    AuditModule,
    GuardsModule,
  ],
  controllers: [ArchivesController],
  providers: [ArchivesService],
  exports: [ArchivesService],
})
export class ArchivesModule {}
