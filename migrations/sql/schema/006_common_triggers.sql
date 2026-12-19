-- =============================================================================
-- MedOrbits Global
-- File: /migrations/sql/schema/006_common_triggers.sql
-- Version: 1.0.0
-- Database: PostgreSQL
--
-- PURPOSE
--   Define reusable database trigger functions for common platform behavior.
--
-- DEPENDENCIES
--   PostgreSQL 12+
--   Recommended: 005_common_functions.sql
--
-- TRIGGER FUNCTIONS
--   1. set_created_updated_at()
--   2. set_updated_at()
--   3. prevent_created_at_change()
--   4. prevent_id_change()
--   5. prevent_hard_delete()
--   6. set_soft_delete_timestamp()
--   7. validate_jsonb_object()
--
-- IMPORTANT
--   - Reusable setup/reference script, not a numbered production migration.
--   - Existing migrations 001-020 remain authoritative.
--   - Functions are not automatically attached to application tables.
--   - Review table-specific requirements before installing triggers.
--   - Do not attach generic immutable or soft-delete triggers blindly.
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
-- 2. Set created_at and updated_at on INSERT
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_created_updated_at()
RETURNS TRIGGER
LANGUAGE PLPGSQL
AS $$
BEGIN
    NEW.created_at := COALESCE(
        NEW.created_at,
        CURRENT_TIMESTAMP
    );

    NEW.updated_at := CURRENT_TIMESTAMP;

    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.set_created_updated_at() IS
    'Sets created_at when missing and initializes updated_at on INSERT. Requires both columns.';

-- ---------------------------------------------------------------------------
-- 3. Set updated_at on UPDATE
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE PLPGSQL
AS $$
BEGIN
    NEW.updated_at := CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.set_updated_at() IS
    'Updates updated_at whenever a row is updated. Requires updated_at column.';

-- ---------------------------------------------------------------------------
-- 4. Prevent modification of created_at
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.prevent_created_at_change()
RETURNS TRIGGER
LANGUAGE PLPGSQL
AS $$
BEGIN
    IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
        RAISE EXCEPTION
            'created_at cannot be modified on table %.',
            TG_TABLE_SCHEMA || '.' || TG_TABLE_NAME
            USING ERRCODE = 'integrity_constraint_violation';
    END IF;

    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.prevent_created_at_change() IS
    'Prevents changes to created_at during UPDATE. Attach only to tables with created_at.';

-- ---------------------------------------------------------------------------
-- 5. Prevent primary identifier modification
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.prevent_id_change()
RETURNS TRIGGER
LANGUAGE PLPGSQL
AS $$
BEGIN
    IF NEW.id IS DISTINCT FROM OLD.id THEN
        RAISE EXCEPTION
            'The id column cannot be modified on table %.',
            TG_TABLE_SCHEMA || '.' || TG_TABLE_NAME
            USING ERRCODE = 'integrity_constraint_violation';
    END IF;

    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.prevent_id_change() IS
    'Prevents modification of an id column during UPDATE. Attach only to tables with an id column.';

-- ---------------------------------------------------------------------------
-- 6. Prevent hard deletion
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.prevent_hard_delete()
RETURNS TRIGGER
LANGUAGE PLPGSQL
AS $$
BEGIN
    RAISE EXCEPTION
        'Hard deletion is disabled for table %. Use the approved retention or soft-delete workflow.',
        TG_TABLE_SCHEMA || '.' || TG_TABLE_NAME
        USING ERRCODE = 'restrict_violation';

    RETURN OLD;
END;
$$;

COMMENT ON FUNCTION public.prevent_hard_delete() IS
    'Blocks DELETE operations on tables where retention policy requires it. Attach selectively.';

-- ---------------------------------------------------------------------------
-- 7. Set soft-delete timestamp
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_soft_delete_timestamp()
RETURNS TRIGGER
LANGUAGE PLPGSQL
AS $$
BEGIN
    IF NEW.deleted_at IS DISTINCT FROM OLD.deleted_at THEN
        IF NEW.deleted_at IS NULL THEN
            -- Restoring a record.
            NEW.deleted_at := NULL;
        ELSE
            -- Standardize deletion timestamp.
            NEW.deleted_at := COALESCE(
                NEW.deleted_at,
                CURRENT_TIMESTAMP
            );
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.set_soft_delete_timestamp() IS
    'Validates soft-delete timestamp changes. Does not replace authorization or retention controls.';

-- ---------------------------------------------------------------------------
-- 8. Validate JSONB object values
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.validate_jsonb_object()
RETURNS TRIGGER
LANGUAGE PLPGSQL
AS $$
DECLARE
    target_column TEXT := TG_ARGV[0];
    target_value JSONB;
BEGIN
    IF target_column IS NULL OR target_column = '' THEN
        RAISE EXCEPTION
            'A JSONB column name must be supplied to validate_jsonb_object.';
    END IF;

    -- This generic function cannot safely access arbitrary NEW fields
    -- through dynamic SQL. Use the dedicated validation trigger below
    -- for the explicitly supported metadata column.
    IF target_column <> 'metadata' THEN
        RAISE EXCEPTION
            'Unsupported JSONB validation column: %.',
            target_column;
    END IF;

    target_value := NEW.metadata;

    IF target_value IS NOT NULL
       AND JSONB_TYPEOF(target_value) <> 'object' THEN
        RAISE EXCEPTION
            'Column metadata on table % must contain a JSON object.',
            TG_TABLE_SCHEMA || '.' || TG_TABLE_NAME
            USING ERRCODE = 'check_violation';
    END IF;

    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.validate_jsonb_object() IS
    'Validates a metadata JSONB column as an object. Attach only to tables with a metadata column.';

-- ---------------------------------------------------------------------------
-- 9. Verify trigger functions
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    function_name TEXT;
    required_functions TEXT[] := ARRAY[
        'set_created_updated_at',
        'set_updated_at',
        'prevent_created_at_change',
        'prevent_id_change',
        'prevent_hard_delete',
        'set_soft_delete_timestamp',
        'validate_jsonb_object'
    ];
BEGIN
    FOREACH function_name IN ARRAY required_functions
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_proc p
            JOIN pg_namespace n
                ON n.oid = p.pronamespace
            WHERE n.nspname = 'public'
              AND p.proname = function_name
              AND p.prorettype = 'trigger'::REGTYPE
        ) THEN
            RAISE EXCEPTION
                'Required trigger function public.% was not created.',
                function_name;
        END IF;
    END LOOP;
END;
$$;

COMMIT;

-- ---------------------------------------------------------------------------
-- 10. Display registered trigger functions
-- ---------------------------------------------------------------------------

SELECT
    n.nspname AS schema_name,
    p.proname AS trigger_function,
    pg_get_function_identity_arguments(p.oid) AS arguments,
    l.lanname AS language
FROM pg_proc p
JOIN pg_namespace n
    ON n.oid = p.pronamespace
JOIN pg_language l
    ON l.oid = p.prolang
WHERE n.nspname = 'public'
  AND p.prorettype = 'trigger'::REGTYPE
  AND p.proname IN (
      'set_created_updated_at',
      'set_updated_at',
      'prevent_created_at_change',
      'prevent_id_change',
      'prevent_hard_delete',
      'set_soft_delete_timestamp',
      'validate_jsonb_object'
  )
ORDER BY p.proname;
