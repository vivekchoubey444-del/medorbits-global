-- =============================================================================
-- MEDORBITS GLOBAL
-- Migration: 003_backfill_user_roles.sql
-- Version: 003
-- Purpose: Backfill normalized user-role assignments.
-- Database: PostgreSQL
--
-- Dependencies:
--   001_create_users.sql
--   002_create_roles_permissions.sql
--
-- =============================================================================

BEGIN;

-- =============================================================================
-- 1. VALIDATE REQUIRED TABLES
-- =============================================================================

DO $$
BEGIN
    IF to_regclass('public.users') IS NULL THEN
        RAISE EXCEPTION 'Required table users does not exist.';
    END IF;

    IF to_regclass('public.roles') IS NULL THEN
        RAISE EXCEPTION 'Required table roles does not exist.';
    END IF;

    IF to_regclass('public.user_roles') IS NULL THEN
        RAISE EXCEPTION 'Required table user_roles does not exist.';
    END IF;
END;
$$;

-- =============================================================================
-- 2. VALIDATE EXISTING USER ROLE VALUES
-- =============================================================================

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM users u
        LEFT JOIN roles r
            ON r.name = LOWER(TRIM(u.role))
        WHERE u.role IS NULL
           OR LENGTH(TRIM(u.role)) = 0
           OR r.id IS NULL
    ) THEN
        RAISE EXCEPTION
            'Invalid or unmapped users.role values found. Resolve them before backfilling.';
    END IF;
END;
$$;

-- =============================================================================
-- 3. BACKFILL USER ROLE ASSIGNMENTS
-- =============================================================================

INSERT INTO user_roles (
    user_id,
    role_id,
    assigned_at
)
SELECT
    u.id,
    r.id,
    COALESCE(u.created_at, CURRENT_TIMESTAMP)
FROM users u
INNER JOIN roles r
    ON r.name = LOWER(TRIM(u.role))
WHERE NOT EXISTS (
    SELECT 1
    FROM user_roles ur
    WHERE ur.user_id = u.id
      AND ur.role_id = r.id
)
ON CONFLICT (user_id, role_id) DO NOTHING;

-- =============================================================================
-- 4. VALIDATE BACKFILL COMPLETENESS
-- =============================================================================

DO $$
DECLARE
    missing_count BIGINT;
BEGIN
    SELECT COUNT(*)
    INTO missing_count
    FROM users u
    INNER JOIN roles r
        ON r.name = LOWER(TRIM(u.role))
    LEFT JOIN user_roles ur
        ON ur.user_id = u.id
       AND ur.role_id = r.id
       AND ur.revoked_at IS NULL
       AND (
            ur.expires_at IS NULL
            OR ur.expires_at > CURRENT_TIMESTAMP
       )
    WHERE u.deleted_at IS NULL
      AND u.is_active = TRUE
      AND ur.id IS NULL;

    IF missing_count > 0 THEN
        RAISE EXCEPTION
            'User role backfill incomplete. Missing active assignments: %',
            missing_count;
    END IF;
END;
$$;

-- =============================================================================
-- 5. VERIFY ROLE ASSIGNMENT COUNTS
-- =============================================================================

CREATE TEMPORARY TABLE migration_003_role_audit
ON COMMIT DROP
AS
SELECT
    r.name AS role_name,
    COUNT(ur.id) AS assigned_users
FROM roles r
LEFT JOIN user_roles ur
    ON ur.role_id = r.id
   AND ur.revoked_at IS NULL
   AND (
        ur.expires_at IS NULL
        OR ur.expires_at > CURRENT_TIMESTAMP
   )
GROUP BY r.id, r.name;

-- =============================================================================
-- 6. MIGRATION DOCUMENTATION
-- =============================================================================

COMMENT ON TABLE user_roles IS
    'Normalized user-role assignments. Legacy users.role values are backfilled by migration 003.';

-- =============================================================================
-- 7. COMMIT
-- =============================================================================

COMMIT;

-- =============================================================================
-- 8. POST-MIGRATION VERIFICATION QUERY
-- =============================================================================

SELECT
    role_name,
    assigned_users
FROM migration_003_role_audit
ORDER BY role_name;

-- =============================================================================
-- END MIGRATION 003
-- =============================================================================
