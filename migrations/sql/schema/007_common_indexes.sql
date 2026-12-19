-- =============================================================================
-- MedOrbits Global
-- File: /migrations/sql/schema/007_common_indexes.sql
-- Version: 1.0.0
-- Database: PostgreSQL
--
-- PURPOSE
--   Inspect common index coverage and document recommended index patterns.
--
-- DEPENDENCIES
--   PostgreSQL 12+
--   Existing MedOrbits Global schema migrations.
--
-- IMPORTANT
--   - Reference and diagnostic script, not a numbered production migration.
--   - Existing migrations 001-020 already define many indexes.
--   - This script does not create duplicate indexes.
--   - Review query plans before adding indexes.
--   - CREATE INDEX CONCURRENTLY must run outside a transaction block.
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
-- 2. Verify important application tables
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    table_name TEXT;
    expected_tables TEXT[] := ARRAY[
        'users',
        'roles',
        'permissions',
        'user_roles',
        'colleges',
        'universities',
        'applications',
        'documents',
        'employers',
        'jobs',
        'payments',
        'subscriptions',
        'notifications',
        'audit_logs',
        'counselling_sessions',
        'counselling_feedback',
        'counselling_resources',
        'counselling_conversations',
        'counselling_messages'
    ];
BEGIN
    FOREACH table_name IN ARRAY expected_tables
    LOOP
        IF to_regclass(
            format('%I.%I', 'public', table_name)
        ) IS NULL THEN
            RAISE NOTICE
                'Table public.% is not present. It may belong to a migration not yet applied.',
                table_name;
        END IF;
    END LOOP;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Inspect existing indexes
-- ---------------------------------------------------------------------------

CREATE TEMPORARY TABLE IF NOT EXISTS medorbits_index_inventory (
    schema_name TEXT NOT NULL,
    table_name TEXT NOT NULL,
    index_name TEXT NOT NULL,
    index_definition TEXT NOT NULL,
    is_unique BOOLEAN NOT NULL,
    is_primary BOOLEAN NOT NULL,
    is_valid BOOLEAN NOT NULL,
    is_ready BOOLEAN NOT NULL,
    index_size TEXT,
    PRIMARY KEY (schema_name, table_name, index_name)
) ON COMMIT DROP;

TRUNCATE TABLE medorbits_index_inventory;

INSERT INTO medorbits_index_inventory (
    schema_name,
    table_name,
    index_name,
    index_definition,
    is_unique,
    is_primary,
    is_valid,
    is_ready,
    index_size
)
SELECT
    ns.nspname,
    tbl.relname,
    idx.relname,
    pg_get_indexdef(idx.oid),
    ix.indisunique,
    ix.indisprimary,
    ix.indisvalid,
    ix.indisready,
    pg_size_pretty(pg_relation_size(idx.oid))
FROM pg_index ix
JOIN pg_class tbl
    ON tbl.oid = ix.indrelid
JOIN pg_class idx
    ON idx.oid = ix.indexrelid
JOIN pg_namespace ns
    ON ns.oid = tbl.relnamespace
WHERE ns.nspname = 'public'
  AND tbl.relkind IN ('r', 'p');

-- ---------------------------------------------------------------------------
-- 4. Verify primary key and unique index health
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    invalid_count INTEGER;
BEGIN
    SELECT COUNT(*)
    INTO invalid_count
    FROM pg_index ix
    JOIN pg_class tbl
        ON tbl.oid = ix.indrelid
    JOIN pg_namespace ns
        ON ns.oid = tbl.relnamespace
    WHERE ns.nspname = 'public'
      AND (
          NOT ix.indisvalid
          OR NOT ix.indisready
      );

    IF invalid_count > 0 THEN
        RAISE WARNING
            'Found % invalid or not-ready indexes in public. Review before production deployment.',
            invalid_count;
    END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Identify tables without indexes
-- ---------------------------------------------------------------------------

SELECT
    ns.nspname AS schema_name,
    tbl.relname AS table_name,
    pg_size_pretty(pg_total_relation_size(tbl.oid)) AS total_size
FROM pg_class tbl
JOIN pg_namespace ns
    ON ns.oid = tbl.relnamespace
WHERE ns.nspname = 'public'
  AND tbl.relkind IN ('r', 'p')
  AND NOT EXISTS (
      SELECT 1
      FROM pg_index ix
      WHERE ix.indrelid = tbl.oid
  )
ORDER BY pg_total_relation_size(tbl.oid) DESC;

-- ---------------------------------------------------------------------------
-- 6. Display current index inventory
-- ---------------------------------------------------------------------------

SELECT
    schema_name,
    table_name,
    index_name,
    is_primary,
    is_unique,
    is_valid,
    is_ready,
    index_size,
    index_definition
FROM medorbits_index_inventory
ORDER BY
    table_name,
    is_primary DESC,
    is_unique DESC,
    index_name;

-- ---------------------------------------------------------------------------
-- 7. Identify potentially unused indexes
-- ---------------------------------------------------------------------------

-- Statistics are cumulative since the last statistics reset.
-- Zero scans do not automatically mean an index is unnecessary.
-- Primary key and unique indexes must not be removed based on this report.

SELECT
    schemaname AS schema_name,
    relname AS table_name,
    indexrelname AS index_name,
    idx_scan,
    idx_tup_read,
    idx_tup_fetch,
    pg_size_pretty(pg_relation_size(indexrelid)) AS index_size
FROM pg_stat_user_indexes
WHERE schemaname = 'public'
ORDER BY
    idx_scan ASC,
    pg_relation_size(indexrelid) DESC;

-- ---------------------------------------------------------------------------
-- 8. Identify duplicate index definitions
-- ---------------------------------------------------------------------------

-- This is a candidate report, not proof that two indexes are redundant.
-- Different predicates, collations, operator classes, and included columns
-- can make similar-looking indexes serve different purposes.

SELECT
    ns.nspname AS schema_name,
    tbl.relname AS table_name,
    pg_get_indexdef(ix.indexrelid) AS index_definition,
    COUNT(*) AS matching_definition_count,
    STRING_AGG(idx.relname, ', ' ORDER BY idx.relname) AS index_names
FROM pg_index ix
JOIN pg_class tbl
    ON tbl.oid = ix.indrelid
JOIN pg_class idx
    ON idx.oid = ix.indexrelid
JOIN pg_namespace ns
    ON ns.oid = tbl.relnamespace
WHERE ns.nspname = 'public'
GROUP BY
    ns.nspname,
    tbl.relname,
    pg_get_indexdef(ix.indexrelid)
HAVING COUNT(*) > 1
ORDER BY
    tbl.relname,
    matching_definition_count DESC;

-- ---------------------------------------------------------------------------
-- 9. Report indexes on important MedOrbits tables
-- ---------------------------------------------------------------------------

SELECT
    table_name,
    COUNT(*) AS total_indexes,
    COUNT(*) FILTER (WHERE is_primary) AS primary_indexes,
    COUNT(*) FILTER (WHERE is_unique) AS unique_indexes,
    COUNT(*) FILTER (WHERE NOT is_valid) AS invalid_indexes
FROM medorbits_index_inventory
GROUP BY table_name
ORDER BY table_name;

-- ---------------------------------------------------------------------------
-- 10. Verify expected index inventory
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    inventory_count INTEGER;
BEGIN
    SELECT COUNT(*)
    INTO inventory_count
    FROM medorbits_index_inventory;

    RAISE NOTICE
        'MedOrbits index inventory completed. Indexes inspected: %.',
        inventory_count;
END;
$$;

COMMIT;

-- ---------------------------------------------------------------------------
-- 11. Additional diagnostic queries
-- ---------------------------------------------------------------------------

-- Table-level sequential scan and index scan statistics.
-- Use these statistics alongside query plans and workload information.

SELECT
    schemaname AS schema_name,
    relname AS table_name,
    seq_scan,
    seq_tup_read,
    idx_scan,
    idx_tup_fetch,
    n_live_tup,
    n_dead_tup
FROM pg_stat_user_tables
WHERE schemaname = 'public'
ORDER BY
    seq_scan DESC,
    seq_tup_read DESC;

-- Index size overview.

SELECT
    schemaname AS schema_name,
    relname AS table_name,
    indexrelname AS index_name,
    pg_size_pretty(pg_relation_size(indexrelid)) AS index_size
FROM pg_stat_user_indexes
WHERE schemaname = 'public'
ORDER BY pg_relation_size(indexrelid) DESC;
