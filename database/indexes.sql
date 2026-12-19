-- =============================================================================
-- MEDORBITS GLOBAL
-- File: database/indexes.sql
-- Version: 1.1.0
-- Database: PostgreSQL 14+
--
-- Purpose:
--   Additional performance indexes for the PostgreSQL schema.
--
-- Dependencies:
--   001_identity_payments.sql
--   002_password_reset_tokens.sql
--
-- IMPORTANT:
--   - Run after database/schema.sql.
--   - Existing migration indexes are not recreated.
--   - Do not mix with MySQL indexes or MongoDB indexes.
-- =============================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS medorbits;

SET LOCAL search_path TO medorbits, public;

-- =============================================================================
-- 1. ROLES
-- =============================================================================

-- Supports active role lookup and administrative role listings.
CREATE INDEX IF NOT EXISTS idx_roles_active_name
    ON roles (is_active, name);


-- =============================================================================
-- 2. PERMISSIONS
-- =============================================================================

-- Supports permission lookup by resource and action.
CREATE INDEX IF NOT EXISTS idx_permissions_resource_action
    ON permissions (resource, action);


-- =============================================================================
-- 3. USER ROLE ASSIGNMENTS
-- =============================================================================

-- Supports chronological role assignment history.
CREATE INDEX IF NOT EXISTS idx_user_roles_assigned_at
    ON user_roles (assigned_at DESC);


-- =============================================================================
-- 4. USER SESSIONS
-- =============================================================================

-- Supports session administration and chronological inspection.
CREATE INDEX IF NOT EXISTS idx_user_sessions_created_at
    ON user_sessions (created_at DESC);


-- =============================================================================
-- 5. PAYMENTS
-- =============================================================================

-- Supports global payment reporting and date-range queries.
CREATE INDEX IF NOT EXISTS idx_payments_created_at
    ON payments (created_at DESC);

-- Supports provider-specific payment reconciliation.
CREATE INDEX IF NOT EXISTS idx_payments_provider
    ON payments (provider)
    WHERE provider IS NOT NULL;


-- =============================================================================
-- 6. PAYMENT TRANSACTIONS
-- =============================================================================

-- Supports global transaction history and reporting.
CREATE INDEX IF NOT EXISTS idx_payment_transactions_created_at
    ON payment_transactions (created_at DESC);

-- Supports provider transaction reconciliation.
CREATE INDEX IF NOT EXISTS idx_payment_transactions_provider_status
    ON payment_transactions (provider, transaction_status);


-- =============================================================================
-- 7. PASSWORD RESET TOKENS
-- =============================================================================

-- Existing indexes are created by migration 002:
--   password_reset_user_expiry_idx
--   password_reset_expiry_idx
--
-- No duplicate indexes required.


-- =============================================================================
-- 8. PAYMENT IDEMPOTENCY
-- =============================================================================

-- Existing indexes are created by migration 001:
--   uq_payment_idempotency_user_key
--   idx_payment_idempotency_expiry
--
-- No duplicate indexes required.


-- =============================================================================
-- 9. EXISTING INDEXES PROVIDED BY MIGRATIONS
-- =============================================================================

-- USERS:
--   idx_users_account_status
--   idx_users_created_at
--   uq_users_email
--   uq_users_public_id
--
-- ROLES:
--   uq_roles_name
--
-- PERMISSIONS:
--   uq_permissions_name
--
-- ROLE PERMISSIONS:
--   idx_role_permissions_permission
--   PRIMARY KEY (role_id, permission_id)
--
-- USER ROLES:
--   idx_user_roles_role
--   PRIMARY KEY (user_id, role_id)
--
-- USER SESSIONS:
--   idx_user_sessions_user
--   idx_user_sessions_expiry
--   idx_user_sessions_active
--
-- PAYMENTS:
--   idx_payments_user
--   idx_payments_status
--   idx_payments_purpose
--   uq_payments_reference
--
-- PAYMENT TRANSACTIONS:
--   idx_payment_transactions_payment
--   idx_payment_transactions_status
--   uq_payment_provider_transaction
--
-- PASSWORD RESET TOKENS:
--   password_reset_user_expiry_idx
--   password_reset_expiry_idx


COMMIT;


-- =============================================================================
-- 10. POST-DEPLOYMENT MAINTENANCE
-- =============================================================================
-- Execute separately after deployment when appropriate.

ANALYZE medorbits.roles;
ANALYZE medorbits.permissions;
ANALYZE medorbits.user_roles;
ANALYZE medorbits.user_sessions;
ANALYZE medorbits.payments;
ANALYZE medorbits.payment_transactions;


-- =============================================================================
-- 11. INDEX INVENTORY
-- =============================================================================

SELECT
    schemaname,
    tablename,
    indexname,
    indexdef
FROM pg_indexes
WHERE schemaname = 'medorbits'
ORDER BY tablename, indexname;


-- =============================================================================
-- END OF INDEX DEFINITIONS
-- =============================================================================
