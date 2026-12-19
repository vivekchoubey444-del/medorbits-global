# MedOrbits Global — Environment Infrastructure

**File:** `infrastructure/enviroments/README.md`  
**Version:** 1.0.0  
**Runtime:** Node.js >=20  
**Backend:** Node.js / Express  
**Frontend:** Vite / TypeScript (if applicable)  
**Database:** MySQL / InnoDB  
**Hosting Platform:** Render  
**Source Control:** GitHub  
**Status:** Environment Configuration Baseline  
**Classification:** Internal

—

## 1. Overview

The MedOrbits Global environment infrastructure defines the configuration, security, operational requirements, and lifecycle management of application environments.

The platform maintains three primary environments:

1. Development
2. Staging
3. Production

Each environment has a separate purpose, configuration, access policy, and data boundary.

The objective is to maintain consistency across development and deployment while protecting production systems and user information.

## 2. Directory Structure

```text
infrastructure/
└── enviroments/
    ├── README.md
    ├── development.md
    ├── staging.md
    └── production.md
```

### File responsibilities

| File | Responsibility |
|—|—|
| `README.md` | Environment infrastructure overview |
| `development.md` | Local development configuration |
| `staging.md` | Pre-production testing environment |
| `production.md` | Live production environment |

These files define the environment documentation baseline.

## 3. Environment Architecture

```text
                  MEDORBITS GLOBAL
                         |
             +————+————+
             |           |           |
             v           v           v
        DEVELOPMENT   STAGING    PRODUCTION
             |           |           |
             v           v           v
         Local App   Render App  Render App
             |           |           |
             v           v           v
         Local DB   Staging DB  Production DB
             |           |           |
             v           v           v
         Test Data  Test Data   Live Data
```

Each environment must operate independently.

## 4. Environment Comparison

| Feature | Development | Staging | Production |
|—|—|—|—|
| Purpose | Engineering | Pre-release testing | Live operations |
| Runtime | Node.js | Node.js | Node.js |
| Backend | Express | Express | Express |
| Database | Local MySQL | Staging MySQL | Production MySQL |
| Data | Synthetic | Test data | Authorized live data |
| Payments | Disabled/sandbox | Sandbox | Live, if approved |
| Email/SMS | Test | Restricted | Approved providers |
| Logging | Debug | Debug/info | Info/warn/error |
| Access | Developers | Authorized testers | Restricted operators |
| Deployment | Local | Controlled | Approved release |

## 5. Environment Separation Policy

Development, staging, and production must not share sensitive resources.

### Required separation

- Database instances or databases.
- Database credentials.
- Application secrets.
- Session and JWT secrets.
- Payment credentials.
- File storage.
- Queue credentials.
- External integration credentials.
- Deployment permissions.
- Logs and monitoring context.

Never connect development or staging services to the production database.

Never reuse production credentials in non-production environments.

## 6. Configuration Standards

Environment configuration must be supplied through approved environment variables.

Example:

```dotenv
NODE_ENV=production
APP_ENV=staging

PORT=<platform-assigned-port>

DATABASE_URL=<environment-specific-database-url>

SESSION_SECRET=<environment-specific-secret>
JWT_SECRET=<environment-specific-secret>

LOG_LEVEL=info
```

The example illustrates configuration structure only. Actual variable names must match the application’s configuration loader.

### Configuration rules

1. Validate required variables at startup.
2. Keep secrets outside source control.
3. Use separate values for every environment.
4. Do not expose backend secrets to frontend code.
5. Avoid logging secret values.
6. Rotate compromised credentials.
7. Document configuration changes.
8. Restrict access to production secrets.

## 7. Development Environment

Development is used for local engineering and feature implementation.

### Responsibilities

- Feature development.
- Local API testing.
- Frontend development.
- Database development.
- Unit testing.
- Integration testing.
- Debugging.
- Code quality validation.

### Requirements

- Node.js >=20.
- npm.
- Git.
- Local MySQL.
- Local environment configuration.
- Synthetic development data.

### Security

- Never use production credentials.
- Never use production payment transactions.
- Keep local secrets out of Git.
- Avoid unnecessary personal information.

Reference:

`development.md`

## 8. Staging Environment

Staging is the pre-production validation environment.

### Responsibilities

- Release validation.
- Integration testing.
- Database migration testing.
- Workflow acceptance testing.
- Security testing.
- Performance testing.
- Payment sandbox testing.
- Rollback testing.

### Requirements

- Production-compatible runtime.
- Separate staging database.
- Separate credentials.
- Isolated file storage.
- Sandbox payment integrations.
- Restricted email and SMS delivery.
- Controlled deployment access.

### Release approval

A release should not be promoted until critical tests pass and outstanding risks are reviewed.

Reference:

`staging.md`

## 9. Production Environment

Production is the live operating environment.

### Responsibilities

- Live platform availability.
- Student and user services.
- Admissions operations.
- Document processing.
- Approved payment operations.
- Career and recruitment services.
- Administrative operations.

### Requirements

- Restricted access.
- Secure secrets.
- Protected database.
- HTTPS.
- Monitoring and alerting.
- Verified backups.
- Controlled deployments.
- Tested recovery procedures.

Production changes require appropriate review and authorization.

Reference:

`production.md`

## 10. Runtime Consistency

All environments should use compatible runtime versions.

Recommended baseline:

| Component | Requirement |
|—|—|
| Node.js | >=20 |
| Package manager | npm |
| Backend | Express |
| Database | MySQL / InnoDB |
| Source control | Git |

Verify actual runtime compatibility before changing versions.

Use a supported Node.js LTS release consistently across staging and production.

## 11. Database Isolation

Each environment must have an independent database configuration.

Suggested database names:

```text
medorbits_development
medorbits_staging
medorbits_production
```

These are proposed names, not confirmation of existing databases.

### Database requirements

- Separate credentials.
- Restricted network access.
- Appropriate privileges.
- Environment-specific connection strings.
- Migration management.
- Backup strategy.
- Connection pooling.
- Query monitoring.

Never point a non-production service to the production database.

Reference:

`../database/README.md`

## 12. Secrets Management

Secrets must be managed independently for each environment.

Examples:

- Database passwords.
- JWT signing secrets.
- Session secrets.
- AI provider keys.
- Payment provider keys.
- Webhook secrets.
- Email provider keys.
- SMS provider keys.
- Storage credentials.

### Security controls

- Use platform secret configuration.
- Restrict secret access.
- Rotate exposed secrets.
- Avoid committing `.env`.
- Never place secrets in browser bundles.
- Redact sensitive logs.
- Maintain an approved secret inventory.

## 13. External Integration Policy

Integrations must use environment-appropriate credentials.

| Integration | Development | Staging | Production |
|—|—|—|—|
| AI provider | Optional test | Approved test | Approved live |
| Payments | Disabled/sandbox | Sandbox | Live, if approved |
| Email | Test | Restricted | Approved sender |
| SMS | Test | Restricted | Approved sender |
| Storage | Local/test | Isolated | Protected production |
| Analytics | Development | Staging | Production |

Do not allow staging integrations to trigger real customer transactions or unrestricted notifications.

## 14. Deployment Integration

Render is the documented hosting target for staging and production.

Recommended deployment lifecycle:

```text
Development
     |
     v
Feature Branch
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
Acceptance Testing
     |
     v
Release Approval
     |
     v
Production Deployment
     |
     v
Monitoring
```

### Deployment requirements

- Correct repository.
- Verified package scripts.
- Correct runtime.
- Environment-specific variables.
- Database connectivity.
- Health checks.
- Deployment records.
- Rollback plan.

References:

```text
../deployment/README.md
../deployment/render.md
../deployment/staging.md
../deployment/production.md
../deployment/rollback.md
```

## 15. Logging Standards

Logging levels should reflect environment requirements.

| Environment | Recommended level |
|—|—|
| Development | Debug |
| Staging | Debug or info |
| Production | Info, warn, error |

### Logging requirements

- Use structured logs.
- Record operational errors.
- Avoid exposing secrets.
- Avoid unnecessary personal data.
- Use request correlation identifiers where appropriate.
- Restrict access to sensitive logs.
- Define retention policies.

Production logs must not expose passwords, tokens, private documents, or payment credentials.

## 16. Monitoring and Health Checks

All deployed environments should expose appropriate health information.

Recommended endpoints:

```text
/health
/health/live
/health/ready
/health/dependencies
```

Only configure endpoints that are actually implemented.

### Monitoring requirements

- Application availability.
- API error rate.
- Request latency.
- Database connectivity.
- Worker health.
- Queue backlog.
- Resource utilization.
- External integration failures.
- Backup freshness.

Production requires operational alerting. Staging monitoring should identify release failures before promotion.

References:

```text
../monitoring/README.md
../monitoring/health-checks.md
../monitoring/alerting.md
```

## 17. Data Management

### Development

Use synthetic test data.

### Staging

Use synthetic or appropriately anonymized data.

### Production

Use authorized live data with restricted access.

### Data handling requirements

- Apply least-privilege access.
- Protect uploaded documents.
- Avoid unnecessary personal information.
- Use secure transfer mechanisms.
- Define retention policies.
- Record authorized deletion operations.
- Protect backups.

## 18. Access Management

Recommended access model:

| Role | Development | Staging | Production |
|—|—|—|—|
| Developer | Full local access | Controlled | Restricted |
| QA Tester | Test access | Approved access | No routine access |
| Database Administrator | Local DB | Controlled | Authorized |
| DevOps Engineer | Local tooling | Deployment access | Restricted deployment access |
| Release Manager | Review | Approval | Release approval |
| Administrator | Test roles | Test roles | Authorized operations |

Use individual accounts and least-privilege permissions.

## 19. Backup and Recovery

Production data must have a documented recovery process.

Staging may also require backups where test data or migration validation must be preserved.

Development backups should be based on local project requirements.

### Proposed production planning targets

| Metric | Proposed target |
|—|—:|
| RPO | 24 hours |
| RTO | 4 hours |
| Backup frequency | Daily |
| Local retention | 14 days |
| Restore drill | Monthly |

These values are planning recommendations, not verified production capabilities.

References:

```text
../backup/README.md
../backup/restore-drill.md
../deployment/rollback.md
```

## 20. Environment Validation Checklist

### Development

- [ ] Local runtime installed.
- [ ] Dependencies installed.
- [ ] Local database available.
- [ ] Environment variables configured.
- [ ] Backend starts.
- [ ] Frontend starts.
- [ ] Tests pass.

### Staging

- [ ] Separate staging services.
- [ ] Separate database.
- [ ] Staging credentials verified.
- [ ] Sandbox integrations configured.
- [ ] Critical workflows tested.
- [ ] Database migrations validated.
- [ ] Rollback tested.

### Production

- [ ] Production hosting verified.
- [ ] Production secrets secured.
- [ ] Database protected.
- [ ] HTTPS active.
- [ ] Monitoring configured.
- [ ] Backups verified.
- [ ] Release approved.
- [ ] Recovery procedure reviewed.

## 21. Environment Change Management

Every significant environment change should be documented.

Examples:

- Runtime upgrades.
- Dependency changes.
- Database connection changes.
- Secret rotation.
- Domain changes.
- Hosting configuration.
- Storage configuration.
- Queue configuration.
- Monitoring changes.

### Change record

```text
MEDORBITS GLOBAL
ENVIRONMENT CHANGE RECORD

Change ID:
Environment:

Description:
Reason:
Affected services:

Previous configuration:
New configuration:

Operator:
Approval reference:
Timestamp:

Validation:
Rollback plan:
Outcome:
```

Never include secret values in change records.

## 22. Environment Readiness

An environment should be considered ready only after:

1. Configuration is verified.
2. Required dependencies are available.
3. Access controls are configured.
4. Database connectivity is validated.
5. Health checks pass.
6. Logging works.
7. Security controls are reviewed.
8. Required tests pass.
9. Operational ownership is assigned.
10. Documentation reflects the actual implementation.

## 23. Related Infrastructure

| Directory | Purpose |
|—|—|
| `../deployment/` | Application deployment |
| `../database/` | Database operations |
| `../backup/` | Backup and recovery |
| `../monitoring/` | Monitoring and alerting |
| `../queues/` | Background processing |
| `../cloudflare/` | DNS and edge configuration |

## 24. Implementation Status

This directory establishes the environment configuration baseline.

It does not confirm that:

- All three environments are provisioned.
- Render services are active.
- MySQL instances exist for each environment.
- All secrets are configured.
- Payment integrations are enabled.
- Staging and production domains are active.
- Background workers are deployed.
- Monitoring integrations are operational.
- Recovery targets have been achieved.

Update implementation status only after verifying the actual infrastructure.

## 25. Recommended Implementation Order

1. Establish the development environment.
2. Provision isolated staging services.
3. Configure staging database and integrations.
4. Validate staging deployment.
5. Provision production infrastructure.
6. Configure production secrets and access.
7. Deploy production application.
8. Verify health checks and monitoring.
9. Validate backup and recovery.
10. Test rollback procedures.
11. Establish recurring environment reviews.

—

**Maintainer:** MedOrbits Global Engineering  
**Runtime:** Node.js >=20  
**Backend:** Express  
**Database:** MySQL / InnoDB  
**Hosting:** Render (documented target; verify actual deployment)  
**Review Frequency:** Monthly and whenever environment architecture changes
