# MedOrbits Global — Environment Security Policy

**Document ID:** MO-SEC-ENV-001  
**Version:** 2.0.0  
**Status:** Proposed policy  
**Classification:** Internal Engineering & Security Policy  
**Owner:** MedOrbits Engineering & Security  
**Effective Date:** 2026-12-13  
**Review Frequency:** Quarterly and after significant security incidents  
**Supersedes:** MO-SEC-ENV-001 v1.0.0

—

## 1. Purpose

This policy establishes mandatory security requirements for managing application environments, configuration variables, credentials, secrets, and deployment-specific settings across MedOrbits Global.

Its objectives are to:

- Prevent unauthorized access to application environments.
- Protect credentials and sensitive configuration.
- Separate development, testing, staging, and production systems.
- Prevent accidental exposure of secrets through source code, logs, builds, or deployments.
- Ensure configuration integrity and predictable application behavior.
- Establish secure secret creation, storage, rotation, and revocation procedures.
- Protect database, payment, storage, authentication, and external service integrations.
- Establish secure configuration and deployment practices across the software lifecycle.

## 2. Scope

This policy applies to:

- Web applications and frontend deployments.
- Node.js services and API applications.
- Background workers and scheduled jobs.
- Database and storage integrations.
- Payment gateway integrations.
- Email and notification services.
- Authentication and authorization systems.
- AI and external API integrations.
- CI/CD pipelines and GitHub Actions.
- Docker and containerized environments.
- Hosting providers and infrastructure services.
- Local development environments.
- Build, testing, staging, and production environments.
- Backup, recovery, and disaster-recovery environments.

All employees, developers, maintainers, contractors, and automated systems accessing MedOrbits environments MUST comply.

## 3. Environment Classification

MedOrbits MUST maintain logically separated environments.

| Environment | Purpose | Data classification |
|—|—|—|
| Development | Local implementation and debugging | Synthetic or sanitized |
| Testing | Automated and manual validation | Synthetic or sanitized |
| Staging | Pre-production verification | Synthetic or approved masked data |
| Production | Live application operations | Authorized production data |

### 3.1 Environment separation

Each environment MUST have:

- Its own configuration.
- Its own credentials and secrets.
- Explicitly defined service endpoints.
- Appropriate access controls.
- Environment-specific logging and monitoring.
- Documented deployment and recovery procedures.
- Appropriate database and storage isolation.
- Explicit integration and payment-provider modes.

Production credentials MUST NOT be reused in development, testing, or staging.

Development credentials MUST NOT provide access to production databases or payment systems.

### 3.2 Environment identity

Every service MUST have a clearly identifiable environment.

Environment selection MUST be explicit and validated.

Production MUST NOT silently inherit development or testing configuration.

Applications MUST reject unsupported environment names when the configuration requires a defined environment.

## 4. Runtime and Configuration Baseline

### 4.1 MedOrbits runtime baseline

The root JavaScript application baseline is:

| Component | Requirement |
|—|—|
| Node.js | `>=22.19.0` |
| npm | `>=10.9.0` |
| Package manager | npm |
| Package manager version declaration | `npm@10.9.0` |
| Root module system | ESM |
| Backend framework | Express 4 |
| Frontend workspace | React, TypeScript, and Vite |
| Production mode | `NODE_ENV=production` |
| Database | PostgreSQL |

Service-specific runtime requirements MAY be stricter or different when explicitly declared and approved.

Environment configuration MUST remain compatible with the relevant service’s actual runtime and package manifest.

### 4.2 Configuration management

Application configuration MUST be externalized from application source code.

Configuration SHOULD be supplied through:

- Environment variables.
- Approved hosting-platform configuration.
- CI/CD secret stores.
- Dedicated secret-management services.
- Protected configuration files that are not committed to Git.

Configuration MUST NOT be hardcoded into:

- Application source code.
- Dockerfiles.
- Frontend bundles.
- Public JSON files.
- Static assets.
- Public documentation.
- Build artifacts.
- Container image layers.

### 4.3 Configuration ownership

Each configuration variable MUST have:

- A documented name.
- A clear purpose.
- An expected data type.
- A validation rule.
- A sensitivity classification.
- A default policy.
- An environment applicability statement.
- An owning service or component.
- A rotation requirement where applicable.

Required variables MUST cause startup validation to fail when missing or invalid.

Optional variables MUST have safe, explicitly documented defaults.

Production MUST NOT silently fall back to development configuration.

## 5. Secrets Classification

Secrets MUST be classified according to their security impact.

| Classification | Examples | Handling |
|—|—|—|
| Critical | Database credentials, signing keys, payment secrets | Restricted secret manager |
| High | API tokens, SMTP passwords, webhook secrets | Protected secret store |
| Confidential | Private service endpoints and internal configuration | Restricted access |
| Public | Public website URL and intended public identifiers | Exposable only where necessary |

The following MUST be treated as secrets when they contain credentials or privileged values:

- `DATABASE_URL`.
- `SESSION_SECRET`.
- `JWT_SECRET`.
- JWT signing and verification keys.
- `AI_API_KEY`.
- `RAZORPAY_KEY_SECRET`.
- `RAZORPAY_WEBHOOK_SECRET`.
- Stripe secret and webhook signing keys.
- SMTP passwords and email provider tokens.
- Cloud provider credentials.
- Private registry tokens.
- Administrative access tokens.
- Encryption keys.
- Private certificates.
- Object storage access credentials.
- Database migration credentials.
- Internal service authentication tokens.

Public payment identifiers, such as a provider’s publishable key, are not equivalent to secret keys. They MUST still be exposed only where their intended public use is required.

## 6. Secret Storage Requirements

Secrets MUST be stored in approved secret-management systems.

Approved storage locations may include:

- GitHub Actions secrets and environment secrets.
- Hosting-provider secret configuration.
- Dedicated cloud secret managers.
- Approved infrastructure secret stores.
- Secure local development secret stores.

The following are prohibited:

- Committing secrets to Git.
- Including secrets in source-code comments.
- Embedding credentials in frontend JavaScript.
- Placing secrets in public configuration files.
- Storing credentials in unencrypted documentation.
- Sharing secrets through public issue trackers or pull requests.
- Printing secrets in CI/CD output.
- Including secrets in application error responses.
- Embedding secrets in container image layers.
- Passing long-lived credentials through untrusted build arguments.
- Storing secrets in publicly accessible object storage.

### 6.1 Environment files

Local environment files MAY be used for development.

Recommended file conventions:

```text
.env.example
.env.development.local
.env.test.local
.env.staging.local
.env.production.local
```

Rules:

- `.env.example` MUST contain placeholders only.
- Actual `.env` files MUST be excluded from Git.
- Production secrets MUST be supplied through the hosting platform or approved secret manager.
- Environment files MUST have restrictive filesystem permissions.
- Never copy production secrets into local development files.
- Do not create or commit a populated production environment template.
- Do not expose environment files through static hosting.
- Do not include populated environment files in release artifacts.

### 6.2 Git protection

The repository MUST protect environment and secret files through:

- `.gitignore`.
- Secret scanning.
- Pull-request review.
- Repository access restrictions.
- CI secret-detection checks where available.

A `.gitignore` entry does not remove a previously committed secret.

If a secret has entered Git history, it MUST be treated as exposed and rotated.

## 7. Environment Variable Naming

Variable names MUST be descriptive, consistent, and documented.

Recommended examples:

```dotenv
NODE_ENV=development
PORT=4000

DATABASE_URL=

SESSION_SECRET=
JWT_SECRET=

RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=

STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=

SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASSWORD=

AI_API_KEY=
AI_API_URL=
AI_MODEL=
```

The values above are examples, not credentials.

Do not assume that every integration is enabled.

Each service MUST validate only the variables required by its configured functionality.

### 7.1 Naming consistency

Configuration names MUST remain consistent across:

- Package manifests and application code.
- Environment templates.
- Deployment configuration.
- Docker configuration.
- CI/CD workflows.
- Operational documentation.

Renaming a configuration variable MUST include an implementation and deployment migration plan.

## 8. Configuration Validation

Every production service MUST validate its configuration before accepting traffic or processing jobs.

Validation MUST cover:

- Required variable presence.
- Expected types and formats.
- Allowed environment names.
- Numeric boundaries.
- URL protocols and valid hostnames.
- Database connection configuration.
- Secret strength where applicable.
- Integration-specific configuration.
- Conflicting or unsupported settings.
- Public and private configuration boundaries.
- Environment-specific credential requirements.

Production startup MUST fail closed when critical security configuration is invalid.

### 8.1 Secure defaults

- Authentication MUST be enabled where required.
- Debug mode MUST be disabled in production.
- Secure cookie settings MUST be enforced over HTTPS.
- CORS MUST use explicitly approved origins.
- Production error responses MUST NOT expose stack traces.
- Administrative functions MUST require appropriate authorization.
- Unconfigured payment integrations MUST remain disabled.
- Development-only endpoints MUST NOT be enabled in production.
- Production database configuration MUST NOT silently fall back to local development settings.

### 8.2 Optional integrations

Optional integrations MUST remain disabled until their required configuration has been validated.

An incomplete integration MUST NOT be reported as operational.

When an integration is disabled, the application MUST handle dependent functionality safely and transparently.

## 9. Environment Access Control

Access MUST follow the principle of least privilege.

Requirements:

1. Grant access only to authorized personnel.
2. Restrict production environment access.
3. Separate deployment permissions from general repository access.
4. Require multi-factor authentication where supported.
5. Review access periodically.
6. Revoke access immediately when no longer required.
7. Restrict access to secret-management systems.
8. Record sensitive administrative operations where supported.
9. Use individual accounts rather than shared administrative credentials.
10. Restrict access to production database and storage credentials.

Production secret access MUST be limited to individuals and automation that require it.

Access MUST be reviewed after personnel changes, role changes, and security incidents.

## 10. CI/CD Environment Security

GitHub Actions and other automation systems MUST follow secure configuration practices.

Requirements:

- Use GitHub environment protection rules for sensitive deployments.
- Store credentials in repository, organization, or environment secrets as appropriate.
- Use least-privilege workflow permissions.
- Avoid exposing secrets to untrusted pull-request workflows.
- Do not interpolate untrusted user input directly into shell commands.
- Avoid printing environment variables.
- Separate build credentials from deployment credentials.
- Use protected deployment branches or approved release tags.
- Restrict production deployment permissions.
- Audit changes to deployment workflows.
- Avoid sharing production credentials with routine test jobs.
- Restrict publishing credentials to approved release workflows.
- Review reusable workflow and third-party action permissions.

A workflow MUST NOT receive production secrets merely because it runs within the repository.

### 10.1 Pull-request security

Workflows processing untrusted contributions MUST NOT expose privileged secrets.

Workflows MUST be designed to avoid privilege escalation through:

- Untrusted pull-request code.
- Untrusted branch names.
- Untrusted commit messages.
- Untrusted workflow inputs.
- Untrusted artifact contents.
- Untrusted scripts executed with deployment credentials.

## 11. Database and Storage Configuration

Database credentials MUST be environment-specific.

Production database requirements:

- Use authenticated connections.
- Enforce encrypted connections where supported.
- Restrict network access.
- Use dedicated application database accounts.
- Grant only required database permissions.
- Avoid using database superuser accounts for normal application operations.
- Maintain separate migration and application privileges where practical.
- Back up production data using approved procedures.
- Protect backup credentials and encryption keys.
- Restrict administrative database access.
- Validate database configuration before accepting production traffic.

### 11.1 PostgreSQL configuration

For the canonical MedOrbits PostgreSQL configuration:

- `DATABASE_URL` MUST be supplied through protected configuration.
- Connection credentials MUST NOT be included in application source.
- Production database connections MUST use appropriate transport security.
- Database connection-pool settings MUST be bounded.
- Database access MUST be restricted to approved application and migration identities.
- Database errors MUST NOT expose credentials or connection strings.

### 11.2 Storage configuration

File storage and document services MUST use private access by default.

Requirements:

- Storage credentials MUST be environment-specific.
- Private documents MUST require authorization.
- Public access MUST be explicitly authorized.
- Storage paths MUST NOT expose sensitive filesystem structure.
- Upload and download limits MUST be enforced.
- Backup and retention settings MUST be documented.
- Storage access MUST be monitored where supported.

## 12. Payment and External Service Configuration

Payment integrations MUST use environment-specific credentials.

Requirements:

- Use sandbox credentials in development and testing.
- Use production credentials only in production.
- Verify webhook signatures.
- Validate payment event authenticity and replay handling.
- Never trust payment status supplied directly by a browser.
- Avoid logging payment secrets or sensitive payment payloads.
- Restrict access to payment dashboards.
- Document credential rotation procedures.
- Keep payment provider modes explicit.
- Prevent accidental use of production credentials in test environments.

The same separation principle applies to:

- Email.
- AI.
- Analytics.
- Messaging.
- Identity providers.
- Cloud storage.
- External APIs.
- Monitoring and notification systems.

### 12.1 Integration failure behavior

An unavailable or misconfigured external integration MUST NOT silently produce a false success result.

Payment, identity, document, and notification operations MUST preserve their integrity when external services fail.

## 13. Frontend and Public Configuration

Frontend applications are considered public execution environments.

Any variable included in a browser bundle MUST be treated as publicly accessible.

For the MedOrbits Vite frontend workspace, variables exposed through the configured public prefix, such as `VITE_`, MUST be treated as public.

Therefore:

- Never expose private API keys in frontend configuration.
- Never expose database credentials.
- Never expose session-signing or JWT-signing secrets.
- Never expose payment secret keys.
- Never expose SMTP passwords.
- Never expose cloud provider credentials.
- Route privileged operations through authenticated backend services.
- Validate all sensitive operations on the server.
- Restrict frontend configuration to values intended for public use.

### 13.1 Public configuration

Permitted public configuration MAY include:

- Public application URLs.
- Public API base URLs.
- Public payment provider identifiers.
- Public analytics identifiers where approved.
- Non-sensitive feature flags.
- Public application metadata.

Public configuration MUST NOT be used as an alternative to server-side authorization.

### 13.2 Build-time exposure

Frontend build tools may embed configuration values into generated assets.

Requirements:

- Review frontend build-time variables.
- Prevent private values from entering generated assets.
- Inspect release artifacts where appropriate.
- Do not assume a variable is private because it was supplied during a build.
- Do not place server-side secrets in frontend workspace configuration.

## 14. Logging and Monitoring

Logs MUST support security monitoring without exposing confidential information.

Prohibited log content includes:

- Passwords.
- Access tokens.
- Session identifiers.
- Secret keys.
- Database passwords.
- Private certificates.
- Full authentication headers.
- Unnecessary sensitive personal information.
- Unredacted payment credentials.
- Private document contents.
- Secret-bearing connection strings.

Security logs SHOULD capture:

- Environment and service identifier.
- Event timestamp.
- Request or correlation identifier.
- Relevant operation.
- Outcome.
- Authorized actor identifier where appropriate.
- Security-relevant error category.
- Configuration validation failures without exposing secret values.

Logs MUST be access-controlled and retained according to the applicable retention policy.

Monitoring SHOULD identify:

- Unexpected configuration changes.
- Repeated authentication failures.
- Unauthorized secret access.
- Unusual production deployment activity.
- Database connectivity failures.
- External integration failures.
- Suspicious administrative operations.
- Repeated application startup failures.

## 15. Secret Rotation and Revocation

Secrets MUST be rotated:

- When compromise is suspected or confirmed.
- When an authorized user leaves or loses access.
- When a provider requires rotation.
- When credentials have been exposed in source control or logs.
- According to applicable credential lifecycle requirements.
- When access permissions or trust boundaries change significantly.

### 15.1 Rotation procedure

Rotation procedures SHOULD:

1. Identify the affected credential and dependent services.
2. Generate a replacement credential.
3. Store it securely.
4. Update the intended environment.
5. Verify application connectivity and functionality.
6. Revoke the previous credential.
7. Confirm that the old credential no longer works.
8. Review relevant logs for possible misuse.
9. Record the rotation event without recording the secret itself.

Where supported, use short-lived credentials and automated rotation.

### 15.2 Emergency revocation

When a secret is suspected to be compromised:

- Revoke or disable it immediately where possible.
- Do not wait for a routine rotation window.
- Assess affected environments and integrations.
- Identify dependent services.
- Restore service using verified replacement credentials.
- Record the incident and recovery actions.

## 16. Incident Response

Any suspected environment or secret compromise MUST be treated as a security incident.

Response steps:

1. Identify the affected environment and credentials.
2. Restrict access or isolate affected services where necessary.
3. Revoke or rotate exposed credentials.
4. Review authentication and administrative logs.
5. Identify potentially affected data and integrations.
6. Determine whether unauthorized operations occurred.
7. Restore secure configuration.
8. Validate affected services.
9. Preserve evidence and relevant audit records.
10. Document the incident and corrective actions.
11. Review whether affected releases or deployment artifacts require replacement.
12. Monitor for repeated unauthorized access.

A secret committed to Git MUST be considered exposed even if the commit is later removed or the repository is made private.

Removing the secret from the latest branch does not invalidate the exposed credential.

## 17. Deployment Requirements

Before a production deployment, the release owner MUST verify:

- Correct environment selected.
- Production configuration loaded.
- Required secrets present.
- No development credentials configured.
- Debug mode disabled.
- HTTPS enforced.
- CORS origins restricted.
- Secure cookies configured.
- Database connectivity verified.
- External integrations correctly configured.
- Payment provider mode verified.
- Health checks functioning.
- Logging redaction enabled.
- Deployment permissions validated.
- Rollback procedure available.
- Frontend bundles contain no private credentials.
- Container images do not contain secrets.
- Required configuration validation has completed.

Production deployments MUST NOT proceed with unresolved critical configuration or secret-management failures.

## 18. Backup and Recovery

Environment configuration and recovery procedures MUST be documented.

Requirements:

- Back up critical data using approved mechanisms.
- Encrypt sensitive backups.
- Restrict backup access.
- Protect encryption keys separately.
- Test restoration periodically.
- Avoid storing plaintext secrets in backup archives.
- Document recovery dependencies.
- Verify environment configuration after restoration.
- Restrict access to backup and recovery credentials.
- Record recovery testing and results.

A backup is not considered reliable until restoration has been tested.

Secrets SHOULD be restored through approved secret-management procedures rather than embedded in general-purpose backup archives.

## 19. Compliance and Exceptions

Any exception MUST be documented with:

- Affected environment.
- Policy requirement.
- Business and technical justification.
- Security impact assessment.
- Compensating controls.
- Responsible owner.
- Approval authority.
- Approval date.
- Expiration date.
- Remediation plan.

Exceptions MUST be time-bound and reviewed periodically.

Critical secret exposure or uncontrolled production access MUST NOT receive routine policy waivers.

Expired exceptions MUST be reassessed before continued operation.

## 20. Roles and Responsibilities

| Role | Responsibility |
|—|—|
| Developer | Use secure configuration and avoid hardcoded secrets |
| Repository maintainer | Protect repository and CI/CD settings |
| Frontend maintainer | Prevent private configuration from entering browser bundles |
| Infrastructure owner | Secure hosting and environment configuration |
| Database administrator | Protect database access and backups |
| Security owner | Review risks, incidents, and exceptions |
| Release owner | Verify production configuration before deployment |
| Automation owner | Protect CI/CD credentials and environment-specific workflows |

Responsibilities MAY be combined in a small team, but accountability MUST remain explicit.

## 21. Compliance and Enforcement

Failure to follow this policy may result in:

- Rejection of a configuration-related pull request.
- Blocking of a production release.
- Restriction of production environment access.
- Revocation of compromised credentials.
- Removal of exposed secrets from active configuration.
- Mandatory remediation work.
- A security incident review.
- Suspension of affected deployment automation.

All production-bound applications and services MUST implement applicable controls.

## 22. Compliance Checklist

### Environment isolation

- [ ] Development, testing, staging, and production are separated.
- [ ] Production credentials are not reused.
- [ ] Environment-specific service endpoints are configured.
- [ ] Production access is restricted.
- [ ] Environment identity is explicitly validated.

### Configuration and secrets

- [ ] Secrets are stored in approved secret managers.
- [ ] `.env` files are excluded from Git.
- [ ] `.env.example` contains placeholders only.
- [ ] Configuration is validated at startup.
- [ ] Production configuration does not fall back to development defaults.
- [ ] Secret rotation and revocation procedures are documented.
- [ ] Repository secret scanning is configured where available.

### CI/CD and frontend

- [ ] GitHub Actions use least-privilege permissions.
- [ ] Production deployment access is restricted.
- [ ] Untrusted pull-request workflows receive no privileged secrets.
- [ ] Build and deployment credentials are separated.
- [ ] Frontend bundles contain no private credentials.
- [ ] Public frontend variables are explicitly classified.

### Database and integrations

- [ ] Database access is environment-specific.
- [ ] PostgreSQL credentials are protected.
- [ ] Database network access is restricted.
- [ ] Payment provider credentials are environment-specific.
- [ ] Payment webhooks are authenticated.
- [ ] External service credentials are protected.
- [ ] Private document storage is access-controlled.

### Operations and recovery

- [ ] Logs redact sensitive values.
- [ ] Production deployment checks are enforced.
- [ ] Incident response procedures are available.
- [ ] Backup encryption and access controls are implemented.
- [ ] Backup restoration is tested.
- [ ] Environment configuration recovery is documented.
- [ ] Exceptions are approved and time-bound.

## 23. Policy Maintenance

This policy MUST be reviewed quarterly and whenever significant changes occur in:

- Application architecture.
- Hosting infrastructure.
- Authentication or authorization systems.
- Secret-management mechanisms.
- Database services.
- Payment integrations.
- AI and external service integrations.
- CI/CD workflows.
- Container infrastructure.
- Applicable security or regulatory requirements.

All revisions MUST be version-controlled and reviewed through the established repository governance process.

—

**End of Policy**

**Document ID:** MO-SEC-ENV-001  
**Version:** 2.0.0  
**Classification:** Internal Engineering & Security Policy  
**Owner:** MedOrbits Engineering & Security
