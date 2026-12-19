# MedOrbits Global — Database Migration Standards

**Document:** `docs/database/migrations.md`  
**Project:** MedOrbits Global  
**Version:** 1.0.0  
**Classification:** Internal Technical Documentation  
**Status:** Proposed engineering standard  
**Owner:** Backend / Database Engineering Team

—

## 1. Purpose

This document defines the standards and procedures for managing database schema and data migrations within MedOrbits Global.

Database migrations provide a controlled, repeatable, and versioned method for evolving the database as application requirements change.

The objectives are to:

- Maintain consistent database schemas across environments.
- Track database changes through version control.
- Prevent accidental data loss.
- Support reliable deployments.
- Maintain compatibility between application versions and database schemas.
- Provide safe rollback and recovery strategies.
- Improve database change auditing.
- Reduce production migration failures.

**Implementation status:** This document defines the recommended migration process. The actual migration framework, database engine, directory structure, and migration runner must be confirmed against the repository before implementation.

## 2. Scope

These standards apply to:

- Schema creation.
- Table creation and modification.
- Column additions and removals.
- Indexes and constraints.
- Foreign-key relationships.
- Views and database functions.
- Stored procedures and triggers, where used.
- Reference and lookup data.
- Data transformation.
- Data cleanup.
- Database permission changes.
- Migration execution and rollback.
- Production database releases.

## 3. Database Technology

The production database engine must be explicitly identified before writing engine-specific migrations.

Potential supported technologies include:

- MySQL.
- PostgreSQL.

Do not assume that migration SQL written for one engine is compatible with another.

The selected database engine, version, SQL dialect, and migration tooling must be documented in the project configuration.

### 3.1 Database Configuration

Database credentials must be provided through secure environment configuration.

Illustrative environment variables:

```env
DB_HOST=localhost
DB_PORT=3306
DB_NAME=medorbits
DB_USER=application_user
DB_PASSWORD=replace_with_secret
```

These names are examples, not a confirmed configuration contract.

Never commit real database credentials to Git.

## 4. Migration Directory Structure

Recommended structure:

```text
database/
├── README.md
├── migrations/
│   ├── README.md
│   ├── 202612190001_create_users_table.sql
│   ├── 202612190002_create_roles_table.sql
│   ├── 202612190003_create_applications_table.sql
│   └── 202612190004_add_application_status_index.sql
├── seeds/
│   ├── README.md
│   └── reference-data.sql
├── schema/
│   └── README.md
└── scripts/
    ├── migrate.js
    └── migration-status.js
```

This is a recommended layout. It must be adapted to the actual repository and selected migration framework.

### 4.1 Directory Responsibilities

| Directory | Responsibility |
|—|—|
| `database/` | Database-related resources |
| `migrations/` | Versioned schema and data changes |
| `seeds/` | Controlled initial and reference data |
| `schema/` | Schema documentation or approved snapshots |
| `scripts/` | Migration execution and management tools |

Do not store production database dumps or real applicant records in the migration directory.

## 5. Migration Naming Convention

Migration filenames must be unique, ordered, and descriptive.

Recommended format:

```text
YYYYMMDDHHMM_description.sql
```

Examples:

```text
202612190001_create_users_table.sql
202612190002_create_roles_table.sql
202612190003_create_applications_table.sql
202612190004_add_application_status_index.sql
202612190005_add_document_verification_column.sql
```

Naming rules:

- Use a sortable timestamp or approved sequential identifier.
- Use lowercase snake_case.
- Describe one primary change.
- Avoid spaces.
- Never reuse an existing migration identifier.
- Never rename an applied migration without an approved migration-history repair procedure.

## 6. Migration Types

### 6.1 Schema Migrations

Schema migrations change the structure of the database.

Examples:

- Creating a table.
- Adding a column.
- Modifying a column.
- Creating an index.
- Adding a constraint.
- Creating a relationship.
- Removing an obsolete database object.

### 6.2 Data Migrations

Data migrations transform or correct existing records.

Examples:

- Normalizing stored values.
- Moving data between columns.
- Updating reference identifiers.
- Correcting legacy records.
- Introducing new data formats.

Data migrations must define their scope, expected record count, validation strategy, and recovery plan.

### 6.3 Seed Operations

Seed operations insert initial or reference data.

Examples:

- Application roles.
- Course categories.
- Admission status values.
- System configuration defaults.
- Reference tables.

Seed data must be repeatable or explicitly designed to run only once.

Production user accounts and personal records must never be included as ordinary seed data.

## 7. Migration Rules

All migrations must follow these rules.

1. One migration must represent one logical change.
2. Migrations must be version-controlled.
3. Applied migrations must be treated as immutable.
4. Destructive changes require explicit review.
5. Migrations must be tested before production.
6. Database constraints must preserve data integrity.
7. Indexes must be justified by query requirements.
8. Sensitive data must not appear in migration fixtures.
9. Migrations must account for existing production data.
10. Every production migration must have a recovery strategy.

## 8. Migration Tracking

A migration system should maintain a dedicated migration history table.

Recommended logical structure:

```sql
CREATE TABLE schema_migrations (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    migration_name VARCHAR(255) NOT NULL,
    checksum CHAR(64) NOT NULL,
    applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    execution_time_ms BIGINT UNSIGNED NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_schema_migrations_name (migration_name)
);
```

**Important:** This is MySQL-oriented illustrative SQL. PostgreSQL and other engines require appropriate type and syntax changes.

### 8.1 Tracking Requirements

The migration history must record:

- Migration identifier.
- Migration filename.
- Content checksum.
- Application timestamp.
- Execution duration.
- Execution outcome, if supported by the migration framework.

The system must detect:

- Duplicate migration identifiers.
- Missing migration files.
- Previously applied migrations that have been modified.
- Failed migration attempts.
- Unexpected migration ordering.

A checksum mismatch must trigger investigation rather than silently accepting the modified migration.

## 9. Writing Safe Migrations

### 9.1 Create Table

Illustrative SQL:

```sql
CREATE TABLE example_records (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    name VARCHAR(150) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT ‘active’,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL DEFAULT NULL,
    PRIMARY KEY (id)
);
```

Adapt data types and syntax to the selected database engine.

### 9.2 Add Column

```sql
ALTER TABLE example_records
ADD COLUMN description TEXT NULL;
```

Before adding a non-nullable column to an existing populated table, determine how existing rows will receive valid values.

### 9.3 Create Index

```sql
CREATE INDEX idx_example_records_status
ON example_records (status);
```

Evaluate index selectivity, query patterns, storage overhead, and write performance.

### 9.4 Add Foreign Key

```sql
ALTER TABLE example_records
ADD CONSTRAINT fk_example_records_user
FOREIGN KEY (user_id)
REFERENCES users(id);
```

The referenced column and child column must have compatible types and appropriate indexing.

Existing records must be validated before applying the constraint.

## 10. Destructive Migration Controls

Destructive operations include:

- Dropping tables.
- Dropping columns.
- Deleting records.
- Changing column types.
- Removing indexes used by production queries.
- Changing primary keys.
- Replacing foreign-key relationships.

Before executing a destructive migration:

1. Identify affected records.
2. Identify dependent application modules.
3. Review foreign-key relationships.
4. Verify recent backups.
5. Define a recovery strategy.
6. Test the migration against representative data.
7. Obtain approval.
8. Schedule execution appropriately.
9. Verify application behavior after migration.

Never assume that a database transaction can reverse every DDL operation. Transactional DDL support varies by database engine and operation.

## 11. Expand-and-Contract Strategy

For high-risk production changes, prefer an expand-and-contract deployment strategy.

### Phase 1 — Expand

- Add new nullable columns or compatible structures.
- Preserve existing application behavior.
- Deploy code that supports both old and new representations where necessary.

### Phase 2 — Migrate

- Backfill existing records.
- Validate transformed data.
- Monitor application behavior.
- Confirm that new writes use the intended structure.

### Phase 3 — Switch

- Update application reads to use the new structure.
- Confirm compatibility across deployed application versions.

### Phase 4 — Contract

- Remove obsolete columns or structures.
- Remove deprecated application logic.
- Perform final schema cleanup.

Do not remove old structures until all dependent application versions and jobs have stopped using them.

## 12. Data Migration Requirements

Data migrations must:

- Use deterministic transformation logic.
- Preserve record relationships.
- Process large datasets safely.
- Support progress tracking where necessary.
- Avoid unnecessary table locks.
- Handle duplicate and invalid records.
- Validate before and after transformation.
- Define behavior for partially completed execution.

For large datasets, use controlled batches instead of one unbounded update.

Illustrative SQL:

```sql
UPDATE example_records
SET status = ‘active’
WHERE status IS NULL;
```

Before execution, determine the affected row count and confirm that assigning the default value is semantically correct.

## 13. Migration Execution Process

### 13.1 Development

1. Create the migration file.
2. Review the SQL.
3. Apply the migration to a development database.
4. Validate the resulting schema.
5. Run application tests.
6. Test migration behavior against existing data.
7. Commit the migration with related application changes.

### 13.2 Staging

1. Deploy the candidate application release.
2. Verify database connectivity.
3. Review pending migrations.
4. Confirm backup availability.
5. Apply migrations through the approved runner.
6. Validate the schema and data.
7. Run integration and smoke tests.
8. Record migration results.

### 13.3 Production

Production migrations require controlled execution.

Pre-deployment checklist:

- [ ] Migration reviewed.
- [ ] Database engine and version confirmed.
- [ ] Application compatibility checked.
- [ ] Backup or recovery point verified.
- [ ] Execution duration estimated.
- [ ] Locking and downtime risks assessed.
- [ ] Destructive operations approved.
- [ ] Monitoring available.
- [ ] Recovery plan documented.
- [ ] Responsible operator assigned.

After deployment:

- [ ] Migration completed successfully.
- [ ] Migration history updated.
- [ ] Schema verified.
- [ ] Critical application workflows tested.
- [ ] Database performance monitored.
- [ ] Deployment record updated.

## 14. Rollback and Recovery Strategy

A rollback must be designed for the specific migration.

Possible recovery methods include:

- Explicit down migration.
- Compensating migration.
- Database restore.
- Point-in-time recovery.
- Forward-fix migration.

### 14.1 Rollback Rules

- Never automatically reverse a destructive production migration without review.
- Never assume that deleted data can be reconstructed.
- Preserve backups before high-risk changes.
- Check application compatibility before schema rollback.
- Document irreversible operations.
- Verify database integrity after recovery.

### 14.2 Forward Fix

When reversing a migration is unsafe, use a new corrective migration.

Example:

```text
202612190005_correct_application_status_mapping.sql
```

Do not edit an already applied migration to correct a production problem.

### 14.3 Recovery Coordination

For data corruption or failed production migrations, follow:

`docs/security/backup-recovery.md`

For suspected unauthorized changes or security compromise, also follow:

`docs/security/incident-response.md`

## 15. Application Compatibility

Database and application releases must be coordinated.

Review:

- Required columns.
- Removed columns.
- Changed data types.
- New constraints.
- Query behavior.
- Repository implementation.
- Background jobs.
- Scheduled tasks.
- API response compatibility.
- Multiple application instances during rolling deployment.

Where possible, maintain compatibility between the current and immediately previous application release during schema transitions.

## 16. Migration Testing

Every migration should be tested for:

### Functional Correctness

- Expected schema changes occur.
- Existing records remain valid.
- New constraints work.
- Application queries succeed.
- Related services remain functional.

### Data Integrity

- Record counts are reasonable.
- Relationships remain intact.
- No unintended null values exist.
- No unintended duplicate records exist.
- Important values remain accurate.

### Performance

- Execution time is acceptable.
- Lock duration is assessed.
- Index creation impact is understood.
- Large-table operations are controlled.

### Recovery

- Failure behavior is understood.
- Recovery procedures are documented.
- Backup availability is verified for high-risk changes.

## 17. Migration Security

Required controls:

- Use a dedicated migration identity where practical.
- Restrict production database privileges.
- Avoid embedding credentials in migration files.
- Review SQL for injection risks.
- Use parameterized queries in application-driven data migrations.
- Protect migration logs.
- Audit production migration execution.
- Restrict access to production backups.
- Separate application runtime permissions from schema-administration permissions.

Migration files must not contain:

- Production passwords.
- API secrets.
- Private encryption keys.
- Real applicant records.
- Unnecessary personal information.

## 18. CI/CD Integration

Migration validation should be integrated into the development workflow.

Recommended checks:

1. Migration filename validation.
2. Duplicate identifier detection.
3. Applied migration checksum verification.
4. SQL syntax validation against the selected engine.
5. Migration execution in an isolated test database.
6. Schema consistency checks.
7. Application test execution.
8. Migration ordering validation.

Production migration execution must use an approved deployment process with appropriate permissions and review.

Do not automatically run destructive production migrations simply because a build succeeds.

## 19. Migration Status Reporting

A migration status report should include:

| Field | Description |
|—|—|
| Migration ID | Unique identifier |
| Migration name | Filename |
| Status | Pending, applied, failed, or blocked |
| Checksum | Content integrity value |
| Applied at | Execution timestamp |
| Duration | Execution time |
| Environment | Development, staging, or production |
| Executed by | Authorized operator or process |

Example status output:

```text
Migration Status
-—————
001_create_users_table          APPLIED
002_create_roles_table          APPLIED
003_create_applications_table   PENDING
004_add_status_index            PENDING
```

The example is illustrative and does not represent the current MedOrbits database state.

## 20. Operational Troubleshooting

### Migration Fails

Check:

- Database connection.
- Migration SQL syntax.
- Database permissions.
- Existing schema.
- Migration ordering.
- Foreign-key constraints.
- Locking and resource limits.

Stop repeated execution until the failure is understood.

### Duplicate Migration

Check migration history and filenames.

Do not create a second migration with the same identifier.

### Checksum Mismatch

Check whether an applied migration was modified.

Preserve the original migration and investigate the change history.

Do not bypass checksum validation to hide an unexplained mismatch.

### Foreign-Key Failure

Check:

- Referenced records.
- Column type compatibility.
- Existing orphan records.
- Index requirements.
- Constraint names.
- Migration execution order.

### Slow Migration

Check:

- Table size.
- Indexes.
- Lock duration.
- Query execution plan.
- Database resource capacity.
- Batch-processing strategy.

### Migration Partially Completed

Determine which operations succeeded before attempting recovery.

Do not assume the entire migration was rolled back automatically.

## 21. Documentation and Audit Records

Maintain records of:

- Migration files.
- Code review approvals.
- Test results.
- Migration execution history.
- Production change approvals.
- Failure reports.
- Rollback or forward-fix procedures.
- Schema changes.
- Recovery events.

Migration records must be protected against unauthorized modification.

## 22. Definition of Done

A database migration is complete when:

1. The migration has a unique identifier.
2. The migration is version-controlled.
3. The SQL or migration logic has been reviewed.
4. The migration has been tested.
5. Existing data integrity has been evaluated.
6. Application compatibility has been checked.
7. Recovery requirements have been assessed.
8. The migration has been applied successfully.
9. Migration history has been recorded.
10. Post-migration validation has passed.
11. Related documentation has been updated.

—

## 23. Related Documentation

| Document | Purpose |
|—|—|
| `docs/database/README.md` | Database documentation index |
| `docs/architecture/overview.md` | System architecture |
| `docs/architecture/data-flow.md` | Application data flows |
| `docs/architecture/folder-structure.md` | Repository organization |
| `docs/api/README.md` | API standards |
| `docs/security/backup-recovery.md` | Database backup and restoration |
| `docs/security/incident-response.md` | Security incident procedures |
| `docs/security/troubleshooting.md` | Technical troubleshooting |

## 24. Final Policy

All database changes must be controlled, reviewable, versioned, and recoverable.

Applied migrations must remain immutable. Production changes must be tested, authorized, and validated. Data integrity and application compatibility must take priority over deployment speed.

**Core principle:** A database migration is not complete merely because its SQL executed successfully. It is complete only when the resulting schema, data, application behavior, and recovery requirements have been verified.
