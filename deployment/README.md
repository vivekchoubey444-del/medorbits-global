MEDORBITS — Deployment

Directory: deployment/
Version: 3.1.0
Status: Deployment configuration and operations reference
Runtime: Node.js 22+
Database: PostgreSQL 16+
Platforms: Docker, Render, Cloudflare Pages

⸻

1. Overview

The deployment/ directory contains infrastructure configuration, container definitions, reverse-proxy settings, environment templates, health-check utilities, and deployment documentation for MedOrbits.

It supports three deployment approaches:

1. Docker Compose: Self-hosted frontend, API, PostgreSQL, and Nginx gateway.
2. Render: Hosted Node.js application with managed PostgreSQL.
3. Cloudflare Pages: Static frontend hosting with GitHub Actions deployment.

These are separate deployment modes. Choose the architecture appropriate to the environment rather than combining all configurations into one deployment.

⸻

2. Directory structure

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

This is the intended structure. Confirm that every listed file exists in the repository before using a command that references it.

⸻

3. File reference

File	Purpose
.gitignore	Excludes local deployment secrets and temporary files
Dockerfile	Builds the main application container
docker-compose.yml	Defines the multi-container deployment
entrypoint.sh	Validates and starts the application
health-check.py	Checks application health endpoints
nginx.conf	Standalone Nginx configuration
nginx-compose.conf	Nginx configuration for Docker Compose
nginx-api-proxy.conf	API reverse-proxy configuration snippet
render.yaml	Render Blueprint configuration
cloudflare.yml	Cloudflare Pages deployment workflow configuration
production.env.example	Production environment variable template
DEPLOYMENT.md	Detailed deployment and operations guide
Status/	Deployment status and release records

GitHub Actions note: GitHub automatically discovers workflow files in .github/workflows/. The deployment/cloudflare.yml file must also be copied to .github/workflows/cloudflare.yml to execute as a workflow.

⸻

4. Prerequisites

Install the following tools:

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

⸻

5. Environment setup

Copy the example environment file to the repository root:

cp deployment/production.env.example .env

Edit .env and configure the appropriate values.

At minimum, configure:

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

Generate secure values:

python -c “import secrets; print(‘SESSION_SECRET=‘ + secrets.token_urlsafe(48)); print(‘JWT_SECRET=‘ + secrets.token_urlsafe(48)); print(‘ADMIN_TOKEN=‘ + secrets.token_urlsafe(48)); print(‘DB_PASSWORD=‘ + secrets.token_hex(32))”

Use independent secrets for each environment.

Never commit .env or production credentials.

For Render, configure production variables in the Render Dashboard instead of uploading your local .env file.

⸻

6. Docker Compose deployment

Run these commands from the repository root.

Validate configuration

docker compose \
  —env-file .env \
  -f deployment/docker-compose.yml \
  config

Build containers

docker compose \
  —env-file .env \
  -f deployment/docker-compose.yml \
  build

Start services

docker compose \
  —env-file .env \
  -f deployment/docker-compose.yml \
  up -d

Inspect services

docker compose \
  -f deployment/docker-compose.yml \
  ps

Inspect logs

docker compose \
  -f deployment/docker-compose.yml \
  logs —tail=100

Validate Nginx

docker compose \
  -f deployment/docker-compose.yml \
  exec gateway nginx -t

Test gateway

curl -i http://localhost:8080/gateway-health

Stop services

docker compose \
  -f deployment/docker-compose.yml \
  down

This preserves named database volumes. Avoid down -v unless you deliberately intend to delete the persistent database volume.

⸻

7. Render deployment

The Render Blueprint is:

deployment/render.yaml

Deployment steps:

1. Push the repository to GitHub.
2. Create or configure a Render Blueprint.
3. Select the custom Blueprint file path deployment/render.yaml.
4. Review the proposed web service and PostgreSQL database.
5. Configure required secret environment variables.
6. Verify the Dockerfile path and build context.
7. Confirm the migration command exists.
8. Deploy and inspect the build and runtime logs.
9. Verify the configured health endpoint.

Example health check:

curl -i https://YOUR-RENDER-SERVICE.onrender.com/health

Replace the example hostname with your actual Render service hostname.

The supplied Render configuration assumes the application and migration command are compatible with its Docker build. Verify this before deploying.

⸻

8. Cloudflare Pages deployment

Cloudflare Pages is intended for the static frontend. The Node.js backend and PostgreSQL database remain separate services.

Required GitHub secrets:

CLOUDFLARE_API_TOKEN
CLOUDFLARE_ACCOUNT_ID

Required GitHub repository variable:

CLOUDFLARE_PAGES_PROJECT

The frontend must generate a static output directory containing index.html.

Build command:

npm run build

The executable GitHub Actions workflow must be located at:

.github/workflows/cloudflare.yml

The file under deployment/cloudflare.yml is a source copy and will not execute automatically.

Verify the deployed frontend can reach the backend using its HTTPS API URL.

⸻

9. Health checks

Run the supplied Python health-check utility:

python deployment/health-check.py

Check a specific URL:

python deployment/health-check.py \
  —url http://localhost:3000/health

Generate a JSON report:

python deployment/health-check.py \
  —json \
  —report deployment/Status/health-report.json

The configured health endpoints must actually exist in the application and return the expected response.

⸻

10. Security guidelines

Production deployment must follow these requirements:

* Use HTTPS.
* Keep production credentials outside Git.
* Restrict CORS to approved domains.
* Use secure, HTTP-only authentication cookies.
* Protect administrative endpoints.
* Verify payment and webhook signatures server-side.
* Validate uploaded documents.
* Keep private student documents outside public static directories.
* Apply database least-privilege permissions.
* Encrypt database backups.
* Avoid exposing secrets in application logs.
* Review dependency and container vulnerabilities.

Do not expose database ports publicly unless a justified, secured architecture requires it.

⸻

11. Database and backups

Before production migrations:

1. Verify database health.
2. Create a backup.
3. Verify the backup is usable.
4. Review migration compatibility.
5. Execute migrations.
6. Validate application functionality.

For a PostgreSQL Docker container:

docker compose \
  -f deployment/docker-compose.yml \
  exec -T postgres \
  sh -c ‘pg_dump -U “$POSTGRES_USER” -d “$POSTGRES_DB” -Fc’ \
  > medorbits-backup.dump

Store backups outside the repository in protected storage.

Do not use destructive restore commands against production without verifying the target database and recovery procedure.

⸻

12. Deployment status and release records

The Status/ directory is intended for operational records.

File	Purpose
deployment-status.json	Current deployment state
release-history.json	Release records
incident-log.json	Deployment incidents
health-report.json	Health-check results
rollback-history.json	Rollback records

Update records only after verifying the actual deployment outcome.

⸻

13. Troubleshooting

Docker build failure

docker compose \
  -f deployment/docker-compose.yml \
  build —no-cache

Check Dockerfile paths, build context, dependency installation, and .dockerignore.

PostgreSQL connection failure

docker compose \
  -f deployment/docker-compose.yml \
  logs postgres

Check credentials, database hostname, port, SSL configuration, and database health.

API startup failure

docker compose \
  -f deployment/docker-compose.yml \
  logs api

Check application entry point, environment variables, dependencies, migrations, and port binding.

Nginx 502 error

docker compose \
  -f deployment/docker-compose.yml \
  logs gateway

Check service names, upstream ports, network connectivity, and application readiness.

Cloudflare deployment failure

Check GitHub workflow location, API token permissions, account ID, Pages project name, build command, and output directory.

Render deployment failure

Check Blueprint path, Dockerfile path, build context, environment variables, database connection, migration command, and health endpoint.

⸻

14. Production release checklist

* [ ]	Repository changes reviewed.
* [ ]	Dependencies installed successfully.
* [ ]	Lockfile committed.
* [ ]	Build succeeds.
* [ ]	Automated tests pass.
* [ ]	Security scans pass.
* [ ]	Docker build succeeds.
* [ ]	Production secrets configured.
* [ ]	Database backup available.
* [ ]	Migration reviewed.
* [ ]	HTTPS verified.
* [ ]	Health checks pass.
* [ ]	Frontend and API connectivity verified.
* [ ]	Authentication tested.
* [ ]	Document upload tested.
* [ ]	Payment verification tested.
* [ ]	Email delivery tested.
* [ ]	Rollback procedure available.

⸻

15. Detailed documentation

For the complete deployment lifecycle, including migrations, database recovery, security, monitoring, troubleshooting, and rollback, see:

DEPLOYMENT.md

⸻

16. Important limitations

This directory documents the intended deployment architecture. Its presence does not establish that the repository is production-ready.

Before deployment, verify that:

* Every referenced Dockerfile exists.
* The actual application entry points match the container configuration.
* The root and API package scripts exist.
* The database migrations run successfully.
* The frontend build produces the expected static output.
* Health endpoints are implemented.
* Render, Docker, and Cloudflare environment variables match the application.
* The production domain and API origins are configured correctly.

A successful image build or deployment workflow is not sufficient evidence that student registration, applications, payments, document storage, or administrative functions work correctly.

⸻

Maintainer: MedOrbits Engineering
Version: 3.1.0
Review: Before major releases and infrastructure changes