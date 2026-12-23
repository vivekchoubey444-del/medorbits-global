# MedOrbits Environment Management Toolkit

**Directory:** `/tools/environment/`  
**Package:** MedOrbits Global  
**Documentation Version:** 2.0.0  
**Project Version:** 4.1.0  
**Policy:** MO-ENVIRONMENT-TOOLKIT-001  
**Status:** Active Development  
**Runtime:** Node.js `^22.19.0 || ^24.0.0 || >=26.0.0`  
**Package Manager:** npm `>=10.9.0`  
**Database Standard:** PostgreSQL  
**License:** UNLICENSED

—

## 1. Purpose

The MedOrbits Environment Management Toolkit provides a centralized collection of utilities for discovering, reading, validating, securing, repairing, backing up, synchronizing, and reporting application environment configuration.

The toolkit establishes a consistent operational interface for environment management across:

- Local development
- Automated testing
- Continuous integration
- Staging deployments
- Production deployments
- Administrative maintenance
- Configuration recovery

Its objectives are to:

1. Discover environment files and declared variable names.
2. Read configuration without unnecessarily exposing secrets.
3. Validate configuration against a centralized JSON Schema.
4. Detect missing, malformed, duplicated, and unsupported configuration.
5. Identify environment-file permission and repository-exposure risks.
6. Generate consistent environment templates from the central schema.
7. Create encrypted backups of protected environment files.
8. Perform approved configuration repairs.
9. Generate sanitized machine-readable and human-readable reports.
10. Integrate environment checks into CI/CD workflows.

### Security principle

Environment values are sensitive by default unless explicitly classified otherwise.

The toolkit must never expose secret values through:

- Terminal output
- Application logs
- Error messages
- JSON reports
- Markdown reports
- CI/CD artifacts
- Debug output
- Exception stack traces containing configuration values

A variable name and its validation status may be reported without revealing its value.

—

## 2. Directory Structure

The intended directory structure is:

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
| `environment-backup.js` | Creates authenticated encrypted backups of eligible environment files. |
| `environment-discovery.js` | Discovers environment files and declared variable names. |
| `environment-reader.js` | Reads and normalizes configuration using an explicit profile and precedence policy. |
| `environment-repair.js` | Performs approved and controlled environment repairs. |
| `environment-reporter.js` | Produces consolidated sanitized environment audit reports. |
| `environment-schema-sync.js` | Synchronizes environment templates with the central schema. |
| `environment-security.js` | Audits environment-file security and repository exposure. |
| `environment-validator.js` | Validates environment configuration against the central schema. |

### Implementation requirements

Each utility should:

- Be independently executable where practical.
- Export documented reusable functions.
- Use repository-root-relative path resolution.
- Avoid modifying configuration during read-only operations.
- Return consistent structured results.
- Use explicit exit codes.
- Avoid source-time side effects.
- Avoid logging configuration values.

The reader is the shared configuration-loading component. Other utilities should consume its documented interface rather than implementing competing parsing and precedence rules.

—

## 3. Configuration Sources

The toolkit recognizes the following conventional configuration files:

```text
Repository Root
│
├── .env
├── .env.local
├── .env.development
├── .env.production
├── .env.test
├── .env.example
├── .env.development.example
├── .env.production.example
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

This is a discovery convention, not a declaration that every file or directory already exists.

### 3.1 Environment-file classification

| File | Classification |
|—|—|
| `.env` | Default environment configuration |
| `.env.local` | Local overrides |
| `.env.development` | Development configuration |
| `.env.production` | Production configuration |
| `.env.test` | Test configuration |
| `.env.example` | Non-secret configuration template |
| `.env.*.example` | Non-secret configuration template |

### 3.2 Configuration precedence

The actual loading precedence must be implemented and documented in `environment-reader.js`.

The reader must define:

- Profile selection.
- File discovery order.
- Override precedence.
- Handling of existing `process.env` values.
- Duplicate declaration behavior.
- Missing-file behavior.
- Missing-variable behavior.
- Whether empty values override earlier values.
- Whether values are expanded or interpolated.
- Whether variable references are supported.

Do not infer loading precedence from filenames or this README.

### 3.3 Environment-file safety

Template files must never contain:

- Production credentials.
- Real database passwords.
- API access tokens.
- Session secrets.
- Private keys.
- Backup passphrases.
- Payment-provider secrets.
- OAuth client secrets.

Use clearly identified placeholders where values are required.

—

## 4. Central Environment Schema

**Canonical schema:**

```text
config/environment.schema.json
```

The central schema is the authoritative validation contract for supported application environment variables.

It should define:

- Required variables.
- Optional variables.
- Data types.
- Accepted formats.
- Allowed values.
- Minimum and maximum lengths.
- Validation patterns.
- Sensitive-variable classifications.
- Environment-specific requirements.
- Safe defaults where applicable.
- Descriptions and operational guidance.

### 4.1 Schema requirements

The schema should use JSON Schema Draft 2020-12.

Example fragment:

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
      ],
      “description”: “Application execution environment.”
    },
    “PORT”: {
      “type”: “integer”,
      “minimum”: 1,
      “maximum”: 65535,
      “description”: “Application listening port.”
    },
    “DATABASE_CLIENT”: {
      “type”: “string”,
      “const”: “postgres”,
      “description”: “Canonical database client.”
    },
    “DATABASE_URL”: {
      “type”: “string”,
      “minLength”: 1,
      “format”: “uri”,
      “writeOnly”: true,
      “description”: “PostgreSQL connection URL.”
    },
    “SESSION_SECRET”: {
      “type”: “string”,
      “minLength”: 32,
      “writeOnly”: true,
      “description”: “Application session signing secret.”
    }
  },
  “required”: [
    “NODE_ENV”,
    “DATABASE_CLIENT”,
    “DATABASE_URL”,
    “SESSION_SECRET”
  ]
}
```

This is an illustrative fragment, not a complete production schema.

### 4.2 Schema design considerations

The production schema must account for every supported environment variable consumed by the actual application.

In particular:

- `additionalProperties: false` requires an accurate inventory of supported variables.
- Optional integration variables must be declared if the application consumes them.
- Development, test, staging and production profiles may have different requirements.
- Conditional validation should be used where requirements depend on another variable.
- PostgreSQL URL validation must account for supported connection-string formats.
- Unknown variables should be classified according to an explicit policy rather than silently discarded.

### 4.3 Type conversion

Environment variables are normally received as strings.

The reader or validator must perform deliberate type conversion before schema validation.

Supported conversions should include:

- String to integer.
- String to number.
- String to boolean.
- String to enumerated value.
- URL and connection-string parsing.

Conversion must reject malformed values rather than silently replacing them.

### 4.4 Sensitive-field classification

JSON Schema’s `writeOnly` is an annotation; it does not automatically redact values from application output.

The toolkit must independently implement sensitive-variable classification and redaction.

All consumers must honor that classification.

—

## 5. Utility Documentation

### 5.1 Environment Backup

**File:** `environment-backup.js`  
**Policy:** `MO-ENVIRONMENT-BACKUP-001`

Purpose:

- Locate eligible environment files.
- Encrypt file contents before writing backups.
- Use authenticated encryption.
- Derive encryption keys from a protected passphrase.
- Restrict backup directory and file permissions.
- Preserve backup metadata without exposing plaintext.
- Support dry-run operation.

#### Required encryption

The backup implementation should use:

- AES-256-GCM authenticated encryption.
- Scrypt-based key derivation.
- A unique cryptographically secure salt per backup.
- A unique initialization vector per backup.
- Authentication-tag verification.
- SHA-256 checksums for backup-file integrity metadata.
- Atomic output-file creation.
- Restrictive filesystem permissions.

#### Required secret

```text
MEDORBITS_BACKUP_PASSPHRASE
```

The passphrase must contain at least 16 characters.

The implementation should obtain it from an approved secret-management mechanism or protected process environment.

Do not place the passphrase directly in command-line arguments, shell history, source files, or reports.

#### Examples

```bash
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

#### Backup security requirements

The backup implementation must:

1. Reject symbolic-link input files.
2. Reject unsafe output directories.
3. Avoid writing plaintext temporary backups.
4. Use exclusive file creation where appropriate.
5. Prevent accidental overwrite of existing backups.
6. Use unique backup identifiers.
7. Authenticate encrypted data before accepting it as valid.
8. Avoid exposing passphrases or file contents in errors.
9. Clean up incomplete temporary files.
10. Record backup metadata without recording secrets.

#### Important recovery limitation

A backup utility is not a complete disaster-recovery solution.

A corresponding authenticated decryption and restore implementation must be developed and tested before relying on these backups for recovery.

A checksum is useful for detecting file corruption, but it does not replace AES-GCM authentication.

—

### 5.2 Environment Discovery

**File:** `environment-discovery.js`  
**Policy:** `MO-ENVIRONMENT-DISCOVERY-001`

Purpose:

- Discover recognized environment files.
- Identify declared variable names.
- Detect duplicate declarations.
- Identify missing required variables.
- Detect empty or placeholder sensitive values.
- Inspect file permissions.
- Identify repository-tracked environment files.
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

Discovery must not:

- Execute environment files.
- Change `process.env`.
- Modify configuration files.
- Print secret values.
- Treat a discovered variable as automatically valid.
- Treat a missing file as proof that the application is misconfigured without considering the selected profile.

—

### 5.3 Environment Reader

**File:** `environment-reader.js`

Purpose:

- Read eligible environment configuration.
- Normalize variable names and values.
- Apply an explicit profile and precedence policy.
- Detect duplicate declarations.
- Provide configuration metadata to other utilities.
- Avoid unintended modifications to `process.env`.

#### Expected integration contract

```javascript
const environment = await readEnvironment({
  root: process.cwd(),
  profile: “development”
});
```

#### Recommended return structure

```javascript
{
  values: {},
  variableNames: [],
  files: [],
  profile: “development”,
  diagnostics: []
}
```

The actual return structure must be documented in the implementation.

#### Reader requirements

- Do not mutate `process.env` unless explicitly requested.
- Do not log parsed values.
- Distinguish missing variables from empty variables.
- Reject unsupported profile names.
- Define duplicate-variable behavior.
- Define file-loading precedence.
- Detect malformed declarations.
- Reject symbolic links for protected environment files.
- Enforce repository-root path containment.
- Provide sanitized diagnostics.

The reader must not silently change the configuration selected by the application.

—

### 5.4 Environment Repair

**File:** `environment-repair.js`

Purpose:

- Identify supported configuration defects.
- Propose safe corrections.
- Apply explicitly authorized repairs.
- Preserve original files before modification.
- Record changes without recording secret values.

#### Required safeguards

1. Default to audit or dry-run mode.
2. Never silently replace an existing secret.
3. Never generate production secrets without explicit authorization.
4. Never overwrite an environment file without a recoverable backup.
5. Reject symbolic links and unsafe filesystem targets.
6. Enforce repository-root path containment.
7. Use atomic file replacement.
8. Restrict permissions on generated files.
9. Report changed variable names, not values.
10. Preserve unrelated variables and comments where practical.

#### Dry-run

```bash
node tools/environment/environment-repair.js —dry-run
```

#### Apply authorized repairs

```bash
node tools/environment/environment-repair.js —apply
```

The `—apply` option must be explicitly implemented and tested before use.

#### Repair restrictions

The utility must distinguish:

- Missing non-secret variables.
- Missing secret variables.
- Invalid values.
- Unsupported values.
- Duplicate declarations.
- Obsolete declarations.
- Environment-specific policy violations.

A repair operation must not invent database credentials, payment credentials, authentication tokens, or production secrets.

—

### 5.5 Environment Reporter

**File:** `environment-reporter.js`

Purpose:

- Aggregate environment discovery results.
- Include validation findings.
- Include security audit findings.
- Summarize authorized repair operations.
- Include schema synchronization results.
- Generate JSON and Markdown reports.
- Provide an overall environment health assessment.

#### Recommended report directory

```text
reports/environment/
├── discovery/
├── validation/
├── security/
├── repair/
├── schema-sync/
└── summary/
```

#### Report severity levels

| Severity | Meaning |
|—|—|
| `critical` | Immediate security or configuration failure |
| `high` | Serious security or runtime risk |
| `medium` | Significant configuration issue |
| `low` | Minor issue or recommended improvement |
| `info` | Informational observation |

#### Report requirements

Reports must not contain:

- Secret values.
- Passwords.
- API keys.
- Database credentials.
- Session tokens.
- Private keys.
- Backup passphrases.
- Plaintext environment-file contents.

Reports should include:

- Report identifier.
- Timestamp.
- Project version.
- Environment profile.
- Utility versions.
- Check results.
- Finding identifiers.
- Severity levels.
- Sanitized variable names.
- Operation status.
- Schema version where applicable.

A health score is an operational indicator, not a formal security certification.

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
- Generate sanitized environment templates.
- Preserve original templates before authorized modifications.

#### Check synchronization

```bash
node tools/environment/environment-schema-sync.js —check
```

#### Write synchronized template

```bash
node tools/environment/environment-schema-sync.js —write
```

#### Strict mode

```bash
node tools/environment/environment-schema-sync.js —strict
```

#### Synchronization requirements

- Never copy actual secret values into templates.
- Use documented placeholders for sensitive variables.
- Preserve existing non-secret descriptions where possible.
- Detect duplicate template declarations.
- Do not silently remove unknown variables.
- Back up an existing template before modification.
- Use atomic file replacement.
- Restrict output permissions appropriately.
- Keep schema and template synchronization status separate from runtime validation.

Schema synchronization is not a substitute for full JSON Schema validation.

For complete Draft 2020-12 compliance, use a standards-compliant validator such as AJV.

—

### 5.7 Environment Security Audit

**File:** `environment-security.js`  
**Policy:** `MO-ENVIRONMENT-SECURITY-001`

Purpose:

- Inspect environment-file permissions.
- Detect suspicious secret placeholders.
- Identify risky environment configuration.
- Inspect `.gitignore` coverage.
- Detect environment files tracked by Git.
- Identify unsafe production configuration.
- Generate sanitized security findings.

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

#### Git exposure classification

The audit must distinguish between:

1. A file ignored by Git.
2. A file tracked by Git.
3. A file not currently tracked.
4. A file whose ignore status is unknown.

A `.gitignore` pattern alone does not prove that a file is untracked.

Files already committed to Git remain tracked until removed from the index.

#### Security checks

The audit should inspect:

- Environment-file permissions.
- Symbolic links.
- File ownership where supported.
- Git tracking status.
- Git ignore behavior.
- Placeholder secrets.
- Weak or missing required secrets.
- Unsafe production debug settings.
- Wildcard production CORS configuration.
- Insecure cookie configuration.
- Database connection configuration.
- Missing production-specific requirements.

A configuration finding must be based on the actual schema and application policy rather than assumptions about variable names.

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
- Generate sanitized validation reports.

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

#### Validation requirements

- Use the canonical environment schema.
- Validate the selected environment profile.
- Convert environment strings deliberately.
- Validate formats and enumerated values.
- Reject malformed configuration.
- Distinguish missing and empty values.
- Report variable names without printing values.
- Use consistent error codes.
- Avoid automatic configuration changes.

Validation must not expose actual values in exception messages or report details.

—

## 6. Recommended Execution Order

The complete environment management workflow should follow this order:

```text
1. Environment Discovery
          |
          v
2. Environment Reader
          |
          v
3. Environment Schema Synchronization Check
          |
          v
4. Environment Validation
          |
          v
5. Environment Security Audit
          |
          v
6. Encrypted Backup
          |
          v
7. Authorized Environment Repair
          |
          v
8. Post-Repair Validation
          |
          v
9. Post-Repair Security Audit
          |
          v
10. Environment Reporter
```

### Execution policy

- Discovery, reading, schema checks, validation and security audits should be read-only.
- Backup must occur before any authorized repair that modifies existing environment files.
- Repair requires explicit authorization.
- Validation and security checks must be repeated after repairs.
- Reporting must use sanitized findings.
- A failed check must not automatically trigger a repair.

—

## 7. Recommended Local Commands

Run commands from the repository root.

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

### Encrypted backup

```bash
node tools/environment/environment-backup.js
```

### Complete read-only audit

```bash
node tools/environment/environment-discovery.js &&
node tools/environment/environment-validator.js &&
node tools/environment/environment-security.js &&
node tools/environment/environment-schema-sync.js —check
```

This sequence assumes that the listed scripts, dependencies, and CLI options have been implemented.

### Repair workflow

```bash
node tools/environment/environment-repair.js —dry-run
```

After reviewing the proposed changes:

```bash
node tools/environment/environment-backup.js &&
node tools/environment/environment-repair.js —apply &&
node tools/environment/environment-validator.js &&
node tools/environment/environment-security.js
```

This workflow must only be used after the backup and repair implementations have been tested.

—

## 8. CI/CD Integration

The toolkit can be integrated into GitHub Actions.

### Recommended CI checks

1. Confirm the supported Node.js runtime.
2. Install dependencies from the committed lockfile.
3. Validate the environment schema.
4. Check environment-template synchronization.
5. Run environment discovery.
6. Run environment validation with CI-provided configuration.
7. Run environment security checks.
8. Generate sanitized reports.
9. Fail the workflow for configured critical or high-severity findings.

### Example GitHub Actions steps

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

### CI security requirements

CI must use GitHub Actions secrets or an approved secret manager for sensitive values.

Never upload raw `.env` files or decrypted backups as workflow artifacts.

Never expose secret values through:

- `echo`
- `printenv`
- `env`
- Debug logging
- Shell tracing
- Unredacted exception messages
- Workflow artifacts

The toolkit must not assume that every environment variable is available to every CI job.

Use separate configuration profiles and minimum required permissions.

—

## 9. Security Requirements

All environment utilities must follow these requirements.

### 9.1 Filesystem security

- Reject symbolic links when accessing protected files.
- Restrict operations to the intended repository root.
- Prevent path traversal.
- Use atomic file replacement where applicable.
- Apply restrictive permissions to secret-bearing files.
- Avoid following unexpected directory links.
- Use exclusive file creation for new protected outputs.
- Avoid predictable temporary files.
- Clean up incomplete temporary artifacts.

### 9.2 Secret handling

- Never log secret values.
- Never include secret values in reports.
- Never commit production `.env` files.
- Never place credentials in source code.
- Never put backup passphrases in command-line arguments.
- Prefer a managed secret store for production deployments.
- Rotate exposed credentials immediately.
- Avoid storing secrets in exception metadata.
- Do not assume that schema annotations automatically redact secrets.

### 9.3 Data integrity

- Validate before applying modifications.
- Preserve original files before authorized changes.
- Verify authenticated backup data during restoration.
- Record operation status and timestamps.
- Avoid destructive automatic repair.
- Use atomic output replacement.
- Verify the final output after modification.

### 9.4 Production controls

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
- Approved upload and storage configuration.
- Restricted access to sensitive configuration.

These are configuration requirements. Their actual enforcement must be implemented by the application and deployment environment.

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

Individual scripts may use a narrower exit-code set.

The implementation, documentation and CI workflow must agree on the actual exit-code contract.

A warning should not automatically produce a failure unless strict mode or an explicit severity policy requires it.

—

## 11. Reporting and Retention

### Recommended output locations

```text
reports/
└── environment/
    ├── discovery/
    ├── validation/
    ├── security/
    ├── repair/
    ├── schema-sync/
    └── summary/
```

### Recommended backup location

```text
.medorbits-backups/
└── environment/
```

### Reporting requirements

- Reports must be sanitized before storage or upload.
- Reports must not contain environment-file contents.
- Reports should use stable finding identifiers.
- Reports should identify the selected profile.
- Reports should record timestamps and utility versions.
- Reports should distinguish warnings from blocking failures.

### Retention categories

Retention policies should distinguish:

- Routine CI reports.
- Production audit reports.
- Security incident evidence.
- Encrypted environment backups.

Do not retain secrets in diagnostic reports merely to simplify troubleshooting.

Retention policies must be documented and implemented separately from report generation.

—

## 12. Dependencies

The utilities should prefer Node.js built-in modules wherever practical.

### Recommended built-in modules

```javascript
node:crypto
node:fs
node:fs/promises
node:path
node:os
node:process
node:util
node:url
node:stream
node:stream/promises
```

### Optional dependencies

For complete JSON Schema Draft 2020-12 validation:

```text
ajv
ajv-formats
```

Dependencies must be declared in the appropriate package manifest and installed from the committed lockfile.

### Dependency governance

- Avoid unnecessary runtime dependencies.
- Pin compatible versions through the lockfile.
- Review dependency advisories.
- Do not dynamically download validation libraries.
- Do not execute remote schema code.
- Prefer local schema files.
- Keep dependency upgrades separate from environment repair.

—

## 13. Testing Requirements

Before production adoption, test the following categories.

### 13.1 Unit tests

- Environment declaration parsing.
- Quoted and unquoted values.
- Empty values.
- Duplicate declarations.
- Invalid variable names.
- Type conversion.
- Schema validation.
- Sensitive-variable classification.
- URL validation.
- Profile selection.
- Precedence resolution.

### 13.2 Filesystem tests

- Missing files.
- Unreadable files.
- Symbolic links.
- Path traversal attempts.
- Invalid directory permissions.
- Atomic file replacement.
- Existing output files.
- Temporary-file cleanup.
- Concurrent write attempts.

### 13.3 Security tests

- Secret redaction.
- Git-tracked environment files.
- Weak placeholder detection.
- Production policy validation.
- Unsafe CORS configuration.
- Insecure cookie configuration.
- Backup authentication failures.
- Invalid encryption passphrases.
- Corrupted backup files.

### 13.4 Integration tests

- Discovery and reader compatibility.
- Reader and validator compatibility.
- Validator and reporter compatibility.
- Schema sync and template compatibility.
- Backup and authenticated restore compatibility.
- Repair and post-repair validation.
- CI exit-code behavior.

Use synthetic test secrets and isolated temporary directories. Never use production credentials in test fixtures.

—

## 14. Implementation and Compatibility Requirements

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
- The canonical PostgreSQL configuration is handled correctly.
- Every supported environment variable is represented in the schema.
- Repair operations require explicit authorization.
- No utility modifies configuration unexpectedly.

### Shared module contract

The environment reader is a shared dependency.

Its function signature, options, return structure, error contract and security behavior must remain consistent across discovery, validation, repair, security and reporting utilities.

Changes to the reader contract require coordinated updates to its consumers and integration tests.

—

## 15. Operational Checklist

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
- [ ] Backup and recovery procedures are documented.

### Before environment repair

- [ ] Review the proposed changes.
- [ ] Create a protected encrypted backup.
- [ ] Confirm the target environment.
- [ ] Confirm affected variable names.
- [ ] Obtain authorization for sensitive changes.
- [ ] Verify that original files can be recovered.
- [ ] Apply only approved changes.
- [ ] Verify the repaired configuration.
- [ ] Record the repair outcome without secret values.

### Before production release

- [ ] CI environment checks pass.
- [ ] Production secrets are supplied through an approved secret manager.
- [ ] No plaintext backup is included in release artifacts.
- [ ] Runtime compatibility is confirmed.
- [ ] Database configuration is validated.
- [ ] Rollback and recovery procedures are documented.
- [ ] Production configuration is reviewed.
- [ ] Audit reports are sanitized.

—

## 16. Governance

| Field | Value |
|—|—|
| Organization | MedOrbits Global |
| Toolkit | Environment Management |
| Policy ID | `MO-ENVIRONMENT-TOOLKIT-001` |
| Documentation Version | `2.0.0` |
| Project Version | `4.1.0` |
| License | `UNLICENSED` |
| Runtime | Node.js 22.19+, 24.x, or 26+ |
| Package Manager | npm 10.9+ |
| Database Standard | PostgreSQL |
| Configuration Format | Environment variables and JSON Schema |
| Schema Standard | JSON Schema Draft 2020-12 |
| Report Format | JSON and Markdown |
| Backup Encryption | AES-256-GCM |
| Key Derivation | Scrypt |
| Documentation Status | Active Development |

### Version governance

The toolkit documentation version is independent of:

- Root application version.
- Toolkit implementation version.
- Environment schema version.
- Individual backup format version.
- Report format version.

Changes to backup formats or shared module contracts must be versioned and documented independently.

—

## 17. Important Notice

This README defines the intended toolkit architecture, security controls and operational contracts.

It does not establish that every listed script, CLI option, schema, report generator, encryption workflow, or recovery procedure has been implemented or tested.

A documented feature must not be treated as an implemented feature.

Before production adoption:

1. Verify that each implementation exists.
2. Verify its documented CLI and module interfaces.
3. Run the unit and integration test suites.
4. Test encrypted backup authentication and recovery.
5. Verify secret redaction across all report paths.
6. Validate the toolkit against the actual application configuration.
7. Confirm CI/CD integration and exit-code behavior.

**Maintained as part of the MedOrbits Global repository.**
