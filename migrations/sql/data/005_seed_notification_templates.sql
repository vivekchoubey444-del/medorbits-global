-- =============================================================================
-- MedOrbits Global
-- File: /migrations/sql/data/005_seed_notification_templates.sql
-- Version: 1.0.0
-- Database: PostgreSQL
--
-- PURPOSE
--   Seed reusable global notification templates.
--
-- DEPENDENCIES
--   009_create_notifications.sql
--
-- TARGET TABLE
--   public.notification_templates
--
-- TEMPLATE CHANNELS
--   in_app, email, sms, push
--
-- POLICY
--   - Template codes are canonical identifiers.
--   - Existing templates are not overwritten.
--   - Variables use {{variable_name}} placeholders.
--   - No credentials, private documents, or sensitive personal data
--     should be included in notification content.
--   - Delivery and retry operations remain the responsibility
--     of the existing global notification infrastructure.
--
-- SCHEMA COMPATIBILITY
--   This script assumes notification_templates contains:
--     id, template_code, name, category, channel,
--     subject_template, body_template, variables,
--     is_active, created_at, updated_at.
--
--   Verify these column names against migration 009 before execution.
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Validate prerequisite table and columns
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    required_column TEXT;
BEGIN
    IF to_regclass('public.notification_templates') IS NULL THEN
        RAISE EXCEPTION
            'Required table public.notification_templates does not exist. Run migration 009 first.';
    END IF;

    FOREACH required_column IN ARRAY ARRAY[
        'id',
        'template_code',
        'name',
        'category',
        'channel',
        'subject_template',
        'body_template',
        'variables',
        'is_active',
        'created_at',
        'updated_at'
    ]
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = 'notification_templates'
              AND column_name = required_column
        ) THEN
            RAISE EXCEPTION
                'Missing required column public.notification_templates.% . Review migration 009.',
                required_column;
        END IF;
    END LOOP;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Seed notification templates
-- ---------------------------------------------------------------------------

INSERT INTO public.notification_templates (
    template_code,
    name,
    category,
    channel,
    subject_template,
    body_template,
    variables,
    is_active,
    created_at,
    updated_at
)
SELECT
    seed.template_code,
    seed.name,
    seed.category,
    seed.channel,
    seed.subject_template,
    seed.body_template,
    seed.variables::JSONB,
    TRUE,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM (
    VALUES

    -- =========================================================
    -- ACCOUNT AND SECURITY
    -- =========================================================

    (
        'account_welcome_in_app',
        'Welcome Notification',
        'account',
        'in_app',
        NULL,
        'Welcome to MedOrbits Global, {{user_name}}. Your account is ready.',
        '["user_name"]'
    ),
    (
        'account_welcome_email',
        'Welcome Email',
        'account',
        'email',
        'Welcome to MedOrbits Global',
        'Hello {{user_name}}, welcome to MedOrbits Global. You can now access your account and explore our education, admission, and career services.',
        '["user_name"]'
    ),
    (
        'security_login_alert_email',
        'New Login Alert',
        'security',
        'email',
        'New login detected',
        'Hello {{user_name}}, a new login was detected on your account. If this was not you, secure your account immediately.',
        '["user_name"]'
    ),
    (
        'security_password_changed_email',
        'Password Changed Alert',
        'security',
        'email',
        'Your password was changed',
        'Hello {{user_name}}, your account password was changed. If you did not make this change, contact support immediately.',
        '["user_name"]'
    ),

    -- =========================================================
    -- ADMISSION APPLICATIONS
    -- =========================================================

    (
        'application_submitted_in_app',
        'Application Submitted',
        'application',
        'in_app',
        NULL,
        'Your application {{application_number}} has been submitted successfully.',
        '["application_number"]'
    ),
    (
        'application_submitted_email',
        'Application Submission Confirmation',
        'application',
        'email',
        'Application submitted successfully',
        'Hello {{user_name}}, your application {{application_number}} has been submitted successfully. You can track its progress from your MedOrbits account.',
        '["user_name","application_number"]'
    ),
    (
        'application_under_review_in_app',
        'Application Under Review',
        'application',
        'in_app',
        NULL,
        'Your application {{application_number}} is now under review.',
        '["application_number"]'
    ),
    (
        'application_documents_pending_email',
        'Documents Required',
        'application',
        'email',
        'Additional documents required',
        'Hello {{user_name}}, additional documents are required for application {{application_number}}. Please sign in to your account to review the document requirements.',
        '["user_name","application_number"]'
    ),
    (
        'application_approved_email',
        'Application Approved',
        'application',
        'email',
        'Your application has been approved',
        'Congratulations {{user_name}}, your application {{application_number}} has been approved. Please review the next steps in your account.',
        '["user_name","application_number"]'
    ),
    (
        'application_rejected_email',
        'Application Status Update',
        'application',
        'email',
        'Application status update',
        'Hello {{user_name}}, the status of application {{application_number}} has been updated. Please sign in to review the official information and any available next steps.',
        '["user_name","application_number"]'
    ),

    -- =========================================================
    -- DOCUMENT MANAGEMENT
    -- =========================================================

    (
        'document_uploaded_in_app',
        'Document Uploaded',
        'document',
        'in_app',
        NULL,
        'Your document {{document_name}} has been uploaded successfully.',
        '["document_name"]'
    ),
    (
        'document_verified_in_app',
        'Document Verified',
        'document',
        'in_app',
        NULL,
        'Your document {{document_name}} has been verified.',
        '["document_name"]'
    ),
    (
        'document_rejected_email',
        'Document Review Update',
        'document',
        'email',
        'Document requires attention',
        'Hello {{user_name}}, your document {{document_name}} requires attention. Sign in to your account to review the verification status and instructions.',
        '["user_name","document_name"]'
    ),

    -- =========================================================
    -- PAYMENTS
    -- =========================================================

    (
        'payment_success_in_app',
        'Payment Successful',
        'payment',
        'in_app',
        NULL,
        'Your payment of {{amount}} {{currency}} was successful. Reference: {{payment_reference}}.',
        '["amount","currency","payment_reference"]'
    ),
    (
        'payment_success_email',
        'Payment Confirmation',
        'payment',
        'email',
        'Payment received successfully',
        'Hello {{user_name}}, we have received your payment of {{amount}} {{currency}}. Your payment reference is {{payment_reference}}.',
        '["user_name","amount","currency","payment_reference"]'
    ),
    (
        'payment_failed_email',
        'Payment Failed',
        'payment',
        'email',
        'Payment could not be completed',
        'Hello {{user_name}}, your payment could not be completed. Please sign in to your account to check the payment status and available options.',
        '["user_name"]'
    ),
    (
        'payment_refund_in_app',
        'Refund Update',
        'payment',
        'in_app',
        NULL,
        'A refund of {{amount}} {{currency}} has been processed for reference {{payment_reference}}.',
        '["amount","currency","payment_reference"]'
    ),

    -- =========================================================
    -- SUBSCRIPTIONS
    -- =========================================================

    (
        'subscription_activated_email',
        'Subscription Activated',
        'subscription',
        'email',
        'Your subscription is active',
        'Hello {{user_name}}, your {{plan_name}} subscription is now active.',
        '["user_name","plan_name"]'
    ),
    (
        'subscription_expiring_email',
        'Subscription Expiry Reminder',
        'subscription',
        'email',
        'Your subscription is expiring soon',
        'Hello {{user_name}}, your {{plan_name}} subscription is scheduled to expire on {{expiry_date}}. Review your renewal options in your account.',
        '["user_name","plan_name","expiry_date"]'
    ),
    (
        'subscription_expired_in_app',
        'Subscription Expired',
        'subscription',
        'in_app',
        NULL,
        'Your {{plan_name}} subscription has expired. Review available plans to continue your services.',
        '["plan_name"]'
    ),

    -- =========================================================
    -- RECRUITMENT AND CAREERS
    -- =========================================================

    (
        'job_application_received_in_app',
        'Job Application Received',
        'job',
        'in_app',
        NULL,
        'Your application for {{job_title}} has been received.',
        '["job_title"]'
    ),
    (
        'job_application_status_email',
        'Job Application Update',
        'job',
        'email',
        'Update on your job application',
        'Hello {{user_name}}, there is an update regarding your application for {{job_title}} at {{employer_name}}. Sign in to review the details.',
        '["user_name","job_title","employer_name"]'
    ),
    (
        'job_listing_approved_in_app',
        'Job Listing Approved',
        'job',
        'in_app',
        NULL,
        'Your job listing {{job_title}} has been approved for publication.',
        '["job_title"]'
    ),

    -- =========================================================
    -- SUPPORT
    -- =========================================================

    (
        'support_ticket_created_email',
        'Support Request Received',
        'support',
        'email',
        'Your support request has been received',
        'Hello {{user_name}}, your support request {{ticket_reference}} has been created successfully. Our team will review it.',
        '["user_name","ticket_reference"]'
    ),
    (
        'support_ticket_resolved_in_app',
        'Support Request Resolved',
        'support',
        'in_app',
        NULL,
        'Your support request {{ticket_reference}} has been marked as resolved.',
        '["ticket_reference"]'
    )

) AS seed(
    template_code,
    name,
    category,
    channel,
    subject_template,
    body_template,
    variables
)
WHERE NOT EXISTS (
    SELECT 1
    FROM public.notification_templates existing
    WHERE existing.template_code = seed.template_code
);

-- ---------------------------------------------------------------------------
-- 3. Verify seeded templates
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    expected_count INTEGER;
    actual_count INTEGER;
    missing_templates TEXT;
BEGIN
    WITH expected(template_code) AS (
        SELECT unnest(ARRAY[
            'account_welcome_in_app',
            'account_welcome_email',
            'security_login_alert_email',
            'security_password_changed_email',
            'application_submitted_in_app',
            'application_submitted_email',
            'application_under_review_in_app',
            'application_documents_pending_email',
            'application_approved_email',
            'application_rejected_email',
            'document_uploaded_in_app',
            'document_verified_in_app',
            'document_rejected_email',
            'payment_success_in_app',
            'payment_success_email',
            'payment_failed_email',
            'payment_refund_in_app',
            'subscription_activated_email',
            'subscription_expiring_email',
            'subscription_expired_in_app',
            'job_application_received_in_app',
            'job_application_status_email',
            'job_listing_approved_in_app',
            'support_ticket_created_email',
            'support_ticket_resolved_in_app'
        ]::TEXT[])
    )
    SELECT
        COUNT(*),
        (
            SELECT string_agg(e.template_code, ', ' ORDER BY e.template_code)
            FROM expected e
            WHERE NOT EXISTS (
                SELECT 1
                FROM public.notification_templates t
                WHERE t.template_code = e.template_code
            )
        )
    INTO expected_count, missing_templates
    FROM expected;

    SELECT COUNT(*)
    INTO actual_count
    FROM public.notification_templates
    WHERE template_code IN (
        'account_welcome_in_app',
        'account_welcome_email',
        'security_login_alert_email',
        'security_password_changed_email',
        'application_submitted_in_app',
        'application_submitted_email',
        'application_under_review_in_app',
        'application_documents_pending_email',
        'application_approved_email',
        'application_rejected_email',
        'document_uploaded_in_app',
        'document_verified_in_app',
        'document_rejected_email',
        'payment_success_in_app',
        'payment_success_email',
        'payment_failed_email',
        'payment_refund_in_app',
        'subscription_activated_email',
        'subscription_expiring_email',
        'subscription_expired_in_app',
        'job_application_received_in_app',
        'job_application_status_email',
        'job_listing_approved_in_app',
        'support_ticket_created_email',
        'support_ticket_resolved_in_app'
    );

    IF actual_count <> expected_count OR missing_templates IS NOT NULL THEN
        RAISE EXCEPTION
            'Notification template verification failed. Expected %, found %. Missing: %',
            expected_count,
            actual_count,
            COALESCE(missing_templates, 'none');
    END IF;
END;
$$;

COMMIT;

-- ---------------------------------------------------------------------------
-- 4. Display seeded templates
-- ---------------------------------------------------------------------------

SELECT
    id,
    template_code,
    name,
    category,
    channel,
    subject_template,
    is_active,
    created_at,
    updated_at
FROM public.notification_templates
WHERE template_code IN (
    'account_welcome_in_app',
    'account_welcome_email',
    'security_login_alert_email',
    'security_password_changed_email',
    'application_submitted_in_app',
    'application_submitted_email',
    'application_under_review_in_app',
    'application_documents_pending_email',
    'application_approved_email',
    'application_rejected_email',
    'document_uploaded_in_app',
    'document_verified_in_app',
    'document_rejected_email',
    'payment_success_in_app',
    'payment_success_email',
    'payment_failed_email',
    'payment_refund_in_app',
    'subscription_activated_email',
    'subscription_expiring_email',
    'subscription_expired_in_app',
    'job_application_received_in_app',
    'job_application_status_email',
    'job_listing_approved_in_app',
    'support_ticket_created_email',
    'support_ticket_resolved_in_app'
)
ORDER BY category, template_code;
