-- =============================================================================
-- MedOrbits Global
-- File: /migrations/sql/schema/008_constraints.sql
-- Version: 1.0.0
-- Database: PostgreSQL
--
-- PURPOSE
--   Inspect and validate database integrity constraints.
--
-- DEPENDENCIES
--   PostgreSQL 12+
--   Existing MedOrbits Global schema migrations.
--
-- IMPORTANT
--   - Reference and diagnostic script, not a production migration.
--   - Does not modify existing tables or constraints.
--   - Existing migrations 001-020 remain authoritative.
--   - Missing constraints must be introduced through reviewed migrations.
--   - Application-level authorization and business rules remain necessary.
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
-- 2. Required table inventory
-- ---------------------------------------------------------------------------

CREATE TEMPORARY TABLE medorbits_constraint_targets (
    table_name TEXT PRIMARY KEY,
    module_name TEXT NOT NULL,
    required BOOLEAN NOT NULL DEFAULT FALSE
) ON COMMIT DROP;

INSERT INTO medorbits_constraint_targets (
    table_name,
    module_name,
    required
)
VALUES
    ('users', 'Identity', TRUE),
    ('roles', 'RBAC', TRUE),
    ('permissions', 'RBAC', TRUE),
    ('user_roles', 'RBAC', TRUE),
    ('role_permissions', 'RBAC', TRUE),
    ('universities', 'Education', TRUE),
    ('colleges', 'Education', TRUE),
    ('applications', 'Admissions', TRUE),
    ('application_status_history', 'Admissions', TRUE),
    ('documents', 'Documents', TRUE),
    ('document_versions', 'Documents', TRUE),
    ('employers', 'Recruitment', TRUE),
    ('employer_users', 'Recruitment', TRUE),
    ('jobs', 'Recruitment', TRUE),
    ('job_categories', 'Recruitment', TRUE),
    ('subscription_plans', 'Billing', TRUE),
    ('subscriptions', 'Billing', TRUE),
    ('payments', 'Billing', TRUE),
    ('payment_refunds', 'Billing', TRUE),
    ('notifications', 'Notifications', TRUE),
    ('notification_deliveries', 'Notifications', TRUE),
    ('audit_logs', 'Audit', TRUE),
    ('security_events', 'Audit', TRUE),
    ('counselling_sessions', 'Counselling', TRUE),
    ('counselling_feedback', 'Counselling', TRUE),
    ('counselling_resources', 'Counselling', TRUE),
    ('counselling_conversations', 'Communication', TRUE),
    ('counselling_messages', 'Communication', TRUE);

-- ---------------------------------------------------------------------------
-- 3. Verify required tables
-- ---------------------------------------------------------------------------

SELECT
    t.module_name,
    t.table_name,
    CASE
        WHEN to_regclass(
            format('%I.%I', 'public', t.table_name)
        ) IS NULL THEN 'MISSING'
        ELSE 'PRESENT'
    END AS table_status,
    t.required
FROM medorbits_constraint_targets t
ORDER BY t.module_name, t.table_name;

-- ---------------------------------------------------------------------------
-- 4. Inspect primary key constraints
-- ---------------------------------------------------------------------------

SELECT
    ns.nspname AS schema_name,
    tbl.relname AS table_name,
    con.conname AS constraint_name,
    pg_get_constraintdef(con.oid) AS definition,
    CASE
        WHEN con.contype = 'p' THEN 'PRIMARY KEY'
        ELSE con.contype::TEXT
    END AS constraint_type,
    con.convalidated AS is_validated
FROM pg_constraint con
JOIN pg_class tbl
    ON tbl.oid = con.conrelid
JOIN pg_namespace ns
    ON ns.oid = tbl.relnamespace
WHERE ns.nspname = 'public'
  AND con.contype = 'p'
ORDER BY tbl.relname;

-- ---------------------------------------------------------------------------
-- 5. Inspect foreign key constraints
-- ---------------------------------------------------------------------------

SELECT
    source_ns.nspname AS source_schema,
    source_table.relname AS source_table,
    con.conname AS constraint_name,
    target_ns.nspname AS referenced_schema,
    target_table.relname AS referenced_table,
    pg_get_constraintdef(con.oid) AS definition,
    con.convalidated AS is_validated
FROM pg_constraint con
JOIN pg_class source_table
    ON source_table.oid = con.conrelid
JOIN pg_namespace source_ns
    ON source_ns.oid = source_table.relnamespace
JOIN pg_class target_table
    ON target_table.oid = con.confrelid
JOIN pg_namespace target_ns
    ON target_ns.oid = target_table.relnamespace
WHERE source_ns.nspname = 'public'
  AND con.contype = 'f'
ORDER BY source_table.relname, con.conname;

-- ---------------------------------------------------------------------------
-- 6. Inspect UNIQUE constraints
-- ---------------------------------------------------------------------------

SELECT
    ns.nspname AS schema_name,
    tbl.relname AS table_name,
    con.conname AS constraint_name,
    pg_get_constraintdef(con.oid) AS definition,
    con.convalidated AS is_validated
FROM pg_constraint con
JOIN pg_class tbl
    ON tbl.oid = con.conrelid
JOIN pg_namespace ns
    ON ns.oid = tbl.relnamespace
WHERE ns.nspname = 'public'
  AND con.contype = 'u'
ORDER BY tbl.relname, con.conname;

-- ---------------------------------------------------------------------------
-- 7. Inspect CHECK constraints
-- ---------------------------------------------------------------------------

SELECT
    ns.nspname AS schema_name,
    tbl.relname AS table_name,
    con.conname AS constraint_name,
    pg_get_constraintdef(con.oid) AS definition,
    con.convalidated AS is_validated
FROM pg_constraint con
JOIN pg_class tbl
    ON tbl.oid = con.conrelid
JOIN pg_namespace ns
    ON ns.oid = tbl.relnamespace
WHERE ns.nspname = 'public'
  AND con.contype = 'c'
ORDER BY tbl.relname, con.conname;

-- ---------------------------------------------------------------------------
-- 8. Identify unvalidated constraints
-- ---------------------------------------------------------------------------

SELECT
    ns.nspname AS schema_name,
    tbl.relname AS table_name,
    con.conname AS constraint_name,
    con.contype AS constraint_type,
    pg_get_constraintdef(con.oid) AS definition
FROM pg_constraint con
JOIN pg_class tbl
    ON tbl.oid = con.conrelid
JOIN pg_namespace ns
    ON ns.oid = tbl.relnamespace
WHERE ns.nspname = 'public'
  AND NOT con.convalidated
ORDER BY tbl.relname, con.conname;

-- ---------------------------------------------------------------------------
-- 9. Identify tables without primary keys
-- ---------------------------------------------------------------------------

SELECT
    ns.nspname AS schema_name,
    tbl.relname AS table_name
FROM pg_class tbl
JOIN pg_namespace ns
    ON ns.oid = tbl.relnamespace
WHERE ns.nspname = 'public'
  AND tbl.relkind IN ('r', 'p')
  AND NOT EXISTS (
      SELECT 1
      FROM pg_constraint con
      WHERE con.conrelid = tbl.oid
        AND con.contype = 'p'
  )
ORDER BY tbl.relname;

-- ---------------------------------------------------------------------------
-- 10. Inspect foreign keys without supporting indexes
-- ---------------------------------------------------------------------------

-- PostgreSQL does not automatically create indexes on referencing columns.
-- This report identifies foreign keys whose complete column list is not
-- covered by the leading columns of an index.

SELECT
    source_ns.nspname AS schema_name,
    source_table.relname AS table_name,
    con.conname AS foreign_key_name,
    pg_get_constraintdef(con.oid) AS foreign_key_definition
FROM pg_constraint con
JOIN pg_class source_table
    ON source_table.oid = con.conrelid
JOIN pg_namespace source_ns
    ON source_ns.oid = source_table.relnamespace
WHERE source_ns.nspname = 'public'
  AND con.contype = 'f'
  AND NOT EXISTS (
      SELECT 1
      FROM pg_index ix
      WHERE ix.indrelid = con.conrelid
        AND ix.indisvalid
        AND ix.indisready
        AND ix.indpred IS NULL
        AND ix.indexprs IS NULL
        AND ix.indnkeyatts >= con.conkey::INT2VECTOR::TEXT::INT
  )
ORDER BY source_table.relname, con.conname;

-- ---------------------------------------------------------------------------
-- 11. Inspect constraints on important platform tables
-- ---------------------------------------------------------------------------

SELECT
    target.module_name,
    target.table_name,
    con.conname AS constraint_name,
    CASE con.contype
        WHEN 'p' THEN 'PRIMARY KEY'
        WHEN 'f' THEN 'FOREIGN KEY'
        WHEN 'u' THEN 'UNIQUE'
        WHEN 'c' THEN 'CHECK'
        WHEN 'x' THEN 'EXCLUSION'
        ELSE con.contype::TEXT
    END AS constraint_type,
    pg_get_constraintdef(con.oid) AS definition,
    con.convalidated AS is_validated
FROM medorbits_constraint_targets target
JOIN pg_class tbl
    ON tbl.relname = target.table_name
JOIN pg_namespace ns
    ON ns.oid = tbl.relnamespace
   AND ns.nspname = 'public'
JOIN pg_constraint con
    ON con.conrelid = tbl.oid
ORDER BY
    target.module_name,
    target.table_name,
    constraint_type,
    con.conname;

-- ---------------------------------------------------------------------------
-- 12. Constraint inventory summary
-- ---------------------------------------------------------------------------

SELECT
    ns.nspname AS schema_name,
    tbl.relname AS table_name,
    COUNT(*) FILTER (WHERE con.contype = 'p') AS primary_keys,
    COUNT(*) FILTER (WHERE con.contype = 'f') AS foreign_keys,
    COUNT(*) FILTER (WHERE con.contype = 'u') AS unique_constraints,
    COUNT(*) FILTER (WHERE con.contype = 'c') AS check_constraints,
    COUNT(*) FILTER (WHERE NOT con.convalidated) AS unvalidated_constraints
FROM pg_class tbl
JOIN pg_namespace ns
    ON ns.oid = tbl.relnamespace
LEFT JOIN pg_constraint con
    ON con.conrelid = tbl.oid
WHERE ns.nspname = 'public'
  AND tbl.relkind IN ('r', 'p')
GROUP BY ns.nspname, tbl.relname
ORDER BY tbl.relname;

-- ---------------------------------------------------------------------------
-- 13. Report missing required tables
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    missing_tables TEXT;
BEGIN
    SELECT STRING_AGG(table_name, ', ' ORDER BY table_name)
    INTO missing_tables
    FROM medorbits_constraint_targets target
    WHERE target.required
      AND to_regclass(
          format('%I.%I', 'public', target.table_name)
      ) IS NULL;

    IF missing_tables IS NOT NULL THEN
        RAISE NOTICE
            'Some expected tables are not installed yet: %',
            missing_tables;
    ELSE
        RAISE NOTICE
            'All required constraint-audit target tables are present.';
    END IF;
END;
$$;

COMMIT;

-- ---------------------------------------------------------------------------
-- 14. Operational constraint policy
-- ---------------------------------------------------------------------------

-- Recommended review areas:
--
-- A. Identity
--    - Unique normalized email.
--    - Valid role references.
--    - Appropriate account status constraints.
--
-- B. Education
--    - College-to-university references.
--    - Valid geographic coordinates.
--    - Stable institutional identifiers.
--
-- C. Admissions
--    - Application ownership.
--    - Valid application workflow statuses.
--    - Application number uniqueness.
--
-- D. Documents
--    - Applicant and application relationship consistency.
--    - Document version uniqueness.
--    - File metadata and verification status validation.
--
-- E. Recruitment
--    - Employer membership relationships.
--    - Valid job category references.
--    - Salary and vacancy validation.
--
-- F. Billing
--    - Payment reference uniqueness.
--    - Non-negative amounts.
--    - Refund amount and payment consistency.
--
-- G. Counselling
--    - Session participant relationships.
--    - Valid appointment time ranges.
--    - Feedback and complaint ownership.
--
-- H. Communication
--    - Conversation participant membership.
--    - Message-to-conversation relationships.
--    - Read receipt ownership.
--
-- NOTE:
--    Cross-table business rules frequently require transactional backend
--    validation or carefully designed database triggers. A foreign key alone
--    cannot prove that two independently referenced records belong together.
-- =============================================================================
