# MedOrbits Global — Render Deployment Guide

**File:** `infrastructure/deployment/render.md`  
**Version:** 1.0.0  
**Platform:** Render  
**Runtime:** Node.js >=20  
**Backend:** Node.js / Express  
**Database:** MySQL / InnoDB  
**Source Control:** GitHub  
**Domain:** `medorbits.in`  
**Status:** Deployment Configuration Baseline  
**Classification:** Internal

—

## 1. Purpose

This document defines the deployment and hosting standards for running MedOrbits Global on Render.

Render is the documented hosting target for the existing Node.js/Express deployment workflow.

Objectives:

- Configure Render services.
- Connect GitHub repositories.
- Deploy the backend API.
- Deploy the frontend.
- Configure production and staging environments.
- Connect the MySQL database.
- Configure background workers.
- Manage environment variables.
- Configure custom domains.
- Monitor application health.
- Support automated deployments.
- Maintain rollback and recovery procedures.

Actual Render service settings must be verified against the active Render dashboard.

## 2. Deployment Architecture

```text
                    GitHub Repository
                           |
                           v
                     Render Platform
                           |
              +————+————+
              |            |            |
              v            v            v
          Web Service   Frontend      Workers
              |         Service          |
              |            |             |
              v            v             v
          Express API   Static Site   Queue Jobs
              |                          |
              +————+-————+
                           |
                           v
                       MySQL
                           |
              +————+————+
              |                         |
              v                         v
           Backups                  Monitoring
                           |
                           v
                       Cloudflare
                           |
                           v
                     MedOrbits Domain
```

This is the intended logical architecture. Each component must be provisioned and configured independently.

## 3. Render Service Types

Select the appropriate Render service for each workload.

| Service type | MedOrbits use case |
|—|—|
| Web Service | Express backend API |
| Static Site | Built frontend |
| Background Worker | Queue processing |
| Cron Job | Scheduled maintenance |
| Private Service | Internal-only services, if required |
| Key Value | Optional Redis-compatible service, if required |

Do not create separate services for components that are not implemented.

### Recommended service separation

```text
Render Project: MedOrbits Global

Production
├── medorbits-api-production
├── medorbits-web-production
├── medorbits-worker-production
└── medorbits-cron-production

Staging
├── medorbits-api-staging
├── medorbits-web-staging
└── medorbits-worker-staging
```

These are proposed service names, not confirmed existing Render resources.

## 4. Repository Integration

Connect the appropriate GitHub repository to Render.

Repository:

```text
https://github.com/vivekchoubey366-dot/Ghar
```

Use this repository only for the Ghar project. Verify the actual MedOrbits repository URL before connecting the MedOrbits deployment.

### Integration requirements

- Connect the correct repository.
- Select the intended branch.
- Configure the service root directory.
- Configure build commands.
- Configure start commands.
- Configure environment variables.
- Configure health-check paths.
- Restrict production deployment permissions.

Do not assume the Ghar repository contains the MedOrbits application.

## 5. Node.js Runtime

The project requires Node.js 20 or later.

Example `package.json` configuration:

```json
{
  “engines”: {
    “node”: “>=20.0.0”
  }
}
```

Verify the actual deployed version:

```bash
node —version
npm —version
```

Prefer a supported Node.js LTS release and test compatibility with the project’s dependencies.

The runtime selected by Render must match the application’s tested configuration.

## 6. Backend Web Service

### Recommended configuration

| Setting | Value |
|—|—|
| Service type | Web Service |
| Runtime | Node.js |
| Environment | Production |
| Build command | `npm ci` |
| Start command | `npm start` |
| Health path | `/health/ready` |
| Auto deploy | Controlled |
| Root directory | Verified application root |

These settings are examples. Use the actual package scripts and repository structure.

### Backend requirements

The Express application must:

- Start successfully.
- Bind to the platform-provided port.
- Listen on the appropriate network interface.
- Initialize required services.
- Validate configuration.
- Handle process termination gracefully.
- Expose health endpoints.
- Log startup and runtime failures.

Example Express listener:

```javascript
const PORT = Number(process.env.PORT || 3000);

app.listen(PORT, “0.0.0.0”, () => {
  console.log(`MedOrbits API listening on port ${PORT}`);
});
```

Use this only if the existing server architecture does not already provide a listener.

Do not create a second Express listener in an application that already has one.

## 7. Frontend Deployment

If the frontend is a separate application, deploy it as a Render Static Site.

### Example configuration

| Setting | Example |
|—|—|
| Service type | Static Site |
| Runtime | Frontend build tool |
| Build command | `npm ci && npm run build` |
| Publish directory | `dist` |
| Domain | `medorbits.in` |

The build command and publish directory must match the actual frontend project.

For example, Vite commonly produces `dist`, but verify the configured output directory.

### Frontend validation

- Production API URL configured.
- No backend secrets in build variables.
- SPA fallback configured.
- HTTPS enabled.
- CORS verified.
- Assets load correctly.
- Browser console free of critical errors.
- Authentication redirects verified.

## 8. Root Directory Configuration

For a repository with multiple application directories, configure each Render service’s root directory correctly.

Example:

```text
/apps/web
```

For a backend located at the repository root, use the root directory expected by its package manifest.

For a monorepo, verify:

- Workspace installation behavior.
- Root lockfile location.
- Build command working directory.
- Package manager configuration.
- Relative imports and build output.

Do not configure `/apps/web` for the backend service unless the backend actually resides there.

## 9. Build and Start Commands

Typical backend commands:

```bash
npm ci
npm start
```

Typical Vite frontend commands:

```bash
npm ci
npm run build
```

Use the actual scripts defined in each package manifest.

For example:

```json
{
  “scripts”: {
    “start”: “node server.js”
  }
}
```

The example assumes that `server.js` is the real application entry point.

Do not invent build scripts or start commands without checking the repository.

## 10. Environment Variables

Configure environment variables through the Render service dashboard.

### Backend variables

Illustrative configuration:

```text
NODE_ENV=production
APP_ENV=production
PORT=<platform-assigned-port>

DATABASE_URL=<production-database-url>

SESSION_SECRET=<strong-random-secret>
JWT_SECRET=<strong-random-secret>

AI_API_KEY=<protected-ai-provider-key>
AI_API_URL=<configured-provider-endpoint>
AI_MODEL=<configured-model>

PAYMENT_SECRET_KEY=<payment-provider-secret>
```

Use only variables required by the application.

### Staging variables

```text
NODE_ENV=production
APP_ENV=staging
DATABASE_URL=<staging-database-url>
SESSION_SECRET=<staging-secret>
JWT_SECRET=<staging-secret>
```

`NODE_ENV=production` may be appropriate for a staging deployment when using production-mode application behavior, but `APP_ENV=staging` must remain distinct.

### Security requirements

- Never commit `.env` files.
- Never expose server secrets to frontend code.
- Do not print credentials in deployment logs.
- Use separate credentials for staging and production.
- Rotate exposed credentials.
- Restrict environment-variable access.
- Validate required variables during application startup.

## 11. MySQL Database Connectivity

Render does not automatically provide an existing MySQL database merely because an application is deployed.

The database must be provisioned separately through an approved MySQL hosting provider.

Configure:

- Database hostname.
- Database port.
- Database name.
- Username.
- Password.
- TLS settings where supported.
- Network access restrictions.

Example connection variable:

```text
DATABASE_URL=<secure-mysql-connection-string>
```

The actual connection format must match the database driver used by MedOrbits.

### Database requirements

- Restrict network access.
- Use encrypted connections where supported.
- Use connection pooling.
- Set connection timeouts.
- Reserve connection capacity.
- Avoid exposing MySQL publicly without controls.
- Verify the production database independently.

### Database compatibility

The existing backup and maintenance documentation assumes MySQL/InnoDB.

Do not substitute PostgreSQL configuration without a deliberate database migration and application compatibility review.

## 12. Background Workers

If MedOrbits background processing is implemented, use dedicated Render Background Worker services.

Potential workloads:

- Admissions processing.
- Notification delivery.
- Document processing.
- Payment reconciliation.
- Recruitment processing.
- Analytics.
- External integrations.

### Worker requirements

- Independent startup command.
- Environment-specific configuration.
- Controlled concurrency.
- Database connection limits.
- Queue connection configuration.
- Retry policy.
- Dead-letter handling.
- Graceful shutdown.
- Monitoring and logging.

Do not run an unlimited number of workers.

Worker concurrency must remain within the MySQL connection budget.

## 13. Scheduled Jobs

Render Cron Jobs may be used for appropriate scheduled tasks.

Examples:

- Periodic data synchronization.
- Retention checks.
- Scheduled reporting.
- Backup verification.
- Non-critical maintenance.

Before configuring a cron job:

- Confirm it is safe to run repeatedly.
- Implement overlap prevention.
- Use idempotent operations.
- Set appropriate timeouts.
- Record execution results.
- Avoid destructive operations without approval.

Do not create duplicate schedules when an existing scheduler already handles the same task.

## 14. Custom Domain Configuration

Expected domain structure:

```text
medorbits.in
www.medorbits.in
api.medorbits.in
staging.medorbits.in
staging-api.medorbits.in
```

### Domain setup procedure

1. Add the custom domain to the appropriate Render service.
2. Obtain the DNS target provided by Render.
3. Configure the corresponding DNS record in Cloudflare.
4. Verify DNS propagation.
5. Verify TLS certificate issuance.
6. Confirm HTTPS connectivity.
7. Test origin routing.
8. Verify API CORS configuration.

Do not guess Render DNS targets or IP addresses.

### Cloudflare requirements

- Use the DNS values provided by Render.
- Verify proxy compatibility.
- Configure SSL/TLS appropriately.
- Avoid redirect loops.
- Confirm origin certificate validity.
- Review cache behavior for API routes.

The exact proxy configuration depends on the Render service and Cloudflare setup.

## 15. Health Checks

Configure the Render service to use an implemented health endpoint.

Recommended:

```text
/health/ready
```

Other endpoints:

```text
/health
/health/live
/health/dependencies
```

The readiness endpoint should check required dependencies without performing expensive operations.

Requirements:

- Return a successful status when ready.
- Return an appropriate failure status when not ready.
- Use short dependency timeouts.
- Avoid exposing secrets.
- Avoid expensive database queries.
- Avoid making liveness dependent on temporary downstream failures.

Do not configure a health path that does not exist.

Reference:

`../monitoring/health-checks.md`

## 16. Deployment Strategy

### Development

- Feature branches.
- Automated tests.
- Local validation.
- Development configuration.

### Staging

- Reviewed commit.
- Isolated database.
- Sandbox integrations.
- Functional tests.
- Deployment validation.

### Production

- Approved release.
- Protected branch.
- Verified backup.
- Migration review.
- Controlled deployment.
- Post-deployment smoke tests.

Related documentation:

```text
staging.md
production.md
```

## 17. GitHub Auto Deploy

Render can integrate deployments with GitHub.

Recommended controls:

- Use protected production branches.
- Require reviewed pull requests.
- Run CI checks before merging.
- Restrict production deployment permissions.
- Record deployed commit SHAs.
- Disable automatic production deployment if manual release approval is required.

### Suggested release flow

```text
Feature Branch
      |
      v
Pull Request
      |
      v
CI Validation
      |
      v
Merge
      |
      v
Staging Deployment
      |
      v
Staging Tests
      |
      v
Release Approval
      |
      v
Production Deployment
      |
      v
Post-Deployment Checks
```

The actual Render auto-deploy settings must reflect this release policy.

## 18. Deployment Verification

After deployment, validate the following.

### Backend

- [ ] Build succeeded.
- [ ] Service started.
- [ ] Correct Node.js runtime.
- [ ] No critical startup errors.
- [ ] Health endpoint responds.
- [ ] API routes are mounted.

### Database

- [ ] MySQL connectivity succeeds.
- [ ] Connection pool works.
- [ ] Required migrations completed.
- [ ] No connection exhaustion.
- [ ] Critical queries succeed.

### Frontend

- [ ] Website loads.
- [ ] Assets load.
- [ ] API requests succeed.
- [ ] Authentication works.
- [ ] SPA routes work.
- [ ] Mobile layout verified.

### Workers

- [ ] Worker process started.
- [ ] Queue connection works.
- [ ] Jobs are processed.
- [ ] Retry behavior works.
- [ ] No unexpected duplicate jobs.

### Infrastructure

- [ ] Custom domain resolves.
- [ ] HTTPS works.
- [ ] Cloudflare routing verified.
- [ ] Monitoring receives data.
- [ ] Backup status verified.

## 19. Logs and Monitoring

Review Render logs for:

- Build errors.
- Startup errors.
- Application exceptions.
- Database failures.
- Memory pressure.
- Worker failures.
- Unexpected restarts.
- External integration failures.

Monitor:

- HTTP error rates.
- Request latency.
- CPU utilization.
- Memory utilization.
- Database connections.
- Queue backlog.
- Deployment status.

Do not rely exclusively on hosting logs for long-term observability.

Integrate application metrics and alerts with the monitoring architecture.

Reference:

```text
../monitoring/README.md
../monitoring/alerting.md
../monitoring/health-checks.md
```

## 20. Render Resource and Cost Management

Select service resources based on measured workloads.

Review:

- CPU requirements.
- Memory requirements.
- Instance count.
- Build frequency.
- Background worker usage.
- Persistent storage needs.
- Network traffic.
- Database hosting costs.

Avoid assuming that one Render service can safely handle all application workloads.

Use separate services when independent scaling or failure isolation is necessary.

Current Render plan limits, pricing, and service capabilities should be verified in the Render dashboard before deployment decisions.

## 21. Persistent Storage

Do not assume the local filesystem of a Render service is persistent.

For persistent data:

- Use a dedicated database.
- Use object storage for documents.
- Use approved persistent disks where appropriate.
- Store backups in a separate protected destination.
- Avoid storing user uploads only in temporary application directories.

The application must not depend on temporary local files surviving restarts or redeployments.

## 22. Graceful Shutdown

Application services must handle termination signals safely.

Recommended behavior:

1. Stop accepting new requests.
2. Mark the service as not ready.
3. Complete or safely terminate active operations.
4. Stop background job acquisition.
5. Release database connections.
6. Close external connections.
7. Exit within the platform’s shutdown grace period.

Do not abruptly terminate financial transactions or document processing without recording their state.

## 23. Rollback Procedure

Rollback should be initiated when a release causes significant service degradation.

### Procedure

1. Identify the affected release.
2. Stop further rollout.
3. Locate the previous healthy deployment.
4. Use the supported Render rollback or redeployment workflow.
5. Restore compatible application configuration.
6. Verify application health.
7. Test critical workflows.
8. Review logs and metrics.
9. Record the incident.

### Database considerations

Application rollback does not automatically reverse database migrations.

Before restoring or reversing database changes:

- Verify migration compatibility.
- Confirm backup integrity.
- Assess data loss risk.
- Follow the approved database recovery runbook.

## 24. Common Deployment Failures

| Failure | Possible cause | Recommended action |
|—|—|—|
| Build failure | Dependency or script issue | Review build logs |
| Application exits | Startup error | Inspect runtime logs |
| Missing environment variable | Incorrect configuration | Verify service variables |
| Database connection refused | Network or credential issue | Verify MySQL connectivity |
| Route callback undefined | Backend registration issue | Review routes and controllers |
| Worker exits | Invalid worker configuration | Review worker startup |
| Health check fails | Wrong path or dependency | Verify readiness endpoint |
| Domain unavailable | DNS or TLS issue | Review Cloudflare and Render |
| High memory use | Resource or application issue | Profile workload |
| Deployment loop | Repeated failed startup | Stop rollout and investigate |

Never repeatedly redeploy without identifying the underlying problem.

## 25. Security Requirements

- Restrict Render dashboard access.
- Protect GitHub deployment integration.
- Store secrets securely.
- Use separate staging and production credentials.
- Restrict database network access.
- Keep dependencies updated.
- Monitor application logs.
- Avoid exposing administrative services.
- Apply appropriate rate limits.
- Maintain deployment audit records.

## 26. Operational Deployment Record

```text
MEDORBITS GLOBAL
RENDER DEPLOYMENT RECORD

Environment:
Service name:
Render service ID:
Repository:
Branch:
Commit SHA:

Deployment version:
Node.js version:
Build command:
Start command:

Deployment operator:
Deployment timestamp:

Build result:
Startup result:
Health-check result:
Database connectivity:
Frontend result:
Worker result:

Custom domain:
TLS status:
Monitoring status:

Issues:
Rollback required:
Rollback result:

Follow-up actions:
```

Never include credentials, tokens, or private connection strings.

## 27. Production Readiness Checklist

### Render configuration

- [ ] Correct repository connected.
- [ ] Correct branch selected.
- [ ] Root directory verified.
- [ ] Build command verified.
- [ ] Start command verified.
- [ ] Node.js version verified.
- [ ] Health-check path implemented.

### Application

- [ ] Express server starts.
- [ ] API routes registered.
- [ ] Frontend build succeeds.
- [ ] Environment validation enabled.
- [ ] Graceful shutdown supported.

### Database

- [ ] MySQL provisioned separately.
- [ ] Database credentials secured.
- [ ] TLS reviewed.
- [ ] Connection pooling configured.
- [ ] Migrations validated.
- [ ] Backups verified.

### Domains and security

- [ ] Custom domain verified.
- [ ] Cloudflare DNS configured.
- [ ] HTTPS working.
- [ ] CORS verified.
- [ ] Secrets protected.
- [ ] Access permissions reviewed.

### Operations

- [ ] Workers configured, if required.
- [ ] Monitoring enabled.
- [ ] Alerting tested.
- [ ] Deployment rollback reviewed.
- [ ] Release record maintained.

## 28. Related Documentation

| Document | Purpose |
|—|—|
| `README.md` | Deployment infrastructure overview |
| `staging.md` | Staging deployment |
| `production.md` | Production deployment |
| `../cloudflare/README.md` | Cloudflare infrastructure |
| `../database/README.md` | Database infrastructure |
| `../database/capacity-planning.md` | Database capacity |
| `../backup/README.md` | Backup and recovery |
| `../monitoring/README.md` | Monitoring |
| `../monitoring/health-checks.md` | Health checks |
| `../monitoring/alerting.md` | Alerting |
| `../queues/README.md` | Queue architecture |

## 29. Implementation Status

This document defines the Render deployment baseline.

It does not confirm that:

- All listed Render services exist.
- The MedOrbits repository is connected.
- The production domain is configured.
- MySQL is hosted on Render.
- Background workers are deployed.
- Cron jobs are configured.
- Automatic deployment is enabled.
- Monitoring integrations are active.
- Rollback has been tested.

Update this section only after verifying the actual Render dashboard and repository configuration.

## 30. Recommended Implementation Order

1. Verify the correct MedOrbits GitHub repository.
2. Confirm backend and frontend project roots.
3. Configure the Express Web Service.
4. Provision and connect MySQL.
5. Configure staging and production environments.
6. Configure custom domains through Cloudflare.
7. Implement health checks.
8. Deploy frontend separately if required.
9. Configure background workers.
10. Integrate monitoring and alerts.
11. Test rollback and recovery.

—

**Maintainer:** MedOrbits Global Engineering  
**Hosting Platform:** Render  
**Runtime:** Node.js >=20  
**Backend:** Express  
**Database:** MySQL / InnoDB  
**Source Control:** GitHub  
**Review Frequency:** Before major releases and monthly
