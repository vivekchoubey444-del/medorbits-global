-- =============================================================================
-- MedOrbits Global
-- File: /migrations/sql/schema/001_extensions.sql
-- Version: 1.0.0
-- Database: PostgreSQL
--
-- PURPOSE
--   Enable approved PostgreSQL extensions used by the platform.
--
-- EXTENSIONS
--   pgcrypto  - Cryptographic functions and UUID generation.
--   citext    - Case-insensitive text data type.
--   pg_trgm   - Trigram similarity and text search support.
--
-- EXECUTION
--   Reference script only. Review and execute in a controlled database
--   initialization process.
--
-- IMPORTANT
--   - This is not a numbered production migration.
--   - Extension installation requires appropriate database privileges.
--   - Verify extension availability on the target PostgreSQL server.
--   - Production schema changes must use the numbered migration sequence.
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Validate PostgreSQL environment
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    server_version INTEGER;
BEGIN
    SELECT current_setting('server_version_num')::INTEGER
    INTO server_version;

    IF server_version < 120000 THEN
        RAISE EXCEPTION
            'MedOrbits Global requires PostgreSQL 12 or later. Detected version number: %',
            server_version;
    END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Enable pgcrypto
-- ---------------------------------------------------------------------------

-- Provides cryptographic functions and gen_random_uuid().
-- Do not use database-side password hashing as a replacement for a
-- modern application password-hashing implementation such as Argon2id.

CREATE EXTENSION IF NOT EXISTS pgcrypto
WITH SCHEMA public;

-- ---------------------------------------------------------------------------
-- 3. Enable citext
-- ---------------------------------------------------------------------------

-- Provides case-insensitive text comparison.
-- Existing email normalization and unique-index policies must be reviewed
-- before changing application columns to CITEXT.

CREATE EXTENSION IF NOT EXISTS citext
WITH SCHEMA public;

-- ---------------------------------------------------------------------------
-- 4. Enable pg_trgm
-- ---------------------------------------------------------------------------

-- Provides trigram similarity operators and index operator classes.
-- Useful for institution, course, employer, and job search functionality.

CREATE EXTENSION IF NOT EXISTS pg_trgm
WITH SCHEMA public;

-- ---------------------------------------------------------------------------
-- 5. Verify installed extensions
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    extension_name TEXT;
    required_extensions TEXT[] := ARRAY[
        'pgcrypto',
        'citext',
        'pg_trgm'
    ];
BEGIN
    FOREACH extension_name IN ARRAY required_extensions
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_extension
            WHERE extname = extension_name
        ) THEN
            RAISE EXCEPTION
                'Required PostgreSQL extension "%" is not installed.',
                extension_name;
        END IF;
    END LOOP;
END;
$$;

COMMIT;

-- ---------------------------------------------------------------------------
-- 6. Display installed extension versions
-- ---------------------------------------------------------------------------

SELECT
    e.extname AS extension_name,
    e.extversion AS installed_version,
    n.nspname AS extension_schema
FROM pg_extension e
JOIN pg_namespace n
    ON n.oid = e.extnamespace
WHERE e.extname IN (
    'pgcrypto',
    'citext',
    'pg_trgm'
)
ORDER BY e.extname;
