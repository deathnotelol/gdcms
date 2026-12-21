# GDCMS Security and Audit Architecture

## Purpose

Keep authorization understandable and enforceable without weakening the approved government-record security rules. This document describes the target model for backend and frontend work. It does not authorize database changes, data cleanup, or production deployment.

## 1. One request, separate decision layers

An authenticated request is evaluated through distinct layers. Each layer has one responsibility:

1. **Authentication** — JWT identifies the actor. It does not grant business access.
2. **Role** — determines the actor's fixed organizational responsibility.
3. **Scope** — limits the Department, Section, Case, or assigned records the actor may access.
4. **Classification** — enforces the security level independently of role permissions or UI visibility.
5. **Action** — checks whether the role may perform the requested operation (read, create, update, approve, download, etc.).
6. **Business invariants** — enforce lifecycle and data-integrity rules in the owning domain service.
7. **Security BLOCK rules** — apply additional request/event-based security restrictions. They can deny an otherwise permitted request; they cannot grant access or override layers 1–6.
8. **Audit** — records the required action and outcome. Critical audit writes participate in the same transaction as the protected state change.

A request is allowed only when every applicable mandatory layer allows it. The frontend may explain and hide unavailable actions, but backend checks are authoritative.

## 2. Fixed role responsibilities

| Role | Responsibility |
|---|---|
| System Administrator | System setup and approved administrative corrections. No Top Secret content access. Cannot erase immutable business history. |
| Executive Officer | Read-only oversight across Departments. Top Secret access is permitted only under the approved policy. No routine workflow approvals. |
| Assistant Secretary | Department-scoped management and approvals for the mapped Department; manages Sections in that Department. |
| Officer | Works within exactly one active Section and the Case responsibilities granted by workflow rules. |
| Staff | Accesses only assigned Cases and related permitted records. |

These are fixed business roles, not a user-configurable permission matrix.

## 3. Scope and classification

- Department and Section scope must be resolved from current active assignment/mapping records, not trusted from client-supplied IDs alone.
- Officer and Staff access is Section-scoped; Staff Case access remains assignment-scoped.
- Executive Officer oversight is not restricted by ordinary Department scope.
- System Administrator's setup authority does not imply access to classified business content.
- Classification inheritance and rank normalization remain centralized in `security-classification.rules.ts`.
- Top Secret visibility/download rules are enforced by backend services, not merely by frontend controls. System Administrator remains denied; Executive Officer access remains subject to the approved policy.
- A missing, invalid, or inconsistent actor/scope/classification must fail closed.

## 4. Action authorization versus business invariants

Role/action checks answer: "May this role perform this kind of operation?"

Domain services answer: "Is this operation valid for this record now?"

Examples of domain invariants that must remain in their owning modules:
- Case records are not deleted.
- A Case File must reference an existing Case.
- A Cancelled Case cannot receive new Case Files; a Closed Case may receive or update Case Files as approved.
- Document/version history and audit history are immutable.
- Assignment corrections follow their approved administrative/request workflow and preserve history.

Do not move these rules into permission slugs or UI-only checks.

## 5. Security event BLOCK rules

- The request-time BLOCK interceptor/rule service is an additional deny-only control.
- BLOCK evaluation must never grant access, replace hard role/scope/classification checks, or be weakened by Permission records, role metadata, or request-supplied details.
- A triggered BLOCK must preserve the security event and critical audit record before returning a generic denial.
- Security rule configuration/version history and event occurrences remain append-only as designed.
- Security event monitoring is distinct from ordinary access authorization.

## 6. Audit policy

- Critical state changes must write their audit record in the same database transaction; if the audit write fails, the state change must roll back.
- Audit values must pass through the existing redaction functions.
- Audit logs, event occurrences, rule versions/triggers, and document history are historical records: do not hard-delete or rewrite them.
- Read-access auditing should be explicitly defined by operation/data sensitivity; do not add blanket high-volume logging without a policy.
- Export and integrity-check operations must themselves be auditable and restricted to their approved roles.
- Never expose internal storage paths, hashes, secrets, or unredacted sensitive payloads in audit responses.

## 7. Permission and Role-Permission records

Permission and Role-Permission CRUD exist as separately guarded administration APIs and produce critical audit records. The branch review traced all 26 backend service files (excluding specs), all backend module files, the frontend service client, navigation, and the Roles page:

- No business service injects or calls `PermissionsService` or `RolePermissionsService`.
- No business module imports `PermissionsModule` or `RolePermissionsModule`; both are registered only by `AppModule`.
- The `RolesGuard` authorizes from the authenticated `roleCode` and route role metadata. It does not query Permission or Role-Permission records.
- Scope and classification are enforced by domain access services; BLOCK rules explicitly do not consult Permission slugs.
- The frontend has no Permission or Role-Permission API client/page. The existing Roles page is a read-only view of fixed Role records and their users.
- `RolePermissionsService.revokePermission()` writes a critical audit event, then physically removes the current assignment row. The audit event preserves the revoke action, but the assignment table itself is not a full assignment-history ledger.
- The Step 9 schema migration creates `permissions` and `role_permissions`; no separate permission seed migration was found in the migration inventory.

Conclusion: Permission and Role-Permission are not part of the current effective runtime authorization path based on the inspected source. They are isolated administrative/configuration APIs and should not be presented as if changing them changes effective user access.

Development cleanup recommendation:
- Keep the fixed `roles` table and Role records; they are actively used by authentication and route authorization.
- Plan to remove the unused Permission and Role-Permission APIs, modules, entities, and tables rather than build a second dynamic permission engine.
- Before removing tables, inspect the actual development database for rows and foreign-key dependencies. If any records exist, export/retain them or explicitly approve their removal; do not assume the database is empty from source inspection.
- Implement schema cleanup through a reviewed forward migration, not `synchronize` or manual production-style edits.
- Do not change the existing Role, Scope, Classification, BLOCK, or Audit enforcement as part of this cleanup.

## 8. Target backend structure

Keep the existing domain modules. Prefer a small shared policy boundary over a large rewrite:

- Authentication guard: identify actor.
- Role guard/decorator: coarse fixed-role route gate.
- Shared access/policy service: resolve actor and resource scope, apply action and classification decisions where cross-module reuse is justified.
- Domain services: retain record-specific business invariants and final resource checks.
- Security BLOCK interceptor: deny-only additional control.
- Audit service: redaction plus critical transactional writes.

Do not create a second parallel authorization framework. Consolidate only duplicated checks after tests demonstrate equivalent or stricter behaviour.

## 9. Target Security & Audit workspace

Present information in plain operational language, not raw policy-engine terminology:

1. **Access overview** — fixed roles, scope boundaries, classification rules, and clear explanations. Read-only; no ad hoc role matrix.
2. **Security events and BLOCK rules** — event monitoring and controlled rule administration, separated from normal access settings.
3. **Audit trail** — read-only search and detail view with redaction.
4. **Audit exports** — controlled creation and history.
5. **Integrity checks** — run history and results, with restricted execution.

For denied access, show a safe reason category (role, scope, classification, business rule, or security BLOCK) without disclosing sensitive rule internals. Keep the UI aligned with backend enforcement.

## 10. Safe implementation sequence

1. Inventory authorization call sites and prove whether Permission/Role-Permission data affects runtime decisions.
2. Add focused tests for role, scope, classification, Top Secret, BLOCK, and critical-audit failure behaviour.
3. Consolidate duplicated policy checks incrementally; preserve current API contracts where possible.
4. Simplify the Security & Audit navigation and workspace after the actual API capabilities are mapped.
5. Run focused security and regression tests, backend build, and frontend build.

No database migration, destructive data operation, production reset, or deployment is part of this plan.
