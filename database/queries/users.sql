-- =============================================================================
-- MEDORBITS GLOBAL
-- File: database/queries/users.sql
-- Version: 1.0.0
-- Database: MySQL 8.0+
-- Purpose: User account management and reporting queries
-- Access: Read-only
-- =============================================================================

USE medorbits_dev;

-- 1. Get user by ID
SELECT
    id,
    email,
    created_at,
    updated_at
FROM users
WHERE id = ?;


-- 2. Get user by email
SELECT
    id,
    email,
    created_at,
    updated_at
FROM users
WHERE email = ?
LIMIT 1;


-- 3. Recent user registrations
SELECT
    id,
    email,
    created_at
FROM users
ORDER BY created_at DESC
LIMIT 100;


-- 4. Search users by email
SELECT
    id,
    email,
    created_at
FROM users
WHERE email LIKE ?
ORDER BY created_at DESC
LIMIT 100;


-- 5. User registration totals by day
SELECT
    DATE(created_at) AS registration_date,
    COUNT(*) AS user_count
FROM users
GROUP BY DATE(created_at)
ORDER BY registration_date DESC
LIMIT 90;


-- 6. User registration totals by month
SELECT
    DATE_FORMAT(created_at, '%Y-%m') AS registration_month,
    COUNT(*) AS user_count
FROM users
GROUP BY DATE_FORMAT(created_at, '%Y-%m')
ORDER BY registration_month DESC;


-- 7. User role assignments
SELECT
    ur.user_id,
    r.name AS role_name,
    r.display_name,
    r.is_active
FROM user_roles ur
JOIN roles r ON r.id = ur.role_id
WHERE ur.user_id = ?
ORDER BY r.name;


-- 8. Users assigned to a role
SELECT
    u.id,
    u.email,
    r.name AS role_name,
    ur.role_id
FROM user_roles ur
JOIN users u ON u.id = ur.user_id
JOIN roles r ON r.id = ur.role_id
WHERE r.name = ?
ORDER BY u.created_at DESC
LIMIT 100;


-- 9. User application totals
SELECT
    u.id AS user_id,
    u.email,
    COUNT(a.id) AS application_count
FROM users u
LEFT JOIN applications a ON a.user_id = u.id
WHERE u.id = ?
GROUP BY u.id, u.email;


-- 10. Users without role assignments
SELECT
    u.id,
    u.email,
    u.created_at
FROM users u
LEFT JOIN user_roles ur ON ur.user_id = u.id
WHERE ur.user_id IS NULL
ORDER BY u.created_at DESC
LIMIT 100;


-- 11. Users with multiple role assignments
SELECT
    u.id,
    u.email,
    COUNT(ur.role_id) AS role_count
FROM users u
JOIN user_roles ur ON ur.user_id = u.id
GROUP BY u.id, u.email
HAVING COUNT(ur.role_id) > 1
ORDER BY role_count DESC;


-- 12. Duplicate email addresses
SELECT
    email,
    COUNT(*) AS duplicate_count
FROM users
GROUP BY email
HAVING COUNT(*) > 1;


-- 13. User activity from audit logs
SELECT
    u.id AS user_id,
    u.email,
    COUNT(al.id) AS event_count,
    MAX(al.created_at) AS last_activity
FROM users u
LEFT JOIN audit_logs al ON al.user_id = u.id
WHERE u.id = ?
GROUP BY u.id, u.email;


-- 14. User account creation date range
SELECT
    id,
    email,
    created_at
FROM users
WHERE created_at >= ?
  AND created_at < ?
ORDER BY created_at DESC;


-- 15. Total registered users
SELECT
    COUNT(*) AS total_users
FROM users;


-- =============================================================================
-- SECURITY NOTES
-- =============================================================================
-- 1. Use prepared statements for every ? parameter.
-- 2. Never expose password hashes, tokens, or authentication secrets.
-- 3. Derive authorization identity from trusted server-side authentication.
-- 4. Restrict user and role administration queries to authorized staff.
-- 5. Avoid exposing email addresses in public analytics.
-- 6. Confirm actual users and user_roles columns against migrations.
-- 7. These queries do not create, update, or delete user records.
-- =============================================================================
