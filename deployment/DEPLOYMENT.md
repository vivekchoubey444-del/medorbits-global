# MEDORBITS GLOBAL
# Deployment and Operations Guide

**Document:** `deployment/DEPLOYMENT.md`  
**Version:** 1.0.0  
**Project:** MedOrbits Global  
**Deployment Platform:** Render  
**Container Runtime:** Docker  
**Minimum Node.js Version:** 22  
**Classification:** Internal Operational Documentation  
**Status:** Initial deployment guide

—

## 1. Purpose

This document defines the deployment and operational procedures for MedOrbits Global.

It covers:

- Local Docker preparation.
- Production container builds.
- Render deployment.
- Environment configuration.
- Database connectivity.
- Document storage.
- Health monitoring.
- Release management.
- Rollback and recovery.
- Deployment security.
- Troubleshooting.

The procedures describe the intended deployment architecture. Successful deployment, integration, and production readiness must be confirmed through actual execution and verification.

—

## 2. Deployment Architecture

MedOrbits Global uses a Docker-based deployment approach.

### 2.1 Architecture overview

```mermaid
flowchart TD
    A[Users and Browsers] —> B[Render Web Service]
    B —> C[Docker Container]
    C —> D[Node.js Application]
    D —> E[Express API]
    D —> F[Frontend Assets]
    E —> G[Database]
    E —> H[Private Document Storage]
    E —> I[External Integrations]
    C —> J[Health Monitoring]
    K[GitHub Repository] —> L[Render Build Pipeline]
    L —> C
    M[Release Registry] —> N[Deployment Verification]
    N —> J
```

### 2.2 Deployment components

| Component | Responsibility |
|—|—|
| GitHub | Source-code management |
| Docker | Application packaging |
| Render | Application hosting and deployment |
| Node.js | Application runtime |
| Express | Backend API |
| Database | Persistent application data |
| Document storage | Private user and admission documents |
| Health monitoring | Service availability and readiness |
| CI/CD | Build, validation, and deployment automation |

Actual infrastructure providers and integrations must be confirmed before production deployment.

—

## 3. Deployment Directory

Expected deployment-related structure:

```text
deployment/
├── Dockerfile
├── .env.example
├── .env.sample
├── .gitignore
├── render.yaml
├── DEPLOYMENT.md
├── entrypoint.sh
└── status/
    ├── README.md
    ├── deployment-status.json
    ├── health-report.json
    ├── incident-log.json
    ├── release-history.json
    └── rollback-history.json
```

### File responsibilities

| File | Purpose |
|—|—|
| `Dockerfile` | Builds the production application image. |
| `.env.example` | Documents deployment environment variables. |
| `.env.sample` | Provides illustrative local configuration. |
| `.gitignore` | Excludes deployment secrets and temporary artifacts. |
| `render.yaml` | Defines Render deployment configuration. |
| `entrypoint.sh` | Starts the application inside the container. |
| `status/README.md` | Documents deployment status registries. |
| `deployment-status.json` | Current deployment information. |
| `health-report.json` | Application and infrastructure health results. |
| `incident-log.json` | Incident records. |
| `release-history.json` | Release and deployment history. |
| `rollback-history.json` | Rollback and recovery history. |

—

## 4. Prerequisites

Before deployment, verify the following:

### Required software

- Git.
- Docker Engine or Docker Desktop.
- Node.js 22 or later.
- npm compatible with the committed lockfile.
- GitHub repository access.
- Render account.
- Database provider access.
- Appropriate environment secrets.

### Repository requirements

The repository root must contain:

```text
package.json
package-lock.json
server.js
deployment/
```

The Docker build also requires:

```text
deployment/Dockerfile
deployment/entrypoint.sh
```

The application must start successfully without relying on development-only dependencies.

—

## 5. Environment Configuration

### 5.1 Configuration files

Use the following files as references:

```text
deployment/.env.example
deployment/.env.sample
```

Neither file should contain actual production credentials.

### 5.2 Important environment variables

| Variable | Purpose |
|—|—|
| `NODE_ENV` | Application environment |
| `APP_ENV` | Deployment environment |
| `APP_VERSION` | Application version |
| `PORT` | Application listening port |
| `HOST` | Network bind address |
| `DATABASE_URL` | Database connection string |
| `SESSION_SECRET` | Session signing secret |
| `JWT_SECRET` | JWT signing secret, if used |
| `ENCRYPTION_KEY` | Application encryption key, if used |
| `HEALTHCHECK_PATH` | Container health endpoint |
| `LOG_LEVEL` | Application logging level |
| `STORAGE_PROVIDER` | Document storage provider |

### 5.3 Secret management

Production secrets must be configured using Render environment settings or an approved secret manager.

Never commit:

- Database passwords.
- Session secrets.
- JWT signing secrets.
- API keys.
- Cloud storage credentials.
- Private certificates.
- Payment gateway secrets.

Do not expose backend secrets through frontend variables prefixed with `VITE_`.

—

## 6. Docker Build

### 6.1 Build the image

Run from the repository root:

```bash
docker build \
  -f deployment/Dockerfile \
  -t medorbits:latest \
  .
```

The final `.` is important because the Dockerfile expects the repository root as its build context.

### 6.2 Build with a release version

```bash
docker build \
  -f deployment/Dockerfile \
  —build-arg APP_VERSION=1.0.0 \
  —build-arg NODE_VERSION_MIN=22 \
  -t medorbits:1.0.0 \
  .
```

### 6.3 Inspect the image

```bash
docker image inspect medorbits:latest
```

### 6.4 Verify the runtime

```bash
docker run —rm \
  —entrypoint node \
  medorbits:latest \
  —version
```

### 6.5 Verify the application entrypoint

```bash
docker run —rm \
  —entrypoint node \
  medorbits:latest \
  —check /app/server.js
```

—

## 7. Local Container Execution

### 7.1 Run the container

```bash
docker run -d \
  —name medorbits-api \
  -p 3000:3000 \
  -e NODE_ENV=production \
  -e HOST=0.0.0.0 \
  -e PORT=3000 \
  medorbits:latest
```

Add required application secrets through a protected local environment file or a secure secret-management mechanism.

### 7.2 Inspect container status

```bash
docker ps
```

### 7.3 View logs

```bash
docker logs medorbits-api
```

### 7.4 Inspect health

```bash
docker inspect \
  —format=‘{{json .State.Health}}’ \
  medorbits-api
```

### 7.5 Stop the container

```bash
docker stop medorbits-api
```

### 7.6 Remove the container

```bash
docker rm medorbits-api
```

—

## 8. Application Runtime Requirements

The Node.js application must:

1. Listen on `process.env.PORT`.
2. Bind to `0.0.0.0` inside Docker.
3. Handle the `SIGTERM` signal.
4. Close database connections gracefully.
5. Stop accepting new requests during shutdown.
6. Avoid writing important persistent data to temporary container storage.
7. Return appropriate HTTP status codes.
8. Avoid exposing internal errors to public clients.

Example Express listener:

```javascript
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || ‘0.0.0.0’;

const server = app.listen(PORT, HOST, () => {
  console.log(`MedOrbits listening on ${HOST}:${PORT}`);
});
```

This is an illustrative listener. Integrate it into the existing application bootstrap rather than creating a second server.

### Graceful shutdown

The application should implement a controlled shutdown procedure for `SIGTERM` and `SIGINT`.

Shutdown should:

- Stop accepting new requests.
- Allow in-flight requests to finish within a configured timeout.
- Close database pools.
- Close queue connections.
- Flush logs.
- Exit cleanly.

Do not add duplicate signal handlers if the application already has a shutdown manager.

—

## 9. Render Deployment

### 9.1 Blueprint configuration

The deployment blueprint is:

```text
deployment/render.yaml
```

The configuration currently describes a Docker-based web service.

Expected settings:

| Setting | Value |
|—|—|
| Service name | `medorbits-api` |
| Runtime | Docker |
| Dockerfile | `./deployment/Dockerfile` |
| Docker context | Repository root |
| Health endpoint | `/api/health` |
| Auto deploy | Disabled |

### 9.2 Deployment procedure

1. Push the verified application source to GitHub.
2. Open the Render Dashboard.
3. Create a Blueprint deployment.
4. Connect the correct MedOrbits repository.
5. Select the appropriate branch.
6. Confirm the Blueprint file path.
7. Review the Docker build configuration.
8. Configure production environment variables.
9. Configure the database connection.
10. Select an appropriate service plan and region.
11. Review deployment settings.
12. Start deployment.
13. Inspect build logs.
14. Inspect runtime logs.
15. Verify the health endpoint.

### 9.3 Render port requirements

Render provides the `PORT` environment variable.

The application must use:

```javascript
const port = process.env.PORT || 3000;
```

The server must bind to:

```text
0.0.0.0
```

Do not hardcode the port if the deployment platform supplies one.

### 9.4 Auto-deployment

Automatic deployment is currently disabled in the supplied Blueprint.

This allows manual deployment approval and verification.

Enable automatic deployment only after CI checks, branch protection, secret management, and deployment verification have been configured.

—

## 10. Health Monitoring

The documented application health endpoint is:

```text
GET /api/health
```

### Health check categories

| Check | Purpose |
|—|—|
| Liveness | Application process is running. |
| Readiness | Application can serve requests. |
| Database | Database connectivity. |
| Storage | Document storage availability. |
| API | API response availability. |
| Integrations | External dependency availability. |

### Local health test

```bash
curl -i http://localhost:3000/api/health
```

### Render health test

```bash
curl -i https://YOUR-RENDER-SERVICE-URL/api/health
```

Replace the placeholder with the actual Render service URL.

A successful HTTP response does not automatically prove that every dependency is healthy.

### Health report

Maintain results in:

```text
deployment/status/health-report.json
```

Never mark checks as passed without executing them.

—

## 11. Database Deployment

The database engine must be confirmed against the actual project configuration.

Supported deployment choices should be documented only after the provider and database engine have been selected.

### Database requirements

- Secure connection strings.
- TLS where supported and required.
- Least-privilege application credentials.
- Automated backup policy.
- Migration tracking.
- Migration failure handling.
- Connection pooling.
- Data integrity verification.

### Migration procedure

1. Review pending migrations.
2. Verify database backups.
3. Review backward compatibility.
4. Obtain approval for production schema changes.
5. Execute migrations through the approved migration workflow.
6. Verify migration results.
7. Run application health checks.

Do not enable automatic destructive migrations in production.

Application rollback must not automatically reverse database migrations.

—

## 12. Document Storage

MedOrbits may handle documents such as:

- Academic certificates.
- Identity documents.
- Admission application files.
- Counselling documents.
- Student records.
- Verification documents.

Production documents must be stored using an approved private storage provider.

### Security requirements

- Private storage by default.
- Authorization before downloads.
- Server-side file validation.
- File size restrictions.
- MIME-type verification.
- Malware scanning where available.
- Encryption at rest and in transit.
- Access logging.
- Retention and deletion policies.

Do not depend on the container’s writable filesystem for permanent document storage unless a suitable persistent storage service is configured and verified.

—

## 13. Release Management

Release records belong in:

```text
deployment/status/release-history.json
```

### Release versioning

Use Semantic Versioning where appropriate:

```text
MAJOR.MINOR.PATCH
```

Example:

```text
1.0.0
1.1.0
1.1.1
```

### Recommended release workflow

```mermaid
flowchart TD
    A[Source Change] —> B[Code Review]
    B —> C[Automated Tests]
    C —> D[Security Checks]
    D —> E[Docker Build]
    E —> F[Staging Deployment]
    F —> G[Health Verification]
    G —> H[Production Approval]
    H —> I[Production Deployment]
    I —> J[Post-Deployment Verification]
    J —> K[Release Recorded]
```

### Release requirements

Every production release should include:

- Release ID.
- Version.
- Git commit.
- Build reference.
- Deployment reference.
- Approval information.
- Test results.
- Health verification.
- Rollback plan.

Retain failed deployment records for investigation.

—

## 14. Rollback and Recovery

Rollback records belong in:

```text
deployment/status/rollback-history.json
```

### Rollback triggers

- Failed deployment.
- Critical application errors.
- Health-check failure.
- Serious performance degradation.
- Security vulnerability.
- Data integrity issue.
- Unrecoverable configuration error.

### Rollback workflow

```mermaid
flowchart TD
    A[Deployment Problem] —> B[Incident Assessment]
    B —> C[Rollback Decision]
    C —> D[Approval]
    D —> E[Verify Target Release]
    E —> F[Execute Rollback]
    F —> G[Health Verification]
    G —> H{Healthy?}
    H —>|Yes| I[Record Successful Rollback]
    H —>|No| J[Recovery Escalation]
    J —> K[Incident Investigation]
```

### Rollback safety

Before rollback:

1. Identify the failed release.
2. Identify the last known good release.
3. Verify artifact availability.
4. Assess database compatibility.
5. Review backup availability.
6. Obtain required authorization.
7. Execute the approved rollback.
8. Verify application health.
9. Record the result.

### Database recovery

Database restoration is a separate operation.

Before restoring a backup:

- Identify the correct restore point.
- Assess possible data loss.
- Obtain explicit authorization.
- Verify backup integrity.
- Plan data reconciliation.
- Perform post-restoration checks.

—

## 15. Security Requirements

### Container security

- Run as a non-root user.
- Use trusted base images.
- Keep Node.js updated.
- Scan dependencies and images.
- Minimize installed packages.
- Avoid privileged container execution.
- Avoid embedding secrets in image layers.
- Restrict writable directories.
- Use appropriate container resource limits.

### Application security

- Enforce HTTPS in production.
- Use secure cookie settings.
- Validate and sanitize input.
- Apply rate limiting.
- Protect authenticated routes.
- Enforce role-based authorization.
- Restrict file uploads.
- Avoid exposing stack traces.
- Redact sensitive logs.

### Secret management

Never commit:

```text
.env
.env.production
.env.staging
database credentials
JWT signing secrets
session secrets
API keys
private keys
storage credentials
```

Use Render environment settings or a dedicated secret manager.

—

## 16. Logging and Monitoring

Recommended operational logs:

- Application startup and shutdown.
- API errors.
- Deployment failures.
- Database connectivity errors.
- Migration outcomes.
- Authentication and authorization events.
- Storage failures.
- Background job failures.
- Security events.

### Logging rules

- Use structured logs.
- Include request IDs where appropriate.
- Use UTC timestamps.
- Redact credentials and personal data.
- Restrict access to production logs.
- Apply appropriate log retention.

Never log passwords, access tokens, private keys, or complete sensitive documents.

—

## 17. Backup and Disaster Recovery

Follow:

```text
docs/security/backup-recovery.md
```

Backup coverage should include:

- Application database.
- Private documents.
- Essential configuration.
- Operational records.
- Infrastructure configuration.

### Recovery verification

Backups must be tested through restoration exercises.

A successful backup job does not prove that the data can be restored.

Record recovery evidence, verification results, and recovery timestamps.

—

## 18. Deployment Status Records

Maintain operational records in:

```text
deployment/status/
```

| File | Responsibility |
|—|—|
| `deployment-status.json` | Current deployment state. |
| `health-report.json` | Health-check results. |
| `incident-log.json` | Incident register. |
| `release-history.json` | Release history. |
| `rollback-history.json` | Rollback history. |

These files are registries, not monitoring engines.

Their contents should be updated by trusted deployment or monitoring services and protected against unauthorized changes.

—

## 19. Troubleshooting

### Docker build fails

Check:

```bash
docker version
docker build -f deployment/Dockerfile -t medorbits:debug .
```

Verify:

- Dockerfile syntax.
- Build context.
- Package manifest.
- Lockfile consistency.
- Entrypoint availability.
- Node.js runtime requirements.

### Container exits immediately

Check:

```bash
docker ps -a
docker logs medorbits-api
```

Verify the entrypoint script, startup command, runtime dependencies, and required environment variables.

### Health check fails

Check:

```bash
curl -i http://localhost:3000/api/health
```

Verify:

- Correct endpoint.
- Correct application port.
- Host binding.
- Application startup.
- Health-check response status.

### Database connection fails

Check:

- Connection string.
- Database availability.
- TLS configuration.
- Credentials.
- Network access.
- Connection pool configuration.

Never print the complete database URL in diagnostic logs.

### Render deployment fails

Review:

- Render build logs.
- Docker build output.
- Runtime logs.
- Environment variables.
- Health-check endpoint.
- Port configuration.
- Database connectivity.

### Rollback fails

- Stop repeated uncontrolled rollback attempts.
- Preserve logs and execution evidence.
- Assess application and database state separately.
- Escalate to the technical owner.
- Follow the incident response procedure.

—

## 20. Operational Checklists

### Pre-deployment checklist

- [ ] Source code reviewed.
- [ ] Branch and commit verified.
- [ ] Dependencies installed from lockfile.
- [ ] Tests passed.
- [ ] Security checks completed.
- [ ] Docker build completed.
- [ ] Required secrets configured.
- [ ] Database connection verified.
- [ ] Backup availability verified.
- [ ] Health endpoint verified.
- [ ] Deployment approval obtained.
- [ ] Rollback plan reviewed.

### Post-deployment checklist

- [ ] Container running.
- [ ] Application responds successfully.
- [ ] Health endpoint passes.
- [ ] Database connectivity verified.
- [ ] Authentication tested.
- [ ] Critical API workflows tested.
- [ ] Document storage tested.
- [ ] Logs reviewed.
- [ ] No critical incidents detected.
- [ ] Release history updated.

### Rollback checklist

- [ ] Incident recorded.
- [ ] Source and target releases identified.
- [ ] Target artifact verified.
- [ ] Database compatibility assessed.
- [ ] Backup availability checked.
- [ ] Approval obtained.
- [ ] Rollback executed.
- [ ] Application health verified.
- [ ] Data integrity checked.
- [ ] Rollback history updated.

—

## 21. Deployment Ownership

Recommended responsibilities:

| Role | Responsibility |
|—|—|
| Release Manager | Release approval and coordination. |
| DevOps Engineer | Build and deployment execution. |
| Backend Engineer | Application runtime and API. |
| Database Administrator | Database changes and recovery. |
| Security Team | Security assessment and incident response. |
| Operations Team | Monitoring and incident coordination. |

Actual personnel and escalation contacts must be assigned separately.

—

## 22. Production Readiness

The deployment must not be considered production-ready solely because the Docker image builds successfully.

Production readiness requires evidence of:

1. Successful container startup.
2. Correct health-check behavior.
3. Verified database connectivity.
4. Private and persistent document storage.
5. Secure environment configuration.
6. Tested deployment pipeline.
7. Tested backup and restoration.
8. Verified rollback procedures.
9. Operational monitoring.
10. Incident response readiness.

—

## 23. Related Documentation

| Document | Purpose |
|—|—|
| `deployment/status/README.md` | Status registry documentation. |
| `docs/architecture/overview.md` | System architecture. |
| `docs/architecture/data-flow.md` | Data flow documentation. |
| `docs/api/README.md` | API documentation standards. |
| `docs/security/README.md` | Security documentation index. |
| `docs/security/backup-recovery.md` | Backup and recovery policy. |
| `docs/security/incident-response.md` | Incident response procedures. |
| `docs/security/troubleshooting.md` | Troubleshooting reference. |
| `docs/database/README.md` | Database documentation. |

—

## 24. Definition of Done

Deployment documentation and infrastructure are considered operational when:

- [ ] Docker image builds successfully.
- [ ] Entrypoint starts the application correctly.
- [ ] Non-root runtime is verified.
- [ ] Render service configuration is validated.
- [ ] Application port and health endpoint work.
- [ ] Production secrets are configured securely.
- [ ] Database connectivity is verified.
- [ ] Document storage is persistent and private.
- [ ] Release records are generated correctly.
- [ ] Incident management is operational.
- [ ] Rollback has been tested.
- [ ] Backup restoration has been tested.
- [ ] Monitoring and alerting are functional.
- [ ] Production access is restricted and audited.

—

**Document Owner:** MedOrbits Global — Platform Engineering  
**Review Frequency:** Quarterly and after significant infrastructure changes  
**Classification:** Internal Operational Documentation  
**Status:** Initial deployment guide
