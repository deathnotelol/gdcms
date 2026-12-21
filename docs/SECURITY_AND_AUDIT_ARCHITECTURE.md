# GDCMS Security and Audit Architecture

## Purpose

Keep authorization understandable and enforceable without weakening the approved government-record security rules. This document describes the target model for backend and frontend work. Development cleanup is permitted through reviewed forward migrations; production deployment and production data changes remain outside this implementation.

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

The former Permission and Role-Permission APIs were isolated administrative/configuration endpoints and did not participate in runtime authorization:

- No business service injected or called `PermissionsService` or `RolePermissionsService`.
- No business module imported their modules; they were registered only by `AppModule`.
- `RolesGuard` authorizes from authenticated `roleCode` and route role metadata; it does not query dynamic Permission records.
- Scope and classification are enforced by domain access services; BLOCK rules do not consult Permission slugs.
- The frontend had no Permission or Role-Permission API client/page. The Roles page remains a read-only view of fixed Role records and their users.
- The Development database was checked before cleanup: both `permissions` and `role_permissions` contained zero rows. The only FK from one removed table to the other was `role_permissions.permission_id -> permissions.id`; the other FKs referenced `roles` and `users`.

The unused Permission and Role-Permission APIs, modules, DTOs, entities, and tests are removed. A guarded forward migration drops `role_permissions` before `permissions`, and refuses to proceed if either table is missing or contains rows. The migration is intentionally irreversible; retain a database backup before running migrations.

Keep the fixed `roles` table and Role records. They are actively used by authentication and route authorization. Do not change Role, Scope, Classification, BLOCK, or Audit enforcement as part of this cleanup.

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

This cleanup is limited to the unused dynamic Permission subsystem. It does not alter the approved security policy or perform production deployment/data operations.
