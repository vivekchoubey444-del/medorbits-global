-- =============================================================================
-- MEDORBITS GLOBAL
-- File: /migrations/rollback/000002_001_create_users.down.sql
-- Version: 1.0.1
--
-- ORIGINAL MIGRATION
--   /migrations/001_create_users.sql
--
-- DATABASE VERSION
--   000002
--
-- DATABASE
--   PostgreSQL
--
-- PURPOSE
--   Roll back the initial users schema.
--
-- REMOVES
--   - public.users
--   - Users indexes (automatically removed with the table)
--   - Users updated_at trigger (automatically removed with the table)
--   - public.set_users_updated_at() function
--
-- SAFETY
--   - Does not use CASCADE.
--   - Fails if dependent objects still reference public.users.
--   - Run only after dependent migrations have been rolled back.
--
-- RUNNER COMPATIBILITY
--   rollback.js owns the transaction.
--   No BEGIN, COMMIT, or ROLLBACK statements are included.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Validate users table
-- ---------------------------------------------------------------------------

DO $$
BEGIN
    IF to_regclass('public.users') IS NULL THEN
        RAISE NOTICE
            'public.users does not exist. Nothing to roll back.';
    END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Remove users table
--
-- DROP TABLE without CASCADE intentionally protects dependent objects.
-- PostgreSQL rejects this operation if dependent objects still reference it.
-- ---------------------------------------------------------------------------

DROP TABLE IF EXISTS
    public.users;

-- ---------------------------------------------------------------------------
-- 3. Remove timestamp trigger function
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS
    public.set_users_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Verify rollback
-- ---------------------------------------------------------------------------

DO $$
BEGIN
    IF to_regclass('public.users') IS NOT NULL THEN
        RAISE EXCEPTION
            'Rollback failed: public.users still exists.';
    END IF;

    IF to_regprocedure(
        'public.set_users_updated_at()'
    ) IS NOT NULL THEN
        RAISE EXCEPTION
            'Rollback failed: set_users_updated_at() still exists.';
    END IF;

    RAISE NOTICE
        'Users schema rollback completed successfully.';
END;
$$;

-- =============================================================================
-- END OF ROLLBACK
-- =============================================================================
