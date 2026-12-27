# MedOrbits Database Queries

**Directory:** `database/queries/`  
**Version:** 2.1.0  
**Database:** PostgreSQL 14+  
**Schema:** `public`  
**Identifier contract:** BIGINT internal IDs; UUID public IDs  
**Access:** Read-only parameterized SQL templates

## 1. Structure

```text
database/queries/
├── README.md
├── admissions.sql
├── applications.sql
├── audit-log.sql
├── jobs.sql
├── permissions.sql
├── roles.sql
└── users.sql
```

## 2. Compatibility

All queries target the consolidated PostgreSQL schema `medorbits-schema.sql`.
They use PostgreSQL syntax and `$1`, `$2`, ... positional parameters.

Each file contains independent query templates. Do not execute the entire file
as one query batch without selecting the intended statement.

## 3. Canonical schema facts

- Internal primary keys use `BIGINT GENERATED ... AS IDENTITY`.
- Public identifiers use UUID where the source table defines `public_id`.
- Users use `name`, not `full_name`.
- Applications use `user_id`, `reviewed_by`, and status values
  `draft`, `submitted`, `under_review`, `approved`, `rejected`, `withdrawn`.
- Documents use `status` values including `uploaded`, `pending_review`,
  `verified`, `rejected`, and `deleted`.
- Jobs use `workplace_type`, `location_city`, `location_state`,
  `location_country`, and `application_deadline`.
- Employers use `verification_status` and `is_active`.
- Permissions use `permissions.name`, `resource`, and `action`.
- Audit actors use `audit_logs.actor_user_id`.

## 4. Unavailable relationships

The selected consolidated schema does not define:
- `application_files`
- `application_status_history`
- `job_applications`

Do not query these relations or claim their statistics are available until
versioned migrations create and verify them.

## 5. Parameter and authorization rules

- Bind all values using the `pg` driver.
- Never concatenate request values into SQL.
- Obtain applicant and employer identity from trusted authentication context.
- Apply ownership checks and role authorization in the service layer.
- Audit-log and permissions queries are restricted administrative operations.

## 6. Validation

Execute each query against a development database built from the exact schema
version. Compare counts with source rows and inspect representative query plans
using `EXPLAIN (ANALYZE, BUFFERS)`.

The templates are source-aligned but have not been run against a live database.
