# MedOrbits Database Views

**Directory:** `database/views/`  
**Version:** 2.1.0  
**Database:** PostgreSQL 14+  
**Schema:** `public`  
**Identifier contract:** BIGINT internal IDs; UUID public IDs

## 1. Structure

```text
database/views/
├── README.md
├── application-summary.sql
└── job-summary.sql
```

## 2. View inventory

| File | View | Dependencies | Status |
|---|---|---|---|
| `application-summary.sql` | `public.application_summary` | applications, users, courses, colleges, universities, documents | Source-aligned definition; validate on target database |
| `job-summary.sql` | `public.job_summary` | jobs, employers | Source-aligned definition; validate on target database |

## 3. Application summary

The view combines application details, applicant contact fields, course,
college, university, reviewer information, and document counts.

The canonical schema defines `documents`, but does not define
`application_files` or `application_status_history`. Consequently, the view
does not report file-scan counts or application-history statistics.

Document statuses used:
`uploaded`, `pending_review`, `verified`, `rejected`, `deleted`.

The view includes applicant contact information and is restricted reporting
data. Do not grant it to public roles.

## 4. Job summary

The view combines job fields with employer information.

The canonical schema defines `jobs` and `employers`, but does not define
`job_applications`. Therefore, the view does not invent application counts,
shortlist counts, or recruitment conversion statistics.

The listing-availability label uses `jobs.status` and `jobs.application_deadline`.
Public visibility must also respect employer verification and activation rules
in the API.

## 5. Installation

Apply the core schema first:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/views/application-summary.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/views/job-summary.sql
```

The database must contain the required `public` relations and columns.

## 6. Security and performance

- Grant access only to authorized database roles.
- Do not expose applicant contact fields publicly.
- Do not expose document storage keys.
- Enforce applicant and employer ownership in trusted server-side code.
- Review view ownership and underlying table privileges.
- Use `EXPLAIN (ANALYZE, BUFFERS)` in non-production environments.
- Ordinary PostgreSQL views do not persist query results.

## 7. Validation status

The SQL definitions are aligned to the selected consolidated PostgreSQL schema.
They have not been executed against the user's live database. Verify actual
migration state, permissions, and representative data before production use.
