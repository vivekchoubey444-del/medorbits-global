-- =============================================================================
-- MEDORBITS GLOBAL
-- File: database/schema.sql
-- Version: 1.0.0
-- Database: PostgreSQL 14+
-- Purpose: Canonical PostgreSQL schema bootstrap
--
-- Migration files:
--   001_identity_payments.sql
--   002_password_reset_tokens.sql
--
-- Execute from the repository root using psql.
-- =============================================================================

\set ON_ERROR_STOP on

-- Create application schema.
CREATE SCHEMA IF NOT EXISTS medorbits;

-- Ensure required UUID generation support.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Apply migrations in numerical order.
\ir postgresql/migrations/001_identity_payments.sql
\ir postgresql/migrations/002_password_reset_tokens.sql

-- =============================================================================
-- SCHEMA VERIFICATION
-- =============================================================================

SELECT
    table_schema,
    table_name
FROM information_schema.tables
WHERE table_schema = 'medorbits'
  AND table_type = 'BASE TABLE'
ORDER BY table_name;

-- =============================================================================
-- MIGRATION VERIFICATION
-- =============================================================================

SELECT
    version,
    description,
    applied_at
FROM medorbits.schema_migrations
ORDER BY version;

-- =============================================================================
-- END
-- =============================================================================
