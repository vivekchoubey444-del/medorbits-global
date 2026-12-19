 # MedOrbits Database Views

**Directory:** `database/views/`  
**Project:** MedOrbits — Education, Admissions, Careers & Recruitment  
**Database:** PostgreSQL 14+  
**Purpose:** Reusable, read-oriented SQL views for application reporting, job listings, operational dashboards, and administrative analytics.

—

## 1. Directory Structure

```text
database/
└── views/
    ├── README.md
    ├── application-summary.sql
    └── job-summary.sql
```

Keep this documentation synchronized with the SQL definitions and actual database migrations.

—

## 2. Available Views

| File | View | Purpose | Status |
|—|—|—|—|
| `application-summary.sql` | `medorbits.application_summary` | Summarizes applications, applicant details, file counts, and status-history statistics. | Schema-dependent; implementation must be verified |
| `job-summary.sql` | `medorbits.job_summary` | Intended to summarize job listings, publication status, and application statistics. | Pending actual job schema verification |

**Important implementation notes:**

- The application summary view depends on the `medorbits` schema and four related tables.
- The job summary view is not implemented until the actual jobs table and job-application relationship are confirmed.
- Do not treat suggested columns in this README as confirmed database columns.
- The deployed SQL definitions and migrations are authoritative.

—

## 3. Application Summary View

**File:** `database/views/application-summary.sql`  
**View:** `medorbits.application_summary`

### Purpose

The application summary view consolidates application information with applicant details and reporting metrics.

Depending on the deployed definition, it includes:

- Application identifiers and application number.
- Applicant identifiers, name, email, phone, and account status.
- Application type, program, institution, and academic year.
- Workflow status and timestamps.
- Application version.
- Attached-file counts by scan status.
- Status-history counts and the most recent history timestamp.
- A derived workflow-stage label.

### Dependencies

The view requires:

```text
medorbits.applications
medorbits.users
medorbits.application_files
medorbits.application_status_history
```

The actual table and column definitions must match the deployed schema and migrations.

### Example query

```sql
SELECT
    application_id,
    application_number,
    application_type,
    status,
    status_label,
    created_at
FROM medorbits.application_summary
ORDER BY created_at DESC, application_id DESC
LIMIT 25;
```

### Applicant-scoped query

```sql
SELECT
    application_id,
    application_public_id,
    applicant_id,
    application_type,
    status,
    status_label
FROM medorbits.application_summary
WHERE applicant_id = $1
ORDER BY created_at DESC, application_id DESC
LIMIT 25;
```

Obtain the applicant ID from trusted server-side authentication context. Do not treat an arbitrary applicant ID supplied by a request as proof of ownership.

### Privacy requirements

This view may include applicant contact information.

- Grant access only to appropriately authorized database roles.
- Avoid returning unnecessary personal information through public APIs.
- Consider a separate restricted staff-facing view or API projection.
- Never expose identity document numbers or private document storage locations through a reporting endpoint.

—

## 4. Job Summary View

**File:** `database/views/job-summary.sql`  
**Intended view:** `medorbits.job_summary`

### Purpose

The job summary view is intended to support:

- Public career listings.
- Employer dashboards.
- Recruitment reporting.
- Job discovery.
- Administrative analytics.

Depending on the actual schema, it may include:

- Job identifiers, title, slug, and description.
- Employer or company details.
- Employment type, work mode, and category.
- Experience requirements.
- Location and remote-work information.
- Salary range and currency.
- Vacancy count and publication dates.
- Application statistics.
- A derived listing-availability label.

### Dependencies

Implementation requires confirmation of:

```text
medorbits.jobs
```

It also requires confirmation of the actual job-application relationship, such as a `job_id` foreign key.

Verify:

- Job identifiers and public identifiers.
- Employer relationship.
- Job publication status.
- Application relationship.
- Application status fields.
- Publication and expiration timestamps.
- Salary and currency conventions.

The current core schema does not define a complete jobs table.

**Do not deploy a job summary view until its columns and relationships are verified.**

### Example query — after implementation

```sql
SELECT
    job_public_id,
    job_title,
    company_name,
    employment_type,
    work_mode,
    city,
    state,
    salary_min,
    salary_max,
    salary_currency,
    application_deadline
FROM medorbits.job_summary
WHERE listing_availability = ‘open’
ORDER BY published_at DESC NULLS LAST, job_id DESC
LIMIT 25;
```

The column names above are proposed interface names, not confirmed columns. Update the query to match the actual view definition.

### Employer reporting

Application counts and recruitment statistics may be confidential.

Verify that the authenticated user is authorized to view statistics for the relevant employer or job before returning them.

—

## 5. Installation and Deployment

Apply views only after their dependency tables and columns exist.

### Recommended sequence

1. Back up the development or staging database.
2. Apply reviewed schema migrations.
3. Apply required constraints and indexes.
4. Verify table names, columns, foreign keys, and status values.
5. Apply the application summary view.
6. Apply the job summary view only after its implementation matches the actual jobs schema.
7. Test both views with representative data.
8. Verify database grants and API authorization.
9. Run integration tests before production deployment.

### Install application summary

From the repository root, use a development or staging database:

```bash
psql “$DATABASE_URL” \
  -v ON_ERROR_STOP=1 \
  -f database/views/application-summary.sql
```

### Install job summary

Run only after the SQL implementation has been completed and reviewed:

```bash
psql “$DATABASE_URL” \
  -v ON_ERROR_STOP=1 \
  -f database/views/job-summary.sql
```

### Deployment precautions

- Confirm that `DATABASE_URL` points to the intended database.
- Do not print database credentials in logs.
- Do not commit database credentials to source control.
- Use reviewed migrations for production deployment.
- Verify transaction behavior and dependency ordering.
- Confirm that the installed view definition matches the version in source control.

—

## 6. View Design Principles

### 6.1 Read-oriented design

Views simplify reporting and repeated joins.

Business operations such as:

- Submitting applications.
- Changing application status.
- Approving candidates.
- Publishing jobs.
- Cancelling listings.

belong in the service layer and transactional workflows.

Do not use reporting views as a substitute for business-operation APIs.

### 6.2 Authorization

A view does not automatically enforce user-level authorization.

- Scope applicant queries to the authenticated applicant.
- Restrict employer statistics to authorized employer accounts.
- Limit administrative reporting to appropriately privileged users.
- Apply least-privilege database grants.
- Consider row-level security where appropriate.
- Test row-level security policies with the actual connection and role architecture.
- Do not expose private applicant data through public career endpoints.

### 6.3 Data privacy

The application summary view may expose applicant email addresses and phone numbers.

Use a restricted staff-facing view or an API projection that omits contact fields when they are unnecessary.

Public job listings should expose only information intended for public consumption.

Keep the following out of public views:

- Internal recruitment notes.
- Confidential employer information.
- Private applicant data.
- Internal moderation information.
- Private document references.

### 6.4 Performance

- Index underlying join and filter columns where query plans justify it.
- Use `EXPLAIN (ANALYZE, BUFFERS)` on representative queries in a non-production environment.
- Measure the cost of aggregating application history and files.
- Consider materialized views only when stale data is acceptable and refresh behavior is documented.
- Remember that ordinary PostgreSQL views do not store query results; their underlying queries run when accessed.

—

## 7. Schema Compatibility

Before deployment, verify the following:

| Component | Required verification |
|—|—|
| Application view | `applications.applicant_id` references `users.id`. |
| Application identifiers | View joins use the deployed application key type. |
| Application history | History rows reference the correct application key and status columns. |
| Application files | File rows reference the correct application key and scan-status values. |
| Job view | The jobs table and referenced fields exist. |
| Job applications | The application-to-job relationship is defined correctly. |
| Status values | Derived labels match the actual workflow states. |
| Timestamps | Timestamp types and deadline semantics are consistent. |
| Indexes | Supporting indexes exist where query plans justify them. |
| Permissions | Database roles have only the access they need. |

A successful `CREATE OR REPLACE VIEW` statement does not prove that the view returns semantically correct business data.

—

## 8. Testing Checklist

- [ ] All dependency tables and columns exist.
- [ ] Both view definitions execute successfully.
- [ ] Empty tables return valid results.
- [ ] Applications without history rows are handled correctly.
- [ ] File counts match the source records.
- [ ] Application history counts match the source records.
- [ ] Job application totals match the actual relationship.
- [ ] Derived status labels agree with workflow rules.
- [ ] Expired and unpublished jobs are classified correctly.
- [ ] Applicant ownership is enforced by the API.
- [ ] Employer reporting is access-controlled.
- [ ] Sensitive contact information is not exposed publicly.
- [ ] Query plans use appropriate indexes for common workloads.
- [ ] Database grants follow least-privilege principles.
- [ ] Integration tests run against the intended schema version.

—

## 9. Maintenance

When a source table changes:

1. Identify dependent views.
2. Update the view SQL and relevant migrations.
3. Test compatibility with existing API queries.
4. Review privacy and authorization implications.
5. Update this README.
6. Run database and integration tests.
7. Deploy schema changes and dependent views in a compatible order.

Keep view definitions in version control.

Prefer versioned migrations for production changes rather than manually editing database objects.

—

## 10. Production Readiness

These views are reporting and query abstractions, not authorization boundaries by themselves.

Production readiness requires confirming:

- Actual SQL definitions.
- Database migrations.
- Permissions and ownership.
- Source-table relationships.
- Query performance.
- API access controls.
- Data privacy requirements.
- Integration test coverage.

### Current implementation status

| View | Status |
|—|—|
| `medorbits.application_summary` | Requires verification against the actual core schema and deployed SQL definition. |
| `medorbits.job_summary` | Pending implementation until the actual jobs schema and job-application relationship are confirmed. |

The application summary view can be tested against the provided core schema once its exact SQL dependencies are verified.

The job summary view remains pending until the jobs schema and relationship are available.

—

**MedOrbits Global**  
Database Views Documentation  
Database: PostgreSQL 14+  
Classification: Internal Technical Documentation
