-- ============================================================
-- MEDORBITS -- CORE POSTGRESQL DATABASE SCHEMA
-- File: /app/database/schema.sql
-- Version: 3.1.0
--
-- Runtime: PostgreSQL 14+
-- Database: medorbits
-- Encoding: UTF8
--
-- CORE MODULES:
--   1. User accounts and authentication
--   2. Student profiles
--   3. Courses
--   4. Admission applications
--   5. Application documents
--   6. Contact enquiries
--   7. Payment records
--   8. Audit logs
--   9. Schema version tracking
--
-- SECURITY:
--   - No database credentials are created here.
--   - No passwords are stored in plaintext.
--   - Uploaded file contents remain in private storage.
--   - Payment card numbers and CVVs must never be stored.
--   - Audit records must not contain secrets or tokens.
--   - Apply schema changes through controlled migrations.
--
-- IMPORTANT:
--   CREATE TABLE IF NOT EXISTS does not upgrade existing
--   tables. Use versioned migrations for existing databases.
-- ============================================================

BEGIN;

-- ============================================================
-- 1. SHARED UPDATED_AT TRIGGER FUNCTION
-- ============================================================

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;


-- ============================================================
-- 2. USER ACCOUNTS
-- ============================================================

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

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_users_email_not_empty
        CHECK (LENGTH(TRIM(email)) > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_lower
    ON users (LOWER(TRIM(email)));

CREATE INDEX IF NOT EXISTS idx_users_role
    ON users (role);

CREATE INDEX IF NOT EXISTS idx_users_account_status
    ON users (account_status);

CREATE INDEX IF NOT EXISTS idx_users_created_at
    ON users (created_at DESC);

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;

CREATE TRIGGER trg_users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();


-- ============================================================
-- 3. STUDENT PROFILES
-- ============================================================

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

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_student_graduation_year
        CHECK (
            graduation_year IS NULL
            OR graduation_year BETWEEN 1900 AND 2200
        ),

    CONSTRAINT chk_student_exam_score
        CHECK (
            entrance_exam_score IS NULL
            OR entrance_exam_score >= 0
        )
);

CREATE INDEX IF NOT EXISTS idx_student_profiles_preferred_course
    ON student_profiles (preferred_course);

CREATE INDEX IF NOT EXISTS idx_student_profiles_preferred_country
    ON student_profiles (preferred_country);

DROP TRIGGER IF EXISTS trg_student_profiles_updated_at
    ON student_profiles;

CREATE TRIGGER trg_student_profiles_updated_at
BEFORE UPDATE ON student_profiles
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();


-- ============================================================
-- 4. COURSES
-- ============================================================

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

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_courses_tuition_fee
        CHECK (tuition_fee IS NULL OR tuition_fee >= 0),

    CONSTRAINT chk_courses_name_not_empty
        CHECK (LENGTH(TRIM(name)) > 0),

    CONSTRAINT chk_courses_slug_not_empty
        CHECK (LENGTH(TRIM(slug)) > 0),

    CONSTRAINT chk_courses_currency
        CHECK (
            currency IS NULL
            OR currency ~ '^[A-Z]{3}$'
        )
);

CREATE INDEX IF NOT EXISTS idx_courses_category
    ON courses (category);

CREATE INDEX IF NOT EXISTS idx_courses_status
    ON courses (course_status);

CREATE INDEX IF NOT EXISTS idx_courses_country
    ON courses (country);

CREATE INDEX IF NOT EXISTS idx_courses_name
    ON courses (name);

DROP TRIGGER IF EXISTS trg_courses_updated_at ON courses;

CREATE TRIGGER trg_courses_updated_at
BEFORE UPDATE ON courses
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();


-- ============================================================
-- 5. ADMISSION APPLICATIONS
-- ============================================================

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

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_applications_number_not_empty
        CHECK (LENGTH(TRIM(application_number)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_applications_user
    ON applications (user_id);

CREATE INDEX IF NOT EXISTS idx_applications_course
    ON applications (course_id);

CREATE INDEX IF NOT EXISTS idx_applications_status
    ON applications (application_status);

CREATE INDEX IF NOT EXISTS idx_applications_created_at
    ON applications (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_applications_reviewer
    ON applications (reviewed_by);

CREATE INDEX IF NOT EXISTS idx_applications_submitted_at
    ON applications (submitted_at DESC)
    WHERE submitted_at IS NOT NULL;

DROP TRIGGER IF EXISTS trg_applications_updated_at ON applications;

CREATE TRIGGER trg_applications_updated_at
BEFORE UPDATE ON applications
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();


-- ============================================================
-- 6. APPLICATION DOCUMENT METADATA
-- ============================================================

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

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_document_checksum
        CHECK (
            checksum_sha256 IS NULL
            OR checksum_sha256 ~ '^[0-9a-fA-F]{64}$'
        ),

    CONSTRAINT chk_document_filename
        CHECK (LENGTH(TRIM(original_filename)) > 0),

    CONSTRAINT chk_document_storage_key
        CHECK (LENGTH(TRIM(storage_key)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_application_documents_application
    ON application_documents (application_id);

CREATE INDEX IF NOT EXISTS idx_application_documents_uploaded_by
    ON application_documents (uploaded_by);

CREATE INDEX IF NOT EXISTS idx_application_documents_status
    ON application_documents (document_status);

CREATE INDEX IF NOT EXISTS idx_application_documents_reviewed_by
    ON application_documents (reviewed_by);

CREATE INDEX IF NOT EXISTS idx_application_documents_created_at
    ON application_documents (created_at DESC);

DROP TRIGGER IF EXISTS trg_application_documents_updated_at
    ON application_documents;

CREATE TRIGGER trg_application_documents_updated_at
BEFORE UPDATE ON application_documents
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();


-- ============================================================
-- 7. CONTACT ENQUIRIES
-- Compatible with /app/api/contact/index.js
-- ============================================================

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

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_contact_name
        CHECK (LENGTH(TRIM(name)) > 0),

    CONSTRAINT chk_contact_email
        CHECK (LENGTH(TRIM(email)) > 0),

    CONSTRAINT chk_contact_subject
        CHECK (LENGTH(TRIM(subject)) > 0),

    CONSTRAINT chk_contact_message
        CHECK (LENGTH(TRIM(message)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_contact_messages_created_at
    ON contact_messages (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_contact_messages_status
    ON contact_messages (status);

CREATE INDEX IF NOT EXISTS idx_contact_messages_email
    ON contact_messages (LOWER(TRIM(email)));

CREATE INDEX IF NOT EXISTS idx_contact_messages_assigned_to
    ON contact_messages (assigned_to);

DROP TRIGGER IF EXISTS trg_contact_messages_updated_at
    ON contact_messages;

CREATE TRIGGER trg_contact_messages_updated_at
BEFORE UPDATE ON contact_messages
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();


-- ============================================================
-- 8. PAYMENT RECORDS
-- Never store card numbers, CVVs or banking credentials.
-- ============================================================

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

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_payments_currency
        CHECK (currency ~ '^[A-Z]{3}$')
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_provider_payment
    ON payments (provider, provider_payment_id)
    WHERE provider_payment_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_provider_order
    ON payments (provider, provider_order_id)
    WHERE provider_order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payments_user
    ON payments (user_id);

CREATE INDEX IF NOT EXISTS idx_payments_application
    ON payments (application_id);

CREATE INDEX IF NOT EXISTS idx_payments_status
    ON payments (payment_status);

CREATE INDEX IF NOT EXISTS idx_payments_created_at
    ON payments (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payments_paid_at
    ON payments (paid_at DESC)
    WHERE paid_at IS NOT NULL;

DROP TRIGGER IF EXISTS trg_payments_updated_at ON payments;

CREATE TRIGGER trg_payments_updated_at
BEFORE UPDATE ON payments
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();


-- ============================================================
-- 9. AUDIT LOGS
-- Do not store passwords, tokens, document contents or
-- unnecessary personal information in audit records.
-- ============================================================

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

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_audit_action
        CHECK (LENGTH(TRIM(action)) > 0),

    CONSTRAINT chk_audit_resource_type
        CHECK (LENGTH(TRIM(resource_type)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor
    ON audit_logs (actor_user_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_action
    ON audit_logs (action);

CREATE INDEX IF NOT EXISTS idx_audit_logs_resource
    ON audit_logs (resource_type, resource_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
    ON audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_request_id
    ON audit_logs (request_id)
    WHERE request_id IS NOT NULL;


-- ============================================================
-- 10. SCHEMA VERSION TRACKING
-- ============================================================

CREATE TABLE IF NOT EXISTS schema_versions (
    version VARCHAR(50) PRIMARY KEY,
    description TEXT,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO schema_versions (
    version,
    description
)
VALUES (
    '3.1.0',
    'MedOrbits core PostgreSQL schema with idempotent timestamp triggers and integrity constraints'
)
ON CONFLICT (version) DO NOTHING;


-- ============================================================
-- 11. DATABASE COMMENTS
-- ============================================================

COMMENT ON TABLE users IS
    'MedOrbits user accounts and authentication identities.';

COMMENT ON TABLE student_profiles IS
    'Student academic, personal and admission preference profiles.';

COMMENT ON TABLE courses IS
    'Course catalogue and course eligibility information.';

COMMENT ON TABLE applications IS
    'Student admission applications and review workflow.';

COMMENT ON TABLE application_documents IS
    'Private storage metadata for admission application documents.';

COMMENT ON TABLE contact_messages IS
    'Public website contact enquiries and internal handling records.';

COMMENT ON TABLE payments IS
    'Payment transaction records and payment provider references.';

COMMENT ON TABLE audit_logs IS
    'Application security and administrative audit events.';

COMMENT ON TABLE schema_versions IS
    'Applied database schema and migration version records.';


-- ============================================================
-- 12. RECORD SCHEMA REVISION
-- ============================================================

COMMIT;

-- ============================================================
-- END OF MEDORBITS CORE POSTGRESQL DATABASE SCHEMA
-- ============================================================
