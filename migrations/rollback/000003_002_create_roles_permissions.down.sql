-- =============================================================================
-- MEDORBITS GLOBAL
-- File: /migrations/rollback/000003_002_create_roles_permissions.down.sql
-- Version: 1.0.0
--
-- ORIGINAL MIGRATION
--   /migrations/002_create_roles_permissions.sql
--
-- DATABASE VERSION
--   000003
--
-- DATABASE
--   PostgreSQL
--
-- PURPOSE
--   Roll back role-based access control (RBAC) schema.
--
-- REMOVES
--   - public.role_permissions
--   - public.user_roles
--   - public.permissions
--   - public.roles
--   - RBAC indexes and constraints
--   - Roles updated_at trigger
--   - Roles timestamp trigger function
--
-- SAFETY
--   - Does not use CASCADE.
--   - Dependent migrations must be rolled back first.
--   - Does not drop public.users.
--
-- RUNNER COMPATIBILITY
--   rollback.js owns the transaction.
--   No BEGIN, COMMIT, or ROLLBACK statements are included.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Validate RBAC objects
-- ---------------------------------------------------------------------------

DO $$
BEGIN
    IF to_regclass('public.role_permissions') IS NULL THEN
        RAISE NOTICE
            'public.role_permissions does not exist.';
    END IF;

    IF to_regclass('public.user_roles') IS NULL THEN
        RAISE NOTICE
            'public.user_roles does not exist.';
    END IF;

    IF to_regclass('public.permissions') IS NULL THEN
        RAISE NOTICE
            'public.permissions does not exist.';
    END IF;

    IF to_regclass('public.roles') IS NULL THEN
        RAISE NOTICE
            'public.roles does not exist.';
    END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Remove dependent RBAC tables first
--
-- Foreign key relationships:
--   role_permissions -> roles
--   role_permissions -> permissions
--   user_roles       -> roles
--   user_roles       -> users
--
-- public.users is retained because it belongs to migration 001.
-- ---------------------------------------------------------------------------

DROP TABLE IF EXISTS
    public.role_permissions;

DROP TABLE IF EXISTS
    public.user_roles;

-- ---------------------------------------------------------------------------
-- 3. Remove parent RBAC tables
-- ---------------------------------------------------------------------------

DROP TABLE IF EXISTS
    public.permissions;

DROP TABLE IF EXISTS
    public.roles;

-- ---------------------------------------------------------------------------
-- 4. Remove roles timestamp trigger function
-- ---------------------------------------------------------------------------

DROP FUNCTION IF EXISTS
    public.set_roles_updated_at();

-- ---------------------------------------------------------------------------
-- 5. Verify rollback
-- ---------------------------------------------------------------------------

DO $$
BEGIN
    IF to_regclass('public.role_permissions') IS NOT NULL THEN
        RAISE EXCEPTION
            'Rollback failed: role_permissions still exists.';
    END IF;

    IF to_regclass('public.user_roles') IS NOT NULL THEN
        RAISE EXCEPTION
            'Rollback failed: user_roles still exists.';
    END IF;

    IF to_regclass('public.permissions') IS NOT NULL THEN
        RAISE EXCEPTION
            'Rollback failed: permissions still exists.';
    END IF;

    IF to_regclass('public.roles') IS NOT NULL THEN
        RAISE EXCEPTION
            'Rollback failed: roles still exists.';
    END IF;

    IF to_regprocedure(
        'public.set_roles_updated_at()'
    ) IS NOT NULL THEN
        RAISE EXCEPTION
            'Rollback failed: set_roles_updated_at() still exists.';
    END IF;

    IF to_regclass('public.users') IS NULL THEN
        RAISE EXCEPTION
            'Unexpected state: public.users is missing.';
    END IF;

    RAISE NOTICE
        'RBAC schema rollback completed successfully.';
END;
$$;

-- =============================================================================
-- END OF RBAC ROLLBACK
-- =============================================================================
