-- =============================================================================
-- MedOrbits Global
-- File: /migrations/sql/data/002_seed_permissions.sql
-- Version: 1.0.0
-- Database: PostgreSQL
--
-- PURPOSE
--   Seed standardized application permissions.
--
-- DEPENDENCIES
--   002_create_roles_permissions.sql
--
-- REQUIRED TABLES
--   public.permissions
--
-- POLICY
--   - Permission slugs are canonical identifiers.
--   - Existing permission records are not overwritten.
--   - Role-to-permission assignments are managed separately.
--   - This script does not grant permissions to super_admin automatically.
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Validate prerequisite table
-- ---------------------------------------------------------------------------

DO $$
BEGIN
    IF to_regclass('public.permissions') IS NULL THEN
        RAISE EXCEPTION
            'Required table public.permissions does not exist. Run migration 002 first.';
    END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Seed permissions
-- ---------------------------------------------------------------------------

INSERT INTO public.permissions (
    name,
    slug,
    description,
    created_at,
    updated_at
)
SELECT
    seed.name,
    seed.slug,
    seed.description,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM (
    VALUES

    -- USERS AND PROFILES
    ('View Users', 'users.read',
     'View user accounts and authorized user information.'),
    ('Create Users', 'users.create',
     'Create new platform user accounts.'),
    ('Update Users', 'users.update',
     'Update authorized user account information.'),
    ('Delete Users', 'users.delete',
     'Delete or deactivate user accounts according to policy.'),
    ('Manage User Status', 'users.manage_status',
     'Activate, suspend, block, or restore user accounts.'),
    ('Manage User Roles', 'users.manage_roles',
     'Assign and revoke authorized user roles.'),
    ('View Profiles', 'profiles.read',
     'View authorized user profiles.'),
    ('Update Profiles', 'profiles.update',
     'Update authorized user profile information.'),

    -- ROLE-BASED ACCESS CONTROL
    ('View Roles', 'roles.read',
     'View platform roles.'),
    ('Create Roles', 'roles.create',
     'Create new platform roles.'),
    ('Update Roles', 'roles.update',
     'Modify existing role definitions.'),
    ('Delete Roles', 'roles.delete',
     'Delete eligible platform roles.'),
    ('View Permissions', 'permissions.read',
     'View available platform permissions.'),
    ('Create Permissions', 'permissions.create',
     'Create permission definitions.'),
    ('Update Permissions', 'permissions.update',
     'Modify permission definitions.'),
    ('Delete Permissions', 'permissions.delete',
     'Delete eligible permission definitions.'),
    ('Manage Role Permissions', 'permissions.manage_assignments',
     'Assign or revoke permissions for roles.'),

    -- COURSES AND EDUCATION
    ('View Courses', 'courses.read',
     'View published courses and education information.'),
    ('Create Courses', 'courses.create',
     'Create course records.'),
    ('Update Courses', 'courses.update',
     'Modify course information.'),
    ('Delete Courses', 'courses.delete',
     'Delete or archive eligible course records.'),
    ('Publish Courses', 'courses.publish',
     'Publish or unpublish course information.'),

    -- COLLEGES AND UNIVERSITIES
    ('View Colleges', 'colleges.read',
     'View college and institution information.'),
    ('Create Colleges', 'colleges.create',
     'Create college records.'),
    ('Update Colleges', 'colleges.update',
     'Modify college information.'),
    ('Delete Colleges', 'colleges.delete',
     'Delete or archive eligible college records.'),
    ('Verify Colleges', 'colleges.verify',
     'Verify institutional information and recognition records.'),
    ('Manage Universities', 'universities.manage',
     'Manage university information and institutional relationships.'),

    -- ADMISSIONS
    ('View Admissions', 'admissions.read',
     'View admission information and processes.'),
    ('Create Admissions', 'admissions.create',
     'Create admission process records.'),
    ('Update Admissions', 'admissions.update',
     'Update admission information and schedules.'),
    ('Manage Admission Notifications', 'admissions.manage_notifications',
     'Manage official admission-related notifications.'),

    -- APPLICATIONS
    ('View Applications', 'applications.read',
     'View authorized admission applications.'),
    ('Create Applications', 'applications.create',
     'Create admission applications.'),
    ('Update Applications', 'applications.update',
     'Modify authorized application information.'),
    ('Delete Applications', 'applications.delete',
     'Delete eligible application records.'),
    ('Review Applications', 'applications.review',
     'Review submitted admission applications.'),
    ('Approve Applications', 'applications.approve',
     'Approve applications according to workflow policy.'),
    ('Reject Applications', 'applications.reject',
     'Reject applications according to workflow policy.'),
    ('Assign Applications', 'applications.assign',
     'Assign applications to authorized staff members.'),
    ('Manage Application Status', 'applications.manage_status',
     'Manage permitted application workflow transitions.'),
    ('Export Applications', 'applications.export',
     'Export authorized application records.'),

    -- DOCUMENTS
    ('View Documents', 'documents.read',
     'View authorized applicant documents.'),
    ('Upload Documents', 'documents.create',
     'Upload applicant documents.'),
    ('Update Documents', 'documents.update',
     'Update document metadata and eligible records.'),
    ('Delete Documents', 'documents.delete',
     'Delete eligible document records.'),
    ('Verify Documents', 'documents.verify',
     'Verify applicant document authenticity and completeness.'),
    ('Download Documents', 'documents.download',
     'Download documents after authorization checks.'),

    -- COUNSELLING
    ('View Counselling Sessions', 'counselling.sessions.read',
     'View authorized counselling sessions.'),
    ('Create Counselling Sessions', 'counselling.sessions.create',
     'Schedule counselling sessions.'),
    ('Update Counselling Sessions', 'counselling.sessions.update',
     'Update counselling session details.'),
    ('Cancel Counselling Sessions', 'counselling.sessions.cancel',
     'Cancel eligible counselling sessions.'),
    ('Manage Counselling Availability', 'counselling.availability.manage',
     'Manage counsellor working hours, availability, and leave.'),
    ('View Counselling Notes', 'counselling.notes.read',
     'View counselling notes according to confidentiality rules.'),
    ('Create Counselling Notes', 'counselling.notes.create',
     'Create counselling session notes.'),
    ('Manage Counselling Follow-ups', 'counselling.followups.manage',
     'Create and manage counselling follow-up activities.'),
    ('View Counselling Feedback', 'counselling.feedback.read',
     'View authorized counselling feedback.'),
    ('Moderate Counselling Feedback', 'counselling.feedback.moderate',
     'Moderate counselling feedback and complaints.'),
    ('Manage Counselling Resources', 'counselling.resources.manage',
     'Create, update, publish, and manage counselling resources.'),
    ('Manage Counselling Communication', 'counselling.communication.manage',
     'Manage authorized counselling conversations and communication.'),

    -- CAREERS AND RECRUITMENT
    ('View Careers', 'careers.read',
     'View career guidance and opportunity information.'),
    ('Manage Career Guidance', 'careers.manage',
     'Manage career guidance resources and services.'),
    ('View Jobs', 'jobs.read',
     'View published job opportunities.'),
    ('Create Jobs', 'jobs.create',
     'Create job listings for authorized employers.'),
    ('Update Jobs', 'jobs.update',
     'Update authorized job listings.'),
    ('Delete Jobs', 'jobs.delete',
     'Delete or archive eligible job listings.'),
    ('Publish Jobs', 'jobs.publish',
     'Publish approved job listings.'),
    ('Moderate Jobs', 'jobs.moderate',
     'Review and moderate job listings.'),
    ('Manage Employers', 'employers.manage',
     'Manage employer records and authorized employer relationships.'),
    ('Verify Employers', 'employers.verify',
     'Verify employer identity and business information.'),

    -- PAYMENTS AND SUBSCRIPTIONS
    ('View Payments', 'payments.read',
     'View authorized payment records.'),
    ('Create Payments', 'payments.create',
     'Create payment requests.'),
    ('Manage Payments', 'payments.manage',
     'Manage eligible payment operations.'),
    ('Process Refunds', 'payments.refund',
     'Process authorized payment refunds.'),
    ('View Subscriptions', 'subscriptions.read',
     'View subscription information.'),
    ('Manage Subscriptions', 'subscriptions.manage',
     'Manage subscription plans and customer subscriptions.'),

    -- NOTIFICATIONS
    ('View Notifications', 'notifications.read',
     'View authorized notification records.'),
    ('Create Notifications', 'notifications.create',
     'Create platform notifications.'),
    ('Manage Notifications', 'notifications.manage',
     'Manage notification templates and delivery operations.'),

    -- ANALYTICS AND REPORTS
    ('View Analytics', 'analytics.read',
     'View authorized platform analytics.'),
    ('Manage Analytics', 'analytics.manage',
     'Manage analytics configuration and reporting.'),
    ('View Reports', 'reports.read',
     'View authorized operational reports.'),
    ('Create Reports', 'reports.create',
     'Generate platform reports.'),
    ('Export Reports', 'reports.export',
     'Export authorized report data.'),

    -- SUPPORT
    ('View Support Tickets', 'support.read',
     'View authorized support requests.'),
    ('Create Support Tickets', 'support.create',
     'Create support requests.'),
    ('Update Support Tickets', 'support.update',
     'Update assigned support requests.'),
    ('Resolve Support Tickets', 'support.resolve',
     'Resolve support requests according to policy.'),

    -- AUDIT AND SECURITY
    ('View Audit Logs', 'audit_logs.read',
     'View authorized audit records.'),
    ('View Security Events', 'security_events.read',
     'View authorized security events.'),
    ('Review Security Events', 'security_events.review',
     'Review and classify security events.'),
    ('Manage Security Settings', 'security.manage',
     'Manage authorized platform security settings.'),

    -- PLATFORM ADMINISTRATION
    ('View Platform Settings', 'settings.read',
     'View platform configuration.'),
    ('Manage Platform Settings', 'settings.manage',
     'Modify authorized platform configuration.'),
    ('Manage Integrations', 'integrations.manage',
     'Manage approved third-party integrations.'),
    ('Manage System Operations', 'system.manage',
     'Manage privileged platform operational functions.')

) AS seed(name, slug, description)
WHERE NOT EXISTS (
    SELECT 1
    FROM public.permissions existing
    WHERE existing.slug = seed.slug
);

-- ---------------------------------------------------------------------------
-- 3. Verify permission records
-- ---------------------------------------------------------------------------

DO $$
DECLARE
    expected_count INTEGER;
    actual_count INTEGER;
BEGIN
    SELECT COUNT(*)
    INTO expected_count
    FROM (
        VALUES
            ('users.read'),
            ('users.create'),
            ('users.update'),
            ('users.delete'),
            ('users.manage_status'),
            ('users.manage_roles'),
            ('profiles.read'),
            ('profiles.update'),
            ('roles.read'),
            ('roles.create'),
            ('roles.update'),
            ('roles.delete'),
            ('permissions.read'),
            ('permissions.create'),
            ('permissions.update'),
            ('permissions.delete'),
            ('permissions.manage_assignments'),
            ('courses.read'),
            ('courses.create'),
            ('courses.update'),
            ('courses.delete'),
            ('courses.publish'),
            ('colleges.read'),
            ('colleges.create'),
            ('colleges.update'),
            ('colleges.delete'),
            ('colleges.verify'),
            ('universities.manage'),
            ('admissions.read'),
            ('admissions.create'),
            ('admissions.update'),
            ('admissions.manage_notifications'),
            ('applications.read'),
            ('applications.create'),
            ('applications.update'),
            ('applications.delete'),
            ('applications.review'),
            ('applications.approve'),
            ('applications.reject'),
            ('applications.assign'),
            ('applications.manage_status'),
            ('applications.export'),
            ('documents.read'),
            ('documents.create'),
            ('documents.update'),
            ('documents.delete'),
            ('documents.verify'),
            ('documents.download'),
            ('counselling.sessions.read'),
            ('counselling.sessions.create'),
            ('counselling.sessions.update'),
            ('counselling.sessions.cancel'),
            ('counselling.availability.manage'),
            ('counselling.notes.read'),
            ('counselling.notes.create'),
            ('counselling.followups.manage'),
            ('counselling.feedback.read'),
            ('counselling.feedback.moderate'),
            ('counselling.resources.manage'),
            ('counselling.communication.manage'),
            ('careers.read'),
            ('careers.manage'),
            ('jobs.read'),
            ('jobs.create'),
            ('jobs.update'),
            ('jobs.delete'),
            ('jobs.publish'),
            ('jobs.moderate'),
            ('employers.manage'),
            ('employers.verify'),
            ('payments.read'),
            ('payments.create'),
            ('payments.manage'),
            ('payments.refund'),
            ('subscriptions.read'),
            ('subscriptions.manage'),
            ('notifications.read'),
            ('notifications.create'),
            ('notifications.manage'),
            ('analytics.read'),
            ('analytics.manage'),
            ('reports.read'),
            ('reports.create'),
            ('reports.export'),
            ('support.read'),
            ('support.create'),
            ('support.update'),
            ('support.resolve'),
            ('audit_logs.read'),
            ('security_events.read'),
            ('security_events.review'),
            ('security.manage'),
            ('settings.read'),
            ('settings.manage'),
            ('integrations.manage'),
            ('system.manage')
    ) AS expected(slug);

    SELECT COUNT(*)
    INTO actual_count
    FROM public.permissions
    WHERE slug IN (
        SELECT expected.slug
        FROM (
            VALUES
                ('users.read'),
                ('users.create'),
                ('users.update'),
                ('users.delete'),
                ('users.manage_status'),
                ('users.manage_roles'),
                ('profiles.read'),
                ('profiles.update'),
                ('roles.read'),
                ('roles.create'),
                ('roles.update'),
                ('roles.delete'),
                ('permissions.read'),
                ('permissions.create'),
                ('permissions.update'),
                ('permissions.delete'),
                ('permissions.manage_assignments'),
                ('courses.read'),
                ('courses.create'),
                ('courses.update'),
                ('courses.delete'),
                ('courses.publish'),
                ('colleges.read'),
                ('colleges.create'),
                ('colleges.update'),
                ('colleges.delete'),
                ('colleges.verify'),
                ('universities.manage'),
                ('admissions.read'),
                ('admissions.create'),
                ('admissions.update'),
                ('admissions.manage_notifications'),
                ('applications.read'),
                ('applications.create'),
                ('applications.update'),
                ('applications.delete'),
                ('applications.review'),
                ('applications.approve'),
                ('applications.reject'),
                ('applications.assign'),
                ('applications.manage_status'),
                ('applications.export'),
                ('documents.read'),
                ('documents.create'),
                ('documents.update'),
                ('documents.delete'),
                ('documents.verify'),
                ('documents.download'),
                ('counselling.sessions.read'),
                ('counselling.sessions.create'),
                ('counselling.sessions.update'),
                ('counselling.sessions.cancel'),
                ('counselling.availability.manage'),
                ('counselling.notes.read'),
                ('counselling.notes.create'),
                ('counselling.followups.manage'),
                ('counselling.feedback.read'),
                ('counselling.feedback.moderate'),
                ('counselling.resources.manage'),
                ('counselling.communication.manage'),
                ('careers.read'),
                ('careers.manage'),
                ('jobs.read'),
                ('jobs.create'),
                ('jobs.update'),
                ('jobs.delete'),
                ('jobs.publish'),
                ('jobs.moderate'),
                ('employers.manage'),
                ('employers.verify'),
                ('payments.read'),
                ('payments.create'),
                ('payments.manage'),
                ('payments.refund'),
                ('subscriptions.read'),
                ('subscriptions.manage'),
                ('notifications.read'),
                ('notifications.create'),
                ('notifications.manage'),
                ('analytics.read'),
                ('analytics.manage'),
                ('reports.read'),
                ('reports.create'),
                ('reports.export'),
                ('support.read'),
                ('support.create'),
                ('support.update'),
                ('support.resolve'),
                ('audit_logs.read'),
                ('security_events.read'),
                ('security_events.review'),
                ('security.manage'),
                ('settings.read'),
                ('settings.manage'),
                ('integrations.manage'),
                ('system.manage')
        ) AS expected(slug)
    );

    IF actual_count <> expected_count THEN
        RAISE EXCEPTION
            'Permission seed verification failed. Expected %, found %.',
            expected_count,
            actual_count;
    END IF;
END;
$$;

COMMIT;

-- ---------------------------------------------------------------------------
-- 4. Display seeded permissions
-- ---------------------------------------------------------------------------

SELECT
    id,
    name,
    slug,
    description,
    created_at,
    updated_at
FROM public.permissions
WHERE slug LIKE 'users.%'
   OR slug LIKE 'profiles.%'
   OR slug LIKE 'roles.%'
   OR slug LIKE 'permissions.%'
   OR slug LIKE 'courses.%'
   OR slug LIKE 'colleges.%'
   OR slug LIKE 'universities.%'
   OR slug LIKE 'admissions.%'
   OR slug LIKE 'applications.%'
   OR slug LIKE 'documents.%'
   OR slug LIKE 'counselling.%'
   OR slug LIKE 'careers.%'
   OR slug LIKE 'jobs.%'
   OR slug LIKE 'employers.%'
   OR slug LIKE 'payments.%'
   OR slug LIKE 'subscriptions.%'
   OR slug LIKE 'notifications.%'
   OR slug LIKE 'analytics.%'
   OR slug LIKE 'reports.%'
   OR slug LIKE 'support.%'
   OR slug LIKE 'audit_logs.%'
   OR slug LIKE 'security_events.%'
   OR slug LIKE 'security.%'
   OR slug LIKE 'settings.%'
   OR slug LIKE 'integrations.%'
   OR slug LIKE 'system.%'
ORDER BY slug;
