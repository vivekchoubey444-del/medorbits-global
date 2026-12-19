-- =============================================================================
-- MedOrbits Global
-- File: /migrations/sql/data/001_seed_roles.sql
-- Version: 1.0.0
-- Database: PostgreSQL
--
-- PURPOSE
--   Seed the standard MedOrbits Global application roles.
--
-- DEPENDENCIES
--   001_create_users.sql
--   002_create_roles_permissions.sql
--
-- ROLES
--   student
--   counsellor
--   recruiter
--   institution
--   admin
--   super_admin
--
-- IMPORTANT
--   This is a reusable reference/seed script.
--   The production migration sequence remains the authoritative
--   mechanism for initial schema creation and role provisioning.
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Validate prerequisite table
-- ---------------------------------------------------------------------------

DO $$
BEGIN
    IF to_regclass('public.roles') IS NULL THEN
        RAISE EXCEPTION
            'Required table public.roles does not exist. Run migration 002 first.';
    END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Seed application roles
-- ---------------------------------------------------------------------------

INSERT INTO public.roles (
    name,
    slug,
    description,
    is_active,
    created_at,
    updated_at
)
SELECT
    seed.name,
    seed.slug,
    seed.description,
    TRUE,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM (
    VALUES
        (
            'Student',
            'student',
            'Standard role for students accessing admission, application, counselling, and student services.'
        ),
        (
            'Counsellor',
            'counsellor',
            'Role for authorized counsellors managing student guidance, appointments, and counselling workflows.'
        ),
        (
            'Recruiter',
            'recruiter',
            'Role for recruitment professionals managing employer activities and job opportunities.'
        ),
        (
            'Institution',
            'institution',
            'Role for authorized educational institutions managing institutional information and admission activities.'
        ),
        (
            'Administrator',
            'admin',
            'Administrative role for managing platform operations and authorized administrative workflows.'
        ),
        (
            'Super Administrator',
            'super_admin',
            'Highest-level administrative role with privileged platform management capabilities.'
        )
) AS seed(name, slug, description)
WHERE NOT EXISTS (
    SELECT 1
    FROM public.roles existing
    WHERE existing.slug = seed.slug
);

-- ---------------------------------------------------------------------------
-- 3. Verify seeded roles
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    expected_count INTEGER := 6;
    actual_count INTEGER;
BEGIN
    SELECT COUNT(*)
    INTO actual_count
    FROM public.roles
    WHERE slug IN (
        'student',
        'counsellor',
        'recruiter',
        'institution',
        'admin',
        'super_admin'
    );

    IF actual_count <> expected_count THEN
        RAISE EXCEPTION
            'Role seed verification failed. Expected %, found %.',
            expected_count,
            actual_count;
    END IF;
END;
$$;

COMMIT;

-- ---------------------------------------------------------------------------
-- 4. Display seeded role records
-- ---------------------------------------------------------------------------

SELECT
    id,
    name,
    slug,
    description,
    is_active,
    created_at,
    updated_at
FROM public.roles
WHERE slug IN (
    'student',
    'counsellor',
    'recruiter',
    'institution',
    'admin',
    'super_admin'
)
ORDER BY
    CASE slug
        WHEN 'student' THEN 1
        WHEN 'counsellor' THEN 2
        WHEN 'recruiter' THEN 3
        WHEN 'institution' THEN 4
        WHEN 'admin' THEN 5
        WHEN 'super_admin' THEN 6
        ELSE 7
    END;
