import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { UserDepartmentAssignment } from './user-department-assignment.entity/user-department-assignment.entity';
import { UserDepartmentAssignmentsService } from './user-department-assignments.service';
import { UserDepartmentAssignmentsController } from './user-department-assignments.controller';
import { AuditModule } from '../audit/audit.module';
import { GuardsModule } from '../auth/guards/guards.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([UserDepartmentAssignment]),
    AuditModule,
    GuardsModule,
  ],
  controllers: [UserDepartmentAssignmentsController],
  providers: [UserDepartmentAssignmentsService],
  exports: [UserDepartmentAssignmentsService],
})
export class UserDepartmentAssignmentsModule {}
