
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Section } from './section.entity/section.entity';
import { SectionsService } from './sections.service';
import { SectionsController } from './sections.controller';
import { Department } from '../departments/department.entity/department.entity';
import { User } from '../users/user.entity';
import { AuditModule } from '../audit/audit.module';
import { UserSectionAssignmentsModule } from '../user-section-assignments/user-section-assignments.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Section,
      Department,
      User,
    ]),
    AuditModule,
    UserSectionAssignmentsModule,
  ],
  controllers: [SectionsController],
  providers: [SectionsService],
  exports: [SectionsService],
})
export class SectionsModule {}
