-- =============================================================================
-- MEDORBITS GLOBAL
-- File: /migrations/rollback/000006_005_create_applications.down.sql
-- Version: 1.0.0
--
-- ORIGINAL MIGRATION
--   /migrations/005_create_applications.sql
--
-- DATABASE VERSION
--   000006
--
-- DATABASE
--   PostgreSQL
--
-- PURPOSE
--   Roll back application management schema.
--
-- REMOVES
--   - public.application_status_history
--   - public.applications
--   - Application indexes
--   - Application triggers
--   - Application-related trigger functions
--
-- SAFETY
--   - No CASCADE.
--   - Dependent objects must be rolled back first.
--   - Application records and history are permanently deleted.
--
-- RUNNER COMPATIBILITY
--   This file intentionally contains no BEGIN / COMMIT.
--   The rollback.js runner owns the transaction.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Validate expected objects
-- ---------------------------------------------------------------------------

DO $$
BEGIN
    IF to_regclass('public.applications') IS NULL THEN
        RAISE NOTICE
            'public.applications does not exist.';
    END IF;

    IF to_regclass('public.application_status_history') IS NULL THEN
        RAISE NOTICE
            'public.application_status_history does not exist.';
    END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Remove application-related triggers
-- ---------------------------------------------------------------------------

DROP TRIGGER IF EXISTS
    trg_applications_updated_at
ON public.applications;

DROP TRIGGER IF EXISTS
    trg_application_status_history
ON public.applications;

-- ---------------------------------------------------------------------------
-- 3. Remove status history table
-- ---------------------------------------------------------------------------

DROP TABLE IF EXISTS
    public.application_status_history;

-- ---------------------------------------------------------------------------
-- 4. Remove applications table
--
-- No CASCADE is used. PostgreSQL will reject this operation if another
-- migration still references applications.
-- ---------------------------------------------------------------------------

DROP TABLE IF EXISTS
    public.applications;

-- ---------------------------------------------------------------------------
-- 5. Remove migration-specific trigger functions
--
-- set_users_updated_at() is not removed here because it belongs to
-- migration 001_create_users.sql.
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS
    public.set_applications_updated_at();

DROP FUNCTION IF EXISTS
    public.record_application_status_history();

-- ---------------------------------------------------------------------------
-- 6. Verify rollback
-- ---------------------------------------------------------------------------

DO $$
BEGIN
    IF to_regclass('public.applications') IS NOT NULL THEN
        RAISE EXCEPTION
            'Rollback failed: public.applications still exists.';
    END IF;

    IF to_regclass('public.application_status_history') IS NOT NULL THEN
        RAISE EXCEPTION
            'Rollback failed: public.application_status_history still exists.';
    END IF;

    IF to_regprocedure(
        'public.set_applications_updated_at()'
    ) IS NOT NULL THEN
        RAISE EXCEPTION
            'Rollback failed: set_applications_updated_at() still exists.';
    END IF;

    IF to_regprocedure(
        'public.record_application_status_history()'
    ) IS NOT NULL THEN
        RAISE EXCEPTION
            'Rollback failed: record_application_status_history() still exists.';
    END IF;

    RAISE NOTICE
        'Applications migration rollback completed successfully.';
END;
$$;

-- =============================================================================
-- END OF ROLLBACK
-- =============================================================================
