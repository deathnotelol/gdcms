You are working on the GDCMS (Government Document and Case Management System) backend project.

IMPORTANT:
This is an existing project, not a greenfield project.

You MUST inspect the existing project files in the current workspace before making changes.

Do NOT replace the existing architecture.
Do NOT switch frameworks.
Do NOT rewrite already working modules unnecessarily.
Do NOT delete existing business logic or revert completed work.
Do NOT create or run database migrations until the complete schema/entity review is finished and explicitly approved.

The backend technology is:
- NestJS 10
- TypeScript
- TypeORM 0.3.x
- MySQL 8.0
- mysql2
- JWT Authentication
- class-validator
- class-transformer

Global API prefix:
/api

Port:
3100

Database configuration currently uses:
synchronize: false

The project must remain NestJS.
DO NOT migrate to Laravel or another backend framework.

==================================================
1. CURRENT EXECUTION CONTEXT & PRIMARY RULE
==================================================

Current active implementation target:
Step 6 — IncomingLetters & Documents (in progress).

Already implemented / completed baseline modules to preserve:
- Auth, Users, Departments, Roles, Permissions, RolePermissions, Audit
- Sections, UserSectionAssignments, UserDepartmentAssignments, AssistantSecretaryMapping
- AssignmentRequests, CaseManagement

Work incrementally in small, focused steps so large tasks do not cause context overload or unintended edits.

Primary rule:
INSPECT FIRST -> UNDERSTAND EXISTING CODE -> PRESERVE EXISTING LOGIC -> IMPLEMENT TARGET MODULE -> BUILD -> VERIFY.

Before modifying any file, inspect the relevant existing modules, entities, DTOs, services, controllers, guards, auth/JWT logic, audit service, and database configuration in the current working tree.

==================================================
2. APPROVED SYSTEM DESIGN
==================================================

The following system design has been discussed and approved. Do NOT redesign these concepts unless the existing implementation reveals a real technical contradiction:

- Departments & Sections
- Users, Roles, Permissions, Role Permissions
- User Department Assignments & User Section Assignments
- Assistant Secretary Mapping
- Assignment Requests & Assignment Approvals
- Cases & Case Files
- Incoming Letters & Documents
- Submissions & Archives
- Document Classification, Document Storage & Immutable Document Versioning
- Audit Logs, Security Events, Audit Integrity Checks & Audit Export Logs

==================================================
3. ROLE MODEL & RESPONSIBILITIES
==================================================

There is ONE role per user (no user_roles pivot table):
users.role_id -> roles.id

Approved roles:
1. system_administrator
2. executive_officer
3. assistant_secretary
4. officer
5. staff

SYSTEM ADMINISTRATOR:
- Manage system users, departments, sections, roles, permissions
- Perform initial account provisioning
- Verify official approval evidence for external/cross-department Officer assignments and execute approved system updates
- Cannot participate in routine operational Case, Case File, Incoming Letter, normal Document, Submission, or Archive workflows
- Cannot approve normal internal Staff assignments
- Cannot view Top Secret documents

EXECUTIVE OFFICER:
- Access Top Secret information across departments according to approved security rules
- Must NOT participate in routine operational workflows or normal assignment approvals

ASSISTANT SECRETARY:
- Approve/reject Staff assignment requests within the relevant Department
- Participate in approved Officer assignment workflows
- Access Top Secret information belonging to the relevant Department

OFFICER:
- Supervise a Section, submit Staff assignment requests for their own Section, and perform operational work within assigned scope

STAFF:
- Access Cases/Case Files assigned to them and request transfer to another Section within assigned scope
- Cannot access arbitrary Cases, bypass assignment restrictions, or download Top Secret documents

==================================================
4. HARD SECURITY RULE
==================================================

Permissions DO NOT override:
- Department scope
- Section scope
- Case assignment scope
- Case File assignment scope
- Classification restrictions
- Top Secret restrictions
- System-level security restrictions

A generic permission never acts as a bypass mechanism.

==================================================
5. ORGANIZATIONAL STRUCTURE & ASSIGNMENT RULES
==================================================

Organization hierarchy:
Department -> Section (use "section" and "section_id", never "team")

Section rules:
- Belongs permanently to one Department (`department_id` cannot be moved to another Department)
- Name/code corrections allowed
- Starts inactive (`is_active: false`); activation requires at least one active Staff and exactly one active responsible Officer

Assignment & history rules:
- Preserve assignment history; close previous assignment with `end_date` and insert new record
- Never delete historical assignment records
- Require reason, record actor (`assigned_by`), record source (`initial_setup`, `approved_request`, `administrative_correction`), link request reference where applicable, and write audit records inside a transaction

Staff & Officer assignment workflows:
- Internal Staff assignment / Staff self-transfer: reviewed/decided by relevant Department Assistant Secretary (not System Administrator or Executive Officer)
- Same-department Officer transfer: approved by relevant Department Assistant Secretary
- External / cross-department Officer entry: Assistant Secretary submits request with official approval evidence; System Administrator verifies authority/evidence, provisions account if needed, and updates system

==================================================
6. DATETIME, AUDIT, DOCUMENT & MIGRATION STANDARDS
==================================================

- DateTime: Store DATETIME values in UTC; convert to `Asia/Yangon` for display/presentation.
- Audit: Append-only audit logs (`audit_logs`, plus `security_events`, `audit_log_integrity_checks`, `security_event_rules`, `audit_export_logs`); redact sensitive values; critical actions require reason, transaction, and audit record (fail-safe on critical security audit failure).
- Documents: Immutable versioning (never overwrite historical versions), classification enforcement, separate view vs. download checks, and audit logging on sensitive/Top Secret downloads.
- API & Validation: `/api` prefix, `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`, safe user projections (never expose password/hash/token/secret).
- Migrations: Keep `synchronize: false`. Do NOT create or run migrations before full schema review and explicit approval.

==================================================
7. NEXT STEPS & STEP 7 ALIGNMENT CHECK
==================================================

- Complete Step 6 (`IncomingLetters` & `Documents`) cleanly and run `npm run build` to verify zero new errors.
- When moving to Step 7 (`Submissions` & `Archives`), perform a consolidated alignment check against this specification in small, manageable chunks without breaking existing modules.