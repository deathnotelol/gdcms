import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuditModule } from '../audit/audit.module';
import { GuardsModule } from '../auth/guards/guards.module';
import { CaseManagementModule } from '../case-management/case-management.module';
import { DocumentAccessModule } from '../document-access/document-access.module';
import { IncomingLetter } from '../incoming-letters/incoming-letter.entity/incoming-letter.entity';
import { DocumentStorageModule } from '../storage/document-storage.module';

import { Document } from './document.entity/document.entity';
import { DocumentVersion } from './document.entity/document-version.entity/document-version.entity';
import { CrossSectionDocumentAccessRequest } from '../document-access/cross-section-document-access.entity';
import { CrossSectionDocumentAccessService } from '../document-access/cross-section-document-access.service';
import { Notification } from '../notifications/notification.entity';
import { UserSectionAssignment } from '../user-section-assignments/user-section-assignment.entity/user-section-assignment.entity';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { FortigateNetworkMetadataService } from './fortigate-network-metadata.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Document, DocumentVersion, IncomingLetter, CrossSectionDocumentAccessRequest, Notification, UserSectionAssignment]),
    CaseManagementModule,
    DocumentAccessModule,
    DocumentStorageModule,
    AuditModule,
    GuardsModule,
  ],
  controllers: [DocumentsController],
  providers: [DocumentsService, FortigateNetworkMetadataService, CrossSectionDocumentAccessService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
