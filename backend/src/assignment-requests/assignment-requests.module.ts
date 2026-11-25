import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AssistantSecretaryMappingsModule } from '../assistant-secretary-mappings/assistant-secretary-mappings.module';
import { AuditModule } from '../audit/audit.module';
import { GuardsModule } from '../auth/guards/guards.module';
import { UserDepartmentAssignmentsModule } from '../user-department-assignments/user-department-assignments.module';
import { UserSectionAssignmentsModule } from '../user-section-assignments/user-section-assignments.module';
import { UsersModule } from '../users/users.module';

import { AssignmentRequest } from './assignment-request.entity/assignment-request.entity';
import { AssignmentRequestStatusHistory } from './assignment-request.entity/assignment-request-status-history.entity/assignment-request-status-history.entity';
import { AssignmentRequestsController } from './assignment-requests.controller';
import { AssignmentRequestsService } from './assignment-requests.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AssignmentRequest,
      AssignmentRequestStatusHistory,
    ]),
    AuditModule,
    GuardsModule,
    UserDepartmentAssignmentsModule,
    UserSectionAssignmentsModule,
    AssistantSecretaryMappingsModule,
    UsersModule,
  ],
  controllers: [AssignmentRequestsController],
  providers: [AssignmentRequestsService],
  exports: [AssignmentRequestsService],
})
export class AssignmentRequestsModule {}
