MEDORBITS — Deployment

Directory: deployment/
Version: 3.2.0
Status: Deployment Configuration and Operations Reference
Runtime: Node.js 22+
Package Manager: npm 10.8+
Database: PostgreSQL 16+
Platforms: Docker Compose, Render, Cloudflare Pages

⸻

1. Overview

The deployment/ directory contains infrastructure configuration, container definitions, reverse-proxy settings, environment templates, health-check utilities, and deployment documentation for MedOrbits.

It supports three separate deployment architectures:

1. Docker Compose: Self-hosted frontend, API, PostgreSQL database, and Nginx gateway.
2. Render: Hosted application with a managed PostgreSQL database.
3. Cloudflare Pages: Static frontend hosting with GitHub Actions deployment. The backend API and database remain separately hosted.

These are independent deployment modes. Select the appropriate architecture for the target environment. Do not combine their infrastructure assumptions or environment configurations.

2. Directory Structure

deployment/
│
├── .gitignore
│
├── Dockerfile
├── docker-compose.yml
├── entrypoint.sh
│
├── health-check.py
│
├── nginx.conf
├── nginx-compose.conf
├── nginx-api-proxy.conf
│
├── render.yaml
├── cloudflare.yml
│
├── .env.example
├── .env.sample
├── .env
├── production.env.example
│
├── DEPLOYMENT.md
├── README.md
│
└── Status/
    ├── README.md
    ├── deployment-status.json
    ├── release-history.json
    ├── incident-log.json
    ├── health-report.json
    └── rollback-history.json

Important: This is the intended structure, not a verified inventory of the repository. Confirm that each file exists before executing commands that reference it.

The actual deployment/.env file is private and must never be committed.

The environment templates have distinct purposes:

File	Purpose
.env.example	Main environment configuration template
.env.sample	Shareable development configuration sample
production.env.example	Production-specific environment template
.env	Actual local deployment configuration; excluded from Git

Maintain one authoritative set of variable names across these templates and the application configuration. Avoid allowing the templates to drift.

3. File Reference

File	Purpose
.gitignore	Excludes local deployment secrets and temporary files
Dockerfile	Builds the main application container
docker-compose.yml	Defines the multi-container deployment
entrypoint.sh	Validates configuration and starts the application
health-check.py	Checks application health endpoints
nginx.conf	Standalone Nginx configuration
nginx-compose.conf	Nginx configuration for Docker Compose
nginx-api-proxy.conf	API reverse-proxy configuration snippet
render.yaml	Render Blueprint configuration
cloudflare.yml	Cloudflare Pages workflow source configuration
.env.example	Main environment template
.env.sample	Development environment sample
production.env.example	Production environment template
DEPLOYMENT.md	Detailed deployment and operations guide
README.md	Deployment directory overview
Status/	Deployment status and release records

GitHub Actions requirement: GitHub only discovers executable workflow files under .github/workflows/. The source file deployment/cloudflare.yml does not execute automatically.

The executable workflow must be placed at:

.github/workflows/cloudflare.yml

Keep the source copy and executable workflow synchronized if both are maintained.

4. Prerequisites

Tool	Minimum requirement
Node.js	22
npm	10.8
Docker Engine	Supported current release
Docker Compose	V2
Python	3.9
Git	Current supported version

Verify installations:

node —version
npm —version
python —version
docker —version
docker compose version
git —version

Use ASCII hyphens in shell commands. Typographic dashes copied from formatted documents are not valid command-line options.

5. Environment Setup

5.1 Docker Compose

The canonical local deployment environment file is:

deployment/.env

Create it from the main template:

cp deployment/.env.example deployment/.env

Alternatively, use the production template if it exists and has been reviewed:

cp deployment/production.env.example deployment/.env

Do not overwrite an existing environment file without first preserving its configuration.

Edit deployment/.env and configure the values required by the actual application and Compose services.

At minimum, the configuration may include:

NODE_ENV=production
DB_NAME=medorbits
DB_USER=medorbits_app
DB_PASSWORD=REPLACE_WITH_SECURE_PASSWORD
DATABASE_URL=postgresql://medorbits_app:URL_ENCODED_PASSWORD@postgres:5432/medorbits
SESSION_SECRET=REPLACE_WITH_RANDOM_SECRET
JWT_SECRET=REPLACE_WITH_DIFFERENT_RANDOM_SECRET
ADMIN_TOKEN=REPLACE_WITH_ADMIN_SECRET
FRONTEND_URL=https://medorbits.in
CORS_ORIGINS=https://medorbits.in,https://www.medorbits.in
ALLOWED_ORIGINS=https://medorbits.in,https://www.medorbits.in

These are configuration examples. Confirm that each variable is actually consumed by the application or mapped into the appropriate container.

The database password in DATABASE_URL must match DB_PASSWORD. URL-encode reserved characters in database credentials.

Generate independent secrets:

python -c “import secrets; print(‘SESSION_SECRET=‘ + secrets.token_urlsafe(48)); print(‘JWT_SECRET=‘ + secrets.token_urlsafe(48)); print(‘ADMIN_TOKEN=‘ + secrets.token_urlsafe(48)); print(‘DB_PASSWORD=‘ + secrets.token_hex(32))”

Use a separate generated value for each secret.

Restrict permissions:

chmod 600 deployment/.env

Verify Git ignores the private file:

git check-ignore -v deployment/.env
git ls-files deployment/.env

If the file was previously tracked, remove it from the Git index and rotate any exposed credentials:

git rm —cached deployment/.env

5.2 Render

Configure production environment variables in the Render Dashboard or through the supported Blueprint configuration.

Do not upload or commit the local deployment/.env file.

Render provides its own database connection information and runtime port. Do not assume that the Docker Compose hostname postgres is available in Render.

6. Docker Compose Deployment

Run commands from the repository root.

The following commands use the canonical environment file and Compose configuration path.

6.1 Validate Configuration

docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  config —quiet

A successful validation confirms that Compose can parse and resolve its configuration. It does not establish that the application can start or that its services are healthy.

6.2 Build Containers

docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  build

6.3 Start Services

docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  up -d

The defined migration dependency should execute before the API starts if the Compose configuration uses service_completed_successfully.

Do not run a separate migration concurrently with the automatic migration service.

6.4 Inspect Services

docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  ps

6.5 Inspect Logs

docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  logs —tail=100

For a specific service:

docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  logs —tail=100 api

6.6 Validate Nginx

docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  exec gateway nginx -t

6.7 Test Gateway

curl -i http://localhost:8080/gateway-health

The gateway health endpoint checks the Nginx gateway. It does not independently establish application or database readiness.

6.8 Stop Services

docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  down

This preserves named database volumes.

Avoid down -v unless you deliberately intend to delete persistent volumes and have verified your backup and recovery procedures.

7. Render Deployment

The intended Render Blueprint path is:

deployment/render.yaml

Deployment Procedure

1. Push the reviewed repository changes to GitHub.
2. Create or configure a Render Blueprint.
3. Select deployment/render.yaml as the custom Blueprint file path.
4. Review the proposed web service and PostgreSQL database.
5. Configure all required production secrets.
6. Verify the Dockerfile path and build context.
7. Confirm that the database migration command exists.
8. Verify that the application binds to 0.0.0.0.
9. Confirm that the application listens on Render’s runtime-provided PORT.
10. Deploy and inspect build, migration, and runtime logs.
11. Verify the configured health endpoint.

Example health check:

curl -i https://YOUR-RENDER-SERVICE.onrender.com/health

Replace the example hostname with the actual Render service hostname.

Render Architecture Requirements

The Render configuration described here uses:

* One Docker-based web service.
* One Render-managed PostgreSQL database.
* A migration command executed through the configured pre-deploy process, if supported by the selected service plan.
* The application port supplied by Render.
* A health endpoint implemented by the application.

The Docker Compose architecture is not automatically reproduced on Render. Render does not use the Compose-only service hostname postgres unless a separately configured service provides that hostname.

Verify the actual render.yaml, Dockerfile, migration script, and application configuration before deploying.

8. Cloudflare Pages Deployment

Cloudflare Pages is intended for the static frontend.

The Node.js API and PostgreSQL database remain separate services.

Required GitHub Secrets

CLOUDFLARE_API_TOKEN
CLOUDFLARE_ACCOUNT_ID

Required GitHub Repository Variable

CLOUDFLARE_PAGES_PROJECT

Workflow Location

The executable workflow must be:

.github/workflows/cloudflare.yml

The source configuration may remain at:

deployment/cloudflare.yml

Build Requirements

The frontend build must:

1. Execute the intended production build command.
2. Generate a static output directory.
3. Include the required index.html.
4. Avoid depending on private server-side environment variables in browser code.
5. Use the correct public HTTPS API URL.
6. Support the configured Cloudflare Pages routing and fallback behavior.

Example build command:

npm run build

The actual build output directory must be confirmed from the frontend framework and build configuration. Do not assume that it is dist, build, or another directory without verification.

Verify that the deployed frontend can reach the backend using its public HTTPS API URL.

Do not expose internal Docker addresses such as http://api:4000 to browser-side code.

9. Health Checks

The deployment architecture uses distinct health endpoints.

Endpoint	Intended purpose
/health	Application health
/api/health	API health, if implemented
/ready	Application readiness, if implemented
/gateway-health	Nginx gateway health

These endpoints are not interchangeable. Verify that each route exists and returns the expected response.

Run the Health-Check Utility

The utility supports configurable URL checks.

Example:

python deployment/health-check.py \
  —url http://localhost:8080/gateway-health \
  —url http://localhost:8080/health

Check the API through the gateway:

python deployment/health-check.py \
  —url http://localhost:8080/api/health

Generate a JSON report:

python deployment/health-check.py \
  —url http://localhost:8080/health \
  —json \
  —report deployment/Status/health-report.json

The health-check utility’s options, defaults, and expected response format must match the actual version of health-check.py.

A successful HTTP response alone does not prove database readiness, payment integration, document storage, or other business functionality.

10. Security Guidelines

Production deployment must follow these requirements:

* Enforce HTTPS for public services.
* Keep production credentials outside Git.
* Restrict CORS to explicitly approved origins.
* Use secure, HTTP-only authentication cookies in production.
* Protect administrative endpoints with appropriate authorization.
* Verify payment and webhook signatures server-side.
* Validate uploaded documents by type, size, and content.
* Keep private student documents outside public static directories.
* Apply database least-privilege permissions.
* Encrypt database backups and protect their storage.
* Avoid exposing secrets in application logs.
* Review dependency, container, and infrastructure vulnerabilities.
* Restrict administrative and operational access.
* Apply appropriate rate limits and abuse protection.
* Rotate credentials when compromise is suspected.

Do not expose PostgreSQL ports publicly unless a justified and secured architecture requires it.

Never treat a frontend environment variable as a secure place for API keys or private credentials.

11. Database Migrations and Backups

11.1 Before Production Migrations

1. Verify database health.
2. Create a database backup.
3. Verify that the backup is readable.
4. Review migration compatibility.
5. Confirm that the migration is safe for the current application version.
6. Execute the migration using the approved deployment process.
7. Validate application functionality after migration.

11.2 Create a PostgreSQL Backup

The following example uses the PostgreSQL container’s configured POSTGRES_USER and POSTGRES_DB environment variables.

Run it from the repository root:

docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  exec -T postgres \
  sh -c ‘pg_dump -U “$POSTGRES_USER” -d “$POSTGRES_DB” -Fc’ \
  > medorbits-backup.dump

Check the backup:

pg_restore —list medorbits-backup.dump

If the PostgreSQL container does not expose the expected environment variables, use the actual database configuration for the backup command.

11.3 Backup Storage

Store backups outside the repository in protected storage.

Production backup procedures should include:

* Encryption at rest and in transit.
* Restricted access.
* Retention policies.
* Off-site or geographically separate copies.
* Backup integrity checks.
* Periodic restoration tests.

11.4 Recovery

Never execute a destructive restore command against production without:

1. Verifying the target database.
2. Confirming the backup integrity.
3. Recording the recovery decision.
4. Preserving the current production state where possible.
5. Reviewing the recovery plan.
6. Confirming the recovery result.

Prefer testing restoration in an isolated recovery database before production recovery.

12. Deployment Status and Release Records

The Status/ directory is intended for operational records.

File	Purpose
deployment-status.json	Current deployment state
release-history.json	Release records
incident-log.json	Deployment incidents
health-report.json	Health-check results
rollback-history.json	Rollback records

Update these records only after verifying the actual deployment outcome.

Do not place credentials, private student data, access tokens, or sensitive personal information in operational records.

13. Troubleshooting

Docker Build Failure

docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  build —no-cache

Check:

* Dockerfile paths.
* Build context.
* Dependency installation.
* Package lockfile.
* .dockerignore.
* Node.js version.
* Build-time environment requirements.

PostgreSQL Connection Failure

docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  logs postgres

Check:

* Database credentials.
* Database hostname.
* Port configuration.
* SSL settings.
* Database health.
* Network connectivity.
* Database URL encoding.

API Startup Failure

docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  logs api

Check:

* Application entry point.
* Required environment variables.
* Dependencies.
* Migration results.
* Port binding.
* Database connectivity.
* Runtime permissions.

Nginx 502 Error

docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  logs gateway

Check:

* Service names.
* Upstream ports.
* Nginx configuration.
* API and web health.
* Container network connectivity.
* Application readiness.

Cloudflare Deployment Failure

Check:

* Workflow location.
* Workflow YAML syntax.
* API token permissions.
* Account ID.
* Pages project name.
* Build command.
* Build output directory.
* Public API URL.
* Deployment logs.

Render Deployment Failure

Check:

* Blueprint path.
* Dockerfile path.
* Build context.
* Environment variables.
* Database connection.
* Migration command.
* Runtime port.
* Health endpoint.
* Build and deployment logs.

14. Production Release Checklist

Repository and Build

* [ ]	Repository changes reviewed.
* [ ]	Dependencies installed successfully.
* [ ]	Lockfile committed.
* [ ]	Build succeeds.
* [ ]	Automated tests pass.
* [ ]	Security scans reviewed.
* [ ]	Docker build succeeds.

Configuration and Security

* [ ]	Production secrets configured.
* [ ]	Private environment files excluded from Git.
* [ ]	CORS origins verified.
* [ ]	HTTPS verified.
* [ ]	Administrative access protected.
* [ ]	Webhook signature verification tested.
* [ ]	Upload validation tested.

Database and Deployment

* [ ]	Database backup available.
* [ ]	Backup integrity verified.
* [ ]	Migration reviewed.
* [ ]	Migration completed successfully.
* [ ]	Health checks pass.
* [ ]	Frontend and API connectivity verified.
* [ ]	Rollback procedure available.

Business Functionality

* [ ]	Registration tested.
* [ ]	Authentication tested.
* [ ]	Student application submission tested.
* [ ]	Document upload and retrieval tested.
* [ ]	Payment verification tested.
* [ ]	Email delivery tested.
* [ ]	Administrative workflows tested.
* [ ]	Private student documents access-controlled.

15. Detailed Documentation

For the complete deployment lifecycle, including container management, migrations, database recovery, security, monitoring, troubleshooting, and rollback, refer to:

deployment/DEPLOYMENT.md

For a quick overview of deployment files and setup, refer to:

deployment/README.md

16. Important Limitations

This directory documents the intended deployment architecture. Its presence does not establish that the repository is production-ready.

Before deployment, verify that:

* Every referenced Dockerfile exists.
* The actual application entry points match the container configuration.
* The root and API package scripts exist.
* Database migrations execute successfully.
* The frontend build produces the expected static output.
* Health endpoints are implemented.
* Render, Docker, and Cloudflare environment variables match the application.
* Production domains and API origins are configured correctly.
* Persistent storage is configured for uploaded documents.
* Database backups can be restored.
* Payment, email, authentication, and administrative workflows have been tested.

A successful image build, workflow execution, or deployment status is not sufficient evidence that student registration, applications, payments, document storage, or administrative functions work correctly.

Production readiness requires verified application behavior, infrastructure configuration, security controls, and tested recovery procedures.

⸻

Maintainer: MedOrbits Engineering
Version: 3.2.0
Review Cycle: Before major releases and infrastructure changes
Document Classification: Internal Deployment and Operations Reference