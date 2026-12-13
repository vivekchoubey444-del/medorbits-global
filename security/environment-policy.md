MedOrbits — Environment Security Policy

Document ID: MO-SEC-ENV-001
Version: 1.0.0
Status: Proposed policy
Owner: MedOrbits Engineering & Security
Effective Date: 2026-12-13
Review Frequency: Quarterly and after significant security incidents

⸻

1. Purpose

This policy establishes security requirements for managing application environments, configuration variables, credentials, secrets, and deployment-specific settings across MedOrbits.

Its objectives are to:

* Prevent unauthorized access to application environments.
* Protect credentials and sensitive configuration.
* Separate development, testing, staging, and production systems.
* Prevent accidental exposure of secrets through source code, logs, builds, or deployments.
* Ensure configuration integrity and predictable application behavior.
* Establish secure secret rotation and incident-response procedures.

2. Scope

This policy applies to:

* Web applications and frontend deployments.
* Node.js services and API applications.
* Background workers and scheduled jobs.
* Database and storage integrations.
* Payment gateway integrations.
* Email and notification services.
* Authentication and authorization systems.
* CI/CD pipelines and GitHub Actions.
* Docker and containerized environments.
* Hosting providers and infrastructure services.
* Local development environments.

All employees, developers, maintainers, contractors, and automated systems accessing MedOrbits environments MUST comply.

3. Environment Classification

MedOrbits MUST maintain logically separated environments.

Environment	Purpose	Data classification
Development	Local implementation and debugging	Synthetic or sanitized
Testing	Automated and manual validation	Synthetic or sanitized
Staging	Pre-production verification	Synthetic or approved masked data
Production	Live application operations	Authorized production data

3.1 Environment separation

Each environment MUST have:

* Its own configuration.
* Its own credentials and secrets.
* Explicitly defined service endpoints.
* Appropriate access controls.
* Environment-specific logging and monitoring.
* Documented deployment and recovery procedures.

Production credentials MUST NOT be reused in development, testing, or staging.

Development credentials MUST NOT provide access to production databases or payment systems.

4. Configuration Management

Application configuration MUST be externalized from application source code.

Configuration SHOULD be supplied through:

* Environment variables.
* Approved hosting-platform configuration.
* CI/CD secret stores.
* Dedicated secret-management services.
* Protected configuration files that are not committed to Git.

Configuration MUST NOT be hardcoded into application source code, Dockerfiles, frontend bundles, public JSON files, or static assets.

4.1 Configuration requirements

Every configuration variable MUST have:

* A documented name.
* A clear purpose.
* An expected data type.
* A validation rule.
* A sensitivity classification.
* A default policy.
* An environment applicability statement.

Required variables MUST cause startup validation to fail when missing or invalid.

Optional variables MUST have safe, explicitly documented defaults.

Production MUST NOT silently fall back to development configuration.

5. Secrets Classification

Secrets MUST be classified according to their security impact.

Classification	Examples	Handling
Critical	Database credentials, signing keys, payment secrets	Restricted secret manager
High	API tokens, SMTP passwords, webhook secrets	Protected secret store
Confidential	Private service endpoints and internal configuration	Restricted access
Public	Public website URL, public application identifiers	May be exposed when intended

The following MUST be treated as secrets:

* DATABASE_URL when it contains credentials.
* SESSION_SECRET.
* JWT_SECRET and signing keys.
* AI_API_KEY.
* RAZORPAY_KEY_SECRET.
* RAZORPAY_WEBHOOK_SECRET.
* Stripe secret and webhook signing keys.
* SMTP passwords and email provider tokens.
* Cloud provider credentials.
* Private registry tokens.
* Administrative access tokens.
* Encryption keys and private certificates.

Public payment identifiers, such as a provider’s publishable key, are not equivalent to secret keys. They MUST still be exposed only where their intended public use is required.

6. Secret Storage Requirements

Secrets MUST be stored in approved secret-management systems.

Approved storage locations may include:

* GitHub Actions secrets and environment secrets.
* Hosting-provider secret configuration.
* Dedicated cloud secret managers.
* Secure local development secret stores.

The following are prohibited:

* Committing secrets to Git.
* Including secrets in source-code comments.
* Embedding credentials in frontend JavaScript.
* Placing secrets in public configuration files.
* Storing credentials in unencrypted documentation.
* Sharing secrets through public issue trackers or pull requests.
* Printing secrets in CI/CD output.
* Including secrets in application error responses.

6.1 Environment files

Local environment files MAY be used for development.

Recommended files:

.env.example
.env.development.local
.env.test.local
.env.staging.local
.env.production.local

Rules:

* .env.example MUST contain placeholders only.
* Actual .env files MUST be excluded from Git.
* Production secrets MUST be supplied through the hosting platform or approved secret manager.
* Environment files MUST have restrictive filesystem permissions.
* Never copy production secrets into local development files.
* Do not create or commit a populated production environment template.

7. Environment Variable Naming

Variable names MUST be descriptive, consistent, and documented.

Recommended examples:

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

The values above are examples, not credentials.

Do not assume that every integration is enabled. Each service MUST validate only the variables required by its configured functionality.

8. Configuration Validation

Every production service MUST validate its configuration before accepting traffic or processing jobs.

Validation MUST cover:

* Required variable presence.
* Expected types and formats.
* Allowed environment names.
* Numeric boundaries.
* URL protocols and valid hostnames.
* Database connection configuration.
* Secret strength where applicable.
* Integration-specific configuration.
* Conflicting or unsupported settings.

Production startup MUST fail closed when a critical security configuration is invalid.

8.1 Secure defaults

* Authentication MUST be enabled where required.
* Debug mode MUST be disabled in production.
* Secure cookie settings MUST be enforced over HTTPS.
* CORS MUST use explicitly approved origins.
* Production error responses MUST NOT expose stack traces.
* Administrative functions MUST require appropriate authorization.
* Unconfigured payment integrations MUST remain disabled.

9. Environment Access Control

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

Production secret access MUST be limited to individuals and automation that require it.

10. CI/CD Environment Security

GitHub Actions and other automation systems MUST follow secure configuration practices.

Requirements:

* Use GitHub environment protection rules for sensitive deployments.
* Store credentials in repository, organization, or environment secrets as appropriate.
* Use least-privilege workflow permissions.
* Avoid exposing secrets to untrusted pull-request workflows.
* Do not interpolate untrusted user input directly into shell commands.
* Avoid printing environment variables.
* Separate build credentials from deployment credentials.
* Use protected deployment branches or approved release tags.
* Restrict production deployment permissions.
* Audit changes to deployment workflows.

A workflow MUST NOT receive production secrets merely because it runs within the repository.

11. Database and Storage Configuration

Database credentials MUST be environment-specific.

Production database requirements:

* Use authenticated connections.
* Enforce encrypted connections where supported.
* Restrict network access.
* Use dedicated application database accounts.
* Grant only required database permissions.
* Avoid using database superuser accounts for normal application operations.
* Maintain separate migration and application privileges where practical.
* Back up production data using approved procedures.
* Protect backup credentials and encryption keys.

File storage and document services MUST use private access by default.

Public access MUST be explicitly authorized for resources intended to be public.

12. Payment and External Service Configuration

Payment integrations MUST use environment-specific credentials.

Requirements:

* Use sandbox credentials in development and testing.
* Use production credentials only in production.
* Verify webhook signatures.
* Validate payment event authenticity and replay handling.
* Never trust payment status supplied directly by a browser.
* Avoid logging payment secrets or sensitive payment payloads.
* Restrict access to payment dashboards.
* Document credential rotation procedures.

The same separation principle applies to email, AI, analytics, messaging, and other external services.

13. Frontend and Public Configuration

Frontend applications are considered public execution environments.

Any variable included in a browser bundle MUST be treated as publicly accessible.

Therefore:

* Never expose private API keys in frontend configuration.
* Never expose database credentials.
* Never expose session-signing or JWT-signing secrets.
* Never expose payment secret keys.
* Route privileged operations through authenticated backend services.
* Validate all sensitive operations on the server.
* Restrict frontend configuration to values intended for public use.

Public configuration MUST NOT be used as an alternative to server-side authorization.

14. Logging and Monitoring

Logs MUST support security monitoring without exposing confidential information.

Prohibited log content includes:

* Passwords.
* Access tokens.
* Session identifiers.
* Secret keys.
* Database passwords.
* Private certificates.
* Full authentication headers.
* Unnecessary sensitive personal information.
* Unredacted payment credentials.

Security logs SHOULD capture:

* Environment and service identifier.
* Event timestamp.
* Request or correlation identifier.
* Relevant operation.
* Outcome.
* Authorized actor identifier where appropriate.
* Security-relevant error category.

Logs MUST be access-controlled and retained according to the applicable retention policy.

15. Secret Rotation and Revocation

Secrets MUST be rotated:

* When compromise is suspected or confirmed.
* When an authorized user leaves or loses access.
* When a provider requires rotation.
* When credentials have been exposed in source control or logs.
* According to the applicable credential lifecycle requirements.

Rotation procedures SHOULD:

1. Generate a replacement credential.
2. Store it securely.
3. Update the intended environment.
4. Verify application connectivity.
5. Revoke the previous credential.
6. Confirm that the old credential no longer works.
7. Record the rotation event without recording the secret itself.

Where supported, use short-lived credentials and automated rotation.

16. Incident Response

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

A secret committed to Git MUST be considered exposed even if the commit is later removed or the repository is made private.

17. Deployment Requirements

Before a production deployment, the release owner MUST verify:

* Correct environment selected.
* Production configuration loaded.
* Required secrets present.
* No development credentials configured.
* Debug mode disabled.
* HTTPS enforced.
* CORS origins restricted.
* Secure cookies configured.
* Database connectivity verified.
* External integrations correctly configured.
* Health checks functioning.
* Logging redaction enabled.
* Deployment permissions validated.
* Rollback procedure available.

Production deployments MUST NOT proceed with unresolved critical configuration or secret-management failures.

18. Backup and Recovery

Environment configuration and recovery procedures MUST be documented.

Requirements:

* Back up critical data using approved mechanisms.
* Encrypt sensitive backups.
* Restrict backup access.
* Protect encryption keys separately.
* Test restoration periodically.
* Avoid storing plaintext secrets in backup archives.
* Document recovery dependencies.
* Verify environment configuration after restoration.

A backup is not considered reliable until restoration has been tested.

19. Compliance and Exceptions

Any exception MUST be documented with:

* Affected environment.
* Policy requirement.
* Business and technical justification.
* Security impact assessment.
* Compensating controls.
* Responsible owner.
* Approval authority.
* Expiration date.
* Remediation plan.

Exceptions MUST be time-bound and reviewed periodically.

Critical secret exposure or uncontrolled production access MUST NOT receive routine policy waivers.

20. Roles and Responsibilities

Role	Responsibility
Developer	Use secure configuration and avoid hardcoded secrets
Repository maintainer	Protect repository and CI/CD settings
Infrastructure owner	Secure hosting and environment configuration
Database administrator	Protect database access and backups
Security owner	Review risks, incidents, and exceptions
Release owner	Verify production configuration before deployment

Responsibilities may be combined in a small team, but accountability MUST remain explicit.

21. Compliance Checklist

* [ ]	Development, testing, staging, and production are separated.
* [ ]	Production credentials are not reused.
* [ ]	Secrets are stored in approved secret managers.
* [ ]	.env files are excluded from Git.
* [ ]	.env.example contains placeholders only.
* [ ]	Configuration is validated at startup.
* [ ]	Frontend bundles contain no private credentials.
* [ ]	GitHub Actions use least-privilege permissions.
* [ ]	Production deployment access is restricted.
* [ ]	Database access is environment-specific.
* [ ]	Payment webhooks are authenticated.
* [ ]	Logs redact sensitive values.
* [ ]	Secret rotation procedures are documented.
* [ ]	Incident response procedures are available.
* [ ]	Backup restoration is tested.
* [ ]	Production deployment checks are enforced.

22. Policy Maintenance

This policy MUST be reviewed quarterly and whenever significant changes occur in:

* Application architecture.
* Hosting infrastructure.
* Authentication or authorization systems.
* Secret-management mechanisms.
* Database services.
* Payment integrations.
* CI/CD workflows.
* Applicable security requirements.

All revisions MUST be version-controlled and reviewed through the established repository governance process.

⸻

End of Policy

Document ID: MO-SEC-ENV-001
Classification: Internal Engineering & Security Policy
Owner: MedOrbits Engineering & Security