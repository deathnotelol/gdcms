import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { DepartmentsModule } from './departments/departments.module';
import { RolesModule } from './roles/roles.module';
import { PermissionsModule } from './permissions/permissions.module';
import { AuditModule } from './audit/audit.module';
import { RolePermissionsModule } from './role-permissions/role-permissions.module';
import { SectionsModule } from './sections/sections.module';
import { UserSectionAssignmentsModule } from './user-section-assignments/user-section-assignments.module';
import { UserDepartmentAssignmentsModule } from './user-department-assignments/user-department-assignments.module';
import { AssistantSecretaryMappingsModule } from './assistant-secretary-mappings/assistant-secretary-mappings.module';
import { AssignmentRequestsModule } from './assignment-requests/assignment-requests.module';
import { CaseManagementModule } from './case-management/case-management.module';
import { CaseTypesModule } from './case-types/case-types.module';
import { IncomingLettersModule } from './incoming-letters/incoming-letters.module';
import { DocumentsModule } from './documents/documents.module';
import { SubmissionsModule } from './submissions/submissions.module';
import { ArchivesModule } from './archives/archives.module';
import { SecurityEventsModule } from './security-events/security-events.module';
import { SecurityBlockInterceptor } from './security-events/security-block.interceptor';
import { InternalResponseSanitizerInterceptor } from './internal-response-sanitizer.interceptor';
import { UtcSessionInitializer } from './database/utc-session.initializer';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),

    TypeOrmModule.forRoot({
      type: 'mysql',
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT),
      username: process.env.DB_USERNAME,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_DATABASE,
      timezone: 'Z',
      autoLoadEntities: true,
      synchronize: false,
    }),

    UsersModule,

    AuthModule,

    DepartmentsModule,

    RolesModule,

    PermissionsModule,

    AuditModule,

    RolePermissionsModule,

    SectionsModule,

    UserSectionAssignmentsModule,

    UserDepartmentAssignmentsModule,

    AssistantSecretaryMappingsModule,

    AssignmentRequestsModule,

    CaseManagementModule,

    CaseTypesModule,

    IncomingLettersModule,

    DocumentsModule,

    SubmissionsModule,

    ArchivesModule,

    SecurityEventsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    UtcSessionInitializer,
    {
      provide: APP_INTERCEPTOR,
      useClass: SecurityBlockInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: InternalResponseSanitizerInterceptor,
    },
  ],
})
export class AppModule {}
