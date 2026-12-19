# MEDORBITS GLOBAL
# Infrastructure Architecture & Operations

**File:** `infrastructure/INFRASTRUCTURE.md`  
**Version:** 1.0.0  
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

## 1. Executive Overview

The MedOrbits Global infrastructure provides the technical foundation for application hosting, data management, deployment, monitoring, background processing, security, and disaster recovery.

The infrastructure is designed to support:

- Medical education information.
- College and university discovery.
- NEET UG admission guidance.
- Student registration and applications.
- Admission counselling services.
- Document submission and verification.
- Scholarships and educational services.
- Career guidance and job assistance.
- Recruitment services.
- Payment processing.
- Administrative operations.

The infrastructure architecture prioritizes:

1. Security.
2. Availability.
3. Scalability.
4. Data integrity.
5. Maintainability.
6. Observability.
7. Recoverability.
8. Operational consistency.

This document is the central reference for the infrastructure directory.

## 2. Infrastructure Directory Structure

```text
infrastructure/
│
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

This structure represents the documented infrastructure baseline. Additional modules, scripts, and configuration files should be introduced when their implementations are established.

**Naming note:** The environment directory currently uses `enviroments`. Consider standardizing it to `environments` before adding further files.

## 3. High-Level Architecture

```text
                      USERS
                        |
                        v
                 CLOUDFLARE EDGE
                  DNS / HTTPS
                        |
                        v
                  RENDER PLATFORM
                        |
           +————+————+
           |            |            |
           v            v            v
       FRONTEND      BACKEND      WORKERS
       STATIC        EXPRESS      BACKGROUND
           |            |            |
           +————+————+
                        |
                        v
                    MYSQL DB
                        |
          +-————+-————+
          |             |             |
          v             v             v
       BACKUPS      MONITORING     AUDIT LOGS
```

This is the intended logical architecture. It does not confirm that every component has been provisioned or deployed.

## 4. Core Infrastructure Components

| Component | Technology | Responsibility |
|—|—|—|
| Application runtime | Node.js | Application execution |
| Backend | Express | API and business logic |
| Frontend | Vite / TypeScript | User interface |
| Database | MySQL / InnoDB | Persistent application data |
| Hosting | Render | Application hosting |
| DNS / Edge | Cloudflare | Domain and edge configuration |
| Source control | GitHub | Version control |
| Background processing | Queue architecture | Asynchronous jobs |
| Backup | MySQL backup scripts | Database recovery |
| Monitoring | Monitoring architecture | Operational visibility |

Actual providers, integrations, and deployment settings must be verified before production use.

## 5. Infrastructure Design Principles

### 5.1 Security First

- Restrict access to infrastructure.
- Protect secrets.
- Use HTTPS.
- Apply least-privilege permissions.
- Validate external input.
- Secure database connectivity.
- Protect uploaded documents.
- Maintain audit records.

### 5.2 Environment Isolation

Maintain separate environments:

- Development.
- Staging.
- Production.

Each environment must use independent credentials and appropriate data boundaries.

### 5.3 Reliability

- Use health checks.
- Monitor service availability.
- Handle application failures.
- Maintain database backups.
- Document rollback procedures.
- Test recovery.

### 5.4 Scalability

- Separate API and background workloads when needed.
- Use controlled worker concurrency.
- Monitor database connection limits.
- Measure resource utilization.
- Scale based on observed demand.

### 5.5 Maintainability

- Maintain infrastructure documentation.
- Version-control configuration.
- Standardize deployment procedures.
- Record operational changes.
- Review dependencies and runtime versions.

## 6. Environment Architecture

The platform uses three documented environments.

| Environment | Purpose | Deployment |
|—|—|—|
| Development | Local engineering | Developer workstation |
| Staging | Pre-production testing | Isolated hosting |
| Production | Live operations | Controlled hosting |

### Environment requirements

- Separate environment variables.
- Separate database credentials.
- Separate storage configuration.
- Separate payment credentials.
- Separate queue configuration.
- Appropriate access restrictions.
- Environment-specific logging.

Reference:

`enviroments/README.md`

## 7. Deployment Infrastructure

Render is the documented hosting target.

### Deployment responsibilities

- Backend hosting.
- Frontend hosting.
- Background worker hosting.
- Scheduled jobs where required.
- Environment configuration.
- Health checks.
- Release management.
- Deployment history.
- Rollback.

### Deployment lifecycle

```text
GitHub
   |
   v
CI Validation
   |
   v
Code Review
   |
   v
Staging
   |
   v
Acceptance Testing
   |
   v
Release Approval
   |
   v
Production
   |
   v
Monitoring
```

Reference:

`deployment/README.md`

## 8. Database Infrastructure

The documented database target is MySQL / InnoDB.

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
- Appropriate indexes.
- Foreign key integrity.
- Transaction management.
- Connection pooling.
- Migration control.
- Backup verification.
- Query performance monitoring.

Reference:

`database/README.md`

## 9. Backup and Recovery Infrastructure

Database recovery is a critical infrastructure requirement.

### Documented components

| File | Responsibility |
|—|—|
| `backup/README.md` | Backup architecture |
| `backup/mysql-backup.sh` | MySQL backup |
| `backup/restore-mysql.sh` | MySQL restore |
| `backup/restore-drill.md` | Recovery testing |

### Initial planning targets

| Metric | Proposed target |
|—|—:|
| RPO | 24 hours |
| RTO | 4 hours |
| Backup frequency | Daily |
| Local retention | 14 days |
| Restore drill | Monthly |

These are planning recommendations, not measured recovery capabilities.

### Recovery principles

- Verify backup integrity.
- Protect backup credentials.
- Use isolated restore testing.
- Preserve financial records.
- Record recovery operations.
- Avoid unapproved production restoration.

Important: The documented restore script has limitations when redirecting dumps containing an embedded database name. Do not treat it as a verified arbitrary-database restore solution.

Reference:

`backup/README.md`

## 10. Monitoring Infrastructure

Monitoring provides visibility into application and infrastructure health.

### Monitoring areas

- Application availability.
- API response time.
- HTTP error rates.
- Database connections.
- Database query performance.
- Worker health.
- Queue backlog.
- Resource utilization.
- Backup freshness.
- Domain and TLS health.

### Health endpoints

Recommended endpoint conventions:

```text
/health
/health/live
/health/ready
/health/dependencies
```

Only configure endpoints that are implemented.

### Alerting

Alerts should be classified according to severity and operational impact.

Reference:

`monitoring/README.md`

## 11. Queue and Worker Infrastructure

Background processing supports asynchronous platform operations.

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
- Queue monitoring.
- Failure recovery.
- Database connection budgeting.

No specific queue provider is confirmed in the current architecture documentation.

References:

```text
queues/README.md
queues/retry-policy.md
queues/dead-letter-policy.md
queues/worker-scaling.md
```

## 12. Cloudflare Infrastructure

Cloudflare is the documented DNS and edge platform.

Potential responsibilities:

- DNS management.
- HTTPS configuration.
- Edge security.
- Routing.
- Caching.
- Traffic protection.
- Worker-based functionality where separately implemented.

### Domain structure

Potential hostnames:

```text
medorbits.in
www.medorbits.in
api.medorbits.in
staging.medorbits.in
staging-api.medorbits.in
```

These are proposed hostnames, not verified DNS records.

### Important compatibility requirement

A Node.js/Express application hosted on Render does not automatically become a Cloudflare Worker.

Any Worker deployment requires a separately compatible entry point and deployment configuration.

Reference:

`cloudflare/README.md`

## 13. Security Architecture

Security controls must cover the entire infrastructure.

### Application security

- Authentication.
- Authorization.
- Input validation.
- Rate limiting.
- Secure sessions.
- Safe file uploads.
- Error sanitization.
- Audit logging.

### Infrastructure security

- Restricted platform access.
- Secure environment variables.
- Database network controls.
- HTTPS.
- Dependency security reviews.
- Backup protection.
- Deployment access controls.

### Sensitive information

Protect:

- Student information.
- Identity documents.
- Admission applications.
- Payment references.
- Administrative credentials.
- Private business information.

Never expose sensitive information in public logs or frontend assets.

## 14. Storage Architecture

Persistent data must be stored in an appropriate durable service.

Potential storage categories:

| Data | Storage responsibility |
|—|—|
| Relational records | MySQL |
| Document files | Protected object or persistent storage |
| Application logs | Approved logging destination |
| Backups | Protected backup destination |
| Temporary processing files | Temporary application storage |

Do not assume Render’s temporary filesystem is persistent.

Document storage must include authorization, retention, and recovery controls.

## 15. Networking and Connectivity

Infrastructure communication must be controlled.

Requirements:

- HTTPS for public application traffic.
- Restricted database access.
- Secure external API connections.
- Environment-specific network configuration.
- CORS restrictions.
- Appropriate request timeouts.
- Connection pooling.
- No unnecessary public administrative endpoints.

Never expose internal services without an explicit security review.

## 16. Release and Change Management

All significant infrastructure changes should be documented.

Examples:

- Runtime upgrades.
- Database migrations.
- Render service changes.
- Cloudflare DNS changes.
- Environment variable changes.
- Worker scaling changes.
- Backup configuration changes.
- Monitoring changes.

### Change management requirements

1. Describe the change.
2. Identify affected components.
3. Assess risk.
4. Obtain required approval.
5. Test in staging.
6. Apply the change.
7. Validate results.
8. Record the outcome.
9. Maintain a rollback plan.

## 17. Disaster Recovery

Disaster recovery planning must consider:

- Application outage.
- Database failure.
- Data corruption.
- Credential compromise.
- Hosting outage.
- DNS failure.
- Storage failure.
- Worker processing failure.
- Security incident.

### Recovery priorities

1. Contain the incident.
2. Protect data integrity.
3. Restore critical services.
4. Validate database consistency.
5. Reconcile financial transactions.
6. Verify user workflows.
7. Restore normal operations.
8. Document root cause.

Reference:

`deployment/rollback.md`

## 18. Infrastructure Operational Checklist

### Hosting

- [ ] Correct repository configured.
- [ ] Render services verified.
- [ ] Runtime version verified.
- [ ] Build and start commands verified.
- [ ] Environment variables secured.

### Database

- [ ] MySQL provisioned.
- [ ] Access restricted.
- [ ] Migrations controlled.
- [ ] Backups verified.
- [ ] Recovery procedure reviewed.

### Security

- [ ] HTTPS active.
- [ ] Secrets protected.
- [ ] Access permissions reviewed.
- [ ] Database exposure restricted.
- [ ] Sensitive logs protected.

### Monitoring

- [ ] Health endpoints implemented.
- [ ] Monitoring configured.
- [ ] Alerts reviewed.
- [ ] Worker health monitored.
- [ ] Backup status monitored.

### Recovery

- [ ] Rollback documented.
- [ ] Backup restore tested.
- [ ] Recovery ownership assigned.
- [ ] Incident records maintained.

## 19. Infrastructure Documentation Index

| Directory / File | Responsibility |
|—|—|
| `INFRASTRUCTURE.md` | Central infrastructure architecture |
| `deployment/` | Application deployment |
| `enviroments/` | Environment configuration |
| `database/` | Database infrastructure |
| `backup/` | Backup and recovery |
| `monitoring/` | Monitoring and alerting |
| `queues/` | Background processing |
| `cloudflare/` | DNS and edge configuration |

## 20. Implementation Status

This document describes the intended MedOrbits Global infrastructure architecture.

It does not confirm that:

- Every listed directory or file exists.
- All Render services are deployed.
- Production MySQL is provisioned.
- Queue infrastructure is operational.
- Cloudflare Worker deployment is active.
- Monitoring integrations are enabled.
- Off-site backups are configured.
- Disaster recovery has been tested.
- All proposed security controls are implemented.

Maintain implementation status using verified infrastructure evidence.

## 21. Recommended Implementation Roadmap

### Phase 1 — Foundation

- Verify repository structure.
- Standardize environment configuration.
- Establish local development.
- Configure database connectivity.
- Review secret management.

### Phase 2 — Deployment

- Configure Render services.
- Deploy backend.
- Deploy frontend.
- Establish staging.
- Validate production deployment.

### Phase 3 — Data Protection

- Verify MySQL backups.
- Implement safe restore procedures.
- Test isolated restoration.
- Review data retention.

### Phase 4 — Observability

- Implement health endpoints.
- Configure structured logging.
- Establish monitoring.
- Configure alerting.

### Phase 5 — Background Processing

- Select queue provider.
- Implement queue adapters.
- Deploy workers.
- Configure retries and dead-letter handling.

### Phase 6 — Resilience

- Test rollback.
- Conduct restore drills.
- Validate incident procedures.
- Review production recovery targets.

—

## 22. Infrastructure Governance

Infrastructure changes must follow the approved engineering and operational policies.

| Area | Review frequency |
|—|—|
| Environment configuration | On change |
| Deployment configuration | Before releases |
| Database infrastructure | Monthly |
| Backup integrity | According to backup schedule |
| Recovery procedures | Monthly drill |
| Monitoring and alerting | Monthly |
| Access permissions | Periodically and on personnel changes |
| Security configuration | Regularly and after incidents |
| Capacity planning | Monthly or as demand changes |

—

**Maintainer:** MedOrbits Global Engineering  
**Infrastructure Owner:** Engineering / Operations  
**Runtime:** Node.js >=20  
**Backend:** Express  
**Database:** MySQL / InnoDB  
**Hosting Target:** Render  
**DNS / Edge:** Cloudflare  
**Source Control:** GitHub  
**Review Frequency:** Monthly and after major architecture changes
