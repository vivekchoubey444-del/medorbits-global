-- =============================================================================
-- MedOrbits Global
-- File: /migrations/sql/schema/002_schemas.sql
-- Version: 1.0.0
-- Database: PostgreSQL
--
-- PURPOSE
--   Define logical PostgreSQL schemas for platform organization.
--
-- IMPORTANT
--   1. This is a reusable database setup/reference script.
--   2. Existing migrations 001-020 create objects in the public schema.
--   3. This script does not move existing tables or change their ownership.
--   4. New production schema changes must be introduced through versioned
--      migrations.
--   5. Schema privileges must be configured for actual application roles.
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
            'PostgreSQL 12 or later is required. Detected version: %',
            server_version;
    END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Create platform schemas
-- ---------------------------------------------------------------------------

-- Core application records and existing migration compatibility.
CREATE SCHEMA IF NOT EXISTS public;

-- Application domain objects introduced by future versioned migrations.
CREATE SCHEMA IF NOT EXISTS app;

-- Identity, authentication, authorization and access management.
CREATE SCHEMA IF NOT EXISTS identity;

-- Education, institutions, courses and admission reference data.
CREATE SCHEMA IF NOT EXISTS education;

-- Applicant workflows, applications and document processing.
CREATE SCHEMA IF NOT EXISTS admissions;

-- Recruitment, employers, jobs and candidate services.
CREATE SCHEMA IF NOT EXISTS recruitment;

-- Payment, billing, invoices and subscription services.
CREATE SCHEMA IF NOT EXISTS billing;

-- Counselling sessions, resources, feedback and communication.
CREATE SCHEMA IF NOT EXISTS counselling;

-- Notifications, templates and delivery processing.
CREATE SCHEMA IF NOT EXISTS messaging;

-- Audit records, security events and compliance operations.
CREATE SCHEMA IF NOT EXISTS audit;

-- External providers, webhooks and integration records.
CREATE SCHEMA IF NOT EXISTS integrations;

-- Reporting, analytics and read-optimized database objects.
CREATE SCHEMA IF NOT EXISTS reporting;

-- Temporary operational and staging data.
CREATE SCHEMA IF NOT EXISTS staging;

-- ---------------------------------------------------------------------------
-- 3. Document schema ownership policy
-- ---------------------------------------------------------------------------

-- Do not transfer schema ownership automatically.
-- Ownership must be assigned to a dedicated database administration role
-- through a separately reviewed deployment operation.

COMMENT ON SCHEMA public IS
    'Compatibility schema for existing MedOrbits Global migrations and shared database objects.';

COMMENT ON SCHEMA app IS
    'Future application-level objects and shared platform services.';

COMMENT ON SCHEMA identity IS
    'Identity, authentication, authorization and access management objects.';

COMMENT ON SCHEMA education IS
    'Education reference data, institutions, courses and academic catalogs.';

COMMENT ON SCHEMA admissions IS
    'Admission applications, applicant workflows and document processing objects.';

COMMENT ON SCHEMA recruitment IS
    'Employer, recruitment, job listing and candidate service objects.';

COMMENT ON SCHEMA billing IS
    'Payments, subscriptions, invoices, refunds and billing operations.';

COMMENT ON SCHEMA counselling IS
    'Counselling sessions, availability, feedback, resources and communication objects.';

COMMENT ON SCHEMA messaging IS
    'Notification templates, messages, delivery records and messaging operations.';

COMMENT ON SCHEMA audit IS
    'Audit trails, security events, administrative activity and compliance records.';

COMMENT ON SCHEMA integrations IS
    'External provider integrations, webhook processing and connector records.';

COMMENT ON SCHEMA reporting IS
    'Reporting views, analytics objects and read-optimized database structures.';

COMMENT ON SCHEMA staging IS
    'Temporary import, transformation and data staging objects.';

-- ---------------------------------------------------------------------------
-- 4. Verify schema availability
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    schema_name TEXT;
    required_schemas TEXT[] := ARRAY[
        'public',
        'app',
        'identity',
        'education',
        'admissions',
        'recruitment',
        'billing',
        'counselling',
        'messaging',
        'audit',
        'integrations',
        'reporting',
        'staging'
    ];
BEGIN
    FOREACH schema_name IN ARRAY required_schemas
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM information_schema.schemata
            WHERE schema_name = schema_name
        ) THEN
            -- The variable and column share a name, so use pg_namespace
            -- for an unambiguous existence check.
            IF NOT EXISTS (
                SELECT 1
                FROM pg_namespace
                WHERE nspname = schema_name
            ) THEN
                RAISE EXCEPTION
                    'Required schema "%" was not created.',
                    schema_name;
            END IF;
        END IF;
    END LOOP;
END;
$$;

COMMIT;

-- ---------------------------------------------------------------------------
-- 5. Display configured schemas
-- ---------------------------------------------------------------------------

SELECT
    n.nspname AS schema_name,
    pg_get_userbyid(n.nspowner) AS schema_owner
FROM pg_namespace n
WHERE n.nspname IN (
    'public',
    'app',
    'identity',
    'education',
    'admissions',
    'recruitment',
    'billing',
    'counselling',
    'messaging',
    'audit',
    'integrations',
    'reporting',
    'staging'
)
ORDER BY n.nspname;
