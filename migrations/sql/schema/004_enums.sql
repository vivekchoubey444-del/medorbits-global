-- =============================================================================
-- MedOrbits Global
-- File: /migrations/sql/schema/004_enums.sql
-- Version: 1.0.0
-- Database: PostgreSQL
--
-- PURPOSE
--   Define reusable PostgreSQL ENUM types for controlled application values.
--
-- DEPENDENCIES
--   PostgreSQL 12+
--
-- IMPORTANT
--   1. This is a reusable schema reference script.
--   2. Existing migrations 001-020 remain authoritative.
--   3. Existing VARCHAR/TEXT columns and CHECK constraints are not converted.
--   4. Use these ENUMs only in future reviewed migrations.
--   5. ENUM values should not be removed or renamed casually.
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Validate PostgreSQL environment
-- ---------------------------------------------------------------------------

DO $$
BEGIN
    IF current_setting('server_version_num')::INTEGER < 120000 THEN
        RAISE EXCEPTION
            'PostgreSQL 12 or later is required.';
    END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. User account status
-- ---------------------------------------------------------------------------

DO $$
BEGIN
    CREATE TYPE public.user_status AS ENUM (
        'active',
        'pending',
        'suspended',
        'blocked',
        'inactive'
    );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END;
$$;

COMMENT ON TYPE public.user_status IS
    'Standard MedOrbits Global user account lifecycle statuses.';

-- ---------------------------------------------------------------------------
-- 3. Application workflow status
-- ---------------------------------------------------------------------------

DO $$
BEGIN
    CREATE TYPE public.application_status AS ENUM (
        'draft',
        'submitted',
        'under_review',
        'documents_pending',
        'shortlisted',
        'approved',
        'rejected',
        'waitlisted',
        'cancelled',
        'withdrawn'
    );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END;
$$;

COMMENT ON TYPE public.application_status IS
    'Standard admission application workflow statuses.';

-- ---------------------------------------------------------------------------
-- 4. Application note visibility
-- ---------------------------------------------------------------------------

DO $$
BEGIN
    CREATE TYPE public.application_note_visibility AS ENUM (
        'internal',
        'applicant',
        'restricted'
    );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END;
$$;

COMMENT ON TYPE public.application_note_visibility IS
    'Visibility classification for application notes.';

-- ---------------------------------------------------------------------------
-- 5. Notification delivery channel
-- ---------------------------------------------------------------------------

DO $$
BEGIN
    CREATE TYPE public.notification_channel AS ENUM (
        'in_app',
        'email',
        'sms',
        'push'
    );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END;
$$;

COMMENT ON TYPE public.notification_channel IS
    'Supported global notification delivery channels.';

-- ---------------------------------------------------------------------------
-- 6. Payment provider
-- ---------------------------------------------------------------------------

DO $$
BEGIN
    CREATE TYPE public.payment_provider AS ENUM (
        'manual',
        'razorpay',
        'stripe',
        'cashfree',
        'payu',
        'other'
    );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END;
$$;

COMMENT ON TYPE public.payment_provider IS
    'Supported payment gateway and payment processing provider identifiers.';

-- ---------------------------------------------------------------------------
-- 7. Payment type
-- ---------------------------------------------------------------------------

DO $$
BEGIN
    CREATE TYPE public.payment_type AS ENUM (
        'application_fee',
        'subscription',
        'job_listing',
        'service_fee',
        'counselling_fee',
        'document_service',
        'other'
    );
EXCEPTION
    WHEN duplicate_object THEN NULL;
END;
$$;

COMMENT ON TYPE public.payment_type IS
    'Supported MedOrbits Global payment purpose classifications.';

-- ---------------------------------------------------------------------------
-- 8. Verify registered ENUM types
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    enum_name TEXT;
    required_enums TEXT[] := ARRAY[
        'user_status',
        'application_status',
        'application_note_visibility',
        'notification_channel',
        'payment_provider',
        'payment_type'
    ];
BEGIN
    FOREACH enum_name IN ARRAY required_enums
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_type t
            JOIN pg_namespace n
                ON n.oid = t.typnamespace
            WHERE t.typname = enum_name
              AND n.nspname = 'public'
              AND t.typtype = 'e'
        ) THEN
            RAISE EXCEPTION
                'Required ENUM public.% was not created.',
                enum_name;
        END IF;
    END LOOP;
END;
$$;

COMMIT;

-- ---------------------------------------------------------------------------
-- 9. Display registered ENUM types and values
-- ---------------------------------------------------------------------------

SELECT
    n.nspname AS schema_name,
    t.typname AS enum_name,
    STRING_AGG(
        e.enumlabel,
        ', ' ORDER BY e.enumsortorder
    ) AS enum_values
FROM pg_type t
JOIN pg_namespace n
    ON n.oid = t.typnamespace
JOIN pg_enum e
    ON e.enumtypid = t.oid
WHERE n.nspname = 'public'
  AND t.typname IN (
      'user_status',
      'application_status',
      'application_note_visibility',
      'notification_channel',
      'payment_provider',
      'payment_type'
  )
GROUP BY
    n.nspname,
    t.typname
ORDER BY
    t.typname;
