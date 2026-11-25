Read AGENTS.md, SPEC.md, and the GDCMS System Design & Development Progress Report carefully. Do NOT create or run any database migrations yet, and keep `synchronize: false`.

Perform a comprehensive **Pre-Migration Final Alignment & Design Review** across the entire backend codebase against every rule, workflow, security restriction, and data/schema decision in the report:

1. **Roles, Permissions & Hard Security Restrictions:**
   - Verify the 5 roles (`system_administrator`, `executive_officer`, `assistant_secretary`, `officer`, `staff`), `users.role_id -> roles.id` (no pivot table), and `role_permissions` usage.
   - Verify that permissions never bypass Department Scope, Assignment Scope, or Classification restrictions.
   - Verify hard restrictions: `system_administrator` cannot view Top Secret or act as an operational approver in normal workflows; `executive_officer` is not in normal operational/assignment approval workflows; `staff` cannot access cases outside assignment scope or download Top Secret documents.
2. **Assignment Workflows & History Integrity:**
   - Check `UserSectionAssignments`, `UserDepartmentAssignments`, `AssistantSecretaryMapping`, and `AssignmentRequests` against Sections 2, 5, and 6 of the report (including Staff A/B/C cases, Officer same-department vs. cross-department flows, `end_date` history preservation without deleting history, required `change_reason`, `assigned_by`, `assignment_source`, and atomic transaction + audit log rollback).
   - Flag any role/approval mismatches (such as `system_administrator` vs. `assistant_secretary` approval responsibilities) and fix or report them clearly.
3. **Document, Case, Submission, Archive & Audit/Security Rules:**
   - Check immutable document versioning, classification/download controls, append-only audit logs, fail-safe audit behavior on critical security actions, and UTC storage with Asia/Yangon display alignment.
4. **Database Schema & Migration Readiness (Before Generating Any Migration):**
   - Audit all entities, column types/nullability, foreign keys (`onDelete` actions), unique constraints, generated columns, indexes, and `data-source.ts` / `app.module.ts` registration.
   - List every discrepancy, missing constraint, or schema fix needed before generating/running migrations.

After completing the review:
- Apply safe, non-destructive fixes where clearly required by the design rules, run `npm run build` (and TypeScript check), and produce a structured Final Review report grouped by **Aligned**, **Fixed**, and **Needs Decision / Pre-Migration Schema Fixes**.