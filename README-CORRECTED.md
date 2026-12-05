
# MedOrbits — Corrected Foundation Release

**Project:** MedOrbits  
**Release line:** 3.0.x  
**Status:** Development foundation — production readiness not certified  
**Database:** PostgreSQL  
**Runtime:** Node.js 22+

—

## 1. Overview

This release preserves the existing MedOrbits website and feature source while introducing a controlled PostgreSQL-backed API foundation.

The intended foundation supports:

- Account registration
- Email verification
- Login and session management
- Password reset
- Server-side session storage
- Razorpay payment initiation and verification
- Payment webhook processing
- Subscription and service catalog foundations
- Database migrations
- Separation of the public website and API services

The existing website and legacy feature modules are retained. They must be integrated and tested individually before being considered active production functionality.

**Important:** The presence of a page, module, route, database table, or configuration file does not prove that the associated feature is fully implemented or production-ready.

## 2. Architecture

The intended architecture separates the public website gateway from the dedicated API service.

```text
                         USERS
                           |
                           | HTTPS
                           v
                   PUBLIC WEBSITE
                    Root server.js
                           |
                 +———+———+
                 |                   |
                 v                   v
             HTML / CSS          /api/*
             JavaScript              |
             Images                  v
             Public assets      API SERVICE
                               api/app.js
                               Express API
                                    |
                 +——————+——————+
                 |                  |                  |
                 v                  v                  v
             Authentication     Payments          Other APIs
                 |                  |                  |
                 +——————+——————+
                                    |
                                    v
                               PostgreSQL
                                    |
                                    v
                         database/postgresql/
                              migrations/
```

### Directory responsibilities

| Path | Responsibility |
|—|—|
| `server.js` | Existing public website process and API gateway/proxy |
| `api/app.js` | Dedicated API application |
| `api/` | API routes, middleware, services, configuration, and dependencies |
| `database/postgresql/` | Canonical PostgreSQL migrations and database resources |
| `database/legacy/` | Archived MySQL migrations and adapters |
| `account/` | Account registration, login, and related pages |
| `deployment/` | Deployment and container configuration |
| `docs/` | Architecture, security, and restructuring documentation |

### Database policy

**PostgreSQL is the canonical database for the corrected foundation.**

- Active database migrations belong under `database/postgresql/`.
- MySQL files under `database/legacy/` are archival material.
- Legacy MySQL migrations must never be executed automatically.
- Existing MySQL production data is not automatically migrated.
- Database migrations must be reviewed before execution.
- Production database backups must be verified before schema changes.

Do not configure two independent database systems as competing sources of truth.

## 3. Runtime and prerequisites

| Requirement | Intended version |
|—|—|
| Node.js | 22 or later |
| npm | 10.8.0 or later |
| PostgreSQL | 14 or later |
| Git | Current supported version |
| Docker | Optional |
| Docker Compose | Optional |

Check installed versions:

```bash
node —version
npm —version
git —version
psql —version
```

Verify that the actual `package.json`, API package configuration, lockfiles, and deployment environment agree with these requirements.

## 4. Local setup

### Step 1 — Prepare environment files

At the repository root:

```bash
cp .env.example .env
```

For the dedicated API:

```bash
cp api/.env.example api/.env
```

Configure the values required by the actual application.

The website environment should contain the website configuration, including the API origin where applicable.

The API environment should contain the database connection, frontend origin, email provider configuration, payment provider credentials, and other API-specific settings.

Never commit either `.env` file.

### Step 2 — Configure the database

Create a PostgreSQL database and a dedicated application user.

Example:

```sql
CREATE USER medorbits_app
WITH PASSWORD ‘REPLACE_WITH_A_STRONG_PASSWORD’;

CREATE DATABASE medorbits
OWNER medorbits_app;
```

Use a secure password and an appropriately restricted database role in real deployments.

Configure the API database connection:

```dotenv
DATABASE_URL=postgresql://medorbits_app:YOUR_PASSWORD@localhost:5432/medorbits
```

Do not place production database credentials in source-controlled files.

### Step 3 — Install root dependencies

Review the root `package.json` and lockfile first.

If the lockfile is valid and synchronized with `package.json`:

```bash
npm ci
```

If the lockfile is missing, empty, or invalid, resolve it before using `npm ci`.

For a repository without a usable lockfile, generate one through a reviewed dependency installation:

```bash
npm install
```

### Step 4 — Install API dependencies

Review `api/package.json` and the API lockfile.

If the API lockfile is valid:

```bash
npm —prefix api ci
```

Otherwise:

```bash
npm —prefix api install
```

The API package must define its own compatible dependency and module configuration.

If `api/app.js` uses CommonJS, verify that its package scope is configured accordingly. A root-level `”type”: “module”` setting can otherwise affect how `.js` files are interpreted.

### Step 5 — Configure local API connectivity

Example root `.env`:

```dotenv
NODE_ENV=development
PORT=3000
API_ORIGIN=http://127.0.0.1:4000
```

Example API `.env`:

```dotenv
NODE_ENV=development
PORT=4000

DATABASE_URL=postgresql://medorbits_app:YOUR_PASSWORD@127.0.0.1:5432/medorbits

FRONTEND_ORIGIN=http://localhost:3000

SESSION_SECRET=REPLACE_WITH_A_HIGH_ENTROPY_SECRET

SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASSWORD=

RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
```

These variable names are illustrative. Verify the actual configuration loader and required variable names in the source code before starting either service.

### Step 6 — Run database migrations

The intended root command is:

```bash
npm run db:migrate
```

Before running it, verify that the root `package.json` defines this script and that it points to the intended PostgreSQL migration runner.

Review the migration files before execution.

Do not run legacy MySQL migration files.

For production, use a controlled migration process with:

- A verified database backup
- Reviewed migration SQL
- Staging validation
- Appropriate database permissions
- A documented recovery plan

### Step 7 — Start the website

If the root package defines the expected startup script:

```bash
npm start
```

The intended local website address is:

```text
http://localhost:3000
```

### Step 8 — Start the API

In a separate terminal:

```bash
npm run start:api
```

Verify that this script exists and starts the intended API entry point.

The intended local API address is:

```text
http://localhost:4000
```

### Step 9 — Test account registration

Open:

```text
http://localhost:3000/account/register.html
```

Test the following workflows:

1. Account registration
2. Input validation
3. Email verification
4. Login
5. Session persistence
6. Logout
7. Password recovery
8. Session expiration

Confirm that the browser communicates with the API through the expected same-origin `/api/*` gateway path.

## 5. API Gateway and Proxy

The intended public website gateway forwards requests beginning with `/api/` to the dedicated API service.

Example request:

```text
Browser
   |
   v
https://medorbits.in/api/auth/login
   |
   v
Public gateway
   |
   v
API service
```

### Proxy requirements

The gateway must:

- Preserve the HTTP method.
- Preserve the request body.
- Preserve required headers.
- Forward cookies correctly.
- Handle response status codes and headers.
- Apply appropriate request timeouts.
- Avoid exposing private internal service addresses.
- Avoid logging passwords, session cookies, and payment secrets.
- Restrict forwarded headers to trusted proxy configuration.

### Local configuration

```dotenv
API_ORIGIN=http://127.0.0.1:4000
```

### Docker Compose configuration

The intended internal API origin is:

```dotenv
API_ORIGIN=http://api:4000
```

### Render configuration

Configure the web service’s `API_ORIGIN` using the actual private or publicly reachable API service URL supported by the deployment architecture.

Verify connectivity, TLS requirements, health checks, and proxy behavior before production traffic is enabled.

## 6. Authentication and Sessions

The corrected foundation is intended to use opaque database-backed sessions.

This means the browser uses a session credential while the server stores and validates the corresponding session record.

A JWT signing secret is not required solely for this session architecture.

### Security requirements

- Passwords must be securely hashed.
- Session identifiers must be generated using cryptographically secure randomness.
- Session identifiers must be rotated after authentication.
- Sessions must expire according to defined policies.
- Logout must invalidate the server-side session.
- Password reset tokens must be random, time-limited, and single-use.
- Email verification tokens must be validated and invalidated appropriately.
- Authentication cookies should use `HttpOnly`, `Secure` in production, and an appropriate `SameSite` policy.
- CSRF protections must be implemented for applicable cookie-authenticated state-changing requests.
- Rate limits must protect login, registration, and password recovery.
- User authorization must be enforced on the server.

Do not store session credentials or sensitive authentication information in `localStorage`.

## 7. Razorpay Payment Configuration

Razorpay integration is intended to support payment initiation, verification, and webhook processing.

### Configuration

Set payment credentials only in the API’s protected environment configuration.

```dotenv
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
```

Use test credentials during development.

### Service catalog

Approved services should be inserted into the `service_catalog` database table using reviewed server-controlled records.

The browser must never determine the authoritative price.

The API must:

1. Authenticate the user.
2. Validate the requested service.
3. Retrieve the approved price from the database.
4. Validate the service’s availability.
5. Create the provider order on the server.
6. Return only the required checkout information.
7. Verify the payment result.
8. Record the verified transaction.
9. Update the relevant service or subscription state.

### Amount handling

Use integer paise values for INR payment calculations.

For example:

```text
₹1,000.00 = 100000 paise
```

Never trust an amount submitted by the browser.

### Payment verification

Before enabling live payments, test:

- Payment initiation
- Successful payment verification
- Failed payment handling
- Invalid signatures
- Incorrect amount and currency
- Duplicate webhook events
- Webhook retries
- Refund workflows
- Transaction reconciliation
- Unauthorized payment access

Webhook processing must be idempotent so that repeated provider events do not create duplicate financial records or activate services multiple times.

### Production restriction

Do not enable live Razorpay credentials until payment, webhook, refund, and reconciliation tests have passed and the security review is complete.

## 8. Database and Migration Structure

The intended active migration directory is:

```text
database/
├── postgresql/
│   ├── migrations/
│   ├── seeds/
│   └── README.md
│
└── legacy/
    ├── mysql/
    └── adapters/
```

Actual filenames and subdirectories must be confirmed against the repository.

### Database requirements

- Use PostgreSQL as the canonical application database.
- Use parameterized queries.
- Enforce ownership and authorization at the API layer.
- Use database constraints for important integrity rules.
- Use transactions for related financial operations.
- Keep migrations version-controlled.
- Separate development seed data from production migrations.
- Restrict database access to the required services.
- Back up before significant schema changes.
- Test database restoration.

### Existing MySQL data

This archive does not automatically migrate existing MySQL production data.

A separate data migration project is required if existing MySQL records must be preserved.

That project should include:

1. Source database inventory
2. Schema mapping
3. Data transformation rules
4. Duplicate and integrity checks
5. Migration scripts
6. Staging migration
7. Reconciliation reports
8. Approved production cutover
9. Rollback and recovery planning

Do not point the new API at legacy MySQL data without an approved migration and compatibility plan.

## 9. Existing Feature Source

The existing website and broad feature source are retained.

However, retained source code is not automatically part of the active API.

The following feature areas require individual integration and validation:

| Feature | Required work |
|—|—|
| Admissions | API routes, validation, application lifecycle |
| Colleges | Search, data validation, and access controls |
| Courses | Course catalog and eligibility data |
| Documents | Private storage, upload validation, and access permissions |
| Recruitment | Candidate and employer workflows |
| Careers | Career resources and guidance |
| Admin | Role-based permissions and audit trails |
| Notifications | Delivery, preferences, and access controls |
| Subscriptions | Plan lifecycle and payment integration |

Do not expose legacy routes or modules simply because they exist in the repository.

## 10. Dependency Lockfiles

The original source archive reported:

- An empty root lockfile
- No verified API lockfile

These files must be corrected before CI uses `npm ci`.

### Root lockfile generation

Run from the repository root:

```bash
npm install —package-lock-only —ignore-scripts
```

### API lockfile generation

Run:

```bash
npm install —prefix api —package-lock-only —ignore-scripts
```

### Lockfile review

After generation:

```bash
git status —short
git diff —stat
git diff — package-lock.json api/package-lock.json
```

Verify that:

- Both lockfiles contain valid package metadata.
- Lockfiles match their corresponding package manifests.
- No unexpected dependency changes were introduced.
- No secrets or local environment values were added.
- The lockfiles work with clean dependency installation.

Then test:

```bash
npm ci
npm —prefix api ci
```

Only after successful validation should CI be configured to depend on these lockfiles.

`—ignore-scripts` prevents package lifecycle scripts from running during lockfile generation. It does not establish that the resulting dependencies are secure or that installation will succeed in every environment.

## 11. Docker Compose

The intended deployment configuration is:

```text
deployment/
└── docker-compose.yml
```

### Environment preparation

Copy the root environment template:

```bash
cp .env.example .env
```

Set a strong database password in the protected environment configuration.

Review the Compose file to verify:

- Database service configuration
- API service configuration
- Gateway configuration
- Internal service networking
- Persistent database storage
- Health checks
- Migration service
- Environment variable handling
- Port exposure
- Restart policies

### Start the stack

From the repository root:

```bash
docker compose -f deployment/docker-compose.yml up —build
```

The intended local public address is:

```text
http://localhost:8080
```

The gateway should serve the website and forward `/api/*` requests to the API service.

### Migration service

The intended Compose architecture runs database migrations before the API starts.

Verify that the migration service:

- Uses the correct PostgreSQL database.
- Exits successfully on migration failure.
- Does not execute legacy MySQL scripts.
- Runs migrations in a controlled, repeatable way.
- Does not expose database credentials in logs.

The API must not start against an incorrectly initialized database.

### Stop services

```bash
docker compose -f deployment/docker-compose.yml down
```

This command stops and removes Compose-managed containers and networks. It does not normally remove named volumes.

Do not use `-v` unless database volume deletion is explicitly intended and an approved backup exists.

## 12. Production Deployment

The corrected foundation is not automatically production-ready.

Before deployment:

- Verify both service entry points.
- Validate environment variables.
- Confirm PostgreSQL connectivity.
- Review migrations.
- Confirm gateway-to-API connectivity.
- Validate authentication and session security.
- Test payment verification and webhook handling.
- Verify document storage isolation.
- Configure HTTPS.
- Configure appropriate CORS and CSRF policies.
- Configure logging and monitoring.
- Test backups and restoration.
- Review dependency vulnerabilities.
- Run automated tests.
- Complete a security review.

### Render

If deploying to Render:

- Configure the gateway and API as the intended separate services.
- Use protected environment variables.
- Configure the correct `API_ORIGIN`.
- Keep the database private where supported.
- Configure health checks against actual implemented endpoints.
- Apply migrations through an approved deployment process.
- Verify logs and application readiness before directing traffic.

Never assume that a successful build means the application is ready for production.

## 13. Validation Checklist

### Repository

- [ ] Root `package.json` reviewed.
- [ ] API `package.json` reviewed.
- [ ] Root lockfile valid.
- [ ] API lockfile valid.
- [ ] Module systems verified.
- [ ] Startup scripts verified.
- [ ] Environment variable names verified.

### Database

- [ ] PostgreSQL connection verified.
- [ ] Migration files reviewed.
- [ ] Migration runner verified.
- [ ] Legacy MySQL migrations excluded.
- [ ] Database constraints reviewed.
- [ ] Backup and restoration tested.

### Authentication

- [ ] Registration tested.
- [ ] Email verification tested.
- [ ] Login tested.
- [ ] Session rotation tested.
- [ ] Logout tested.
- [ ] Password reset tested.
- [ ] CSRF protection tested.
- [ ] Rate limits tested.

### Payments

- [ ] Razorpay test credentials configured.
- [ ] Server-controlled service prices verified.
- [ ] Payment initiation tested.
- [ ] Payment signature verification tested.
- [ ] Webhook signatures tested.
- [ ] Duplicate event handling tested.
- [ ] Refund workflow tested.
- [ ] Reconciliation tested.

### Deployment

- [ ] Gateway starts.
- [ ] API starts.
- [ ] Gateway proxy works.
- [ ] Health checks work.
- [ ] HTTPS configured.
- [ ] Secrets protected.
- [ ] Logs reviewed.
- [ ] Monitoring configured.
- [ ] Rollback procedure tested.

## 14. Important Limitations

This release is a corrected development foundation, not a certified production release.

The following limitations remain:

1. Existing broad `src/` and legacy domain modules are retained but are not automatically wired into the active API.
2. Admissions, documents, recruitment, and administrative APIs require domain-by-domain integration and testing.
3. Existing MySQL production data is not migrated by this archive.
4. Database migration commands must be verified against the actual package scripts.
5. Dependency lockfiles must be generated and reviewed if they are absent or invalid.
6. Payment integration requires complete provider testing.
7. Production secrets and service configuration must be supplied separately.
8. Deployment and monitoring must be verified in the target hosting environment.
9. No production security certification is implied.

## 15. Related Documentation

Review these documents when available:

- `docs/SECURITY-BASELINE.md`
- `docs/DATABASE-DECISION.md`
- `docs/RESTRUCTURE-PLAN.md`
- `docs/IMPLEMENTATION-STATUS.md`
- `reports/VALIDATION-RESULTS.md`
- `README.md`
- `README-PRODUCTION.md`
- `SETUP.md`

The source code, database migrations, and deployment configuration remain authoritative for actual implementation behavior.

—

## Release Statement

**MedOrbits — Corrected Foundation Release**

The purpose of this foundation is to preserve the existing website while establishing a controlled API and PostgreSQL architecture for future development.

It is not a declaration that all existing features are complete, that all tests have passed, or that production deployment is approved.

All implementation, security, database, and deployment claims must be supported by current repository evidence.
