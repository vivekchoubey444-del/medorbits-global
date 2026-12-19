-- =============================================================================
-- MEDORBITS GLOBAL
-- File: database/queries/admissions.sql
-- Version: 1.0.0
-- Database: MySQL 8.0+
-- Purpose: Admissions reporting and operational queries
--
-- READ-ONLY: SELECT statements only.
-- IMPORTANT: Verify table and column names against actual migrations.
-- Do not expose applicant PII through public endpoints.
-- =============================================================================

USE medorbits_dev;

-- 1. Recent admissions
SELECT
    a.id,
    a.application_number,
    u.id AS applicant_id,
    u.email AS applicant_email,
    c.name AS course_name,
    cl.name AS college_name,
    a.status,
    a.created_at,
    a.updated_at
FROM applications a
JOIN users u ON u.id = a.user_id
LEFT JOIN courses c ON c.id = a.course_id
LEFT JOIN colleges cl ON cl.id = a.college_id
ORDER BY a.created_at DESC
LIMIT 100;


-- 2. Application status summary
SELECT
    status,
    COUNT(*) AS application_count
FROM applications
GROUP BY status
ORDER BY application_count DESC;


-- 3. Applications by course
SELECT
    c.public_id AS course_id,
    c.name AS course_name,
    COUNT(a.id) AS application_count
FROM courses c
LEFT JOIN applications a ON a.course_id = c.id
GROUP BY c.id, c.public_id, c.name
ORDER BY application_count DESC;


-- 4. Applications by college
SELECT
    cl.public_id AS college_id,
    cl.name AS college_name,
    COUNT(a.id) AS application_count
FROM colleges cl
LEFT JOIN applications a ON a.college_id = cl.id
GROUP BY cl.id, cl.public_id, cl.name
ORDER BY application_count DESC;


-- 5. Applications received by date
SELECT
    DATE(created_at) AS application_date,
    COUNT(*) AS application_count
FROM applications
GROUP BY DATE(created_at)
ORDER BY application_date DESC
LIMIT 90;


-- 6. Applicant application history
-- Replace the email parameter with a verified applicant identifier.
SELECT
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
ORDER BY a.created_at DESC;


-- 7. Application status history
SELECT
    h.application_id,
    h.status,
    h.created_at
FROM application_status_history h
WHERE h.application_id = ?
ORDER BY h.created_at ASC;


-- 8. Applications awaiting review
SELECT
    a.id,
    a.application_number,
    a.user_id,
    a.course_id,
    a.college_id,
    a.status,
    a.created_at
FROM applications a
WHERE a.status IN ('submitted', 'under_review')
ORDER BY a.created_at ASC
LIMIT 100;


-- 9. Duplicate application numbers
SELECT
    application_number,
    COUNT(*) AS duplicate_count
FROM applications
GROUP BY application_number
HAVING COUNT(*) > 1;


-- 10. Applications missing course or college association
SELECT
    id,
    application_number,
    user_id,
    course_id,
    college_id,
    status
FROM applications
WHERE course_id IS NULL
   OR college_id IS NULL
ORDER BY created_at DESC;


-- 11. Monthly admissions trend
SELECT
    DATE_FORMAT(created_at, '%Y-%m') AS admission_month,
    COUNT(*) AS application_count
FROM applications
GROUP BY DATE_FORMAT(created_at, '%Y-%m')
ORDER BY admission_month DESC;


-- 12. Application processing duration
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
-- END
-- =============================================================================
