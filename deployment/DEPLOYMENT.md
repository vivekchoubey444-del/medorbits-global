# MEDORBITS GLOBAL
# DEPLOYMENT OPERATIONS GUIDE

**File:** `deployment/DEPLOYMENT.md`  
**Version:** 4.0.0  
**Status:** Production deployment operations reference  
**Owner:** MedOrbits Engineering  
**Environments:** Development, Staging, Production  
**Runtime:** Node.js 22+  
**Package manager:** npm 10.8+  
**Database:** PostgreSQL 16+  
**Container platform:** Docker Engine / Docker Compose v2  
**Application hosting:** Render  
**Frontend hosting:** Cloudflare Pages  
**Gateway:** Nginx  
**CI/CD:** GitHub Actions  

—

# DOCUMENT CONTROL

| Property | Value |
|—|—|
| Document | Deployment Operations Guide |
| Document ID | MO-OPS-DEPLOY-001 |
| Version | 4.0.0 |
| Previous version | 3.1.0 |
| Owner | MedOrbits Engineering |
| Classification | Internal operational documentation |
| Review frequency | Before major releases and infrastructure changes |
| Approval | Authorized deployment maintainer |

## Version history

| Version | Description |
|—|—|
| 1.0.0 | Initial deployment documentation |
| 2.0.0 | Added Docker and cloud deployment procedures |
| 3.1.0 | Added Render, Cloudflare, backup, rollback and security guidance |
| 4.0.0 | Corrected configuration paths, migration sequencing, health checks, deployment separation and recovery procedures |

—

# 1. OVERVIEW

MedOrbits uses a deployment architecture that separates application hosting, frontend delivery, database persistence, and public network routing.

Three deployment modes are supported:

1. Docker Compose: self-hosted deployment.
2. Render: managed backend application hosting and PostgreSQL.
3. Cloudflare Pages: static frontend hosting and content delivery.

These deployment modes are independent.

Deploying one platform does not automatically deploy the others.

## 1.1 Cloud deployment architecture

```text
                       USERS
                         |
                         v
                 CLOUDFLARE DNS/CDN
                         |
              +-———+-———+
              |                     |
              v                     v
       CLOUDFLARE PAGES           RENDER
       STATIC FRONTEND         NODE.JS API
                                    |
                                    v
                              POSTGRESQL
                              MANAGED DB
```

## 1.2 Self-hosted Docker architecture

```text
                       INTERNET
                          |
                          v
                    NGINX GATEWAY
                       PORT 80
                          |
               +-———+-———+
               |                     |
               v                     v
            WEB APP                 API
            PORT 3000             PORT 4000
               |                     |
               +-———+-———+
                          |
                          v
                      POSTGRESQL
                        PORT 5432
```

## 1.3 Deployment responsibilities

| Component | Responsibility |
|—|—|
| GitHub | Source control and release history |
| GitHub Actions | CI/CD automation |
| Cloudflare DNS | DNS management |
| Cloudflare CDN | Content delivery |
| Cloudflare Pages | Static frontend hosting |
| Render | Backend application hosting |
| PostgreSQL | Persistent application database |
| Docker | Container packaging |
| Docker Compose | Multi-service orchestration |
| Nginx | Reverse proxy and gateway |
| Wrangler | Cloudflare Pages deployment |
| Python | Deployment validation and operational scripts |

—

# 2. REPOSITORY DEPLOYMENT STRUCTURE

Expected deployment-related structure:

```text
MEDORBITS/
│
├── deployment/
│   │
│   ├── Dockerfile
│   ├── docker-compose.yml
│   ├── .dockerignore
│   ├── .gitignore
│   ├── .env
│   ├── production.env.example
│   │
│   ├── entrypoint.sh
│   ├── health-check.py
│   │
│   ├── nginx.conf
│   ├── nginx-compose.conf
│   ├── nginx-api-proxy.conf
│   │
│   ├── render.yaml
│   ├── cloudflare.yml
│   │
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
├── api/
│   └── Dockerfile
│
├── .github/
│   └── workflows/
│       └── cloudflare-pages-deployment.yml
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
├── .dockerignore
└── .gitignore
```

**Important:** This is the expected target structure, not proof that every file currently exists.

Verify actual file paths before running deployment commands.

The Cloudflare workflow shown above is the executable workflow location used in the deployment configuration. A workflow stored only in `deployment/cloudflare.yml` will not execute automatically through GitHub Actions.

—

# 3. SYSTEM REQUIREMENTS

## 3.1 Minimum software

| Software | Requirement |
|—|—|
| Node.js | 22 or newer |
| npm | 10.8 or newer |
| Python | 3.9 or newer |
| Docker Engine | Supported current release |
| Docker Compose | v2 |
| Git | Supported current release |
| PostgreSQL | 16 or newer |
| Nginx | Supported stable release |

## 3.2 Verify installed versions

```bash
node —version
npm —version
python —version
docker —version
docker compose version
git —version
```

## 3.3 Production prerequisites

Before deployment, confirm:

- Production domain is configured.
- HTTPS is enabled.
- Database credentials are securely stored.
- Authentication secrets are generated.
- CORS origins are restricted.
- Database backups are configured.
- Health endpoints are implemented.
- Payment webhook signatures are verified.
- Uploaded documents are securely stored.
- Application logs do not expose secrets.
- Deployment rollback procedures are available.
- Database migration procedures have been reviewed.

—

# 4. ENVIRONMENT CONFIGURATION

MedOrbits uses separate configuration for different deployment environments.

Recommended environments:

| Environment | Purpose |
|—|—|
| Development | Local engineering and testing |
| Staging | Pre-production verification |
| Production | Live application |

Never reuse production secrets in development or staging.

## 4.1 Docker Compose environment file

For the current Docker Compose configuration, use:

```text
deployment/.env
```

Create it from the supplied example:

```bash
cp deployment/production.env.example deployment/.env
```

Edit the file and configure the required values.

The Docker Compose commands in this guide explicitly use:

```bash
—env-file deployment/.env
```

Do not assume that Compose automatically reads `deployment/.env` when invoked from the repository root.

## 4.2 Required environment variables

```dotenv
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
```

The database username, password and database name in `DATABASE_URL` must match the corresponding PostgreSQL configuration.

Reserved characters in database passwords must be URL-encoded when used in a connection string.

## 4.3 Generate independent secrets

Generate individual secrets using Python:

```bash
python -c “import secrets; print(secrets.token_urlsafe(48))”
```

Generate four separate values for:

- SESSION_SECRET
- JWT_SECRET
- ADMIN_TOKEN
- DB_PASSWORD

Do not reuse the same secret across these functions.

## 4.4 Environment security

Never commit:

- `.env`
- Production database passwords
- JWT signing secrets
- Session secrets
- Administrative tokens
- Razorpay credentials
- Stripe credentials
- SMTP passwords
- Cloudflare API tokens
- Private storage credentials
- Private certificates and keys

Use:

- GitHub Actions Secrets for CI/CD credentials.
- Render environment variables for Render runtime credentials.
- Restricted deployment environment files for self-hosted Docker.
- A dedicated secret manager where required.

—

# 5. DEPLOYMENT METHOD A — DOCKER COMPOSE

Docker Compose provides a self-hosted deployment consisting of:

1. PostgreSQL.
2. Database migration runner.
3. Backend API.
4. Frontend application.
5. Nginx gateway.

## 5.1 Validate the environment

From the repository root:

```bash
test -f deployment/.env
test -f deployment/docker-compose.yml
test -f deployment/Dockerfile
test -f api/Dockerfile
```

Verify the required configuration files:

```bash
test -f deployment/nginx-compose.conf
test -f deployment/nginx-api-proxy.conf
test -f deployment/entrypoint.sh
```

## 5.2 Validate Compose configuration

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  config
```

Resolve all configuration errors before continuing.

Do not publish the rendered configuration to public logs because it may contain interpolated credentials.

## 5.3 Build application containers

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  build
```

The Dockerfiles must use:

- `package.json`
- `package-lock.json`
- `npm ci`
- Node.js 22 or newer

No dependency installation fallback should be used.

## 5.4 Start PostgreSQL

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  up -d postgres
```

Inspect database health:

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  ps postgres
```

Inspect database logs:

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  logs —tail=100 postgres
```

Wait until PostgreSQL reports healthy.

## 5.5 Execute database migrations

The current Compose configuration defines the migration service as a dependency of the API.

For a complete deployment:

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  up -d
```

Compose will wait for the migration service to complete successfully before starting the API.

For an explicit migration run:

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  run —rm migrate
```

Do not run a second migration process concurrently with an active deployment.

Before using this command, verify that:

- `api/Dockerfile` supports command overrides.
- The image contains the migration CLI and dependencies.
- `npm run db:migrate` exists.
- The migration command uses the configured database connection.
- Migrations are safe to execute against the target database.

## 5.6 Start the complete application

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  up -d
```

## 5.7 Inspect services

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  ps
```

Expected services:

```text
postgres
migrate
api
web
gateway
```

The migration service should exit successfully after completing its task.

## 5.8 Inspect logs

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  logs —tail=100
```

Follow logs:

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  logs -f
```

## 5.9 Validate Nginx

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  exec gateway nginx -t
```

Inspect the complete loaded configuration:

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  exec gateway nginx -T
```

## 5.10 Test gateway endpoints

```bash
curl -i http://localhost:8080/gateway-health
```

Test API health:

```bash
curl -i http://localhost:8080/api/health
```

Test frontend health:

```bash
curl -i http://localhost:8080/health
```

The frontend health route must exist in the web application.

The API health route must exist in the API application.

The Nginx gateway health route confirms gateway availability, not the health of every downstream dependency.

## 5.11 Stop containers

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  down
```

This stops and removes containers and the Compose network while preserving named volumes.

**Never use `down -v` for an ordinary production shutdown.**

That command removes named volumes and can destroy persistent database data.

—

# 6. DEPLOYMENT METHOD B — RENDER

Render is the managed hosting target for the Node.js backend and PostgreSQL database.

The Render deployment is separate from the five-service Docker Compose architecture.

The previously configured Render architecture uses:

- One Docker web service.
- One managed PostgreSQL database.
- A deployment health endpoint.
- A pre-deployment migration command.

## 6.1 Push code to GitHub

```bash
git status

git add .

git commit -m “Prepare MedOrbits production deployment”

git push origin main
```

Review the changes before committing.

## 6.2 Configure the Render Blueprint

Blueprint file:

```text
deployment/render.yaml
```

Configure the Render Blueprint to use the intended file path.

Verify the current Render Blueprint specification and the dashboard’s custom Blueprint path support before relying on a non-root `render.yaml`.

## 6.3 Configure production secrets

Set the required environment variables through the Render Dashboard or approved secret-management process.

Examples:

```text
SESSION_SECRET
JWT_SECRET
ADMIN_TOKEN

AI_API_KEY

SMTP_PASSWORD

RAZORPAY_KEY_SECRET
RAZORPAY_WEBHOOK_SECRET

STRIPE_SECRET_KEY
STRIPE_WEBHOOK_SECRET
```

Do not commit production credentials.

## 6.4 Configure the database

Create or connect the managed PostgreSQL database.

Verify:

- Database name.
- Database username.
- Connection string.
- SSL requirements.
- Database access permissions.
- Backup policy.
- Recovery procedures.

Use the Render-provided database connection information.

Do not use the Docker Compose hostname `postgres` in the Render database connection string.

## 6.5 Configure the application

Verify:

- Dockerfile path.
- Docker build context.
- Node.js version.
- Application entry point.
- Runtime environment variables.
- Render-provided port.
- Health-check endpoint.
- Migration command.
- Required runtime dependencies.

The application must bind to:

```javascript
const HOST = “0.0.0.0”;
const PORT = Number(process.env.PORT || 3000);
```

Do not hardcode the local Docker Compose port of 3000 for Render.

## 6.6 Migration requirements

The Blueprint migration command must:

- Exist in `package.json`.
- Be compatible with the deployed image.
- Connect to the correct managed database.
- Run with the correct database permissions.
- Exit non-zero on failure.
- Avoid concurrent migration execution.

Verify the migration procedure before enabling automatic production deployment.

## 6.7 Deploy

Deploy through the Render Dashboard.

Review:

1. Build logs.
2. Dependency installation.
3. Migration output.
4. Application startup logs.
5. Health-check results.
6. Database connectivity.

## 6.8 Verify the deployment

```bash
curl -i https://YOUR-RENDER-SERVICE.onrender.com/health
```

Replace the example hostname with the actual service hostname.

Test critical API routes and authentication workflows separately.

—

# 7. DEPLOYMENT METHOD C — CLOUDFLARE PAGES

Cloudflare Pages is intended for the static frontend.

The Node.js backend and database remain separate services.

## 7.1 Create the Cloudflare Pages project

Create the project through the Cloudflare Dashboard.

Obtain:

- Cloudflare account ID.
- Pages project name.
- API token with the required Pages deployment permissions.

## 7.2 Configure GitHub Actions secrets

Navigate to:

```text
GitHub
  → Repository
    → Settings
      → Secrets and variables
        → Actions
```

Create these secrets:

```text
CLOUDFLARE_API_TOKEN
CLOUDFLARE_ACCOUNT_ID
```

Create this repository variable:

```text
CLOUDFLARE_PAGES_PROJECT
```

Use the minimum required permissions for the deployment token.

## 7.3 Configure the frontend build

The frontend must have a working build command:

```bash
npm run build
```

The build must generate a static output directory containing `index.html`.

Possible output directories:

```text
dist/
build/
public/
```

Use the actual directory generated by the project.

Do not assume that `public/` is a production build output simply because it exists.

## 7.4 Configure the production API endpoint

The frontend must call the production backend through HTTPS.

Example:

```text
https://YOUR-RENDER-SERVICE.onrender.com
```

Alternatively, configure a custom API domain.

Do not expose:

- Database credentials.
- Payment secrets.
- JWT signing keys.
- Administrative tokens.
- Private storage credentials.

A browser-facing API URL is not a secret. An API signing key is.

## 7.5 Activate the GitHub Actions workflow

Executable workflow location:

```text
.github/workflows/cloudflare-pages-deployment.yml
```

GitHub Actions automatically discovers workflow files in:

```text
.github/workflows/
```

A reference file stored only in:

```text
deployment/cloudflare.yml
```

does not execute automatically.

Verify that the workflow’s build command, output directory, project name and GitHub secrets match the actual Cloudflare project.

## 7.6 Verify deployment

After deployment, verify:

- Homepage loads.
- Static assets load.
- Browser console has no critical errors.
- API requests reach the backend.
- CORS allows the production frontend.
- Login works.
- Registration works.
- Password reset works.
- Payment callbacks work.
- Client-side page refreshes work.
- Private document access remains protected.

—

# 8. DATABASE MIGRATION POLICY

Database migrations must be version-controlled, repeatable and reviewed.

## 8.1 Recommended migration lifecycle

```text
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
```

## 8.2 Migration requirements

- Never run destructive migrations without an approved backup.
- Avoid dropping columns while older application versions still depend on them.
- Prefer backward-compatible schema changes.
- Maintain migration history in the database.
- Never automatically reset production databases.
- Prevent concurrent migration execution.
- Verify migration success before accepting traffic.
- Test migration performance on representative data.
- Record the migration version associated with each release.

## 8.3 Migration rollback

A database rollback is not necessarily the same as an application rollback.

Some schema changes cannot safely be reversed.

Use forward-fix migrations when appropriate.

For high-risk changes, use an expand-and-contract migration strategy:

1. Add the new schema without removing the old schema.
2. Deploy application compatibility changes.
3. Migrate existing data.
4. Verify application behavior.
5. Remove obsolete schema in a later release.

—

# 9. HEALTH CHECKS AND MONITORING

MedOrbits uses different health checks for different infrastructure layers.

## 9.1 Recommended endpoint responsibilities

| Endpoint | Responsibility |
|—|—|
| `/gateway-health` | Nginx gateway availability |
| `/health` | Basic application health |
| `/ready` | Application readiness |
| `/api/health` | API health |

The actual routes must be implemented by their respective services.

## 9.2 Health-check responsibilities

### Gateway health

Confirms that Nginx is responding.

It does not prove that the frontend, API or database is healthy.

### Application health

Confirms that the application process can respond.

It should not expose credentials, database connection strings or sensitive operational information.

### Readiness health

Determines whether an application instance is ready to accept traffic.

It may include checks for required dependencies such as the database.

### Dependency health

External services such as payment gateways, SMTP and storage should be monitored independently.

Do not make every ordinary health request depend on every optional integration.

## 9.3 Run the Python health checker

```bash
python deployment/health-check.py
```

Check a specific endpoint:

```bash
python deployment/health-check.py \
  —url http://localhost:3000/health
```

Check the Docker gateway:

```bash
python deployment/health-check.py \
  —url http://localhost:8080/gateway-health \
  —url http://localhost:8080/api/health
```

Generate a JSON report:

```bash
python deployment/health-check.py \
  —url http://localhost:8080/gateway-health \
  —url http://localhost:8080/api/health \
  —json \
  —report deployment/Status/health-report.json
```

The checker has these exit codes:

| Code | Meaning |
|—|—|
| 0 | All configured endpoints healthy |
| 1 | One or more endpoints unhealthy |
| 2 | Configuration or report execution failure |

## 9.4 Monitoring requirements

Monitor:

- Application availability.
- API response times.
- Database connectivity.
- Failed authentication attempts.
- Payment webhook failures.
- Email delivery errors.
- Storage failures.
- Deployment failures.
- Unexpected server restarts.
- Database connection pool saturation.
- Background job failures.

Never log:

- Passwords.
- Session cookies.
- Authentication tokens.
- Student documents.
- Payment secrets.
- Database connection strings.

—

# 10. DATABASE BACKUP AND RECOVERY

Backups must be performed before production migrations and high-risk releases.

## 10.1 PostgreSQL backup

For the Docker Compose PostgreSQL container:

```bash
mkdir -p backups
```

Create a custom-format backup:

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  exec -T postgres \
  sh -c ‘pg_dump -U “$POSTGRES_USER” -d “$POSTGRES_DB” -Fc’ \
  > backups/medorbits-backup.dump
```

Check that the resulting file exists and is non-empty:

```bash
test -s backups/medorbits-backup.dump
```

## 10.2 Backup integrity

A successful `pg_dump` command does not prove that a backup can be restored.

Inspect the archive:

```bash
pg_restore —list backups/medorbits-backup.dump
```

Perform regular restore tests in a separate recovery environment.

## 10.3 Safe recovery procedure

Do not restore a production backup directly over the live database without an approved recovery procedure.

Recommended recovery process:

1. Identify the correct backup.
2. Verify the backup archive.
3. Create an isolated recovery database.
4. Restore the archive into the recovery database.
5. Validate schema and data.
6. Confirm application compatibility.
7. Obtain production recovery approval.
8. Execute the approved recovery operation.
9. Verify application functionality.
10. Record the recovery event.

Example isolated restore:

```bash
createdb medorbits_recovery

pg_restore \
  —no-owner \
  —no-privileges \
  —dbname=medorbits_recovery \
  backups/medorbits-backup.dump
```

The recovery database must be configured with appropriate roles and permissions before application testing.

## 10.4 Backup policy

| Item | Suggested policy |
|—|—|
| Database backup | Daily |
| Pre-deployment backup | Before schema-changing releases |
| Backup encryption | Required |
| Backup storage | Separate from application host |
| Retention | At least 30 days, subject to business requirements |
| Restore test | Regularly scheduled |
| Access | Authorized operators only |

Never store production database dumps in GitHub or the application repository.

—

# 11. SECURITY REQUIREMENTS

## 11.1 Application security

- Enforce HTTPS.
- Use secure, HTTP-only cookies.
- Enable CSRF protection where applicable.
- Configure strict CORS allowlists.
- Validate input on the server.
- Apply authentication rate limits.
- Hash passwords using an appropriate password-hashing algorithm.
- Verify payment signatures server-side.
- Protect administrative endpoints.
- Keep dependencies updated.
- Apply least-privilege database permissions.
- Validate authorization on every protected resource.
- Maintain security audit records.

## 11.2 Document security

MedOrbits may process admission documents and personal information.

Therefore:

- Store uploads outside public static directories.
- Validate file extensions and actual file contents.
- Enforce upload-size limits.
- Use access-controlled download routes.
- Prevent direct public access to private documents.
- Encrypt sensitive stored data where appropriate.
- Maintain audit records for administrative document access.
- Define retention and deletion procedures.
- Restrict access to uploaded documents by authorization policy.

## 11.3 Container security

- Run application processes as non-root.
- Avoid privileged containers.
- Use `no-new-privileges` where supported.
- Restrict writable filesystem paths.
- Keep database ports private.
- Publish only required gateway ports.
- Scan container images.
- Pin production image digests where practical.
- Keep base images updated.
- Avoid embedding secrets in Docker image layers.

## 11.4 Secret management

Never:

- Commit `.env` files.
- Print secrets in CI logs.
- Include private API keys in frontend bundles.
- Reuse production secrets in development.
- Expose database ports publicly without a justified secure architecture.
- Store unencrypted production backups in the source repository.

—

# 12. ROLLBACK PROCEDURE

Rollback must restore a known-good application release without unintentionally damaging the database.

## 12.1 Identify the failed release

Record:

- Deployment ID.
- Git commit SHA.
- Deployment timestamp.
- Deployment platform.
- Failed service.
- Relevant logs.
- Database migration status.
- Current application version.

## 12.2 Stop further automatic deployments

Pause the relevant deployment workflow or automatic deployment mechanism while investigating.

Do not disable unrelated security monitoring.

## 12.3 Restore the previous application version

Use the hosting platform’s supported rollback or redeployment mechanism to deploy the previously verified release.

For Docker, use the previously tested image tag or immutable digest.

For Render, use the supported deployment history and redeployment mechanism.

For Cloudflare Pages, select the previous successful deployment.

## 12.4 Verify database compatibility

Confirm that the previous application version is compatible with the current database schema.

Do not automatically reverse migrations.

## 12.5 Validate the restored release

Test:

- Homepage.
- Authentication.
- Registration.
- Password reset.
- Student dashboard.
- Application submission.
- Document upload.
- Payment verification.
- Admin dashboard.
- API health.
- Database connectivity.
- Background jobs.

## 12.6 Record the incident

Update:

```text
deployment/Status/incident-log.json
deployment/Status/rollback-history.json
deployment/Status/deployment-status.json
```

Only record a rollback as successful after application and critical dependency verification.

—

# 13. DEPLOYMENT TROUBLESHOOTING

## 13.1 Docker build fails

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  build —no-cache
```

Check:

- Dockerfile location.
- Build context.
- `.dockerignore`.
- `package.json`.
- `package-lock.json`.
- Node.js runtime.
- Required dependencies.
- Build scripts.
- File permissions.

## 13.2 Database connection fails

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  logs postgres
```

Check:

- Database hostname.
- Database port.
- Database credentials.
- Connection string.
- Database health.
- SSL settings.
- Network configuration.
- Database permissions.

## 13.3 Migration fails

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  logs migrate
```

Check:

- `npm run db:migrate` exists.
- API Dockerfile includes migration dependencies.
- Database is healthy.
- Database URL is correct.
- Migration files are included in the image.
- Database permissions are sufficient.
- Migration history is consistent.

Do not repeatedly execute a partially failed destructive migration without first investigating its database state.

## 13.4 API does not start

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  logs api
```

Check:

- Application entry point.
- Required environment variables.
- Database connectivity.
- Runtime dependencies.
- Port binding.
- Failed migrations.
- Graceful shutdown behavior.

## 13.5 Nginx returns 502

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  logs gateway
```

Check:

- API container is healthy.
- Web container is healthy.
- Upstream hostnames are correct.
- Service ports match.
- Applications bind to `0.0.0.0`.
- Nginx configuration passes validation.
- API snippet mount path matches its include path.
- Docker network connectivity is available.

## 13.6 Cloudflare deployment fails

Check:

- GitHub Actions workflow location.
- API token permissions.
- Cloudflare account ID.
- Pages project name.
- Build command.
- Build output directory.
- `index.html` exists.
- Wrangler deployment logs.

## 13.7 Render deployment fails

Check:

- Blueprint path.
- Dockerfile path and context.
- Required environment variables.
- Database connection string.
- Migration command.
- Application port.
- Health-check endpoint.
- Build logs.
- Runtime logs.

—

# 14. PRODUCTION RELEASE CHECKLIST

Complete this checklist before releasing a production version.

## Repository and build

- [ ] Production branch is up to date.
- [ ] Dependencies install successfully.
- [ ] Lockfile is committed.
- [ ] Build succeeds.
- [ ] ESLint checks pass.
- [ ] Tests pass.
- [ ] Secret scanning passes.
- [ ] Docker image builds successfully.
- [ ] Container image has been scanned.
- [ ] Release commit SHA is recorded.

## Database

- [ ] Database is healthy.
- [ ] Migrations have been reviewed.
- [ ] Backup is available.
- [ ] Restore process has been tested.
- [ ] Application database permissions are restricted.
- [ ] Migration compatibility has been checked.

## Security

- [ ] Production secrets are configured.
- [ ] HTTPS is enabled.
- [ ] CORS is restricted.
- [ ] Authentication protections are enabled.
- [ ] Payment signature verification is enabled.
- [ ] Private documents are protected.
- [ ] No credentials are exposed in build artifacts.
- [ ] Logs do not expose personal information.

## Deployment

- [ ] Render deployment succeeds, if used.
- [ ] Cloudflare Pages deployment succeeds, if used.
- [ ] Docker Compose deployment succeeds, if used.
- [ ] Health checks pass.
- [ ] API routes work.
- [ ] Frontend routes work.
- [ ] Database connectivity works.
- [ ] Logs are free of critical errors.
- [ ] Rollback release is available.

## Business functionality

- [ ] Registration works.
- [ ] Login works.
- [ ] Password reset works.
- [ ] Student application submission works.
- [ ] Document upload works.
- [ ] Payment verification works.
- [ ] Email notifications work.
- [ ] Administrative access works.
- [ ] Authorization checks work.

—

# 15. OPERATIONAL COMMAND REFERENCE

All Docker Compose commands below use the deployment environment file.

## Docker Compose

Validate:

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  config
```

Build:

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  build
```

Start:

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  up -d
```

Status:

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  ps
```

Logs:

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  logs -f
```

Restart:

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  restart
```

Stop:

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  down
```

## Git

```bash
git status

git pull —ff-only origin main

git add .

git commit -m “Deployment update”

git push origin main
```

## Python health check

```bash
python deployment/health-check.py
```

## Nginx validation

```bash
docker compose \
  —env-file deployment/.env \
  -f deployment/docker-compose.yml \
  exec gateway nginx -t
```

## Docker image inspection

```bash
docker image ls

docker image inspect medorbits-web:local
```

—

# 16. DEPLOYMENT OWNERSHIP AND CHANGE CONTROL

Production deployment should be restricted to authorized maintainers.

Every production release must record:

- Release version.
- Git commit SHA.
- Deployment platform.
- Deployment ID.
- Deployment timestamp.
- Responsible operator.
- Database migration version.
- Health-check result.
- Rollback reference, if applicable.

Changes involving the following areas require additional review:

- Authentication.
- Database schema.
- Payment processing.
- Document access.
- Administrative privileges.
- User permissions.
- Personal information handling.
- External service integrations.
- Production infrastructure.

Emergency changes must be documented retrospectively if prior approval is not practical.

—

# 17. IMPLEMENTATION LIMITATIONS AND VERIFICATION

This document describes the intended deployment process.

It does not certify that the repository is currently production-ready.

Before production release, verify all of the following.

## 17.1 Application requirements

1. The root `package.json` contains the expected build scripts.
2. The migration script exists and is executable.
3. The application implements the documented health endpoints.
4. The Node.js application listens on the supplied runtime port.
5. The application binds to `0.0.0.0`.
6. Graceful shutdown is implemented.
7. Database connection pooling is configured correctly.

## 17.2 Docker requirements

1. `deployment/Dockerfile` builds the intended web application.
2. `api/Dockerfile` exists.
3. Both images use compatible Node.js versions.
4. Both images enforce lockfile-based dependency installation.
5. The migration command works.
6. Non-root execution is supported.
7. Writable directories have appropriate permissions.
8. Health checks match implemented routes.

## 17.3 Nginx requirements

1. The gateway configuration loads successfully.
2. The API proxy include path is correct.
3. The web upstream resolves correctly.
4. The API upstream resolves correctly.
5. WebSocket handling is correct where required.
6. Health endpoints match actual application routes.
7. TLS termination is correctly configured.
8. Forwarded headers are trusted only from approved proxies.

## 17.4 Cloud requirements

1. Cloudflare Pages receives a valid static build.
2. The configured output directory exists.
3. Render receives the correct Docker build context.
4. Render environment variables match application configuration.
5. Database SSL settings match the provider requirements.
6. Migration commands complete successfully.
7. Production DNS and HTTPS are configured.

## 17.5 Security requirements

1. Production credentials are not committed.
2. Secrets are not embedded in image layers.
3. Private documents are not publicly accessible.
4. Payment webhooks are signature-verified.
5. Database permissions follow least privilege.
6. Backups are protected.
7. Restore procedures are tested.
8. Logs do not disclose sensitive information.

A deployment must not be marked successful solely because a container starts or a workflow turns green.

Validate application functionality, data integrity, access controls and critical integrations.

—

# 18. OPERATIONAL SUCCESS CRITERIA

A production deployment is considered successful only when all applicable criteria are satisfied.

| Area | Success criterion |
|—|—|
| Build | Application image builds successfully |
| Dependencies | Lockfile installation succeeds |
| Database | Database is reachable and healthy |
| Migration | Required migrations complete successfully |
| API | API health and critical routes pass |
| Frontend | Homepage and critical routes load |
| Gateway | Reverse proxy routes correctly |
| Security | Required security controls are verified |
| Payments | Webhook verification works |
| Documents | Private document access is protected |
| Monitoring | Health and operational monitoring work |
| Recovery | A known-good rollback release is available |

A failed critical criterion blocks production release until resolved or formally accepted through the organization’s risk-approval process.

—

# 19. RELATED OPERATIONAL DOCUMENTS

| File | Responsibility |
|—|—|
| `deployment/README.md` | Deployment directory overview |
| `deployment/Dockerfile` | Production web image |
| `deployment/docker-compose.yml` | Self-hosted orchestration |
| `deployment/entrypoint.sh` | Container initialization |
| `deployment/health-check.py` | HTTP health validation |
| `deployment/nginx-compose.conf` | Nginx gateway |
| `deployment/nginx-api-proxy.conf` | API reverse proxy |
| `deployment/render.yaml` | Render deployment Blueprint |
| `deployment/production.env.example` | Environment configuration template |
| `api/Dockerfile` | Backend and migration image |
| `.dockerignore` | Docker build exclusions |
| `.github/workflows/` | CI/CD automation |
| `scripts/backup-database.py` | Database backup automation |
| `scripts/restore-database.py` | Database recovery automation |
| `scripts/pre-deploy.py` | Pre-deployment validation |
| `scripts/post-deploy.py` | Post-deployment verification |

—

# DOCUMENT END

**MEDORBITS GLOBAL**

Document: Deployment Operations Guide  
Document ID: MO-OPS-DEPLOY-001  
Version: 4.0.0  
Owner: MedOrbits Engineering  
Status: Operational reference  
Review frequency: Before major releases and infrastructure changes
