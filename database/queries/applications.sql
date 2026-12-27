-- MEDORBITS GLOBAL | database/queries/applications.sql
-- PostgreSQL 14+ | Schema: public | BIGINT internal IDs, UUID public IDs
-- The canonical schema has no application_files or application_status_history.

-- 1. Application by internal ID
SELECT id, public_id, application_number, user_id, course_id, college_id,
       applicant_name, applicant_email, applicant_phone, status,
       submitted_at, reviewed_at, reviewed_by, created_at, updated_at
FROM public.applications
WHERE id = $1;

-- 2. Application by public UUID
SELECT id, public_id, application_number, user_id, status, created_at
FROM public.applications
WHERE public_id = $1::UUID;

-- 3. Application by application number
SELECT id, public_id, application_number, user_id, course_id, college_id,
       status, submitted_at, reviewed_at, created_at
FROM public.applications
WHERE application_number = $1;

-- 4. Applicant application history
SELECT id, public_id, application_number, course_id, college_id, status,
       submitted_at, reviewed_at, created_at, updated_at
FROM public.applications
WHERE user_id = $1
ORDER BY created_at DESC, id DESC
LIMIT LEAST(GREATEST($2::INTEGER, 1), 100);

-- 5. Workflow queue
SELECT id, application_number, user_id, status, submitted_at, created_at
FROM public.applications
WHERE status = $1
ORDER BY submitted_at ASC NULLS LAST, created_at ASC, id ASC
LIMIT LEAST(GREATEST($2::INTEGER, 1), 100);

-- 6. Application counts by status
SELECT status, COUNT(*) AS application_count
FROM public.applications
GROUP BY status
ORDER BY status;

-- 7. Document counts by application and status
SELECT application_id, status, COUNT(*) AS document_count
FROM public.documents
WHERE application_id IS NOT NULL AND status <> 'deleted'
GROUP BY application_id, status
ORDER BY application_id, status;

-- 8. Applications reviewed by a staff member
SELECT id, application_number, user_id, status, submitted_at, reviewed_at
FROM public.applications
WHERE reviewed_by = $1
ORDER BY reviewed_at DESC NULLS LAST, id DESC
LIMIT LEAST(GREATEST($2::INTEGER, 1), 100);
