# MedOrbits Global — Cloudflare Infrastructure

**Directory:** `/infrastructure/cloudflare/`  
**Platform:** Cloudflare  
**Configuration:** Wrangler  
**Document Version:** 1.0.0  
**Status:** Infrastructure documentation and deployment baseline

—

## 1. Purpose

This directory contains configuration and operational documentation for deploying and managing MedOrbits Global infrastructure on Cloudflare.

The infrastructure is intended to support:

- API routing and edge delivery.
- Secure application access.
- DNS and domain management.
- Web application performance.
- Traffic filtering and rate limiting.
- Edge observability.
- Development, staging, and production deployments.
- Future integration with Cloudflare KV, R2, D1, and Queues.

Cloudflare configuration must remain separate from application business logic, database credentials, and private environment variables.

## 2. Directory Structure

```text
infrastructure/
└── cloudflare/
    ├── README.md
    ├── wrangler.toml
    ├── .gitignore
    ├── deployments/
    │   └── README.md
    ├── dns/
    │   └── README.md
    ├── security/
    │   └── README.md
    ├── monitoring/
    │   └── README.md
    └── scripts/
        └── README.md
```

The additional directories are organizational recommendations. Create them when their corresponding configuration or operational files are implemented.

## 3. Cloudflare Architecture

The intended high-level architecture is:

```text
                    Internet
                       |
                       v
              Cloudflare DNS / CDN
                       |
                       v
              WAF / Security Rules
                       |
                       v
              Cloudflare Edge
                       |
             +———+———+
             |                   |
             v                   v
        Web Application       API Worker
             |                   |
             v                   v
       Frontend Hosting     Backend Services
                                 |
                    +————+————+
                    |            |            |
                    v            v            v
                 Database     Storage      Queues
```

This is a logical architecture, not a statement that every component is currently provisioned or deployed.

## 4. Domain Configuration

Primary domain:

```text
medorbits.in
```

Expected application endpoints:

| Hostname | Intended purpose |
|—|—|
| `medorbits.in` | Main website |
| `www.medorbits.in` | Website alias |
| `api.medorbits.in` | API endpoint |
| `staging.medorbits.in` | Staging website |
| `staging-api.medorbits.in` | Staging API, if required |

Configure DNS records in the Cloudflare dashboard after verifying the origin hosting provider and deployment architecture.

### DNS requirements

- Enable HTTPS.
- Configure appropriate proxy status.
- Avoid conflicting DNS records.
- Verify origin connectivity.
- Use restrictive access rules for administrative services.
- Configure DNSSEC where supported.
- Review CAA records before enforcing certificate restrictions.

Do not create DNS records using guessed IP addresses or unverified origin hostnames.

## 5. Wrangler Configuration

Main configuration:

```text
/infrastructure/cloudflare/wrangler.toml
```

The configuration defines:

- Worker name.
- Worker entry point.
- Compatibility date.
- Runtime compatibility flags.
- Development environment.
- Staging environment.
- Production environment.
- Environment variables.
- Observability.
- Worker route.
- CPU execution limit.

Before deployment, verify that the configured Worker entry point exists.

Example:

```toml
name = “medorbits-api”
main = “../../src/worker.js”
compatibility_date = “2026-12-19”
```

The Worker entry point must implement a valid Cloudflare Worker interface. An ordinary Express application cannot automatically run as a Cloudflare Worker without an appropriate compatibility or adaptation layer.

## 6. Environment Separation

MedOrbits should maintain separate environments.

| Environment | Purpose | Deployment |
|—|—|—|
| Development | Local development and testing | Manual or CI |
| Staging | Pre-production validation | Controlled |
| Production | Live application traffic | Protected deployment |

### Environment rules

Development:

- Debug logging permitted.
- Test accounts and test data.
- Relaxed rate limits only where safe.
- No production credentials.

Staging:

- Production-like configuration.
- Restricted access where appropriate.
- Test integrations.
- No uncontrolled production data exposure.

Production:

- Restricted deployment permissions.
- Encrypted secrets.
- Rate limiting enabled.
- Monitoring enabled.
- No debug logging.
- Controlled rollback procedure.

## 7. Secrets Management

Never commit private credentials to Git.

Use Wrangler secrets for sensitive values.

Examples:

```bash
npx wrangler secret put DATABASE_URL —env production

npx wrangler secret put SESSION_SECRET —env production

npx wrangler secret put API_KEY —env production
```

Potential secrets include:

| Secret | Purpose |
|—|—|
| `DATABASE_URL` | Database connection |
| `SESSION_SECRET` | Session signing |
| `JWT_SECRET` | Token signing, if used |
| `AI_API_KEY` | AI provider authentication |
| `PAYMENT_SECRET_KEY` | Payment provider authentication |
| `STORAGE_SECRET` | External storage authentication |

Only configure secrets that the deployed Worker actually requires.

Never:

- Put credentials in `wrangler.toml`.
- Commit `.env` files.
- Print secrets in deployment logs.
- Expose server credentials in frontend variables.
- Reuse development credentials in production.

## 8. Security Requirements

Cloudflare security configuration should follow these principles.

### Application security

- Enforce HTTPS.
- Validate incoming requests.
- Apply strict CORS policies.
- Protect authentication endpoints.
- Use rate limiting.
- Validate request payloads.
- Apply appropriate security headers.
- Restrict administrative endpoints.
- Avoid exposing internal service details.

### API security

Recommended API protections:

- Authentication and authorization.
- Request size limits.
- Input validation.
- Abuse prevention.
- IP-based controls where appropriate.
- API versioning.
- Request correlation IDs.
- Safe error responses.

CORS is not an authentication mechanism. Sensitive API operations must independently enforce authorization.

### Healthcare and education data

MedOrbits may process student records, identity documents, educational applications, and other sensitive information.

Therefore:

- Do not log document contents.
- Do not expose personal information in URLs.
- Restrict access to uploaded documents.
- Use short-lived access links where appropriate.
- Apply least-privilege access controls.
- Establish appropriate retention and deletion procedures.
- Review applicable Indian data-protection requirements before production use.

## 9. Cloudflare Resource Bindings

Additional Cloudflare resources may be integrated as the architecture develops.

| Resource | Intended use | Status |
|—|—|—|
| Workers | Edge application execution | Configuration baseline |
| KV | Lightweight key-value storage | Not confirmed |
| R2 | Object and document storage | Not confirmed |
| D1 | SQLite-based database | Not confirmed |
| Queues | Asynchronous job processing | Not confirmed |
| Durable Objects | Stateful coordination | Not confirmed |
| Analytics Engine | Application analytics | Not confirmed |

Do not add resource bindings until the resource exists and its identifiers have been verified.

### Resource selection guidance

- Use the existing application database as the authoritative system of record unless a deliberate migration is approved.
- Do not migrate relational application data to D1 simply because it is available.
- Use R2 only after defining document access, retention, encryption, and deletion requirements.
- Use Queues only after selecting and implementing the corresponding worker processing architecture.
- Use KV for suitable low-latency key-value use cases, not as a replacement for transactional relational data.

## 10. Deployment

### Prerequisites

Install Node.js and npm, then install Wrangler in the project development environment.

```bash
npm install —save-dev wrangler
```

Authenticate:

```bash
npx wrangler login
```

Check the installed version:

```bash
npx wrangler —version
```

Validate the configuration and entry point before deploying.

### Local development

```bash
npx wrangler dev —env development
```

### Development deployment

```bash
npx wrangler deploy —env development
```

### Staging deployment

```bash
npx wrangler deploy —env staging
```

### Production deployment

```bash
npx wrangler deploy —env production
```

Production deployments should be performed only after successful staging validation and approval.

## 11. CI/CD Integration

A future CI/CD workflow should perform:

1. Dependency installation.
2. Linting.
3. Unit tests.
4. Type checking, where applicable.
5. Worker build validation.
6. Wrangler configuration validation.
7. Staging deployment.
8. Staging smoke tests.
9. Production approval.
10. Production deployment.
11. Post-deployment health checks.

Production credentials must be stored in protected CI/CD secrets.

Never expose deployment tokens in workflow logs.

## 12. Observability and Monitoring

Monitor:

- Worker request volume.
- Error rates.
- HTTP response codes.
- CPU execution time.
- Request latency.
- Authentication failures.
- Rate-limit events.
- Deployment failures.
- External service failures.

### Suggested alert conditions

| Metric | Suggested alert |
|—|—|
| HTTP 5xx rate | Sustained abnormal increase |
| API latency | Sustained threshold breach |
| Worker errors | Unexpected increase |
| Authentication failures | Suspicious activity |
| CPU usage | Approaching configured limit |
| Deployment | Failed production deployment |

Thresholds should be established using actual traffic and baseline measurements rather than assumed values.

## 13. Rollback Strategy

Before production deployment:

- Record the previous successful deployment.
- Verify the new deployment in staging.
- Confirm database compatibility.
- Confirm environment variables and secrets.
- Prepare a rollback decision process.

Example:

```bash
npx wrangler deployments list —env production
```

Rollback should use a verified previous deployment through the supported Wrangler deployment rollback workflow.

A Worker rollback does not automatically reverse database migrations or external data changes. Database changes must have their own recovery plan.

## 14. Configuration Validation Checklist

Before deployment:

- [ ] Cloudflare account access verified.
- [ ] Domain zone verified.
- [ ] Wrangler installed.
- [ ] Worker entry point exists.
- [ ] Worker runtime compatibility checked.
- [ ] Environment configuration reviewed.
- [ ] Route ownership verified.
- [ ] Required secrets configured.
- [ ] No secrets committed to Git.
- [ ] CORS origins verified.
- [ ] Staging deployment tested.
- [ ] API smoke tests passed.
- [ ] Logging and monitoring reviewed.
- [ ] Rollback procedure documented.

## 15. Operational Commands

```bash
# Authenticate
npx wrangler login

# Check Wrangler version
npx wrangler —version

# Run local development server
npx wrangler dev —env development

# Deploy development
npx wrangler deploy —env development

# Deploy staging
npx wrangler deploy —env staging

# Deploy production
npx wrangler deploy —env production

# List production deployments
npx wrangler deployments list —env production

# View Worker logs
npx wrangler tail —env production
```

Always verify command availability against the installed Wrangler version.

## 16. Git and Credential Hygiene

The Cloudflare infrastructure directory should contain:

- Non-sensitive configuration.
- Deployment documentation.
- DNS documentation.
- Security policies.
- Monitoring guidance.
- Operational scripts without embedded credentials.

It must not contain:

- Cloudflare API tokens.
- Account passwords.
- Private keys.
- Production `.env` files.
- Database passwords.
- Payment credentials.
- Unredacted incident exports.

Use the repository’s root `.gitignore` and directory-specific ignore rules consistently.

## 17. Production Readiness

The following items require verification before describing the Cloudflare infrastructure as production-ready:

| Area | Requirement |
|—|—|
| Worker | Valid entry point and successful deployment |
| DNS | Correct records and origin routing |
| TLS | HTTPS and certificate validation |
| Security | WAF, access rules, and rate limits |
| Secrets | Encrypted and environment-specific |
| API | Authentication and authorization |
| Monitoring | Logs, alerts, and error visibility |
| CI/CD | Protected deployment workflow |
| Recovery | Verified rollback process |
| Compliance | Privacy and retention review |

## 18. Implementation Status

This directory documents the intended Cloudflare deployment baseline.

The existence of `wrangler.toml` does not establish that:

- A Worker has been deployed.
- The domain has been connected.
- DNS records are configured.
- WAF rules are active.
- KV, R2, D1, or Queues resources exist.
- Production secrets are configured.
- CI/CD deployment is operational.

Update this section as each capability is implemented and verified.

## 19. Recommended Next Steps

1. Confirm whether Cloudflare will host only DNS/CDN or also the API.
2. Verify the actual Worker entry point.
3. Confirm the existing backend deployment architecture.
4. Configure the Cloudflare zone and API hostname.
5. Provision only the required Cloudflare resources.
6. Validate development and staging deployments.
7. Implement protected CI/CD deployment.
8. Complete production security and recovery checks.

—

**Maintainer:** MedOrbits Global Engineering  
**Configuration file:** `wrangler.toml`  
**Review frequency:** Before major infrastructure changes and production releases.
