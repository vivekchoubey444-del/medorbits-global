MEDORBITS — DEPLOYMENT OPERATIONS GUIDE

File: deployment/DEPLOYMENT.md
Version: 3.1.0
Environment: Development, Staging, Production
Runtime: Node.js 22+
Database: PostgreSQL 16+
Deployment platforms: Docker, Render, Cloudflare Pages

⸻

1. Overview

MedOrbits uses a deployment architecture that separates the frontend, backend API, database, and public gateway.

Architecture

                       USERS
                         |
                         v
                 CLOUDFLARE DNS/CDN
                         |
              +-———+-———+
              |                     |
              v                     v
       CLOUDFLARE PAGES           RENDER
        STATIC FRONTEND        APPLICATION API
                                    |
                                    v
                              POSTGRESQL

For self-hosted Docker deployments:

                  INTERNET
                     |
                     v
                NGINX GATEWAY
                     |
             +-——+-——+
             |               |
             v               v
          WEB APP          API
             |               |
             +-——+-——+
                     |
                     v
                 POSTGRESQL

Deployment components

Component	Responsibility
Cloudflare	DNS, CDN, frontend hosting
Render	Backend application hosting
PostgreSQL	Persistent application database
Docker	Containerized deployment
Nginx	Reverse proxy and gateway
GitHub Actions	CI/CD automation
Wrangler	Cloudflare Pages deployment

Important: The Docker Compose deployment and Render deployment are separate deployment modes. Do not assume that deploying one automatically deploys the other.

⸻

2. Repository deployment structure

Expected deployment-related files:

MEDORBITS/
│
├── deployment/
│   ├── Dockerfile
│   ├── docker-compose.yml
│   ├── .gitignore
│   ├── entrypoint.sh
│   ├── health-check.py
│   ├── nginx.conf
│   ├── nginx-compose.conf
│   ├── nginx-api-proxy.conf
│   ├── render.yaml
│   ├── cloudflare.yml
│   ├── production.env.example
│   ├── DEPLOYMENT.md
│   ├── README.md
│   │
│   └── Status/
│       ├── README.md
│       ├── deployment-status.json
│       ├── release-history.json
│       ├── incident-log.json
│       ├── health-report.json
│       └── rollback-history.json
│
├── .github/
│   └── workflows/
│       └── cloudflare.yml
│
├── scripts/
│   ├── pre-deploy.py
│   ├── post-deploy.py
│   ├── rollback-check.py
│   ├── backup-database.py
│   └── restore-database.py
│
├── package.json
├── package-lock.json
├── server.js
└── .dockerignore

The structure is a target layout. Verify every file exists before running deployment commands.

⸻

3. System requirements

Minimum software

Software	Requirement
Node.js	22 or newer
npm	10.8 or newer
Docker Engine	Supported current release
Docker Compose	Compose v2
Git	Current supported version
Python	3.9 or newer for deployment scripts
PostgreSQL	16 or newer

Check installed versions:

node —version
npm —version
python —version
docker —version
docker compose version
git —version

Production requirements

Before deployment, confirm:

* Production domain is configured.
* HTTPS is enabled.
* Database credentials are securely stored.
* Authentication secrets are generated.
* CORS origins are restricted to approved domains.
* Database backups are configured.
* Health endpoints are implemented.
* Payment webhook signatures are verified.
* Uploaded documents are stored securely.
* Logs do not expose credentials or personal information.

⸻

4. Environment configuration

Start with the supplied example:

cp deployment/production.env.example .env

Edit .env and configure the required values.

Required environment variables

NODE_ENV=production
DB_NAME=medorbits
DB_USER=medorbits_app
DB_PASSWORD=REPLACE_WITH_SECURE_PASSWORD
DATABASE_URL=postgresql://medorbits_app:REPLACE_WITH_SECURE_PASSWORD@postgres:5432/medorbits
SESSION_SECRET=REPLACE_WITH_RANDOM_SECRET
JWT_SECRET=REPLACE_WITH_DIFFERENT_RANDOM_SECRET
ADMIN_TOKEN=REPLACE_WITH_ADMIN_SECRET
FRONTEND_URL=https://medorbits.in
CORS_ORIGINS=https://medorbits.in,https://www.medorbits.in
ALLOWED_ORIGINS=https://medorbits.in,https://www.medorbits.in

Generate secrets:

python -c “import secrets; print(‘SESSION_SECRET=‘ + secrets.token_urlsafe(48)); print(‘JWT_SECRET=‘ + secrets.token_urlsafe(48)); print(‘ADMIN_TOKEN=‘ + secrets.token_urlsafe(48)); print(‘DB_PASSWORD=‘ + secrets.token_hex(32))”

Use different secrets for different environments.

Environment security

Never commit:

* .env
* Production database passwords
* JWT signing secrets
* Session secrets
* Razorpay secrets
* SMTP passwords
* Cloudflare API tokens
* Private storage credentials

Use GitHub Secrets and Render environment variables for production credentials.

⸻

5. Deployment method A — Docker Compose

Docker Compose provides a self-hosted deployment with PostgreSQL, API, frontend, and Nginx.

Step 1: Validate Compose configuration

From the repository root:

docker compose \
  —env-file .env \
  -f deployment/docker-compose.yml \
  config

Resolve all missing variables and configuration errors before proceeding.

Step 2: Build application containers

docker compose \
  —env-file .env \
  -f deployment/docker-compose.yml \
  build

Step 3: Start PostgreSQL

docker compose \
  —env-file .env \
  -f deployment/docker-compose.yml \
  up -d postgres

Wait until the database reports healthy:

docker compose \
  -f deployment/docker-compose.yml \
  ps

Step 4: Execute database migrations

docker compose \
  —env-file .env \
  -f deployment/docker-compose.yml \
  run —rm migrate

This assumes the API image contains the migration command and its dependencies.

Step 5: Start the application

docker compose \
  —env-file .env \
  -f deployment/docker-compose.yml \
  up -d

Step 6: Inspect services

docker compose \
  -f deployment/docker-compose.yml \
  ps

Step 7: Inspect logs

docker compose \
  -f deployment/docker-compose.yml \
  logs —tail=100

Step 8: Validate Nginx

docker compose \
  -f deployment/docker-compose.yml \
  exec gateway nginx -t

Step 9: Test gateway

curl -i http://localhost:8080/gateway-health

Test the application and API health endpoints:

curl -i http://localhost:8080/health
curl -i http://localhost:8080/api/health

The endpoint paths must match the routes implemented by the application and Nginx configuration.

Stop containers

docker compose \
  -f deployment/docker-compose.yml \
  down

This preserves named volumes.

Do not use docker compose down -v unless you deliberately intend to remove the database volume and its data.

⸻

6. Deployment method B — Render

Render is the recommended hosting target for the Node.js backend and managed PostgreSQL database.

Step 1: Push code to GitHub

git add .
git commit -m “Prepare MedOrbits production deployment”
git push origin main

Step 2: Configure the Blueprint

The supplied Blueprint file is:

deployment/render.yaml

Create or configure the Render Blueprint using that custom file path.

Step 3: Configure production environment variables

Set the required secrets through the Render Dashboard.

Examples:

SESSION_SECRET
JWT_SECRET
ADMIN_TOKEN
AI_API_KEY
SMTP_PASSWORD
RAZORPAY_KEY_SECRET
RAZORPAY_WEBHOOK_SECRET

Do not commit production credentials.

Step 4: Configure database

Create or connect the managed PostgreSQL database.

Verify:

* Database name
* Database user
* Connection string
* SSL requirements
* Database access permissions
* Backup and recovery settings

Step 5: Configure the application

Verify:

* Dockerfile path
* Docker build context
* Application entry point
* Assigned Render port
* Health-check path
* Migration command
* Runtime dependencies

The application must listen on the port supplied by Render and bind to 0.0.0.0.

Step 6: Deploy

Deploy through the Render Dashboard.

Review build logs, migration output, startup logs, and health-check status.

Step 7: Verify

Test the actual deployed domain:

curl -i https://YOUR-RENDER-SERVICE.onrender.com/health

Replace the example hostname with the actual Render service hostname.

Migration requirement: The Blueprint’s pre-deploy migration command must exist and be compatible with the application package. Confirm this before enabling automatic production deployment.

⸻

7. Deployment method C — Cloudflare Pages

Cloudflare Pages is intended for the static frontend.

The Node.js backend and database remain separate services.

Step 1: Create a Cloudflare Pages project

Create the project in Cloudflare and obtain:

* Cloudflare account ID
* Pages project name
* API token with the required Pages deployment permissions

Step 2: Configure GitHub Secrets

In GitHub:

Settings
  → Secrets and variables
  → Actions

Create these secrets:

CLOUDFLARE_API_TOKEN
CLOUDFLARE_ACCOUNT_ID

Create this repository variable:

CLOUDFLARE_PAGES_PROJECT

Step 3: Configure frontend build

The frontend must have a working build command:

npm run build

The build must generate a static directory containing index.html.

Common output directories include:

dist/
build/
public/

Use the actual output directory generated by the project.

Step 4: Configure API endpoint

Configure the frontend to call the production backend over HTTPS.

For example:

https://YOUR-RENDER-SERVICE.onrender.com

Do not expose database credentials, payment secrets, or private API tokens in frontend JavaScript.

Step 5: Activate GitHub Actions

The executable workflow must be stored at:

.github/workflows/cloudflare.yml

A copy stored only at:

deployment/cloudflare.yml

will not automatically execute as a GitHub Actions workflow.

Step 6: Verify deployment

After deployment, verify:

* Homepage loads.
* Static assets load.
* Browser console contains no critical errors.
* API requests reach Render.
* CORS allows the production frontend.
* Login and registration work.
* Payment callbacks work.
* Page refreshes work on client-side routes.

⸻

8. Database migration policy

Database migrations must be version-controlled and repeatable.

Recommended migration lifecycle:

Developer change
      |
      v
Migration file created
      |
      v
Local database test
      |
      v
CI validation
      |
      v
Staging migration
      |
      v
Production backup
      |
      v
Production migration
      |
      v
Application deployment
      |
      v
Post-deployment validation

Migration requirements

* Never run destructive migrations without an approved backup.
* Avoid dropping columns while older application versions still depend on them.
* Prefer backward-compatible schema changes.
* Keep migration history in the database.
* Do not automatically reset production databases.
* Do not run migrations concurrently from multiple application replicas.
* Verify migration success before accepting traffic.

Migration rollback

A database rollback is not necessarily the same as an application rollback.

Some schema changes cannot safely be reversed. Use forward-fix migrations where necessary.

⸻

9. Health checks and monitoring

The application should expose health endpoints.

Recommended endpoint responsibilities:

Endpoint	Purpose
/health	Basic application health
/ready	Readiness to receive traffic
/api/health	API health
/gateway-health	Nginx gateway health

Run Python health checker

python deployment/health-check.py

Check an individual endpoint:

python deployment/health-check.py \
  —url http://localhost:3000/health

Generate a JSON report:

python deployment/health-check.py \
  —json \
  —report deployment/Status/health-report.json

A successful HTTP response does not necessarily prove database, payment, email, or storage services are functioning. Implement separate dependency checks where required.

Monitoring requirements

Monitor:

* Application availability
* API response times
* Database connectivity
* Failed authentication attempts
* Payment webhook failures
* Email delivery errors
* Storage failures
* Deployment failures
* Unexpected server restarts

Avoid logging passwords, session cookies, authentication tokens, student documents, or payment secrets.

⸻

10. Database backup and recovery

Backups are essential before production migrations and releases.

PostgreSQL backup

For a PostgreSQL container:

docker compose \
  -f deployment/docker-compose.yml \
  exec -T postgres \
  sh -c ‘pg_dump -U “$POSTGRES_USER” -d “$POSTGRES_DB” -Fc’ \
  > medorbits-backup.dump

Restore procedure

A restore should only be performed after confirming the target database and backup integrity.

Example:

cat medorbits-backup.dump | \
docker compose \
  -f deployment/docker-compose.yml \
  exec -T postgres \
  sh -c ‘pg_restore -U “$POSTGRES_USER” -d “$POSTGRES_DB” —clean —if-exists’

Warning: This restore command can overwrite existing database objects. Test it against a separate recovery database before production use.

Backup policy

Recommended operational targets:

Item	Suggested policy
Database backup	Daily
Pre-deployment backup	Before schema-changing releases
Backup encryption	Required
Backup storage	Separate from application host
Retention	At least 30 days, subject to business requirements
Restore test	Regularly scheduled
Access	Restricted to authorized operators

Do not store production database dumps in GitHub or the repository.

⸻

11. Security requirements

Application security

* Enforce HTTPS.
* Use secure, HTTP-only cookies.
* Enable CSRF protection where applicable.
* Configure strict CORS allowlists.
* Validate all input on the server.
* Apply authentication rate limits.
* Hash passwords using an appropriate password-hashing algorithm.
* Verify payment signatures server-side.
* Protect administrative endpoints.
* Keep dependencies updated.
* Apply least-privilege database permissions.

Document security

MedOrbits may process admission documents and personal information.

Therefore:

* Store uploads outside public static directories.
* Validate file types and actual file contents.
* Enforce upload-size limits.
* Use access-controlled download routes.
* Prevent direct public access to private documents.
* Encrypt sensitive stored data where appropriate.
* Keep audit records for administrative document access.
* Define retention and deletion procedures.

Secret management

Never:

* Commit .env files.
* Print secrets in CI logs.
* Include private API keys in frontend bundles.
* Reuse production secrets in development.
* Expose database ports publicly without a justified secure architecture.

⸻

12. Rollback procedure

Rollback should restore a known-good application release without unintentionally damaging the database.

Step 1: Identify the failed release

Record:

* Deployment ID
* Git commit SHA
* Deployment time
* Failed service
* Relevant logs
* Database migration status

Step 2: Stop further automatic deployments

Pause the relevant deployment workflow or automatic deployment mechanism while investigating.

Step 3: Restore a previous application version

Use the hosting platform’s supported rollback or redeployment mechanism to deploy the previously verified release.

Step 4: Verify database compatibility

Confirm the previous application version is compatible with the current database schema.

Do not automatically reverse migrations.

Step 5: Validate the restored release

Test:

Homepage
Authentication
Registration
Student dashboard
Application submission
Document upload
Payment verification
Admin dashboard
API health
Database connectivity

Step 6: Record the incident

Update:

deployment/Status/incident-log.json
deployment/Status/rollback-history.json
deployment/Status/deployment-status.json

Only record a rollback as successful after the application and its critical dependencies have been verified.

⸻

13. Deployment troubleshooting

Docker build fails

Inspect:

docker compose \
  -f deployment/docker-compose.yml \
  build —no-cache

Check:

* Dockerfile location
* Build context
* .dockerignore
* package.json
* package-lock.json
* Runtime dependencies
* Build scripts

Database connection fails

Inspect:

docker compose \
  -f deployment/docker-compose.yml \
  logs postgres

Check:

* Database hostname
* Database port
* Database credentials
* Connection string
* Database health
* SSL settings
* Network configuration

API does not start

Inspect:

docker compose \
  -f deployment/docker-compose.yml \
  logs api

Check:

* Correct application entry point
* Missing environment variables
* Database connectivity
* Missing npm dependencies
* Port binding
* Failed migrations

Nginx returns 502

Inspect:

docker compose \
  -f deployment/docker-compose.yml \
  logs gateway

Check:

* API container is running.
* Web container is running.
* Upstream hostnames are correct.
* Service ports match.
* Applications bind to 0.0.0.0.
* Nginx configuration passes validation.

Cloudflare deployment fails

Check:

* GitHub Actions workflow location.
* API token permissions.
* Cloudflare account ID.
* Pages project name.
* Build output directory.
* index.html exists.
* Wrangler deployment logs.

Render deployment fails

Check:

* Blueprint path.
* Dockerfile path and context.
* Required environment variables.
* Database connection string.
* Migration command.
* Application port.
* Health-check endpoint.
* Render build and runtime logs.

⸻

14. Production release checklist

Complete this checklist before releasing a new production version.

Repository and build

* [ ]	Production branch is up to date.
* [ ]	Dependencies install successfully.
* [ ]	Lockfile is committed.
* [ ]	Build succeeds.
* [ ]	ESLint checks pass.
* [ ]	Tests pass.
* [ ]	Secret scanning passes.
* [ ]	Docker image builds successfully.

Database

* [ ]	Database is healthy.
* [ ]	Migrations have been reviewed.
* [ ]	Backup is available.
* [ ]	Restore process has been tested.
* [ ]	Application database permissions are restricted.

Security

* [ ]	Production secrets are configured.
* [ ]	HTTPS is enabled.
* [ ]	CORS is restricted.
* [ ]	Authentication protections are enabled.
* [ ]	Payment signature verification is enabled.
* [ ]	Private documents are protected.
* [ ]	No credentials are exposed in build artifacts.

Deployment

* [ ]	Render deployment succeeds, if used.
* [ ]	Cloudflare Pages deployment succeeds, if used.
* [ ]	Docker Compose deployment succeeds, if used.
* [ ]	Health checks pass.
* [ ]	API routes work.
* [ ]	Frontend routes work.
* [ ]	Database connectivity works.
* [ ]	Logs are free of critical errors.

Business functionality

* [ ]	Registration works.
* [ ]	Login works.
* [ ]	Password reset works.
* [ ]	Student application submission works.
* [ ]	Document upload works.
* [ ]	Payment verification works.
* [ ]	Email notifications work.
* [ ]	Administrative access works.

⸻

15. Operational commands reference

Docker

# Validate
docker compose -f deployment/docker-compose.yml config
# Build
docker compose -f deployment/docker-compose.yml build
# Start
docker compose —env-file .env \
  -f deployment/docker-compose.yml up -d
# Status
docker compose -f deployment/docker-compose.yml ps
# Logs
docker compose -f deployment/docker-compose.yml logs -f
# Restart
docker compose -f deployment/docker-compose.yml restart
# Stop
docker compose -f deployment/docker-compose.yml down

Git

git status
git pull origin main
git add .
git commit -m “Deployment update”
git push origin main

Health check

python deployment/health-check.py

Nginx

docker compose \
  -f deployment/docker-compose.yml \
  exec gateway nginx -t

⸻

16. Deployment ownership and change control

Production deployment should be restricted to authorized maintainers.

Every production release should record:

* Release version
* Git commit SHA
* Deployment platform
* Deployment timestamp
* Responsible operator
* Database migration version
* Health-check result
* Rollback reference, if applicable

Changes to authentication, database schema, payment processing, document access, or administrative privileges require additional review.

⸻

17. Important implementation limitations

This document describes the intended deployment process. It does not certify that the repository is currently production-ready.

Before production release, verify that:

1. The root package.json contains the expected build and migration scripts.
2. deployment/Dockerfile builds the intended application.
3. api/Dockerfile exists if the Compose API service uses it.
4. The application actually implements the documented health endpoints.
5. The migration command works against the configured PostgreSQL database.
6. Cloudflare Pages receives a valid static frontend build.
7. Render and Docker environment variables match the actual application configuration.
8. The application implements all documented security controls.

Do not mark a deployment successful solely because a container starts or a workflow turns green. Validate application functionality and data integrity.

⸻

Document owner: MedOrbits Engineering
Document version: 3.1.0
Status: Deployment operations reference
Review frequency: Before major releases and infrastructure changes