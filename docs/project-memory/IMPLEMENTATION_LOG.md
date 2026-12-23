# Implementation Log

## Document and Incoming Letter workspaces + PDF preview (2026-12-23)

### Implemented

- PR #7: https://github.com/deathnotelol/gdcms/pull/7
- Squash-merged to `fix/case-list-filters-role-copy`; merge commit: `5ac4568e373b12881237ccd9e6f8c42f60fafcba`. The `main` branch was not changed.
- Separated `/documents` and `/incoming-letters` into dedicated workspaces; kept `/archive` as read-only Document Search.
- Simplified Document filters into primary search, quick filters, and expandable advanced filters; reused shared Document lookup options.
- Added a dedicated PDF preview toolbar, responsive expanded viewing area, and full-screen mode using the existing authenticated preview and version-preview endpoints and the browser-native PDF viewer.
- Preserved the existing backend preview authorization, Department/Section/Case assignment scope, classification rules, and preview audit behavior. No API, backend, database, schema, migration, storage, dependency, or deployment changes were made.
- Added English translations for PDF Viewer toolbar, full-screen, iframe label, and full-screen error copy.

### Verification and limits

- Source review confirmed the preview path still calls the existing authenticated blob APIs and that PDF viewer UI does not bypass existing backend authorization or audit handling.
- Translation review for the Document preview strings found no missing English mapping.
- User reviewed and accepted the PDF preview UI.
- No final local frontend typecheck/build result was provided in the conversation after the latest PR #7 head. Do not record these as passed until the user runs them.
- The existing 222/224 browser verification result is from 2026-11-24 and predates PR #7; it is not a verification result for these latest workspace changes.
- No backend/database or destructive data operation was performed.

This log records significant work that is actually present in the filesystem and, where stated, verified at runtime. It is not a feature wish list.

## Historical backend implementation baseline

The following modules are present and part of the completed baseline:

- Auth, Users, Departments, Roles, Permissions, RolePermissions, Audit
- Sections, UserSectionAssignments, UserDepartmentAssignments, AssistantSecretaryMappings
- AssignmentRequests and approval/status history
- CaseManagement: Cases, Case Files, numbering, status/assignment/due-date history
- IncomingLetters and Documents: classification, immutable versions, storage, preview/download audit
- Submissions and Archives with history/routing entities
- Audit integrity checks, security events, rules, versions, triggers, occurrences, and status transitions

Key files: `backend/src/app.module.ts`, `backend/src/data-source.ts`, `backend/src/*/`.

## Migrations

All 14 migration source files exist in `backend/src/migrations/` and all 14 rows are applied in the inspected database.

| DB id | Migration |
|---:|---|
| 1 | `CreateUsersTable1794999964172` |
| 2 | `CreateDepartmentsTable1795005693070` |
| 3 | `SeedDepartments1795005911037` |
| 4 | `CreateRolesTable1795018315701` |
| 5 | `SeedRoles1795019000000` |
| 6 | `AddUserForeignKeys1795078401276` |
| 7 | `Step9Schema1795408332765` |
| 8 | `Step10DomainAlignment1795428411155` |
| 9 | `NumberingCounterInitialization1795430000000` |
| 10 | `StorageKeyHashAndImmutability1795430000100` |
| 11 | `AppendOnlyTriggers1795430000200` |
| 12 | `SecurityEventAppendOnly1795430000300` |
| 13 | `AssignmentAndRoleHardening1795430000400` |
| 14 | `RepairAssignmentRequestExternalOfficerColumns1795483502000` |

No new migration was created for the Phase 4 UI redesign. Migration 14 is forward-only by code; its `down()` is a no-op. `Step10DomainAlignment` rollback can narrow Case File status enums, and storage-key/numbering downgrades are deliberate no-ops. Do not use `migration:revert` as a repair strategy in a data-bearing environment.

## Phase 4 backend support fixes

### Implemented

- Optional validated text filters added to list query DTOs:
  - Case: `case_number`, `title`
  - Case File: `file_number`, `file_name`
  - Document: `case_number`, `case_file_number`, `title`, `original_filename`
- Escaped `LIKE` pattern helper added in `backend/src/query-text-filter.util.ts`.
- `SafeStep6CaseFileSummaryDto` now carries canonical `file_number` via `backend/src/document-access/step6-shared.mapper.ts`.
- Focused regression spec added at `backend/src/workflow-query-filters.spec.ts`, covering:
  - accepted/trimmed filters
  - overlong input rejection
  - wildcard escaping
  - canonical `file_number` mapping
  - safe-field allow-list with no storage/checksum leakage

### Verified

- Backend build: PASS.
- Backend Jest: 42 suites, 159 tests, 0 failures.
- Live API filter requests returned HTTP 200 for:
  - `/api/cases?case_number=...`
  - `/api/case-files?file_number=...`
  - `/api/documents?case_number=...`
  - `/api/documents?case_file_number=...`
  - `/api/documents?original_filename=...`
- Stale API errors such as `property case_number should not exist` are no longer present.

## Phase 4 UI/UX redesign

### Implemented — navigation and workflow orientation

- `frontend/src/lib/navigation.ts`
  - Grouped nav groups and workflow-oriented items.
  - `/archive` added as Document Search.
  - Future routes hidden with `hidden: true`.
  - Live-translated proxies keep labels correct after EN/MM switch.
- `frontend/src/components/AppShell.tsx` renders grouped sidebar navigation.
- `frontend/src/App.tsx` registers the `/archive` route with role guarding.
- `frontend/src/components/workflow/WorkflowTrail.tsx`
  - Three-step trail: find Case → open Case File → find Document.
  - `RecordContextTrail` for detail dialogs.
- `frontend/src/pages/archive/ArchivePage.tsx` provides a read-only Document Search workspace using the scope-filtered Document API.

### Implemented — Cases and Case Files

- `CasesPage.tsx` provides Cases/Case Files tabs, role notices, and workflow trail.
- `CaseFilters.tsx` uses server-backed Case Number/title search and human-readable lookup labels.
- `CaseFileListPanel.tsx` uses server-backed Case File Number/title filters and canonical file numbers.
- `CaseForms.tsx`, `CaseDetailDialog.tsx`, and `CaseFileDetailDialog.tsx` use human-readable Department, Section, Case Type, and user labels.
- `lib/case-management.ts` contains role/workflow UX helpers:
  - `canManageCases()`
  - `canCreateCaseFiles()`
  - `caseFileWorkflowTargets()`
  - localized status/category labels
- Numeric IDs remain only as option values or internal API identifiers.

### Implemented — Documents and Incoming Letters

- `DocumentsPage.tsx` provides Documents/Incoming Letters tabs and role-gated Upload/Register actions.
- `DocumentFilters.tsx` supports Case Number, Case File Number, title, and original filename filters.
- `DocumentDetailDialog.tsx` includes record context trail and action gating; storage key, checksum, and exact-byte exposure were removed from ordinary detail copy.
- `DocumentForms.tsx` includes preview/download reason dialogs and immutable-version notices.
- `IncomingLetterFilters.tsx` and `IncomingLetterForms.tsx` use human-readable labels/selectors.
- `usePhase4Lookups.ts` centralizes human-readable lookup data without widening scope.

### Implemented — translations

- `frontend/src/lib/workflow-translations.ts` contains reviewed workflow EN copy.
- `frontend/src/lib/i18n.ts` merges `GENERATED_EN_TRANSLATIONS` first and `WORKFLOW_EN_TRANSLATIONS` second, so reviewed copy wins.
- Raw status/classification labels were localized in `Step6Bits.tsx`, `DocumentDetailDialog.tsx`, and forms.

### Verified — browser suite

External artifact generated on 2026-11-24:

- `phase4-redesign-verify.out`
- `phase4-redesign-verify.json`
- Location: `C:\Users\sawna\AppData\Local\Temp\opencode\phase4-browser\`

Summary:

- 224 checks total
- 222 PASS
- 0 FAIL
- 2 SKIP

Coverage:

- Six supplied accounts across five roles.
- Cases, Case Files, Documents, Incoming Letters, Archive.
- Workflow trails and record context trails.
- Grouped navigation and role-based action gating.
- Human-readable labels and no raw numeric ID inputs.
- Server-backed search/filters with API requests accepted.
- Top Secret/classification visibility by role.
- Upload form gating and immutable-version notices.
- Preview and download on an existing document.
- Version count unchanged after file access (`7 → 7` on `PHASE4-QA-DOC-001`).
- EN → MM → EN runtime switching.
- Phase 1–3 regression pages `/users`, `/roles`, `/organization`.
- No console errors, uncaught page errors, failed requests, or unexpected HTTP errors.

Skips:

- Staff Case detail trail: no in-scope Case row.
- Executive Officer Case detail trail: backend 403, UI access error displayed.

### Verified — builds and audits

- Backend build: PASS.
- Backend tests: 42 suites, 159 tests, 0 failures.
- Frontend build: PASS; 109 modules transformed; one non-blocking chunk-size warning.
- Translation audit: 884 canonical literals, 1163 translation keys, 0 missing EN mappings.
- Database inspection: 14 migration rows applied; storage root exists with 23 physical files and 0 recovery markers.
- Runtime ports at handover: backend `3100`, frontend `5173`.

## Data handling during verification

- No Cases, Case Files, Documents, or physical storage files were intentionally created for the redesign browser verification.
- Existing QA records were used read-only for browsing, preview, and download.
- Preview and download are audited by the backend, so those checks created the expected audit records; this is an intended consequence of exercising the approved workflow.
- No data was deleted or reset.
- Download verification created a local downloaded copy outside the application database (`phase4-revised.pdf` in the browser harness download directory).

## Documentation handover task

- Created/updated persistent project memory files under `docs/project-memory/`.
- Updated root `AGENTS.md` for future OpenCode sessions.
- No application business logic, migration, endpoint, or workflow was changed by this documentation task.

## Late reconciliation observations

- A read-only reconciliation pass confirmed the stale `backend/docs/FORWARD_DEPLOYMENT_RECONCILIATION.md` artifact lists 13 migrations and says live DB state is NOT VERIFIED. It was not rewritten; the conflict is recorded in `APPROVED_DECISIONS.md` and `KNOWN_ISSUES.md`.
- Current backend DTOs include document checksum fields and audit hash/checksum fields despite the approved no-checksum response contract. This was documented as a contract conflict, not silently accepted and not code-fixed.
- Frontend source has no in-repository test/spec files and no test runner; the browser verification evidence remains an external artifact.
- Minor stale/unwired frontend receipt code and UI polish items were recorded in `KNOWN_ISSUES.md`. No UI code was changed.
- Deployment remains documentation-only: no infra scripts or reverse-proxy config are shipped, and `backend/src/deployment/` is empty.

## Decouple user creation from Section membership

- Officer/Staff user creation no longer requires a Section. Department remains required; Section remains optional and is assigned only when selected.
- Backend: `backend/src/users/users.service.ts` removed the create-only "active Section required" rejection. Department ledger provisioning and optional initial Section ledger provisioning remain in the same transaction.
- Frontend: `frontend/src/pages/users/UsersPage.tsx` labels Department as required for operational roles and Section as optional, with helper copy pointing to Organization → Section Assignments.
- No schema or migration change was required; Department and Section memberships continue to use the existing assignment ledgers.
- Candidate eligibility, correction validation, audit snapshots, history append-only behavior, and Section-scoped authorization were not weakened.
- Verification: focused Jest 3 suites / 45 tests; full backend Jest 55 suites / 301 tests; backend build, frontend typecheck/build, `git diff --check`, and translation duplicate check passed.
- Runtime verification at `http://192.168.110.15:5173`: created a Department-only Staff user, assigned them later through Section Assignments → Add Member, confirmed they became a current member with `administrative_correction` history and audit, and confirmed a direct Department + Section Officer creation still produced `initial_setup` history and audit.
- Controlled test users were created for this verification and intentionally retained; no records were deleted or reset.

## Organization Management stabilization F10–F14 and F14 cleanup (2026-11-29)

- F10: corrected misleading cross-Department transfer wording; no combined internal Department+Section transfer workflow, new authority, or destination-AS approval path was added.
- F11: assignment request approval now revalidates the original requester from current database state and fails closed before provisioning; request/status history remains intact and blocked approvals are audited.
- F12: Department deactivation now requires a reason and blocks active Sections, active Department ledgers, active Section assignments under the Department, active AS mappings, active user Department pointers, and pending requests referencing the Department. Historical records remain non-blocking; no cascading rewrite was added.
- F13: Section deactivation intentionally continues to leave Section assignment history open; a focused regression test records this accepted tradeoff.
- F14: reconfirmed 17 development/test users with a Department pointer but no active Department ledger (`5,6,7,8,9,10,11,12,16,17,18,19,20,21,23,24,25`). Because the current data is development/test data, the approved cleanup created the 17 missing active Department ledgers using the existing `administrative_correction` model, with `assigned_by = 1`, current UTC `start_date`, and 17 matching append-only audit records in the same transaction. No user, ledger, pointer, mapping, Case/Case File, or audit record was deleted or rewritten.
- F14 post-cleanup integrity: invalid Department pointers 0; missing active Department ledgers 0; pointer/ledger mismatches 0; duplicate active Department assignments 0; invalid active Section assignments 0; Department/Section mismatches 0; invalid active AS mappings 0; invalid pending requests 0; invalid Case/Case File references 0; broken audit references 0. Active Sections 1, 2, 3 and 5 each have exactly one Responsible Officer and at least one active Staff member.
- No schema change or migration was created, edited, generated, or executed for F10–F14.
- Verification: focused Jest 9 suites / 78 tests; full backend Jest 58 suites / 325 tests; backend build, frontend typecheck, frontend production build, and `git diff --check` passed. Browser verification used `http://192.168.110.15:5173` with zero console errors.
- Organization is ready for manual setup/testing. Manual real-world use remains the next validation step; newly found issues are handled in later controlled iterations.

## Case Module C1 — BD-5 document linking and BD-6 sensitive metadata protection (2026-11-29)

### Implemented

- BD-5: added `DocumentAccessService.getCaseForDocumentLinking()` with a fail-closed allow-list (`open`, `in_progress`, `on_hold`, `reopened`, `closed`); `cancelled` and unknown statuses are rejected. `getActiveCase()` was left unchanged.
- `DocumentAccessService.validateRoutingTarget()` accepts an optional `casePolicy` (`'active'` default, `'document-linking'` opt-in). All existing Department, Section, assignee, and classification-consistency checks remain in force for both policies.
- `DocumentsService.assertStoredDocumentClassification()`, `resolveDocumentTarget()` parent load, and document routing validation now use the document-linking policy.
- BD-6: added `internal-response-sanitizer.util.ts` (recursive, non-mutating, case-insensitive key removal) and `internal-response-sanitizer.interceptor.ts`, registered in `app.module.ts` as a last-line response defense. Download/preview endpoints write bytes directly through `@Res()` and are not affected by the interceptor.
- Removed `sha256_checksum` from Document version/download response DTOs, `document.mapper.ts`, Document version selection/receipt, Archive download/snapshot projections, and frontend `DocumentVersion`/`DocumentDownloadReceipt` types and receipt allow-list.
- Removed `expected_hash`/`actual_hash` from audit integrity response DTO/mapper and `checksum` from audit export DTO/mapper and successful export responses. Audit log `old_values`/`new_values`, integrity `details`, and export filters are recursively sanitized before serialization. Internal hash computation and integrity verification are unchanged.
- Extended `audit-redaction.util.ts` so `checksum`/`sha256` keys are redacted before audit persistence via the existing `AuditService.create()`/`createCritical()` path.
- Added regression specs: `backend/src/documents/documents.document-linking.spec.ts` (7 tests) and `backend/src/audit/bd6-sensitive-response.spec.ts` (7 tests), plus strengthened `document-version.immutability.spec.ts` assertions.

### Verified

- Focused Jest: 5 suites / 37 tests PASS (new BD-5, BD-6, immutability, redaction, workflow filters).
- Full backend Jest: 62 suites / 356 tests PASS (baseline before C1 was 60 suites / 342 tests).
- Backend build (`npm run build`): PASS.
- Frontend `npm run build` (`tsc --noEmit && vite build`): PASS; one pre-existing non-blocking chunk-size warning.
- No migration, schema, dependency, database, or destructive data operation was performed.

### Not verified / remaining

- Browser and live API workflow verification were NOT performed for C1. Automated tests establish source-level and unit behavior only. A live Closed-Case document-link check and an API response inspection are still required before calling the workflow runtime-verified; use authorized fixtures and avoid production data mutation.
- The global sanitizer is intentionally broad (any key containing `checksum`, `hash`, `sha256`, storage/NAS/physical-path terms). Future response fields with those substrings will be removed by design; this is documented here to avoid accidental reintroduction.

## Case Module C2 — Case/Case File workflow consistency (2026-11-29)

### Implemented

- Added `backend/src/case-management/case-management.workflow-rules.ts` with the authoritative Case File approval-status set, metadata-mutable status set, and full transition matrix. Backend service, mapper, and response DTO consume these constants; no authorization rule was weakened or exposed as an editable field.
- `CaseFileResponseDto.workflow` now carries read-only `allowed_status_transitions` and `metadata_editable` hints. Frontend helpers prefer these hints and retain small fallback tables only for older responses; all role, scope, creator, classification, and parent-status decisions remain backend-side.
- Added `lockCaseFileMutationTargets()` in `case-management.service.ts`. `updateCaseFile()` and `changeCaseFileStatus()` now discover the parent id without a lock, lock the parent Case first, lock the Case File second, and reject a locked parent-id mismatch with `The Case File parent changed during this mutation.` All authorization and status checks run against the locked rows inside the existing transaction.
- Corrected stale Closed/Cancelled wording in `CaseDetailWorkspace.tsx`, `CaseForms.tsx`, EN translation tables, `APPROVED_DECISIONS.md`, and `WORKFLOW_RULES.md`. Closed Cases remain usable parents for Case File creation/metadata/status changes; Cancelled Cases block them.
- Added `backend/src/case-management/case-management.c2-workflow-consistency.spec.ts` and strengthened lifecycle/due-date regression specs. Coverage includes the full transition matrix, metadata-status matrix, creator/manager role restrictions, System/Executive rejection, Closed/Cancelled parent behavior, no writes on rejection, lock order `['parent:7', 'caseFile:12']`, and parent mismatch rejection.

### Verified

- Focused Jest: 8 suites / 84 tests PASS (`/tmp/opencode/c2-focused-tests-final.log`).
- Full backend Jest: 63 suites / 365 tests PASS (`/tmp/opencode/c2-backend-full-test-final.log`).
- Backend build: PASS (`/tmp/opencode/c2-backend-build-final.log`). Frontend typecheck: PASS (`/tmp/opencode/c2-frontend-typecheck-final.log`). Frontend production build: PASS with one pre-existing non-blocking chunk-size warning (`/tmp/opencode/c2-frontend-build-final.log`).
- Translation audit: 0 missing EN mappings (`/tmp/opencode/c2-translation-audit.log`). `git diff --check` was run after documentation updates.
- Read-only browser verification at `http://192.168.110.15:5173` observed EN/MM switching, Case File list/detail action gating, the Cancelled-parent creation notice, and disabled Edit/Change Status controls with zero console errors. No business records were created or changed in the browser.
- Working-tree comparison used `/tmp/opencode/c2-git-baseline.txt`; database comparison used `/tmp/opencode/c2-db-baseline.json`. Case and Case File counts/statuses and Document/Document Version counts are unchanged. Two append-only `LOGIN_FAILED` audit rows were created by the failed credential login attempt during browser setup.

### Not verified / remaining

- No true concurrent DB harness was available. The parent-first lock order and locked-row parent re-check are unit-tested; this is not a claim of full concurrency proof under real multi-session contention.
- No Closed Case fixture existed in the available read-only data, so Closed-parent UI behavior is verified through backend tests and response hints rather than a live Closed-Case browser flow.
- The dedicated Case File Module remains out of scope and was not started. No migration or schema change was needed.

## Dedicated Case File Module — backend (2026-11-29)

### Implemented

- Kept the Case File feature in the existing `CaseManagementModule`, `CaseFilesController`, DTO folders, mapper, and workflow-rules module. No duplicate Case File endpoint, second ownership model, or separate assignment model was introduced.
- Added `classification` to `backend/src/case-management/dto/case-file-query.dto/case-file-query.dto.ts` with `normalizeClassification()` alias handling and enum validation. `CaseManagementService.applyCaseFileScopeFilters()` now applies `file.classification = :filterClassification` after the existing Top Secret exclusion and parent Department/Section/assignment predicates.
- Reordered `updateCaseFile()` so classification is validated before any tracked-entity mutation; existing transaction rollback and audit behavior remain unchanged.
- Extended focused coverage:
  - `case-management.c2-workflow-consistency.spec.ts`: parent-Case creation identity/ignored legacy reference, inherited and stricter classification, looser classification rejection on create/update with no writes or audit, status history plus audit values, and safe response projection.
  - `case-management.role-classification.spec.ts`: Case File classification filter alongside inherited parent scope.
  - `workflow-query-filters.spec.ts`: canonical and legacy classification query normalization.

### Verified

- Focused Jest: 9 suites / 105 tests PASS (`/tmp/opencode/cf1-focused-after.log`).
- Full backend Jest: 63 suites / 371 tests PASS (`/tmp/opencode/cf1-full-jest.log`).
- Backend production build: PASS (`/tmp/opencode/cf1-build.log`).
- `git diff --check`: clean. Git status comparison used `/tmp/opencode/cf1-git-baseline.txt`; all pre-existing work remained present and no file was removed or reset.
- Runtime verification used `/tmp/opencode/cf1-runtime` as a copied compiled build on port `3199`; the existing port `3100` process (PID 2466438) remained running. Results: unauthenticated list 401; `classification=internal` 200; legacy `classification=normal` 200; `classification=bogus` 400; Case File detail 200. The temporary process, token, and directory were removed.
- Database comparison: `/tmp/opencode/cf1-db-baseline.json` → `/tmp/opencode/cf1-db-after.json`. Cases 4, Case Files 4, Documents 14, Document Versions 23, and Submissions 0 unchanged; audit logs 1181 → 1182 and integrity checks 61 → 62 from an append-only audit-integrity check during runtime verification. No business record changed.

### Not verified / remaining

- No true multi-session database contention harness was available; parent-first locking and parent-id re-check remain unit-tested rather than concurrency-proven.
- No Case File frontend was changed or browser-tested in this task; backend contracts were preserved and extended only on the existing endpoint.
- No Case File assignment/access history or file-content workflow was invented: Case File access continues to derive from the parent Case, and document storage remains in the Documents Module.
- No migration or schema change was needed or created.

## Case File Frontend — Case workspace and two-step Document registration (2026-11-29)

### Implemented

- Extended the shared workspace `DataTable` with optional expandable-row rendering and added a per-Case inline Case File panel. Expansion is independent per Case; each panel calls only the confirmed `GET /api/cases/:id/files` endpoint with its own Case id, loading, empty, error/retry, cache, and refresh states.
- Added locked-parent Case File creation from an expanded Case. The dialog reads the authorized Case record already shown in the list, locks the parent field, filters classifications down from that parent, and submits that `case_id` only. General Case File creation still uses `SearchableSelect` over authorized Cases with no raw-id entry.
- Added a Documents tab to Case File details. It reuses `DocumentDetailDialog` and lists only backend-confirmed Documents queried by both `case_id` and `case_file_id`; no storage path/key/bucket, checksum, hash, or unrelated Document is rendered.
- Added Step 2 upload after Case File creation and from an existing Case File. It reuses `POST /api/documents/upload` with the required `case_file_id`, supports multiple files, appends repeat selections, uploads each file separately, reports partial success/failure, and retries failed rows only. The backend derives Case, Department, Section, and scope from the Case File.
- Added custom CSS for expanded rows, inline panels, the Documents tab, upload status rows, locked fields, and 1440/1024/768/390/320px behavior. Added EN copy for every new reviewed Burmese string; generated `en-translations.ts` was left untouched.

### Verified

- Frontend typecheck and production build PASS (one pre-existing non-blocking chunk-size warning). `git diff --check` clean. Translation audit reports 0 missing EN mappings. No frontend test script or feature test exists.
- Read-only browser verification confirmed independent Case expansion with matching `/api/cases/:id/files` requests, locked parent display, authorized-Case selection, Documents tab filtered by both ids, upload dialog state and appended selections, EN/MM switching, `/documents` and `/archive` search fields, and responsive layouts without document-level horizontal overflow at 1440/1024/768/390/320px. No business record was created, updated, or deleted.
- Working-tree comparison used `/tmp/opencode/cf2-git-baseline.txt`; all pre-existing entries remain and only the three new Case File frontend components were added. Database comparison used `/tmp/opencode/cf2-db-baseline.json` → `/tmp/opencode/cf2-db-final.json`: all business counts, statuses, and migrations unchanged; audit logs increased by one append-only verification side effect.

### Not verified / remaining

- No backend endpoint exists to attach an already registered Document to a Case File. `CaseFileResponseDto` has no Document collection, `caseFilesApi` has no link method, the Documents controller has no attach/associate endpoint, and `CreateDocumentDto` requires backend-only storage/checksum fields and is unused by any controller. The supported create-then-upload flow was implemented; no fake relationship or duplicate Case File module was introduced.
- No actual file upload was submitted during browser verification, so per-file success/failure rendering was verified from state transitions and source review rather than a persisted Document creation.
- Port `3100` was not restarted. No migration, schema, storage, role/scope, classification, or transition-rule change was made.
