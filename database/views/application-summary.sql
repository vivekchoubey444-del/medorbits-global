-- =============================================================================
-- MEDORBITS GLOBAL
-- File: /database/views/application-summary.sql
-- Version: 1.0.0
--
-- Purpose:
--   Provide a consolidated application summary for dashboards and reporting.
--
-- Compatibility:
--   MySQL 8.0+
--
-- Security:
--   - Does not expose document storage paths.
--   - Does not expose identity document numbers.
--   - Does not expose payment credentials.
--   - Apply authorization at the API/service layer.
--
-- IMPORTANT:
--   Proposed schema contract. Reconcile table and column names with migrations.
-- =============================================================================

CREATE OR REPLACE VIEW application_summary AS

SELECT
    a.id AS application_id,
    a.application_number,

    -- Applicant
    a.user_id,
    u.full_name AS applicant_name,
    u.email AS applicant_email,
    u.phone AS applicant_phone,

    -- Course
    a.course_id,
    c.name AS course_name,
    c.code AS course_code,
    c.category AS course_category,

    -- Institution
    a.college_id,
    cl.name AS college_name,
    cl.city AS college_city,
    cl.state AS college_state,

    -- Application workflow
    a.status AS application_status,
    a.priority AS application_priority,
    a.submitted_at,
    a.reviewed_at,
    a.created_at AS application_created_at,
    a.updated_at AS application_updated_at,

    -- Assigned staff
    a.assigned_to AS assigned_staff_id,
    staff.full_name AS assigned_staff_name,

    -- Document counts
    COALESCE(doc.document_count, 0) AS document_count,
    COALESCE(doc.pending_document_count, 0)
        AS pending_document_count,
    COALESCE(doc.verified_document_count, 0)
        AS verified_document_count,
    COALESCE(doc.rejected_document_count, 0)
        AS rejected_document_count,

    -- Payment summary
    COALESCE(pay.payment_count, 0) AS payment_count,
    COALESCE(pay.successful_payment_count, 0)
        AS successful_payment_count,
    COALESCE(pay.failed_payment_count, 0)
        AS failed_payment_count,
    COALESCE(pay.total_paid_minor, 0)
        AS total_paid_minor,
    COALESCE(pay.total_refunded_minor, 0)
        AS total_refunded_minor,

    -- Net amount in the database's declared minor currency unit
    (
        COALESCE(pay.total_paid_minor, 0)
        - COALESCE(pay.total_refunded_minor, 0)
    ) AS net_paid_minor

FROM applications AS a

LEFT JOIN users AS u
    ON u.id = a.user_id

LEFT JOIN courses AS c
    ON c.id = a.course_id

LEFT JOIN colleges AS cl
    ON cl.id = a.college_id

LEFT JOIN users AS staff
    ON staff.id = a.assigned_to

-- Aggregate documents separately to prevent duplicate application rows.
LEFT JOIN (
    SELECT
        d.application_id,

        COUNT(*) AS document_count,

        SUM(
            CASE
                WHEN d.verification_status = 'pending' THEN 1
                ELSE 0
            END
        ) AS pending_document_count,

        SUM(
            CASE
                WHEN d.verification_status = 'verified' THEN 1
                ELSE 0
            END
        ) AS verified_document_count,

        SUM(
            CASE
                WHEN d.verification_status = 'rejected' THEN 1
                ELSE 0
            END
        ) AS rejected_document_count

    FROM documents AS d
    GROUP BY d.application_id
) AS doc
    ON doc.application_id = a.id

-- Aggregate payments separately to prevent duplicate application rows.
LEFT JOIN (
    SELECT
        p.application_id,

        COUNT(*) AS payment_count,

        SUM(
            CASE
                WHEN p.status = 'paid' THEN 1
                ELSE 0
            END
        ) AS successful_payment_count,

        SUM(
            CASE
                WHEN p.status = 'failed' THEN 1
                ELSE 0
            END
        ) AS failed_payment_count,

        SUM(
            CASE
                WHEN p.status = 'paid' THEN p.amount
                ELSE 0
            END
        ) AS total_paid_minor,

        SUM(
            CASE
                WHEN p.status = 'refunded' THEN p.refund_amount
                ELSE 0
            END
        ) AS total_refunded_minor

    FROM payments AS p
    WHERE p.application_id IS NOT NULL
    GROUP BY p.application_id
) AS pay
    ON pay.application_id = a.id;

-- =============================================================================
-- END OF VIEW
-- =============================================================================
