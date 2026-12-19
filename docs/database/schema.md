# MedOrbits Global — Database Schema Reference

**Document:** `docs/database/schema.md`  
**Project:** MedOrbits Global  
**Version:** 1.0.0  
**Classification:** Internal Technical Documentation  
**Status:** Proposed logical schema  
**Owner:** Backend / Database Engineering Team

—

## 1. Purpose

This document defines the logical database schema and data organization standards for MedOrbits Global.

It provides a common reference for:

- Database entities and relationships.
- User and account management.
- Education and course catalogues.
- Admission applications.
- Student services.
- Document management.
- Career and recruitment services.
- Payments and subscriptions.
- Notifications.
- Administrative operations.
- Audit and activity records.

The schema is intended to support a modular education, admissions, student services, and career guidance platform.

**Implementation status:** This is a proposed logical schema, not a verified inventory of existing database tables. Physical table definitions must be validated against the selected database engine and actual application requirements.

## 2. Database Design Principles

The database should follow these principles:

1. Data integrity must be enforced at the database level where practical.
2. Each entity must have a clearly defined responsibility.
3. Primary and foreign keys must be consistent.
4. Sensitive information must receive appropriate protection.
5. Relationships must be explicit.
6. Duplicate records should be minimized.
7. Database indexes must support actual query patterns.
8. Migrations must be version-controlled.
9. Destructive changes require a recovery plan.
10. Database access must follow least privilege.

## 3. Database Technology

The production database engine must be confirmed before implementing physical schema definitions.

Potential engines include:

- MySQL.
- PostgreSQL.

Do not mix engine-specific syntax or assume that SQL types, constraints, indexes, and transaction behavior are interchangeable.

The following logical schema uses database-neutral terminology wherever possible.

## 4. Logical Database Architecture

The proposed schema is divided into functional domains.

| Domain | Responsibility |
|—|—|
| Identity | Users, credentials, sessions, roles |
| Profiles | Applicant and student profiles |
| Education | Courses, institutions, universities |
| Admissions | Applications, counselling, admission status |
| Documents | Upload metadata and verification |
| Payments | Transactions, payment references, refunds |
| Subscriptions | Plans, memberships, renewals |
| Career | Jobs, internships, applications |
| Communication | Notifications and messages |
| Administration | Administrative actions and configuration |
| Auditing | Activity and security records |

## 5. Entity Relationship Overview

The following diagram illustrates the proposed logical relationships. It does not imply that these entities or relationships have already been implemented.

```mermaid
erDiagram
    USERS ||—o| USER_PROFILES : has
    USERS ||—o{ USER_ROLES : assigned
    ROLES ||—o{ USER_ROLES : contains
    USERS ||—o{ APPLICATIONS : submits
    USERS ||—o{ DOCUMENTS : uploads
    APPLICATIONS ||—o{ APPLICATION_DOCUMENTS : requires
    DOCUMENTS ||—o{ APPLICATION_DOCUMENTS : attached
    COURSES ||—o{ APPLICATIONS : selected
    INSTITUTIONS ||—o{ APPLICATIONS : receives
    USERS ||—o{ PAYMENTS : makes
    USERS ||—o{ SUBSCRIPTIONS : holds
    SUBSCRIPTION_PLANS ||—o{ SUBSCRIPTIONS : defines
    PAYMENTS ||—o{ REFUNDS : may_generate
    USERS ||—o{ NOTIFICATIONS : receives
    USERS ||—o{ AUDIT_LOGS : generates
    JOBS ||—o{ JOB_APPLICATIONS : receives
    USERS ||—o{ JOB_APPLICATIONS : submits
```

## 6. Identity and Access Management

### 6.1 `users`

Stores platform account information.

| Column | Suggested type | Description |
|—|—|—|
| id | BIGINT | Primary key |
| email | VARCHAR(255) | Account email |
| phone | VARCHAR(30) | Contact number |
| password_hash | VARCHAR(255) | Password hash |
| status | VARCHAR(30) | Account status |
| email_verified_at | TIMESTAMP | Email verification time |
| phone_verified_at | TIMESTAMP | Phone verification time |
| last_login_at | TIMESTAMP | Last login |
| created_at | TIMESTAMP | Creation time |
| updated_at | TIMESTAMP | Last update |

Requirements:

- Unique account identifiers must be enforced according to the account identity policy.
- Passwords must never be stored in plaintext.
- Account status must use controlled values.
- Authentication secrets must not appear in logs.

### 6.2 `user_profiles`

Stores additional user profile information.

| Column | Suggested type | Description |
|—|—|—|
| id | BIGINT | Primary key |
| user_id | BIGINT | User reference |
| first_name | VARCHAR(100) | First name |
| last_name | VARCHAR(100) | Last name |
| date_of_birth | DATE | Date of birth |
| profile_type | VARCHAR(40) | Applicant, student, employer, etc. |
| country_code | VARCHAR(5) | Country code |
| created_at | TIMESTAMP | Creation time |
| updated_at | TIMESTAMP | Last update |

The profile must reference a valid user.

Avoid storing unnecessary personal information.

### 6.3 `roles`

Stores predefined platform roles.

Suggested roles:

- applicant
- student
- counsellor
- recruiter
- employer
- administrator
- super_admin

Role names are examples. The final role model must follow the approved authorization design.

### 6.4 `user_roles`

Associates users with roles.

| Column | Suggested type | Description |
|—|—|—|
| id | BIGINT | Primary key |
| user_id | BIGINT | User reference |
| role_id | BIGINT | Role reference |
| assigned_at | TIMESTAMP | Assignment time |
| assigned_by | BIGINT | Assigning administrator |

Enforce uniqueness for the appropriate user-role combination.

### 6.5 Additional Identity Entities

Potential additional entities:

| Table | Responsibility |
|—|—|
| `user_sessions` | Session records |
| `password_reset_tokens` | Password recovery |
| `email_verification_tokens` | Email verification |
| `phone_verification_codes` | Phone verification |
| `login_attempts` | Authentication attempt tracking |
| `permissions` | Fine-grained permissions |
| `role_permissions` | Role-to-permission relationships |

Sensitive tokens should be stored securely, preferably as hashes when they are only needed for verification.

## 7. Education and Course Catalogue

### 7.1 `courses`

Stores course information.

| Column | Suggested type | Description |
|—|—|—|
| id | BIGINT | Primary key |
| name | VARCHAR(255) | Course name |
| slug | VARCHAR(255) | Unique URL identifier |
| level | VARCHAR(50) | UG, PG, Diploma, Doctoral |
| discipline | VARCHAR(100) | Academic discipline |
| duration_months | INTEGER | Duration |
| description | TEXT | Course description |
| status | VARCHAR(30) | Publication status |
| created_at | TIMESTAMP | Creation time |
| updated_at | TIMESTAMP | Last update |

### 7.2 `institutions`

Stores educational institution information.

| Column | Suggested type | Description |
|—|—|—|
| id | BIGINT | Primary key |
| name | VARCHAR(255) | Institution name |
| slug | VARCHAR(255) | Unique identifier |
| institution_type | VARCHAR(100) | Institution category |
| country | VARCHAR(100) | Country |
| state | VARCHAR(100) | State or region |
| city | VARCHAR(100) | City |
| website | VARCHAR(500) | Official website |
| status | VARCHAR(30) | Record status |
| created_at | TIMESTAMP | Creation time |
| updated_at | TIMESTAMP | Last update |

### 7.3 Additional Education Entities

| Table | Responsibility |
|—|—|
| `universities` | University records |
| `course_categories` | Course classification |
| `institution_courses` | Courses offered by institutions |
| `entrance_exams` | Entrance examination records |
| `scholarships` | Scholarship information |
| `academic_sessions` | Academic year records |
| `course_eligibility` | Eligibility criteria |
| `institution_fees` | Institution and course fee information |

Where the same institution is represented in multiple catalogues, use a consistent canonical identifier.

Admission dates, fees, eligibility, and regulatory details must be versioned or associated with an academic session when historical accuracy is required.

## 8. Admissions Management

### 8.1 `applications`

Stores admission application records.

| Column | Suggested type | Description |
|—|—|—|
| id | BIGINT | Primary key |
| application_number | VARCHAR(80) | Unique application reference |
| user_id | BIGINT | Applicant reference |
| course_id | BIGINT | Selected course |
| institution_id | BIGINT | Selected institution |
| academic_session_id | BIGINT | Academic session |
| status | VARCHAR(40) | Application status |
| submitted_at | TIMESTAMP | Submission time |
| created_at | TIMESTAMP | Creation time |
| updated_at | TIMESTAMP | Last update |

Suggested statuses:

- draft
- submitted
- under_review
- documents_required
- verified
- approved
- rejected
- withdrawn
- completed

The application status model must be enforced through validated transitions.

### 8.2 `application_status_history`

Tracks application status changes.

| Column | Suggested type | Description |
|—|—|—|
| id | BIGINT | Primary key |
| application_id | BIGINT | Application reference |
| previous_status | VARCHAR(40) | Previous status |
| new_status | VARCHAR(40) | New status |
| changed_by | BIGINT | User or administrator |
| remarks | TEXT | Change explanation |
| created_at | TIMESTAMP | Change time |

Status history should be append-only for ordinary application workflows.

### 8.3 Additional Admission Entities

| Table | Responsibility |
|—|—|
| `application_documents` | Documents associated with applications |
| `application_notes` | Internal review notes |
| `application_assignments` | Counsellor or reviewer assignment |
| `admission_offers` | Admission offers |
| `admission_decisions` | Admission decision records |
| `counselling_registrations` | Counselling participation |
| `seat_allocations` | Seat-allotment records |

Sensitive internal notes must not be exposed through ordinary applicant APIs.

## 9. Document Management

### 9.1 `documents`

Stores metadata for uploaded documents.

| Column | Suggested type | Description |
|—|—|—|
| id | BIGINT | Primary key |
| user_id | BIGINT | Document owner |
| document_type | VARCHAR(80) | Document category |
| original_filename | VARCHAR(255) | Original filename |
| storage_key | VARCHAR(500) | Private storage reference |
| mime_type | VARCHAR(150) | Verified content type |
| file_size_bytes | BIGINT | File size |
| checksum | VARCHAR(128) | Integrity value |
| verification_status | VARCHAR(40) | Verification state |
| uploaded_at | TIMESTAMP | Upload time |
| created_at | TIMESTAMP | Creation time |

Do not store private document contents directly in ordinary metadata columns.

### 9.2 `document_verifications`

Stores document verification history.

| Column | Suggested type | Description |
|—|—|—|
| id | BIGINT | Primary key |
| document_id | BIGINT | Document reference |
| reviewer_id | BIGINT | Reviewer |
| status | VARCHAR(40) | Verification result |
| remarks | TEXT | Review notes |
| verified_at | TIMESTAMP | Review time |

### 9.3 Document Security Requirements

- Store files in private storage.
- Validate file content, not only filename extensions.
- Apply upload size limits.
- Scan files where appropriate.
- Restrict access by ownership and permission.
- Avoid predictable public download URLs.
- Log sensitive document access.
- Define retention and deletion rules.

## 10. Payments and Financial Records

### 10.1 `payments`

Stores payment transaction references.

| Column | Suggested type | Description |
|—|—|—|
| id | BIGINT | Primary key |
| user_id | BIGINT | Payer |
| payment_reference | VARCHAR(120) | Internal reference |
| provider_reference | VARCHAR(150) | Provider transaction ID |
| amount_minor | BIGINT | Amount in smallest currency unit |
| currency | CHAR(3) | Currency code |
| status | VARCHAR(40) | Payment status |
| payment_provider | VARCHAR(80) | Provider name |
| paid_at | TIMESTAMP | Payment time |
| created_at | TIMESTAMP | Creation time |

Use integer minor currency units or an appropriately precise decimal representation. Do not use floating-point types for financial calculations.

### 10.2 `refunds`

Stores refund records.

| Column | Suggested type | Description |
|—|—|—|
| id | BIGINT | Primary key |
| payment_id | BIGINT | Original payment |
| refund_reference | VARCHAR(120) | Internal refund reference |
| amount_minor | BIGINT | Refund amount |
| currency | CHAR(3) | Currency code |
| status | VARCHAR(40) | Refund status |
| processed_at | TIMESTAMP | Processing time |
| created_at | TIMESTAMP | Creation time |

### 10.3 Payment Security

- Verify payment provider webhooks.
- Use idempotency controls.
- Reconcile provider and application records.
- Restrict access to financial information.
- Do not store card security codes.
- Do not store full payment credentials.
- Preserve transaction audit records.

## 11. Subscription Management

### 11.1 `subscription_plans`

Stores subscription plan definitions.

| Column | Suggested type | Description |
|—|—|—|
| id | BIGINT | Primary key |
| name | VARCHAR(150) | Plan name |
| code | VARCHAR(80) | Unique plan code |
| amount_minor | BIGINT | Plan price |
| currency | CHAR(3) | Currency code |
| billing_interval | VARCHAR(30) | Monthly, annual, etc. |
| status | VARCHAR(30) | Plan status |
| created_at | TIMESTAMP | Creation time |

### 11.2 `subscriptions`

Stores user subscriptions.

| Column | Suggested type | Description |
|—|—|—|
| id | BIGINT | Primary key |
| user_id | BIGINT | Subscriber |
| plan_id | BIGINT | Selected plan |
| status | VARCHAR(40) | Subscription status |
| started_at | TIMESTAMP | Start time |
| current_period_start | TIMESTAMP | Current billing period |
| current_period_end | TIMESTAMP | Period end |
| cancelled_at | TIMESTAMP | Cancellation time |
| created_at | TIMESTAMP | Creation time |

Subscription states and renewal rules must be defined by the billing service.

## 12. Career and Recruitment

### 12.1 `jobs`

Stores job and recruitment opportunities.

| Column | Suggested type | Description |
|—|—|—|
| id | BIGINT | Primary key |
| employer_id | BIGINT | Employer reference |
| title | VARCHAR(255) | Job title |
| description | TEXT | Job description |
| location | VARCHAR(255) | Job location |
| employment_type | VARCHAR(60) | Employment type |
| status | VARCHAR(30) | Publication status |
| published_at | TIMESTAMP | Publication time |
| created_at | TIMESTAMP | Creation time |

### 12.2 `job_applications`

Stores applications submitted for jobs.

| Column | Suggested type | Description |
|—|—|—|
| id | BIGINT | Primary key |
| job_id | BIGINT | Job reference |
| user_id | BIGINT | Applicant |
| status | VARCHAR(40) | Application status |
| applied_at | TIMESTAMP | Submission time |
| updated_at | TIMESTAMP | Last update |

### 12.3 Additional Career Entities

| Table | Responsibility |
|—|—|
| `employers` | Employer information |
| `internships` | Internship opportunities |
| `internship_applications` | Internship applications |
| `career_profiles` | Career-specific profile data |
| `recruitment_assignments` | Recruitment workflow |
| `job_status_history` | Job application status changes |

## 13. Notifications and Communication

### 13.1 `notifications`

Stores notification metadata.

| Column | Suggested type | Description |
|—|—|—|
| id | BIGINT | Primary key |
| user_id | BIGINT | Recipient |
| notification_type | VARCHAR(80) | Notification category |
| title | VARCHAR(255) | Notification title |
| message | TEXT | Notification content |
| status | VARCHAR(30) | Delivery state |
| read_at | TIMESTAMP | Read time |
| created_at | TIMESTAMP | Creation time |

### 13.2 Additional Communication Entities

| Table | Responsibility |
|—|—|
| `notification_deliveries` | Delivery attempts |
| `email_logs` | Email delivery metadata |
| `sms_logs` | SMS delivery metadata |
| `support_tickets` | Support requests |
| `support_messages` | Ticket communication |

Avoid storing unnecessary sensitive information in notification messages and delivery logs.

## 14. Administration and Auditing

### 14.1 `audit_logs`

Stores important administrative and security events.

| Column | Suggested type | Description |
|—|—|—|
| id | BIGINT | Primary key |
| actor_user_id | BIGINT | Acting user, nullable for system events |
| action | VARCHAR(120) | Event action |
| resource_type | VARCHAR(100) | Affected resource type |
| resource_id | VARCHAR(120) | Affected resource identifier |
| request_id | VARCHAR(120) | Request correlation identifier |
| ip_address | VARCHAR(45) | Source IP, where appropriate |
| created_at | TIMESTAMP | Event time |

Audit records should be protected from unauthorized modification.

Avoid logging passwords, tokens, private keys, or full sensitive document contents.

### 14.2 Additional Administrative Entities

| Table | Responsibility |
|—|—|
| `system_settings` | Approved system configuration |
| `admin_activity_logs` | Administrative activity |
| `access_requests` | Access approval workflow |
| `verification_requests` | Verification workflow |
| `support_assignments` | Support ownership |

Sensitive system configuration should remain in secure configuration management rather than ordinary database settings.

## 15. Common Database Conventions

### 15.1 Primary Keys

Use a consistent primary-key strategy across related tables.

Recommended logical convention:

```text
id
```

Choose the physical data type based on the selected database engine and expected scale.

### 15.2 Foreign Keys

Use explicit foreign-key constraints for relationships where practical.

Naming convention:

```text
fk_<table>_<referenced_table>
```

Example:

```text
fk_applications_users
```

### 15.3 Indexes

Use descriptive index names.

```text
idx_<table>_<column>
uq_<table>_<column>
```

Examples:

```text
idx_applications_user_id
idx_applications_status
uq_users_email
```

### 15.4 Timestamps

Use consistent timestamp fields:

- `created_at`
- `updated_at`
- `deleted_at`, only where soft deletion is justified.

Store timestamps consistently, preferably in UTC, and convert them for display.

### 15.5 Status Values

Status fields must use controlled, documented values.

Avoid inconsistent variations such as:

```text
active
Active
ACTIVE
enabled
```

Use one canonical representation for each domain.

## 16. Data Integrity Rules

The schema should enforce:

- Primary-key uniqueness.
- Foreign-key validity.
- Required-field constraints.
- Appropriate unique constraints.
- Valid numeric ranges.
- Referential integrity.
- Consistent relationship ownership.
- Financial amount precision.
- Controlled status values.

Application validation must complement database constraints, not replace them.

## 17. Indexing Strategy

Indexes should be based on actual application queries.

Potential indexing priorities:

| Table | Candidate columns |
|—|—|
| users | email, status |
| applications | application_number, user_id, status |
| documents | user_id, verification_status |
| payments | payment_reference, user_id, status |
| subscriptions | user_id, status |
| jobs | employer_id, status |
| job_applications | job_id, user_id, status |
| notifications | user_id, created_at |
| audit_logs | actor_user_id, created_at, request_id |

These are candidates, not mandatory indexes. Validate them using query plans and workload measurements.

## 18. Data Privacy and Retention

The database must support appropriate data lifecycle controls.

Requirements:

- Collect only necessary information.
- Restrict access to personal records.
- Define retention periods.
- Apply deletion or anonymization where appropriate.
- Protect sensitive identifiers.
- Avoid unnecessary duplication.
- Restrict exports.
- Audit privileged data access.
- Coordinate data deletion with document storage and backups.

Retention and deletion rules must be reviewed against applicable legal and contractual requirements.

## 19. Migration Management

All schema changes must be managed through version-controlled migrations.

Requirements:

- Unique migration identifiers.
- Immutable applied migrations.
- Checksum verification.
- Controlled execution.
- Migration history.
- Testing before production.
- Recovery planning.
- Post-migration validation.

Reference:

`docs/database/migrations.md`

Do not modify production schemas manually without an approved change record and a documented reconciliation process.

## 20. Performance and Scalability

Consider:

- Query execution plans.
- Index selectivity.
- Connection pool limits.
- Pagination.
- Large-table growth.
- Archival policies.
- Transaction boundaries.
- Lock contention.
- Read/write workload separation, where justified.
- Background processing for expensive operations.

Avoid premature database partitioning or replication without workload evidence.

## 21. Schema Verification Checklist

Before implementing a table:

- [ ] Entity responsibility defined.
- [ ] Primary key selected.
- [ ] Required fields identified.
- [ ] Data types selected for the target engine.
- [ ] Unique constraints reviewed.
- [ ] Foreign keys identified.
- [ ] Indexes justified.
- [ ] Sensitive fields identified.
- [ ] Retention requirements reviewed.
- [ ] Migration created.
- [ ] Tests written.
- [ ] Repository and service integration reviewed.

## 22. Related Documentation

| Document | Purpose |
|—|—|
| `docs/database/README.md` | Database documentation index |
| `docs/database/migrations.md` | Migration standards |
| `docs/architecture/overview.md` | System architecture |
| `docs/architecture/data-flow.md` | Application data flows |
| `docs/architecture/folder-structure.md` | Repository organization |
| `docs/security/backup-recovery.md` | Backup and restoration |
| `docs/security/incident-response.md` | Incident response |
| `docs/api/README.md` | API documentation standards |

## 23. Definition of Done

The database schema is ready for implementation when:

1. The database engine is confirmed.
2. Entities and relationships are reviewed.
3. Physical column types are finalized.
4. Constraints and indexes are justified.
5. Sensitive fields are classified.
6. Retention requirements are defined.
7. Migration files are prepared.
8. Database tests are implemented.
9. Application repositories match the schema.
10. Backup and recovery requirements are addressed.
11. Documentation matches the approved implementation.

—

**Database principle:** The MedOrbits database must provide a consistent, secure, maintainable source of truth for platform accounts, education records, admissions, documents, payments, subscriptions, and career services. Every physical schema change must be versioned, reviewed, and validated.
