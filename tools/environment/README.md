
# MedOrbits Environment Management Toolkit

**Directory:** `/tools/environment/`  
**Package:** MedOrbits Global  
**Documentation Version:** 1.0.0  
**Policy:** MO-ENVIRONMENT-TOOLKIT-001  
**Status:** Active Development  
**Runtime:** Node.js `^22.19.0 || ^24.0.0 || >=26.0.0`  
**Package Manager:** npm `>=10.9.0`

—

## 1. Purpose

The MedOrbits Environment Management Toolkit provides a centralized collection of utilities for discovering, reading, validating, securing, repairing, backing up, and reporting application environment configuration.

Its objectives are to:

- Discover environment files and configuration variables.
- Read environment configuration without exposing secrets.
- Validate configuration against a centralized JSON Schema.
- Detect missing, malformed, duplicated, and unsafe configuration.
- Identify environment-file permission and repository-exposure risks.
- Generate consistent environment templates from schemas.
- Back up environment files using authenticated encryption.
- Repair supported configuration issues through controlled operations.
- Generate machine-readable and human-readable audit reports.
- Support local development, CI, staging, and production workflows.

The toolkit must not expose secret values in terminal output, reports, logs, or CI artifacts.

—

## 2. Directory Structure

```text
tools/
└── environment/
    ├── README.md
    │
    ├── environment-backup.js
    ├── environment-discovery.js
    ├── environment-reader.js
    ├── environment-repair.js
    ├── environment-reporter.js
    ├── environment-schema-sync.js
    ├── environment-security.js
    └── environment-validator.js
```

### File responsibilities

| File | Responsibility |
|—|—|
| `environment-backup.js` | Creates encrypted backups of environment files. |
| `environment-discovery.js` | Discovers environment files and declared variable names. |
| `environment-reader.js` | Reads and normalizes environment configuration. |
| `environment-repair.js` | Performs approved and controlled environment repairs. |
| `environment-reporter.js` | Produces consolidated environment audit reports. |
| `environment-schema-sync.js` | Synchronizes environment templates with the central schema. |
| `environment-security.js` | Audits environment-file security and exposure risks. |
| `environment-validator.js` | Validates configuration against the environment schema. |

Each utility should remain independently executable where practical and expose reusable functions only through documented module exports.

—

## 3. Configuration Sources

The toolkit uses the following configuration sources:

```text
Repository Root
│
├── .env
├── .env.local
├── .env.development
├── .env.production
├── .env.test
├── .env.example
│
├── config/
│   └── environment.schema.json
│
├── tools/
│   └── environment/
│
├── reports/
│   └── environment/
│
└── .medorbits-backups/
    └── environment/
```

### Environment-file classification

| File | Classification |
|—|—|
| `.env` | Default environment configuration |
| `.env.local` | Local overrides |
| `.env.development` | Development configuration |
| `.env.production` | Production configuration |
| `.env.test` | Test configuration |
| `.env.example` | Non-secret configuration template |
| `.env.*.example` | Non-secret configuration template |

Template files must never contain production credentials, access tokens, private keys, or real passwords.

The actual loading precedence is determined by `environment-reader.js`. Do not assume that the file list above defines precedence.

—

## 4. Central Environment Schema

**Canonical schema:**

```text
config/environment.schema.json
```

This schema should define:

- Required environment variables.
- Optional environment variables.
- Data types.
- Accepted formats.
- Allowed values.
- Minimum and maximum lengths.
- Validation patterns.
- Sensitive-variable classifications.
- Environment-specific requirements.
- Default values where safe.
- Documentation descriptions.

Example structure:

```json
{
  “$schema”: “https://json-schema.org/draft/2020-12/schema”,
  “$id”: “https://medorbits.in/schemas/environment.schema.json”,
  “title”: “MedOrbits Environment Configuration”,
  “type”: “object”,
  “additionalProperties”: false,
  “properties”: {
    “NODE_ENV”: {
      “type”: “string”,
      “enum”: [
        “development”,
        “test”,
        “staging”,
        “production”
      ]
    },
    “PORT”: {
      “type”: “integer”,
      “minimum”: 1,
      “maximum”: 65535
    },
    “DATABASE_URL”: {
      “type”: “string”,
      “minLength”: 1,
      “format”: “uri”
    },
    “SESSION_SECRET”: {
      “type”: “string”,
      “minLength”: 32,
      “writeOnly”: true
    }
  },
  “required”: [
    “NODE_ENV”,
    “DATABASE_URL”,
    “SESSION_SECRET”
  ]
}
```

This is an illustrative schema fragment, not a complete production schema. The actual schema must account for every supported deployment profile and database connection format.

**Important:** Environment variables are normally read as strings. The reader or validator must perform deliberate type conversion before validating integer, number, and boolean properties.

—

## 5. Utility Documentation

### 5.1 Environment Backup

**File:** `environment-backup.js`  
**Policy:** `MO-ENVIRONMENT-BACKUP-001`

Purpose:

- Locate eligible environment files.
- Encrypt their contents before backup.
- Use authenticated encryption.
- Protect encryption keys through a passphrase-derived key.
- Restrict backup directory and file permissions.
- Avoid exposing plaintext environment contents.

Security characteristics:

- AES-256-GCM authenticated encryption.
- Scrypt-based key derivation.
- Unique salt and initialization vector per backup.
- Authentication tag verification.
- SHA-256 integrity metadata.
- Atomic output-file creation.
- Restricted filesystem permissions.

Required secret:

```text
MEDORBITS_BACKUP_PASSPHRASE
```

The passphrase must be at least 16 characters long.

Example:

```bash
export MEDORBITS_BACKUP_PASSPHRASE=“use-a-secure-secret-from-your-secret-manager”

node tools/environment/environment-backup.js
```

Dry run:

```bash
node tools/environment/environment-backup.js —dry-run
```

Custom repository root:

```bash
node tools/environment/environment-backup.js —root .
```

**Operational restriction:** A backup is not a recovery procedure. A corresponding authenticated decryption and restore utility must be implemented and tested before relying on these backups for disaster recovery.

—

### 5.2 Environment Discovery

**File:** `environment-discovery.js`  
**Policy:** `MO-ENVIRONMENT-DISCOVERY-001`

Purpose:

- Discover environment files.
- Identify declared variable names.
- Detect duplicate declarations.
- Identify missing required variables.
- Detect empty or placeholder sensitive values.
- Inspect file permissions.
- Produce a configuration inventory.

Example:

```bash
node tools/environment/environment-discovery.js
```

Strict mode:

```bash
node tools/environment/environment-discovery.js —strict
```

JSON output:

```bash
node tools/environment/environment-discovery.js —json
```

Dry run:

```bash
node tools/environment/environment-discovery.js —dry-run
```

Discovery must not execute environment files or print secret values.

—

### 5.3 Environment Reader

**File:** `environment-reader.js`

Purpose:

- Read eligible environment configuration.
- Normalize variable names and values.
- Apply a documented profile and precedence policy.
- Detect duplicate declarations.
- Return configuration metadata for other toolkit utilities.
- Avoid unintended changes to `process.env`.

Expected integration contract:

```javascript
const environment = await readEnvironment({
  root: process.cwd(),
  profile: “development”
});
```

The exact return structure must be documented in the implementation and kept consistent across all consumers.

Recommended conceptual return structure:

```javascript
{
  values: {},
  variableNames: [],
  files: [],
  profile: “development”
}
```

Secret values must never be copied into reports or diagnostic messages.

—

### 5.4 Environment Repair

**File:** `environment-repair.js`

Purpose:

- Identify supported environment configuration defects.
- Propose safe corrections.
- Apply only explicitly authorized repairs.
- Preserve original files before modification.
- Record changes without recording secret values.

Recommended safeguards:

1. Default to audit or dry-run mode.
2. Never generate production secrets automatically without explicit authorization.
3. Never replace an existing secret silently.
4. Never overwrite an environment file without a recoverable backup.
5. Reject symbolic links and unsafe filesystem targets.
6. Write files atomically.
7. Restrict file permissions.
8. Report changed variable names, not values.

Example interface:

```bash
node tools/environment/environment-repair.js —dry-run
```

Apply authorized repairs only after reviewing the proposed changes:

```bash
node tools/environment/environment-repair.js —apply
```

The `—apply` option must be supported by the implementation before use.

—

### 5.5 Environment Reporter

**File:** `environment-reporter.js`

Purpose:

- Aggregate environment discovery results.
- Include validation findings.
- Include security audit findings.
- Summarize repair operations.
- Generate JSON and Markdown reports.
- Provide an overall environment health assessment.

Recommended report directory:

```text
reports/environment/
```

Recommended report categories:

```text
reports/environment/
├── discovery/
├── validation/
├── security/
├── repair/
├── schema-sync/
└── summary/
```

Reports must not contain:

- Secret values.
- Passwords.
- API keys.
- Database credentials.
- Session tokens.
- Private keys.
- Backup passphrases.

Report severity levels:

| Severity | Meaning |
|—|—|
| `critical` | Immediate security or configuration failure |
| `high` | Serious security or runtime risk |
| `medium` | Significant configuration issue |
| `low` | Minor issue or recommended improvement |
| `info` | Informational observation |

A report score is an operational indicator, not a formal security certification.

—

### 5.6 Environment Schema Synchronization

**File:** `environment-schema-sync.js`  
**Policy:** `MO-ENVIRONMENT-SCHEMA-SYNC-001`

Purpose:

- Read the central environment schema.
- Compare schema properties with environment templates.
- Detect missing declarations.
- Detect obsolete declarations.
- Detect duplicate declarations.
- Generate a sanitized `.env.example`.
- Preserve a backup before modifying an existing template.

Check synchronization:

```bash
node tools/environment/environment-schema-sync.js —check
```

Write synchronized template:

```bash
node tools/environment/environment-schema-sync.js —write
```

Strict mode:

```bash
node tools/environment/environment-schema-sync.js —strict
```

The synchronization utility must not copy real secret values into `.env.example`.

Schema synchronization is not a substitute for full JSON Schema validation. If complete Draft 2020-12 compliance is required, use a standards-compliant validator such as AJV.

—

### 5.7 Environment Security Audit

**File:** `environment-security.js`  
**Policy:** `MO-ENVIRONMENT-SECURITY-001`

Purpose:

- Inspect environment-file permissions.
- Detect suspicious secret placeholders.
- Identify risky environment configuration.
- Inspect `.gitignore` coverage.
- Detect unsafe production configuration.
- Generate security findings.

Example:

```bash
node tools/environment/environment-security.js
```

Strict mode:

```bash
node tools/environment/environment-security.js —strict
```

Custom profile:

```bash
node tools/environment/environment-security.js —profile production
```

The audit should distinguish between:

- A file ignored by Git.
- A file tracked by Git.
- A file not currently tracked.
- A file whose Git ignore status is unknown.

A `.gitignore` pattern alone does not prove that a file is untracked. Files already committed to Git remain tracked until removed from the index.

—

### 5.8 Environment Validation

**File:** `environment-validator.js`  
**Policy:** `MO-ENVIRONMENT-VALIDATOR-001`

Purpose:

- Validate environment configuration against the central schema.
- Check required variables.
- Validate supported types and formats.
- Detect invalid values.
- Check production-specific constraints.
- Identify undeclared variables.
- Generate validation reports.

Example:

```bash
node tools/environment/environment-validator.js
```

Strict mode:

```bash
node tools/environment/environment-validator.js —strict
```

Production profile:

```bash
node tools/environment/environment-validator.js —profile production
```

Custom repository root:

```bash
node tools/environment/environment-validator.js —root .
```

Validation must never print the actual value of a failed variable. Error messages should identify the variable name and the reason for failure.

—

## 6. Recommended Execution Order

Run the utilities in the following order during a complete environment audit:

```text
1. Environment Discovery
          |
          v
2. Environment Reader
          |
          v
3. Environment Schema Sync
          |
          v
4. Environment Validation
          |
          v
5. Environment Security Audit
          |
          v
6. Environment Repair
          |
          v
7. Environment Reporter
          |
          v
8. Encrypted Environment Backup
```

The backup step should also be performed before any authorized repair that modifies existing environment files.

Do not automatically apply repairs simply because validation or security checks fail.

—

## 7. Recommended Local Commands

Run from the repository root.

### Discovery

```bash
node tools/environment/environment-discovery.js
```

### Validation

```bash
node tools/environment/environment-validator.js
```

### Security audit

```bash
node tools/environment/environment-security.js
```

### Schema synchronization check

```bash
node tools/environment/environment-schema-sync.js —check
```

### Consolidated report

```bash
node tools/environment/environment-reporter.js
```

### Complete audit

```bash
node tools/environment/environment-discovery.js &&
node tools/environment/environment-validator.js &&
node tools/environment/environment-security.js &&
node tools/environment/environment-schema-sync.js —check
```

This sequence assumes the listed scripts and their documented CLI options are implemented and compatible.

—

## 8. CI/CD Integration

The environment toolkit can be integrated into GitHub Actions.

Recommended CI checks:

1. Confirm the supported Node.js runtime.
2. Install dependencies using the committed lockfile.
3. Validate the environment schema.
4. Check environment-template synchronization.
5. Run environment discovery.
6. Run environment validation using CI-provided configuration.
7. Run environment security checks.
8. Generate sanitized reports.
9. Fail the workflow for configured critical or high-severity findings.

Example workflow step:

```yaml
- name: Validate environment schema synchronization
  run: node tools/environment/environment-schema-sync.js —check

- name: Discover environment configuration
  run: node tools/environment/environment-discovery.js —strict

- name: Validate environment configuration
  run: node tools/environment/environment-validator.js —strict

- name: Audit environment security
  run: node tools/environment/environment-security.js —strict
```

CI must use GitHub Actions secrets or an approved secret manager for sensitive values.

Never upload raw `.env` files or decrypted backups as workflow artifacts.

Do not expose secret values through:

- `echo`
- `printenv`
- `env`
- Debug logging
- Shell tracing
- Unredacted exception messages
- Workflow artifacts

—

## 9. Security Requirements

All environment utilities must follow these requirements.

### Filesystem security

- Reject symbolic links when reading or writing protected files.
- Restrict filesystem access to the intended repository root.
- Avoid path traversal.
- Use atomic file replacement where applicable.
- Apply restrictive permissions to secret-bearing files.
- Avoid following unexpected directory links.

### Secret handling

- Never log secret values.
- Never include secret values in reports.
- Never commit production `.env` files.
- Never put secrets in source code.
- Never place backup passphrases in command-line arguments.
- Prefer a managed secret store for production deployments.
- Rotate exposed credentials immediately.

### Data integrity

- Validate before applying modifications.
- Preserve original files before authorized changes.
- Verify backup authentication and integrity during restoration.
- Record operation status and timestamps.
- Avoid destructive automatic repair.

### Production controls

Production configuration should enforce:

- `NODE_ENV=production`.
- Strong session and authentication secrets.
- Explicit CORS origins.
- Secure database connectivity.
- Disabled debug mode.
- Restricted administrative access.
- Secure cookie configuration.
- Approved payment-provider credentials.
- No wildcard production CORS policy.

—

## 10. Exit Code Convention

Recommended process exit codes:

| Code | Meaning |
|—:|—|
| `0` | Successful execution; no blocking findings |
| `1` | Validation or policy failure |
| `2` | Invalid command-line arguments |
| `3` | Missing or invalid configuration |
| `4` | Filesystem or permission error |
| `5` | Schema or parsing error |
| `6` | Security policy violation |
| `7` | Backup or cryptographic operation failure |
| `8` | Unexpected internal error |

Individual scripts may use a narrower exit-code set. The implementation and CI workflow must agree on the actual contract.

—

## 11. Reporting and Retention

Recommended output locations:

```text
reports/environment/
    discovery/
    validation/
    security/
    repair/
    schema-sync/
    summary/
```

Recommended backup location:

```text
.medorbits-backups/environment/
```

Reports should be sanitized before storage or upload.

Retention policies should distinguish:

- Routine CI reports.
- Production audit reports.
- Security incident evidence.
- Encrypted environment backups.

Do not retain secrets in diagnostic reports merely to simplify troubleshooting.

—

## 12. Dependencies

The utilities should prefer Node.js built-in modules wherever practical.

Potential built-in modules include:

```javascript
node:crypto
node:fs
node:fs/promises
node:path
node:os
node:process
node:util
node:url
```

For complete JSON Schema Draft 2020-12 validation, use:

```text
ajv
ajv-formats
```

Dependencies should be declared in the appropriate package manifest and installed from the committed lockfile.

—

## 13. Implementation and Compatibility Requirements

Before treating the toolkit as production-ready, verify:

- Every documented file exists.
- Every imported module exports the expected functions.
- All CLI flags are implemented.
- All report paths resolve consistently from the repository root.
- Schema references resolve correctly.
- Environment precedence is documented and tested.
- Sensitive values are excluded from all report paths.
- Symlink and path traversal protections work.
- File writes are atomic.
- Backup and restore compatibility is tested.
- CI exit codes match the documented behavior.
- Node.js compatibility matches the root package policy.

The environment reader is a shared dependency. Its function signature and return structure must remain consistent with the discovery, validation, repair, and reporting utilities.

—

## 14. Operational Checklist

### Before deployment

- [ ] Environment schema is present and valid.
- [ ] Required production variables are configured.
- [ ] Database connection is configured securely.
- [ ] Session secrets meet policy.
- [ ] CORS origins are explicitly configured.
- [ ] No production secrets are committed.
- [ ] Environment security audit passes.
- [ ] Environment validation passes.
- [ ] Environment template is synchronized.
- [ ] Reports are sanitized.

### Before environment repair

- [ ] Review the proposed changes.
- [ ] Create a protected backup.
- [ ] Confirm the target environment.
- [ ] Confirm the affected variable names.
- [ ] Obtain authorization for sensitive changes.
- [ ] Verify the repaired configuration.
- [ ] Record the repair outcome.

### Before production release

- [ ] CI environment checks pass.
- [ ] Production secrets are supplied through an approved secret manager.
- [ ] No plaintext backup is included in release artifacts.
- [ ] Runtime compatibility is confirmed.
- [ ] Rollback and recovery procedures are documented.

—

## 15. Governance

| Field | Value |
|—|—|
| Organization | MedOrbits Global |
| Toolkit | Environment Management |
| Policy ID | `MO-ENVIRONMENT-TOOLKIT-001` |
| Version | `1.0.0` |
| Runtime | Node.js 22.19+, 24.x, or 26+ |
| Package Manager | npm 10.9+ |
| Database Standard | PostgreSQL |
| Configuration Format | Environment variables and JSON Schema |
| Report Format | JSON and Markdown |
| Backup Encryption | AES-256-GCM |
| Documentation Status | Active Development |

—

## 16. Important Notice

This README describes the intended toolkit architecture and operational contracts. It does not establish that every listed script, CLI option, schema, report generator, or recovery workflow has been implemented or tested.

Before production adoption, verify each implementation against this documentation and run the complete CI test suite.

**Maintained as part of the MedOrbits Global repository.**
