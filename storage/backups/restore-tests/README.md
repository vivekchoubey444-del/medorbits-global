# MEDORBITS GLOBAL
# BACKUP RESTORE TESTING

**File:** `/storage/backups/restore-tests/README.md`  
**Document Version:** 2.0.0  
**Policy ID:** `MO-BACKUP-RESTORE-README-002`  
**Classification:** Internal — Disaster Recovery  
**Status:** Approved Specification  

—

## 1. Overview

The Backup Restore Testing directory provides a controlled location for documenting, validating, and recording backup restoration tests for MedOrbits Global.

Its primary purpose is to establish evidence that retained backups can be successfully recovered and that the recovered data and services meet defined operational requirements.

Backup creation alone does not establish recoverability.

Every backup strategy must include an appropriate restoration validation process.

## 2. Objectives

The restore-testing framework is designed to:

- Validate backup archive integrity.
- Verify backup checksum metadata.
- Verify digital signatures where configured.
- Validate backup manifest consistency.
- Test archive extraction.
- Test database recovery.
- Validate recovered application configuration.
- Confirm application functionality after restoration.
- Measure recovery duration.
- Evaluate data consistency.
- Identify recovery failures.
- Maintain auditable test evidence.
- Support business continuity and disaster recovery.

## 3. Directory Policy

All restore-test artifacts must be stored directly inside:

`/storage/backups/restore-tests/`

**This directory must remain flat.**

Requirements:

- No nested directories.
- No per-test directories.
- No date-based directories.
- No environment-based directories.
- No category-based directories.
- No temporary subdirectories.

Each test artifact must use a unique filename.

## 4. Approved File Structure

```text
storage/
└── backups/
    └── restore-tests/
        ├── .gitkeep
        ├── README.md
        ├── RESTORE-TEST-<UTC-TIMESTAMP>-<UNIQUE-ID>.manifest
        ├── RESTORE-TEST-<UTC-TIMESTAMP>-<UNIQUE-ID>.log
        ├── RESTORE-TEST-<UTC-TIMESTAMP>-<UNIQUE-ID>.report
        ├── RESTORE-TEST-<UTC-TIMESTAMP>-<UNIQUE-ID>.checksum
        └── RESTORE-TEST-<UTC-TIMESTAMP>-<UNIQUE-ID>.signature
```

The listed artifact extensions describe recommended formats and purposes. Their schemas must be defined before implementation.

The example names are illustrative only.

## 5. File Classification

| File | Purpose |
|—|—|
| `.gitkeep` | Preserves the directory in Git |
| `README.md` | Documents directory governance |
| `.manifest` | Records test metadata and execution details |
| `.log` | Records execution events and diagnostics |
| `.report` | Records test results and recovery assessment |
| `.checksum` | Protects report integrity through digest verification |
| `.signature` | Provides authenticity for signed test evidence |

Actual test artifacts must not contain unprotected production secrets or unnecessary personal information.

## 6. Naming Convention

Required pattern:

`RESTORE-TEST-<UTC-TIMESTAMP>-<UNIQUE-ID>.<EXTENSION>`

Components:

| Component | Requirement |
|—|—|
| Prefix | `RESTORE-TEST` |
| Timestamp | UTC, `YYYYMMDDTHHmmssZ` |
| Unique ID | Collision-resistant identifier |
| Extension | Artifact-specific extension |

Example:

```text
RESTORE-TEST-20261222T120000Z-AB12CD34.manifest
RESTORE-TEST-20261222T120000Z-AB12CD34.log
RESTORE-TEST-20261222T120000Z-AB12CD34.report
RESTORE-TEST-20261222T120000Z-AB12CD34.checksum
RESTORE-TEST-20261222T120000Z-AB12CD34.signature
```

All files belonging to one test operation must share the same timestamp and unique identifier.

## 7. Restore-Test Types

### 7.1 Archive Integrity Test

Confirms that a backup archive:

- Exists.
- Is readable.
- Matches its recorded size.
- Passes checksum verification.
- Passes signature verification when signatures are required.

### 7.2 Manifest Validation Test

Confirms that backup metadata:

- Uses a supported schema.
- Contains required fields.
- Identifies the correct archive.
- References the correct checksum.
- Has consistent backup identifiers.
- Has valid lifecycle metadata.

### 7.3 Archive Extraction Test

Confirms that the archive can be extracted safely.

Validation must include:

- Archive format recognition.
- Extraction error detection.
- File count consistency where recorded.
- Path traversal protection.
- Unexpected symbolic link handling.
- File permission validation.
- Expected content verification.

### 7.4 Database Restoration Test

Validates restoration of supported database backup artifacts.

Depending on the deployed architecture, this may include PostgreSQL, MySQL, or another approved database engine.

Validation should include:

- Database startup.
- Schema availability.
- Required table availability.
- Migration compatibility.
- Referential integrity.
- Record consistency.
- Application database connectivity.

Do not assume a database engine is deployed unless confirmed by the actual environment.

### 7.5 Application Recovery Test

Validates recovery of application components and dependencies.

Potential checks include:

- Configuration availability.
- Dependency availability.
- Service startup.
- Health endpoint response.
- Authentication functionality.
- Database connectivity.
- Critical API functionality.
- Background worker availability.
- Static asset availability.

### 7.6 Disaster Recovery Exercise

Tests the documented recovery procedure under controlled conditions.

The exercise should evaluate:

- Recovery sequence.
- Team responsibilities.
- Infrastructure availability.
- Data restoration.
- Service availability.
- Security controls.
- Recovery duration.
- Outstanding risks.

## 8. Restore-Test Lifecycle

Recommended lifecycle:

```text
PLANNED
   |
   v
PRECHECK
   |
   v
BACKUP_SELECTED
   |
   v
INTEGRITY_VERIFIED
   |
   v
ISOLATED_ENVIRONMENT_READY
   |
   v
RESTORE_STARTED
   |
   v
RESTORE_COMPLETED
   |
   v
FUNCTIONAL_VALIDATION
   |
   v
EVIDENCE_GENERATED
   |
   v
PASSED / FAILED
   |
   v
REVIEWED
   |
   v
CLOSED
```

Any critical failure must prevent the test from being marked `passed`.

## 9. Test Status Values

Allowed statuses:

| Status | Meaning |
|—|—|
| `planned` | Test is scheduled |
| `running` | Test is executing |
| `passed` | All mandatory checks succeeded |
| `failed` | One or more mandatory checks failed |
| `blocked` | Required dependency is unavailable |
| `cancelled` | Test was intentionally stopped |

A test must not be marked successful solely because the archive was extracted.

## 10. Test Manifest Requirements

Each restore-test operation should generate a manifest.

The manifest should record:

- Schema version.
- Test identifier.
- Backup identifier.
- Backup archive filename.
- Source backup manifest filename.
- Test creation timestamp.
- Execution start timestamp.
- Execution completion timestamp.
- Test type.
- Environment identifier.
- Operator or service identity.
- Test status.
- Validation results.
- Recovery duration.
- RTO assessment.
- RPO assessment.
- Related evidence filenames.

All timestamps must use UTC.

The manifest must not contain secrets or unnecessary personal information.

## 11. Execution Log Requirements

Each test should generate an execution log.

Logs should record:

- Test initialization.
- Backup selection.
- Precheck results.
- Integrity verification.
- Environment preparation.
- Restore operations.
- Validation results.
- Errors and warnings.
- Execution duration.
- Final status.

Logging must:

- Use UTC timestamps.
- Avoid passwords and tokens.
- Avoid unnecessary personal information.
- Protect against unauthorized modification.
- Use structured events where practical.

## 12. Test Report Requirements

Each completed test should produce a report containing:

1. Executive summary.
2. Test identifier.
3. Backup identifier.
4. Test scope.
5. Environment details.
6. Validation procedures.
7. Validation results.
8. Recovery duration.
9. Recovery objective assessment.
10. Failures and warnings.
11. Remediation actions.
12. Reviewer information.
13. Final approval status.

Reports must distinguish between successful archive verification and successful functional recovery.

## 13. Test Environment Isolation

All restoration testing must occur in an isolated environment.

Mandatory controls:

- No production data overwrite.
- No unintended production network access.
- No production traffic routing.
- Dedicated test credentials.
- Restricted network connectivity.
- Controlled access to recovered information.
- Disabled production payment processing.
- Disabled unintended email and SMS delivery.
- Disabled external integrations where appropriate.
- Secure cleanup after testing.

Production backup contents must be handled according to their original data classification.

## 14. Database Restoration Requirements

Database recovery testing must verify:

- Database engine compatibility.
- Backup format compatibility.
- Successful database startup.
- Schema integrity.
- Migration compatibility.
- Required indexes.
- Foreign-key constraints.
- Data consistency.
- Transactional consistency where applicable.
- Application connectivity.

Database credentials must be supplied through an approved secret-management mechanism.

They must never be embedded in test manifests or logs.

## 15. Application Recovery Requirements

After restoring required components, validate:

- Application process startup.
- Configuration loading.
- Environment variable availability.
- Database connectivity.
- Authentication and authorization.
- Critical API routes.
- Required background services.
- Health checks.
- Static resources.
- Dependency connectivity.

Tests must use an approved non-production environment.

## 16. Recovery Time Objective

**Recovery Time Objective (RTO)** is the maximum acceptable duration required to restore a service.

The test must measure actual recovery time.

Example measurement:

```text
Recovery started:  2026-12-22T12:00:00Z
Recovery completed: 2026-12-22T12:35:00Z
Measured recovery: 35 minutes
```

The approved RTO must be defined by the service owner.

A test must not claim RTO compliance without an approved target.

## 17. Recovery Point Objective

**Recovery Point Objective (RPO)** is the maximum acceptable period of data loss measured in time.

The test should record:

- Backup creation timestamp.
- Recovery point timestamp.
- Relevant data freshness evidence.
- Approved RPO target.
- Actual RPO assessment.

The implementation must define how the recovery point is measured.

## 18. Integrity Verification

Before restoration:

1. Validate the source backup manifest.
2. Confirm the archive exists.
3. Confirm archive size.
4. Recalculate the SHA-256 digest.
5. Compare the digest with the trusted checksum record.
6. Verify the digital signature when required.
7. Confirm the backup identifier.
8. Reject inconsistent artifacts.

A failed integrity check must prevent normal restoration.

Any exceptional forensic recovery must follow a separately approved incident procedure.

## 19. Security Requirements

The restore-testing environment must enforce:

- Least-privilege access.
- Encryption at rest where required.
- Secure transport.
- Restricted administrative access.
- Secret-management controls.
- Audit logging.
- Data isolation.
- Secure temporary storage.
- Controlled report access.
- Secure cleanup.

Restore-test evidence must not expose:

- Passwords.
- API keys.
- Session tokens.
- Database credentials.
- Private signing keys.
- Encryption keys.
- Unnecessary personal records.

## 20. Failure Handling

A failed restore test must:

1. Record the failure.
2. Preserve relevant diagnostic evidence.
3. Prevent the test from being marked `passed`.
4. Identify the failing component.
5. Record the recovery impact.
6. Assign a remediation owner.
7. Define corrective actions.
8. Schedule a retest where appropriate.

A failed restore test must not silently disappear from the test history.

## 21. Retention and Cleanup

Restore-test artifacts must follow the approved evidence retention policy.

Cleanup must:

- Avoid deleting active test artifacts.
- Preserve required audit evidence.
- Remove expired sensitive test data securely.
- Coordinate deletion of related test files.
- Protect backup archives from accidental deletion.
- Record cleanup outcomes where required.

Test reports and logs may have different retention requirements from temporary restored data.

## 22. File Permissions

Recommended POSIX permissions for finalized evidence:

```bash
chmod 0640 RESTORE-TEST-*.manifest
chmod 0640 RESTORE-TEST-*.log
chmod 0640 RESTORE-TEST-*.report
chmod 0640 RESTORE-TEST-*.checksum
chmod 0640 RESTORE-TEST-*.signature
```

Ownership and group membership must follow deployment security policy.

Only authorized services and personnel may create or modify test evidence.

## 23. Git Policy

This directory may track:

- `.gitkeep`
- `README.md`

Actual restore-test artifacts must remain excluded from Git where they contain operational evidence, production-derived data, logs, or sensitive metadata.

Do not commit:

- Database dumps.
- Restored production data.
- Backup archives.
- Private credentials.
- Sensitive logs.
- Production configuration.
- Unredacted recovery reports.

## 24. Monitoring and Reporting

The restore-testing process should report:

- Tests planned.
- Tests completed.
- Tests passed.
- Tests failed.
- Tests blocked.
- Average recovery duration.
- RTO compliance.
- RPO compliance.
- Outstanding remediation actions.
- Last successful restore test.

Failed tests must be visible to the responsible operations team.

## 25. Operational Validation Checklist

Before closing a restore test, verify:

- [ ] Test identifier is unique.
- [ ] Source backup is identified.
- [ ] Backup manifest is valid.
- [ ] Archive integrity is verified.
- [ ] Checksum verification succeeds.
- [ ] Signature verification succeeds where required.
- [ ] Test environment is isolated.
- [ ] Archive extraction succeeds.
- [ ] Database restoration succeeds where applicable.
- [ ] Application validation succeeds where applicable.
- [ ] Data consistency is checked.
- [ ] Recovery duration is recorded.
- [ ] RTO assessment is recorded.
- [ ] RPO assessment is recorded.
- [ ] Test report is generated.
- [ ] Sensitive data is protected.
- [ ] Final test status is accurate.
- [ ] Required remediation is assigned.

## 26. Compliance Requirements

A restore test is acceptable only when:

- Its scope is defined.
- Its source backup is identified.
- Its environment is isolated.
- Required integrity checks succeed.
- Mandatory restoration procedures succeed.
- Functional validation is completed.
- Evidence is generated.
- Recovery objectives are assessed.
- Security controls are applied.
- The result is reviewed.

## 27. Implementation Boundary

This directory and README define restore-testing governance.

They do not themselves:

- Execute backup restoration.
- Create isolated infrastructure.
- Restore databases.
- Start application services.
- Run health checks.
- Calculate RTO or RPO automatically.
- Generate test reports.
- Schedule recurring tests.
- Enforce file permissions.
- Perform secure cleanup.

These capabilities must be implemented in the backup, testing, and disaster recovery services.

—

**Document:** Backup Restore Testing  
**Policy:** `MO-BACKUP-RESTORE-README-002`  
**Version:** `2.0.0`  
**Classification:** Internal — Disaster Recovery  
**Directory Policy:** Flat files only  
**Primary Objective:** Verified backup recoverability
