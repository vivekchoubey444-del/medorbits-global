# MedOrbits Global — Database Queries

**Version:** 1.0.0  
**Database:** MySQL 8.0+  
**Purpose:** Read-only SQL queries for application operations, reporting and administration.

## 1. Directory Structure

```text
database/
└── queries/
    ├── README.md
    ├── admissions.sql
    ├── applications.sql
    ├── audit-log.sql
    ├── jobs.sql
    └── users.sql
```

## 2. Query Files

| File | Purpose |
|—|—|
| `admissions.sql` | Admission reporting and application statistics |
| `applications.sql` | Application lookup, history and document summaries |
| `audit-log.sql` | Audit event inspection and activity reporting |
| `jobs.sql` | Job listings and recruitment queries |
| `users.sql` | User lookup, roles and registration reporting |

## 3. Requirements

- MySQL 8.0 or later.
- Access to the MedOrbits development database.
- Required tables created by the corresponding migrations.
- Appropriate database permissions.
- Parameterized query execution through the backend.

## 4. Execution

Select the development database:

```sql
USE medorbits_dev;
```

Run a query file using the MySQL command-line client:

```bash
mysql -u YOUR_DB_USER -p medorbits_dev \
  < database/queries/applications.sql
```

**Important:** Files containing `?` placeholders are prepared-statement templates. They must be executed through application code with parameter values supplied separately. They cannot be executed directly as ordinary SQL scripts without replacing or binding those placeholders.

## 5. Security Requirements

1. Use prepared statements for all user-supplied values.
2. Enforce authentication and authorization in backend services.
3. Derive applicant and employer ownership from trusted server-side identity.
4. Restrict audit logs and administrative reports to authorized roles.
5. Never expose passwords, password hashes, tokens or private credentials.
6. Apply pagination limits to listing queries.
7. Avoid returning personally identifiable information in public endpoints.
8. Do not grant application users unrestricted database access.

## 6. Schema Compatibility

These queries are based on proposed MedOrbits schema conventions.

Before production use, verify:

- Table and column names against actual migrations.
- Primary and foreign key relationships.
- Application status values and enum definitions.
- Job and job-application relationships.
- Audit-log event conventions.
- Document scan-status values.
- Role and permission mappings.

Queries referencing unconfirmed tables or columns must remain disabled until their migrations are implemented.

## 7. Performance Guidelines

- Index frequently filtered columns.
- Index foreign keys used in joins.
- Use `EXPLAIN` to inspect expensive queries.
- Avoid unnecessary `SELECT *` in production services.
- Use bounded pagination.
- Review query execution plans before adding indexes.
- Avoid applying functions to indexed date columns in high-volume filters where range conditions can be used.

## 8. Production Policy

- Never run reporting queries with unrestricted access to sensitive records.
- Use a read-only database account for reporting workloads.
- Do not place destructive SQL statements in this directory.
- Keep schema changes in `database/migrations/`.
- Keep development seed data in `database/seeds/`.
- Review SQL changes before deployment.

## 9. Maintenance

When adding a query:

1. Use a descriptive filename.
2. Document its purpose and expected parameters.
3. Verify compatibility with the current schema.
4. Review access-control requirements.
5. Check query performance.
6. Update this README.

—

**MedOrbits Global**  
*Medical Education · Admissions · Student Services · Career Guidance*
