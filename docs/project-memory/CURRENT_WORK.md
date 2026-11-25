# Current Work

## Active task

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
