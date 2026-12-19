# MedOrbits Global — Database Seed Data

**Project:** MedOrbits Global  
**Directory:** `/migrations/sql/data/`  
**Database:** PostgreSQL  
**SQL Standard:** PostgreSQL-compatible SQL  
**Version:** 1.0.0

—

## 1. Purpose

This directory contains reusable SQL seed scripts for initializing and maintaining standardized reference data used throughout the MedOrbits Global platform.

Seed data provides consistent records for:

- User roles.
- RBAC permissions.
- Applicant document categories.
- Recruitment and job categories.
- Notification templates.
- Counselling feedback categories.

These scripts support development, testing, staging, and controlled database initialization.

**Important:** This directory is not a second migration sequence. Production schema changes must remain in the numbered root migration files.

—

## 2. Directory Structure

```text
migrations/
└── sql/
    └── data/
        ├── README.md
        ├── 001_seed_roles.sql
        ├── 002_seed_permissions.sql
        ├── 003_seed_document_types.sql
        ├── 004_seed_job_categories.sql
        ├── 005_seed_notification_templates.sql
        └── 006_seed_counselling_categories.sql
```

—

## 3. Seed Script Inventory

| File | Purpose | Dependency |
|—|—|—|
| `001_seed_roles.sql` | Standard application roles | Migration 002 |
| `002_seed_permissions.sql` | Granular RBAC permissions | Migration 002 |
| `003_seed_document_types.sql` | Applicant document categories | Migration 006 |
| `004_seed_job_categories.sql` | Recruitment categories | Migration 007 |
| `005_seed_notification_templates.sql` | Global notification templates | Migration 009 |
| `006_seed_counselling_categories.sql` | Counselling feedback categories | Migration 017 |

The dependency column identifies the required schema migration, not necessarily the complete seed execution order.

—

## 4. Seed Script Responsibilities

### 4.1 Roles

**File:** `001_seed_roles.sql`

Seeds standard MedOrbits Global application roles:

- Student
- Counsellor
- Recruiter
- Institution
- Administrator
- Super Administrator

Roles are used by the platform’s role-based access control system.

Role creation does not automatically authorize a user to perform privileged operations.

### 4.2 Permissions

**File:** `002_seed_permissions.sql`

Seeds granular permissions across platform modules:

- Users and profiles.
- Roles and permissions.
- Courses and education.
- Colleges and universities.
- Admissions.
- Applications.
- Documents.
- Counselling.
- Careers and recruitment.
- Payments and subscriptions.
- Notifications.
- Analytics and reports.
- Support.
- Audit and security.
- Platform administration.

Permission definitions and role-permission assignments are separate operations.

Never grant unrestricted administrative privileges through an uncontrolled seed operation.

### 4.3 Document Types

**File:** `003_seed_document_types.sql`

Seeds standardized document categories, including:

- Identity documents.
- Academic certificates.
- Entrance examination documents.
- Category and reservation certificates.
- Domicile and income certificates.
- Photographs and signatures.
- Financial documents.
- Medical documents.
- International education documents.
- Employment documents.
- General supporting documents.

Actual document requirements must be determined by the relevant course, institution, admission authority, quota, and admission year.

### 4.4 Job Categories

**File:** `004_seed_job_categories.sql`

Seeds the recruitment category hierarchy.

Top-level categories include:

- Healthcare.
- Medical Education.
- Nursing.
- Pharmacy.
- Allied Health.
- Information Technology.
- Education.
- Counselling.
- Administration.
- Marketing.
- Research.
- Finance.

Child categories provide more specific classification for job listings and recruitment searches.

### 4.5 Notification Templates

**File:** `005_seed_notification_templates.sql`

Seeds reusable global notification templates for:

- Account and security events.
- Admission applications.
- Document verification.
- Payments.
- Subscriptions.
- Recruitment.
- Support requests.

Templates use placeholders such as:

```text
{{user_name}}
{{application_number}}
{{payment_reference}}
{{job_title}}
```

The backend notification service must validate and safely render these placeholders.

Counselling-specific notification events should integrate with the global notification delivery system rather than introduce a duplicate delivery pipeline.

### 4.6 Counselling Categories

**File:** `006_seed_counselling_categories.sql`

Seeds standardized counselling feedback and complaint categories.

Examples:

- Admission Guidance.
- College Selection.
- Course Selection.
- Academic Planning.
- Career Guidance.
- Scholarships and Financial Aid.
- International Education.
- Document Guidance.
- Student Support.
- Grievance Resolution.
- Follow-up.

These categories are intended for feedback and complaint classification. They are not automatically counselling session types or resource categories.

—

## 5. Execution Order

The recommended initialization sequence is:

```text
Database Bootstrap
       |
       v
Root Schema Migrations
       |
       v
Migration 002
       |
       v
001_seed_roles.sql
       |
       v
002_seed_permissions.sql
       |
       v
Migration 006
       |
       v
003_seed_document_types.sql
       |
       v
Migration 007
       |
       v
004_seed_job_categories.sql
       |
       v
Migration 009
       |
       v
005_seed_notification_templates.sql
       |
       v
Migration 017
       |
       v
006_seed_counselling_categories.sql
       |
       v
Seed Verification
```

For an already initialized database, verify existing seed records before executing any script.

The numbered root migrations remain authoritative for initial seed data already included in those migrations.

—

## 6. Naming Convention

Use this filename convention:

```text
NNN_descriptive_seed_name.sql
```

Examples:

```text
001_seed_roles.sql
002_seed_permissions.sql
003_seed_document_types.sql
004_seed_job_categories.sql
```

Requirements:

- Use sequential three-digit identifiers.
- Use lowercase filenames.
- Separate words with underscores.
- Use descriptive names.
- Keep one logical seed responsibility per file.
- Do not reuse existing seed file numbers.

These numbers identify files within this directory only. They are not database migration versions.

—

## 7. SQL Standards

Every seed script should:

1. Use PostgreSQL-compatible SQL.
2. Include a descriptive header.
3. Document prerequisite migrations.
4. Validate required tables and columns.
5. Use transactions where appropriate.
6. Avoid duplicate reference records.
7. Verify expected records.
8. Avoid inserting real applicant information.
9. Avoid embedding credentials or secrets.
10. Provide a useful verification query.

### Recommended transaction structure

```sql
BEGIN;

— Validate prerequisites.

— Insert reference records.

— Verify expected records.

COMMIT;
```

Do not use `COMMIT` before verification.

If verification fails, raise an exception so PostgreSQL aborts the transaction.

—

## 8. Idempotency Requirements

Seed scripts should be safe to execute repeatedly.

Preferred approaches:

- `INSERT ... ON CONFLICT DO NOTHING` when a suitable unique constraint exists.
- `INSERT ... WHERE NOT EXISTS` when canonical identifiers are available.
- Explicit validation of existing records.
- Stable unique codes or slugs.

Do not overwrite existing records silently.

Avoid changing existing descriptions, identifiers, activation states, or relationships without a reviewed update policy.

### Canonical identifiers

Use stable identifiers such as:

```text
student
users.read
CLASS_12_MARKSHEET
healthcare
application_submitted_email
admission_guidance
```

Display names may change, but canonical identifiers should remain stable.

—

## 9. Schema Compatibility

Every seed script must match the actual database schema.

Before execution, verify:

- Table names.
- Column names.
- Data types.
- Nullable fields.
- Default values.
- Unique constraints.
- Foreign keys.
- Trigger behavior.
- Existing seed records.

Do not assume that a column exists because it appears in another version of the schema.

The seed scripts must be reconciled against the corresponding root migration before production execution.

—

## 10. Existing Migration Seed Duplication

Some root migrations already contain initial reference records.

Examples:

- Migration 002 seeds roles and permissions.
- Migration 006 seeds document types.
- Migration 007 seeds job categories.
- Migration 009 seeds global notification templates.
- Migration 017 seeds counselling feedback categories.

Therefore:

- These reusable scripts must not be treated as additional numbered migrations.
- Existing records should be preserved.
- Duplicate records must not be created.
- Existing migration behavior must not be changed silently.
- Seed differences should be reviewed before applying updates.

The migration sequence remains the authoritative schema and initial-data history.

—

## 11. Security Requirements

Seed scripts must never contain:

- Real user passwords.
- Password hashes copied from production.
- API keys.
- Database credentials.
- Payment gateway secrets.
- Private document URLs.
- Applicant personal information.
- Production access tokens.

### RBAC security

- Super Administrator provisioning must be controlled.
- Role assignments must be authorized.
- Permission assignments must follow an approved access policy.
- Backend authorization must enforce effective permissions.
- Client-side visibility restrictions are not security controls.

### Document security

- Store actual files in private object storage.
- Do not store document contents in seed tables.
- Enforce document ownership and access checks.
- Use signed URLs only after authorization.

### Notification security

- Validate template variables.
- Escape untrusted HTML content.
- Never include credentials or private document links.
- Respect user notification preferences.
- Keep security alerts protected from inappropriate suppression.

### Counselling security

- Protect confidential counselling information.
- Restrict feedback and complaint visibility.
- Use authorized reviewers.
- Avoid exposing private student information in notification payloads.

—

## 12. Validation

Recommended validation sequence:

```bash
node migrations/scripts/validate.js
```

Run migration integrity tests:

```bash
node —test migrations/tests/integrity.test.js
```

Run migration tests:

```bash
node —test migrations/tests/migration.test.js
```

Seed scripts should additionally be tested against a disposable PostgreSQL database.

Static migration tests do not prove that seed scripts execute successfully.

—

## 13. Manual Execution

Execute individual scripts only after their prerequisite migrations have been applied.

Example:

```bash
psql “$DATABASE_URL” \
  -v ON_ERROR_STOP=1 \
  -f migrations/sql/data/001_seed_roles.sql
```

Example for permissions:

```bash
psql “$DATABASE_URL” \
  -v ON_ERROR_STOP=1 \
  -f migrations/sql/data/002_seed_permissions.sql
```

Use the same approach for the remaining scripts.

Never execute production seed scripts without verifying their effects and confirming the target database.

—

## 14. Future Seed Data

Future reusable seed scripts may cover:

- Course categories.
- Admission quotas.
- Application workflow statuses.
- Counselling session types.
- Counselling resource categories.
- Notification preferences.
- Employment types.
- Experience levels.
- Job skills.
- Support ticket categories.
- Countries and states.
- Languages and localization.
- Scholarship categories.
- Payment methods.
- Service categories.

Before adding a new seed script, check whether the same reference data already exists in a root migration.

—

## 15. Change Management

When changing reference data:

1. Identify the owning table.
2. Inspect its schema migration.
3. Identify existing canonical identifiers.
4. Review dependent application modules.
5. Determine whether the change is an insert, update, or retirement.
6. Test against a disposable PostgreSQL database.
7. Verify idempotency.
8. Review backward compatibility.
9. Document the change.

Never delete a reference record that is referenced by active applications or historical transactions without a reviewed migration and data-retention plan.

Use inactive or retired states when appropriate.

—

## 16. Final Policy

The `/migrations/sql/data/` directory is the reusable reference-data layer of MedOrbits Global.

Maintain these principles:

- Stable canonical identifiers.
- PostgreSQL compatibility.
- Explicit schema dependencies.
- Idempotent seed operations.
- Transactional verification.
- No duplicate reference records.
- No sensitive production data.
- Controlled RBAC provisioning.
- Clear separation between seed data and migrations.
- Compatibility with existing backend workflows.

All seed scripts must be reviewed and tested before production execution.
