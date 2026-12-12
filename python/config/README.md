
# MedOrbits Configuration
### Configuration Architecture & Operations Guide

![MedOrbits](https://img.shields.io/badge/MedOrbits-Configuration-6B2737)
![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB)
![Environment](https://img.shields.io/badge/Environment-Production-245C45)
![Security](https://img.shields.io/badge/Security-Fail—Closed-8B2635)
![Status](https://img.shields.io/badge/Live_Import-Dry—Run_First-C28B36)

**Directory:** `/python/config/`  
**Project:** MedOrbits  
**Purpose:** Centralized configuration, validation, and operational policy management.

—

## 1. Overview

The MedOrbits configuration directory contains structured configuration files that define how Python tooling and supporting services behave.

It provides a centralized location for:

- Application configuration.
- Environment-specific settings.
- External data-source definitions.
- Live data import policies.
- Security and network restrictions.
- Data validation rules.
- Deduplication and integrity policies.
- Publication approval requirements.
- Logging and monitoring settings.
- Recovery and audit controls.

Configuration files are intended to be version-controlled, reviewable, and validated before operational use.

**Important:** Configuration describes desired behavior. Application code must implement and enforce each setting. A configuration value alone does not provide a security guarantee.

—

## 2. Directory Structure

Recommended organization:

```text
python/
└── config/
    ├── README.md
    │
    ├── live-source-import.json
    │
    ├── environments/
    │   ├── README.md
    │   ├── development.json
    │   ├── testing.json
    │   ├── staging.json
    │   └── production.json
    │
    ├── schemas/
    │   ├── README.md
    │   ├── live-source-import.schema.json
    │   ├── source-record.schema.json
    │   ├── import-manifest.schema.json
    │   └── publication.schema.json
    │
    ├── policies/
    │   ├── README.md
    │   ├── security-policy.json
    │   ├── validation-policy.json
    │   ├── publication-policy.json
    │   ├── retention-policy.json
    │   └── approval-policy.json
    │
    └── examples/
        ├── README.md
        ├── source-example.json
        └── import-example.json
```

The additional files are recommended architecture, not an assertion that they already exist.

—

## 3. Configuration Inventory

| File or directory | Responsibility |
|—|—|
| `live-source-import.json` | External source definitions and import policies |
| `environments/` | Environment-specific configuration |
| `schemas/` | JSON Schema validation contracts |
| `policies/` | Reusable security and operational policies |
| `examples/` | Reference configurations for development |

Keep credentials, private keys, API tokens, and passwords outside version-controlled configuration files.

—

## 4. Live Source Import Configuration

The primary live import configuration is:

```text
/python/config/live-source-import.json
```

It defines the MedOrbits Live Source Importer.

Its main sections include:

| Section | Responsibility |
|—|—|
| `application` | Application identity and environment |
| `allowed_hosts` | Approved external hostnames |
| `sources` | Individual external data sources |
| `settings` | Execution limits and network behavior |
| `validation` | Data integrity and content validation |
| `deduplication` | Duplicate detection and conflict handling |
| `publication` | Human approval and publication policy |
| `retry` | Retry and backoff behavior |
| `rate_limit` | Request throttling and circuit breakers |
| `change_detection` | Record change tracking |
| `storage` | Retention and persistence behavior |
| `logging` | Operational and security logging |
| `monitoring` | Health and performance monitoring |
| `security` | Network and execution safeguards |
| `validation_rules` | Configuration consistency requirements |
| `integrity` | Hashes and manifest verification |
| `audit` | Import and approval audit records |
| `recovery` | Rollback and recovery behavior |
| `notifications` | Operational notifications |
| `operations` | Runtime operational requirements |

—

## 5. Supported Data Sources

The initial source registry contains 18 data categories.

| Source ID | Category | Priority |
|—|—|—:|
| `medorbits-announcements` | Announcement | 1 |
| `medorbits-notifications` | Notification | 1 |
| `medorbits-news` | News | 2 |
| `medorbits-admission-process` | Admission | 1 |
| `medorbits-colleges` | College | 2 |
| `medorbits-universities` | University | 2 |
| `medorbits-courses` | Course | 2 |
| `medorbits-entrance-exams` | Exam | 1 |
| `medorbits-scholarships` | Scholarship | 2 |
| `medorbits-fees` | Fee | 1 |
| `medorbits-hostels` | Hostel | 3 |
| `medorbits-career-options` | Career | 2 |
| `medorbits-jobs` | Job | 1 |
| `medorbits-services` | Service | 2 |
| `medorbits-faqs` | FAQ | 3 |
| `medorbits-testimonials` | Testimonial | 3 |
| `medorbits-documents` | Document resource | 2 |
| `medorbits-countries` | Country | 3 |

Priority values are scheduling preferences. They must not override source verification, validation, or approval requirements.

### Source activation requirements

A source should only be enabled after:

1. Its domain has been verified.
2. The hostname is present in `allowed_hosts`.
3. Its URL uses HTTPS.
4. Its TLS certificate is valid.
5. Its DNS resolution passes network security checks.
6. Its response has the expected JSON content type.
7. Its data structure passes validation.
8. Its source ownership and trust status have been reviewed.

Placeholder hostnames must never be activated in production.

—

## 6. Environment Management

MedOrbits supports the following environment profiles:

| Environment | Intended use |
|—|—|
| Development | Local development and debugging |
| Testing | Automated tests and isolated validation |
| Staging | Pre-production integration testing |
| Production | Controlled operational execution |

Environment-specific configuration should not weaken the core security policy.

Recommended precedence:

1. Security-critical application defaults.
2. Validated base configuration.
3. Environment-specific overrides.
4. Explicit deployment configuration.
5. Runtime validation.

Secrets should be injected through a secure environment or secret-management service.

Do not commit:

- `.env` files containing credentials.
- API keys.
- Database passwords.
- Private certificates.
- Authentication tokens.
- Cloud access credentials.

—

## 7. Security Requirements

The live importer is designed around a fail-closed security model.

### Network security

Required safeguards include:

- HTTPS-only external sources.
- TLS certificate verification.
- Hostname allowlisting.
- DNS address validation.
- DNS-rebinding protection.
- Private and loopback address blocking.
- Cloud metadata endpoint blocking.
- Redirect destination validation.
- URL credential rejection.
- Non-standard port rejection.
- Response size limits.
- Decompression limits.
- Connection and request timeouts.

### Server-side request forgery protection

Every outbound request must validate the destination before connecting.

DNS validation must be bound to the actual connection destination. Checking a hostname separately and then allowing an HTTP client to resolve it again is insufficient.

Redirects must be validated individually.

Do not rely exclusively on configuration flags to provide SSRF protection. Enforce the controls in the network transport layer.

### Imported content security

Imported content must be treated as untrusted input.

- Never execute imported content.
- Never evaluate remote scripts.
- Sanitize HTML before rendering.
- Escape output by default.
- Reject malformed data.
- Validate external URLs.
- Never import credentials from source records.
- Prevent untrusted content from modifying application configuration.

—

## 8. Import Execution Policy

### Default execution mode

The recommended initial operating mode is:

```json
{
  “enabled”: false,
  “dry_run_by_default”: true,
  “require_explicit_live_execution”: true
}
```

This is a conservative production configuration until source verification and implementation readiness are established.

### Dry-run behavior

A dry run should:

1. Load the configuration.
2. Validate the configuration schema.
3. Identify eligible sources.
4. Validate source URLs.
5. Check DNS and network policy.
6. Fetch permitted sources.
7. Validate response headers and content.
8. Parse and validate JSON.
9. Detect duplicate records.
10. Generate an import manifest.
11. Produce a validation report.
12. Avoid production data writes and publication.

Dry-run execution must not silently become a live import.

### Live execution

A live import should require:

- Explicit operator authorization.
- Verified source identity.
- Successful configuration validation.
- Successful source validation.
- Healthy storage.
- Available audit storage.
- An execution identifier.
- An idempotency key.
- Transactional persistence.
- A recoverable previous state.

—

## 9. Validation Policy

Every source response should be validated before import.

Recommended checks:

| Check | Requirement |
|—|—|
| JSON syntax | Valid JSON |
| Content type | Approved JSON media type |
| Encoding | Valid UTF-8 |
| Structure | Object or array |
| Identifiers | Stable identifiers |
| Duplicate detection | Enabled |
| Source attribution | Required |
| Canonical URL | Required |
| Dates | Valid and timezone-aware where required |
| Numeric values | Finite and within limits |
| String length | Bounded |
| Nesting depth | Bounded |
| Control characters | Rejected |
| Unknown categories | Rejected |
| Invalid records | Quarantined |

The importer should reject duplicate JSON object keys rather than silently accepting ambiguous values.

Schema validation must use the actual schema files implemented by the application.

—

## 10. Deduplication and Change Detection

The importer should use deterministic record comparison.

Supported strategies include:

- Stable identifier matching.
- Slug matching.
- Canonical URL matching.
- Normalized URL comparison.
- Unicode normalization.
- SHA-256 content hashes.
- Source-specific duplicate detection.
- Cross-source conflict detection.

### Conflict handling

When records conflict:

1. Preserve existing identifiers.
2. Preserve manually edited fields.
3. Retain source attribution.
4. Record the conflicting versions.
5. Quarantine unresolved conflicts.
6. Require human review where necessary.

Missing records must not automatically be deleted.

—

## 11. Publication and Approval

The default publication model is:

**Review required.**

Automatic publication must remain disabled unless a separately reviewed policy explicitly authorizes it.

Publication requirements:

- Verified source.
- Validated record.
- Human approval.
- Approver identity.
- Approval timestamp.
- Before-and-after snapshots.
- Change summary.
- Publication version.
- Rollback support.

Critical changes should require additional approval.

Examples include:

- Admission deadlines.
- Examination dates.
- Application status.
- Registration periods.
- Fee changes.
- Official application URLs.

Imported records must not overwrite manually maintained records without an explicit approved policy.

—

## 12. Retry and Rate Limiting

The importer uses bounded retries and request throttling.

Recommended behavior:

- Exponential backoff.
- Randomized retry jitter.
- `Retry-After` support.
- Host-level rate limits.
- Circuit breakers.
- Failure thresholds.
- Retry budgets.

Do not retry:

- TLS certificate failures.
- Security policy violations.
- Invalid JSON.
- Schema validation failures.
- Authentication or authorization failures.
- DNS security failures.

These errors require correction or investigation, not repeated requests.

—

## 13. Storage and Retention

Storage policies should preserve:

- Normalized records.
- Content hashes.
- Source metadata.
- Import manifests.
- Validation results.
- Publication snapshots.
- Rollback metadata.
- Audit history.

Raw responses and personal data should not be stored unless an explicitly approved requirement exists.

### Suggested retention periods

| Data | Retention |
|—|—:|
| Normalized import metadata | 90 days |
| Quarantine records | 30 days |
| Change history | 365 days |
| Audit records | According to approved audit policy |

Retention implementation must respect legal obligations, backup policies, and applicable privacy requirements.

—

## 14. Logging and Monitoring

Operational logs should be structured and must not expose sensitive information.

Track:

- Execution identifiers.
- Source identifiers.
- Request duration.
- Import duration.
- Records created.
- Records updated.
- Records unchanged.
- Records quarantined.
- Validation failures.
- Retry counts.
- Rate-limit events.
- DNS validation failures.
- Redirect rejections.
- Publication events.
- Rollback events.

Never log:

- Passwords.
- API keys.
- Authorization headers.
- Cookies.
- Personal data.
- Full response bodies by default.
- Sensitive query parameters.

Security and approval events should be recorded in a protected audit system.

—

## 15. Recovery and Rollback

The importer must preserve the last known good state.

Recovery requirements:

1. Verify snapshot integrity.
2. Identify the affected execution.
3. Require operator authorization.
4. Record the rollback reason.
5. Restore only verified data.
6. Verify restored record hashes.
7. Prevent partial publication.
8. Record the recovery event.

Automatic publication must never resume after an interrupted execution without explicit authorization.

—

## 16. Configuration Validation

Before deployment, validate:

- JSON syntax.
- Required sections.
- Required source fields.
- Unique source identifiers.
- Unique source URLs.
- Valid hostnames.
- Allowed HTTPS URLs.
- Valid categories.
- Valid priority values.
- Positive numeric limits.
- Consistent security settings.
- Valid trust levels.
- Valid publication policy.
- Production placeholder rejection.

Example:

```bash
python -m json.tool \
  python/config/live-source-import.json \
  > /dev/null
```

If a JSON Schema validator is implemented:

```bash
python -m jsonschema \
  -i python/config/live-source-import.json \
  python/config/schemas/live-source-import.schema.json
```

The second command requires the `jsonschema` package and the referenced schema file.

—

## 17. Recommended Operational Workflow

```text
Configuration
     |
     v
JSON Syntax Validation
     |
     v
Schema Validation
     |
     v
Security Policy Validation
     |
     v
Source Verification
     |
     v
Dry-Run Import
     |
     v
Record Validation
     |
     v
Deduplication
     |
     v
Quarantine and Conflict Review
     |
     v
Import Manifest
     |
     v
Human Approval
     |
     v
Transactional Import
     |
     v
Publication Approval
     |
     v
Publication
     |
     v
Monitoring and Audit
```

Every stage should produce an auditable result.

A failed security check must stop the affected operation.

—

## 18. Development Guidelines

When adding or modifying configuration:

1. Preserve existing security controls.
2. Avoid undocumented configuration keys.
3. Keep JSON consistently formatted.
4. Validate configuration before committing.
5. Update corresponding JSON Schemas.
6. Update application validation code.
7. Add unit tests for new behavior.
8. Add security tests for network-related changes.
9. Review environment-specific overrides.
10. Document migration requirements.

Configuration changes affecting production behavior should undergo code review.

—

## 19. Testing Checklist

- [ ] All configuration JSON files parse successfully.
- [ ] Schema validation succeeds.
- [ ] Duplicate source IDs are rejected.
- [ ] Duplicate source URLs are rejected.
- [ ] Placeholder hosts are rejected in production.
- [ ] Unverified sources cannot be activated.
- [ ] HTTP source URLs are rejected.
- [ ] Private IP destinations are blocked.
- [ ] Loopback destinations are blocked.
- [ ] DNS rebinding is prevented at connection time.
- [ ] Redirect destinations are validated.
- [ ] Response size limits are enforced while streaming.
- [ ] Decompression limits are enforced.
- [ ] Invalid JSON is rejected.
- [ ] Duplicate JSON keys are rejected.
- [ ] Invalid records are quarantined.
- [ ] Manual edits are preserved.
- [ ] Production writes require explicit authorization.
- [ ] Publication requires approval.
- [ ] Rollback restores verified snapshots.
- [ ] Audit logs do not expose secrets.
- [ ] Interrupted runs require controlled recovery.

—

## 20. Maintenance

Review configuration periodically and whenever:

- A source domain changes.
- An external API changes.
- A JSON schema changes.
- A security incident occurs.
- A new environment is introduced.
- A publication policy changes.
- Retention requirements change.
- Import limits need adjustment.

Every production configuration change should be traceable to an approved change request.

—

## 21. Official References

- [Python TOML Configuration](https://packaging.python.org/en/latest/guides/writing-pyproject-toml/)
- [Setuptools Configuration](https://setuptools.pypa.io/en/latest/userguide/pyproject_config.html)
- [Pytest Documentation](https://docs.pytest.org/en/stable/)
- [Python JSON Documentation](https://docs.python.org/3/library/json.html)
- [Python Logging Documentation](https://docs.python.org/3/library/logging.html)
- [OWASP Server-Side Request Forgery Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html)

—

## 22. Configuration Governance

**Ownership:** MedOrbits Engineering

**Configuration policy:**

- Security-first.
- Fail-closed.
- Least privilege.
- Explicit authorization.
- Human-reviewed publication.
- Auditable changes.
- Reversible production operations.
- No implicit activation of unverified sources.

**Final rule:** No configuration change should silently bypass source verification, validation, approval, or recovery controls.

—

*MedOrbits — Configuration Architecture & Operations Guide*  
*Maintained as part of the MedOrbits Python tooling project.*
