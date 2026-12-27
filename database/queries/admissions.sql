-- MEDORBITS GLOBAL | database/queries/admissions.sql
-- PostgreSQL 14+ | Schema: public
-- Status values follow applications_status_check in the canonical schema.

-- 1. Approved applications
SELECT a.id, a.public_id, a.application_number, a.user_id, a.course_id,
       a.college_id, a.status, a.reviewed_at, a.created_at
FROM public.applications AS a
WHERE a.status = 'approved'
ORDER BY a.reviewed_at DESC NULLS LAST, a.id DESC
LIMIT LEAST(GREATEST($1::INTEGER, 1), 100);

-- 2. Admission workflow counts by status
SELECT status, COUNT(*) AS application_count
FROM public.applications
GROUP BY status
ORDER BY status;

-- 3. Institution-level application counts
SELECT cl.id AS college_id, cl.name AS college_name,
       COUNT(a.id) AS application_count,
       COUNT(a.id) FILTER (WHERE a.status = 'approved') AS approved_count,
       COUNT(a.id) FILTER (WHERE a.status = 'rejected') AS rejected_count
FROM public.colleges AS cl
LEFT JOIN public.applications AS a ON a.college_id = cl.id
GROUP BY cl.id, cl.name
ORDER BY application_count DESC, cl.name;

-- 4. Course-level application counts
SELECT c.id AS course_id, c.name AS course_name,
       COUNT(a.id) AS application_count
FROM public.courses AS c
LEFT JOIN public.applications AS a ON a.course_id = c.id
GROUP BY c.id, c.name
ORDER BY application_count DESC, c.name;

-- 5. Pending review queue
SELECT id, application_number, user_id, course_id, college_id,
       submitted_at, status
FROM public.applications
WHERE status IN ('submitted', 'under_review')
ORDER BY submitted_at ASC NULLS LAST, created_at ASC, id ASC
LIMIT LEAST(GREATEST($1::INTEGER, 1), 100);
