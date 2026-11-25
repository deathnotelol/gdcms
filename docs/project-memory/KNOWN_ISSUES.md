# Known Issues and Risks

Counts and observations below were taken during the handover inspection on 2026-11-24. They may drift as the database and storage directory change.

## Version control and transfer risks

- The project root and `frontend/` have no `.git` directory.
- `backend/` has a `.git` directory but no commits, no index, and an unborn `master` branch (`HEAD` points to `refs/heads/master`, which does not exist).
- Git CLI is unavailable in the current environment. Therefore there is no reliable branch, latest commit, staged-file list, or modified-file list for the delivered source tree.
- Practical consequence: effectively all source files are uncommitted. Do not claim the work is safely transferred until a real repository is initialized/connected and a secrets-reviewed commit is made.
- Root `package-lock.json` exists without a root `package.json`; install dependencies inside `backend/` and `frontend/` separately.

## Sensitive file exposure

- Root `note.txt` contains credential-like deployment content. It has not been quoted, copied, or included in these memory files.
- Do not commit `note.txt` with credentials intact. Move sensitive values to a secure secret store and replace the note with non-sensitive deployment guidance.
- `backend/.env` exists and is ignored by `backend/.gitignore`. Never commit it. Use `ENVIRONMENT_SETUP.md` variable names with placeholders.

## Documentation and contract drift

- `backend/docs/FORWARD_DEPLOYMENT_RECONCILIATION.md` is an earlier repository artifact that lists 13 migrations and explicitly says the live database state is NOT VERIFIED. Later handover inspection recorded 14 applied migrations. Treat the forward note as historical deployment planning, not current status; do not delete it.
- Migration 14 is forward-only by code; its `down()` is a no-op. `Step10DomainAlignment` rollback can narrow Case File status enums, and the storage-key/numbering `down()` paths are deliberate no-ops. Do not use `migration:revert` as a repair strategy in a data-bearing environment.
- A late read-only reconciliation pass did not re-run `migration:show`; the 14-applied baseline comes from the earlier database inspection recorded in `IMPLEMENTATION_LOG.md`.

## Safe-response contract mismatch

- The approved contract says API responses must not expose checksums. Current backend DTOs still include `sha256_checksum` in document version and download shapes, `expected_hash`/`actual_hash` in audit integrity checks, and `checksum` in audit export logs/responses.
- The frontend declares the same checksum fields in `DocumentVersion` and `DocumentDownloadReceipt`, and `saveDownloadReceipt()` allow-lists `sha256_checksum`. No active component import or call to that helper was found. Ordinary document detail UI does not render checksums, but the backend API shape conflicts with the written rule.
- `backend/src/workflow-query-filters.spec.ts` only asserts that the safe Case File summary excludes storage/checksum fields; it does not remove checksums from Document or Audit DTOs.
- No code was changed for this conflict because the handover task is docs-only. Resolve it with an explicit decision: either approve a narrow integrity-metadata exception and update `AGENTS.md` / `APPROVED_DECISIONS.md` accordingly, or remove those fields from safe DTOs with focused tests.

## Frontend source observations

- `frontend/src` has no test/spec files and `frontend/package.json` has no test runner. The 222/224 browser result is an external artifact, so there is no repeatable in-repository frontend regression suite.
- Stale/unwired download-receipt code remains: `DocumentDownloadReceipt`, `saveDownloadReceipt()`, and receipt translation strings exist, but the active download dialog saves binary bytes with `saveBinaryFile()`. The receipt comment says downloads return metadata only, which no longer matches the blob-download path.
- Minor UI polish items: `var(--border)` is used in two preview CSS rules without a declaration/fallback; `CaseFilters.tsx` uses `fullName || username` where other labels include `@username`/role; `IncomingLetterDetailDialog.tsx` shows a raw classification value in one overview field. These are non-blocking and were not changed.

## Build warnings

- Frontend build passes, but Vite reports one chunk larger than 500 kB after minification:
  `assets/index-ChthQ8w3.js`, about 795.61 kB raw / 183.74 kB gzip.
- This is a performance warning, not a workflow defect. Consider route-level code splitting later, but not as part of an unrelated task.

## Browser verification limitations

- Final browser suite: 222/224 PASS, 0 FAIL, 2 SKIP.
- Skipped:
  - `dept6_staff` Case detail record trail: no in-scope Case row returned for this role. The UI correctly showed an empty state.
  - `dps` Case detail record trail: backend returned 403 for Case APIs. The UI correctly surfaced the access error.
- Preview/download bytes were browser-verified only for the Department-6 Assistant Secretary account. Other roles were verified by action gating and scope rules, not by actual file transfer.
- The browser verification harness and report live outside the repository under `C:\Users\sawna\AppData\Local\Temp\opencode\phase4-browser\`. They will not transfer with source code.
- Phase 1–3 browser regression was limited to `/users`, `/roles`, and `/organization`.

## Backend scope behavior observed in browser

- Executive Officer (`dps`) receives 403 from Case and Case File list APIs. The UI shows an access error. This is current backend authority, not a UI defect.
- Staff has no in-scope Case/Case File rows in the current dataset. Do not create rows to “fix” this unless authorized.
- Top Secret visibility differs by role as designed: System Administrator and Officer saw no Top Secret rows; Assistant Secretary and Staff saw in-scope Top Secret rows; Executive Officer had read-only oversight access.

## QA data side effects

No data was deleted or reset during verification. Existing QA records were used read-only where possible, although preview/download checks created their expected audit records. Current database observations:

| Item | Count |
|---|---:|
| Cases | 3 |
| Case Files | 3 |
| Documents | 14 |
| Document Versions | 23 |
| Audit Logs | 797 |
| Security Events | 0 |
| QA-marked Cases | 3 |
| QA-marked Documents | 10 |
| Physical files under configured storage root | 23 |
| Recovery markers | 0 |

Physical file counts drifted between inspection passes: one later read-only enumeration reported 25 files under `documents/2026/11`, while a direct recount at handover finalization returned 23 files and 0 recovery markers. Treat all counts as point-in-time observations, not transfer baselines.

These records remain in the development database. They are useful for read-only workflow verification but must not be treated as authoritative production data. Do not delete or reset them without explicit approval.

## Unverified infrastructure

- The development server at `192.168.110.15` was not inspected or modified as part of this documentation task.
- NAS/local storage migration was not performed. The current local adapter works with the configured directory; a mounted NAS share must preserve the directory tree and permissions.
- Append-only triggers and security-event rules are applied as migrations, but the current database has zero security events, so production load behavior was not exercised.
- Deployment under `/gdcms` is referenced in `note.txt` and `frontend/.env.example`, but the current Vite dev proxy defaults to `/api`. A reverse proxy must be configured on the target server for sub-path deployment.
- Backup/restore of database and document storage was not tested.

## Deployment and repository hygiene

- Deployment is documentation-only: no Dockerfile, compose file, reverse-proxy config, systemd/supervisor unit, or deployment script was found. `backend/src/deployment/` exists but is empty. `/gdcms` deployment requires an external reverse proxy that is not shipped.
- Only `backend/.gitignore` exists. Root and `frontend/` have no `.gitignore`; add a root ignore file before initializing Git so `.env`, secrets, dependencies, and build output are excluded.
- `backend/README.md` is the stock NestJS starter README. Use `ENVIRONMENT_SETUP.md` and `HANDOVER.md` for project-specific setup.
- `backend/src/security-events/verification/append-only-verification.sql` is a documentation-only verification plan marked NOT executed. It is not proof that triggers are installed; verify in the live database during an approved window.
- `AUDIT_INTEGRITY_STARTUP_CHECK` and `AUDIT_INTEGRITY_INTERVAL_MS` are not present in the current `backend/.env`, so code defaults apply. They are documented as optional in `ENVIRONMENT_SETUP.md`.

## Deferred or out-of-scope work

- Phase 5/OCR is not started. OCR-related translation keys exist but no workflow was implemented.
- `/submissions` and `/security` are hidden future-workspace navigation entries.
- No new migrations, endpoints, or workflows were introduced for the Phase 4 UI redesign.
- No application business logic was changed by the documentation handover task.

## Recommended handling before transfer

1. Review and externalize secrets, especially `note.txt` and `backend/.env`.
2. Initialize or connect Git at the repository root with a proper `.gitignore`.
3. Commit source and documentation only after the secret review.
4. Recreate verification artifacts on the target machine.
5. Resolve or explicitly approve the checksum/hash fields found in backend DTOs.
6. Keep the stale forward-deployment note as historical; do not use it as current migration status.
7. Transfer database and document storage explicitly; source code alone is insufficient.
8. If UI work continues, add or restore a repeatable frontend verification harness or document how to recreate the external browser suite.
