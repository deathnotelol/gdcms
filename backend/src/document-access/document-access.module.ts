import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AssistantSecretaryMapping } from '../assistant-secretary-mappings/assistant-secretary-mapping.entity/assistant-secretary-mapping.entity';
import { Case } from '../case-management/case.entity/case.entity';
import { CaseFile } from '../case-management/case-file.entity/case-file.entity';
import { Department } from '../departments/department.entity/department.entity';
import { Section } from '../sections/section.entity/section.entity';
import { UserDepartmentAssignment } from '../user-department-assignments/user-department-assignment.entity/user-department-assignment.entity';
import { UserSectionAssignment } from '../user-section-assignments/user-section-assignment.entity/user-section-assignment.entity';
import { User } from '../users/user.entity';

import { DocumentAccessService } from './document-access.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      Department,
      Section,
      Case,
      CaseFile,
      UserDepartmentAssignment,
      UserSectionAssignment,
      AssistantSecretaryMapping,
    ]),
  ],
  providers: [DocumentAccessService],
  exports: [DocumentAccessService],
})
export class DocumentAccessModule {}
