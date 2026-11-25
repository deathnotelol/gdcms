# Environment Setup

This guide is for a fresh development machine. No real passwords, tokens, or private keys are included.

## Prerequisites

- Node.js 22.x is the tested runtime (`v22.14.0` was used). Vite 7 requires a modern Node release; the project has no `engines` field, so use Node 22 LTS unless the user approves another version.
- npm 11.x was used (`11.1.0`).
- MySQL 8.0 server reachable from the backend.
- A modern browser for UI verification (Chrome was used for the browser suite).
- Optional: MySQL client for manual inspection.
- Optional: Chrome plus `puppeteer-core` if recreating the external browser verification harness.

## Install dependencies

Run these in the repository root:

```powershell
cd backend
npm ci
```

```powershell
cd frontend
npm ci
```

Do not install from the orphaned root `package-lock.json`; there is no root `package.json`.

## Backend environment variables

Create `backend/.env` locally. It is ignored by Git and must never be committed.

Required and observed optional variable names:

| Variable | Purpose |
|---|---|
| `DB_HOST` | MySQL host |
| `DB_PORT` | MySQL port |
| `DB_USERNAME` | MySQL user |
| `DB_PASSWORD` | MySQL password |
| `DB_DATABASE` | Database name |
| `JWT_SECRET` | JWT signing secret |
| `DOCUMENT_STORAGE_PROVIDER` | Storage adapter; only `local` is implemented |
| `DOCUMENT_STORAGE_ROOT` | Local directory or mounted NAS share path |
| `DOCUMENT_STORAGE_BUCKET` | Logical bucket label stored with documents |
| `DOCUMENT_STORAGE_DIRECTORY_PATTERN` | UTC date-based path pattern, default `yyyy/MM` |
| `DOCUMENT_STORAGE_MAX_FILE_BYTES` | Per-file limit; default 25 MB, hard ceiling 500 MB |
| `AUDIT_INTEGRITY_STARTUP_CHECK` | Optional; full-history audit integrity check on startup. Enabled unless `false`, `0`, or `no`. |
| `AUDIT_INTEGRITY_INTERVAL_MS` | Optional; recurring integrity check interval. Must be finite and at least `60000` ms; unset/invalid disables scheduling. |

Use placeholders in documentation. Obtain real values from the project owner or a secure secret store.

Example shape only (replace every placeholder locally):

```dotenv
DB_HOST=<MYSQL_HOST>
DB_PORT=<MYSQL_PORT>
DB_USERNAME=<MYSQL_USER>
DB_PASSWORD=<MYSQL_PASSWORD>
DB_DATABASE=<MYSQL_DATABASE>
JWT_SECRET=<JWT_SIGNING_SECRET>
DOCUMENT_STORAGE_PROVIDER=local
DOCUMENT_STORAGE_ROOT=<ABSOLUTE_STORAGE_PATH>
DOCUMENT_STORAGE_BUCKET=<LOGICAL_BUCKET_NAME>
DOCUMENT_STORAGE_DIRECTORY_PATTERN=yyyy/MM
DOCUMENT_STORAGE_MAX_FILE_BYTES=<BYTES>

# Optional audit integrity settings
AUDIT_INTEGRITY_STARTUP_CHECK=<true|false|0|no>
AUDIT_INTEGRITY_INTERVAL_MS=<MILLISECONDS_OR_UNSET>
```

The two optional audit-integrity variables are not present in the current `backend/.env`. If omitted, the startup check is enabled and scheduled checks are disabled.

MySQL setup outline:

1. Create the database with UTF-8/MB4-compatible defaults consistent with the existing schema.
2. Create a dedicated application user with the privileges required by the existing migrations.
3. Do not reuse development credentials on another host.
4. Do not paste credentials into `docs/`, `note.txt`, chat, or tickets.

## Frontend environment variables

Copy `frontend/.env.example` to `frontend/.env.local` and adjust if needed.

| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | API base. Default `/api` uses the Vite dev proxy. Set to `http://<backend>:3100/api` to call the backend directly. |
| `VITE_BACKEND_TARGET` | Vite proxy target for `/api`; default `http://localhost:3100`. |

For a reverse-proxy deployment under `/gdcms`, set `VITE_API_BASE_URL=/gdcms/api` and configure the server to forward that path to the backend. The dev server does not do this automatically.

## Build and test commands

Backend:

```powershell
cd backend
npm run build
npm test -- --runInBand
```

Optional backend commands:

```powershell
npm run start:dev
npm run start:prod
npm run test:e2e
npm run typeorm -- migration:show
```

`npm run lint` uses ESLint with `--fix`; review the diff carefully if you run it.

Frontend:

```powershell
cd frontend
npm run typecheck
npm run build
npm run dev
```

## Migration commands

The current database has all 14 migrations applied. `synchronize: false` is mandatory.

Read-only inspection is safe when explicitly needed:

```powershell
cd backend
npm run typeorm -- migration:show
```

Migration generation and execution are available through package scripts:

```powershell
npm run migration:generate -- <name>
npm run migration:run
```

Do **not** run these unless a full schema review and migration change are explicitly requested and approved for the current task. No new migration is part of the Phase 4 UI redesign.

## Development server startup

Start backend first, then frontend:

```powershell
cd backend
npm run start:dev
```

```powershell
cd frontend
npm run dev
```

Expected local endpoints:

- Backend health/API base: `http://localhost:3100/api`
- Frontend: `http://localhost:5173`
- Vite proxies `/api` to `VITE_BACKEND_TARGET`.

If the backend runs on another machine, set `VITE_BACKEND_TARGET` accordingly and ensure CORS/network access is approved.

## Document storage setup

1. Create an absolute local directory for `DOCUMENT_STORAGE_ROOT`, or mount the NAS share there.
2. Ensure the backend process user can create directories and files.
3. Preserve the existing `yyyy/MM` tree and `.recovery` markers when moving storage.
4. Never reset the storage directory to “fix” a missing document; metadata in MySQL points to these physical files.
5. Only the local provider is implemented. Non-local values for `DOCUMENT_STORAGE_PROVIDER` cause startup failure by design.

## Verification checklist for a fresh machine

1. Confirm Node/npm versions.
2. Confirm `backend/.env` and `frontend/.env.local` use placeholders replaced with secure local values.
3. Confirm `backend/src/data-source.ts` and `backend/src/app.module.ts` still show `synchronize: false`.
4. Run backend build and Jest suite.
5. Run frontend typecheck/build.
6. Start backend and frontend.
7. Log in with an authorized local account and verify role-based navigation.
8. Verify Case → Case File → Document navigation and Document Search.
9. Verify preview/download only with approved records and reasons.
10. Run `npm run typeorm -- migration:show` and compare against the 14-migration baseline in `IMPLEMENTATION_LOG.md`.
