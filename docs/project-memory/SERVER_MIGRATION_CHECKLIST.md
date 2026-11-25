# Safe Server Migration Checklist

Use this when continuing development on another computer or moving to `192.168.110.15`.

**Do not deploy anything automatically as part of documentation work.** Copying source code alone does not transfer the database, environment configuration, physical documents, or running processes.

## 1. What must be transferred separately

| Concern | What it includes | What source copy does not do |
|---|---|---|
| Source code | `backend/src`, `frontend/src`, project configs, lockfiles, documentation | It does not transfer runtime data or secrets. |
| Git history | Commits, branches, working-tree changes | Current root/frontend have no Git; backend has an unborn repo. A proper repository must be initialized/connected. |
| Database | MySQL schema, 14 applied migrations, users, cases, documents, audit logs | Source files do not move rows. A dump/restore or replica is required. |
| Environment configuration | `backend/.env`, `frontend/.env.local` with host-specific values | Never copy secrets blindly; obtain values securely and adjust hostnames. |
| Document/NAS storage | Files under `DOCUMENT_STORAGE_ROOT`, including `.recovery` markers | Source files do not move physical bytes. Preserve relative paths and permissions. |
| Running processes | Backend PID `9644`, frontend Vite PID `7856` in the current environment | Processes are not transferred; start new ones on the target. |

## 2. Preconditions

- User explicitly approves the move and the target host.
- A complete database backup exists and is restorable.
- A complete document storage backup exists and includes hidden `.recovery` files.
- Secrets are stored in a secure channel, not in repository files or chat.
- No migration generation/run is planned unless separately approved.
- Maintenance window and rollback owner are agreed.

## 3. Source code transfer

1. Copy the repository tree excluding `node_modules/`, `dist/`, `build/`, `.env`, and local secrets.
2. Include `backend/package-lock.json`, `frontend/package-lock.json`, and all `docs/project-memory/` files.
3. Do not include root `note.txt` until credential-like content is removed or externalized.
4. On the target machine, initialize or connect a Git repository at the desired root.
5. Add a root `.gitignore` covering `.env`, secrets, `node_modules/`, `dist/`, build output, and OS files.
6. Commit source and documentation only after secret review. Do not automatically commit user changes.
7. Run `npm ci` separately in `backend/` and `frontend/`.

## 4. Database transfer

1. Record the current baseline: 14 migration rows, final migration `RepairAssignmentRequestExternalOfficerColumns1795483502000`.
2. Take a consistent MySQL dump using the approved backup procedure.
3. Restore into the target MySQL 8.0 instance.
4. Create a least-privilege application user for the target environment.
5. Configure `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, and `DB_DATABASE` in the target `backend/.env`.
6. Run read-only `npm run typeorm -- migration:show` and compare with the baseline.
7. Do not run `migration:run`, `migration:revert`, or `migration:generate` during a normal transfer. Migration 14 is forward-only (`down()` is a no-op), and Step 10 rollback can narrow status enums; never treat revert as a repair plan.
8. Verify counts against `KNOWN_ISSUES.md` (counts may have changed legitimately; investigate differences, do not force them to match).

## 5. Document and NAS storage transfer

1. Identify the configured `DOCUMENT_STORAGE_ROOT`; do not guess from code defaults if `.env` is set.
2. Copy the entire directory tree, including `yyyy/MM` folders and hidden `.recovery` markers.
3. Preserve relative paths; document metadata stores relative storage paths and keys.
4. Preserve file permissions for the backend process user.
5. If using NAS, mount the share before starting the backend. Only the `local` provider is implemented.
6. Verify one existing document can be previewed and one can be downloaded with a reason by an authorized account.
7. Do not delete orphan markers; they are recovery records.

## 6. Environment and deployment configuration

1. Create target `backend/.env` from variable names in `ENVIRONMENT_SETUP.md`; fill values from the secure store.
2. Create target `frontend/.env.local` from `frontend/.env.example`.
3. Choose one:
   - Same-origin `/api` with reverse proxy (recommended for deployment).
   - Direct API base `http://<backend-host>:3100/api` for development only.
4. For `/gdcms` sub-path deployment, set `VITE_API_BASE_URL=/gdcms/api` and configure the reverse proxy to forward `/gdcms/api` to NestJS.
5. Keep `JWT_SECRET` consistent only if existing tokens must remain valid; otherwise plan for re-login.
6. Never commit `.env` files.

## 7. Process startup on the target

1. Start backend with `npm run start:prod` after build, or `npm run start:dev` for development.
2. Start frontend with `npm run dev`, or serve `frontend/dist` through the approved web server.
3. Confirm backend listens on `3100` and frontend on `5173` or the approved deployment port.
4. Do not stop or duplicate the current backend process unless the user explicitly approves the cutover.

## 8. Verification after transfer

Run and record:

- `cd backend && npm run build`
- `cd backend && npm test -- --runInBand`
- `cd frontend && npm run build`
- `cd backend && npm run typeorm -- migration:show`
- Browser smoke: login, role navigation, Cases, Case Files, Documents, Archive, search, preview, download, version history, EN/MM switch.
- Phase 1–3 smoke: `/users`, `/roles`, `/organization` for an authorized admin account.
- Role scope: System Administrator no Top Secret; Assistant Secretary mapped Department only; Officer in-scope only; Staff no Top Secret download; Executive Officer read-only oversight.

## 9. Rollback

1. Stop only the newly started target processes.
2. Restore the database backup if verification fails.
3. Restore the document storage directory from backup.
4. Revert environment configuration to the previous target values.
5. Do not modify the source database or storage during rollback of the target.
6. Do not use `migration:revert` to undo migration 14 or the storage-key/numbering migrations; their down paths are no-ops or unsafe on data-bearing databases.
7. Record what failed and update `KNOWN_ISSUES.md`.

## 10. Sign-off

Migration is complete only when all of the following are true:

- Source, database, environment configuration, and storage are each explicitly transferred.
- Builds and tests pass on the target.
- Migration list matches the approved baseline.
- Browser verification covers role-based workflow behavior, not just compilation.
- No secrets are committed.
- Documentation is updated with the new environment facts.
