-- =============================================================================
-- MEDORBITS GLOBAL
-- File: database/queries/jobs.sql
-- Version: 1.0.0
-- Database: MySQL 8.0+
-- Purpose: Job listings, recruitment and job application queries
-- Access: Read-only
-- =============================================================================

USE medorbits_dev;

-- 1. Recent job listings
SELECT
    id,
    public_id,
    title,
    slug,
    employer_id,
    location,
    employment_type,
    status,
    created_at
FROM jobs
ORDER BY created_at DESC
LIMIT 100;


-- 2. Get job by public ID
SELECT
    *
FROM jobs
WHERE public_id = ?
LIMIT 1;


-- 3. Search jobs by title
SELECT
    id,
    public_id,
    title,
    location,
    employment_type,
    status
FROM jobs
WHERE title LIKE ?
  AND status = 'published'
ORDER BY created_at DESC
LIMIT 100;


-- 4. Filter published jobs by location
SELECT
    id,
    public_id,
    title,
    location,
    employment_type,
    created_at
FROM jobs
WHERE location LIKE ?
  AND status = 'published'
ORDER BY created_at DESC
LIMIT 100;


-- 5. Filter jobs by employment type
SELECT
    id,
    public_id,
    title,
    location,
    employment_type,
    created_at
FROM jobs
WHERE employment_type = ?
  AND status = 'published'
ORDER BY created_at DESC
LIMIT 100;


-- 6. Jobs posted by an employer
SELECT
    id,
    public_id,
    title,
    location,
    employment_type,
    status,
    created_at
FROM jobs
WHERE employer_id = ?
ORDER BY created_at DESC
LIMIT 100;


-- 7. Job status summary
SELECT
    status,
    COUNT(*) AS job_count
FROM jobs
GROUP BY status
ORDER BY job_count DESC;


-- 8. Published job count by employment type
SELECT
    employment_type,
    COUNT(*) AS job_count
FROM jobs
WHERE status = 'published'
GROUP BY employment_type
ORDER BY job_count DESC;


-- 9. Recently published jobs
SELECT
    id,
    public_id,
    title,
    location,
    employment_type,
    published_at
FROM jobs
WHERE status = 'published'
ORDER BY published_at DESC
LIMIT 100;


-- 10. Job applications by job
-- Requires a job_applications table and matching foreign keys.
SELECT
    j.id AS job_id,
    j.title,
    COUNT(ja.id) AS application_count
FROM jobs j
LEFT JOIN job_applications ja ON ja.job_id = j.id
GROUP BY j.id, j.title
ORDER BY application_count DESC;


-- 11. Applications submitted for a specific job
SELECT
    ja.id,
    ja.job_id,
    ja.applicant_id,
    ja.status,
    ja.created_at
FROM job_applications ja
WHERE ja.job_id = ?
ORDER BY ja.created_at DESC
LIMIT 100;


-- 12. Applicant's job application history
SELECT
    ja.id,
    ja.job_id,
    j.title AS job_title,
    ja.status,
    ja.created_at
FROM job_applications ja
JOIN jobs j ON j.id = ja.job_id
WHERE ja.applicant_id = ?
ORDER BY ja.created_at DESC
LIMIT 100;


-- 13. Job application status summary
SELECT
    status,
    COUNT(*) AS application_count
FROM job_applications
GROUP BY status
ORDER BY application_count DESC;


-- 14. Jobs with no applications
SELECT
    j.id,
    j.public_id,
    j.title,
    j.status,
    j.created_at
FROM jobs j
LEFT JOIN job_applications ja ON ja.job_id = j.id
WHERE ja.id IS NULL
ORDER BY j.created_at DESC;


-- 15. Duplicate job public IDs
SELECT
    public_id,
    COUNT(*) AS duplicate_count
FROM jobs
GROUP BY public_id
HAVING COUNT(*) > 1;


-- =============================================================================
-- SECURITY AND SCHEMA NOTES
-- =============================================================================
-- 1. Use prepared statements for every ? parameter.
-- 2. Verify employer ownership before returning employer-specific records.
-- 3. Restrict applicant data to authorized recruiters and administrators.
-- 4. Validate pagination values in the application service.
-- 5. Confirm jobs and job_applications columns against actual migrations.
-- 6. The job_applications relationship is an assumed schema contract.
-- 7. Do not deploy queries 10-15 until that relationship is implemented.
-- =============================================================================
