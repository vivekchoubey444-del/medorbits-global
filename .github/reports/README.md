# MEDORBITS GLOBAL
# REPORTING AND RELEASE EVIDENCE SYSTEM

**Project:** MedOrbits Global  
**Project Version:** 3.2.3  
**Documentation Version:** 1.0.0  
**Directory:** `.github/reports/`  
**Policy:** `MO-REPORTS-001`  
**Classification:** INTERNAL  
**Initial Operational Status:** NOT_VERIFIED

—

## 1. Overview

The `.github/reports/` directory is the centralized reporting and documentation area for MedOrbits Global.

It provides a consistent structure for:

- Build execution reports.
- Deployment execution records.
- Release assessments.
- Production build documentation.
- Software quality validation.
- Security assessments.
- Artifact integrity verification.
- Software Bill of Materials (SBOM).
- Build provenance.
- Database validation.
- Container verification.
- Release approvals.
- Rollback and incident records.
- Production readiness assessments.

The reporting system is designed to maintain traceability between source code, build execution, test results, generated artifacts, deployment activity, and release decisions.

**Important:** The existence of a report template or evidence directory does not establish that an operation has been executed or verified.

—

## 2. Directory Architecture

```text
.github/
└── reports/
    ├── .gitignore
    ├── README.md
    ├── manifest.json
    ├── package.json
    │
    ├── templates/
    │   ├── build-report.template.md
    │   ├── deployment-record.template.md
    │   └── release-assessment.template.md
    │
    └── production-build/
        ├── README.md
        ├── production-build.md
        ├── validation-matrix.md
        ├── security-assessment.md
        ├── rollback-record.md
        ├── deployment-readiness.md
        ├── build-history.md
        ├── artifact-integrity.md
        │
        └── evidence/
            ├── README.md
            │
            ├── builds/
            │   └── YYYYMMDD/
            │       └── BUILD-ID/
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
            │   ├── checksums/
            │   │   └── SHA256SUMS
            │   ├── manifests/
            │   │   └── release-manifest.json
            │   ├── provenance/
            │   │   └── provenance-reference.json
            │   ├── sbom/
            │   │   └── sbom-reference.json
            │   ├── verification/
            │   │   └── verification-results.json
            │   └── incidents/
            │       └── integrity-incident.json
            │
            ├── database/
            │   └── BUILD-ID/
            │       ├── backup-verification.json
            │       ├── database-test-summary.json
            │       ├── migration-summary.json
            │       └── restore-test-summary.json
            │
            ├── containers/
            │   └── BUILD-ID/
            │       ├── image-digest.txt
            │       ├── image-metadata.json
            │       ├── image-scan-summary.json
            │       └── sbom-reference.json
            │
            ├── deployment/
            │   └── DEPLOYMENT-ID/
            │       ├── deployment-approval.json
            │       ├── deployment-summary.json
            │       ├── health-checks.json
            │       └── smoke-test-results.json
            │
            ├── releases/
            │   └── RELEASE-ID/
            │       ├── approval-record.json
            │       ├── release-metadata.json
            │       └── release-validation.json
            │
            └── rollback/
                └── ROLLBACK-ID/
                    ├── database-recovery.json
                    ├── deployment-log.txt
                    ├── final-assessment.md
                    ├── health-checks.json
                    ├── incident-record.json
                    └── rollback-decision.json
```

This structure defines the intended evidence organization. Verify actual repository contents before treating every listed path as an existing file.

—

## 3. Root-Level Files

| File | Responsibility |
|—|—|
| `.gitignore` | Excludes temporary files and sensitive local data. |
| `README.md` | Main reporting system documentation. |
| `manifest.json` | Registry of reporting documents and evidence categories. |
| `package.json` | Private reporting directory package metadata. |

The root project remains responsible for dependency installation and application execution.

The reporting directory does not introduce an independent application runtime.

—

## 4. Report Templates

Reusable templates are maintained under:

`/.github/reports/templates/`

### 4.1 Build Report

File:

`build-report.template.md`

Purpose:

- Document build execution.
- Record runtime and dependency versions.
- Record backend and frontend build results.
- Capture automated testing.
- Record security assessment.
- Register generated artifacts.
- Document build failures and remediation.

Create one completed report for each actual build execution.

### 4.2 Deployment Record

File:

`deployment-record.template.md`

Purpose:

- Record deployment authorization.
- Document deployment environment.
- Record backend and frontend deployment.
- Track database migrations.
- Capture health checks and smoke tests.
- Document monitoring.
- Record rollback and recovery activity.

Create one completed record for each deployment attempt.

### 4.3 Release Assessment

File:

`release-assessment.template.md`

Purpose:

- Evaluate release quality.
- Review engineering and testing evidence.
- Assess security and supply-chain integrity.
- Verify release artifacts.
- Review deployment and rollback readiness.
- Record risks and exceptions.
- Document release approval.

Create one assessment for each release candidate.

—

## 5. Production Build Documentation

The `production-build/` directory contains the central production-build documentation set.

| Document | Purpose |
|—|—|
| `README.md` | Production evidence documentation and lifecycle. |
| `production-build.md` | Production build report and readiness context. |
| `validation-matrix.md` | Build and release validation requirements. |
| `security-assessment.md` | Security assessment framework. |
| `rollback-record.md` | Rollback and recovery procedures. |
| `deployment-readiness.md` | Deployment readiness checklist. |
| `build-history.md` | Historical build register. |
| `artifact-integrity.md` | Artifact integrity and traceability policy. |

These documents establish assessment requirements, not proof of completed operations.

—

## 6. Evidence Management

Evidence must be stored under the appropriate category.

### 6.1 Build Evidence

Location:

`production-build/evidence/builds/`

Record:

- Build ID.
- Source commit.
- Runtime environment.
- Dependency installation.
- Build commands.
- Execution logs.
- Build outcome.
- Artifact references.

### 6.2 Test Evidence

Location:

`production-build/evidence/tests/`

Record:

- Unit tests.
- Integration tests.
- End-to-end tests.
- Database tests.
- Coverage results.
- Failed and skipped tests.
- Test execution environment.

The central root test command is:

```bash
npm test
```

Additional project test commands include:

```bash
npm run test:node
npm run test:vitest:ci
npm run test:db
npm run test:e2e
npm run test:coverage
```

Avoid double-counting tests executed by overlapping runners.

### 6.3 Security Evidence

Location:

`production-build/evidence/security/`

Record:

- Dependency vulnerability assessments.
- Secret scanning.
- Static analysis.
- Container scanning.
- Security findings.
- Remediation.
- Security approval.

Never store raw credentials, private keys, or unredacted sensitive information.

### 6.4 Artifact Evidence

Location:

`production-build/evidence/artifacts/`

Required evidence categories:

| Directory | Responsibility |
|—|—|
| `checksums/` | Artifact digest manifests. |
| `manifests/` | Release artifact inventory. |
| `provenance/` | Build origin and provenance references. |
| `sbom/` | Software dependency inventory references. |
| `verification/` | Artifact verification results. |
| `incidents/` | Artifact integrity incident records. |

### 6.5 Database Evidence

Location:

`production-build/evidence/database/`

Record:

- PostgreSQL migration results.
- Backup verification.
- Restore testing.
- Schema validation.
- Data integrity.
- Database test results.

Use isolated databases for destructive tests. Never use production data for destructive test execution.

### 6.6 Container Evidence

Location:

`production-build/evidence/containers/`

Record:

- Container image digest.
- Image metadata.
- Base image information.
- Vulnerability scan results.
- SBOM references.
- Image provenance.

### 6.7 Deployment Evidence

Location:

`production-build/evidence/deployment/`

Record:

- Deployment approval.
- Deployment execution summary.
- Health checks.
- Smoke test results.
- Deployment incidents.
- Post-deployment validation.

### 6.8 Release Evidence

Location:

`production-build/evidence/releases/`

Record:

- Release metadata.
- Formal approvals.
- Release validation.
- Release decision.
- Exceptions and blockers.

### 6.9 Rollback Evidence

Location:

`production-build/evidence/rollback/`

Record:

- Rollback authorization.
- Incident timeline.
- Deployment recovery.
- Database recovery.
- Health checks.
- Final rollback assessment.

Application rollback does not automatically reverse database writes or external transactions.

—

## 7. Unique Identification Standards

Every actual execution must have a unique identifier.

| Record Type | Format | Example |
|—|—|—|
| Build | `BUILD-YYYYMMDD-NNN` | `BUILD-20261222-001` |
| Deployment | `DEPLOYMENT-YYYYMMDD-NNN` | `DEPLOYMENT-20261222-001` |
| Release | `RELEASE-YYYYMMDD-NNN` | `RELEASE-20261222-001` |
| Assessment | `ASSESSMENT-YYYYMMDD-NNN` | `ASSESSMENT-20261222-001` |
| Rollback | `ROLLBACK-YYYYMMDD-NNN` | `ROLLBACK-20261222-001` |

Use UTC timestamps in execution records.

Never reuse an identifier for another execution.

—

## 8. Reporting Status Definitions

| Status | Meaning |
|—|—|
| `NOT_RUN` | Activity has not been executed. |
| `NOT_VERIFIED` | Evidence or result has not been verified. |
| `NOT_EVALUATED` | Assessment has not been completed. |
| `NOT_GENERATED` | Required artifact has not been generated. |
| `PENDING` | Awaiting execution or approval. |
| `PASS` | Completed successfully with evidence. |
| `FAIL` | Executed and failed acceptance criteria. |
| `BLOCKED` | Cannot proceed because of a blocker. |
| `NOT_APPLICABLE` | Not applicable with documented justification. |
| `APPROVED` | Formally approved by an authorized reviewer. |
| `REJECTED` | Formally rejected. |
| `TEMPLATE` | Reusable, unpopulated document structure. |
| `DOCUMENTED` | Documentation exists; operational execution is not implied. |

Never convert `NOT_RUN`, `PENDING`, or `NOT_VERIFIED` into `PASS` without supporting evidence.

—

## 9. Release Governance

A release must pass all applicable mandatory release gates.

### 9.1 Required Gates

1. Source revision verification.
2. Build validation.
3. Runtime compatibility.
4. Dependency installation.
5. Static analysis.
6. Backend validation.
7. Frontend validation.
8. Database validation.
9. Automated testing.
10. Security assessment.
11. Artifact integrity verification.
12. SBOM validation.
13. Provenance verification.
14. Required signature verification.
15. Deployment readiness.
16. Rollback readiness.
17. Incident review.
18. Formal approval.

### 9.2 Release Decision

Allowed decisions:

- `APPROVED`
- `APPROVED_WITH_CONDITIONS`
- `REJECTED`
- `BLOCKED`
- `PENDING`

A release must not be authorized when mandatory release gates have unresolved blocking findings.

Exceptions require documented risk assessment and approval by the appropriate authority.

—

## 10. Project Runtime and Architecture Context

The reporting system must reflect the actual project architecture.

| Component | Project Context |
|—|—|
| Backend entry point | `server.js` |
| Backend framework | Express 4 |
| Frontend workspace | `apps/web` |
| Frontend package | `@medorbits/web` |
| Frontend framework | React 19 |
| Frontend build tool | Vite |
| Database | PostgreSQL |
| Module system | ESM |
| Package manager | npm |
| Root package manager version | npm@10.9.0 |

### 10.1 Runtime Requirements

```text
Node.js: ^22.19.0 || ^24.0.0 || >=26.0.0
npm: >=10.9.0
Python: >=3.12
```

Python is an optional project tooling/runtime dependency unless a particular workflow requires it.

### 10.2 Frontend Build

The verified workspace build command is:

```bash
npm —workspace apps/web run build
```

TypeScript validation:

```bash
npm —workspace apps/web run typecheck
```

Do not assume that the root Express server automatically serves `apps/web/dist`. Verify the actual frontend hosting integration.

### 10.3 Backend Health Endpoints

The documented backend endpoints are:

```text
/health/live
/health/ready
/health
```

Do not substitute `/api/health` without verifying that such a route exists.

—

## 11. Artifact Integrity Policy

All finalized release artifacts should have an associated SHA-256 digest.

### 11.1 Checksum Generation

Example:

```bash
sha256sum release-artifact.tar.gz
```

### 11.2 Checksum Verification

```bash
sha256sum —check SHA256SUMS
```

### 11.3 Integrity Requirements

- Use SHA-256 for standard artifact digest records.
- Generate checksums after artifacts are finalized.
- Record artifact paths and sizes.
- Verify all referenced files exist.
- Preserve the original artifact.
- Regenerate checksums after artifact modification.
- Keep the checksum manifest outside its own checksum list.
- Use signatures and provenance for authenticity.

A checksum match confirms byte-level integrity, not the identity of the artifact producer.

—

## 12. SBOM and Provenance Requirements

### 12.1 SBOM

The project should maintain a separately generated SBOM using an appropriate standard:

- CycloneDX.
- SPDX.

The SBOM should include applicable:

- Direct dependencies.
- Transitive dependencies.
- Runtime dependencies.
- Development dependencies.
- Dependency relationships.
- Component versions.
- Package identifiers.
- License information.

The SBOM reference JSON is not itself a valid CycloneDX or SPDX SBOM.

### 12.2 Provenance

Build provenance should establish:

- Source repository.
- Source revision.
- Builder identity.
- Build invocation.
- Build environment.
- Build materials.
- Artifact subjects and digests.

Use an appropriate in-toto/SLSA provenance attestation format when implementing cryptographically verifiable provenance.

A provenance reference file does not independently establish authenticity.

—

## 13. Security and Privacy Requirements

The reporting system must not contain:

- Database passwords.
- API keys.
- Authentication tokens.
- Private signing keys.
- TLS private keys.
- Unredacted personal information.
- Unapproved production data exports.
- Confidential customer or student records.

### 13.1 Evidence Protection

- Restrict access to sensitive security evidence.
- Redact secrets before storing logs.
- Maintain evidence integrity.
- Apply retention policies.
- Preserve audit trails.
- Review incident records before repository publication.
- Protect production configuration.

### 13.2 Incident Handling

Every actual artifact integrity incident should receive a unique incident record.

Record:

- Detection.
- Scope.
- Affected artifacts.
- Containment.
- Investigation.
- Root cause.
- Remediation.
- Recovery.
- Security review.
- Closure approval.

Preserve original forensic evidence before modifying or replacing affected artifacts.

—

## 14. Report Creation Workflow

### Step 1: Identify the execution

Assign the appropriate unique build, deployment, release, assessment, or rollback ID.

### Step 2: Select the correct template

Use the appropriate file under `templates/`.

### Step 3: Create the execution record

Create a separate completed report under the appropriate evidence category.

### Step 4: Capture actual results

Record:

- Commands executed.
- Execution timestamps.
- Exit codes.
- Results.
- Failures.
- Warnings.
- Skipped checks.
- Evidence references.

### Step 5: Verify evidence

Verify checksums, provenance, SBOM, and applicable security findings.

### Step 6: Review and approve

Obtain the required approvals before release authorization or production deployment.

### Step 7: Preserve the record

Retain the completed record according to the approved retention policy.

—

## 15. Validation Procedures

### 15.1 Validate JSON Syntax

From the repository root:

```bash
node —input-type=module -e “
import fs from ‘node:fs’;

const files = [
  ‘.github/reports/package.json’,
  ‘.github/reports/manifest.json’
];

for (const file of files) {
  JSON.parse(fs.readFileSync(file, ‘utf8’));
  console.log(‘VALID:’, file);
}
“
```

### 15.2 Validate Markdown Files

If `markdownlint-cli2` is installed or available in the project:

```bash
npx markdownlint-cli2 \
  .github/reports/README.md \
  ‘.github/reports/templates/*.md’ \
  ‘.github/reports/production-build/*.md’
```

### 15.3 Check Git Whitespace

```bash
git diff —check
```

### 15.4 Inspect Reporting Directory Changes

```bash
git status —short .github/reports/
```

### 15.5 Check Manifest References

Verify that registered paths exist before considering the directory inventory complete.

```bash
node —input-type=module -e “
import fs from ‘node:fs’;
import path from ‘node:path’;

const root = ‘.github/reports’;
const manifest = JSON.parse(
  fs.readFileSync(path.join(root, ‘manifest.json’), ‘utf8’)
);

const entries = [
  ...manifest.templates.items,
  ...manifest.production_build.documents,
  ...manifest.artifact_registry.items
];

let missing = 0;

for (const item of entries) {
  const target = path.join(root, item.path);

  if (!fs.existsSync(target)) {
    console.error(‘MISSING:’, target);
    missing++;
  } else {
    console.log(‘FOUND:’, target);
  }
}

if (missing > 0) {
  console.error(‘Missing registered files:’, missing);
  process.exitCode = 1;
} else {
  console.log(‘All registered references exist.’);
}
“
```

Run this validation only after the registered files have been added to the repository.

—

## 16. Git and Version Control Policy

The `.gitignore` file in this directory excludes temporary files and sensitive local artifacts.

However, canonical reporting records should remain reviewable and traceable.

### Keep under version control

- Reusable report templates.
- Reporting documentation.
- Reporting manifests.
- Sanitized build evidence.
- Approved release assessments.
- Approved deployment records.
- Verified checksum manifests.
- Approved provenance and SBOM references.

### Exclude from version control

- Credentials and private keys.
- Unredacted personal information.
- Temporary execution output.
- Local debug logs containing sensitive data.
- Unapproved production exports.
- Temporary archives and working files.

Remember that `.gitignore` does not automatically remove previously tracked files.

—

## 17. Ownership and Responsibilities

| Role | Responsibility |
|—|—|
| Engineering | Build execution and source validation. |
| QA | Test execution and quality assessment. |
| Security | Security assessment and risk review. |
| Database | Migration, backup and recovery validation. |
| DevOps / Operations | Infrastructure and deployment execution. |
| Release Manager | Release coordination and evidence completeness. |
| Final Release Authority | Formal release authorization. |

Roles must be assigned to actual authorized personnel before operational approval.

—

## 18. Maintenance and Change Control

Changes to the reporting system should be reviewed for:

- Evidence traceability.
- Compatibility with existing report formats.
- Security implications.
- Retention implications.
- Manifest consistency.
- Release governance requirements.
- Backward compatibility.

Update `manifest.json` when adding or removing registered documents.

Update the relevant template version when introducing material structural or governance changes.

Preserve historical completed reports rather than silently replacing them.

—

## 19. Operational Limitations

The reporting structure does not, by itself:

1. Execute build commands.
2. Run automated tests.
3. Perform security scans.
4. Generate cryptographic attestations.
5. Generate an SBOM.
6. Verify artifact signatures.
7. Deploy applications.
8. Restore databases.
9. Approve releases.
10. Guarantee compliance certification.

These activities require actual execution, suitable tooling, evidence collection, and authorized review.

—

## 20. Final Reporting Policy

The following principles apply to every report:

1. Accuracy takes priority over a successful-looking status.
2. Every execution must have a unique identifier.
3. Every material result must have supporting evidence.
4. Failed executions must remain in historical records.
5. Skipped checks must be explicitly identified.
6. Unverified results must never be presented as verified.
7. Sensitive information must be protected.
8. Release decisions must be traceable.
9. Mandatory release gates must not be bypassed through documentation.
10. Production approval requires actual evidence and authorized sign-off.

—

## 21. Document Revision History

| Version | Date | Author | Description |
|—|—|—|—|
| 1.0.0 | 2026-12-22 | MedOrbits Global | Initial reporting system documentation. |

—

**END OF DOCUMENT**

**Project:** MedOrbits Global  
**Project Version:** 3.2.3  
**Document Version:** 1.0.0  
**Policy:** MO-REPORTS-001  
**Documentation Status:** DOCUMENTED  
**Operational Verification:** NOT_VERIFIED
