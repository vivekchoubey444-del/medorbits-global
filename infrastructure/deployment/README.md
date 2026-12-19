# MedOrbits Global — Deployment Infrastructure

**File:** `infrastructure/deployment/README.md`  
**Version:** 1.0.0  
**Runtime:** Node.js >=20  
**Backend:** Node.js / Express  
**Frontend:** Vite / Static Site (if applicable)  
**Database:** MySQL / InnoDB  
**Hosting Platform:** Render  
**Source Control:** GitHub  
**Domain:** `medorbits.in`  
**Status:** Deployment Documentation Baseline  
**Classification:** Internal

—

## 1. Overview

The MedOrbits Global deployment infrastructure defines the standards, procedures, and operational controls for deploying and maintaining the platform across development, staging, and production environments.

This directory documents:

- Application deployment.
- Render hosting configuration.
- Production releases.
- Staging deployments.
- Rollback and recovery.
- Environment variables.
- Backend and frontend deployment.
- Background workers.
- Database connectivity.
- Custom domains and Cloudflare.
- Health checks.
- Deployment verification.
- Release management.
- Operational security.

The objective is to provide a consistent, secure, recoverable, and maintainable deployment process.

## 2. Directory Structure

```text
infrastructure/
└── deployment/
    ├── README.md
    ├── render.md
    ├── staging.md
    ├── production.md
    └── rollback.md
```

### File responsibilities

| File | Responsibility |
|—|—|
| `README.md` | Deployment overview and documentation index |
| `render.md` | Render hosting and service configuration |
| `staging.md` | Staging deployment and validation |
| `production.md` | Production release and deployment |
| `rollback.md` | Rollback and recovery procedures |

These are the documented files in this deployment baseline. Additional automation or configuration files should be added only when implemented.

## 3. Deployment Architecture

```text
                    GitHub Repository
                           |
                           v
                    CI / Validation
                           |
                           v
                     Render Platform
                           |
              +————+————+
              |            |            |
              v            v            v
          Backend API   Frontend     Workers
          Web Service   Static Site  Background
              |            |            |
              +————+————+
                           |
                           v
                       MySQL
                           |
                           v
                     Data Storage
                           |
                           v
                       Cloudflare
                           |
                           v
                    medorbits.in
```

This is the intended logical architecture, not confirmation that all services have been provisioned.

### Core components

| Component | Responsibility |
|—|—|
| GitHub | Source code and release history |
| CI | Code validation and testing |
| Render | Application hosting |
| Express | Backend API |
| Frontend | User-facing application |
| MySQL | Persistent relational data |
| Background workers | Asynchronous processing |
| Cloudflare | DNS, edge security and routing |
| Monitoring | Operational visibility |

## 4. Environment Strategy

MedOrbits should maintain clear environment separation.

| Environment | Purpose | Data |
|—|—|—|
| Development | Local engineering | Synthetic or test data |
| Staging | Pre-production validation | Isolated test data |
| Production | Live platform | Authorized production data |

### Environment isolation requirements

- Separate database credentials.
- Separate application secrets.
- Separate payment credentials.
- Separate storage configuration.
- Separate queue configuration.
- Controlled access permissions.
- Independent deployment verification.

Never use production credentials in development or staging.

## 5. Deployment Lifecycle

Recommended release lifecycle:

```text
Development
     |
     v
Feature Branch
     |
     v
Pull Request
     |
     v
CI Validation
     |
     v
Code Review
     |
     v
Staging Deployment
     |
     v
Functional Testing
     |
     v
Release Approval
     |
     v
Production Deployment
     |
     v
Health Verification
     |
     v
Monitoring
```

Every production release should have a traceable commit SHA and deployment record.

## 6. Render Hosting

Render is the documented application hosting target.

Potential service types:

| Service | Use |
|—|—|
| Web Service | Express backend |
| Static Site | Frontend application |
| Background Worker | Queue processing |
| Cron Job | Scheduled tasks |
| Private Service | Internal services where required |

### Deployment requirements

- Correct repository connection.
- Correct service root directory.
- Verified build command.
- Verified start command.
- Supported Node.js runtime.
- Environment variables configured.
- Health-check endpoint implemented.
- Deployment logs reviewed.

See:

`render.md`

Render service names, resource plans, and deployment settings must be verified in the active dashboard.

## 7. Backend Deployment

The backend is based on Node.js and Express.

### Requirements

- Node.js >=20.
- Valid package manifest.
- Reproducible dependency installation.
- Correct application entry point.
- Valid environment configuration.
- Database connectivity.
- Error handling.
- Graceful shutdown.
- Health endpoints.

Example commands:

```bash
npm ci
npm start
```

These commands assume the corresponding scripts exist in the deployed package.

### Backend validation

- [ ] Application starts.
- [ ] Express server listens correctly.
- [ ] API routes mount successfully.
- [ ] Database connection succeeds.
- [ ] Required environment variables exist.
- [ ] Health endpoint responds.
- [ ] No critical startup errors.

## 8. Frontend Deployment

If the frontend is independently deployable, use a separate static hosting service.

### Requirements

- Production build succeeds.
- API base URL is configured.
- No private secrets are exposed.
- SPA routing works.
- HTTPS is enabled.
- CORS is verified.
- Assets load correctly.
- Responsive layouts are tested.

For Vite applications, the default output is commonly `dist`, but verify the actual project configuration.

## 9. Database Deployment

The documented database target is MySQL / InnoDB.

The database must be provisioned separately through an approved hosting provider.

### Requirements

- Environment-specific credentials.
- Restricted network access.
- Encrypted connectivity where supported.
- Connection pooling.
- Query timeouts.
- Migration management.
- Backup verification.
- Recovery procedures.

Database migrations must be reviewed before production deployment.

Avoid destructive schema changes during ordinary application releases.

References:

```text
../database/README.md
../database/maintenance.md
../database/capacity-planning.md
../backup/README.md
```

## 10. Environment Configuration

Environment variables must be managed through secure platform configuration.

Example:

```text
NODE_ENV=production
APP_ENV=production

DATABASE_URL=<secure-database-connection>

SESSION_SECRET=<protected-secret>
JWT_SECRET=<protected-secret>

AI_API_KEY=<protected-provider-key>
AI_API_URL=<configured-provider-endpoint>
AI_MODEL=<configured-model>
```

Only configure variables required by the actual application.

### Configuration rules

- Never commit production secrets.
- Never expose backend secrets in frontend builds.
- Use separate staging and production values.
- Validate required variables at startup.
- Rotate compromised credentials.
- Avoid logging secret values.

## 11. Background Workers

Background workers may support:

- Admissions processing.
- Notifications.
- Document processing.
- Payment reconciliation.
- Recruitment processing.
- Analytics.
- External integrations.

### Worker requirements

- Independent deployment configuration.
- Queue connection.
- Idempotent job processing.
- Retry handling.
- Dead-letter handling.
- Concurrency limits.
- Graceful shutdown.
- Monitoring.

Do not assume a queue provider has been selected until the actual infrastructure is verified.

References:

```text
../queues/README.md
../queues/retry-policy.md
../queues/dead-letter-policy.md
../queues/worker-scaling.md
```

## 12. Domain and Cloudflare Integration

The intended domain structure may include:

```text
medorbits.in
www.medorbits.in
api.medorbits.in
staging.medorbits.in
staging-api.medorbits.in
```

These hostnames require verification before use.

### Domain requirements

- DNS records configured correctly.
- Render origin verified.
- TLS certificate active.
- HTTPS redirects validated.
- API routing tested.
- CORS rules reviewed.
- Cache behavior checked.

Never guess Render DNS targets or IP addresses.

Reference:

`../cloudflare/README.md`

## 13. Health Checks

Recommended health endpoints:

```text
/health
/health/live
/health/ready
/health/dependencies
```

Their implementation must be verified before configuring platform health checks.

### Health-check principles

- Liveness checks process availability.
- Readiness checks service readiness.
- Dependency checks identify downstream failures.
- Health endpoints must not expose secrets.
- Dependency checks must use short timeouts.
- Temporary dependency failures should not cause unnecessary restart loops.

Reference:

`../monitoring/health-checks.md`

## 14. Deployment Verification

Every release must pass appropriate verification.

### Application

- [ ] Backend starts.
- [ ] Frontend builds.
- [ ] API routes work.
- [ ] Authentication works.
- [ ] Authorization works.
- [ ] Critical workflows function.

### Database

- [ ] Database connection works.
- [ ] Migrations complete.
- [ ] Queries succeed.
- [ ] No unexpected connection exhaustion.

### Infrastructure

- [ ] Custom domain resolves.
- [ ] HTTPS works.
- [ ] Health checks pass.
- [ ] Monitoring receives data.
- [ ] Workers operate correctly, if deployed.

### Business workflows

- [ ] Student registration.
- [ ] Course and college discovery.
- [ ] Admission applications.
- [ ] Document uploads.
- [ ] Document verification.
- [ ] Payment status.
- [ ] Recruitment workflows.
- [ ] Administrative operations.

Use non-destructive test accounts and sandbox payment credentials for testing.

## 15. Release Management

Each production release should record:

- Release version.
- Git commit SHA.
- Environment.
- Deployment identifier.
- Deployment operator.
- Approval reference.
- Database migration version.
- Deployment timestamp.
- Verification result.

### Release controls

- Protected production branch.
- Required code review.
- Automated CI validation.
- Staging acceptance.
- Controlled production approval.
- Deployment monitoring.
- Rollback readiness.

Prefer deploying the same immutable artifact or exact commit that passed staging validation.

## 16. Rollback and Recovery

Rollback procedures must be documented and tested.

Potential recovery scenarios:

- Failed backend release.
- Broken frontend release.
- Worker failure.
- Configuration error.
- Database migration incompatibility.
- Domain routing failure.
- Security incident.

### Rollback principles

- Identify the last known healthy release.
- Verify database compatibility.
- Preserve application data.
- Avoid unnecessary database restoration.
- Reconcile payment transactions.
- Verify all critical workflows.
- Record recovery actions.

Application rollback does not automatically reverse database migrations.

See:

`rollback.md`

## 17. Backup and Disaster Recovery

Deployment readiness depends on recoverable data.

Requirements:

- Automated database backup process.
- Backup integrity verification.
- Protected backup storage.
- Recovery access controls.
- Isolated restore testing.
- Documented recovery ownership.

The following are proposed initial planning targets, not verified service commitments:

| Metric | Proposed target |
|—|—:|
| Recovery Point Objective (RPO) | 24 hours |
| Recovery Time Objective (RTO) | 4 hours |
| Backup frequency | Daily |
| Local retention | 14 days |
| Restore drill | Monthly |

Actual recovery capability must be measured through restore exercises.

Reference:

`../backup/README.md`

## 18. Monitoring and Alerting

Monitor:

- Deployment status.
- API availability.
- HTTP 5xx rate.
- Request latency.
- CPU and memory.
- Database connections.
- Queue depth.
- Worker failures.
- Backup freshness.
- Payment reconciliation.
- Domain and TLS health.

Alert thresholds should be calibrated using actual workload measurements.

References:

```text
../monitoring/README.md
../monitoring/alerting.md
../monitoring/health-checks.md
```

## 19. Security Requirements

All deployments must follow security controls.

- Secure environment variables.
- Restricted production access.
- Separate environment credentials.
- HTTPS.
- Database network restrictions.
- Dependency security reviews.
- Application rate limiting.
- Authentication and authorization validation.
- Audit logging.
- Secure document storage.
- Controlled deployment permissions.

Never include credentials or personal student information in deployment logs or reports.

## 20. Operational Responsibilities

| Responsibility | Primary owner |
|—|—|
| Source code | Engineering |
| CI validation | Engineering |
| Render configuration | DevOps / Engineering |
| Database | Database Administrator |
| Domain and DNS | Infrastructure Administrator |
| Monitoring | Operations |
| Security review | Security Lead |
| Release approval | Release Manager |
| Rollback | Authorized Operations Team |

Assign named owners through the organization’s internal responsibility register.

## 21. Deployment Readiness Checklist

### Repository

- [ ] Correct repository selected.
- [ ] Branch protection configured.
- [ ] CI checks passing.
- [ ] Dependencies reviewed.

### Hosting

- [ ] Render service configured.
- [ ] Build command verified.
- [ ] Start command verified.
- [ ] Runtime verified.
- [ ] Environment variables configured.

### Database

- [ ] MySQL provisioned.
- [ ] Connectivity verified.
- [ ] Migrations reviewed.
- [ ] Backups verified.
- [ ] Restore procedure reviewed.

### Frontend and domain

- [ ] Frontend build verified.
- [ ] API URL configured.
- [ ] Custom domain configured.
- [ ] HTTPS working.
- [ ] CORS verified.

### Operations

- [ ] Health checks implemented.
- [ ] Monitoring configured.
- [ ] Alerts reviewed.
- [ ] Rollback procedure available.
- [ ] Release record maintained.

## 22. Related Infrastructure

| Directory | Responsibility |
|—|—|
| `../backup/` | Backup and recovery |
| `../cloudflare/` | DNS and edge configuration |
| `../database/` | Database operations |
| `../monitoring/` | Monitoring and alerting |
| `../queues/` | Background job architecture |

## 23. Implementation Status

This directory establishes the deployment documentation baseline.

Documentation does not confirm that:

- All Render services are deployed.
- The MedOrbits GitHub repository is connected.
- Production DNS is configured.
- MySQL hosting is provisioned.
- Background workers are operational.
- Queue infrastructure is deployed.
- Monitoring integrations are active.
- Automated rollback is configured.
- Disaster recovery has been tested.

Update implementation status only after verifying the actual infrastructure.

## 24. Recommended Implementation Order

1. Verify repository structure and package scripts.
2. Configure the Render backend service.
3. Provision and connect MySQL.
4. Configure the frontend deployment.
5. Establish staging and production environments.
6. Configure custom domains through Cloudflare.
7. Implement health checks.
8. Configure workers and scheduled tasks where required.
9. Integrate monitoring and alerting.
10. Validate backup and restore procedures.
11. Test rollback in staging.
12. Approve production deployment.

—

**Maintainer:** MedOrbits Global Engineering  
**Hosting Platform:** Render  
**Runtime:** Node.js >=20  
**Backend:** Express  
**Database:** MySQL / InnoDB  
**Source Control:** GitHub  
**Review Frequency:** Monthly and before major releases
