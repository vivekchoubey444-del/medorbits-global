-- =============================================================================
-- MEDORBITS GLOBAL
-- File: database/views/job-summary.sql
-- Version: 2.1.0
-- Database: PostgreSQL 14+
-- Schema: public
-- Access: LISTING REPORTING
--
-- Dependencies:
--   public.jobs
--   public.employers
--
-- IMPORTANT:
--   The selected canonical schema does not define job_applications.
--   No application counts or recruitment statistics are fabricated here.
-- =============================================================================

BEGIN;

CREATE OR REPLACE VIEW public.job_summary AS
SELECT
    j.id AS job_id,
    j.public_id AS job_public_id,
    j.employer_id,
    e.public_id AS employer_public_id,
    e.company_name,
    e.verification_status AS employer_verification_status,
    e.is_active AS employer_is_active,

    j.title AS job_title,
    j.slug AS job_slug,
    j.description,
    j.employment_type,
    j.workplace_type,
    j.location_city,
    j.location_state,
    j.location_country,
    j.salary_min,
    j.salary_max,
    j.currency,
    j.experience_min_years,
    j.experience_max_years,

    j.status AS job_status,
    j.application_deadline,
    j.published_at,
    j.created_at,
    j.updated_at,

    CASE
        WHEN j.status <> 'published' THEN 'unavailable'
        WHEN j.application_deadline IS NOT NULL
             AND j.application_deadline < CURRENT_DATE THEN 'closed'
        ELSE 'open'
    END AS listing_availability

FROM public.jobs AS j
JOIN public.employers AS e
  ON e.id = j.employer_id;

COMMENT ON VIEW public.job_summary IS
'Job listing summary. Employer and publication visibility must be authorized by the application service.';

COMMIT;
