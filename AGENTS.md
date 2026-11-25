# AGENTS.md — GDCMS Project Instructions for OpenCode

This is the main instruction file for every OpenCode session working on GDCMS.

## 1. Source of truth and project memory

- The **current working tree is the source of truth**, not an old chat session or an outdated note.
- Before making changes, read this file and all relevant files under `docs/project-memory/`:
  - `PROJECT_OVERVIEW.md`
  - `APPROVED_DECISIONS.md`
  - `WORKFLOW_RULES.md`
  - `PHASE_STATUS.md`
  - `CURRENT_WORK.md`
  - `IMPLEMENTATION_LOG.md`
  - `KNOWN_ISSUES.md`
  - `ENVIRONMENT_SETUP.md`
  - `HANDOVER.md`
  - `SERVER_MIGRATION_CHECKLIST.md` when moving or copying the project
- Compare the documented decisions with the actual code before implementing.
- Never revert, overwrite, or delete approved or applied work because an older document appears stale. If an older note conflicts with the implementation or an approved decision, record the conflict in `APPROVED_DECISIONS.md` or `KNOWN_ISSUES.md` instead of silently choosing one.
- Do not repeat completed schema reviews. The schema review and migration work recorded in `backend/src/migrations/` was already executed; do not redo it unless the user explicitly asks.
- Do not start a later phase without explicit authorization. Phase 5/OCR is not started.

## 2. System baseline

- **Project:** Government Document & Case Management System (GDCMS).
- **Backend:** NestJS 10 + TypeScript + TypeORM 0.3.x + MySQL 8.0 + mysql2 + JWT + class-validator/class-transformer.
- **Frontend:** React 19 + Vite 7 + React Router 7 + TypeScript.
- **API:** Global prefix `/api`; backend listens on port `3100`; frontend dev server on `5173` with Vite proxy for `/api`.
- **Locations:** `backend/`, `frontend/`, and `docs/project-memory/`.
- **Database:** MySQL. TypeORM entities are explicitly registered in `backend/src/data-source.ts`; `synchronize: false` is mandatory.
- **Storage:** Local filesystem adapter only in this environment. A NAS share may be mounted at `DOCUMENT_STORAGE_ROOT`; no production path or secret is hardcoded.
- Follow the existing naming, folder, DTO, service, controller, module, guard, and i18n conventions.

## 3. Hard guardrails

### Database and migrations

- Keep `synchronize: false` at all times.
- Do not create, alter, run, or roll back migrations unless the user explicitly requests and approves that work.
- Do not assume copying source code transfers the database or document storage.

### Security and authorization

- Backend authorization is authoritative. Frontend role checks and disabled buttons are UX mirrors only.
- Five roles: `system_administrator`, `executive_officer`, `assistant_secretary`, `officer`, `staff`. One role per user.
- Permissions never bypass Department scope, Section scope, Case/Case File assignment scope, classification, Top Secret restrictions, or system security restrictions.
- System Administrator is not a routine operational approver and cannot view Top Secret documents.
- Executive Officer is outside routine operational and assignment workflows; approved Top Secret read access is cross-department and read-only.
- Assistant Secretary Top Secret access is limited to the mapped Department.
- Staff cannot download Top Secret documents and cannot access Cases outside assignment scope.

### Data, audit, and documents

- Store timestamps in UTC (`timezone: 'Z'`); present dates in Asia/Yangon where the UI requires local display.
- Validate date ranges consistently (`fromDate <= toDate`, UTC day boundaries).
- Never expose passwords, password hashes, tokens, secrets, storage keys, checksums, or internal security flags in API responses or nested relations. Use safe DTOs and explicit field allow-lists.
- State-changing operations must run in transactions with rollback and audit records in the same transaction.
- Audit and security-event stores are append-only. Do not delete or rewrite historical records.
- Document versions are immutable. Never overwrite an existing version; create a new version and preserve integrity metadata.
- Preserve assignment history. Close old records with `end_date`; never delete historical assignments.
- Enforce Department and Section ownership boundaries. A Section belongs permanently to one Department.
- Maintain one responsible Officer per active Section and required active Staff membership.
- Case → Case File → Document is the approved hierarchy. Case numbers and Case File numbers are never reused.
- Staff may create Case Files under assigned Cases without Officer preapproval. Preserve the existing approved Case File completion/reopen workflow; do not invent a different one.
- No new submit/approve/reject/reopen endpoints were introduced for the Phase 4 UI redesign. Existing backend status transitions remain authoritative.

## 4. Current work

See `docs/project-memory/CURRENT_WORK.md` for the exact active task and next steps.

Current baseline at the time this file was updated:

- Phase 1–3: complete.
- Phase 4 core backend/storage/versioning: implemented and migration-backed.
- Phase 4 UI/UX workflow redesign: implemented in the filesystem and browser-verified, with two documented role-scope skips. See `PHASE_STATUS.md`.
- Phase 5/OCR: not started.

## 5. Working protocol

### Before implementation

1. Read `AGENTS.md`.
2. Read all relevant `docs/project-memory/` files.
3. Inspect the actual code, DTOs, entities, services, controllers, guards, tests, and Git status.
4. Compare the current implementation against the documented decisions.
5. Resume from `CURRENT_WORK.md`.
6. Ask the user only when a genuine business decision is missing.

### During implementation

- Make incremental, coordinated changes in the relevant module only.
- Do not refactor unrelated modules.
- Do not introduce new workflows, endpoints, or permissions to make the UI appear functional.
- Keep backend enforcement and frontend UX boundaries aligned; never weaken either.
- If a minimal backend fix is genuinely required to unblock an approved workflow, add a focused regression test.

### After implementation

1. Review every modified file.
2. Run relevant builds/typechecks/tests.
3. Verify runtime behavior in a browser when the change affects UI or workflow. Compilation and API tests alone are not sufficient.
4. Update `IMPLEMENTATION_LOG.md`.
5. Update `PHASE_STATUS.md`.
6. Update `CURRENT_WORK.md`.
7. Record migrations and test results.
8. Record new or resolved issues in `KNOWN_ISSUES.md`.
9. Preserve all previously approved decisions.

## 6. Git and change preservation

- Do not automatically commit, push, reset, stash, merge, or discard user changes.
- Report the real branch, commit, modified files, and untracked files when Git data is available.
- The project root and `frontend/` currently have no Git metadata. `backend/` has an initialized repository with no commits, no index, and an unborn `master` branch. Git CLI is also unavailable in the current environment. Do not invent a branch or commit.
- Never commit `.env`, secrets, tokens, private keys, build output, or dependency folders.
- The root file `note.txt` contains credential-like deployment content. Do not quote, copy, or commit it; move sensitive values to a secure secret store with the user’s approval.
- Copying source alone does not transfer the database, environment configuration, or physical document storage. Use `SERVER_MIGRATION_CHECKLIST.md`.

## 7. Verification expectations

- Backend: `npm run build` and `npm test -- --runInBand` (plus relevant e2e/regression suites when changed).
- Frontend: `npm run typecheck` / `npm run build`, and browser verification for UI or workflow changes.
- Browser verification must cover role-based navigation/actions, Cases, Case Files, Documents, Archive, upload/preview/download, version history, search/filters, raw-ID audit, and EN/MM switching when those areas change.
- Use existing records read-only unless the user explicitly authorizes creating test data. Do not delete or reset data.
- Report remaining warnings and unverified items clearly. Do not mark work complete based only on compilation or API tests.
