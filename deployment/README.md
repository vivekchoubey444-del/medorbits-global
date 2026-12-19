# MedOrbits Global — Deployment

**Document:** Deployment Guide  
**File:** `deployment/README.md`  
**Version:** 1.0.0  
**Environment:** Development, Staging and Production  
**Runtime:** Node.js 22+  
**Containerization:** Docker  
**Gateway:** Nginx

—

## 1. Purpose

The `deployment/` directory contains configuration templates, deployment scripts, infrastructure settings, health-check utilities and operational records used to deploy and maintain MedOrbits Global.

It provides a consistent structure for:

- Application deployment.
- Production environment configuration.
- Docker image creation and startup.
- Nginx reverse proxy configuration.
- Application health verification.
- Deployment status tracking.
- Release history management.
- Incident recording.
- Rollback documentation.
- Monitoring and operational maintenance.

Deployment configuration must remain consistent with the actual application architecture and infrastructure.

—

## 2. Directory Structure

```text
deployment/
│
├── README.md
│
├── Dockerfile
├── entrypoint.sh
│
├── .env.example
├── .env.sample
├── production.env.example
├── .gitignore
│
├── health-check.py
│
├── nginx.conf
├── nginx-compose.conf
├── nginx-api-proxy.conf
│
└── status/
    ├── README.md
    ├── deployment-status.json
    ├── health-report.json
    ├── incident-log.json
    ├── release-history.json
    └── rollback-history.json
```

This is the intended deployment directory layout. Optional files and integrations should be added only when implemented.

—

## 3. Deployment Architecture

The intended production request flow is:

```text
                    Internet
                       |
                       v
                Domain / DNS
                       |
                       v
                 HTTPS / TLS
                       |
                       v
                  NGINX
                 /     \
                /       \
               v         v
          Frontend      Backend
          web:3000      api:4000
                           |
             +-————+-————+
             |             |             |
             v             v             v
          Database      File Storage   External APIs
```

### Architecture responsibilities

| Component | Responsibility |
|—|—|
| DNS | Domain resolution |
| TLS | HTTPS encryption |
| Nginx | Reverse proxy and gateway |
| Frontend | User interface |
| Backend | API and application logic |
| Database | Persistent structured data |
| File storage | Uploaded documents and assets |
| Health checks | Application availability verification |
| Status records | Deployment and operational history |

**Architecture warning:** The Nginx configurations currently reference `web:3000` and `api:4000`. The earlier application Docker configuration uses port `3000`. Confirm the actual Docker Compose services, internal ports and networks before production deployment.

Do not load `nginx.conf` and `nginx-compose.conf` as two competing main configurations. Select the configuration appropriate to the chosen deployment topology.

—

## 4. Requirements

### Runtime

- Node.js 22 or newer.
- npm compatible with the repository lockfile.
- Docker Engine.
- Docker Compose plugin.
- Nginx, if deployed separately.
- Python 3.9 or newer for `health-check.py`.

### Infrastructure

Production infrastructure should provide:

- A configured domain.
- Valid TLS certificates.
- Persistent database storage.
- Persistent document storage.
- Secure environment-variable management.
- Application logs.
- Backup and recovery procedures.
- Health monitoring.
- Restricted administrative access.

—

## 5. Environment Configuration

Environment templates:

| File | Purpose |
|—|—|
| `.env.example` | General environment variable reference |
| `.env.sample` | Illustrative local-development configuration |
| `production.env.example` | Production environment template |
| `.gitignore` | Prevents sensitive and generated files from being committed |

### Local development

Copy the sample template:

```bash
cp deployment/.env.sample deployment/.env
```

Configure the actual variables required by the application.

### Production

Create a production environment file from the template:

```bash
cp deployment/production.env.example deployment/production.env
```

Populate it using real production infrastructure values.

Never commit `production.env`.

### Secret management

Production secrets must be stored in a secure deployment-provider secret manager wherever possible.

Examples include:

- Database passwords.
- Session secrets.
- JWT signing keys.
- Payment gateway secrets.
- Email credentials.
- Object storage credentials.
- AI provider API keys.
- Webhook signing secrets.

Never expose server-side secrets through frontend variables such as `VITE_*`.

—

## 6. Docker Deployment

The Dockerfile defines the application container build.

### Build

From the repository root:

```bash
docker build \
  -f deployment/Dockerfile \
  -t medorbits:latest \
  .
```

### Run

The following is a basic application-container example. Supply the environment variables and persistent volumes required by the actual application.

```bash
docker run -d \
  —name medorbits-app \
  —restart unless-stopped \
  —env-file deployment/production.env \
  -p 3000:3000 \
  medorbits:latest
```

### Inspect

```bash
docker ps
docker logs -f medorbits-app
docker inspect medorbits-app
```

### Stop

```bash
docker stop medorbits-app
```

### Remove

```bash
docker rm medorbits-app
```

Do not remove production containers or volumes without confirming the recovery and data-retention implications.

—

## 7. Container Startup

`entrypoint.sh` is responsible for validating the runtime environment and starting the application.

Expected responsibilities:

- Validate the Node.js runtime.
- Validate the application directory.
- Validate the application entrypoint.
- Check required configuration.
- Apply restrictive default file permissions.
- Support graceful process replacement.
- Forward container termination signals.
- Allow explicit command overrides.

The entrypoint should finish by executing the application process using `exec`.

This allows Docker to manage the Node.js process directly.

—

## 8. Nginx Configuration

The deployment directory contains three Nginx configuration files.

| File | Purpose |
|—|—|
| `nginx.conf` | Standalone main Nginx configuration |
| `nginx-compose.conf` | Nginx configuration intended for a Compose-based gateway |
| `nginx-api-proxy.conf` | Reusable API proxy configuration snippet |

### Important configuration requirements

- Define valid upstream services.
- Match upstream ports to actual container ports.
- Configure the correct Docker network.
- Configure request-size limits.
- Preserve forwarding headers.
- Configure WebSocket support if required.
- Apply API rate limiting.
- Block access to sensitive files.
- Avoid caching authenticated API responses.
- Configure suitable proxy timeouts.

### Validate Nginx

```bash
nginx -t
```

For a running container:

```bash
docker exec medorbits-nginx nginx -t
```

Reload after successful validation:

```bash
docker exec medorbits-nginx nginx -s reload
```

Replace `medorbits-nginx` with the actual container name.

—

## 9. Health Checks

The deployment health-check utility is:

```text
deployment/health-check.py
```

Default application health endpoint:

```text
/api/health
```

Default local URL:

```text
http://127.0.0.1:3000/api/health
```

### Run a health check

```bash
python deployment/health-check.py
```

### Check a custom endpoint

```bash
python deployment/health-check.py \
  —url https://medorbits.in/api/health
```

### JSON output

```bash
python deployment/health-check.py —json
```

### Generate a report

```bash
python deployment/health-check.py \
  —report deployment/status/health-report.json
```

The utility verifies HTTP availability and response information. It does not independently prove that every application dependency is healthy.

The backend health endpoint must implement its own dependency checks.

### Health and readiness distinction

| Endpoint | Responsibility |
|—|—|
| `/gateway-health` | Nginx gateway liveness |
| `/gateway-ready` | Gateway readiness based on the configured backend check |
| `/api/health` | Backend application health |

The current readiness design checks the backend API, not the frontend.

—

## 10. Deployment Status Records

Operational JSON files are maintained in:

```text
deployment/status/
```

| File | Purpose |
|—|—|
| `deployment-status.json` | Current deployment state |
| `health-report.json` | Health-check reports |
| `incident-log.json` | Incident records |
| `release-history.json` | Release records |
| `rollback-history.json` | Rollback records |

These files are structured records, not deployment automation.

An application or deployment pipeline must explicitly update them.

### Status documentation

See:

```text
deployment/status/README.md
```

for the detailed data structures, lifecycle definitions and maintenance policies.

—

## 11. Production Deployment Procedure

Use the following sequence as a deployment checklist.

### Phase 1 — Pre-deployment

- [ ] Confirm the release version.
- [ ] Confirm the source-control commit.
- [ ] Review application changes.
- [ ] Validate dependencies.
- [ ] Review security-sensitive changes.
- [ ] Confirm database compatibility.
- [ ] Confirm required environment variables.
- [ ] Confirm backup availability.
- [ ] Confirm rollback strategy.

### Phase 2 — Build

- [ ] Install dependencies from the lockfile.
- [ ] Run application validation.
- [ ] Build the frontend.
- [ ] Build the Docker image.
- [ ] Verify the container entrypoint.
- [ ] Check the image configuration.

### Phase 3 — Deploy

- [ ] Apply approved environment configuration.
- [ ] Deploy the intended release.
- [ ] Confirm container startup.
- [ ] Confirm network connectivity.
- [ ] Confirm database connectivity.
- [ ] Confirm storage connectivity.
- [ ] Confirm gateway routing.

### Phase 4 — Verify

- [ ] Validate the Nginx configuration.
- [ ] Run the application health check.
- [ ] Verify the public website.
- [ ] Verify API responses.
- [ ] Verify authentication.
- [ ] Verify document access controls.
- [ ] Verify critical user workflows.
- [ ] Review application logs.

### Phase 5 — Record

- [ ] Update deployment status.
- [ ] Record the release.
- [ ] Record deployment verification.
- [ ] Record any incidents.
- [ ] Confirm monitoring and alerting.

A deployment must not be marked successful merely because the container started.

—

## 12. Database Migrations

Database migrations must be managed separately from application container startup unless a controlled migration process is explicitly implemented.

Production policy:

- Back up before high-risk migrations.
- Review migration scripts.
- Test against a representative staging database.
- Use an approved migration process.
- Avoid destructive schema changes without a recovery plan.
- Verify database compatibility with the application release.
- Record migration identifiers and results.

Do not enable automatic database synchronization in production without an explicitly reviewed migration strategy.

Recommended production settings:

```dotenv
DB_AUTO_MIGRATE=false
DB_SYNCHRONIZE=false
DB_LOGGING=false
```

—

## 13. Release Management

Each production release should have:

- Unique release ID.
- Application version.
- Source-control commit.
- Build identifier.
- Deployment environment.
- Deployment timestamp.
- Change summary.
- Database migration details.
- Test results.
- Approval information.
- Health verification results.
- Rollback reference, if applicable.

Release records belong in:

```text
deployment/status/release-history.json
```

Suggested release identifier:

```text
MO-REL-YYYY-NNNN
```

The release-history JSON file records release information; it does not perform deployments.

—

## 14. Rollback Procedure

Rollback should restore a previously verified application release when the current deployment is unsafe or unsuccessful.

### General procedure

1. Identify the affected release.
2. Confirm the incident and impact.
3. Identify the last known good release.
4. Verify image and artifact availability.
5. Review database compatibility.
6. Obtain required approval.
7. Restore the application release.
8. Run health checks.
9. Verify critical workflows.
10. Record the rollback result.

### Database safety

Application rollback and database rollback are separate operations.

Do not automatically reverse database migrations or restore database backups as part of an application rollback.

Database recovery must be separately assessed and approved.

Record rollback events in:

```text
deployment/status/rollback-history.json
```

—

## 15. Incident Management

Production incidents should be recorded with:

- Incident ID.
- Severity.
- Affected services.
- Detection timestamp.
- Impact summary.
- Incident owner.
- Investigation notes.
- Root cause.
- Resolution.
- Follow-up actions.

Incident records belong in:

```text
deployment/status/incident-log.json
```

Suggested incident identifier:

```text
MO-INC-YYYY-NNNN
```

Never place passwords, authentication tokens, personal documents or unnecessary personal information in incident logs.

—

## 16. Monitoring and Logging

Production monitoring should cover:

### Application

- Process availability.
- API response status.
- Request latency.
- Error rate.
- Authentication failures.
- Background job failures.

### Infrastructure

- CPU utilization.
- Memory utilization.
- Disk capacity.
- Container restarts.
- Network connectivity.
- TLS certificate expiry.

### Database

- Connection availability.
- Connection pool usage.
- Query failures.
- Slow queries.
- Storage utilization.
- Backup completion.

### Security

- Repeated failed authentication.
- Suspicious request patterns.
- Rate-limit events.
- Unauthorized document access.
- Unexpected administrative activity.

Logs should use structured formats where practical.

Do not log passwords, tokens, payment secrets or full sensitive document contents.

—

## 17. Backup and Recovery

Production backup policy should cover:

- Database backups.
- Uploaded documents.
- Application configuration.
- Required deployment metadata.
- Encryption keys and recovery procedures, stored separately and securely.

Define:

- Backup frequency.
- Retention period.
- Encryption.
- Storage location.
- Access restrictions.
- Recovery objectives.
- Restoration verification.

A backup is not considered reliable until restoration has been tested.

—

## 18. Security Requirements

Production deployment must follow these minimum controls:

- Use HTTPS.
- Use secure cookies.
- Use strong, unique secrets.
- Restrict database network access.
- Restrict administrative endpoints.
- Enforce authentication and authorization.
- Validate uploaded files.
- Restrict file sizes and MIME types.
- Apply API rate limiting.
- Configure secure HTTP headers.
- Keep dependencies updated.
- Monitor security events.
- Keep backups encrypted.
- Prevent public access to internal deployment records.

Do not expose internal health reports, incident logs, deployment configuration or environment files through public static routes.

—

## 19. Maintenance

Routine maintenance should include:

| Frequency | Activity |
|—|—|
| Daily | Review application errors and availability |
| Daily | Check critical background jobs |
| Weekly | Review security and dependency alerts |
| Weekly | Verify backup completion |
| Monthly | Review access permissions |
| Monthly | Test restoration procedures |
| Monthly | Review release and incident records |
| Quarterly | Review disaster recovery procedures |

Adjust maintenance frequency according to actual operational risk and service requirements.

—

## 20. Troubleshooting

### Container exits during startup

Inspect:

```bash
docker logs medorbits-app
```

Check:

- Node.js runtime version.
- Entrypoint permissions.
- Application entrypoint path.
- Required environment variables.
- Application syntax and startup errors.

### API returns 502 Bad Gateway

Check:

- Backend container status.
- Nginx upstream service name.
- Internal application port.
- Docker network connectivity.
- Backend startup logs.

### Health check fails

Check:

- `/api/health` route.
- Application process availability.
- Port configuration.
- Health-check timeout.
- Actual HTTP response.

### Database connection fails

Check:

- Database service availability.
- Database host and port.
- Credentials.
- TLS configuration.
- Firewall and network access.
- Database connection limits.

### Uploaded documents disappear

Check:

- Storage driver.
- Persistent volume configuration.
- Container mount paths.
- File permissions.
- Object storage configuration.

—

## 21. Operational Policies

1. Production credentials must never be committed.
2. Production database migrations require review.
3. Every release must be identifiable.
4. Deployment success requires verification.
5. Rollbacks require database compatibility review.
6. Incident records must be auditable.
7. Sensitive operational data must remain private.
8. Backups must be periodically restored and tested.
9. Infrastructure configuration must match the actual deployment topology.
10. Generated status records must not be treated as proof of automated monitoring.

—

## 22. Configuration Consistency

Before production deployment, verify consistency across:

| Configuration | Must match |
|—|—|
| `Dockerfile` | Node runtime and application entrypoint |
| `entrypoint.sh` | Runtime variables and startup behavior |
| `production.env.example` | Actual application environment variable names |
| `nginx.conf` | Actual service names, ports and networks |
| `nginx-compose.conf` | Compose topology |
| `nginx-api-proxy.conf` | Backend upstream and proxy settings |
| `health-check.py` | Actual backend health endpoint |
| `docker-compose.yml` | Container services, ports, volumes and networks |
| `status/*.json` | Actual deployment and operational records |

Do not assume that all documented features are implemented. Verify the corresponding application code and infrastructure before enabling them.

—

## 23. Completion Checklist

- [ ] Docker build succeeds.
- [ ] Application starts correctly.
- [ ] Production environment is configured.
- [ ] Database connectivity is verified.
- [ ] Persistent storage is configured.
- [ ] Nginx configuration passes validation.
- [ ] TLS is configured.
- [ ] Public website is accessible.
- [ ] API health check succeeds.
- [ ] Authentication works.
- [ ] File upload and access controls work.
- [ ] Backups are configured.
- [ ] Monitoring is active.
- [ ] Release history is updated.
- [ ] Rollback procedure is documented.
- [ ] Security review is complete.

—

## 24. Document Maintenance

**Owner:** MedOrbits Global Engineering / DevOps

**Document type:** Deployment and Operations Guide

**Review triggers:**

- Infrastructure changes.
- Docker configuration changes.
- Nginx routing changes.
- Application runtime upgrades.
- Database provider changes.
- Production security changes.
- Deployment process changes.
- Disaster recovery policy changes.

This document should be updated whenever the deployment architecture changes.

—

**End of Document**
