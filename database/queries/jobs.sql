-- MEDORBITS GLOBAL | database/queries/jobs.sql
-- PostgreSQL 14+ | Schema: public
-- Canonical jobs table has no job_applications relation in this schema.

-- 1. Publicly published jobs
SELECT j.id, j.public_id, j.title, j.slug, j.employer_id,
       e.company_name, j.employment_type, j.workplace_type,
       j.location_city, j.location_state, j.location_country,
       j.salary_min, j.salary_max, j.currency,
       j.experience_min_years, j.experience_max_years,
       j.published_at, j.application_deadline
FROM public.jobs AS j
JOIN public.employers AS e ON e.id = j.employer_id
WHERE j.status = 'published'
  AND j.application_deadline >= CURRENT_DATE
  AND e.is_active = TRUE
  AND e.verification_status = 'verified'
ORDER BY j.published_at DESC NULLS LAST, j.id DESC
LIMIT LEAST(GREATEST($1::INTEGER, 1), 100);

-- 2. Job by internal ID
SELECT id, public_id, employer_id, title, slug, employment_type,
       workplace_type, location_city, location_state, location_country,
       status, published_at, application_deadline
FROM public.jobs
WHERE id = $1;

-- 3. Job by public UUID
SELECT id, public_id, employer_id, title, slug, employment_type,
       workplace_type, location_city, location_state, location_country,
       status, published_at, application_deadline
FROM public.jobs
WHERE public_id = $1::UUID;

-- 4. Employer job listings
SELECT id, public_id, title, status, published_at, application_deadline, created_at
FROM public.jobs
WHERE employer_id = $1
ORDER BY created_at DESC, id DESC
LIMIT LEAST(GREATEST($2::INTEGER, 1), 100);

-- 5. Job status totals by employer
SELECT employer_id, status, COUNT(*) AS job_count
FROM public.jobs
WHERE employer_id = $1
GROUP BY employer_id, status
ORDER BY status;
