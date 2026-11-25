import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { UserSectionAssignment } from './user-section-assignment.entity/user-section-assignment.entity';
import { UserSectionAssignmentsService } from './user-section-assignments.service';
import { UserSectionAssignmentsController } from './user-section-assignments.controller';
import { AuditModule } from '../audit/audit.module';
import { GuardsModule } from '../auth/guards/guards.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([UserSectionAssignment]),
    AuditModule,
    GuardsModule,
  ],
  controllers: [UserSectionAssignmentsController],
  providers: [UserSectionAssignmentsService],
  exports: [UserSectionAssignmentsService],
})
export class UserSectionAssignmentsModule {}