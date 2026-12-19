# MedOrbits Global — Database Migrations

**Project:** MedOrbits Global  
**Directory:** `/migrations/`  
**Database Engine:** PostgreSQL  
**Migration Format:** SQL  
**Migration Runner:** Node.js ES Modules  
**Minimum Node.js:** 20.0.0  
**Checksum Algorithm:** SHA-256  
**Migration System Version:** 1.0.0

—

## 1. Purpose

The `/migrations/` directory contains the version-controlled database schema evolution system for MedOrbits Global.

It manages:

- Initial database infrastructure.
- Application database schema creation.
- Database table and relationship changes.
- Indexes, constraints, functions, and triggers.
- Reference and seed data.
- Migration execution and status tracking.
- Migration rollback procedures.
- Schema validation and integrity testing.
- Database audit and operational reports.

All production database schema changes must be represented by reviewed, version-controlled migrations.

—

## 2. Directory Structure

```text
migrations/
│
├── README.md
├── .gitkeep
│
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
├── 020_create_counselling_communication.sql
│
├── versions/
│   └── 000001_initial_schema.sql
│
├── rollback/
│   ├── 000001_initial_schema.down.sql
│   ├── 000002_001_create_users.down.sql
│   ├── 000003_002_create_roles_permissions.down.sql
│   └── ...
│
├── scripts/
│   ├── migrate.js
│   ├── rollback.js
│   ├── status.js
│   └── validate.js
│
├── tests/
│   ├── integrity.test.js
│   └── migration.test.js
│
├── sql/
│   ├── data/
│   ├── schema/
│   └── indexes/
│
└── reports/
    ├── README.md
    ├── .gitkeep
    ├── templates/
    │   ├── migration-report.template.json
    │   ├── validation-report.template.json
    │   ├── rollback-report.template.json
    │   └── schema-audit.template.json
    ├── validation/
    ├── execution/
    ├── rollback/
    ├── schema-audit/
    ├── performance/
    └── archive/
```

The tree documents the intended organization. Optional directories and individual rollback files must exist before their corresponding operations can be used.

—

## 3. Migration Versioning

The migration system uses two related version identifiers:

1. **Root migration number:** Three-digit identifier in the SQL filename.
2. **Database migration version:** Six-digit identifier stored in `public.schema_migrations`.

### Version mapping

| Migration file | Database version |
|—|—|
| `000001_initial_schema.sql` | `000001` |
| `001_create_users.sql` | `000002` |
| `002_create_roles_permissions.sql` | `000003` |
| `003_backfill_user_roles.sql` | `000004` |
| `020_create_counselling_communication.sql` | `000021` |

The bootstrap migration is version `000001`.

Root migration `001` therefore maps to database version `000002`.

Do not reuse an existing migration number.

Do not renumber migrations that have already been applied in a shared environment.

—

## 4. Bootstrap Migration

**File:**

```text
versions/000001_initial_schema.sql
```

The bootstrap migration establishes the migration management infrastructure.

It creates:

- `public.schema_migrations`
- `public.schema_migration_lock`
- `public.schema_migration_settings`
- `public.v_schema_migration_status`
- `set_schema_migration_updated_at()`

The migration history table tracks:

- Version.
- Migration name.
- Migration filename and path.
- SHA-256 checksum.
- Execution status.
- Start and completion timestamps.
- Execution duration.
- Executor information.
- Application and database versions.
- Rollback information.
- Error details.
- Additional metadata.

### Bootstrap policy

- Bootstrap must be initialized before normal root migrations.
- Bootstrap version `000001` is protected by the normal rollback runner.
- Bootstrap teardown is manual-only.
- Do not treat `000001_initial_schema.down.sql` as a normal rollback target.
- Back up the database before any manual bootstrap teardown.

—

## 5. Current Migration Inventory

The following root migrations define the current schema sequence.

| Version | Migration | Responsibility |
|—|—|—|
| 001 | `create_users` | User accounts and profiles |
| 002 | `create_roles_permissions` | RBAC and permissions |
| 003 | `backfill_user_roles` | Legacy role migration |
| 004 | `create_colleges_universities` | Institutions and colleges |
| 005 | `create_applications` | Admission applications |
| 006 | `create_documents` | Document management |
| 007 | `create_jobs_employers` | Recruitment and employers |
| 008 | `create_payments_subscriptions` | Payments and subscriptions |
| 009 | `create_notifications` | Global notification infrastructure |
| 010 | `create_audit_logs` | Audit and security records |
| 011 | `create_application_review_history` | Application review workflow |
| 012 | `create_application_notes` | Application notes |
| 013 | `create_application_assignments` | Staff and team assignments |
| 014 | `create_application_checklists` | Application checklists |
| 015 | `create_counselling_sessions` | Counselling sessions |
| 016 | `create_counselling_availability` | Counsellor availability |
| 017 | `create_counselling_feedback` | Feedback and complaints |
| 018 | `create_counselling_resources` | Counselling resources |
| 019 | `create_counselling_notifications` | Counselling notifications |
| 020 | `create_counselling_communication` | Counselling conversations and messages |

**Current root migration count:** 20

**Latest database migration version:** `000021`

This inventory must be updated whenever a new root migration is formally introduced.

—

## 6. Migration File Standards

Use this naming convention:

```text
NNN_descriptive_migration_name.sql
```

Examples:

```text
021_create_student_enquiries.sql
022_create_admission_events.sql
023_add_application_reference.sql
```

Every migration should:

1. Have a unique sequential three-digit number.
2. Use a descriptive lowercase filename.
3. Include a purpose comment.
4. Document prerequisites and dependencies.
5. Use PostgreSQL-compatible SQL.
6. Include appropriate constraints and indexes.
7. Consider data preservation and rollback implications.
8. Be safe to review before execution.
9. Avoid unrelated schema changes.
10. Be tested before production deployment.

### Recommended SQL header

```sql
— =============================================================================
— MedOrbits Global
— Migration: NNN_descriptive_name.sql
— Version: NNN
— Database: PostgreSQL
— Purpose: Describe the migration.
— Dependencies: List prerequisite migrations.
— =============================================================================
```

—

## 7. SQL Transaction Policy

The existing root migrations use explicit transaction boundaries.

The current migration runner must be compatible with the transaction strategy used by those files.

Before changing transaction ownership:

- Review `scripts/migrate.js`.
- Review every migration’s transaction statements.
- Review rollback execution behavior.
- Verify failure handling and migration history consistency.
- Test interrupted migration recovery.

Do not combine runner-managed transactions with SQL files that independently commit unless the runner explicitly supports that design.

### Important

Migration `003_backfill_user_roles.sql` must be checked for temporary-table lifecycle and transaction behavior. A temporary table declared `ON COMMIT DROP` cannot be queried after the transaction commits.

—

## 8. Database Migration History

The authoritative migration history is stored in:

```text
public.schema_migrations
```

Typical statuses include:

| Status | Meaning |
|—|—|
| `pending` | Migration is waiting to run |
| `running` | Migration execution has started |
| `applied` | Migration completed successfully |
| `failed` | Migration execution failed |
| `rolled_back` | Migration was successfully rolled back |
| `skipped` | Migration was intentionally skipped |

Migration history must not be manually edited to conceal failed or interrupted operations.

Any recovery must be documented and verified against the actual database schema.

—

## 9. Migration Execution Scripts

The migration management scripts are located in:

```text
scripts/
```

### 9.1 migrate.js

Responsible for:

- Discovering migration files.
- Validating migration sequence.
- Calculating SHA-256 checksums.
- Checking previously applied migrations.
- Acquiring the migration advisory lock.
- Executing eligible migrations.
- Recording migration status.
- Reporting execution results.

### 9.2 rollback.js

Responsible for:

- Identifying applied migrations.
- Selecting rollback targets.
- Verifying original migration checksums.
- Finding corresponding rollback scripts.
- Acquiring the migration advisory lock.
- Executing rollback operations.
- Updating migration history.
- Recording rollback results.

Rollback execution requires explicit confirmation according to the runner’s CLI policy.

### 9.3 status.js

Responsible for:

- Reading migration history.
- Discovering available migrations.
- Comparing stored and current checksums.
- Identifying pending migrations.
- Detecting failed migrations.
- Detecting missing files and orphaned history.
- Reporting rollback availability.

### 9.4 validate.js

Responsible for:

- Checking directory structure.
- Validating migration filenames.
- Checking migration sequence.
- Validating SQL transaction boundaries.
- Detecting unsupported SQL constructs.
- Checking rollback filenames.
- Validating required scripts and tests.

Static validation does not prove that SQL executes successfully against PostgreSQL.

—

## 10. Rollback Standards

Rollback scripts are stored in:

```text
rollback/
```

### Naming convention

For a root migration:

```text
000002_001_create_users.down.sql
```

The general pattern is:

```text
<six-digit-database-version>_<three-digit-root-number>_<migration-name>.down.sql
```

Examples:

| Original migration | Rollback file |
|—|—|
| `001_create_users.sql` | `000002_001_create_users.down.sql` |
| `002_create_roles_permissions.sql` | `000003_002_create_roles_permissions.down.sql` |
| `005_create_applications.sql` | `000006_005_create_applications.down.sql` |

### Rollback requirements

- Every rollback must correspond to an existing migration.
- Rollback scripts must be reviewed before execution.
- Rollback operations must preserve unrelated data.
- Dependencies must be considered.
- Destructive operations require explicit approval.
- Production rollback requires a verified backup.
- Rollback results must be recorded.

### Transaction ownership

Normal rollback scripts are executed inside the rollback runner’s transaction.

Therefore, rollback SQL files must not contain their own:

```sql
BEGIN;
COMMIT;
ROLLBACK;
```

The bootstrap teardown is a separate manual-only operation.

### Important

A rollback file must reflect the actual objects created by its corresponding migration. Do not assume function or trigger names without checking the original migration.

—

## 11. SQL Resource Directories

The `sql/` directory contains reusable SQL resources and reference scripts.

### sql/data/

Contains reusable seed and reference data.

Examples:

- Roles.
- Permissions.
- Document types.
- Job categories.
- Notification templates.
- Counselling categories.

### sql/schema/

Contains reusable schema reference scripts.

Examples:

- Extensions.
- Schemas.
- Domains.
- Enumerated types.
- Common functions.
- Common triggers.
- Constraints.
- Schema verification.

### sql/indexes/

Contains index reference and performance inspection scripts.

Examples:

- User indexes.
- RBAC indexes.
- College indexes.
- Application indexes.
- Document indexes.
- Payment indexes.
- Counselling indexes.

### Policy

The `sql/` directory is not a second migration sequence.

Production schema changes must be introduced through numbered root migrations.

Use special care with `CREATE INDEX CONCURRENTLY`, because PostgreSQL does not allow it inside a normal transaction block.

—

## 12. Testing

Automated tests are located in:

```text
tests/
```

Current test files:

```text
tests/integrity.test.js
tests/migration.test.js
```

### integrity.test.js

Checks:

- Required directory structure.
- Bootstrap presence.
- Root migration numbering.
- Transaction boundaries.
- Rollback filename conventions.
- Rollback transaction restrictions.
- Required management scripts.

### migration.test.js

Checks:

- Expected migration inventory.
- Table creation statements.
- Migration dependencies.
- SQL conventions.
- Transaction consistency.
- Counselling context settings.
- Migration infrastructure compatibility.

These are static tests unless a test explicitly connects to a database.

Schema assumptions in static tests must be reconciled against the actual SQL files. A test passing does not replace PostgreSQL integration testing.

### Run tests

From the repository root:

```bash
node —test migrations/tests/*.test.js
```

—

## 13. Validation Commands

Run the static validator:

```bash
node migrations/scripts/validate.js
```

Check rollback files:

```bash
node migrations/scripts/validate.js —check-rollback
```

Run integrity tests:

```bash
node —test migrations/tests/integrity.test.js
```

Run migration tests:

```bash
node —test migrations/tests/migration.test.js
```

Check migration status:

```bash
node migrations/scripts/status.js
```

Verify migration integrity:

```bash
node migrations/scripts/status.js —verify
```

The precise options supported by each script are determined by its implementation. Consult the corresponding `—help` output before using additional options.

—

## 14. Migration Execution

### Prerequisites

- Node.js 20 or later.
- PostgreSQL database.
- Valid `DATABASE_URL`.
- Required npm dependencies installed.
- Database permissions sufficient for the requested operation.
- Verified backup for production changes.

### Environment variable

Example:

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
```

Do not commit actual credentials.

### Dry run

```bash
node migrations/scripts/migrate.js —dry-run
```

A dry run must not modify the database. Verify that the runner does not initialize or mutate migration infrastructure during dry-run execution.

### Execute migrations

```bash
node migrations/scripts/migrate.js
```

### Inspect status

```bash
node migrations/scripts/status.js
```

Do not run production migrations until the dry-run, validation, backup, and deployment approval requirements have been satisfied.

—

## 15. Rollback Execution

### Inspect rollback options

```bash
node migrations/scripts/rollback.js —help
```

### Dry run

```bash
node migrations/scripts/rollback.js —target 000006 —dry-run
```

### Execute rollback

```bash
node migrations/scripts/rollback.js —target 000006 —confirm
```

The example target refers to database migration version `000006`, corresponding to root migration `005_create_applications.sql`.

Always verify the exact target and all later applied migrations before executing a rollback.

### Production policy

Production rollback must require:

1. An approved rollback request.
2. A verified database backup.
3. An impact assessment.
4. Dependency review.
5. Explicit operator confirmation.
6. Post-rollback schema verification.
7. A recorded rollback report.

—

## 16. Reporting

Reports are stored in:

```text
reports/
```

### Categories

| Directory | Purpose |
|—|—|
| `validation/` | Static validation results |
| `execution/` | Migration execution reports |
| `rollback/` | Rollback execution reports |
| `schema-audit/` | Database schema audits |
| `performance/` | Performance observations |
| `archive/` | Historical reports |
| `templates/` | JSON report templates |

### Templates

```text
reports/templates/
├── migration-report.template.json
├── validation-report.template.json
├── rollback-report.template.json
└── schema-audit.template.json
```

Use UTC timestamps in report filenames.

Example:

```text
validation-2026-12-19T013000Z.json
migration-2026-12-19T014500Z.json
rollback-2026-12-19T020000Z.json
schema-audit-2026-12-19T023000Z.json
```

Reports are supporting operational evidence. The database migration history remains authoritative for migration status.

—

## 17. Security Requirements

Database migrations can affect sensitive user and operational data.

Mandatory safeguards:

- Never hardcode database passwords.
- Never commit API keys or secrets.
- Use least-privilege database accounts.
- Restrict production database access.
- Protect applicant and document records.
- Use private object storage for uploaded documents.
- Do not store file contents or payment card credentials in migration metadata.
- Review `SECURITY DEFINER` functions carefully.
- Review grants and permissions.
- Protect audit and security event records.
- Avoid unnecessary `CASCADE` operations.
- Use backups before destructive production changes.

—

## 18. PostgreSQL Compatibility

The current migration sequence is PostgreSQL-specific.

It uses PostgreSQL features such as:

- `JSONB`
- `BIGINT GENERATED ... AS IDENTITY`
- `ON CONFLICT`
- `DO` blocks
- PL/pgSQL functions
- Triggers
- `current_setting()`
- `set_config()`
- Transaction-local configuration values
- PostgreSQL catalog inspection

Do not execute these migration files against MySQL or MariaDB without a separately designed and tested migration strategy.

Record the PostgreSQL server version in execution and audit reports.

—

## 19. Application Integration Requirements

The backend must integrate with the schema through repositories, services, controllers, and validators.

Important integration responsibilities:

### Authentication and RBAC

- Use normalized role assignments.
- Enforce permissions in backend services.
- Do not rely solely on client-side role checks.
- Protect privileged role assignment.

### Applications

- Validate application ownership.
- Enforce allowed workflow transitions.
- Record status history transactionally.
- Keep review and assignment records consistent.

### Documents

- Store files in private object storage.
- Validate file signatures and MIME types.
- Perform malware scanning.
- Verify document ownership.
- Generate signed URLs only after authorization.

### Payments

- Verify payment gateway webhook signatures.
- Process webhook events idempotently.
- Never trust client-reported payment status.
- Keep refund processing transactional.

### Counselling

- Validate student and counsellor relationships.
- Prevent overlapping appointments.
- Apply availability and leave rules.
- Protect confidential counselling notes.
- Keep notifications and communication authorized.

### Recruitment

- Verify employer accounts.
- Enforce employer membership permissions.
- Publish only approved job listings.
- Validate external application URLs.

The database schema does not automatically implement all application-level authorization, workflow, and business rules.

—

## 20. Migration Development Workflow

Every new migration should follow this sequence:

```text
Requirement
    |
    v
Schema design
    |
    v
Dependency review
    |
    v
Create numbered migration
    |
    v
Create rollback script
    |
    v
Static validation
    |
    v
Automated tests
    |
    v
PostgreSQL integration testing
    |
    v
Code review
    |
    v
Backup and deployment approval
    |
    v
Migration execution
    |
    v
Schema verification
    |
    v
Execution report
```

Never edit an already-applied production migration to introduce a new schema change.

Create a new migration instead.

—

## 21. Recovery and Failure Handling

When migration execution fails:

1. Stop further migration execution.
2. Preserve the original error details.
3. Inspect `public.schema_migrations`.
4. Check the actual database schema.
5. Compare the migration checksum.
6. Determine whether the migration transaction committed.
7. Check whether any nontransactional operation was performed.
8. Restore from backup or apply an approved recovery procedure.
9. Record the recovery action.

Do not manually mark a migration as applied without verifying its complete effects.

Do not rerun a partially applied migration blindly.

The runner must account for the possibility of interruption between database changes and migration-history updates.

—

## 22. Change Management

For every new migration:

- Assign a unique migration number.
- Update the migration inventory.
- Add an appropriate rollback script.
- Update relevant static tests.
- Update dependency documentation.
- Validate SQL syntax.
- Test against the supported PostgreSQL version.
- Review data migration implications.
- Update reporting templates only when report structure changes.

Do not introduce a new migration simply to reorganize documentation or duplicate existing schema definitions.

—

## 23. Operational Checklist

### Before migration

- [ ] Review the SQL migration.
- [ ] Confirm migration dependencies.
- [ ] Validate filename and version.
- [ ] Review rollback SQL.
- [ ] Run static validation.
- [ ] Run automated tests.
- [ ] Test against PostgreSQL.
- [ ] Confirm backup availability.
- [ ] Confirm environment and deployment approval.

### After migration

- [ ] Confirm migration status is `applied`.
- [ ] Verify expected tables and columns.
- [ ] Verify constraints and indexes.
- [ ] Verify triggers and functions.
- [ ] Check application compatibility.
- [ ] Review logs for errors.
- [ ] Generate execution report.
- [ ] Generate schema audit report where required.

—

## 24. Final Policy

The `/migrations/` directory is the authoritative source for version-controlled database schema changes in MedOrbits Global.

Maintain these principles:

1. One migration sequence.
2. Unique and permanent migration identifiers.
3. PostgreSQL compatibility.
4. Explicit rollback procedures.
5. SHA-256 migration integrity.
6. Automated validation and testing.
7. Secure production execution.
8. Traceable migration history.
9. Documented recovery procedures.
10. Verified schema changes.

All database changes must be reviewable, reproducible, auditable, and recoverable.
