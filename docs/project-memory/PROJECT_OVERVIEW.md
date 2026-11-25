# GDCMS Project Overview

## Purpose

GDCMS is the Government Document & Case Management System. It supports Department/Section organization, Staff and Officer assignments, Case (Box File) and Case File management, Incoming Letters, immutable Document versioning, Submissions, Archives, audit logging, and security-event enforcement.

The approved digital workflow is:

> Case (Box File) → Case File → Digital Documents

## Technology stack

### Backend

- NestJS 10
- TypeScript
- TypeORM 0.3.x
- MySQL 8.0 with `mysql2`
- JWT authentication with Passport
- `class-validator` and `class-transformer`
- Jest for unit/regression tests

### Frontend

- React 19
- Vite 7
- React Router 7
- TypeScript 5.7
- No UI component framework; shared components live in `frontend/src/components/ui/`

### Runtime observed at handover

- Node.js `v22.14.0`, npm `11.1.0`
- Backend process PID `9644`, listening on port `3100`
- Frontend Vite process PID `7856`, listening on port `5173`
- These PIDs are environment-specific and will change after transfer or restart.

## Repository layout

The delivered folder is a loose source tree, not one unified Git repository:

- Root: `AGENTS.md`, `SPEC.md`, `FinalReview.md`, `note.txt`, orphaned `package-lock.json`
- `backend/`: NestJS application, own `.git` directory with no commits/index, `.env`, `src/`, `test/`, `dist/`, `node_modules/`, `storage/`
- `frontend/`: React/Vite application, `.env.example`, `src/`, `dist/`, `node_modules/`
- `docs/project-memory/`: persistent handover documentation

Do not treat `node_modules/`, `dist/`, or generated build output as source.

## Backend architecture

- Entry point: `backend/src/main.ts`
  - Global API prefix: `/api`
  - CORS enabled
  - Global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`
  - Listens on `0.0.0.0:3100`
- Root module: `backend/src/app.module.ts`
  - ConfigModule
  - TypeOrmModule with `autoLoadEntities: true` and `synchronize: false`
  - Modules: Users, Auth, Departments, Roles, Permissions, Audit, RolePermissions, Sections, UserSectionAssignments, UserDepartmentAssignments, AssistantSecretaryMappings, AssignmentRequests, CaseManagement, CaseTypes, IncomingLetters, Documents, Submissions, Archives, SecurityEvents
  - `UtcSessionInitializer`
  - Global `SecurityBlockInterceptor`
- Data source: `backend/src/data-source.ts`
  - Explicit entity list
  - Migrations from `src/migrations/*.ts`
  - MySQL, UTC timezone, `synchronize: false`
- Authorization: JWT guard plus role guards and service-level Department/Section/assignment/classification checks.
- Safe projections: DTOs and mappers avoid exposing password fields, tokens, storage keys, checksums, or internal security flags.

## Frontend architecture

- Entry point: `frontend/src/main.tsx`
- Routes in `frontend/src/App.tsx`
  - `/login`, `/dashboard`, `/cases`, `/documents`, `/archive`, `/organization`, `/users`, `/roles`, `/submissions`, `/security`
  - Future-workspace routes such as `/submissions` and `/security` are hidden from the sidebar via `hidden: true`.
- Auth/session: `context/AuthContext.tsx`, `lib/authStorage.ts`, `components/RequireAuth.tsx`
- Navigation: `lib/navigation.ts`, `components/AppShell.tsx`
- i18n: `lib/i18n.ts`, `lib/en-translations.ts`, `lib/workflow-translations.ts`, `context/LocaleContext.tsx`
- API layer: `lib/api.ts`, `services/*.ts`, `types/*.ts`
- Phase 4 UI:
  - `pages/cases/`
  - `pages/documents/`
  - `pages/archive/`
  - `components/cases/`
  - `components/documents/`
  - `components/workflow/WorkflowTrail.tsx`
  - `hooks/usePhase4Lookups.ts`
- Vite dev config: `frontend/vite.config.ts`
  - Dev server port `5173`
  - `/api` proxied to `VITE_BACKEND_TARGET`, default `http://localhost:3100`

## Database and migration state

- Database engine: MySQL 8.0.
- Connection configuration comes from `backend/.env`; variable names are documented in `ENVIRONMENT_SETUP.md`. No values are stored in project memory.
- All 14 migration source files exist in `backend/src/migrations/`.
- All 14 migration rows are applied in the current database, ending with `RepairAssignmentRequestExternalOfficerColumns1795483502000`.
- No new migration was created or run for the Phase 4 UI redesign.

## Storage architecture

- Storage provider: local filesystem only in this environment.
- Configuration is loaded from environment variables in `backend/src/storage/document-storage.config.ts`:
  - `DOCUMENT_STORAGE_PROVIDER`
  - `DOCUMENT_STORAGE_ROOT`
  - `DOCUMENT_STORAGE_BUCKET`
  - `DOCUMENT_STORAGE_DIRECTORY_PATTERN`
  - `DOCUMENT_STORAGE_MAX_FILE_BYTES`
- Default directory pattern is `yyyy/MM`; default maximum upload size is 25 MB with a hard ceiling of 500 MB.
- `backend/src/storage/document-storage.service.ts` uses temporary files plus `.recovery` markers, commits only after metadata transaction success, and rolls back on failure.
- Document records store opaque storage coordinates and integrity metadata, not user-facing file labels.
- A NAS share may be mounted at `DOCUMENT_STORAGE_ROOT`; no NAS-specific code is required. Do not assume storage transferred with source code.

## API conventions

- Prefix: `/api`
- JSON request/response bodies.
- DTO validation rejects unknown properties.
- List endpoints use validated query DTOs and safe response DTOs.
- Phase 4 list filters include `case_number`, `file_number`, `case_file_number`, `title`, and `original_filename`.
- Department, Section, assignment, classification, and Top Secret filters are enforced server-side even when the frontend supplies human-readable inputs.
- Safe-response intent is documented in `APPROVED_DECISIONS.md`; current checksum/hash field deviations are tracked in `KNOWN_ISSUES.md`.
- Preview and download require separate authorization checks and reasons; downloads of sensitive classifications are audited.

## Current documentation index

- `APPROVED_DECISIONS.md` — decisions that must be preserved.
- `WORKFLOW_RULES.md` — role and domain workflows.
- `PHASE_STATUS.md` — actual phase status.
- `CURRENT_WORK.md` — active task and next steps.
- `IMPLEMENTATION_LOG.md` — implemented and verified changes.
- `KNOWN_ISSUES.md` — defects, warnings, unverified infrastructure, QA data side effects.
- `ENVIRONMENT_SETUP.md` — reproducible setup commands and environment variables.
- `HANDOVER.md` — practical resume guide.
- `SERVER_MIGRATION_CHECKLIST.md` — safe source/database/environment/storage/process transfer checklist.
