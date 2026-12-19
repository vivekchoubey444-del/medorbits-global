-- =============================================================================
-- MEDORBITS GLOBAL
-- File: database/postgresql/migrations/002_password_reset_tokens.sql
-- Version: 1.1.0
-- Database: PostgreSQL 14+
-- Purpose: Secure one-time password reset tokens
--
-- Depends on:
--   001_identity_payments.sql
--
-- Security:
--   - Store token hashes only, never raw reset tokens.
--   - Tokens must be random, single-use and time-limited.
--   - Validate and consume tokens transactionally.
-- =============================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS medorbits;

SET LOCAL search_path TO medorbits, public;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id BIGINT NOT NULL,

    token_hash CHAR(64) NOT NULL,

    expires_at TIMESTAMPTZ NOT NULL,

    consumed_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_password_reset_token_hash
        UNIQUE (token_hash),

    CONSTRAINT fk_password_reset_user
        FOREIGN KEY (user_id)
        REFERENCES users (id)
        ON DELETE CASCADE,

    CONSTRAINT chk_password_reset_token_hash
        CHECK (token_hash ~ '^[0-9a-fA-F]{64}$'),

    CONSTRAINT chk_password_reset_expiry
        CHECK (expires_at > created_at),

    CONSTRAINT chk_password_reset_consumption
        CHECK (consumed_at IS NULL OR consumed_at >= created_at)
);

-- Efficient lookup of active reset tokens for a user.
CREATE INDEX IF NOT EXISTS password_reset_user_expiry_idx
    ON password_reset_tokens (user_id, expires_at)
    WHERE consumed_at IS NULL;

-- Efficient cleanup of expired tokens.
CREATE INDEX IF NOT EXISTS password_reset_expiry_idx
    ON password_reset_tokens (expires_at);

-- Migration tracking.
INSERT INTO schema_migrations (version, description)
VALUES (
    '002_password_reset_tokens',
    'Secure one-time password reset tokens'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;

-- =============================================================================
-- END OF MIGRATION
-- =============================================================================
