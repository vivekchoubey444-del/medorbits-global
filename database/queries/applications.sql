-- =============================================================================
-- MEDORBITS GLOBAL
-- File: database/queries/applications.sql
-- Version: 1.0.0
-- Database: MySQL 8.0+
-- Purpose: Application management and reporting queries
-- Access: Read-only
-- =============================================================================

USE medorbits_dev;

-- 1. Get application by ID
SELECT
    a.id,
    a.application_number,
    a.user_id,
    a.course_id,
    a.college_id,
    a.status,
    a.created_at,
    a.updated_at
FROM applications a
WHERE a.id = ?;


-- 2. Get application by application number
SELECT
    a.*
FROM applications a
WHERE a.application_number = ?
LIMIT 1;


-- 3. List applications for an applicant
SELECT
    a.id,
    a.application_number,
    c.name AS course_name,
    cl.name AS college_name,
    a.status,
    a.created_at,
    a.updated_at
FROM applications a
LEFT JOIN courses c ON c.id = a.course_id
LEFT JOIN colleges cl ON cl.id = a.college_id
WHERE a.user_id = ?
ORDER BY a.created_at DESC
LIMIT ? OFFSET ?;


-- 4. Filter applications by status
SELECT
    a.id,
    a.application_number,
    a.user_id,
    a.course_id,
    a.college_id,
    a.status,
    a.created_at
FROM applications a
WHERE a.status = ?
ORDER BY a.created_at DESC
LIMIT ? OFFSET ?;


-- 5. Search applications
SELECT
    a.id,
    a.application_number,
    a.user_id,
    a.course_id,
    a.college_id,
    a.status,
    a.created_at
FROM applications a
WHERE a.application_number LIKE ?
ORDER BY a.created_at DESC
LIMIT ?;


-- 6. Applications within date range
SELECT
    a.id,
    a.application_number,
    a.user_id,
    a.status,
    a.created_at
FROM applications a
WHERE a.created_at >= ?
  AND a.created_at < ?
ORDER BY a.created_at DESC;


-- 7. Application status history
SELECT
    h.application_id,
    h.status,
    h.created_at
FROM application_status_history h
WHERE h.application_id = ?
ORDER BY h.created_at ASC;


-- 8. Application document counts
SELECT
    a.id AS application_id,
    a.application_number,
    COUNT(f.id) AS total_files
FROM applications a
LEFT JOIN application_files f
    ON f.application_id = a.id
WHERE a.id = ?
GROUP BY a.id, a.application_number;


-- 9. Application document scan summary
SELECT
    f.scan_status,
    COUNT(*) AS file_count
FROM application_files f
WHERE f.application_id = ?
GROUP BY f.scan_status;


-- 10. Applications requiring review
SELECT
    a.id,
    a.application_number,
    a.user_id,
    a.status,
    a.created_at
FROM applications a
WHERE a.status IN ('submitted', 'under_review')
ORDER BY a.created_at ASC
LIMIT 100;


-- 11. Application status totals
SELECT
    status,
    COUNT(*) AS total
FROM applications
GROUP BY status
ORDER BY total DESC;


-- 12. Recent applications
SELECT
    id,
    application_number,
    user_id,
    status,
    created_at,
    updated_at
FROM applications
ORDER BY created_at DESC
LIMIT 100;


-- 13. Duplicate application numbers
SELECT
    application_number,
    COUNT(*) AS duplicate_count
FROM applications
GROUP BY application_number
HAVING COUNT(*) > 1;


-- 14. Applications without associated documents
SELECT
    a.id,
    a.application_number,
    a.user_id,
    a.status
FROM applications a
LEFT JOIN application_files f
    ON f.application_id = a.id
WHERE f.id IS NULL
ORDER BY a.created_at DESC;


-- 15. Application processing duration
SELECT
    id,
    application_number,
    status,
    created_at,
    updated_at,
    TIMESTAMPDIFF(
        HOUR,
        created_at,
        updated_at
    ) AS processing_hours
FROM applications
WHERE updated_at IS NOT NULL
ORDER BY processing_hours DESC
LIMIT 100;


-- =============================================================================
-- SECURITY NOTES
-- =============================================================================
-- 1. Use prepared statements for every ? parameter.
-- 2. Derive user_id from authenticated server-side identity.
-- 3. Enforce role and ownership checks in application services.
-- 4. Do not expose applicant PII in public responses.
-- 5. Validate LIMIT and OFFSET as non-negative bounded integers.
-- 6. Confirm status values and column names against migrations.
-- 7. These queries do not modify application records.
-- =============================================================================
