
-- ============================================================
-- MedOrbits -- Core PostgreSQL Database Schema
-- File: /app/database/schema.sql
-- Version: 3.0.1
-- Runtime: PostgreSQL 14+
--
-- Scope:
--   User accounts and authentication
--   Student profiles
--   Courses
--   Admission applications
--   Document metadata
--   Contact enquiries
--   Payment records
--   Audit logs
--
-- IMPORTANT:
--   Apply through a controlled database migration process.
--   This file does not create database roles or credentials.
--   Uploaded file contents must remain in private object storage.
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. Shared timestamp trigger
-- ------------------------------------------------------------

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

-- ------------------------------------------------------------
-- 2. User accounts
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS users (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    email VARCHAR(254) NOT NULL,
    password_hash TEXT NOT NULL,

    first_name VARCHAR(100),
    last_name VARCHAR(100),
    phone VARCHAR(30),

    role VARCHAR(30) NOT NULL DEFAULT 'student'
        CHECK (
            role IN (
                'student',
                'counsellor',
                'recruiter',
                'admin',
                'super_admin'
            )
        ),

    account_status VARCHAR(30) NOT NULL DEFAULT 'pending'
        CHECK (
            account_status IN (
                'pending',
                'active',
                'suspended',
                'locked',
                'deleted'
            )
        ),

    email_verified_at TIMESTAMPTZ,
    phone_verified_at TIMESTAMPTZ,

    last_login_at TIMESTAMPTZ,
    password_changed_at TIMESTAMPTZ,

    failed_login_attempts INTEGER NOT NULL DEFAULT 0
        CHECK (failed_login_attempts >= 0),

    locked_until TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_lower
    ON users (LOWER(email));

CREATE INDEX IF NOT EXISTS idx_users_role
    ON users (role);

CREATE INDEX IF NOT EXISTS idx_users_account_status
    ON users (account_status);

CREATE TRIGGER trg_users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

-- ------------------------------------------------------------
-- 3. Student profiles
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS student_profiles (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    user_id BIGINT NOT NULL UNIQUE
        REFERENCES users(id) ON DELETE CASCADE,

    date_of_birth DATE,
    gender VARCHAR(30),

    country VARCHAR(100),
    state VARCHAR(100),
    city VARCHAR(100),
    postal_code VARCHAR(20),

    address TEXT,

    highest_qualification VARCHAR(150),
    school_or_college VARCHAR(200),
    graduation_year SMALLINT,

    entrance_exam VARCHAR(100),
    entrance_exam_score NUMERIC(10, 2),

    preferred_course VARCHAR(150),
    preferred_country VARCHAR(100),

    profile_completion SMALLINT NOT NULL DEFAULT 0
        CHECK (profile_completion BETWEEN 0 AND 100),

    additional_information JSONB NOT NULL DEFAULT '{}'::JSONB,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_profiles_preferred_course
    ON student_profiles (preferred_course);

CREATE INDEX IF NOT EXISTS idx_student_profiles_preferred_country
    ON student_profiles (preferred_country);

CREATE TRIGGER trg_student_profiles_updated_at
BEFORE UPDATE ON student_profiles
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

-- ------------------------------------------------------------
-- 4. Courses
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS courses (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    name VARCHAR(200) NOT NULL,
    slug VARCHAR(220) NOT NULL UNIQUE,

    category VARCHAR(100) NOT NULL,
    qualification_level VARCHAR(100),

    description TEXT,

    duration VARCHAR(100),
    eligibility TEXT,

    country VARCHAR(100),
    institution_name VARCHAR(200),

    tuition_fee NUMERIC(14, 2),
    currency VARCHAR(3),

    course_status VARCHAR(30) NOT NULL DEFAULT 'active'
        CHECK (
            course_status IN (
                'draft',
                'active',
                'inactive',
                'archived'
            )
        ),

    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CHECK (tuition_fee IS NULL OR tuition_fee >= 0)
);

CREATE INDEX IF NOT EXISTS idx_courses_category
    ON courses (category);

CREATE INDEX IF NOT EXISTS idx_courses_status
    ON courses (course_status);

CREATE INDEX IF NOT EXISTS idx_courses_country
    ON courses (country);

CREATE TRIGGER trg_courses_updated_at
BEFORE UPDATE ON courses
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

-- ------------------------------------------------------------
-- 5. Admission applications
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS applications (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    application_number VARCHAR(60) NOT NULL UNIQUE,

    user_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,

    course_id BIGINT
        REFERENCES courses(id) ON DELETE SET NULL,

    application_type VARCHAR(50) NOT NULL DEFAULT 'admission',

    institution_name VARCHAR(200),
    preferred_country VARCHAR(100),
    academic_session VARCHAR(30),

    application_status VARCHAR(30) NOT NULL DEFAULT 'draft'
        CHECK (
            application_status IN (
                'draft',
                'submitted',
                'under_review',
                'documents_required',
                'approved',
                'rejected',
                'withdrawn',
                'completed'
            )
        ),

    submitted_at TIMESTAMPTZ,
    reviewed_at TIMESTAMPTZ,
    reviewed_by BIGINT
        REFERENCES users(id) ON DELETE SET NULL,

    counsellor_notes TEXT,
    applicant_notes TEXT,

    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_applications_user
    ON applications (user_id);

CREATE INDEX IF NOT EXISTS idx_applications_course
    ON applications (course_id);

CREATE INDEX IF NOT EXISTS idx_applications_status
    ON applications (application_status);

CREATE INDEX IF NOT EXISTS idx_applications_created_at
    ON applications (created_at DESC);

CREATE TRIGGER trg_applications_updated_at
BEFORE UPDATE ON applications
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

-- ------------------------------------------------------------
-- 6. Uploaded document metadata
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS application_documents (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    application_id BIGINT NOT NULL
        REFERENCES applications(id) ON DELETE CASCADE,

    uploaded_by BIGINT NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,

    document_type VARCHAR(100) NOT NULL,

    original_filename VARCHAR(255) NOT NULL,
    storage_key TEXT NOT NULL UNIQUE,

    mime_type VARCHAR(150) NOT NULL,
    file_size_bytes BIGINT NOT NULL
        CHECK (file_size_bytes > 0),

    checksum_sha256 CHAR(64),

    document_status VARCHAR(30) NOT NULL DEFAULT 'uploaded'
        CHECK (
            document_status IN (
                'uploaded',
                'pending_scan',
                'approved',
                'rejected',
                'quarantined',
                'deleted'
            )
        ),

    reviewed_by BIGINT
        REFERENCES users(id) ON DELETE SET NULL,

    reviewed_at TIMESTAMPTZ,
    rejection_reason TEXT,

    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_application_documents_application
    ON application_documents (application_id);

CREATE INDEX IF NOT EXISTS idx_application_documents_uploaded_by
    ON application_documents (uploaded_by);

CREATE INDEX IF NOT EXISTS idx_application_documents_status
    ON application_documents (document_status);

CREATE TRIGGER trg_application_documents_updated_at
BEFORE UPDATE ON application_documents
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

-- ------------------------------------------------------------
-- 7. Contact enquiries
-- Compatible with /app/api/contact/index.js
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS contact_messages (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    name VARCHAR(120) NOT NULL,
    email VARCHAR(254) NOT NULL,
    phone VARCHAR(30),

    subject VARCHAR(180) NOT NULL,
    message TEXT NOT NULL,

    course VARCHAR(120),

    status VARCHAR(30) NOT NULL DEFAULT 'new'
        CHECK (
            status IN (
                'new',
                'open',
                'in_progress',
                'resolved',
                'closed',
                'spam'
            )
        ),

    assigned_to BIGINT
        REFERENCES users(id) ON DELETE SET NULL,

    resolved_at TIMESTAMPTZ,
    internal_notes TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contact_messages_created_at
    ON contact_messages (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_contact_messages_status
    ON contact_messages (status);

CREATE INDEX IF NOT EXISTS idx_contact_messages_email
    ON contact_messages (LOWER(email));

CREATE TRIGGER trg_contact_messages_updated_at
BEFORE UPDATE ON contact_messages
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

-- ------------------------------------------------------------
-- 8. Payment records
-- Never store card numbers, CVVs or banking credentials.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS payments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    payment_reference VARCHAR(120) NOT NULL UNIQUE,

    user_id BIGINT NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,

    application_id BIGINT
        REFERENCES applications(id) ON DELETE SET NULL,

    provider VARCHAR(30) NOT NULL
        CHECK (
            provider IN (
                'razorpay',
                'stripe',
                'manual',
                'other'
            )
        ),

    provider_order_id VARCHAR(200),
    provider_payment_id VARCHAR(200),
    provider_reference VARCHAR(200),

    amount NUMERIC(14, 2) NOT NULL
        CHECK (amount > 0),

    currency VARCHAR(3) NOT NULL,

    payment_status VARCHAR(30) NOT NULL DEFAULT 'pending'
        CHECK (
            payment_status IN (
                'pending',
                'authorized',
                'captured',
                'failed',
                'cancelled',
                'refunded',
                'partially_refunded'
            )
        ),

    description TEXT,

    paid_at TIMESTAMPTZ,
    refunded_at TIMESTAMPTZ,

    provider_response JSONB NOT NULL DEFAULT '{}'::JSONB,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_provider_payment
    ON payments (provider, provider_payment_id)
    WHERE provider_payment_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payments_user
    ON payments (user_id);

CREATE INDEX IF NOT EXISTS idx_payments_application
    ON payments (application_id);

CREATE INDEX IF NOT EXISTS idx_payments_status
    ON payments (payment_status);

CREATE INDEX IF NOT EXISTS idx_payments_created_at
    ON payments (created_at DESC);

CREATE TRIGGER trg_payments_updated_at
BEFORE UPDATE ON payments
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

-- ------------------------------------------------------------
-- 9. Audit logs
-- Avoid storing passwords, tokens, document contents or
-- unnecessary personal information in audit records.
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    actor_user_id BIGINT
        REFERENCES users(id) ON DELETE SET NULL,

    action VARCHAR(120) NOT NULL,
    resource_type VARCHAR(100) NOT NULL,
    resource_id VARCHAR(120),

    request_id VARCHAR(120),
    ip_address INET,
    user_agent TEXT,

    outcome VARCHAR(30) NOT NULL DEFAULT 'success'
        CHECK (
            outcome IN (
                'success',
                'failure',
                'denied'
            )
        ),

    details JSONB NOT NULL DEFAULT '{}'::JSONB,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor
    ON audit_logs (actor_user_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_action
    ON audit_logs (action);

CREATE INDEX IF NOT EXISTS idx_audit_logs_resource
    ON audit_logs (resource_type, resource_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
    ON audit_logs (created_at DESC);

-- ------------------------------------------------------------
-- 10. Schema version tracking
-- ------------------------------------------------------------

CREATE TABLE IF NOT EXISTS schema_versions (
    version VARCHAR(50) PRIMARY KEY,
    description TEXT,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO schema_versions (
    version,
    description
)
VALUES (
    '3.0.1',
    'Initial MedOrbits core application schema'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;

-- ============================================================
-- END OF MEDORBITS CORE SCHEMA
-- ============================================================
