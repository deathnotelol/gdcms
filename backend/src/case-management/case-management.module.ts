import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AssistantSecretaryMapping } from '../assistant-secretary-mappings/assistant-secretary-mapping.entity/assistant-secretary-mapping.entity';
import { AuditModule } from '../audit/audit.module';
import { GuardsModule } from '../auth/guards/guards.module';
import { CaseTypesModule } from '../case-types/case-types.module';
import { UserDepartmentAssignment } from '../user-department-assignments/user-department-assignment.entity/user-department-assignment.entity';
import { UserSectionAssignment } from '../user-section-assignments/user-section-assignment.entity/user-section-assignment.entity';

import { Case } from './case.entity/case.entity';
import { CaseCancellationRequest } from './case-cancellation-request.entity';
import { CaseAssignmentHistory } from './case.entity/case-assignment-history.entity/case-assignment-history.entity';
import { CaseDueDateHistory } from './case.entity/case-due-date-history.entity/case-due-date-history.entity';
import { CaseStatusHistory } from './case.entity/case-status-history.entity/case-status-history.entity';
import { CaseFile } from './case-file.entity/case-file.entity';
import { CaseFileOwnershipHistory } from './case-file.entity/case-file-ownership-history.entity';
import { CaseFileDueDateHistory } from './case-file.entity/case-file-due-date-history.entity/case-file-due-date-history.entity';
import { CaseFileStatusHistory } from './case-file.entity/case-file-status-history.entity/case-file-status-history.entity';
import { NumberingCounter } from './numbering-counter.entity/numbering-counter.entity';
import { CaseFilesController } from './case-files.controller';
import { CaseManagementService } from './case-management.service';
import { CasesController } from './cases.controller';
import { NumberingService } from './numbering.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Case,
      CaseCancellationRequest,
      CaseFile,
      CaseFileOwnershipHistory,
      CaseStatusHistory,
      CaseDueDateHistory,
      CaseAssignmentHistory,
      CaseFileStatusHistory,
      CaseFileDueDateHistory,
      NumberingCounter,
      UserDepartmentAssignment,
      UserSectionAssignment,
      AssistantSecretaryMapping,
    ]),
    AuditModule,
    GuardsModule,
    CaseTypesModule,
  ],
  controllers: [CasesController, CaseFilesController],
  providers: [CaseManagementService, NumberingService],
  exports: [CaseManagementService, NumberingService],
})
export class CaseManagementModule {}
