# GDCMS Development Handover

Use this guide to resume work on another computer or on `192.168.110.15`. Read `AGENTS.md` first, then the relevant `docs/project-memory/` files.

## 1. Open the project on a new computer

1. Copy the source tree, excluding `node_modules/`, `dist/`, `build/`, `.env`, and local secrets.
2. Include `docs/project-memory/` in the copy.
3. Do not copy root `note.txt` until credential-like content is externalized.
4. Install Node.js 22 LTS and npm 11.x, or use the versions documented in `ENVIRONMENT_SETUP.md`.
5. Open a terminal in the copied repository root.

## 2. Install dependencies

Dependencies are per application, not at the root:

```powershell
cd backend
npm ci
```

```powershell
cd frontend
npm ci
```

The root `package-lock.json` has no root `package.json`; ignore it.

## 3. Configure environment files

Backend:

- Create `backend/.env` from the variable names in `ENVIRONMENT_SETUP.md`.
- Never commit it.
- Obtain real values from the project owner or secure secret store.
- Confirm `DOCUMENT_STORAGE_PROVIDER=local` and an absolute `DOCUMENT_STORAGE_ROOT`.

Frontend:

- Copy `frontend/.env.example` to `frontend/.env.local`.
- For local development, defaults are usually sufficient:
  - `VITE_API_BASE_URL=/api`
  - `VITE_BACKEND_TARGET=http://localhost:3100`
- For `/gdcms` deployment, configure the reverse proxy and set `VITE_API_BASE_URL=/gdcms/api`.

## 4. Connect to the correct development database

1. Use the MySQL host/port/database/user/password from the secure environment configuration.
2. Do not guess credentials from old notes.
3. Confirm the target database has the 14 expected migration rows.
4. Read-only check:

```powershell
cd backend
npm run typeorm -- migration:show
```

5. Do not run `migration:run`, `migration:revert`, or `migration:generate` for a normal handover or UI task.

## 5. Verify backend and frontend

Backend:

```powershell
cd backend
npm run build
npm test -- --runInBand
```

Frontend:

```powershell
cd frontend
npm run typecheck
npm run build
```

Expected baseline:

- Backend build PASS.
- Backend Jest 42 suites, 159 tests, 0 failures.
- Frontend build PASS with one non-blocking chunk-size warning.

Then start both apps:

```powershell
cd backend
npm run start:dev
```

```powershell
cd frontend
npm run dev
```

Browser URLs:

- Frontend: `http://localhost:5173`
- API: `http://localhost:3100/api`

Use `localhost`, not `127.0.0.1`, for the Vite dev server if the listener is IPv6-only.

## 6. Check current migrations

Source files: `backend/src/migrations/*.ts`

Applied baseline observed during handover: 14 rows, ending with `RepairAssignmentRequestExternalOfficerColumns1795483502000`.

See `IMPLEMENTATION_LOG.md` for the full table. Do not repeat the historical schema review. Do not create a migration for the Phase 4 UI redesign.

## 7. Identify branch and uncommitted changes

Current reality:

- Repository root: no Git metadata.
- `frontend/`: no Git metadata.
- `backend/`: `.git` exists, but no commits, no index, and an unborn `master` branch.
- Git CLI was unavailable in the handover environment.
- Therefore no valid branch, latest commit, staged list, or modified-file list could be produced. All non-ignored source should be treated as uncommitted.

On a machine with Git installed, establish the real state with:

```powershell
git status --short --branch
git log -1 --oneline --decorate
git diff --stat
git diff --cached --stat
git ls-files --others --exclude-standard
```

If the root is not a repository, either initialize a proper root repository or open Git inside the subproject that actually has metadata. Do not commit automatically; review secrets first.

## 8. Restore or configure document storage

1. Read the storage variable names in `ENVIRONMENT_SETUP.md`.
2. Create or mount the directory referenced by `DOCUMENT_STORAGE_ROOT`.
3. Copy the full storage tree, including hidden `.recovery` markers, if moving from another machine.
4. Preserve relative paths (`yyyy/MM/...`) because document metadata stores relative storage paths.
5. Ensure the backend process user can write to the directory.
6. Verify preview and download on an existing document with an authorized account and reason.
7. Do not reset storage to hide missing files.

## 9. Resume the Phase 4 UI redesign task

1. Read `CURRENT_WORK.md` for the exact active task and next steps.
2. Read `WORKFLOW_RULES.md`, `APPROVED_DECISIONS.md`, and `KNOWN_ISSUES.md` before changing any UI (especially the checksum contract conflict, stale migration note, and absence of in-repo frontend tests).
3. Confirm backend remains authoritative; frontend gating is only a UX mirror.
4. Re-run builds/tests.
5. Recreate browser verification if needed, using existing records read-only.
6. Do not create QA Cases, Case Files, or Documents without explicit authorization.
7. Do not start Phase 5/OCR or create migrations.
8. Update `IMPLEMENTATION_LOG.md`, `PHASE_STATUS.md`, `CURRENT_WORK.md`, and `KNOWN_ISSUES.md` after any significant change.

Current redesign verification baseline:

- 222/224 PASS, 0 FAIL, 2 SKIP.
- Skips are role-scope data availability checks, not defects.

## 10. What must not be changed

- Do not switch backend from NestJS to another framework.
- Do not switch frontend away from React/Vite/TypeScript.
- Do not set TypeORM `synchronize: true`.
- Do not create/run migrations without explicit approval.
- Do not weaken Department, Section, assignment, classification, or Top Secret rules.
- Do not let permissions bypass hard authorization rules.
- Do not expose secrets, password fields, tokens, storage keys, or checksums.
- Do not overwrite document versions; create new versions.
- Do not delete audit, security-event, or assignment history.
- Do not reuse Case or Case File numbers.
- Do not invent new submit/approve/reject/reopen endpoints.
- Do not change the Case → Case File → Document workflow path.
- Do not start Phase 5/OCR without authorization.
- Do not delete/reset QA data without explicit approval.
- Do not commit `.env` files or credentials.

## Transfer reminder

See `SERVER_MIGRATION_CHECKLIST.md` before moving to `192.168.110.15`. Source code, database, environment configuration, physical document storage, and running processes are five separate transfer concerns.
