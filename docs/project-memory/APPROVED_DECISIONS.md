# Approved GDCMS Decisions

This file records decisions already approved in the project specification, root instructions, and implemented code. Do not invent new decisions here. When an older note disagrees with the current implementation, the conflict is listed at the end instead of being silently resolved.

## Technology and architecture

- Backend is **NestJS 10**, not Laravel or another framework.
- Backend language is TypeScript; TypeORM 0.3.x; MySQL 8.0 with `mysql2`.
- Authentication is JWT-based; validation uses `class-validator` and `class-transformer`.
- Frontend is **React 19 + Vite 7 + React Router 7 + TypeScript**.
- API uses the global `/api` prefix. Backend listens on port `3100`; frontend dev server uses `5173`.
- Global validation uses `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`.
- API responses use safe projections; passwords, password hashes, tokens, secrets, storage keys, checksums, and internal security flags must never be exposed. Actual DTO deviations are recorded in `KNOWN_ISSUES.md`; do not treat them as approved by silence.

## Database and migrations

- MySQL 8.0 is the database engine.
- TypeORM `synchronize: false` is mandatory and must never be changed to `true`.
- Entities are explicitly registered in `backend/src/data-source.ts`; modules also use `autoLoadEntities: true`.
- Database timezone is UTC (`timezone: 'Z'`).
- Store timestamps in UTC; present dates in Asia/Yangon where the UI requires local display.
- Do not create or run migrations until a schema review is explicitly requested and approved.
- The historical schema review and migration work already produced 14 migration files, all confirmed applied in the current database. Do not repeat that review or create a new migration for the Phase 4 UI redesign.
- Migration 14 (`RepairAssignmentRequestExternalOfficerColumns1795483502000`) is forward-only by code; its `down()` is a no-op. Do not rely on migration rollback to undo it.

## Organization and assignments

- Use **Section** and `section_id`; never use “team”.
- A Section belongs permanently to one Department. `department_id` cannot be moved to another Department.
- Section name/code corrections are allowed.
- Sections start inactive. Activation requires at least one active Staff member and exactly one active responsible Officer.
- One responsible Officer per active Section is required.
- Active Staff membership is required.
- Assignment history is preserved: close the previous assignment with `end_date` and insert a new record.
- Never delete historical assignment records.
- Assignment changes require reason, actor (`assigned_by`), source (`initial_setup`, `approved_request`, or `administrative_correction`), request reference where applicable, and audit records inside a transaction.
- Protect minimum staff count; do not remove or unassign the last active Staff member without a valid transfer/replacement path.
- Provide paginated assignment history with safe response formatting.

## Roles and workflow authority

- There is **one role per user**: `users.role_id -> roles.id`. There is no user-role pivot table.
- Approved roles:
  1. `system_administrator`
  2. `executive_officer`
  3. `assistant_secretary`
  4. `officer`
  5. `staff`
- System Administrator manages system users, Departments, Sections, roles, and permissions and performs initial account provisioning.
- System Administrator verifies official approval evidence for external/cross-department Officer assignments and executes approved system updates.
- System Administrator is **not** a routine operational approver and cannot approve normal internal Staff assignments.
- System Administrator cannot view Top Secret documents.
- Executive Officer has approved read access to Top Secret information across Departments under the security rules.
- Executive Officer must not participate in routine operational workflows or normal assignment approvals.
- Assistant Secretary approves/rejects Staff assignment requests within the relevant Department and participates in approved Officer assignment workflows.
- Assistant Secretary can access Top Secret information only for the mapped Department.
- Officer supervises a Section, submits Staff assignment requests for their own Section, and performs operational work inside assigned scope.
- Staff accesses Cases/Case Files assigned to them and may request transfer to another Section within assigned scope.
- Staff cannot access arbitrary Cases, bypass assignment restrictions, or download Top Secret documents.
- Frontend role checks are UX mirrors only. Backend role, Department, Section, assignment, and classification checks are authoritative.

## Hard security rule

Permissions do **not** override:

- Department scope
- Section scope
- Case assignment scope
- Case File assignment scope
- Classification restrictions
- Top Secret restrictions
- System-level security restrictions

A generic permission is never a bypass mechanism.

## Cases, Case Files, and Documents

- Case → Case File → Document is the approved workflow path.
- Case numbers and Case File numbers are never reused.
- Canonical numbers are human-readable, for example `GDCMS/2026/000003` and `GDCMS/2026/000003/01`.
- Staff may create Case Files under assigned Cases without Officer preapproval.
- Preserve the existing approved Case File completion/reopen workflow. Do not invent a different one.
- Closed and Cancelled Cases reject direct Case-record and assignment mutations; closed Cases may be reopened through the existing transition.
- Closed Cases remain valid parents for Case File creation, metadata edits, and status changes; Cancelled Cases reject all Case File changes.
- Case/Case File lifecycle mutations are limited to the backend’s approved management/mutation role sets.
- Document source versions are immutable. Never overwrite an existing version; create a new version and maintain integrity metadata.
- Classification inheritance is downward-only: a child may equal or exceed its parent classification but may never be looser.
- Preview and download are separate checks and are audited separately.
- Sensitive and Top Secret downloads require a reason and hard authorization checks.
- Document Archive is a read-only search workspace over the same scope-filtered Document API; it does not introduce a new workflow.

## Audit and security events

- Audit logs are append-only.
- Security events, audit integrity checks, security event rules, and audit export logs are part of the approved security architecture.
- Sensitive values must be redacted.
- Critical actions require reason, transaction, and audit records. Critical security audit failure is fail-safe.

## Phase 4 UI/UX redesign decisions

- Make the real workflow understandable: **Case (Box File) → Case File → Digital Documents**.
- Remove raw database IDs from user-facing inputs and labels; numeric IDs may remain only as API values or internal keys.
- Use human-readable Department, Section, Case Type, user, Case Number, Case File Number, and document context labels.
- Navigation follows workflow groups and hides role-inapplicable menus.
- Do not invent dedicated submit/approve/reject/reopen endpoints for the redesign.
- Reviewed workflow English copy overrides generated legacy translations in the i18n merge order.
- Minimal backend text-search filters (`case_number`, `file_number`, `case_file_number`, `title`, `original_filename`) were approved because they unblock server-backed human-readable search.
- `file_number` was added to the safe Step 6 Case File summary so document parent context can show a canonical Case File number.
- No new workflow, Phase 5/OCR work, deployment, or migration was authorized by the UI redesign task.

## F14 development/test-data decision

- The current database is development/test data, not production history. Legacy users with a Department pointer but no active Department assignment ledger are not required to be preserved as immutable history.
- Controlled repair, recreation, removal, or rebuild of these test records is approved provided the resulting database is internally consistent and the Organization module remains valid.
- The approved F14 cleanup created missing active Department assignment ledgers with `administrative_correction` source and matching audit records; no new workflow, role, permission, migration, or automatic reconciliation service was introduced.
- Manual Organization setup/trial use is the next validation step. Issues discovered during manual use are handled as separate controlled fixes.

## Conflicts and historical notes

- The older root `AGENTS.md` baseline said the current step was `UserSectionAssignments` consolidation. The filesystem and migration history show that work completed and the project advanced. Treat the old wording as historical; `CURRENT_WORK.md` is authoritative for the active task.
- `SPEC.md` describes Step 6 as the active target. The implemented code includes later modules and migrations. Treat `SPEC.md` as the approved design basis, not as the current phase status.
- `note.txt` references a `/gdcms/api` deployment path. `frontend/.env.example` documents this as a deployment option, while the current Vite dev configuration defaults to same-origin `/api` proxied to `http://localhost:3100`. Configure a reverse proxy when deploying under `/gdcms`; do not assume the dev server handles that prefix.
- Root `package-lock.json` exists without a root `package.json`. Dependencies are installed separately in `backend/` and `frontend/`; do not treat the root lockfile as the application dependency manifest.
- `backend/docs/FORWARD_DEPLOYMENT_RECONCILIATION.md` is an earlier repository artifact that lists 13 migrations and says live DB status is NOT VERIFIED. Later handover inspection recorded 14 applied migrations. Treat the forward note as historical deployment planning, not current status; do not delete it.
- The approved safe-response contract excludes checksums, but current backend DTOs expose `sha256_checksum` (document versions/download receipts), `expected_hash`/`actual_hash` (audit integrity checks), and `checksum` (audit export logs/responses). The frontend does not render these values in ordinary document UI, but the API shape conflicts with the written rule. Recorded in `KNOWN_ISSUES.md`; it needs an explicit decision or focused fix.
