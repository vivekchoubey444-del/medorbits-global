# MEDORBITS GLOBAL
# Production Build Evidence Repository

**File:** `.github/reports/production-build/evidence/README.md`  
**Document Version:** 1.0.0  
**Project Version:** 3.2.3  
**Classification:** Internal Engineering and Security Documentation  
**Status:** EVIDENCE STRUCTURE DEFINED — COLLECTION NOT VERIFIED  
**Last Updated:** 2026-12-22

—

## 1. Purpose

This directory stores or references evidence generated during the build, validation, security assessment, release, deployment, and recovery processes of MedOrbits Global.

Its objectives are to:

- Maintain traceable build evidence.
- Preserve test execution results.
- Record security validation outcomes.
- Maintain artifact integrity records.
- Associate evidence with exact source commits.
- Support production deployment reviews.
- Support incident investigation.
- Provide auditable rollback and recovery records.
- Prevent unsupported claims about build or deployment success.

This directory is an evidence repository, not a substitute for executing validation procedures.

**Important:** A report, configuration file, or empty directory does not prove that a corresponding validation has passed.

## 2. Project Information

| Field | Value |
|—|—|
| Project | MedOrbits Global |
| Project version | 3.2.3 |
| Repository | `vivekchoubey444-del/medorbits-global` |
| Production domain | `https://medorbits.in` |
| Backend | Node.js / Express 4 |
| Frontend | React 19 / Vite |
| Frontend workspace | `apps/web` |
| Database | PostgreSQL |
| CI/CD | GitHub Actions |
| Container registry | GitHub Container Registry |
| Checksum algorithm | SHA-256 |
| Evidence format | JSON, Markdown, TXT, logs and supported reports |

## 3. Evidence Management Principles

All evidence must follow these principles:

1. Evidence must originate from an actual execution, review, or verification.
2. Each record must identify its source.
3. Each record must include a timestamp and timezone.
4. Build evidence must identify the source commit.
5. Generated artifacts must be associated with a build identifier.
6. Evidence must not contain production credentials.
7. Sensitive personal information must be redacted.
8. Failed and partial results must be preserved.
9. Historical evidence must not be silently overwritten.
10. Evidence must be accessible only to authorized personnel.
11. Integrity-sensitive files should have checksums or trusted attestations.
12. Retention must follow approved organizational policy.

## 4. Directory Structure

Recommended structure:

```text
.github/reports/production-build/evidence/
│
├── README.md
│
├── builds/
│   └── YYYYMMDD/
│       └── BUILD-ID/
│           ├── build-metadata.json
│           ├── execution-summary.json
│           ├── source-commit.txt
│           └── build.log
│
├── tests/
│   └── BUILD-ID/
│       ├── test-summary.json
│       ├── unit-test-results.json
│       ├── integration-test-results.json
│       ├── e2e-test-results.json
│       └── coverage-summary.json
│
├── security/
│   └── BUILD-ID/
│       ├── security-summary.json
│       ├── dependency-audit.json
│       ├── secret-scan-summary.json
│       ├── static-analysis-summary.json
│       └── container-scan-summary.json
│
├── artifacts/
│   ├── manifests/
│   │   └── release-manifest.json
│   ├── checksums/
│   │   └── SHA256SUMS
│   ├── provenance/
│   │   └── provenance-reference.json
│   ├── sbom/
│   │   └── sbom-reference.json
│   ├── verification/
│   │   └── verification-results.json
│   └── incidents/
│       └── integrity-incident.json
│
├── containers/
│   └── BUILD-ID/
│       ├── image-metadata.json
│       ├── image-digest.txt
│       ├── image-scan-summary.json
│       └── sbom-reference.json
│
├── database/
│   └── BUILD-ID/
│       ├── migration-summary.json
│       ├── database-test-summary.json
│       ├── backup-verification.json
│       └── restore-test-summary.json
│
├── releases/
│   └── RELEASE-ID/
│       ├── release-metadata.json
│       ├── release-validation.json
│       └── approval-record.json
│
├── deployment/
│   └── DEPLOYMENT-ID/
│       ├── deployment-summary.json
│       ├── health-checks.json
│       ├── smoke-test-results.json
│       └── deployment-approval.json
│
└── rollback/
    └── ROLLBACK-ID/
        ├── incident-record.json
        ├── rollback-decision.json
        ├── deployment-log.txt
        ├── database-recovery.json
        ├── health-checks.json
        └── final-assessment.md
```

This is a recommended organizational structure. Create only files and directories needed by implemented workflows and actual evidence collection.

## 5. Evidence Categories

### 5.1 Build evidence

Location:

```text
builds/
```

Purpose:

- Repository checkout result.
- Runtime configuration.
- Dependency installation.
- Backend validation.
- Frontend build.
- Configuration validation.
- Build execution logs.
- Final build status.

Required metadata:

| Field | Description |
|—|—|
| Build ID | Unique build identifier |
| Project version | Project version |
| Release version | Release version, if applicable |
| Commit SHA | Source revision |
| Branch | Source branch |
| Workflow | Executed workflow |
| Workflow run ID | GitHub Actions run identifier |
| Runtime versions | Actual tool versions |
| Start time | Build start timestamp |
| Completion time | Build completion timestamp |
| Result | Actual build outcome |

### 5.2 Test evidence

Location:

```text
tests/
```

Purpose:

- Unit test results.
- Integration test results.
- End-to-end test results.
- Database test results.
- Coverage summaries.
- Failure details.
- Skipped test information.

Test reports must distinguish between:

- Passed tests.
- Failed tests.
- Skipped tests.
- Cancelled tests.
- Tests that did not execute.

A test suite must not be reported as successful when mandatory tests failed.

### 5.3 Security evidence

Location:

```text
security/
```

Purpose:

- Dependency vulnerability assessment.
- Secret scanning.
- Static application security analysis.
- Dependency review.
- Container scanning.
- Security remediation verification.

Required metadata:

- Scanner name.
- Scanner version.
- Execution timestamp.
- Source commit.
- Findings summary.
- Severity distribution.
- Suppression or exception references.
- Final status.

Do not store raw secret values, credentials, private keys, or unredacted sensitive logs.

### 5.4 Artifact evidence

Location:

```text
artifacts/
```

Purpose:

- Release manifests.
- SHA-256 checksums.
- Build provenance references.
- SBOM references.
- Integrity verification results.
- Artifact rejection and tampering incidents.

Every integrity record must refer to an actual generated artifact.

### 5.5 Container evidence

Location:

```text
containers/
```

Purpose:

- Image metadata.
- Immutable image digest.
- Container scan results.
- SBOM references.
- Publication verification.

Record the full image reference and immutable digest. Do not use a mutable tag as the sole identity of a production deployment.

### 5.6 Database evidence

Location:

```text
database/
```

Purpose:

- Migration execution results.
- Schema validation.
- Database integration tests.
- Backup verification.
- Restore exercises.

Never store production database passwords, connection strings, customer records, or unredacted database dumps in this directory.

### 5.7 Release evidence

Location:

```text
releases/
```

Purpose:

- Release metadata.
- Release candidate validation.
- Source commit references.
- Artifact references.
- Approval records.

A generated release artifact must not automatically be classified as an approved production release.

### 5.8 Deployment evidence

Location:

```text
deployment/
```

Purpose:

- Deployment execution summary.
- Health check results.
- Smoke test results.
- Deployment approval.
- Deployment identifiers.

Only actual deployment results should be recorded.

### 5.9 Rollback evidence

Location:

```text
rollback/
```

Purpose:

- Rollback incident records.
- Recovery decisions.
- Deployment restoration logs.
- Database recovery results.
- Post-recovery verification.
- Final incident assessment.

A rollback must not be marked complete without recovery evidence.

—

## 6. Naming Conventions

Use consistent identifiers across evidence categories.

### Build identifier

```text
MO-BUILD-YYYYMMDD-NNN
```

### Release identifier

```text
MO-RELEASE-YYYYMMDD-NNN
```

### Deployment identifier

```text
MO-DEPLOY-YYYYMMDD-NNN
```

### Rollback identifier

```text
MO-ROLLBACK-YYYYMMDD-NNN
```

### Security incident identifier

```text
MO-SEC-YYYYMMDD-NNN
```

Identifiers must be unique and assigned when the actual event occurs.

### File naming

Recommended format:

```text
<category>-<build-id>-<description>.<extension>
```

Example:

```text
test-summary-MO-BUILD-20261222-001.json
```

Avoid filenames containing:

- Passwords.
- Tokens.
- Customer names.
- Identity numbers.
- Payment credentials.
- Other sensitive personal information.

—

## 7. Evidence Metadata Standard

Each structured evidence record should identify its schema and execution context.

Recommended metadata fields:

```json
{
  “schemaVersion”: “1.0.0”,
  “project”: “MedOrbits Global”,
  “projectVersion”: “3.2.3”,
  “evidence”: {
    “id”: null,
    “category”: null,
    “status”: “NOT_VERIFIED”,
    “createdAt”: null,
    “timezone”: null
  },
  “source”: {
    “repository”: “vivekchoubey444-del/medorbits-global”,
    “branch”: null,
    “commitSha”: null
  },
  “execution”: {
    “workflow”: null,
    “runId”: null,
    “operator”: null,
    “environment”: null
  },
  “artifacts”: [],
  “references”: [],
  “notes”: []
}
```

This is a schema example, not an actual execution record.

### Metadata requirements

- Use actual timestamps.
- Include timezone information.
- Record actual source commit hashes.
- Record actual workflow identifiers.
- Use valid JSON.
- Use documented status values.
- Do not fabricate missing information.
- Use `null` or an explicit unavailable status when information is unknown.

## 8. Evidence Integrity

### 8.1 Checksum generation

Use SHA-256 for evidence files requiring integrity verification.

Linux:

```bash
sha256sum <evidence-file>
```

macOS:

```bash
shasum -a 256 <evidence-file>
```

Windows PowerShell:

```powershell
Get-FileHash -Path “<evidence-file>” -Algorithm SHA256
```

### 8.2 Checksum verification

Linux:

```bash
sha256sum —check SHA256SUMS
```

macOS:

```bash
shasum -a 256 —check SHA256SUMS
```

### 8.3 Integrity requirements

- Calculate checksums from actual file contents.
- Verify checksums before using important evidence.
- Keep trusted checksum records protected from modification.
- Use signed attestations where authenticity is required.
- Record verification timestamps and results.
- Reject evidence with unexplained digest mismatches.

A checksum alone does not establish authenticity if an attacker can replace both the evidence and its checksum manifest.

## 9. Evidence Collection Sources

Evidence may originate from:

| Source | Evidence |
|—|—|
| GitHub Actions | Workflow logs, job results, run identifiers |
| npm | Dependency installation and audit output |
| Node.js | Runtime and syntax validation |
| Vite | Frontend production build |
| TypeScript | Typecheck results |
| Test runners | Test and coverage results |
| PostgreSQL | Migration and database test summaries |
| Security scanners | Vulnerability and static analysis reports |
| Docker Buildx | Container build metadata |
| GHCR | Published image metadata and digests |
| Deployment platform | Deployment identifiers and health results |
| Monitoring system | Operational health and alert records |

Use the original source of evidence whenever possible.

Do not manually reconstruct a successful execution result from workflow configuration.

## 10. GitHub Actions Evidence

For each relevant workflow execution, record:

- Workflow filename.
- Workflow run ID.
- Run URL.
- Triggering event.
- Branch or tag.
- Source commit SHA.
- Job results.
- Step results.
- Artifact references.
- Completion timestamp.

### Evidence requirements

- Preserve failed workflow runs.
- Preserve relevant logs.
- Record skipped jobs accurately.
- Record cancelled jobs accurately.
- Distinguish infrastructure failures from source-code failures.
- Retain evidence according to the approved retention policy.

GitHub Actions artifacts may expire according to repository or organization retention settings. Important production release evidence should have an appropriate durable retention strategy.

## 11. Evidence Security and Privacy

The evidence repository must never become a secondary secret store.

### Prohibited content

Do not store:

- Production passwords.
- API secrets.
- Session signing keys.
- Private SSH keys.
- Database connection strings.
- Payment credentials.
- Access tokens.
- Raw payment card data.
- Unredacted identity documents.
- Unnecessary personal information.
- Production database dumps.
- Unredacted authentication logs.

### Sensitive evidence handling

When evidence contains sensitive information:

1. Redact unnecessary sensitive fields.
2. Store the original only in an approved restricted evidence system if retention is necessary.
3. Record a secure reference instead of copying the original.
4. Restrict access to authorized reviewers.
5. Apply the required retention policy.
6. Record access or handling actions where required.

Do not commit confidential production evidence to a public repository.

## 12. Access Control

| Role | Expected permissions |
|—|—|
| Developers | Authorized development and test evidence |
| CI/CD workflows | Write access to required generated evidence |
| Release maintainers | Read and manage approved release evidence |
| Security reviewers | Read relevant security evidence |
| Deployment operators | Read approved deployment and recovery evidence |
| Auditors | Read-only access where authorized |
| Unauthorized users | No access to restricted evidence |

Apply least-privilege access at the repository, workflow, artifact-storage, and hosting levels.

The presence of an evidence directory does not itself enforce access control.

## 13. Retention and Lifecycle

Evidence retention must be defined by operational, security, contractual, and legal requirements.

| Evidence category | Retention policy |
|—|—|
| Development build logs | CI retention policy |
| Test reports | CI and quality policy |
| Security reports | Security evidence policy |
| Release manifests | Release lifecycle policy |
| Checksums | Associated release retention |
| Provenance | Associated release retention |
| SBOMs | Associated release retention |
| Production deployment records | Operational audit policy |
| Rollback records | Recovery and incident policy |
| Security incident evidence | Incident retention policy |

Do not assume that every evidence file must remain in Git indefinitely.

For large or sensitive evidence, use an approved restricted artifact-storage system and retain a reference in the repository.

## 14. Evidence Review Procedure

Before accepting an evidence record, verify:

1. The record exists.
2. Its source is identifiable.
3. Its timestamp is valid.
4. Its associated build or release is identifiable.
5. Its result matches the original execution.
6. Its source commit is recorded where applicable.
7. Its integrity can be checked where required.
8. Sensitive data has been removed or appropriately restricted.
9. Any failure or exception is documented.
10. The reviewer is authorized.

### Review outcomes

- ACCEPTED
- REJECTED
- NEEDS_REVIEW
- INCOMPLETE
- NOT_APPLICABLE

## 15. Evidence Index

Maintain a current index of available evidence.

| Evidence ID | Category | Build / Release ID | Date | Status | Reference |
|—|—|—|—|—|—|
| No verified records | Pending | Pending | Pending | NOT VERIFIED | Pending |

Do not list evidence that has not actually been generated.

## 16. Evidence Completeness Checklist

### Build

- [ ] Build metadata available.
- [ ] Source commit identified.
- [ ] Workflow run identified.
- [ ] Runtime versions recorded.
- [ ] Build result recorded.
- [ ] Relevant logs retained.

### Tests

- [ ] Test summary available.
- [ ] Failed tests recorded.
- [ ] Skipped tests recorded.
- [ ] Coverage report retained where generated.

### Security

- [ ] Dependency audit recorded.
- [ ] Secret scan recorded.
- [ ] Static analysis recorded where configured.
- [ ] Findings classified.
- [ ] Exceptions documented.

### Artifacts

- [ ] Release manifest available.
- [ ] SHA-256 checksums recorded.
- [ ] Integrity verification recorded.
- [ ] Provenance reference available where configured.
- [ ] SBOM reference available where configured.

### Deployment and recovery

- [ ] Deployment record available.
- [ ] Health-check evidence retained.
- [ ] Smoke-test results retained.
- [ ] Rollback record available when applicable.
- [ ] Recovery verification recorded when applicable.

### Security and privacy

- [ ] No secrets exposed.
- [ ] Personal data redacted.
- [ ] Access restrictions reviewed.
- [ ] Retention requirements followed.

## 17. Evidence Incident Handling

If evidence is missing, corrupted, altered, or exposed:

1. Stop relying on the affected record.
2. Preserve relevant metadata.
3. Record the incident.
4. Identify affected builds and releases.
5. Restrict access where exposure is suspected.
6. Verify source records with the originating system.
7. Regenerate evidence only through a legitimate execution.
8. Recalculate checksums.
9. Document the corrective action.
10. Obtain review before restoring trust in the evidence.

Never silently replace an invalid historical record with a fabricated successful result.

## 18. Automation Integration

Evidence generation may be integrated into GitHub Actions.

Recommended automation responsibilities:

- Generate build metadata.
- Capture workflow identifiers.
- Collect test summaries.
- Retain security scan summaries.
- Generate artifact checksums.
- Capture container image digests.
- Associate SBOM and provenance references.
- Upload required artifacts.
- Record failed execution results.
- Preserve historical records.

Automation must:

- Use scoped workflow permissions.
- Avoid printing secrets.
- Preserve non-zero exit codes.
- Avoid overwriting historical evidence.
- Distinguish skipped and failed checks.
- Avoid committing large or sensitive files.
- Retain evidence according to policy.

Do not automatically mark an evidence record as successful when the workflow itself failed.

## 19. Current Evidence Status

| Category | Status |
|—|—|
| Build evidence | NOT VERIFIED |
| Test evidence | NOT VERIFIED |
| Security evidence | NOT VERIFIED |
| Artifact evidence | NOT VERIFIED |
| Container evidence | NOT VERIFIED |
| Database evidence | NOT VERIFIED |
| Release evidence | NOT VERIFIED |
| Deployment evidence | NOT VERIFIED |
| Rollback evidence | NOT VERIFIED |

**Current state:** Evidence directory structure defined. Actual evidence collection and verification have not been established by this document.

## 20. Maintenance

Review this document whenever:

- CI/CD workflows change.
- Evidence formats change.
- Artifact storage changes.
- Security or privacy requirements change.
- Retention requirements change.
- New build or deployment systems are introduced.
- An evidence integrity incident occurs.

All changes should be reviewed and committed through the approved repository process.

—

**Document Owner:** MedOrbits Global Engineering  
**Document Version:** 1.0.0  
**Project Version:** 3.2.3  
**Evidence Status:** STRUCTURE DEFINED  
**Verification Status:** NOT VERIFIED
