-- B3/B4 append-only verification plan (documentation only; not executed).
-- Run with a read-only verification account after the migrations are applied.
-- Expected: INSERT succeeds; UPDATE/DELETE fail with SQLSTATE 45000
-- (MySQL error 1644). Restore the database to a clean fixture afterwards.
--
-- Integrity-check policy (F23/F24): startup check is enabled by default
-- (AUDIT_INTEGRITY_STARTUP_CHECK=false disables it); scheduled checks require
-- AUDIT_INTEGRITY_INTERVAL_MS >= 60000; every failure appends a critical audit
-- record and a CRITICAL audit_tampering security event.

-- 1. Confirm trigger inventory (10 B3 triggers + 8 B4 triggers expected).
SELECT TRIGGER_NAME, EVENT_MANIPULATION, EVENT_OBJECT_TABLE
FROM information_schema.TRIGGERS
WHERE TRIGGER_SCHEMA = DATABASE()
  AND (TRIGGER_NAME LIKE 'trg_%_no_update%' OR TRIGGER_NAME LIKE 'trg_%_no_delete%')
ORDER BY EVENT_OBJECT_TABLE, EVENT_MANIPULATION;

-- 2. INSERT is preserved. Replace the placeholder values with fixture data.
-- INSERT INTO `audit_logs`
--   (`user_id`, `action`, `entity_type`, `entity_id`, `description`, `created_at`)
-- VALUES (1, 'VERIFY_APPEND_ONLY', 'verification', 1, 'insert allowed', UTC_TIMESTAMP(6));
--
-- INSERT INTO `security_events`
--   (`event_type`, `severity`, `status`, `reason`, `description`,
--    `occurrence_count`, `first_seen_at`, `last_seen_at`, `created_at`)
-- VALUES ('other', 'low', 'open', 'verification reason', 'insert allowed',
--         1, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6), UTC_TIMESTAMP(6));

-- 3. UPDATE must be rejected for every protected table.
-- UPDATE `audit_logs` SET `description` = 'mutated' WHERE `id` = @fixtureAuditLogId;
-- UPDATE `audit_log_integrity_checks` SET `status` = 'passed' WHERE `id` = @fixtureCheckId;
-- UPDATE `audit_export_logs` SET `status` = 'completed' WHERE `id` = @fixtureExportId;
-- UPDATE `security_events` SET `status` = 'resolved' WHERE `id` = @fixtureEventId;
-- UPDATE `security_event_rules` SET `trigger_count` = 99 WHERE `id` = @fixtureRuleId;
-- UPDATE `security_event_occurrences` SET `reason` = 'mutated' WHERE `id` = @fixtureOccurrenceId;
-- UPDATE `security_event_status_history` SET `notes` = 'mutated' WHERE `id` = @fixtureTransitionId;
-- UPDATE `security_event_rule_versions` SET `is_active` = 0 WHERE `id` = @fixtureVersionId;
-- UPDATE `security_event_rule_triggers` SET `matched_count` = 99 WHERE `id` = @fixtureTriggerId;

-- 4. DELETE must be rejected for every protected table.
-- DELETE FROM `audit_logs` WHERE `id` = @fixtureAuditLogId;
-- DELETE FROM `audit_log_integrity_checks` WHERE `id` = @fixtureCheckId;
-- DELETE FROM `audit_export_logs` WHERE `id` = @fixtureExportId;
-- DELETE FROM `security_events` WHERE `id` = @fixtureEventId;
-- DELETE FROM `security_event_rules` WHERE `id` = @fixtureRuleId;
-- DELETE FROM `security_event_occurrences` WHERE `id` = @fixtureOccurrenceId;
-- DELETE FROM `security_event_status_history` WHERE `id` = @fixtureTransitionId;
-- DELETE FROM `security_event_rule_versions` WHERE `id` = @fixtureVersionId;
-- DELETE FROM `security_event_rule_triggers` WHERE `id` = @fixtureTriggerId;

-- 5. TypeORM QueryBuilder paths must also fail (no bypass).
-- await dataSource.getRepository(SecurityEvent)
--   .createQueryBuilder()
--   .update()
--   .set({ status: SecurityEventStatus.RESOLVED })
--   .where('id = :id', { id })
--   .execute();
-- await dataSource.getRepository(AuditLog)
--   .createQueryBuilder()
--   .delete()
--   .where('id = :id', { id })
--   .execute();
--
-- Note: TypeORM `.save()` on a modified loaded entity also issues UPDATE and
-- must fail. Status changes use appendSecurityEventTransition() instead.

-- 6. Raw SQL path must fail identically.
-- await queryRunner.query(
--   "UPDATE `security_events` SET `resolution_notes` = ? WHERE `id` = ?",
--   ['raw bypass', fixtureEventId],
-- );

-- 7. Append-only behaviour checks.
-- A repeat sighting inserts a new security_event_occurrences row and leaves the
-- parent security_events row unchanged. A status change inserts a new
-- security_event_status_history row. A rule update inserts a new
-- security_event_rule_versions row with an incremented version.
SELECT event_id, COUNT(*) AS occurrence_rows, MAX(occurred_at) AS last_seen
FROM `security_event_occurrences`
GROUP BY event_id;

SELECT event_id, COUNT(*) AS transition_rows, MAX(created_at) AS latest_transition
FROM `security_event_status_history`
GROUP BY event_id;

SELECT rule_id, COUNT(*) AS version_rows, MAX(version) AS latest_version
FROM `security_event_rule_versions`
GROUP BY rule_id;
