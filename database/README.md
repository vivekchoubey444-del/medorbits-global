# MedOrbits — Database Architecture and Operations

**Directory:** `/database/`  
**Project:** MedOrbits Global  
**Backend:** Node.js 20+ · Express.js  
**Primary relational database:** PostgreSQL 14+  
**Additional database implementations:** MySQL 8.0+ and MongoDB  
**Encoding:** UTF-8  
**Purpose:** Database architecture, migrations, schemas, seeds, queries, fixtures, validation and operational procedures.

—

## 1. Overview

The `/database/` directory contains database resources used by MedOrbits backend services, development environments, automated tests and deployment workflows.

It organizes:

- PostgreSQL relational schema and migrations.
- MySQL development seed scripts.
- MySQL-oriented SQL query collections.
- MongoDB migration tooling.
- Database indexes and constraints.
- Synthetic fixtures and test data.
- Database documentation and operational procedures.

**Architecture policy:** PostgreSQL is the primary relational database architecture. MySQL and MongoDB resources are maintained as separate implementations and must not be mixed with PostgreSQL migrations.

The actual database used by each deployed service must be confirmed from its connection configuration.

## 2. Directory Structure

Recommended organization based on the current project files:

```text
database/
├── README.md
├── schema.sql
├── indexes.sql
├── constraints.sql
│
├── migrations/
│   ├── .gitignore
│   ├── manager.js
│   ├── 001_initial.js
│   └── README.md
│
├── postgresql/
│   ├── README.md
│   └── migrations/
│       ├── 001_identity_payments.sql
│       └── 002_password_reset_tokens.sql
│
├── seeds/
│   ├── README.md
│   ├── seed-roles.sql
│   ├── seed-courses.sql
│   ├── seed-colleges.sql
│   ├── seed-demo-data.sql
│   └── seed-development.sql
│
├── queries/
│   ├── README.md
│   ├── admissions.sql
│   ├── applications.sql
│   ├── audit-log.sql
│   ├── jobs.sql
│   └── users.sql
│
├── fixtures/
│   ├── README.md
│   ├── applications.fixture.json
│   ├── colleges.fixture.json
│   ├── courses.fixture.json
│   ├── documents.fixture.json
│   ├── payments.fixture.json
│   ├── roles-permissions.fixture.json
│   ├── subscriptions.fixture.json
│   └── users.fixture.json
│
└── tests/
    └── README.md
```

This is a documented target structure, not a guarantee that every listed file exists. Update the inventory when repository files are added, removed or renamed.

### Directory responsibilities

| Location | Responsibility |
|—|—|
| `postgresql/` | PostgreSQL migrations and documentation |
| `migrations/` | MongoDB/Mongoose migration tooling |
| `seeds/` | MySQL development seed scripts |
| `queries/` | Existing MySQL-oriented SQL query templates |
| `fixtures/` | Synthetic development and test records |
| `tests/` | Database integration and integrity tests |
| `schema.sql` | PostgreSQL schema bootstrap |
| `indexes.sql` | PostgreSQL additional indexes |
| `constraints.sql` | Must contain SQL for its declared database engine |

## 3. Database Engine Separation

MedOrbits currently contains resources for three database engines.

| Database | Implementation | Resource location |
|—|—|—|
| PostgreSQL | Primary relational architecture | `postgresql/` |
| MySQL | Development seeds and query templates | `seeds/`, `queries/` |
| MongoDB | Mongoose migration tooling | `migrations/` |

### PostgreSQL

PostgreSQL is the primary relational database architecture.

It supports relational data, foreign keys, transactional operations, payment records, identity management and structured reporting.

Minimum supported version: PostgreSQL 14+.

### MySQL

MySQL resources are maintained separately for development and testing compatibility.

Minimum supported version: MySQL 8.0.16+.

MySQL seed files must not be executed against PostgreSQL.

### MongoDB

The `migrations/` directory contains JavaScript-based Mongoose migration tooling.

MongoDB migrations operate on collections and indexes, not PostgreSQL tables.

MongoDB migration scripts must not be passed to SQL migration runners.

**Important:** Do not maintain three competing sources of truth for the same production data without an explicitly documented synchronization and ownership strategy.

## 4. Environment Configuration

Database credentials must be supplied through environment variables or a trusted secrets manager.

Common configuration variables include:

```env
DATABASE_URL=
DB_HOST=
DB_PORT=
DB_NAME=
DB_USER=
DB_PASSWORD=
DB_SSL=
```

The actual configuration depends on the selected database driver.

Requirements:

- Do not commit production credentials.
- Do not log passwords or complete connection strings.
- Use separate development, testing, staging and production databases.
- Restrict database network access.
- Apply least-privilege database permissions.
- Use TLS where required.
- Keep migration credentials separate from routine application credentials.

The backend must have one documented, authoritative connection configuration for each database service.

## 5. PostgreSQL Schema and Migrations

The PostgreSQL migration directory is:

```text
database/postgresql/migrations/
```

Current migration inventory:

| Migration | Purpose |
|—|—|
| `001_identity_payments.sql` | Identity, RBAC, sessions and payments |
| `002_password_reset_tokens.sql` | Secure password reset tokens |

The migration files establish the `medorbits` schema and use PostgreSQL-specific data types, constraints, indexes and functions.

### Schema bootstrap

The root file:

```text
database/schema.sql
```

is the PostgreSQL bootstrap entry point.

It applies PostgreSQL migrations in the required order.

Execute from the repository root:

```bash
psql -v ON_ERROR_STOP=1 \
  -U YOUR_DB_USER \
  -d medorbits \
  -f database/schema.sql
```

### Migration requirements

Every PostgreSQL migration must:

1. Have a unique ordered identifier.
2. Document dependencies.
3. Use appropriate constraints and indexes.
4. Preserve existing data unless removal is explicitly approved.
5. Be tested against a clean database.
6. Include rollback or recovery considerations.
7. Avoid embedding environment-specific credentials.
8. Be recorded in migration history.

Never modify an already-applied production migration to change its historical effect. Introduce a new migration instead.

### Existing PostgreSQL schema coverage

The current migrations cover:

- Users.
- Roles and permissions.
- Role-permission relationships.
- User-role assignments.
- User sessions.
- Payments.
- Payment transactions.
- Payment idempotency keys.
- Password reset tokens.
- Migration history.

The following areas still require confirmed PostgreSQL migrations before PostgreSQL reporting queries can depend on them:

- Applications.
- Application files.
- Application status history.
- Audit logs.
- Access requests.
- Jobs and job applications.
- Notifications.
- Background worker jobs.
- Subscriptions.

Do not assume these tables exist because they appear in documentation, fixtures or query examples.

## 6. PostgreSQL Indexes and Constraints

The PostgreSQL index collection is maintained in:

```text
database/indexes.sql
```

It contains additional indexes for tables defined by the PostgreSQL migrations.

The constraint strategy is based on:

- Primary keys.
- Foreign keys.
- Unique constraints.
- Check constraints.
- Non-null requirements.
- Appropriate partial indexes.

Indexes should be introduced based on actual query patterns and execution plans.

Use:

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, payment_status, created_at
FROM medorbits.payments
WHERE user_id = 123
ORDER BY created_at DESC
LIMIT 25;
```

For large production tables, consider `CREATE INDEX CONCURRENTLY` in a separate non-transactional migration. It cannot run inside an ordinary transaction block.

**Constraint file policy:** `database/constraints.sql` must contain actual SQL for its declared database engine. MongoDB `$jsonSchema` validators belong in a `.js` file, not a `.sql` file.

## 7. MySQL Development Seeds

MySQL seed scripts are maintained in:

```text
database/seeds/
```

Current intended inventory:

| File | Purpose |
|—|—|
| `seed-roles.sql` | Development roles and permissions |
| `seed-courses.sql` | Synthetic course catalogue |
| `seed-colleges.sql` | Synthetic institutions |
| `seed-demo-data.sql` | Controlled demonstration records |
| `seed-development.sql` | Development seed orchestrator |

### Requirements

- MySQL 8.0.16+.
- InnoDB tables.
- A dedicated development or test database.
- Explicit development seed opt-in.
- Schema compatibility verification.

The expected opt-in variable is:

```sql
SET @medorbits_allow_development_seed = 1;
```

Use only approved development/test database names.

Example:

```sql
medorbits_dev
medorbits_development
medorbits_test
medorbits_testing
```

### Execution

Use the MySQL command-line client:

```bash
mysql -u YOUR_DB_USER -p medorbits_dev
```

Then:

```sql
SET @medorbits_allow_development_seed = 1;
SOURCE database/seeds/seed-development.sql;
```

`SOURCE` is a MySQL client command, not a SQL statement for ordinary database drivers.

### Seed safeguards

- Never run development seeds against production.
- Use synthetic user information.
- Never include real credentials.
- Avoid unexpected updates to existing records.
- Verify table structure before insertion.
- Document whether each seed is safe to rerun.
- Use transactions where appropriate.

MySQL seed scripts must not be included in PostgreSQL migration execution.

## 8. SQL Query Management

Reusable SQL query templates are located in:

```text
database/queries/
```

The current query files are MySQL-oriented and must be checked against their actual target schema.

| File | Purpose |
|—|—|
| `admissions.sql` | Admissions reporting |
| `applications.sql` | Application retrieval and reporting |
| `audit-log.sql` | Audit activity queries |
| `jobs.sql` | Job and recruitment queries |
| `users.sql` | User and role reporting |

### Query requirements

- Use parameterized statements.
- Never concatenate untrusted input into SQL.
- Enforce ownership and authorization.
- Apply bounded pagination.
- Select only required columns.
- Validate dynamic identifiers using allowlists.
- Review execution plans for expensive queries.
- Keep sensitive fields out of public API responses.

The `?` placeholders in existing query files are intended for prepared-statement execution. They must be bound through the appropriate database driver.

Do not assume that these MySQL query templates can run against PostgreSQL without conversion and schema verification.

## 9. MongoDB Migration Tooling

The MongoDB migration manager is located in:

```text
database/migrations/
```

Current files:

- `manager.js`
- `001_initial.js`
- `.gitignore`

The migration manager provides:

- Migration discovery.
- Ordered migration execution.
- Migration history.
- Pending migration detection.
- Rollback support.
- Migration status reporting.

### Requirements

- A connected Mongoose database.
- The required User model.
- A documented migration execution process.
- Exclusive migration execution during deployment.

### Operational safeguards

- Run migrations sequentially.
- Avoid concurrent migration runners.
- Make migration operations idempotent where practical.
- Do not drop unrelated indexes during rollback.
- Verify collection and index definitions before applying changes.
- Restrict destructive rollback operations to authorized environments.

MongoDB migration history is separate from PostgreSQL `schema_migrations`.

## 10. Fixtures and Automated Testing

The `/database/fixtures/` directory contains synthetic records for testing.

Expected fixture inventory:

| File | Purpose |
|—|—|
| `applications.fixture.json` | Application workflow scenarios |
| `colleges.fixture.json` | Synthetic institutions |
| `courses.fixture.json` | Course records |
| `documents.fixture.json` | Document metadata and review states |
| `payments.fixture.json` | Payment scenarios |
| `roles-permissions.fixture.json` | Authorization definitions |
| `subscriptions.fixture.json` | Subscription lifecycle scenarios |
| `users.fixture.json` | Synthetic users |

Confirm each file exists before treating it as an available fixture.

### Fixture requirements

- Use synthetic identifiers.
- Use `.invalid` email domains.
- Maintain unique fixture IDs.
- Maintain valid cross-file references.
- Document monetary units.
- Use consistent timestamp formats.
- Separate valid fixtures from intentionally invalid test cases.
- Never include real personal data or credentials.

Fixture IDs must not be assumed to be database primary keys.

Fixture loaders should maintain an explicit mapping between fixture identifiers and persisted records.

### Referential integrity

Automated tests should verify:

- Applications reference valid users and courses.
- Documents reference valid users and applications.
- Payments reference valid users.
- Subscription ownership is consistent.
- Reviewer references resolve to appropriate test users.
- Role assignments reference existing roles and permissions.

Negative test fixtures may intentionally contain invalid relationships. Clearly mark them as negative test cases.

## 11. JSON Schema Validation

Canonical JSON Schemas are maintained under:

```text
schemas/
```

The actual inventory must be verified before use.

Use JSON Schema Draft 2020-12 where supported by the project validation tooling.

Validation should check:

- Required fields.
- Data types.
- Allowed values.
- String and numeric boundaries.
- Date and identifier formats.
- Unexpected properties where prohibited.

JSON Schema validation does not replace:

- Database foreign keys.
- Cross-file integrity checks.
- Authentication.
- Authorization.
- Domain-specific validation.
- External payment verification.

If `/api/schemas/` also contains schema definitions, document the authoritative source and maintain automated consistency checks.

## 12. Transactions and Concurrency

Use transactions for related operations that must succeed or fail together.

Examples:

- Creating an application and its associated records.
- Updating application status and recording its history.
- Recording a payment transition and ledger entries.
- Updating subscription entitlements.
- Changing role assignments and recording audit events.

### Concurrency safeguards

- Use unique constraints to prevent duplicate records.
- Use idempotency keys for retryable operations.
- Protect status transitions against concurrent updates.
- Use suitable locking or optimistic concurrency control.
- Avoid keeping transactions open during external API calls.
- Process payment webhooks idempotently.
- Reconcile internal payment state against trusted provider data.

A client-supplied successful payment status must never independently grant paid access.

## 13. Payment and Subscription Integrity

Payment-related operations require additional safeguards.

- Use a consistent monetary representation.
- Validate currency and amount boundaries.
- Separate internal payment IDs from provider transaction IDs.
- Verify provider webhook signatures.
- Prevent duplicate webhook processing.
- Ensure cumulative refunds cannot exceed the original payment.
- Record authorized state transitions.
- Reconcile payment and refund status.
- Keep provider credentials outside the database.
- Never use synthetic fixture payments to grant real entitlements.

Payment records must not be treated as proof of provider settlement without verification.

## 14. Security and Privacy

### Database access

- Apply least-privilege permissions.
- Separate migration, application and reporting credentials.
- Restrict administrative operations.
- Validate record ownership.
- Protect audit records.
- Use secure database connections.

### Sensitive data

- Never store plaintext passwords.
- Store only approved password hashes.
- Store hashes of reset and session tokens where applicable.
- Do not store raw payment-card security codes.
- Avoid unnecessary personal information in logs.
- Apply retention and deletion policies.
- Restrict backup and export access.

### Audit logging

Consider audit records for:

- Role assignments.
- Account suspensions.
- Application status changes.
- Document review decisions.
- Payment reconciliation.
- Subscription entitlement changes.
- Administrative access to protected records.

Audit logging must not expose credentials, tokens or unnecessary personal data.

## 15. Backup and Recovery

Maintain documented backup and recovery procedures for every deployed database engine.

Recommended controls:

- Scheduled backups.
- Appropriate encryption.
- Restricted backup access.
- Separate backup storage.
- Documented retention.
- Tested restoration procedures.
- Recovery objectives.
- Incident escalation procedures.

For PostgreSQL, a logical backup can be created using:

```bash
pg_dump -Fc \
  -U YOUR_DB_USER \
  -d medorbits \
  -f medorbits.backup
```

Restore using:

```bash
pg_restore \
  -U YOUR_DB_USER \
  -d medorbits \
  medorbits.backup
```

Test restoration in a controlled environment.

Never commit database dumps containing real personal information.

## 16. CI and Automated Database Checks

Database-related CI should include:

1. Migration syntax and execution checks.
2. Clean-database migration tests.
3. Fixture JSON parsing.
4. JSON Schema validation.
5. Unique identifier checks.
6. Cross-file relationship validation.
7. Repository integration tests.
8. Transaction rollback tests.
9. Authorization tests.
10. Payment idempotency tests.
11. Schema compatibility checks.
12. Secret and sensitive-data scanning.

Use isolated database instances and test credentials.

Do not execute destructive cleanup against production or shared databases.

## 17. Operational Workflow

Before running a database operation:

1. Identify the target database engine.
2. Confirm the target environment.
3. Verify connection configuration.
4. Review migration dependencies.
5. Confirm the current migration history.
6. Verify schema compatibility.
7. Check backup and recovery requirements.
8. Execute with minimum required privileges.
9. Verify the resulting database state.

### Common project commands

```bash
# Install dependencies
npm ci

# Inspect configured scripts
npm run

# Run configured tests
npm test
```

Only use migration, seed or fixture commands after confirming they are actually defined in `package.json` or the relevant tooling configuration.

## 18. Contribution Guidelines

When changing database resources:

1. Follow existing naming conventions.
2. Use new migrations for schema changes.
3. Never silently rewrite deployed migration history.
4. Align queries with actual table definitions.
5. Add appropriate constraints and indexes.
6. Update fixtures and schemas together.
7. Add positive and negative tests.
8. Document engine compatibility.
9. Review security and privacy implications.
10. Update this README when the structure changes.

## 19. Troubleshooting

### Migration failure

- Inspect the migration error.
- Verify the database engine and version.
- Check the migration history.
- Confirm dependencies and permissions.
- Inspect partial changes before retrying.
- Do not mark a failed migration successful without verifying its effects.

### Foreign-key failure

- Confirm the referenced record exists.
- Check identifier types.
- Verify fixture mappings.
- Review insertion order.
- Confirm whether the relationship is mandatory.

### Fixture validation failure

- Validate JSON syntax.
- Verify the schema path.
- Check required properties and enums.
- Check cross-file references separately.
- Separate negative test cases from valid fixtures.

### Duplicate record failure

- Inspect unique constraints.
- Review seed idempotency.
- Check fixture identifiers.
- Do not suppress uniqueness violations without understanding their cause.

### Payment inconsistency

- Inspect internal state transitions.
- Verify webhook signatures.
- Check idempotency records.
- Reconcile against trusted provider data.
- Preserve an auditable correction history.

## 20. Maintenance Policy

Review database documentation whenever:

- A database model changes.
- A migration is added.
- A relationship changes.
- A query changes.
- A fixture contract changes.
- Payment or subscription workflows change.
- Authorization requirements change.
- A database engine or deployment configuration changes.
- Backup and recovery processes change.

Keep documentation aligned with actual source files and deployed schemas.

—

**Maintainer:** MedOrbits Engineering  
**Directory:** `/database/`  
**Primary relational database:** PostgreSQL 14+  
**Additional implementations:** MySQL 8.0+ and MongoDB  
**Backend:** Node.js 20+ · Express.js  

**Core principles:** Schema consistency, version-controlled migrations, parameterized queries, synthetic test data, referential integrity, least-privilege access, secure transactions and recoverable operations.

**Production restriction:** Development fixtures and synthetic seed records must never be treated as authoritative production data.
