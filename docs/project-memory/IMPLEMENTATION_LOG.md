# Implementation Log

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
