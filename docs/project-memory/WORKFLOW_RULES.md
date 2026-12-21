# Approved GDCMS Workflow Rules

This file describes the approved business workflows. Backend services, guards, and transaction logic are authoritative. Frontend gating only mirrors these rules for usability.

## Role responsibilities

### System Administrator

- May manage system users, Departments, Sections, roles, permissions, and role-permission assignments.
- Performs initial account provisioning.
- Verifies official approval evidence for external/cross-department Officer assignments and executes approved system updates.
- Must not act as a routine operational approver for Cases, Case Files, Incoming Letters, normal Documents, Submissions, or Archives.
- Must not approve normal internal Staff assignments.
- Must not view Top Secret documents. In document scoping this is implemented by excluding Top Secret records even though the role is otherwise unrestricted for non-classified data.
- Routine Case/Case File mutations are explicitly blocked for this role in `case-management.service.ts`.

### Executive Officer

- Has approved read access to Top Secret information across Departments according to security rules.
- Is outside routine Department/Section workflows and normal assignment approvals.
- Does not require a Department id to reach document scope checks; Top Secret cross-department read access is represented by `topSecretCrossDepartment: true`.
- Reads only; routine Case/Case File mutation roles exclude this role.
- In the current browser verification, Case and Case File list APIs returned 403 for this role and the UI showed an access error. This is treated as the backend authority, not a UI defect.

### Assistant Secretary

- Approves or rejects Staff assignment requests within the relevant Department.
- Participates in approved Officer assignment workflows.
- Accesses Top Secret information only in the mapped Department (`mappedDepartmentId`).
- Is a Case/Case File management role (`CASE_MANAGEMENT_ROLES`) and a routine mutation role.
- May download authorized documents in scope, including Top Secret records in the mapped Department, with reason and audit.

### Officer

- Supervises a Section.
- Submits Staff assignment requests for their own Section.
- Performs operational work within the assigned Department and active Section.
- Is a Case/Case File management role and a routine mutation role.
- Is Section-scoped; an active Section assignment in the same Department is required for scoped workflows.
- Current browser verification showed no Top Secret rows for this role. Do not widen access without an approved decision.

### Staff

- Accesses Cases and Case Files assigned to them or in their active Section, according to backend scope.
- May request transfer to another Section within assigned scope.
- May create Case Files under assigned Cases without Officer preapproval.
- Is a routine mutation role for allowed Case File states, but is not a Case/Case File management role for lifecycle control.
- May move Case Files to working-state targets (`draft`, `in_progress`, `pending`, `pending_external`), including from a legacy `active` or reopened file. Moving to completed, closed, reopened, archived, or legacy `active` requires Officer or Assistant Secretary authority.
- Cannot download Top Secret documents.
- Cannot access arbitrary Cases or bypass assignment scope.

## Department and Section management

- Department → Section is the organization hierarchy.
- A Section’s Department ownership is immutable; only name/code corrections are allowed.
- Sections are created inactive.
- A Section may be activated only with at least one active Staff member and exactly one active responsible Officer.
- One responsible Officer per active Section is required.
- Active Staff membership is required for normal Section operation.
- Scope checks use active Department assignments, active Section assignments, active Assistant Secretary mappings, and the authenticated role/department from the session.

## Staff assignment and transfer

- Internal Staff assignment and Staff self-transfer are reviewed/decided by the relevant Department Assistant Secretary, not System Administrator or Executive Officer.
- Preserve assignment history: close the previous record with `end_date` and insert a new record.
- Never delete historical assignment records.
- Every assignment change records reason, actor (`assigned_by`), assignment source, and request reference where applicable.
- Assignment changes and related audit records are written in one transaction with rollback on failure.
- Do not remove or unassign the last active Staff member of a Section without a valid transfer/replacement path.
- Assignment history endpoints use safe projections and paginated responses.

## Officer transfer

- Same-department Officer transfer is approved by the relevant Department Assistant Secretary.
- External or cross-department Officer entry starts with an Assistant Secretary request that includes official approval evidence.
- System Administrator verifies authority/evidence, provisions an account if needed, and applies the approved system update.
- System Administrator does not originate or approve normal internal assignment requests.

## Assistant Secretary mappings

- An active Assistant Secretary mapping defines the Department used for Top Secret classification checks.
- Mapping date ranges must be validated consistently with UTC storage and range rules.
- Mapping changes are audited and must not bypass Department scope.

## Case and Case File management

- Workflow path: **Case (Box File) → Case File → Digital Documents**.
- Case numbers and Case File numbers are generated once and never reused.
- Canonical Case Number format is visible in the UI, for example `GDCMS/2026/000003`.
- Canonical Case File Number format is visible in the UI, for example `GDCMS/2026/000003/01`.
- Case managers are Assistant Secretary and Officer.
- Routine mutation roles are Assistant Secretary, Officer, and Staff.
- Staff may create Case Files under Cases inside their assignment scope without Officer preapproval.
- Staff do not manage Case lifecycle transitions.
- Closed and Cancelled Cases reject direct Case-record edits, assignment, and unassignment. Closed Cases can be reopened using the existing approved transition.
- Closed Cases remain valid parents for Case File creation, metadata edits, and status changes; Cancelled Cases reject Case File changes.
- Case File completion and reopen behavior uses the existing backend workflow. Do not invent a different approval path.
- Status transitions are validated by the backend; frontend target lists are advisory only.
- Case and Case File classification must cover child classification levels (downward inheritance).
- Search is server-backed and scoped. Human-readable filters use `case_number`, `file_number`, `case_file_number`, and `title`; the server applies Department, Section, assignment, and classification restrictions.

## Incoming Letters and Document archiving

- Incoming Letters are registered first where used as document parents.
- Documents are attached to the approved parent context (Case File and, where applicable, Incoming Letter).
- The Archive page is a read-only Document Search workspace using the same scope-filtered Document API.
- Users search and retrieve archived documents by Case Number, Case File Number, title, or original filename.
- Search results never widen access beyond backend scope.
- Preview and download are audited separately.
- A reason is required for download; sensitive classifications enforce additional audit requirements.
- Storage keys, checksums, and exact byte sizes are not shown as ordinary user-facing document context.

## Classification and access restrictions

- Classification levels: unclassified, public, internal, restricted, confidential, secret, top_secret.
- Sensitive download audit levels: restricted, confidential, secret, top_secret.
- Child classification must be equal to or stricter than the parent.
- System Administrator cannot view Top Secret records.
- Assistant Secretary can view Top Secret only in the mapped Department.
- Executive Officer has read-only cross-department Top Secret access under the security rules.
- Staff can see Top Secret records only where scope permits, but cannot download them.
- Permissions cannot bypass classification or Top Secret restrictions.

## Approval and archive lifecycle

- Use existing backend status transitions only.
- No dedicated submit, approve, reject, or reopen endpoints were added for the Phase 4 UI redesign.
- Submission and Archive backend modules exist and are migration-backed, but their frontend navigation entries remain hidden as future-workspace items.
- Phase 5/OCR is not started.
- Do not invent new workflows or endpoints to make a screen appear complete.
