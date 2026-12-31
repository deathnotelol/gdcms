import 'dotenv/config';
import { DataSource } from 'typeorm';

import { Archive } from './archives/archive.entity/archive.entity';
import { ArchiveHistory } from './archives/archive.entity/archive-history.entity/archive-history.entity';
import { AssignmentRequest } from './assignment-requests/assignment-request.entity/assignment-request.entity';
import { AssignmentRequestStatusHistory } from './assignment-requests/assignment-request.entity/assignment-request-status-history.entity/assignment-request-status-history.entity';
import { AssistantSecretaryMapping } from './assistant-secretary-mappings/assistant-secretary-mapping.entity/assistant-secretary-mapping.entity';
import { AuditExportLog } from './audit/audit-export-log.entity/audit-export-log.entity';
import { AuditLog } from './audit/audit-log.entity/audit-log.entity';
import { AuditLogIntegrityCheck } from './audit/audit-log-integrity-check.entity/audit-log-integrity-check.entity';
import { Case } from './case-management/case.entity/case.entity';
import { CaseCancellationRequest } from './case-management/case-cancellation-request.entity';
import { CaseAssignmentHistory } from './case-management/case.entity/case-assignment-history.entity/case-assignment-history.entity';
import { CaseDueDateHistory } from './case-management/case.entity/case-due-date-history.entity/case-due-date-history.entity';
import { CaseStatusHistory } from './case-management/case.entity/case-status-history.entity/case-status-history.entity';
import { CaseFile } from './case-management/case-file.entity/case-file.entity';
import { CaseFileOwnershipHistory } from './case-management/case-file.entity/case-file-ownership-history.entity';
import { CaseFileDueDateHistory } from './case-management/case-file.entity/case-file-due-date-history.entity/case-file-due-date-history.entity';
import { CaseFileStatusHistory } from './case-management/case-file.entity/case-file-status-history.entity/case-file-status-history.entity';
import { NumberingCounter } from './case-management/numbering-counter.entity/numbering-counter.entity';
import { CaseType } from './case-types/case-type.entity/case-type.entity';
import { Department } from './departments/department.entity/department.entity';
import { Document } from './documents/document.entity/document.entity';
import { DocumentVersion } from './documents/document.entity/document-version.entity/document-version.entity';
import { CrossSectionDocumentAccessRequest } from './document-access/cross-section-document-access.entity';
import { IncomingLetter } from './incoming-letters/incoming-letter.entity/incoming-letter.entity';
import { IncomingLetterRoutingHistory } from './incoming-letters/incoming-letter.entity/incoming-letter-routing-history.entity/incoming-letter-routing-history.entity';
import { IncomingLetterStatusHistory } from './incoming-letters/incoming-letter.entity/incoming-letter-status-history.entity/incoming-letter-status-history.entity';
import { Role } from './roles/role.entity/role.entity';
import { Section } from './sections/section.entity/section.entity';
import { SecurityEvent } from './security-events/security-event.entity/security-event.entity';
import { SecurityEventOccurrence } from './security-events/security-event.entity/security-event-occurrence.entity/security-event-occurrence.entity';
import { SecurityEventRule } from './security-events/security-event.entity/security-event-rule.entity/security-event-rule.entity';
import { SecurityEventRuleTrigger } from './security-events/security-event.entity/security-event-rule-trigger.entity/security-event-rule-trigger.entity';
import { SecurityEventRuleVersion } from './security-events/security-event.entity/security-event-rule-version.entity/security-event-rule-version.entity';
import { SecurityEventStatusTransition } from './security-events/security-event.entity/security-event-status-transition.entity/security-event-status-transition.entity';
import { Submission } from './submissions/submission.entity/submission.entity';
import { SubmissionRoutingHistory } from './submissions/submission.entity/submission-routing-history.entity/submission-routing-history.entity';
import { SubmissionStatusHistory } from './submissions/submission.entity/submission-status-history.entity/submission-status-history.entity';
import { User } from './users/user.entity';
import { Notification } from './notifications/notification.entity';
import { UserDepartmentAssignment } from './user-department-assignments/user-department-assignment.entity/user-department-assignment.entity';
import { UserSectionAssignment } from './user-section-assignments/user-section-assignment.entity/user-section-assignment.entity';

export const AppDataSource = new DataSource({
  type: 'mysql',
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  timezone: 'Z',

  entities: [
    User,
    Notification,
    Department,
    Role,
    Section,
    AuditLog,
    AuditLogIntegrityCheck,
    AuditExportLog,
    SecurityEvent,
    SecurityEventOccurrence,
    SecurityEventStatusTransition,
    SecurityEventRule,
    SecurityEventRuleVersion,
    SecurityEventRuleTrigger,
    UserSectionAssignment,
    UserDepartmentAssignment,
    AssistantSecretaryMapping,
    AssignmentRequest,
    AssignmentRequestStatusHistory,
    Case,
    CaseCancellationRequest,
    CaseStatusHistory,
    CaseAssignmentHistory,
    CaseDueDateHistory,
    CaseFile,
    CaseFileOwnershipHistory,
    CaseFileStatusHistory,
    CaseFileDueDateHistory,
    NumberingCounter,
    CaseType,
    IncomingLetter,
    IncomingLetterStatusHistory,
    IncomingLetterRoutingHistory,
    Document,
    DocumentVersion,
    CrossSectionDocumentAccessRequest,
    Submission,
    SubmissionStatusHistory,
    SubmissionRoutingHistory,
    Archive,
    ArchiveHistory,
  ],

  migrations: ['src/migrations/*.ts'],

  synchronize: false,
});
