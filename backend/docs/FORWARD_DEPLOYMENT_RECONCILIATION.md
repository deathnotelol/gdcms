# GDCMS Forward Deployment Reconciliation

Status: repository artifact only. No migration has been executed, no database has been inspected, and no live schema or data has been modified by this work.

## Scope

This note records the controlled-deployment plan for the schema remediations created after the FINAL SCHEMA REVIEW. It assumes the target database may already have applied the existing migration chain. The actual `migrations` table contents and live schema are **NOT VERIFIED** and must be checked in a separately authorized verification window.

## Existing migration baseline

The existing ordered chain is:

1. `1794999964172-CreateUsersTable.ts`
2. `1795005693070-CreateDepartmentsTable.ts`
3. `1795005911037-SeedDepartments.ts`
4. `1795018315701-CreateRolesTable.ts`
5. `1795019000000-SeedRoles.ts`
6. `1795078401276-AddUserForeignKeys.ts`
7. `1795408332765-Step9Schema.ts`
8. `1795428411155-Step10DomainAlignment.ts`

These files are treated as already-applied artifacts. Their `up()` logic, migration identity, and schema baseline must not be rewritten as though the database were empty. They were not executed by this remediation work.

## New forward migration artifacts

| Migration | Purpose |
|---|---|
| `1795430000000-NumberingCounterInitialization.ts` | Preflight numbering validation followed by idempotent counter seeding from existing sequence maxima. |
| `1795430000100-StorageKeyHashAndImmutability.ts` | Adds a full-string SHA-256 unique index column for `document_versions.storage_key` without shortening or replacing the original key; aligns document/submission immutability safeguards. |
| `1795430000200-AppendOnlyTriggers.ts` | Installs MySQL `BEFORE UPDATE` / `BEFORE DELETE` triggers that reject modification of approved append-only tables. |
| `1795430000300-SecurityEventAppendOnly.ts` | Adds immutable security-event occurrence, transition, and rule-version tables; seeds rule version 1 from existing rules. |
| `1795430000400-AssignmentAndRoleHardening.ts` | Corrects seeded role descriptions forward-only and adds assignment hardening changes that require DDL. |

All new migrations are forward-deployment artifacts only. None was executed or validated against a live database.

## Required preflight checks before any future deployment

Run only in an authorized controlled window:

1. Read `migrations` and confirm which existing timestamps are recorded.
2. Run `SHOW CREATE TABLE`, `SHOW INDEX`, and `INFORMATION_SCHEMA` checks for all tables named in the final schema review.
3. Validate numbering duplicates:
   - `cases(numbering_year, sequence_no)`
   - `case_files(case_id, sequence_no)`
4. Validate `document_versions.storage_key` charset, length, and existing unique index length.
5. Validate `document_versions.storage_key_sha256` does not already exist with incompatible definition.
6. Validate that append-only triggers do not already exist under the same names.
7. Validate security-event/rule immutable tables do not already exist with incompatible definitions.
8. Validate assignment and role hardening prerequisites, including role codes and nullable `assignment_requests.user_id`.
9. Take a verified backup and define a tested recovery point before DDL.

If any preflight conflict is found, stop and resolve it with an approved data-owner mapping. Do not silently renumber, overwrite, truncate, drop, or recreate historical records.

## Expected forward schema changes

- `numbering_counters`: rows inserted or advanced idempotently to `MAX(existing sequence)+1`; existing counters never decreased.
- `document_versions`: adds `storage_key_sha256 char(64)` with a unique index; original `storage_key` remains unchanged.
- Append-only tables: trigger installation only; no historical rows rewritten.
- Security events/rules: new append-only occurrence, transition, and rule-version tables; existing historical rows remain as immutable source records.
- Roles/assignments: forward-only corrections that do not remove existing history or break external-officer provisioning.

## Data preservation requirements

- Existing Case and Case File numbers are never regenerated or reused.
- Existing `file_reference` values are preserved. `file_number` keeps legacy values until an approved mapping exists.
- Existing audit/security records are never updated or deleted by the remediations.
- Existing document versions and physical storage references are preserved.
- Assignment history remains end-dated rather than deleted.
- `assignment_requests.user_id` remains nullable because external/cross-department Officer requests may precede user provisioning.
- No migration downgrades should be used to repair a deployed environment.

## Trigger installation and privileges

The append-only triggers are installed by `1795430000200-AppendOnlyTriggers.ts`. They use `SIGNAL SQLSTATE '45000'` from `BEFORE UPDATE` and `BEFORE DELETE` triggers on:

- `audit_logs`
- `audit_log_integrity_checks`
- `audit_export_logs`
- `security_events`
- `security_event_rules`

`1795430000300-SecurityEventAppendOnly.ts` installs the same protection on the immutable append-only tables it creates:

- `security_event_occurrences`
- `security_event_status_history`
- `security_event_rule_versions`
- `security_event_rule_triggers`

Application database account recommendation (to be applied by the database operator, not by the application):

- `SELECT`, `INSERT` on append-only tables.
- No `UPDATE` or `DELETE` on append-only tables.
- No `DROP TRIGGER`, `CREATE TRIGGER`, `ALTER`, or `DROP` in the ordinary application account.
- Migration DDL must be executed by a separately authorized deployment account.

## UTC session policy

- TypeORM `timezone: 'Z'` is retained for JS↔driver conversion.
- The Nest application initializes every pooled MySQL connection with `SET time_zone = '+00:00'` through `UtcSessionInitializer`.
- Server-level `default-time-zone='+00:00'` remains required for the migration CLI and any non-application clients. This server configuration is **NOT VERIFIED** in this repository.
- `Asia/Yangon` remains presentation-only.

## Rollback limitations

- Step10's existing `down()` narrows Case File status enums to `('active','archived')`. If rows use any of the newer statuses, rollback can fail or corrupt values. Step10 is therefore treated as forward-only in data-bearing environments. Recovery must use a reviewed forward correction, not `migration:revert`.
- The new append-only trigger migration can drop only the triggers it created. It does not restore any historical rows that an unauthorized writer may have changed before triggers were installed.
- Security-event append-only migrations add new immutable records; they do not rewrite legacy mutable fields into new tables except for version-1 rule seeding.
- Storage-key hashing does not shorten or replace existing keys. If a preflight collision is found, deployment must stop for data-owner review. Its `down()` is deliberately a no-op; reintroducing the full utf8mb4 unique index would restore the key-length risk.
- Security-event append-only `down()` drops the new immutable tables and must not be used in a data-bearing environment; recovery must be a reviewed forward correction.
- Numbering counters must never be reset to reclaim gaps. Gaps are valid and preserve the no-reuse rule; its `down()` is deliberately a no-op.

## Deferred additional findings

The following additional findings were reviewed but not changed in repository schema because they require verification or an approved business decision:

- `F31` (`cases.case_type_id` nullable): no forward `NOT NULL` migration was added. The backfill completeness and absence of NULL rows can only be proven in a controlled database verification window. Keep the column nullable until that proof exists.
- `F43` (soft-deleted permission name/slug reuse): no uniqueness change was made. The repository design currently treats `name` and `slug` as globally reserved even after soft delete. Reuse requires an explicit decision to hard-delete, include `deleted_at` in uniqueness, or document permanent reservation.
- `F17` (submission immutability): prior/historical versions, identity/lineage, and content are now frozen, and no delete path exists. Live status/routing transitions remain in-place because converting them to append-only version rows would change approved workflow/API behavior. Full append-only submissions require a design decision.
- `F26` (classification ranking): the central rank treats `PUBLIC` and `UNCLASSIFIED` as equal at rank 0. This removes a legacy local-map divergence that made `PUBLIC → UNCLASSIFIED` appear stricter; the central approved rules were preserved rather than the divergent local behavior.

## H6 execution guardrail

The following were not performed during this remediation work:

- No `migration:run`.
- No `migration:revert`.
- No `migration:generate` against a live database.
- No TypeORM synchronize.
- No live database connection.
- No SQL executed against any database.
- No live schema or data modification.

All migration files listed above are repository artifacts for a future controlled deployment only.
