-- =============================================================================
-- MedOrbits Global
-- File: /migrations/sql/schema/005_common_functions.sql
-- Version: 1.0.0
-- Database: PostgreSQL
--
-- PURPOSE
--   Define reusable database utility functions.
--
-- DEPENDENCIES
--   PostgreSQL 12+
--
-- FUNCTIONS
--   1. normalize_email()
--   2. normalize_phone()
--   3. slugify()
--   4. try_bigint()
--   5. try_uuid()
--   6. current_actor_id()
--   7. current_request_id()
--   8. current_correlation_id()
--   9. jsonb_object_or_empty()
--  10. touch_updated_at()
--
-- IMPORTANT
--   - Reusable setup/reference script, not a production migration.
--   - Existing migrations 001-020 remain authoritative.
--   - Trigger function touch_updated_at() requires an updated_at column.
--   - Audit context functions do not create audit records.
--   - Audit insertion and authorization remain application responsibilities.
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
-- 2. Normalize email addresses
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.normalize_email(
    p_email TEXT
)
RETURNS TEXT
LANGUAGE SQL
IMMUTABLE
STRICT
PARALLEL SAFE
AS $$
    SELECT LOWER(BTRIM(p_email));
$$;

COMMENT ON FUNCTION public.normalize_email(TEXT) IS
    'Trims surrounding whitespace and converts an email address to lowercase. Does not verify mailbox ownership.';

-- ---------------------------------------------------------------------------
-- 3. Normalize phone numbers
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.normalize_phone(
    p_phone TEXT
)
RETURNS TEXT
LANGUAGE SQL
IMMUTABLE
STRICT
PARALLEL SAFE
AS $$
    SELECT NULLIF(
        REGEXP_REPLACE(BTRIM(p_phone), '[[:space:]().-]', '', 'g'),
        ''
    );
$$;

COMMENT ON FUNCTION public.normalize_phone(TEXT) IS
    'Removes common phone formatting characters. Does not validate or infer country codes.';

-- ---------------------------------------------------------------------------
-- 4. Generate URL-friendly slugs
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.slugify(
    p_value TEXT
)
RETURNS TEXT
LANGUAGE SQL
IMMUTABLE
STRICT
PARALLEL SAFE
AS $$
    SELECT NULLIF(
        REGEXP_REPLACE(
            REGEXP_REPLACE(
                LOWER(BTRIM(p_value)),
                '[^a-z0-9]+',
                '-',
                'g'
            ),
            '(^-+|-+$)',
            '',
            'g'
        ),
        ''
    );
$$;

COMMENT ON FUNCTION public.slugify(TEXT) IS
    'Creates a lowercase ASCII slug from text. Does not perform Unicode transliteration or guarantee uniqueness.';

-- ---------------------------------------------------------------------------
-- 5. Safely convert text to BIGINT
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.try_bigint(
    p_value TEXT
)
RETURNS BIGINT
LANGUAGE PLPGSQL
IMMUTABLE
PARALLEL SAFE
AS $$
BEGIN
    IF p_value IS NULL OR BTRIM(p_value) = '' THEN
        RETURN NULL;
    END IF;

    RETURN BTRIM(p_value)::BIGINT;

EXCEPTION
    WHEN invalid_text_representation
      OR numeric_value_out_of_range
    THEN
        RETURN NULL;
END;
$$;

COMMENT ON FUNCTION public.try_bigint(TEXT) IS
    'Converts text to BIGINT and returns NULL for invalid or out-of-range input.';

-- ---------------------------------------------------------------------------
-- 6. Safely convert text to UUID
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.try_uuid(
    p_value TEXT
)
RETURNS UUID
LANGUAGE PLPGSQL
IMMUTABLE
PARALLEL SAFE
AS $$
BEGIN
    IF p_value IS NULL OR BTRIM(p_value) = '' THEN
        RETURN NULL;
    END IF;

    RETURN BTRIM(p_value)::UUID;

EXCEPTION
    WHEN invalid_text_representation THEN
        RETURN NULL;
END;
$$;

COMMENT ON FUNCTION public.try_uuid(TEXT) IS
    'Converts text to UUID and returns NULL when the input is invalid.';

-- ---------------------------------------------------------------------------
-- 7. Read the current application actor ID
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.current_actor_id()
RETURNS BIGINT
LANGUAGE SQL
STABLE
PARALLEL SAFE
AS $$
    SELECT public.try_bigint(
        NULLIF(
            current_setting('app.current_user_id', TRUE),
            ''
        )
    );
$$;

COMMENT ON FUNCTION public.current_actor_id() IS
    'Reads app.current_user_id as BIGINT. Returns NULL when unset or invalid.';

-- ---------------------------------------------------------------------------
-- 8. Read the current request ID
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.current_request_id()
RETURNS TEXT
LANGUAGE SQL
STABLE
PARALLEL SAFE
AS $$
    SELECT NULLIF(
        BTRIM(current_setting('app.request_id', TRUE)),
        ''
    );
$$;

COMMENT ON FUNCTION public.current_request_id() IS
    'Reads the transaction-local app.request_id setting.';

-- ---------------------------------------------------------------------------
-- 9. Read the current correlation ID
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.current_correlation_id()
RETURNS TEXT
LANGUAGE SQL
STABLE
PARALLEL SAFE
AS $$
    SELECT NULLIF(
        BTRIM(current_setting('app.correlation_id', TRUE)),
        ''
    );
$$;

COMMENT ON FUNCTION public.current_correlation_id() IS
    'Reads the transaction-local app.correlation_id setting.';

-- ---------------------------------------------------------------------------
-- 10. Normalize JSONB objects
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.jsonb_object_or_empty(
    p_value JSONB
)
RETURNS JSONB
LANGUAGE SQL
IMMUTABLE
PARALLEL SAFE
AS $$
    SELECT CASE
        WHEN p_value IS NULL THEN '{}'::JSONB
        WHEN JSONB_TYPEOF(p_value) = 'object' THEN p_value
        ELSE '{}'::JSONB
    END;
$$;

COMMENT ON FUNCTION public.jsonb_object_or_empty(JSONB) IS
    'Returns a JSONB object or an empty object for NULL and non-object JSON values.';

-- ---------------------------------------------------------------------------
-- 11. Generic updated_at trigger function
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE PLPGSQL
AS $$
BEGIN
    NEW.updated_at := CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.touch_updated_at() IS
    'Sets NEW.updated_at to the current transaction timestamp. Attach only to tables with an updated_at column.';

-- ---------------------------------------------------------------------------
-- 12. Verify registered functions
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    function_signature TEXT;
    required_functions TEXT[] := ARRAY[
        'normalize_email(text)',
        'normalize_phone(text)',
        'slugify(text)',
        'try_bigint(text)',
        'try_uuid(text)',
        'current_actor_id()',
        'current_request_id()',
        'current_correlation_id()',
        'jsonb_object_or_empty(jsonb)',
        'touch_updated_at()'
    ];
BEGIN
    FOREACH function_signature IN ARRAY required_functions
    LOOP
        IF TO_REGPROCEDURE(
            'public.' || function_signature
        ) IS NULL THEN
            RAISE EXCEPTION
                'Required function public.% was not created.',
                function_signature;
        END IF;
    END LOOP;
END;
$$;

COMMIT;

-- ---------------------------------------------------------------------------
-- 13. Display registered utility functions
-- ---------------------------------------------------------------------------

SELECT
    p.proname AS function_name,
    PG_GET_FUNCTION_IDENTITY_ARGUMENTS(p.oid) AS arguments,
    PG_GET_FUNCTION_RESULT(p.oid) AS return_type,
    l.lanname AS language
FROM pg_proc p
JOIN pg_namespace n
    ON n.oid = p.pronamespace
JOIN pg_language l
    ON l.oid = p.prolang
WHERE n.nspname = 'public'
  AND p.proname IN (
      'normalize_email',
      'normalize_phone',
      'slugify',
      'try_bigint',
      'try_uuid',
      'current_actor_id',
      'current_request_id',
      'current_correlation_id',
      'jsonb_object_or_empty',
      'touch_updated_at'
  )
ORDER BY p.proname;
