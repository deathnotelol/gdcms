
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './user.entity';
import { Role } from '../roles/role.entity/role.entity';
import { Department } from '../departments/department.entity/department.entity';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { AuditModule } from '../audit/audit.module';
import { GuardsModule } from '../auth/guards/guards.module';
import { UserDepartmentAssignmentsModule } from '../user-department-assignments/user-department-assignments.module';
import { UserSectionAssignmentsModule } from '../user-section-assignments/user-section-assignments.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Role, Department]),
    AuditModule,
    GuardsModule,
    UserDepartmentAssignmentsModule,
    UserSectionAssignmentsModule,
  ],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
