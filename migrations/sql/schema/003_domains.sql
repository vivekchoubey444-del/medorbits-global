-- =============================================================================
-- MedOrbits Global
-- File: /migrations/sql/schema/003_domains.sql
-- Version: 1.0.0
-- Database: PostgreSQL
--
-- PURPOSE
--   Define reusable PostgreSQL DOMAIN types for common application values.
--
-- DEPENDENCIES
--   PostgreSQL 12+
--
-- IMPORTANT
--   - Reference/setup script, not a numbered production migration.
--   - Existing migrations 001-020 are not modified by this file.
--   - Domains must be used explicitly in future table definitions.
--   - Review domain constraints against application validation rules.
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
-- 2. Common text domains
-- ---------------------------------------------------------------------------

-- Non-empty text with surrounding whitespace removed.
CREATE DOMAIN public.non_empty_text AS TEXT
    CHECK (
        VALUE IS NULL
        OR (
            LENGTH(BTRIM(VALUE)) > 0
            AND VALUE = BTRIM(VALUE)
        )
    );

-- Email address storage validation.
-- Full RFC validation and mailbox verification belong in the application.
CREATE DOMAIN public.email_address AS TEXT
    CHECK (
        VALUE IS NULL
        OR (
            LENGTH(VALUE) <= 254
            AND VALUE = BTRIM(VALUE)
            AND VALUE ~* '^[A-Z0-9.!#$%&''*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$'
        )
    );

-- International phone storage.
-- Normalize to E.164 in the application before persistence.
CREATE DOMAIN public.phone_number AS TEXT
    CHECK (
        VALUE IS NULL
        OR VALUE ~ '^\+[1-9][0-9]{7,14}$'
    );

-- ISO-style two-character country code.
CREATE DOMAIN public.country_code AS VARCHAR(2)
    CHECK (
        VALUE IS NULL
        OR VALUE ~ '^[A-Z]{2}$'
    );

-- ISO-style three-character currency code.
CREATE DOMAIN public.currency_code AS VARCHAR(3)
    CHECK (
        VALUE IS NULL
        OR VALUE ~ '^[A-Z]{3}$'
    );

-- ---------------------------------------------------------------------------
-- 3. Identifier domains
-- ---------------------------------------------------------------------------

-- Canonical lowercase slug.
CREATE DOMAIN public.url_slug AS VARCHAR(180)
    CHECK (
        VALUE IS NULL
        OR VALUE ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    );

-- Stable machine-readable reference code.
CREATE DOMAIN public.reference_code AS VARCHAR(80)
    CHECK (
        VALUE IS NULL
        OR VALUE ~ '^[A-Z0-9][A-Z0-9_-]*$'
    );

-- ---------------------------------------------------------------------------
-- 4. Geographic domains
-- ---------------------------------------------------------------------------

CREATE DOMAIN public.latitude_value AS NUMERIC(10, 7)
    CHECK (
        VALUE IS NULL
        OR VALUE BETWEEN -90 AND 90
    );

CREATE DOMAIN public.longitude_value AS NUMERIC(10, 7)
    CHECK (
        VALUE IS NULL
        OR VALUE BETWEEN -180 AND 180
    );

-- ---------------------------------------------------------------------------
-- 5. Monetary domains
-- ---------------------------------------------------------------------------

-- Non-negative monetary amount with two decimal places.
CREATE DOMAIN public.non_negative_amount AS NUMERIC(14, 2)
    CHECK (
        VALUE IS NULL
        OR VALUE >= 0
    );

-- Positive monetary amount with two decimal places.
CREATE DOMAIN public.positive_amount AS NUMERIC(14, 2)
    CHECK (
        VALUE IS NULL
        OR VALUE > 0
    );

-- Percentage from zero to one hundred.
CREATE DOMAIN public.percentage_value AS NUMERIC(5, 2)
    CHECK (
        VALUE IS NULL
        OR VALUE BETWEEN 0 AND 100
    );

-- ---------------------------------------------------------------------------
-- 6. Rating and score domains
-- ---------------------------------------------------------------------------

CREATE DOMAIN public.rating_value AS NUMERIC(3, 2)
    CHECK (
        VALUE IS NULL
        OR VALUE BETWEEN 0 AND 5
    );

CREATE DOMAIN public.non_negative_score AS NUMERIC(10, 2)
    CHECK (
        VALUE IS NULL
        OR VALUE >= 0
    );

-- ---------------------------------------------------------------------------
-- 7. Academic domains
-- ---------------------------------------------------------------------------

CREATE DOMAIN public.academic_year AS VARCHAR(9)
    CHECK (
        VALUE IS NULL
        OR VALUE ~ '^[0-9]{4}-[0-9]{4}$'
    );

CREATE DOMAIN public.academic_percentage AS NUMERIC(5, 2)
    CHECK (
        VALUE IS NULL
        OR VALUE BETWEEN 0 AND 100
    );

CREATE DOMAIN public.admission_year AS SMALLINT
    CHECK (
        VALUE IS NULL
        OR VALUE BETWEEN 2000 AND 2200
    );

-- ---------------------------------------------------------------------------
-- 8. File metadata domains
-- ---------------------------------------------------------------------------

CREATE DOMAIN public.file_size_bytes AS BIGINT
    CHECK (
        VALUE IS NULL
        OR VALUE >= 0
    );

CREATE DOMAIN public.sha256_hash AS VARCHAR(64)
    CHECK (
        VALUE IS NULL
        OR VALUE ~ '^[a-fA-F0-9]{64}$'
    );

-- ---------------------------------------------------------------------------
-- 9. Duration and quantity domains
-- ---------------------------------------------------------------------------

CREATE DOMAIN public.positive_integer AS INTEGER
    CHECK (
        VALUE IS NULL
        OR VALUE > 0
    );

CREATE DOMAIN public.non_negative_integer AS INTEGER
    CHECK (
        VALUE IS NULL
        OR VALUE >= 0
    );

CREATE DOMAIN public.duration_minutes AS INTEGER
    CHECK (
        VALUE IS NULL
        OR VALUE BETWEEN 1 AND 1440
    );

-- ---------------------------------------------------------------------------
-- 10. Verification
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    domain_name TEXT;
    required_domains TEXT[] := ARRAY[
        'non_empty_text',
        'email_address',
        'phone_number',
        'country_code',
        'currency_code',
        'url_slug',
        'reference_code',
        'latitude_value',
        'longitude_value',
        'non_negative_amount',
        'positive_amount',
        'percentage_value',
        'rating_value',
        'non_negative_score',
        'academic_year',
        'academic_percentage',
        'admission_year',
        'file_size_bytes',
        'sha256_hash',
        'positive_integer',
        'non_negative_integer',
        'duration_minutes'
    ];
BEGIN
    FOREACH domain_name IN ARRAY required_domains
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_type t
            JOIN pg_namespace n
                ON n.oid = t.typnamespace
            WHERE t.typname = domain_name
              AND n.nspname = 'public'
              AND t.typtype = 'd'
        ) THEN
            RAISE EXCEPTION
                'Required domain public.% was not created.',
                domain_name;
        END IF;
    END LOOP;
END;
$$;

COMMIT;

-- ---------------------------------------------------------------------------
-- 11. Display registered domains
-- ---------------------------------------------------------------------------

SELECT
    n.nspname AS schema_name,
    t.typname AS domain_name,
    pg_catalog.format_type(t.typbasetype, t.typtypmod) AS base_type
FROM pg_type t
JOIN pg_namespace n
    ON n.oid = t.typnamespace
WHERE t.typtype = 'd'
  AND n.nspname = 'public'
  AND t.typname IN (
      'non_empty_text',
      'email_address',
      'phone_number',
      'country_code',
      'currency_code',
      'url_slug',
      'reference_code',
      'latitude_value',
      'longitude_value',
      'non_negative_amount',
      'positive_amount',
      'percentage_value',
      'rating_value',
      'non_negative_score',
      'academic_year',
      'academic_percentage',
      'admission_year',
      'file_size_bytes',
      'sha256_hash',
      'positive_integer',
      'non_negative_integer',
      'duration_minutes'
  )
ORDER BY t.typname;
