# Current Work

## Latest completed — Document and Incoming Letter workspaces + PDF preview (2026-12-23)

- PR #7, [refactor(documents): separate Incoming Letters and Documents workspaces](https://github.com/deathnotelol/gdcms/pull/7), was squash-merged into `fix/case-list-filters-role-copy` as `5ac4568e373b12881237ccd9e6f8c42f60fafcba`. It was not merged into `main`.
- `/documents` is now the dedicated Documents workspace; `/incoming-letters` is a separate Incoming Letters workspace; `/archive` remains the read-only Document Search workspace.
- Document filters were simplified into primary search, quick filters, and expandable advanced filters. Shared lookup options are reused instead of being queried twice.
- PDF preview now has a dedicated viewer toolbar and larger responsive viewing area, with full-screen support. It uses the existing authenticated Document preview/version-preview APIs and the browser's native PDF viewer. Existing scope, classification, preview authorization, and audit behavior were not changed.
- Added EN translations for the PDF viewer labels and full-screen/error controls. Source inspection found no missing English mapping for the Document preview strings reviewed.
- No backend, API, database, schema, migration, storage, deployment, or dependency changes were made in PR #7.
- User reviewed and accepted the PDF preview UI. A local `npm run typecheck` / `npm run build` result for the final PR head has not been provided in this conversation, so these checks must not be recorded as passed.
- Next validation: after pulling the target branch, run frontend typecheck/build and smoke-test `/documents`, `/incoming-letters`, `/archive`, and PDF preview in the browser. Continue only with issues or workflow improvements grounded in that review; do not start Phase 5/OCR or add unapproved endpoints/migrations.

## Current task — Dedicated Case File Module backend implemented (2026-11-29)

The dedicated Case File backend is implemented and verified in the existing `case-management` module. No duplicate Case File controller, service, or endpoint was introduced.

- Existing backend authority was retained: Case → Case File → Document parent resolution, parent Case scope/classification, active Department/Section assignments, creator-or-manager metadata edits, C2 transition matrix, Closed/Cancelled parent rules, append-only audit/history, and safe response DTOs.
- Added the approved Case File list `classification` filter to `CaseFileQueryDto` and `applyCaseFileScopeFilters()`. The existing `/api/case-files` endpoint now accepts canonical classifications and legacy `normal` → `internal` aliases; invalid values are rejected by global validation. Parent-Case Department/Section/assignment and Top Secret exclusions remain in force.
- Hardened `updateCaseFile()` to validate classification before mutating the tracked entity, so a rejected child classification leaves the in-memory Case File untouched before transaction rollback.
- Focused backend tests now cover parent-Case creation identity, inherited/stricter/rejected classification, status history and audit values, safe response projection, and the new list filter alongside inherited scope. Existing suites continue to cover all metadata statuses, the full transition matrix, role restrictions, parent-first locking, and C1/C2 regressions.
- Automated verification: focused Jest 9 suites / 105 tests PASS; full backend Jest 63 suites / 371 tests PASS; backend build PASS; `git diff --check` clean. Frontend files were not changed.
- Runtime verification used a copied compiled build on isolated port `3199`; port `3100` was untouched. Unauthenticated list returned 401, canonical and legacy classification filters returned 200, invalid classification returned 400, and Case File detail returned 200 with safe fields. Temporary runtime files and process were removed.
- Database before/after: Cases 4, Case Files 4, Documents 14, Document Versions 23, Submissions 0 unchanged. Audit logs 1181 → 1182 and integrity checks 61 → 62 are append-only rows from an audit-integrity check during runtime verification; no business record changed. No migration or schema change was made.

## Completed earlier — Case Module C2 workflow consistency implemented (2026-11-29)

Case Module C2 was implemented and verified. The dedicated Case File Module was subsequently implemented and recorded above.

- C2-A: the backend status-level transition table is the single source of truth; every legal Case File transition is accepted and every illegal target is rejected.
- C2-B: metadata edits are limited to `active`, `draft`, `in_progress`, `pending`, `pending_external`, and `reopened`; creator-or-manager authorization remains backend-enforced. Read-only workflow hints are exposed in the Case File response, and frontend helpers prefer them with small advisory fallbacks.
- C2-C: Case File metadata/status mutations lock the parent Case before the Case File, re-check the parent inside the transaction, and reject parent mismatches. No Case File-to-Case lock order path was introduced.
- C2-D: corrected stale Closed/Cancelled wording in EN/MM UI copy and decision/workflow docs. Closed Cases remain valid parents for Case Files; Cancelled Cases block Case File changes.
- Automated verification: focused Jest 8 suites / 84 tests PASS; full backend Jest 63 suites / 365 tests PASS; backend build PASS; frontend typecheck PASS; frontend production build PASS (one non-blocking chunk-size warning); translation audit found 0 missing EN mappings; `git diff --check` clean.
- Browser verification was read-only at `http://192.168.110.15:5173` with temporary sessions for available admin, Officer, and Staff users. EN/MM switching, Case File detail action gating, the Cancelled-parent creation notice, and disabled Edit/Change Status controls were observed with zero console errors. No true concurrent DB harness was available, so the transactional lock order and re-check are unit-tested but not proven under real DB contention. No Closed Case fixture existed, so Closed-parent UI behavior is covered by backend tests and response hints rather than a live browser fixture.
- No migration, schema, dependency, or destructive data change was made. Case and Case File counts/statuses and Document/Document Version counts match the C2 baseline. Two append-only `LOGIN_FAILED` audit rows were written by the failed credential login attempt during browser setup.

## Completed earlier — Case Module C1 (BD-5 + BD-6)

Phase C1 of the Case Module was implemented, automated-tested, built, and subsequently runtime-verified using the separate C1 runtime evidence.

- BD-5: added a document-linking-specific Case loader that allows Active, Closed, and Reopened Cases and rejects Cancelled Cases. `getActiveCase()` is unchanged, so submissions and incoming letters continue to reject Closed/Cancelled Cases. All three Documents call sites use the new policy.
- BD-6: added a recursive internal-metadata response sanitizer plus a global response interceptor; removed checksum/hash/storage fields from Document, Archive, and Audit external DTOs/mappers/snapshots; tightened audit redaction for `checksum`/`sha256` keys. Internal integrity checks and immutable version data are untouched.
- Regression tests added: `backend/src/documents/documents.document-linking.spec.ts` and `backend/src/audit/bd6-sensitive-response.spec.ts`.
- Automated verification: focused Jest 5 suites / 37 tests PASS; full backend Jest 62 suites / 356 tests PASS; backend build PASS; frontend typecheck + production build PASS (one non-blocking chunk-size warning). `git diff --check` and working-tree baseline comparison recorded below in `IMPLEMENTATION_LOG.md`.
- Runtime verification was performed after the original handover note; see `PHASE_STATUS.md` and `KNOWN_ISSUES.md` for the corrected status and evidence paths.
- No migration, schema, dependency, database, or destructive data change was made.

The F14 note below remains historical context.

## Current task — F14 finalization complete (2026-11-29)

Organization Management development is complete and ready for manual real-world setup/testing.

- F14 legacy Department-pointer inconsistency was resolved as a controlled development/test-data cleanup: 17 missing active Department assignment ledgers were created with `administrative_correction` source and matching audit records. No user, Section, mapping, Case, or audit record was deleted or rewritten.
- Post-cleanup integrity checks are all zero for invalid Department pointers, missing active Department ledgers, pointer/ledger mismatches, duplicate active Department assignments, invalid active Section assignments, Department/Section mismatches, invalid active AS mappings, invalid pending requests, invalid Case/Case File references, and broken audit references.
- Active Sections 1, 2, 3 and 5 each have exactly one Responsible Officer and at least one active Staff member.
- F10–F13 behavior and tests remain unchanged.
- Browser verification at `http://192.168.110.15:5173` covered System Administrator login, Organization structure, Department/Section detail panes, expand/collapse, assignment screens, requests, AS mappings, EN/MM switching, and detail dialogs with zero console errors.
- Next phase: manually establish the real Department/Section/System Administrator baseline and use the system during initial trial/UAT. Issues found during manual use are separate controlled fixes.

## Earlier active task (historical)

**Phase 4 UI/UX Workflow Redesign** — make the real user workflow clear:

> Case (Box File) → Case File → Digital Documents

A user should understand how to archive and retrieve hard-copy case files digitally without technical assistance.

## Main goals

- Align navigation, forms, filters, detail views, breadcrumbs, search, role actions, and EN/MM copy with approved backend workflow rules.
- Remove user-facing raw database ID inputs and fallback labels.
- Use human-readable Department, Section, Case Type, user, Case Number, Case File Number, and document context labels.
- Keep backend business/authorization logic authoritative; frontend role checks are UX mirrors only.
- Do not introduce new workflows, Phase 5/OCR work, migrations, or destructive data changes.

## Implemented in the current filesystem

### Navigation and workflow orientation

- `frontend/src/lib/navigation.ts` — grouped navigation with hidden future routes and live-translated labels.
- `frontend/src/components/AppShell.tsx` — grouped sidebar rendering.
- `frontend/src/App.tsx` — `/archive` route and role-guarded routes.
- `frontend/src/components/workflow/WorkflowTrail.tsx` — shared 3-step workflow trail and `RecordContextTrail`.
- `frontend/src/pages/archive/ArchivePage.tsx` — read-only Document Search workspace.

### Cases and Case Files

- `frontend/src/pages/cases/CasesPage.tsx` — Cases/Case Files tabs, workflow trail, role notices.
- `frontend/src/components/cases/CaseFilters.tsx` — human-readable Case filters and server-backed Case Number search.
- `frontend/src/components/cases/CaseFileListPanel.tsx` — human-readable Case File filters and canonical file numbers.
- `frontend/src/components/cases/CaseForms.tsx`, `CaseDetailDialog.tsx`, `CaseFileDetailDialog.tsx` — human-readable selectors and record context trails.
- `frontend/src/lib/case-management.ts` — role and workflow UX helpers; `canCreateCaseFiles()` gates Case File creation buttons.

### Documents, Incoming Letters, and file access

- `frontend/src/pages/documents/DocumentsPage.tsx` — Documents/Incoming Letters tabs and role-gated actions.
- `frontend/src/components/documents/DocumentFilters.tsx` — Case Number, Case File Number, title, and original filename filters.
- `frontend/src/components/documents/DocumentDetailDialog.tsx` — record context trail, action gating, and removal of storage/checksum exposure.
- `frontend/src/components/documents/DocumentForms.tsx` — preview/download reason dialogs and immutable-version notices.
- `frontend/src/components/documents/IncomingLetterFilters.tsx` and `IncomingLetterForms.tsx` — human-readable filters/forms.
- `frontend/src/hooks/usePhase4Lookups.ts` — human-readable lookup labels while keeping numeric IDs as API values.

### Backend support fixes

- `backend/src/workflow-query-filters.spec.ts` — focused regression spec.
- Query DTOs now accept validated, escaped text filters:
  - `case_number`
  - `file_number`
  - `case_file_number`
  - `title`
  - `original_filename`
- `backend/src/document-access/step6-shared.mapper.ts` — canonical `file_number` in the safe Step 6 Case File summary.

### Translations

- `frontend/src/lib/workflow-translations.ts` — reviewed workflow EN copy.
- `frontend/src/lib/i18n.ts` — merge order gives reviewed copy precedence over generated legacy copy.
- `frontend/src/lib/en-translations.ts` — generated table retained for compatibility.

## What remains

1. **No Git preservation yet.** Root and `frontend/` have no Git metadata; `backend/` has an initialized but uncommitted repository with no commits/index. Git CLI is unavailable in this environment. Initialize or connect a proper repository and commit only after secrets review.
2. **Two browser skips.** Staff and Executive Officer Case detail trails were not browser verified because no usable in-scope Case rows were returned for those roles. The UI correctly shows an empty state or access error. Provide in-scope records only if a business owner authorizes new verification data.
3. **Sensitive note file.** Root `note.txt` contains credential-like deployment content. Do not quote or commit it; move secrets to a secure store.
4. **Bundle warning.** Frontend production chunk is larger than 500 kB after minification. Non-blocking; consider code-splitting later.
5. **External verification artifact.** The browser suite report lives outside the repository and will not transfer with source code. Recreate it on the new machine when needed.
6. **Safe-response contract conflict.** Backend DTOs expose document `sha256_checksum` and audit hash/checksum fields despite the written no-checksum rule. Needs an explicit decision or focused fix; see `KNOWN_ISSUES.md`.
7. **Stale deployment note.** `backend/docs/FORWARD_DEPLOYMENT_RECONCILIATION.md` lists 13 migrations and NOT VERIFIED status. Keep it as history; do not use it as current status.
8. **No in-repo frontend tests.** Browser verification is external; there is no repeatable frontend test suite in `frontend/`.

## Completed in this working tree

- User creation was decoupled from Section membership: Department is required for Officer/Staff, Section is optional, and an omitted Section creates no Section ledger row.
- Runtime-verified at `http://192.168.110.15:5173` using controlled QA users: Department-only creation, later assignment through Section Assignments → Add Member, and direct Department + Section creation.
- No migration was created; existing Department/Section ledgers, correction validation, history, audit snapshots, and Section-scoped authorization remain authoritative.

## Current blockers

- No business-rule blocker for the approved Phase 4 UI redesign scope.
- A contract decision is still needed for checksum/hash fields in safe DTOs.
- Git transfer is blocked by missing repository metadata/CLI and by the need to review secrets before committing.
- Role-scope detail verification is blocked by data availability for Staff and by backend 403 for Executive Officer, both expected under current rules.

## Next concrete steps

1. Read this file, `PHASE_STATUS.md`, `APPROVED_DECISIONS.md`, and `WORKFLOW_RULES.md`.
2. Verify the app starts on the new machine using `ENVIRONMENT_SETUP.md`.
3. Confirm `backend/src/data-source.ts` and `backend/src/app.module.ts` still have `synchronize: false`.
4. Run backend build/tests and frontend build.
5. If UI work resumes, recreate the read-only browser verification harness or use the existing documented scenarios; do not create QA records without authorization.
6. Initialize/connect Git and commit source + documentation after removing or externalizing secrets.
7. Do not start Phase 5/OCR or create migrations.
