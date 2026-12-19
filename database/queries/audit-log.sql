-- =============================================================================
-- MEDORBITS GLOBAL
-- File: database/queries/audit-log.sql
-- Version: 1.0.0
-- Database: MySQL 8.0+
-- Purpose: Audit log inspection and reporting
-- Access: Read-only
-- =============================================================================

USE medorbits_dev;

-- 1. Recent audit events
SELECT
    id,
    user_id,
    action,
    resource,
    resource_id,
    ip_address,
    created_at
FROM audit_logs
ORDER BY created_at DESC
LIMIT 100;


-- 2. Audit events for a specific user
SELECT
    id,
    user_id,
    action,
    resource,
    resource_id,
    ip_address,
    created_at
FROM audit_logs
WHERE user_id = ?
ORDER BY created_at DESC
LIMIT 100;


-- 3. Audit history for a resource
SELECT
    id,
    user_id,
    action,
    resource,
    resource_id,
    created_at
FROM audit_logs
WHERE resource = ?
  AND resource_id = ?
ORDER BY created_at DESC;


-- 4. Events within a date range
SELECT
    id,
    user_id,
    action,
    resource,
    resource_id,
    created_at
FROM audit_logs
WHERE created_at >= ?
  AND created_at < ?
ORDER BY created_at DESC;


-- 5. Event counts by action
SELECT
    action,
    COUNT(*) AS event_count
FROM audit_logs
GROUP BY action
ORDER BY event_count DESC;


-- 6. Event counts by resource
SELECT
    resource,
    COUNT(*) AS event_count
FROM audit_logs
GROUP BY resource
ORDER BY event_count DESC;


-- 7. User activity summary
SELECT
    user_id,
    COUNT(*) AS total_events,
    MIN(created_at) AS first_activity,
    MAX(created_at) AS last_activity
FROM audit_logs
WHERE user_id IS NOT NULL
GROUP BY user_id
ORDER BY last_activity DESC;


-- 8. Failed or denied actions
-- Confirm the action values used by your audit implementation.
SELECT
    id,
    user_id,
    action,
    resource,
    resource_id,
    ip_address,
    created_at
FROM audit_logs
WHERE action IN ('failed', 'denied', 'access_denied')
ORDER BY created_at DESC
LIMIT 100;


-- 9. Activity by IP address
SELECT
    ip_address,
    COUNT(*) AS event_count,
    MAX(created_at) AS last_activity
FROM audit_logs
WHERE ip_address IS NOT NULL
GROUP BY ip_address
ORDER BY event_count DESC
LIMIT 100;


-- 10. Daily audit activity
SELECT
    DATE(created_at) AS activity_date,
    COUNT(*) AS event_count
FROM audit_logs
GROUP BY DATE(created_at)
ORDER BY activity_date DESC
LIMIT 90;


-- 11. Audit events for a specific action
SELECT
    id,
    user_id,
    action,
    resource,
    resource_id,
    created_at
FROM audit_logs
WHERE action = ?
ORDER BY created_at DESC
LIMIT 100;


-- 12. Check duplicate event identifiers
SELECT
    id,
    COUNT(*) AS duplicate_count
FROM audit_logs
GROUP BY id
HAVING COUNT(*) > 1;


-- =============================================================================
-- SECURITY
-- =============================================================================
-- 1. Restrict audit-log access to authorized staff.
-- 2. Never allow users to modify or delete audit records through these queries.
-- 3. Use prepared statements for all parameters.
-- 4. Avoid exposing IP addresses and sensitive metadata in public APIs.
-- 5. Keep audit logs append-only and apply a documented retention policy.
-- 6. Verify actual audit_logs columns and action conventions in migrations.
-- =============================================================================
