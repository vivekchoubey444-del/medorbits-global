# MEDORBITS GLOBAL
# Infrastructure

**File:** `infrastructure/README.md`  
**Version:** 1.0.0  
**Project:** MedOrbits Global  
**Classification:** Internal — Engineering & Operations  
**Runtime:** Node.js >=20  
**Backend:** Node.js / Express  
**Frontend:** Vite / TypeScript (if applicable)  
**Database:** MySQL / InnoDB  
**Hosting Target:** Render  
**DNS / Edge Platform:** Cloudflare  
**Source Control:** GitHub  
**Status:** Infrastructure Documentation Baseline

—

## 1. Introduction

The `infrastructure/` directory contains the infrastructure architecture, configuration standards, deployment procedures, operational policies, and recovery documentation for MedOrbits Global.

It establishes the technical foundation for operating a secure, reliable, scalable, and maintainable education, admissions, student services, and career guidance platform.

The infrastructure supports:

- Medical education and admission information.
- College and university discovery.
- NEET UG counselling guidance.
- Student registration and applications.
- Document submission and verification.
- Scholarship services.
- Career guidance and job assistance.
- Recruitment services.
- Payment processing.
- Administrative operations.

This README is the main navigation point for infrastructure documentation.

## 2. Infrastructure Architecture

```text
                    MEDORBITS GLOBAL
                           |
                           v
                  INFRASTRUCTURE LAYER
                           |
       +-——————+-——————+
       |                   |                   |
       v                   v                   v
   DEPLOYMENT          ENVIRONMENTS         DATABASE
       |                   |                   |
       v                   v                   v
    RENDER             DEV / STG / PROD     MYSQL
       |                   |                   |
       +-——————+-——————+
                           |
          +-—————+-—————+
          |                |                |
          v                v                v
       BACKUP          MONITORING          QUEUES
          |                |                |
          +-—————+-—————+
                           |
                           v
                       CLOUDFLARE
                           |
                           v
                       MEDORBITS
```

This is the intended logical architecture. It does not confirm that every service or integration is deployed.

## 3. Directory Structure

```text
infrastructure/
│
├── README.md
├── INFRASTRUCTURE.md
│
├── deployment/
│   ├── README.md
│   ├── render.md
│   ├── staging.md
│   ├── production.md
│   └── rollback.md
│
├── enviroments/
│   ├── README.md
│   ├── development.md
│   ├── staging.md
│   └── production.md
│
├── database/
│   ├── README.md
│   ├── maintenance.md
│   └── capacity-planning.md
│
├── backup/
│   ├── README.md
│   ├── mysql-backup.sh
│   ├── restore-mysql.sh
│   └── restore-drill.md
│
├── monitoring/
│   ├── README.md
│   ├── alerting.md
│   └── health-checks.md
│
├── queues/
│   ├── README.md
│   ├── retry-policy.md
│   ├── dead-letter-policy.md
│   └── worker-scaling.md
│
└── cloudflare/
    ├── README.md
    └── wrangler.toml
```

This represents the documented baseline. Verify the repository before assuming every listed file is present.

**Directory naming:** The existing `enviroments/` spelling is preserved. Standardize it to `environments/` when practical, updating all references together.

## 4. Infrastructure Modules

| Module | Responsibility | Main documentation |
|—|—|—|
| Deployment | Application hosting and releases | `deployment/` |
| Environments | Development, staging, production | `enviroments/` |
| Database | MySQL architecture and maintenance | `database/` |
| Backup | Data protection and recovery | `backup/` |
| Monitoring | Health, metrics and alerting | `monitoring/` |
| Queues | Background jobs and retries | `queues/` |
| Cloudflare | DNS, edge and Worker configuration | `cloudflare/` |

## 5. Deployment Infrastructure

The deployment module defines how MedOrbits applications are built, released, monitored, and recovered.

### Responsibilities

- Render service configuration.
- Backend deployment.
- Frontend deployment.
- Background worker deployment.
- Release validation.
- Environment variables.
- Health checks.
- Rollback procedures.

### Main files

```text
deployment/
├── README.md
├── render.md
├── staging.md
├── production.md
└── rollback.md
```

Hosting platform: Render (documented target; actual configuration must be verified).

Reference: `deployment/README.md`

## 6. Environment Infrastructure

Three primary environments are documented.

| Environment | Purpose |
|—|—|
| Development | Local engineering |
| Staging | Pre-production validation |
| Production | Live operations |

### Environment isolation

Each environment must maintain separate:

- Database configuration.
- Credentials.
- Application secrets.
- Payment credentials.
- Storage configuration.
- Queue configuration.
- Logs.
- Access permissions.

Never connect staging or development services to production databases.

Reference: `enviroments/README.md`

## 7. Database Infrastructure

The documented relational database target is MySQL / InnoDB.

### Database responsibilities

- User records.
- Student profiles.
- Admission applications.
- Course and college information.
- Document metadata.
- Recruitment records.
- Payment references.
- Administrative records.
- Audit information.

### Database standards

- Parameterized queries.
- Transaction management.
- Foreign key integrity.
- Appropriate indexes.
- Connection pooling.
- Migration control.
- Backup verification.
- Query monitoring.

Reference: `database/README.md`

## 8. Backup and Recovery

Backup infrastructure protects application data against accidental loss, corruption, and infrastructure failure.

### Documented components

| File | Responsibility |
|—|—|
| `backup/README.md` | Backup architecture |
| `backup/mysql-backup.sh` | MySQL backup |
| `backup/restore-mysql.sh` | MySQL restore |
| `backup/restore-drill.md` | Restore validation |

### Initial planning targets

| Metric | Proposed target |
|—|—:|
| RPO | 24 hours |
| RTO | 4 hours |
| Backup frequency | Daily |
| Local retention | 14 days |
| Restore drill | Monthly |

These are proposed targets, not verified operational capabilities.

### Recovery requirements

- Backup integrity verification.
- Protected backup storage.
- Restricted backup access.
- Isolated restore testing.
- Recovery documentation.
- Audit records.

The currently documented restore script has limitations with redirecting dumps containing embedded database names. Do not treat it as a verified arbitrary-database restore solution or run an unverified restore against production.

Reference: `backup/README.md`

## 9. Monitoring Infrastructure

Monitoring provides visibility into service availability and application behavior.

### Monitoring coverage

- Application availability.
- API latency.
- HTTP error rates.
- Database connectivity.
- Database performance.
- Worker health.
- Queue backlog.
- Resource utilization.
- Backup freshness.
- Domain and TLS health.

### Health endpoint conventions

```text
/health
/health/live
/health/ready
/health/dependencies
```

Configure only endpoints that are actually implemented.

### Monitoring documentation

```text
monitoring/
├── README.md
├── alerting.md
└── health-checks.md
```

Reference: `monitoring/README.md`

## 10. Queue Infrastructure

Queue infrastructure supports asynchronous operations and background processing.

Potential workloads:

- Admissions processing.
- Notifications.
- Document processing.
- Payment reconciliation.
- Recruitment.
- Analytics.
- External integrations.

### Queue standards

- Idempotent job handling.
- Controlled retries.
- Dead-letter handling.
- Concurrency limits.
- Graceful shutdown.
- Failure recovery.
- Queue monitoring.
- Database connection budgeting.

No specific queue provider is confirmed in the current architecture documentation.

Reference: `queues/README.md`

## 11. Cloudflare Infrastructure

Cloudflare is the documented DNS and edge platform.

Potential responsibilities:

- DNS management.
- HTTPS configuration.
- Edge security.
- Traffic routing.
- Caching.
- Traffic protection.
- Worker-based functionality where separately implemented.

### Potential domain structure

```text
medorbits.in
www.medorbits.in
api.medorbits.in
staging.medorbits.in
staging-api.medorbits.in
```

These are proposed hostnames, not verified DNS records.

### Worker compatibility

The existing Node.js/Express application does not automatically run as a Cloudflare Worker.

A Worker deployment requires a separately compatible entry point and validated configuration.

Reference: `cloudflare/README.md`

## 12. Technology Standards

| Layer | Technology |
|—|—|
| Runtime | Node.js >=20 |
| Backend | Express |
| Frontend | Vite / TypeScript, if applicable |
| Database | MySQL / InnoDB |
| Package manager | npm |
| Source control | GitHub |
| Hosting target | Render |
| DNS / Edge | Cloudflare |

Verify actual package manifests and service configuration before changing technology versions.

## 13. Security Standards

Infrastructure security must be enforced across all modules.

### Application security

- Authentication.
- Authorization.
- Input validation.
- Rate limiting.
- Secure session handling.
- Parameterized database queries.
- Safe file uploads.
- Error sanitization.

### Infrastructure security

- Restricted administrative access.
- Protected environment variables.
- Database network restrictions.
- HTTPS.
- Dependency reviews.
- Backup protection.
- Controlled deployments.
- Audit logging.

### Sensitive information

Protect:

- Student records.
- Identity documents.
- Admission applications.
- Contact information.
- Payment references.
- Administrative credentials.
- Private business records.

Never expose secrets or unnecessary personal information in logs, source code, or frontend assets.

## 14. Storage Standards

Use appropriate persistent storage for each data category.

| Data | Storage |
|—|—|
| Relational records | MySQL |
| Uploaded documents | Protected persistent or object storage |
| Logs | Approved logging destination |
| Backups | Protected backup destination |
| Temporary processing data | Temporary application storage |

Do not depend on temporary application filesystems for persistent user documents or backups.

## 15. Networking Standards

- Use HTTPS for public application traffic.
- Restrict database access.
- Secure external API communication.
- Separate environment networking.
- Configure appropriate CORS policies.
- Set request and connection timeouts.
- Protect administrative endpoints.
- Avoid unnecessary public service exposure.

## 16. Release Management

Recommended release lifecycle:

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
Health Verification
      |
      v
Monitoring
```

Every production release should have:

- Release version.
- Git commit SHA.
- Deployment identifier.
- Migration version.
- Approval reference.
- Deployment timestamp.
- Verification result.
- Rollback plan.

Prefer promoting the same immutable artifact or exact commit that passed staging.

## 17. Disaster Recovery

Disaster recovery planning must cover:

- Application outage.
- Database failure.
- Data corruption.
- Credential compromise.
- Hosting outage.
- DNS failure.
- Storage failure.
- Worker processing failure.
- Security incidents.

### Recovery priorities

1. Contain the incident.
2. Protect data integrity.
3. Restore critical services.
4. Validate database consistency.
5. Reconcile financial transactions.
6. Verify critical workflows.
7. Restore normal operations.
8. Document the incident.

Reference: `deployment/rollback.md`

## 18. Infrastructure Change Management

Significant infrastructure changes must be reviewed and recorded.

Examples:

- Runtime upgrades.
- Database migrations.
- Hosting configuration changes.
- DNS changes.
- Secret rotation.
- Worker scaling.
- Backup configuration.
- Monitoring changes.

### Change procedure

1. Document the requested change.
2. Identify affected components.
3. Assess risk.
4. Obtain required approval.
5. Validate in staging.
6. Apply the change.
7. Verify results.
8. Record the outcome.
9. Maintain a recovery plan.

## 19. Infrastructure Readiness Checklist

### Deployment

- [ ] Hosting services verified.
- [ ] Build and start commands verified.
- [ ] Runtime supported.
- [ ] Environment variables secured.
- [ ] Release process documented.

### Environments

- [ ] Development configured.
- [ ] Staging isolated.
- [ ] Production protected.
- [ ] Credentials separated.

### Database and backup

- [ ] MySQL provisioned.
- [ ] Access restricted.
- [ ] Migrations controlled.
- [ ] Backup process verified.
- [ ] Restore process tested.

### Monitoring and operations

- [ ] Health endpoints implemented.
- [ ] Monitoring configured.
- [ ] Alerting reviewed.
- [ ] Queue health monitored.
- [ ] Rollback documented.
- [ ] Recovery ownership assigned.

### Security

- [ ] HTTPS enabled.
- [ ] Secrets protected.
- [ ] Database exposure restricted.
- [ ] Access permissions reviewed.
- [ ] Sensitive logs protected.

## 20. Documentation Navigation

| Documentation | Purpose |
|—|—|
| `INFRASTRUCTURE.md` | Detailed infrastructure architecture |
| `deployment/README.md` | Deployment overview |
| `enviroments/README.md` | Environment overview |
| `database/README.md` | Database infrastructure |
| `backup/README.md` | Backup and recovery |
| `monitoring/README.md` | Monitoring and alerting |
| `queues/README.md` | Queue architecture |
| `cloudflare/README.md` | Cloudflare infrastructure |

## 21. Implementation Status

This directory defines the MedOrbits Global infrastructure documentation baseline.

Documentation does not confirm that:

- All listed files and directories exist.
- All Render services are deployed.
- Production MySQL is provisioned.
- Cloudflare DNS is configured.
- Cloudflare Workers are deployed.
- Queue infrastructure is operational.
- Monitoring integrations are active.
- Off-site backups are configured.
- Disaster recovery has been tested.
- Proposed recovery targets have been achieved.

Update implementation status only after verifying the actual infrastructure.

## 22. Recommended Implementation Roadmap

### Phase 1 — Foundation

- Verify repository structure.
- Standardize environment naming.
- Establish local development.
- Configure database connectivity.
- Establish secret management.

### Phase 2 — Deployment

- Configure Render services.
- Deploy backend and frontend.
- Establish staging.
- Validate production deployment.

### Phase 3 — Data Protection

- Verify MySQL backups.
- Improve restore procedures.
- Test isolated restoration.
- Review retention policies.

### Phase 4 — Observability

- Implement health endpoints.
- Establish structured logging.
- Configure monitoring.
- Configure alerting.

### Phase 5 — Background Processing

- Select a queue provider.
- Implement queue adapters.
- Deploy workers.
- Validate retries and dead-letter handling.

### Phase 6 — Resilience

- Test rollback.
- Conduct restore drills.
- Validate incident procedures.
- Review recovery targets.

## 23. Governance and Maintenance

| Area | Review frequency |
|—|—|
| Infrastructure documentation | Monthly |
| Deployment configuration | Before major releases |
| Environment configuration | On change |
| Database operations | Monthly |
| Backup integrity | According to backup schedule |
| Recovery procedures | Monthly drill |
| Monitoring and alerting | Monthly |
| Access permissions | Periodically and on personnel changes |
| Security configuration | Regularly and after incidents |
| Capacity planning | Monthly or when workload changes |

—

**Maintainer:** MedOrbits Global Engineering  
**Infrastructure Owner:** Engineering / Operations  
**Runtime:** Node.js >=20  
**Backend:** Express  
**Database:** MySQL / InnoDB  
**Hosting Target:** Render  
**DNS / Edge:** Cloudflare  
**Source Control:** GitHub  
**Review Frequency:** Monthly and after major infrastructure changes
