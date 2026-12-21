# Phase Status

Status reflects the actual filesystem, database, build output, and browser verification available at handover time.

| Phase / workstream | Status | Evidence and notes |
|---|---|---|
| Phase 1 | Complete | Recorded as complete in the approved baseline. Auth/Users/Departments/Roles/Permissions/RolePermissions/Audit modules are present and tested. |
| Phase 2 | Complete | Recorded as complete in the approved baseline. Organization, Sections, User Section Assignments, User Department Assignments, Assistant Secretary Mapping, and Assignment Requests modules are present. |
| Phase 3 | Complete | Recorded as complete in the approved baseline. Case Management, Incoming Letters, Documents, Submissions, and Archives modules are present. |
| Phase 4 core implementation and initial verification | Reported complete; implementation confirmed in current tree | Backend modules for Cases, Case Files, Incoming Letters, Documents, Submissions, Archives, storage, and security events are present. All 14 migration source files exist and all 14 rows are applied in the current database. Backend build and Jest suite pass. |
| Phase 4 UI/UX workflow redesign | Implemented and browser-verified for the approved scope; two documented role-scope skips | Filesystem contains the grouped navigation, `/archive` route, workflow trails, record context trails, human-readable filters/forms, role gating, and reviewed translations. Final external browser artifact: 222/224 PASS, 0 FAIL, 2 SKIP on 2026-11-24. Skips are role-scope data availability checks, not application failures. |
| Schema review and migration step | Already executed historically; do not repeat | Migration rows 1–14 are applied, including `Step9Schema`, `Step10DomainAlignment`, numbering initialization, storage immutability, append-only triggers, security-event hardening, and assignment-role hardening. No new migration was created for the UI redesign. |
| User creation separated from Section membership | Implemented and runtime-verified | Admin create form accepts Officer/Staff with Department only; selecting a Section still creates the initial assignment atomically. Existing candidate/correction and Section-scoped authorization rules remain authoritative. Full Jest 55 suites / 301 tests, builds, and canonical browser flow passed. |
| Organization Management stabilization F10–F14 | Complete; ready for manual setup/testing | F10 wording, F11 requester revalidation, F12 Department deactivation guards/reason, F13 preserved Section-deactivation tradeoff, and F14 controlled development/test-data ledger reconciliation are complete. Final integrity checks are zero across pointers, ledgers, assignments, mappings, pending requests, Case/Case File references, and audit references. Full Jest 58 suites / 325 tests, builds, and browser verification passed. |
| Case Module C1 — BD-5 document linking + BD-6 sensitive metadata protection | Implemented; automated tests, builds, and runtime/API verification PASS | Dedicated document-linking Case policy allows Closed Cases but rejects Cancelled Cases; `getActiveCase()` and submission behavior unchanged. Checksums/hashes/storage coordinates removed from external Document, Archive, and Audit response shapes and recursively sanitized. Focused Jest 5 suites / 37 tests; full Jest 62 suites / 356 tests; backend build and frontend typecheck/build passed. Runtime evidence: `/tmp/opencode/c1-runtime-verify.out`, `/tmp/opencode/c1-fixture-runtime/out`, `/tmp/opencode/c1-fixture-runtime/report.json`. The earlier "browser/API verification NOT performed" note was handover drift and is corrected here. |
| Case Module C2 — Case/Case File workflow consistency | Implemented and verified | Backend transition table is authoritative; metadata gating and role restrictions are backend-enforced with read-only response hints for UX. Parent Case is locked before the Case File and parent identity is re-checked in-transaction. Focused Jest 8 suites / 84 tests; full Jest 63 suites / 365 tests; backend build, frontend typecheck, and frontend production build passed; translation audit 0 missing EN mappings; read-only browser EN/MM checks with zero console errors. No true concurrent DB harness was available, and no Closed Case fixture existed for a live browser check; both limitations are documented in `KNOWN_ISSUES.md`. No schema or migration change. |
| Dedicated Case File Module | Implemented and verified in the existing Case Management module | Listing/detail/create/metadata/status, parent-derived scope, classification, workflow, history/audit, and safe DTO contracts retained without duplicate endpoints. Added the Case File list `classification` filter and pre-mutation classification validation. Focused Jest 9 suites / 105 tests; full Jest 63 suites / 371 tests; backend build PASS; isolated-port runtime checks PASS. No frontend, schema, or migration change. |
| Phase 5 / OCR | Not started | OCR translation keys may exist in the i18n table, but no OCR workflow, endpoint, or UI implementation was started. Navigation entries for future workspaces are hidden. |
| Case Module C3–C5 | C3 dedicated Case File backend implemented; C4–C5 not started | Later phases remain unapproved. No Case File frontend, Documents Module phase, OCR, or new migration was started. |

## Phase 4 UI/UX redesign verification detail

- Final browser summary: **222/224 PASS, 0 FAIL, 2 SKIP**.
- Verification artifact was generated outside the repository:
  `C:\Users\sawna\AppData\Local\Temp\opencode\phase4-browser\phase4-redesign-verify.out`
  and `.json`, timestamp `2026-11-24T07:35:06Z`.
- Skipped checks:
  - `dept6_staff` Case detail record trail: no in-scope Case row returned for this role.
  - `dps` Case detail record trail: backend returns 403 for the Case API; the UI surfaces the access error.
- Covered in the browser suite: all six supplied accounts across five roles; Cases, Case Files, Documents, Incoming Letters, Archive; workflow trails; grouped navigation; action gating; human-readable labels and inputs; server-backed search; classification/Top Secret visibility; upload gating; preview and download on an existing document; version history immutability; EN/MM runtime switching; Phase 1–3 regression pages; console/page/request checks.
- Backend build: PASS.
- Backend Jest: 42 suites, 159 tests, 0 failures.
- Frontend build: PASS with one non-blocking chunk-size warning.
- Translation audit: 884 canonical literals, 1163 translation keys, 0 missing EN mappings.
- Late read-only reconciliation did not rerun builds, tests, browser suite, or `migration:show`; it confirmed source implementation and documented remaining drift in `KNOWN_ISSUES.md`.
