MedOrbits Platform — Setup & Deployment Guide

Project: MedOrbits Release: 3.x Runtime: Node.js 22+ Package Manager: npm 10.8+ Canonical Database: PostgreSQL 15+ Deployment Targets: Render / Docker Document: SETUP.md Status: Development and deployment reference

1. Prerequisites

Install the following before setting up MedOrbits.

Requirement	Version
Node.js	22.0.0 or newer
npm	10.8.0 or newer
PostgreSQL	15+ recommended
Python	3.10+
Git	Recent stable version
Docker	Optional
Docker Compose	Optional

Verify your installation:

node —version
npm —version
python3 —version
git —version
docker —version
docker compose version

Redis is optional. Install and configure it only if the application actually uses Redis-backed caching, queues, or sessions.

2. Clone the Repository

git clone https://github.com/vivekchoubey444-del/medorbits-global.git
cd medorbits-global

If you already have a local copy, open the repository root directory.

Verify the repository:

git status —short —branch
git branch —show-current
git log -1 —oneline

Check the project files:

ls -la

3. Install Dependencies

Use the committed lockfile for reproducible dependency installation.

npm ci

If package-lock.json does not exist, inspect package.json before generating a new lockfile.

npm install

Verify dependency installation:

npm ls —depth=0

Check available scripts:

npm run

Production requirement: Use npm ci in CI and production builds whenever a valid committed lockfile is available. Do not routinely replace it with npm install.

4. Environment Configuration

Create a local environment file:

cp .env.example .env

If .env.example does not exist, create .env using the exact variables required by the application configuration.

Example development configuration

# ==========================================================
# APPLICATION
# ==========================================================
NODE_ENV=development
HOST=127.0.0.1
PORT=3000
API_URL=http://localhost:3000
# ==========================================================
# POSTGRESQL
# ==========================================================
DATABASE_URL=postgresql://medorbits_user:CHANGE_ME@localhost:5432/medorbits
DATABASE_POOL_SIZE=10
# ==========================================================
# AUTHENTICATION
# ==========================================================
JWT_SECRET=REPLACE_WITH_A_RANDOM_SECRET
JWT_REFRESH_SECRET=REPLACE_WITH_ANOTHER_RANDOM_SECRET
JWT_EXPIRY=24h
JWT_REFRESH_EXPIRY=7d
SESSION_SECRET=REPLACE_WITH_A_RANDOM_SECRET
# ==========================================================
# SECURITY
# ==========================================================
CORS_ORIGIN=http://localhost:3000
ENCRYPTION_KEY=REPLACE_WITH_A_VALID_32_BYTE_KEY
# ==========================================================
# EMAIL
# ==========================================================
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASSWORD=
EMAIL_FROM=
# ==========================================================
# RAZORPAY
# ==========================================================
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
# ==========================================================
# AI INTEGRATION
# ==========================================================
OPENAI_API_KEY=
# ==========================================================
# OPTIONAL INTEGRATIONS
# ==========================================================
SENDGRID_API_KEY=
REDIS_URL=
# ==========================================================
# LOGGING
# ==========================================================
LOG_LEVEL=info
LOG_DIR=./storage/logs

Important configuration requirements:

* This is an example, not confirmation that every variable is consumed by the current application.
* Verify exact environment variable names against the application configuration and startup code.
* Never commit .env files.
* Never use example secrets in production.
* Keep payment credentials and encryption keys private.
* Do not expose secret values in logs or diagnostic reports.
* Configure production CORS origins explicitly.
* Ensure environment variables are validated during application startup.

Generate random secrets locally:

python3 -c ‘import secrets; print(secrets.token_urlsafe(48))’

Generate a 32-byte encryption key in hexadecimal format:

python3 -c ‘import secrets; print(secrets.token_hex(32))’

Use the exact encryption-key encoding and format expected by the application’s encryption implementation.

5. PostgreSQL Setup

PostgreSQL is the canonical MedOrbits database architecture.

PostgreSQL handles:

* User accounts and authentication.
* Student applications.
* Course and institution information.
* Admission records.
* Payment and subscription records.
* Document metadata.
* Administrative records.
* Audit events.

Create the database and application user

Connect as a PostgreSQL administrator:

psql -U postgres

Execute:

CREATE USER medorbits_user
WITH PASSWORD ‘REPLACE_WITH_A_STRONG_PASSWORD’;
CREATE DATABASE medorbits
OWNER medorbits_user;

Exit:

\q

Test the database connection:

psql “postgresql://medorbits_user:YOUR_PASSWORD@localhost:5432/medorbits”

Database security requirements

* Use a dedicated application database user.
* Grant only necessary permissions.
* Use encrypted database connections in production.
* Keep credentials outside source control.
* Configure connection pooling.
* Create appropriate indexes and constraints.
* Back up the database before schema changes.
* Review migration files before execution.
* Test database recovery procedures.

Do not assume MySQL, MongoDB, or another database is interchangeable with PostgreSQL without reviewing the application’s database adapter, models, queries, and migrations.

Migration requirements

Inspect available npm scripts:

npm run

Only execute migration commands that are actually implemented and documented by the repository.

6. Local Development

Start MedOrbits using the scripts defined in package.json.

Development:

npm run dev

Production-style local startup:

npm start

If either script is unavailable, inspect package.json before starting the application.

Expected local address, if configured for port 3000:

http://localhost:3000

Example application routes

The following routes are illustrative. Verify actual route registration before relying on them.

/
 /pages/login
 /pages/dashboard
 /api
 /health

Check server startup logs for:

* Configuration validation.
* Database connection.
* Middleware registration.
* Route registration.
* Listening address.
* Startup errors.

Do not expose internal stack traces or environment values in public responses.

7. Testing and Code Quality

Run available project tests:

npm test

Check the available scripts first:

npm run

Additional checks may include, if configured:

npm run test:coverage
npm run test:security
npm run test:performance

ESLint

npx eslint .

Prettier

npx prettier —check .

Python tests

If pytest is configured:

python3 -m pytest

Validation principles

* Do not interpret missing test scripts as successful tests.
* Do not install additional dependencies without authorization.
* Do not automatically modify source files during validation.
* Keep test credentials separate from production credentials.
* Record actual test results.
* Distinguish passed, failed, skipped, and not-configured checks.

8. Production Environment

Configure production environment variables through the hosting provider.

Expected categories include:

Category	Variables
Runtime	NODE_ENV, PORT
Database	DATABASE_URL
Authentication	JWT_SECRET, JWT_REFRESH_SECRET
Sessions	SESSION_SECRET
Encryption	ENCRYPTION_KEY
Security	CORS_ORIGIN
Payments	Razorpay credentials
Email	SMTP credentials
AI	OPENAI_API_KEY

Only configure integrations used by the deployed application.

Production requirements

* Use separate staging and production databases.
* Use unique secrets for each environment.
* Enable secure database connections.
* Configure production CORS origins.
* Restrict administrative endpoints.
* Enable appropriate rate limiting.
* Use secure cookies where applicable.
* Ensure error responses do not expose internal information.
* Configure logging and monitoring.

Never place production secrets inside:

* GitHub source files.
* Docker images.
* Dockerfiles.
* GitHub Actions YAML.
* Public configuration files.
* Frontend JavaScript.
* Client-side HTML.

9. Docker Deployment

Use the maintained root Dockerfile, if present.

Build

docker build -t medorbits:latest .

Run

docker run -d \
  —name medorbits \
  —restart unless-stopped \
  -p 3000:3000 \
  —env-file .env \
  medorbits:latest

Inspect logs

docker logs -f medorbits

Check container status

docker ps

Stop container

docker stop medorbits

Remove stopped container

docker rm medorbits

Docker security requirements

* Run the application as a non-root user.
* Use production dependency installation.
* Keep secrets outside the image.
* Maintain a .dockerignore file.
* Do not expose PostgreSQL publicly without a specific operational requirement.
* Use persistent storage only where necessary.
* Verify container health checks.
* Avoid embedding credentials in image layers.
* Use a supported Node.js base image.

10. Docker Compose

If the repository contains a maintained docker-compose.yml or compose.yaml, validate its configuration first:

docker compose config

Start services:

docker compose up -d

Inspect running services:

docker compose ps

Inspect logs:

docker compose logs -f

Stop services:

docker compose down

Important: Do not add -v unless you intentionally want to remove Compose-managed volumes. Removing volumes can permanently delete persistent database data.

11. Render Deployment

MedOrbits can be deployed on Render when the repository configuration is compatible with the selected service type.

Recommended configuration

Setting	Value
Runtime	Node.js
Node version	22+
Build command	npm ci
Start command	npm start
Database	PostgreSQL
Environment	Production

Confirm that the Node.js version specified in package.json, CI configuration, and Render environment is compatible.

Render environment variables

Configure the required variables in the Render dashboard:

NODE_ENV
DATABASE_URL
JWT_SECRET
JWT_REFRESH_SECRET
SESSION_SECRET
ENCRYPTION_KEY
CORS_ORIGIN
RAZORPAY_KEY_ID
RAZORPAY_KEY_SECRET
RAZORPAY_WEBHOOK_SECRET
OPENAI_API_KEY

Only configure integrations used by the application.

Deployment checklist

* Confirm the repository and deployment branch.
* Verify the build command.
* Verify the start command.
* Configure production environment variables.
* Connect the production PostgreSQL database.
* Confirm database connectivity.
* Verify the health endpoint.
* Inspect build and runtime logs.
* Test authentication.
* Test critical application workflows.
* Confirm deployment uses the intended Node.js version.

Do not execute production migrations automatically unless the migration process has been reviewed and explicitly approved.

12. Database Migration and Backup Policy

Before executing a database schema change:

* Identify the migration tool used by the repository.
* Review all migration files.
* Back up the target database.
* Test the migration against staging.
* Obtain production approval.
* Execute the migration through the approved process.
* Verify application compatibility.
* Record the migration result.

Identify available migration commands

npm run

Do not assume these commands exist:

npm run migrate
npm run migrate:status
npm run migrate:rollback
npm run migrate:create

PostgreSQL backup

Example custom-format backup:

pg_dump \
  —format=custom \
  —no-owner \
  —file=medorbits-backup.dump \
  “$DATABASE_URL”

Verify the backup archive:

pg_restore —list medorbits-backup.dump

PostgreSQL restore

Restore only after verifying the target database and backup integrity:

pg_restore \
  —no-owner \
  —dbname=“$DATABASE_URL” \
  medorbits-backup.dump

Warning: Restore operations can overwrite or alter database objects. Confirm the destination and recovery plan before execution.

Protect backup files because they may contain confidential student and applicant information.

13. API Documentation

API routes depend on backend modules registered by the application bootstrap.

Inspect:

* server.js
* routes/
* controllers/
* middleware/
* validators/

If OpenAPI or Swagger documentation is configured, use the actual registered documentation route.

Do not assume /api/docs exists unless the server mounts it.

Authentication operations

Typical authentication functionality includes:

* User registration.
* User login.
* Access-token verification.
* Refresh-token handling.
* User profile retrieval.
* Logout.
* Session invalidation.

Payment operations

Typical payment functionality includes:

* Payment order creation.
* Payment signature verification.
* Webhook verification.
* Payment status updates.
* Subscription activation.

Payment security requirements

* Create payment orders on the server.
* Verify payment signatures on the server.
* Verify webhook signatures using the configured webhook secret.
* Never trust a client-provided payment success status.
* Make payment processing idempotent.
* Maintain transaction audit records.
* Never store card numbers or CVV values.

These are architectural requirements, not confirmation that all endpoints are implemented.

14. Health Checks and Monitoring

If the application registers /health, test it:

curl -i http://localhost:3000/health

A healthy response should indicate that the application process is running.

Where supported, database readiness should be checked separately from basic process liveness.

Health-check requirements

* Do not expose database credentials.
* Do not expose authentication tokens.
* Do not expose internal stack traces.
* Do not expose private environment values.
* Return appropriate HTTP status codes.
* Distinguish application liveness from dependency readiness.

Logging requirements

Use the application’s configured logging system.

Recommended operational practices:

* Structured logs.
* Log rotation.
* Appropriate retention.
* Restricted log access.
* Secret redaction.
* Personal-data redaction.
* Error monitoring.
* Database connection monitoring.

Never log passwords, authentication tokens, payment secrets, or uploaded document contents.

15. Security Requirements

Repository security

* Never commit .env files.
* Keep dependency lockfiles under version control.
* Review dependency vulnerabilities.
* Require code review for sensitive changes.
* Protect production branches.
* Use least-privilege GitHub Actions permissions.
* Keep deployment secrets in the hosting provider’s secret store.

Authentication security

* Hash passwords using a suitable password-hashing algorithm.
* Enforce server-side input validation.
* Use secure, HTTP-only cookies where cookie-based sessions are implemented.
* Apply appropriate token expiration and rotation.
* Implement rate limiting on authentication endpoints.
* Invalidate refresh tokens during logout and account security events.
* Consider multi-factor authentication for privileged operations.

Database security

* Use a dedicated database account.
* Apply least-privilege permissions.
* Restrict network access.
* Encrypt connections.
* Back up regularly.
* Test recovery procedures.

File and document security

* Validate uploaded file types and sizes.
* Generate server-side file names.
* Store private documents outside public web directories.
* Restrict access using authorization checks.
* Scan uploads where supported.
* Do not expose private documents through predictable public URLs.

Payment security

* Keep gateway secrets on the server.
* Verify payment signatures.
* Verify webhooks.
* Maintain transaction audit records.
* Never treat a frontend redirect as proof of payment.

16. Troubleshooting

Port already in use

Identify the process:

lsof -i :3000

Stop only the process you have identified and intend to stop.

PostgreSQL connection failure

Check PostgreSQL availability:

pg_isready

Test the connection:

psql “$DATABASE_URL”

Verify:

* Database host.
* Port.
* Database name.
* Username.
* Password.
* SSL requirements.
* Network permissions.

Node dependency errors

Check runtime versions:

node —version
npm —version

Verify dependency installation:

npm ci

Do not delete the lockfile as a routine troubleshooting step.

Missing environment variables

Compare application configuration requirements with:

* .env.example
* Environment validation schemas.
* Startup configuration.
* Hosting provider environment settings.

Do not publish production environment files when requesting support.

Deployment failure

Inspect:

* Build logs.
* Runtime logs.
* Node.js version.
* Start command.
* Environment variables.
* Database connectivity.
* Route registration.
* Health-check configuration.

17. Operational Release Checklist

Before publishing a release:

Repository

* Review source changes.
* Verify package metadata.
* Verify dependency lockfile.
* Review Git status.
* Confirm branch and commit history.
* Review staged files.

Validation

* Run ESLint.
* Run available automated tests.
* Run schema validation.
* Run security checks.
* Review dependency audit results.
* Verify application startup.
* Test critical routes.
* Verify authentication and authorization.

Database

* Verify PostgreSQL compatibility.
* Review migration files.
* Back up production data.
* Test migration against staging.
* Confirm recovery readiness.

Application security

* Verify payment integration configuration.
* Test payment flows in test mode.
* Verify private document access controls.
* Check authentication rate limits.
* Review security logs.

Deployment

* Verify production environment variables.
* Confirm deployment approvals.
* Verify health checks.
* Review deployment logs.
* Test critical workflows after deployment.
* Record the deployed version.

18. Support and Repository

Project: MedOrbits

Repository:

https://github.com/vivekchoubey444-del/medorbits-global⁠￼

For bugs and technical issues, use the repository’s configured issue-tracking and security-reporting channels.

Do not include passwords, tokens, private documents, or production credentials in public issues.

19. License

License: Proprietary — MedOrbits Platform.

All rights reserved unless otherwise specified in a written license agreement.

MedOrbits

Education · Admissions · Careers · Recruitment

Study · Work · Grow