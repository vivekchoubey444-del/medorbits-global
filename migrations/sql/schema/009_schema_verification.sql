-- =============================================================================
-- MedOrbits Global
-- File: /migrations/sql/schema/009_schema_verification.sql
-- Version: 1.0.0
-- Database: PostgreSQL
--
-- PURPOSE
--   Perform a comprehensive, read-only database schema verification.
--
-- VERIFICATION AREAS
--   1. PostgreSQL server version.
--   2. Required extensions.
--   3. Application schema availability.
--   4. Expected application tables.
--   5. Primary keys and foreign keys.
--   6. Unique and CHECK constraints.
--   7. Invalid or incomplete indexes.
--   8. Trigger availability and status.
--   9. Common database functions and domains.
--  10. Migration tracking and execution history.
--  11. Schema privileges.
--
-- IMPORTANT
--   - Diagnostic/reference script only.
--   - Does not create, alter, or delete database objects.
--   - Existing migrations 001-020 remain authoritative.
--   - Missing objects are reported, not automatically repaired.
--   - Optional modules may be absent during staged deployment.
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. PostgreSQL server verification
-- ---------------------------------------------------------------------------

SELECT
    current_database() AS database_name,
    current_user AS connected_user,
    session_user AS session_user,
    current_setting('server_version') AS postgres_version,
    current_setting('server_version_num') AS postgres_version_number,
    current_setting('search_path') AS configured_search_path,
    current_timestamp AS verification_timestamp;

DO $$
DECLARE
    server_version INTEGER;
BEGIN
    server_version :=
        current_setting('server_version_num')::INTEGER;

    IF server_version < 120000 THEN
        RAISE EXCEPTION
            'Unsupported PostgreSQL version. PostgreSQL 12 or later is required.';
    END IF;

    RAISE NOTICE
        'PostgreSQL version verification passed: %.',
        current_setting('server_version');
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Required extension verification
-- ---------------------------------------------------------------------------

WITH required_extensions(extension_name, required_for) AS (
    VALUES
        ('pgcrypto', 'Cryptographic utilities'),
        ('citext', 'Case-insensitive text'),
        ('pg_trgm', 'Trigram search')
)
SELECT
    required.extension_name,
    required.required_for,
    installed.extversion AS installed_version,
    CASE
        WHEN installed.extname IS NOT NULL THEN 'INSTALLED'
        ELSE 'NOT INSTALLED'
    END AS verification_status,
    namespace.nspname AS installation_schema
FROM required_extensions required
LEFT JOIN pg_extension installed
    ON installed.extname = required.extension_name
LEFT JOIN pg_namespace namespace
    ON namespace.oid = installed.extnamespace
ORDER BY required.extension_name;

-- ---------------------------------------------------------------------------
-- 3. Application schema verification
-- ---------------------------------------------------------------------------

WITH required_schemas(schema_name, purpose) AS (
    VALUES
        ('public', 'Existing migration compatibility'),
        ('app', 'Shared application services'),
        ('identity', 'Authentication and authorization'),
        ('education', 'Education and institution data'),
        ('admissions', 'Admission workflows'),
        ('recruitment', 'Employers and jobs'),
        ('billing', 'Payments and subscriptions'),
        ('counselling', 'Counselling workflows'),
        ('messaging', 'Notification delivery'),
        ('audit', 'Audit and security records'),
        ('integrations', 'External integrations'),
        ('reporting', 'Analytics and reporting'),
        ('staging', 'Temporary staging data')
)
SELECT
    required.schema_name,
    required.purpose,
    namespace.nspname IS NOT NULL AS schema_exists,
    pg_get_userbyid(namespace.nspowner) AS schema_owner
FROM required_schemas required
LEFT JOIN pg_namespace namespace
    ON namespace.nspname = required.schema_name
ORDER BY required.schema_name;

-- ---------------------------------------------------------------------------
-- 4. Expected application table verification
-- ---------------------------------------------------------------------------

WITH expected_tables(schema_name, table_name, module_name) AS (
    VALUES
        ('public', 'users', 'Identity'),
        ('public', 'roles', 'RBAC'),
        ('public', 'permissions', 'RBAC'),
        ('public', 'user_roles', 'RBAC'),
        ('public', 'role_permissions', 'RBAC'),

        ('public', 'universities', 'Education'),
        ('public', 'colleges', 'Education'),

        ('public', 'applications', 'Admissions'),
        ('public', 'application_status_history', 'Admissions'),
        ('public', 'documents', 'Documents'),
        ('public', 'document_versions', 'Documents'),

        ('public', 'employers', 'Recruitment'),
        ('public', 'employer_users', 'Recruitment'),
        ('public', 'jobs', 'Recruitment'),
        ('public', 'job_categories', 'Recruitment'),

        ('public', 'subscription_plans', 'Billing'),
        ('public', 'subscriptions', 'Billing'),
        ('public', 'payments', 'Billing'),
        ('public', 'payment_refunds', 'Billing'),

        ('public', 'notifications', 'Notifications'),
        ('public', 'notification_deliveries', 'Notifications'),

        ('public', 'audit_logs', 'Audit'),
        ('public', 'security_events', 'Audit'),

        ('public', 'counselling_sessions', 'Counselling'),
        ('public', 'counselling_feedback', 'Counselling'),
        ('public', 'counselling_resources', 'Counselling'),

        ('public', 'counselling_conversations', 'Communication'),
        ('public', 'counselling_messages', 'Communication')
)
SELECT
    expected.module_name,
    expected.schema_name,
    expected.table_name,
    CASE
        WHEN relation.oid IS NULL THEN 'MISSING'
        WHEN relation.relkind = 'r' THEN 'PRESENT'
        WHEN relation.relkind = 'p' THEN 'PARTITIONED TABLE'
        ELSE 'OTHER RELATION'
    END AS verification_status
FROM expected_tables expected
LEFT JOIN pg_namespace namespace
    ON namespace.nspname = expected.schema_name
LEFT JOIN pg_class relation
    ON relation.relnamespace = namespace.oid
   AND relation.relname = expected.table_name
   AND relation.relkind IN ('r', 'p')
ORDER BY expected.module_name, expected.table_name;

-- ---------------------------------------------------------------------------
-- 5. Database table inventory
-- ---------------------------------------------------------------------------

SELECT
    namespace.nspname AS schema_name,
    relation.relname AS table_name,
    CASE relation.relkind
        WHEN 'r' THEN 'TABLE'
        WHEN 'p' THEN 'PARTITIONED TABLE'
        ELSE relation.relkind::TEXT
    END AS relation_type,
    pg_get_userbyid(relation.relowner) AS table_owner,
    pg_size_pretty(
        pg_total_relation_size(relation.oid)
    ) AS total_size
FROM pg_class relation
JOIN pg_namespace namespace
    ON namespace.oid = relation.relnamespace
WHERE namespace.nspname IN (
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
AND relation.relkind IN ('r', 'p')
ORDER BY namespace.nspname, relation.relname;

-- ---------------------------------------------------------------------------
-- 6. Primary key verification
-- ---------------------------------------------------------------------------

SELECT
    namespace.nspname AS schema_name,
    relation.relname AS table_name,
    constraint_info.conname AS constraint_name,
    pg_get_constraintdef(constraint_info.oid) AS definition,
    constraint_info.convalidated AS is_validated
FROM pg_constraint constraint_info
JOIN pg_class relation
    ON relation.oid = constraint_info.conrelid
JOIN pg_namespace namespace
    ON namespace.oid = relation.relnamespace
WHERE namespace.nspname IN (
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
AND constraint_info.contype = 'p'
ORDER BY namespace.nspname, relation.relname;

-- ---------------------------------------------------------------------------
-- 7. Foreign key verification
-- ---------------------------------------------------------------------------

SELECT
    source_namespace.nspname AS source_schema,
    source_table.relname AS source_table,
    constraint_info.conname AS foreign_key_name,
    target_namespace.nspname AS referenced_schema,
    target_table.relname AS referenced_table,
    pg_get_constraintdef(constraint_info.oid) AS definition,
    constraint_info.convalidated AS is_validated
FROM pg_constraint constraint_info
JOIN pg_class source_table
    ON source_table.oid = constraint_info.conrelid
JOIN pg_namespace source_namespace
    ON source_namespace.oid = source_table.relnamespace
JOIN pg_class target_table
    ON target_table.oid = constraint_info.confrelid
JOIN pg_namespace target_namespace
    ON target_namespace.oid = target_table.relnamespace
WHERE source_namespace.nspname IN (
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
AND constraint_info.contype = 'f'
ORDER BY
    source_namespace.nspname,
    source_table.relname,
    constraint_info.conname;

-- ---------------------------------------------------------------------------
-- 8. Unique and CHECK constraint verification
-- ---------------------------------------------------------------------------

SELECT
    namespace.nspname AS schema_name,
    relation.relname AS table_name,
    constraint_info.conname AS constraint_name,
    CASE constraint_info.contype
        WHEN 'u' THEN 'UNIQUE'
        WHEN 'c' THEN 'CHECK'
    END AS constraint_type,
    pg_get_constraintdef(constraint_info.oid) AS definition,
    constraint_info.convalidated AS is_validated
FROM pg_constraint constraint_info
JOIN pg_class relation
    ON relation.oid = constraint_info.conrelid
JOIN pg_namespace namespace
    ON namespace.oid = relation.relnamespace
WHERE namespace.nspname IN (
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
AND constraint_info.contype IN ('u', 'c')
ORDER BY
    namespace.nspname,
    relation.relname,
    constraint_info.conname;

-- ---------------------------------------------------------------------------
-- 9. Unvalidated constraint detection
-- ---------------------------------------------------------------------------

SELECT
    namespace.nspname AS schema_name,
    relation.relname AS table_name,
    constraint_info.conname AS constraint_name,
    constraint_info.contype AS constraint_type,
    pg_get_constraintdef(constraint_info.oid) AS definition
FROM pg_constraint constraint_info
JOIN pg_class relation
    ON relation.oid = constraint_info.conrelid
JOIN pg_namespace namespace
    ON namespace.oid = relation.relnamespace
WHERE namespace.nspname IN (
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
AND NOT constraint_info.convalidated
ORDER BY namespace.nspname, relation.relname;

-- ---------------------------------------------------------------------------
-- 10. Invalid and incomplete index detection
-- ---------------------------------------------------------------------------

SELECT
    namespace.nspname AS schema_name,
    table_relation.relname AS table_name,
    index_relation.relname AS index_name,
    index_info.indisvalid AS is_valid,
    index_info.indisready AS is_ready,
    index_info.indislive AS is_live,
    pg_get_indexdef(index_relation.oid) AS index_definition
FROM pg_index index_info
JOIN pg_class table_relation
    ON table_relation.oid = index_info.indrelid
JOIN pg_class index_relation
    ON index_relation.oid = index_info.indexrelid
JOIN pg_namespace namespace
    ON namespace.oid = table_relation.relnamespace
WHERE namespace.nspname IN (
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
AND (
    NOT index_info.indisvalid
    OR NOT index_info.indisready
    OR NOT index_info.indislive
)
ORDER BY namespace.nspname, table_relation.relname;

-- ---------------------------------------------------------------------------
-- 11. Tables without primary keys
-- ---------------------------------------------------------------------------

SELECT
    namespace.nspname AS schema_name,
    relation.relname AS table_name
FROM pg_class relation
JOIN pg_namespace namespace
    ON namespace.oid = relation.relnamespace
WHERE namespace.nspname IN (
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
AND relation.relkind IN ('r', 'p')
AND NOT EXISTS (
    SELECT 1
    FROM pg_constraint constraint_info
    WHERE constraint_info.conrelid = relation.oid
      AND constraint_info.contype = 'p'
)
ORDER BY namespace.nspname, relation.relname;

-- ---------------------------------------------------------------------------
-- 12. Trigger verification
-- ---------------------------------------------------------------------------

SELECT
    trigger_namespace.nspname AS schema_name,
    table_relation.relname AS table_name,
    trigger_info.tgname AS trigger_name,
    trigger_info.tgenabled AS enabled_status,
    trigger_info.tgisinternal AS is_internal,
    pg_get_triggerdef(trigger_info.oid, TRUE) AS trigger_definition
FROM pg_trigger trigger_info
JOIN pg_class table_relation
    ON table_relation.oid = trigger_info.tgrelid
JOIN pg_namespace trigger_namespace
    ON trigger_namespace.oid = table_relation.relnamespace
WHERE trigger_namespace.nspname IN (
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
AND NOT trigger_info.tgisinternal
ORDER BY
    trigger_namespace.nspname,
    table_relation.relname,
    trigger_info.tgname;

-- ---------------------------------------------------------------------------
-- 13. Common function verification
-- ---------------------------------------------------------------------------

WITH expected_functions(function_name, identity_arguments) AS (
    VALUES
        ('normalize_email', 'p_email text'),
        ('normalize_phone', 'p_phone text'),
        ('slugify', 'p_value text'),
        ('try_bigint', 'p_value text'),
        ('try_uuid', 'p_value text'),
        ('current_actor_id', ''),
        ('current_request_id', ''),
        ('current_correlation_id', ''),
        ('jsonb_object_or_empty', 'p_value jsonb'),
        ('touch_updated_at', ''),
        ('set_created_updated_at', ''),
        ('set_updated_at', ''),
        ('prevent_created_at_change', ''),
        ('prevent_id_change', ''),
        ('prevent_hard_delete', ''),
        ('set_soft_delete_timestamp', ''),
        ('validate_jsonb_object', '')
)
SELECT
    expected.function_name,
    expected.identity_arguments,
    CASE
        WHEN function_info.oid IS NULL THEN 'MISSING'
        ELSE 'PRESENT'
    END AS verification_status,
    CASE
        WHEN function_info.oid IS NOT NULL
        THEN pg_get_function_result(function_info.oid)
        ELSE NULL
    END AS return_type
FROM expected_functions expected
LEFT JOIN pg_namespace namespace
    ON namespace.nspname = 'public'
LEFT JOIN pg_proc function_info
    ON function_info.pronamespace = namespace.oid
   AND function_info.proname = expected.function_name
   AND pg_get_function_identity_arguments(function_info.oid)
       = expected.identity_arguments
ORDER BY expected.function_name;

-- ---------------------------------------------------------------------------
-- 14. ENUM type verification
-- ---------------------------------------------------------------------------

SELECT
    namespace.nspname AS schema_name,
    type_info.typname AS enum_name,
    STRING_AGG(
        enum_value.enumlabel,
        ', ' ORDER BY enum_value.enumsortorder
    ) AS enum_values
FROM pg_type type_info
JOIN pg_namespace namespace
    ON namespace.oid = type_info.typnamespace
JOIN pg_enum enum_value
    ON enum_value.enumtypid = type_info.oid
WHERE namespace.nspname IN (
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
GROUP BY namespace.nspname, type_info.typname
ORDER BY namespace.nspname, type_info.typname;

-- ---------------------------------------------------------------------------
-- 15. DOMAIN type verification
-- ---------------------------------------------------------------------------

SELECT
    namespace.nspname AS schema_name,
    type_info.typname AS domain_name,
    format_type(
        type_info.typbasetype,
        type_info.typtypmod
    ) AS base_type,
    type_info.typnotnull AS not_null,
    type_info.typdefault AS default_value
FROM pg_type type_info
JOIN pg_namespace namespace
    ON namespace.oid = type_info.typnamespace
WHERE type_info.typtype = 'd'
  AND namespace.nspname IN (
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
ORDER BY namespace.nspname, type_info.typname;

-- ---------------------------------------------------------------------------
-- 16. Migration tracking verification
-- ---------------------------------------------------------------------------

SELECT
    CASE
        WHEN to_regclass('public.schema_migrations') IS NULL
        THEN 'MIGRATION TRACKING TABLE MISSING'
        ELSE 'MIGRATION TRACKING TABLE PRESENT'
    END AS migration_tracking_status;

-- The following query runs only if the migration history table exists.

DO $$
DECLARE
    migration_table_exists BOOLEAN;
BEGIN
    migration_table_exists :=
        to_regclass('public.schema_migrations') IS NOT NULL;

    IF migration_table_exists THEN
        RAISE NOTICE
            'Migration tracking table is available. Inspecting migration history.';
    ELSE
        RAISE WARNING
            'Migration tracking table is missing. Run the approved bootstrap process.';
    END IF;
END;
$$;

-- This query returns migration history only when the table exists.
-- Dynamic SQL avoids referencing a missing table at parse time.

DO $$
BEGIN
    IF to_regclass('public.schema_migrations') IS NOT NULL THEN
        EXECUTE $query$
            SELECT
                status,
                COUNT(*) AS migration_count
            FROM public.schema_migrations
            GROUP BY status
            ORDER BY status
        $query$;
    END IF;
END;
$$;

-- Detailed migration history, when available.
DO $$
BEGIN
    IF to_regclass('public.schema_migrations') IS NOT NULL THEN
        EXECUTE $query$
            SELECT
                version,
                migration_name,
                filename,
                status,
                started_at,
                finished_at,
                execution_duration_ms
            FROM public.schema_migrations
            ORDER BY version
        $query$;
    END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 17. Schema privilege verification
-- ---------------------------------------------------------------------------

SELECT
    namespace.nspname AS schema_name,
    role_info.rolname AS role_name,
    has_schema_privilege(
        role_info.oid,
        namespace.oid,
        'USAGE'
    ) AS has_usage,
    has_schema_privilege(
        role_info.oid,
        namespace.oid,
        'CREATE'
    ) AS has_create
FROM pg_namespace namespace
CROSS JOIN pg_roles role_info
WHERE namespace.nspname IN (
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
AND role_info.rolname IN (
    current_user,
    session_user,
    'PUBLIC'
)
ORDER BY namespace.nspname, role_info.rolname;

-- ---------------------------------------------------------------------------
-- 18. Database object summary
-- ---------------------------------------------------------------------------

SELECT
    namespace.nspname AS schema_name,
    COUNT(*) FILTER (
        WHERE relation.relkind IN ('r', 'p')
    ) AS tables,
    COUNT(*) FILTER (
        WHERE relation.relkind = 'v'
    ) AS views,
    COUNT(*) FILTER (
        WHERE relation.relkind = 'm'
    ) AS materialized_views,
    COUNT(*) FILTER (
        WHERE relation.relkind = 'S'
    ) AS sequences,
    COUNT(*) FILTER (
        WHERE relation.relkind = 'i'
    ) AS indexes
FROM pg_namespace namespace
LEFT JOIN pg_class relation
    ON relation.relnamespace = namespace.oid
WHERE namespace.nspname IN (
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
GROUP BY namespace.nspname
ORDER BY namespace.nspname;

COMMIT;

-- =============================================================================
-- END OF SCHEMA VERIFICATION
--
-- INTERPRETATION
--
-- PRESENT:
--   The inspected object exists.
--
-- MISSING:
--   The inspected object is absent. Determine whether its migration is
--   expected to have been applied before treating this as a failure.
--
-- INVALID:
--   An index or constraint requires investigation.
--
-- UNVALIDATED:
--   Existing data has not been fully validated against the constraint.
--
-- SECURITY:
--   Schema privilege results require review against the deployment role
--   model. Do not grant privileges automatically from this report.
--
-- This script is diagnostic. It does not repair schema inconsistencies.
-- =============================================================================
