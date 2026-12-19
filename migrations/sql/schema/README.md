# MedOrbits Global — Database Schema Resources

**Project:** MedOrbits Global  
**Directory:** `/migrations/sql/schema/`  
**Database Engine:** PostgreSQL  
**Minimum PostgreSQL Version:** 12  
**Version:** 1.0.0

—

## 1. Purpose

The `schema` directory contains reusable PostgreSQL database setup scripts, common database definitions, and schema verification utilities.

It provides a structured reference layer for:

- PostgreSQL extensions.
- Database namespaces.
- Reusable domain types.
- ENUM types.
- Common database functions.
- Common trigger functions.
- Index inspection and optimization.
- Database constraint auditing.
- Schema verification.

These resources establish consistent database conventions across MedOrbits Global.

**Important:** This directory is not an independent production migration sequence. All permanent production schema changes must be managed through the numbered root migrations.

—

## 2. Directory Structure

```text
migrations/
└── sql/
    └── schema/
        ├── README.md
        ├── 001_extensions.sql
        ├── 002_schemas.sql
        ├── 003_domains.sql
        ├── 004_enums.sql
        ├── 005_common_functions.sql
        ├── 006_common_triggers.sql
        ├── 007_common_indexes.sql
        ├── 008_constraints.sql
        └── 009_schema_verification.sql
```

—

## 3. Script Inventory

| File | Responsibility | Type |
|—|—|—|
| `001_extensions.sql` | Enable PostgreSQL extensions | Setup |
| `002_schemas.sql` | Define database namespaces | Setup |
| `003_domains.sql` | Define reusable validation domains | Reference |
| `004_enums.sql` | Define reusable ENUM types | Reference |
| `005_common_functions.sql` | Common utility functions | Reference |
| `006_common_triggers.sql` | Common trigger functions | Reference |
| `007_common_indexes.sql` | Inspect indexes and performance | Diagnostic |
| `008_constraints.sql` | Inspect database integrity constraints | Diagnostic |
| `009_schema_verification.sql` | Verify database schema and objects | Verification |

—

## 4. File Responsibilities

### 4.1 PostgreSQL Extensions

**File:** `001_extensions.sql`

Enables selected PostgreSQL extensions:

- `pgcrypto`
- `citext`
- `pg_trgm`

Responsibilities:

- Cryptographic database utilities.
- Case-insensitive text operations.
- Trigram similarity and search support.

Extension availability and installation privileges must be verified on the target PostgreSQL provider.

### 4.2 Database Schemas

**File:** `002_schemas.sql`

Defines logical database namespaces:

| Schema | Responsibility |
|—|—|
| `public` | Existing migration compatibility |
| `app` | Shared application services |
| `identity` | Authentication and authorization |
| `education` | Colleges, universities and courses |
| `admissions` | Applications and documents |
| `recruitment` | Employers and job listings |
| `billing` | Payments and subscriptions |
| `counselling` | Counselling workflows |
| `messaging` | Notifications and messaging |
| `audit` | Audit and security records |
| `integrations` | External integrations |
| `reporting` | Analytics and reporting |
| `staging` | Temporary import data |

Existing migrations 001–020 create objects in `public`. Creating additional schemas does not move existing tables.

Schema migration and object relocation require separate reviewed migrations.

### 4.3 Reusable Domains

**File:** `003_domains.sql`

Defines reusable PostgreSQL DOMAIN types for:

- Email addresses.
- Phone numbers.
- Country codes.
- Currency codes.
- URL slugs.
- Reference codes.
- Geographic coordinates.
- Monetary amounts.
- Percentages and ratings.
- Academic years.
- Admission years.
- File sizes.
- SHA-256 hashes.
- Integer quantities and durations.

Domains provide database-level value validation.

They do not replace application-level validation.

### 4.4 ENUM Types

**File:** `004_enums.sql`

Defines controlled ENUM types for:

- User account statuses.
- Application workflow statuses.
- Application note visibility.
- Notification channels.
- Payment providers.
- Payment types.

Use ENUMs for relatively stable values.

Use relational reference tables for frequently changing classifications such as:

- Job categories.
- Document types.
- Counselling categories.
- Permissions.
- Course categories.
- Notification templates.

Do not rename or remove existing ENUM values without a reviewed migration.

### 4.5 Common Functions

**File:** `005_common_functions.sql`

Provides reusable functions:

| Function | Purpose |
|—|—|
| `normalize_email()` | Normalize email text |
| `normalize_phone()` | Remove common phone formatting |
| `slugify()` | Generate URL-friendly slugs |
| `try_bigint()` | Safely convert text to BIGINT |
| `try_uuid()` | Safely convert text to UUID |
| `current_actor_id()` | Read transaction actor context |
| `current_request_id()` | Read request context |
| `current_correlation_id()` | Read correlation context |
| `jsonb_object_or_empty()` | Normalize JSONB objects |
| `touch_updated_at()` | Update timestamp values |

Audit context functions read transaction-local settings. They do not authenticate users or independently write audit records.

### 4.6 Common Triggers

**File:** `006_common_triggers.sql`

Provides reusable trigger functions:

- `set_created_updated_at()`
- `set_updated_at()`
- `prevent_created_at_change()`
- `prevent_id_change()`
- `prevent_hard_delete()`
- `set_soft_delete_timestamp()`
- `validate_jsonb_object()`

These functions must be attached selectively.

Do not attach generic triggers to tables that already have specialized migration-defined triggers without reviewing possible duplicate behavior.

### 4.7 Common Indexes

**File:** `007_common_indexes.sql`

Provides index inventory and diagnostic queries.

Inspection areas:

- Index definitions.
- Index validity.
- Index readiness.
- Index sizes.
- Potential duplicate indexes.
- Index usage statistics.
- Table scan statistics.
- Important application table coverage.

This file does not automatically create additional production indexes.

Index changes require workload analysis and reviewed migrations.

### 4.8 Database Constraints

**File:** `008_constraints.sql`

Provides database integrity inspection for:

- Primary keys.
- Foreign keys.
- Unique constraints.
- CHECK constraints.
- Unvalidated constraints.
- Missing primary keys.
- Foreign key index coverage.

It also provides recommended integrity review areas for identity, admissions, education, recruitment, billing, counselling and communication.

Cross-table ownership and authorization requirements may require transactional backend logic.

### 4.9 Schema Verification

**File:** `009_schema_verification.sql`

Provides a comprehensive database verification report.

It checks:

- PostgreSQL server version.
- Required extensions.
- Database namespaces.
- Expected application tables.
- Primary and foreign keys.
- Unique and CHECK constraints.
- Invalid indexes.
- Trigger installation and status.
- Common functions.
- ENUM and DOMAIN types.
- Migration tracking.
- Schema privileges.
- Database object inventory.

The script reports missing objects without automatically repairing them.

—

## 5. Execution Strategy

The recommended setup order is:

```text
PostgreSQL Database
        |
        v
001_extensions.sql
        |
        v
002_schemas.sql
        |
        v
003_domains.sql
        |
        v
004_enums.sql
        |
        v
005_common_functions.sql
        |
        v
006_common_triggers.sql
        |
        v
Existing Root Migrations
        |
        v
007_common_indexes.sql
        |
        v
008_constraints.sql
        |
        v
009_schema_verification.sql
```

This sequence is a reference workflow, not an instruction to execute every script automatically.

Before running any script, inspect its dependencies and compare it with the existing root migrations.

In particular:

- Existing migrations may already define equivalent functions, indexes, types or triggers.
- Existing migrations 001–020 remain authoritative.
- Diagnostic scripts can be run after the corresponding schema objects are available.
- Any new permanent production object must be introduced through a reviewed versioned migration.

—

## 6. Relationship with Root Migrations

The root migration directory is the authoritative production schema history.

Existing migration sequence:

```text
/migrations/
├── 001_create_users.sql
├── 002_create_roles_permissions.sql
├── 003_backfill_user_roles.sql
├── 004_create_colleges_universities.sql
├── 005_create_applications.sql
├── 006_create_documents.sql
├── 007_create_jobs_employers.sql
├── 008_create_payments_subscriptions.sql
├── 009_create_notifications.sql
├── 010_create_audit_logs.sql
├── 011_create_application_review_history.sql
├── 012_create_application_notes.sql
├── 013_create_application_assignments.sql
├── 014_create_application_checklists.sql
├── 015_create_counselling_sessions.sql
├── 016_create_counselling_availability.sql
├── 017_create_counselling_feedback.sql
├── 018_create_counselling_resources.sql
├── 019_create_counselling_notifications.sql
└── 020_create_counselling_communication.sql
```

The schema reference files must not:

- Replace existing migration definitions.
- Introduce an independent migration version sequence.
- Modify production objects without version tracking.
- Create conflicting duplicate constraints or triggers.
- Change existing column types without a reviewed migration.

—

## 7. SQL Coding Standards

All SQL files must follow these conventions:

### File headers

Each file should include:

- Project name.
- Exact file path.
- Version.
- Database engine.
- Purpose.
- Dependencies.
- Execution considerations.

### SQL formatting

- Use uppercase SQL keywords.
- Use lowercase snake_case identifiers.
- Qualify application objects with schema names.
- Use meaningful constraint and index names.
- Include comments for non-obvious behavior.
- Keep logical operations grouped into sections.

### Transaction handling

Use explicit transactions for scripts that support transactional execution.

```sql
BEGIN;

— Database operations.

COMMIT;
```

Do not put `CREATE INDEX CONCURRENTLY` inside an explicit transaction block.

### Idempotency

Prefer guarded creation where PostgreSQL supports it.

Examples:

```sql
CREATE SCHEMA IF NOT EXISTS app;

CREATE EXTENSION IF NOT EXISTS pgcrypto;
```

For functions:

```sql
CREATE OR REPLACE FUNCTION public.example_function()
RETURNS TEXT
LANGUAGE SQL
AS $$
    SELECT ‘example’;
$$;
```

Do not assume `CREATE OR REPLACE` can change every aspect of an existing function signature or return type.

—

## 8. Security Standards

### Database privileges

- Use dedicated database roles.
- Avoid application connections as database superuser.
- Grant schema privileges explicitly.
- Restrict access to audit and security objects.
- Restrict access to private applicant and document data.
- Review `search_path` settings.

### Sensitive information

Never store these values in reusable SQL files:

- Production passwords.
- Database connection strings.
- API keys.
- Payment gateway credentials.
- Applicant personal information.
- Private document URLs.
- Authentication tokens.

### Audit and compliance

- Preserve audit event integrity.
- Restrict access to audit records.
- Apply documented retention policies.
- Use controlled archival operations.
- Avoid storing unnecessary personal information in event payloads.

—

## 9. Testing and Validation

Recommended commands:

### Static migration validation

```bash
node migrations/scripts/validate.js
```

### Migration integrity tests

```bash
node —test migrations/tests/integrity.test.js
```

### Migration tests

```bash
node —test migrations/tests/migration.test.js
```

### Execute schema verification

```bash
psql “$DATABASE_URL” \
  -v ON_ERROR_STOP=1 \
  -f migrations/sql/schema/009_schema_verification.sql
```

Static validation does not prove that every SQL resource executes successfully.

Test database scripts against a disposable PostgreSQL database before staging or production deployment.

—

## 10. Performance Standards

Before adding indexes or changing database structures:

1. Identify the actual application query.
2. Review query frequency.
3. Inspect `EXPLAIN (ANALYZE, BUFFERS)`.
4. Review existing indexes.
5. Estimate additional write and storage overhead.
6. Check foreign key indexing.
7. Test representative data volumes.
8. Document the performance result.
9. Introduce approved changes through versioned migrations.

Do not remove indexes solely because usage statistics show zero scans.

—

## 11. Schema Change Management

Any permanent schema change must follow this process:

1. Identify the affected module.
2. Inspect existing migrations.
3. Review dependent database objects.
4. Check application repository and controller usage.
5. Write a versioned migration.
6. Prepare rollback SQL where appropriate.
7. Test migration and rollback behavior.
8. Run integrity and schema verification.
9. Review security and performance impact.
10. Approve deployment.

Do not edit an already-applied production migration to introduce a new schema change.

—

## 12. Operational Recommendations

Recommended operational practices:

- Keep PostgreSQL version consistent across development, staging and production.
- Maintain database backups before structural changes.
- Use the migration runner for production migrations.
- Monitor long-running queries and lock contention.
- Review database growth and index bloat.
- Monitor failed migrations.
- Reconcile database schema against migration history.
- Retain execution and verification reports.
- Restrict production database access.

—

## 13. Known Compatibility Considerations

The existing MedOrbits migration architecture uses the `public` schema.

The additional namespaces defined in `002_schemas.sql` are organizational namespaces only until objects are deliberately moved through versioned migrations.

Some reusable definitions overlap with existing migration functions, constraints, ENUM-like CHECK constraints and triggers.

Therefore:

- Inspect existing definitions before applying setup scripts.
- Avoid duplicate trigger behavior.
- Avoid replacing specialized audit functions with generic utilities.
- Do not convert existing text columns to DOMAIN or ENUM types automatically.
- Do not create indexes already present in root migrations.
- Verify the exact migration tracking schema before relying on diagnostic queries.

—

## 14. Future Extensions

Future schema resources may include:

- Partitioning strategies.
- Row-level security policies.
- Materialized view definitions.
- Full-text search configuration.
- Query monitoring utilities.
- Data retention helpers.
- Backup verification scripts.
- Database health diagnostics.
- Performance benchmark queries.
- Replication and recovery checks.

Any permanent production implementation must use the root migration system.

—

## 15. Final Architecture Policy

The `/migrations/sql/schema/` directory is the reusable PostgreSQL schema reference and diagnostic layer of MedOrbits Global.

Maintain these principles:

- PostgreSQL compatibility.
- Explicit object ownership.
- Clear schema boundaries.
- Reusable database utilities.
- Controlled trigger installation.
- Reviewed index changes.
- Referential integrity.
- Secure database privileges.
- Transaction-aware operations.
- No duplicate production schema definitions.
- Versioned production changes.
- Repeatable verification.

**Final rule:** Root migrations define the actual production database history. Schema reference scripts support setup, inspection, and standardization; they do not replace that history.
