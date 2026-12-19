-- =============================================================================
-- MEDORBITS GLOBAL
-- File: /migrations/rollback/000001_initial_schema.down.sql
-- Version: 1.0.1
--
-- ORIGINAL MIGRATION
--   /migrations/versions/000001_initial_schema.sql
--
-- DATABASE VERSION
--   000001
--
-- DATABASE
--   PostgreSQL
--
-- PURPOSE
--   Remove migration bootstrap infrastructure.
--
-- REMOVES
--   - public.v_schema_migration_status
--   - public.schema_migrations
--   - public.schema_migration_lock
--   - public.schema_migration_settings
--   - public.set_schema_migration_updated_at()
--
-- SAFETY
--   - Does not drop application tables.
--   - Does not drop application schemas.
--   - Does not drop PostgreSQL extensions.
--   - Destroys migration execution history.
--
-- EXECUTION
--   Manual bootstrap teardown only.
--   Do not execute through rollback.js.
--   Execute inside a database transaction.
--
-- WARNING
--   Removing schema_migrations destroys the migration runner's history.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Validate bootstrap objects
-- ---------------------------------------------------------------------------

DO $$
BEGIN
    RAISE NOTICE
        'Starting MedOrbits migration bootstrap teardown.';

    IF to_regclass('public.schema_migrations') IS NULL THEN
        RAISE NOTICE
            'schema_migrations does not exist.';
    END IF;

    IF to_regclass('public.schema_migration_lock') IS NULL THEN
        RAISE NOTICE
            'schema_migration_lock does not exist.';
    END IF;

    IF to_regclass('public.schema_migration_settings') IS NULL THEN
        RAISE NOTICE
            'schema_migration_settings does not exist.';
    END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Remove migration status view
-- ---------------------------------------------------------------------------

DROP VIEW IF EXISTS
    public.v_schema_migration_status;

-- ---------------------------------------------------------------------------
-- 3. Remove migration tracking tables
-- ---------------------------------------------------------------------------

DROP TABLE IF EXISTS
    public.schema_migrations;

DROP TABLE IF EXISTS
    public.schema_migration_lock;

DROP TABLE IF EXISTS
    public.schema_migration_settings;

-- ---------------------------------------------------------------------------
-- 4. Remove bootstrap trigger function
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS
    public.set_schema_migration_updated_at();

-- ---------------------------------------------------------------------------
-- 5. Verify removal
-- ---------------------------------------------------------------------------

DO $$
BEGIN
    IF to_regclass('public.v_schema_migration_status') IS NOT NULL THEN
        RAISE EXCEPTION
            'Bootstrap rollback failed: status view still exists.';
    END IF;

    IF to_regclass('public.schema_migrations') IS NOT NULL THEN
        RAISE EXCEPTION
            'Bootstrap rollback failed: migration history still exists.';
    END IF;

    IF to_regclass('public.schema_migration_lock') IS NOT NULL THEN
        RAISE EXCEPTION
            'Bootstrap rollback failed: migration lock table still exists.';
    END IF;

    IF to_regclass('public.schema_migration_settings') IS NOT NULL THEN
        RAISE EXCEPTION
            'Bootstrap rollback failed: migration settings still exist.';
    END IF;

    IF to_regprocedure(
        'public.set_schema_migration_updated_at()'
    ) IS NOT NULL THEN
        RAISE EXCEPTION
            'Bootstrap rollback failed: timestamp function still exists.';
    END IF;

    RAISE NOTICE
        'Migration bootstrap infrastructure removed successfully.';
END;
$$;

-- =============================================================================
-- END OF BOOTSTRAP ROLLBACK
-- =============================================================================
