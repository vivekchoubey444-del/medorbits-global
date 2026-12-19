# MedOrbits Global — PostgreSQL Database

**Version:** 1.0.0  
**Database:** PostgreSQL 14+  
**Purpose:** PostgreSQL schema, migrations, database objects and operational documentation.

## 1. Directory Structure

```text
database/
└── postgresql/
    ├── README.md
    └── migrations/
        ├── 001_identity_payments.sql
        └── 002_password_reset_tokens.sql
```

## 2. Requirements

- PostgreSQL 14 or later.
- Database role with schema and migration privileges.
- UUID generation support through `gen_random_uuid()`.
- UTF-8 database encoding.
- Transaction-capable migration execution.

## 3. Migration Inventory

| Migration | Description | Dependencies |
|—|—|—|
| `001_identity_payments.sql` | Users, roles, permissions, sessions and payments | None |
| `002_password_reset_tokens.sql` | Secure password reset tokens | Migration 001 |

Migrations must execute in numerical order.

## 4. Database Initialization

Create a dedicated database:

```sql
CREATE DATABASE medorbits;
```

Connect to it:

```bash
psql -U YOUR_DB_USER -d medorbits
```

Apply migrations:

```bash
psql -v ON_ERROR_STOP=1 \
  -U YOUR_DB_USER \
  -d medorbits \
  -f database/postgresql/migrations/001_identity_payments.sql

psql -v ON_ERROR_STOP=1 \
  -U YOUR_DB_USER \
  -d medorbits \
  -f database/postgresql/migrations/002_password_reset_tokens.sql
```

Use a migration runner in production rather than manually executing files.

## 5. Schema

All application tables are organized under the `medorbits` schema.

Migration 001 establishes:

- `users`
- `roles`
- `permissions`
- `role_permissions`
- `user_roles`
- `user_sessions`
- `payments`
- `payment_transactions`
- `payment_idempotency_keys`
- `schema_migrations`

Migration 002 establishes:

- `password_reset_tokens`

## 6. Migration Tracking

The `schema_migrations` table records applied migration versions.

Inspect applied migrations:

```sql
SELECT
    version,
    description,
    applied_at
FROM medorbits.schema_migrations
ORDER BY applied_at;
```

A migration runner must verify migration state before applying new migrations.

## 7. Security Requirements

1. Never store plaintext passwords.
2. Store password-reset token hashes, not raw tokens.
3. Store session token hashes, not raw session tokens.
4. Use parameterized SQL queries.
5. Restrict database permissions by application role.
6. Keep payment provider credentials outside the database.
7. Verify payment webhook signatures.
8. Enforce role-based access control in backend services.
9. Never expose internal audit or payment metadata through public APIs.
10. Use encrypted connections for production database access.

## 8. Transaction Guidelines

- Execute migrations transactionally where supported.
- Use transactions for payment state changes.
- Consume password-reset tokens atomically with password updates.
- Apply idempotency checks to payment creation and webhook processing.
- Avoid modifying payment history without an auditable correction process.

## 9. Backup and Recovery

Recommended operational practices:

- Schedule regular database backups.
- Enable point-in-time recovery where supported.
- Encrypt backups.
- Restrict backup access.
- Test restoration periodically.
- Document recovery objectives and procedures.

Example logical backup:

```bash
pg_dump -Fc \
  -U YOUR_DB_USER \
  -d medorbits \
  -f medorbits.backup
```

Restore:

```bash
pg_restore \
  -U YOUR_DB_USER \
  -d medorbits \
  medorbits.backup
```

## 10. Compatibility Policy

This directory contains PostgreSQL-specific SQL.

Do not execute these migrations against the MySQL database used by:

```text
database/seeds/
```

Keep PostgreSQL migrations and MySQL development seeds separate.

Before adding migrations:

- Review existing table definitions.
- Check foreign key types.
- Verify indexes and constraints.
- Avoid destructive changes without a rollback plan.
- Update migration documentation.
- Test against a clean development database.

## 11. Important Implementation Notes

- Migration 001 uses `BIGINT` identity keys for users and related entities.
- Migration 002 references `medorbits.users(id)` using `BIGINT`.
- PostgreSQL `search_path` is set locally within migration transactions.
- `CREATE TABLE IF NOT EXISTS` does not validate an existing table’s structure.
- Migration files should be immutable after deployment; use new migrations for schema changes.
- Migration 001’s `schema_migrations` table is created as part of that migration.

—

**MedOrbits Global**  
*Medical Education · Admissions · Student Services · Career Guidance*
