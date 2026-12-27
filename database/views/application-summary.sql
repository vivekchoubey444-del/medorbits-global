-- =============================================================================
-- MEDORBITS GLOBAL
-- File: database/views/application-summary.sql
-- Version: 2.1.0
-- Database: PostgreSQL 14+
-- Schema: public
-- Access: RESTRICTED REPORTING
--
-- Canonical source: consolidated PostgreSQL medorbits-schema.sql
-- Internal identifiers are BIGINT. Public identifiers are UUID.
--
-- Dependencies:
--   public.applications
--   public.users
--   public.courses
--   public.colleges
--   public.universities
--   public.documents
--
-- This schema does not define application_files or application_status_history.
-- =============================================================================

BEGIN;

CREATE OR REPLACE VIEW public.application_summary AS
SELECT
    a.id AS application_id,
    a.public_id AS application_public_id,
    a.application_number,
    a.user_id AS applicant_id,
    a.applicant_name,
    a.applicant_email,
    a.applicant_phone,
    u.name AS account_name,
    u.email AS account_email,
    u.phone AS account_phone,
    u.status AS applicant_account_status,

    a.course_id,
    c.name AS course_name,
    c.code AS course_code,
    c.category AS course_category,
    a.college_id,
    cl.name AS college_name,
    cl.city AS college_city,
    cl.state AS college_state,
    cl.university_id,
    un.name AS university_name,

    a.status AS application_status,
    CASE a.status
        WHEN 'draft' THEN 'Draft'
        WHEN 'submitted' THEN 'Submitted'
        WHEN 'under_review' THEN 'Under review'
        WHEN 'approved' THEN 'Approved'
        WHEN 'rejected' THEN 'Rejected'
        WHEN 'withdrawn' THEN 'Withdrawn'
        ELSE 'Unknown'
    END AS status_label,

    a.submitted_at,
    a.reviewed_at,
    a.reviewed_by AS reviewer_id,
    reviewer.name AS reviewer_name,
    a.created_at,
    a.updated_at,

    COALESCE(d.document_count, 0)::BIGINT AS document_count,
    COALESCE(d.uploaded_document_count, 0)::BIGINT AS uploaded_document_count,
    COALESCE(d.pending_review_count, 0)::BIGINT AS pending_review_count,
    COALESCE(d.verified_document_count, 0)::BIGINT AS verified_document_count,
    COALESCE(d.rejected_document_count, 0)::BIGINT AS rejected_document_count

FROM public.applications AS a
LEFT JOIN public.users AS u
       ON u.id = a.user_id
LEFT JOIN public.courses AS c
       ON c.id = a.course_id
LEFT JOIN public.colleges AS cl
       ON cl.id = a.college_id
LEFT JOIN public.universities AS un
       ON un.id = cl.university_id
LEFT JOIN public.users AS reviewer
       ON reviewer.id = a.reviewed_by
LEFT JOIN (
    SELECT
        application_id,
        COUNT(*) AS document_count,
        COUNT(*) FILTER (WHERE status = 'uploaded') AS uploaded_document_count,
        COUNT(*) FILTER (WHERE status = 'pending_review') AS pending_review_count,
        COUNT(*) FILTER (WHERE status = 'verified') AS verified_document_count,
        COUNT(*) FILTER (WHERE status = 'rejected') AS rejected_document_count
    FROM public.documents
    WHERE application_id IS NOT NULL
      AND status <> 'deleted'
    GROUP BY application_id
) AS d
       ON d.application_id = a.id;

COMMENT ON VIEW public.application_summary IS
'Restricted application reporting view. Contains applicant contact information; grant access only to authorized service roles.';

COMMIT;
