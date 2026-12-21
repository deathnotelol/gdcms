# Known Issues and Risks

Counts and observations below were taken during the handover inspection on 2026-11-24. They may drift as the database and storage directory change.

## Version control and transfer risks

- The project root and `frontend/` have no `.git` directory.
- `backend/` has a `.git` directory but no commits, no index, and an unborn `master` branch (`HEAD` points to `refs/heads/master`, which does not exist).
- Git CLI is unavailable in the current environment. Therefore there is no reliable branch, latest commit, staged-file list, or modified-file list for the delivered source tree.
- Practical consequence: effectively all source files are uncommitted. Do not claim the work is safely transferred until a real repository is initialized/connected and a secrets-reviewed commit is made.
- `.gitignore` line 40 ignores the whole `documents/` path, so `backend/src/documents/` (including `documents.service.ts`, `document.mapper.ts`, response DTOs, and the new BD-5 regression spec) produces no Git status entries at all. The C1 Git baseline comparison therefore cannot prove preservation of files under that directory; verify them on disk when transferring source. Do not remove the ignore rule without checking whether it is still needed for uploaded document storage.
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

## Department-only operational users

- User creation now allows an active Officer/Staff with a Department assignment and no Section. The existing `UsersService.activate()` and profile-promotion invariants still require an active Section, so a Department-only operational user must receive a Section before any later deactivation/reactivation or promotion path that calls those invariants.
- This was intentionally left unchanged: the approved task was to separate creation from Section assignment, not to relax lifecycle or Section-scoped authorization rules.

## Resolved: F14 legacy Department-pointer inconsistency

- The 17 development/test users with a Department pointer but no active Department assignment ledger were reconciled on 2026-11-29.
- Cleanup used the existing `administrative_correction` Department assignment model with matching append-only audit records in one transaction. No records were deleted or rewritten, and no schema or migration change was used.
- Post-cleanup integrity checks are zero for invalid pointers, missing ledgers, pointer/ledger mismatches, duplicate active Department assignments, invalid active Section assignments, Department/Section mismatches, invalid active AS mappings, invalid pending requests, invalid Case/Case File references, and broken audit references.
- This issue is closed for the current development dataset. Manual setup/UAT remains the next validation step; any newly discovered issues are handled as separate controlled fixes.

## Resolved in code: C1 safe-response contract mismatch (2026-11-29)

- The `sha256_checksum` / `expected_hash` / `actual_hash` / `checksum` fields described in "Safe-response contract mismatch" above were removed from external Document, Archive, and Audit DTOs/mappers and from frontend response types in C1. Generic audit values and nested response objects are recursively sanitized, and the audit persistence path now redacts checksum-like keys.
- C1 was subsequently runtime-verified; the earlier "no browser or live API response inspection" note was handover drift. Evidence: `/tmp/opencode/c1-runtime-verify.out`, `/tmp/opencode/c1-fixture-runtime/out`, and `/tmp/opencode/c1-fixture-runtime/report.json`. See `IMPLEMENTATION_LOG.md` for exact tests and builds.
- The global response sanitizer is deliberately broad: any response key matching `checksum`, `hash`, `sha256`, storage coordinates, NAS, or physical-path terms is dropped. Keep internal integrity data out of response projections rather than relying on this last-line defense.
- BD-5 changed document linking only. `getActiveCase()` and submission workflows still reject Closed/Cancelled Cases; do not relax that shared validator to solve a Documents-only issue.

## Case Module C2 verification limits (2026-11-29)

- No true concurrent database harness was available. C2-C is implemented as parent-first pessimistic locking plus an in-transaction parent-id re-check, and unit tests assert lock order and mismatch rejection. Do not describe this as proof under real multi-session database contention.
- No Closed Case fixture was available for read-only browser verification. C2-D wording and Closed-parent Case File behavior are covered by backend tests, response hints, and source review, but not by a live Closed-Case UI session.
- The frontend `workflow` hints and fallback tables are UX-advisory only. Backend authorization and transition validation remain authoritative; do not use hint absence/presence as a security control.
- Two append-only `LOGIN_FAILED` audit rows were written during the failed credential login attempt in browser setup. No Case, Case File, Document, Document Version, submission, or integrity-check record changed.

## Dedicated Case File backend verification limits (2026-11-29)

- The dedicated Case File backend was completed in the existing `case-management` module rather than as a second module with duplicate endpoints. Case File access and assignment remain derived from the parent Case; no Case File assignment columns, history table, or assign/unassign endpoint were invented.
- The Case File list now accepts a `classification` query filter, but it remains subject to the same Top Secret and parent-Case scope filters. A matching filter never widens access; it only narrows the scoped result set.
- Parent-first pessimistic locking and locked parent-id re-checks remain unit-tested. No true multi-session contention harness was available, so this is not proof of behavior under real concurrent database writes.
- Runtime verification used an isolated copied build on port `3199`; the pre-existing port `3100` service was not replaced or restarted. One append-only audit log row and one audit-integrity-check row appeared during this verification; no Case, Case File, Document, Document Version, or submission record changed.
- No Case File frontend changes or browser session were part of this backend task. Frontend type/build gates were not rerun because no frontend contract file changed.
