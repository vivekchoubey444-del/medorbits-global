# MedOrbits Global — Deployment Status Registry

**Directory:** `/deployment/status/`  
**Documentation Version:** 1.0.0  
**Status:** Initialized  
**Timezone Standard:** UTC (ISO 8601)

—

## 1. Purpose

The `deployment/status/` directory maintains structured operational records for MedOrbits Global.

It provides a centralized location for tracking:

- Current deployment status.
- Application and infrastructure health.
- Production and non-production incidents.
- Software release history.
- Rollback and recovery operations.

These records are intended to support deployment monitoring, operational audits, troubleshooting, release management, and service reliability.

**Important:** JSON files in this directory are data registries. They do not independently execute health checks, deploy applications, create incidents, or perform rollbacks. Those operations require backend services, monitoring integrations, and CI/CD automation.

—

## 2. Directory Structure

```text
deployment/
└── status/
    ├── README.md
    ├── deployment-status.json
    ├── health-report.json
    ├── incident-log.json
    ├── release-history.json
    └── rollback-history.json
```

### File responsibilities

| File | Responsibility |
|—|—|
| `deployment-status.json` | Current deployment and environment status. |
| `health-report.json` | Application, API, database, storage, infrastructure, and security health assessments. |
| `incident-log.json` | Operational, application, infrastructure, and security incident records. |
| `release-history.json` | Versioned software releases, build results, approvals, and deployment records. |
| `rollback-history.json` | Application, infrastructure, configuration, and database rollback records. |

—

## 3. Deployment Status

### File: `deployment-status.json`

This file represents the current deployment state.

It should track:

- Project and deployment metadata.
- Development, staging, and production environments.
- Frontend and backend deployment status.
- Database and document-storage availability.
- Background worker status.
- Deployment provider and region.
- Source-control and release information.
- Deployment verification.
- Rollback readiness.
- Monitoring and security assessment.

Recommended status values:

```text
unknown
not_configured
pending
deploying
deployed
healthy
degraded
failed
maintenance
```

Only report `healthy` or `deployed` when supported by verified deployment evidence.

—

## 4. Health Reporting

### File: `health-report.json`

This file stores health assessment results.

Health checks should cover the following areas:

| Category | Checks |
|—|—|
| Application | Process availability and runtime. |
| Frontend | Website availability and response. |
| Backend | API liveness and readiness. |
| Database | Connectivity, query availability, migrations. |
| Storage | Document storage and file access. |
| Workers | Background jobs and queues. |
| Infrastructure | CPU, memory, disk, network. |
| Security | HTTPS, TLS, dependency audit, authentication. |
| Integrations | External service connectivity. |
| Recovery | Backup availability and recovery verification. |

### Liveness and readiness

These checks must remain distinct:

- **Liveness:** Determines whether the application process is running.
- **Readiness:** Determines whether the application can safely serve requests, including required dependency checks.

A successful liveness response does not prove that the database, storage, or external integrations are operational.

### Health-check statuses

```text
not_run
passed
failed
warning
skipped
```

Do not interpret `not_run` as `passed`.

—

## 5. Incident Management

### File: `incident-log.json`

This file maintains the incident register.

Supported incident categories include:

- Application and frontend failures.
- Backend and API errors.
- Database connectivity and integrity issues.
- Deployment failures.
- Network and infrastructure incidents.
- Security and access-control incidents.
- Document-storage problems.
- Payment and external-integration failures.
- Background-job failures.
- Backup and recovery issues.

### Severity classification

| Severity | Description |
|—|—|
| SEV-1 | Critical service outage or major security/data incident. |
| SEV-2 | High-impact service degradation or major feature failure. |
| SEV-3 | Moderate operational or application issue. |
| SEV-4 | Low-impact issue or minor defect. |

Response targets in the incident registry are proposed internal targets, not contractual SLAs.

### Incident lifecycle

```text
Open
  |
  v
Acknowledged
  |
  v
Investigating
  |
  v
Identified
  |
  v
Mitigating
  |
  v
Monitoring
  |
  v
Resolved
  |
  v
Closed
```

An incident may be reopened when the problem returns.

Every significant incident should include:

- Unique incident ID.
- Severity and category.
- Affected services.
- Detection and reporting timestamps.
- Incident ownership.
- Impact assessment.
- Investigation and mitigation actions.
- Root-cause analysis.
- Resolution evidence.
- Corrective and preventive actions.

Security incident records must have restricted access.

—

## 6. Release Management

### File: `release-history.json`

This file records software releases and deployment events.

A release record should include:

- Unique release ID.
- Semantic version.
- Previous release version.
- Release type.
- Git repository, branch, commit, and tag.
- Build and artifact information.
- Approval details.
- Deployment environment.
- Component versions.
- Database migration results.
- Automated testing results.
- Health verification.
- Rollback readiness.
- Related incidents.

### Recommended versioning

Follow Semantic Versioning where applicable:

```text
MAJOR.MINOR.PATCH
```

Examples:

```text
1.0.0
1.1.0
1.1.1
2.0.0
```

Release types may include:

- Major.
- Minor.
- Patch.
- Hotfix.
- Security.
- Configuration.
- Infrastructure.
- Database migration.
- Rollback.

### Release lifecycle

```text
Draft
  |
  v
Pending Approval
  |
  v
Approved
  |
  v
Building
  |
  v
Ready
  |
  v
Deploying
  |
  v
Verification Pending
  |
  v
Verified
```

A failed build or deployment must retain its record for audit and troubleshooting.

—

## 7. Rollback Management

### File: `rollback-history.json`

This file records rollback operations and recovery outcomes.

It should capture:

- Rollback ID.
- Source release.
- Target release.
- Rollback reason.
- Triggering incident.
- Environment.
- Approver and operator.
- Execution timestamps.
- Affected components.
- Database recovery assessment.
- Verification results.
- Final outcome.
- Follow-up actions.

### Rollback lifecycle

```text
Requested
  |
  v
Pending Approval
  |
  v
Approved
  |
  v
Assessing
  |
  v
Preparing
  |
  v
In Progress
  |
  v
Verifying
  |
  v
Successful / Failed / Partially Successful
```

### Database rollback safety

Application rollback and database rollback are separate operations.

Important requirements:

1. Verify the target application’s database compatibility.
2. Assess whether a migration can safely be reversed.
3. Verify backup availability before restoring data.
4. Obtain explicit authorization for destructive recovery.
5. Preserve existing data by default.
6. Verify data integrity after restoration.
7. Record all recovery operations.

Never assume that restoring an older application version automatically restores a compatible database state.

—

## 8. Relationships Between Status Files

The files are separate registries with related responsibilities.

```mermaid
flowchart TD
    A[deployment-status.json] —> B[health-report.json]
    A —> C[release-history.json]
    C —> D[rollback-history.json]
    B —> E[incident-log.json]
    C —> E
    D —> E
    D —> B
    C —> B
```

### Relationship rules

| Source | Related file | Purpose |
|—|—|—|
| Deployment status | Health report | Verify operational state. |
| Deployment status | Release history | Identify deployed release. |
| Release history | Incident log | Link release-related failures. |
| Release history | Rollback history | Identify reverted releases. |
| Rollback history | Health report | Verify recovery. |
| Rollback history | Incident log | Record rollback-triggering incidents. |
| Incident log | Health report | Support incident investigation. |

Use stable IDs rather than relying on array positions or filenames alone.

—

## 9. Data Standards

### JSON formatting

All registry files must:

- Use valid JSON syntax.
- Use double-quoted property names.
- Avoid trailing commas.
- Use `null` for unavailable values.
- Use booleans for true/false values.
- Use arrays for collections.
- Use consistent property naming.
- Use UTF-8 encoding.

### Timestamp format

Use UTC timestamps in ISO 8601 format.

Example:

```text
2026-12-19T18:30:00Z
```

Do not mix local timestamps and UTC timestamps without an explicit timezone.

### Identifier standards

Recommended identifiers:

| Record | Format |
|—|—|
| Release | `MO-REL-YYYY-NNNN` |
| Incident | `MO-INC-YYYY-NNNN` |
| Rollback | `MO-RBK-YYYY-NNNN` |

IDs must be unique and generated by the backend.

—

## 10. Security Requirements

Deployment-status records may reveal internal infrastructure details.

Apply the following controls:

- Do not expose internal deployment registries publicly.
- Never store passwords, API keys, access tokens, or private keys.
- Redact sensitive values from logs.
- Restrict production deployment records.
- Restrict security incident records.
- Apply role-based access control.
- Log administrative changes.
- Validate data before accepting updates.
- Protect records against unauthorized modification.
- Use secure backups for operational records.

Do not place production environment variables or database connection strings in these JSON files.

—

## 11. Automation and Integration

The registries may be integrated with:

- GitHub Actions.
- Deployment providers.
- Backend monitoring services.
- API health endpoints.
- Database monitoring.
- Centralized logging.
- Alerting systems.
- Incident-management workflows.

### Recommended automation responsibilities

| Automation | Expected action |
|—|—|
| CI pipeline | Record build and test results. |
| Deployment pipeline | Update release and deployment records. |
| Health monitor | Generate health reports. |
| Alerting system | Create or update incident records. |
| Rollback workflow | Record rollback execution and verification. |
| Reporting job | Calculate summaries and operational metrics. |

Automation must use authenticated service accounts and validated inputs.

The JSON configuration alone does not implement these integrations.

—

## 12. Validation

Validate JSON syntax before committing changes.

From the repository root:

```bash
python -m json.tool deployment/status/deployment-status.json
python -m json.tool deployment/status/health-report.json
python -m json.tool deployment/status/incident-log.json
python -m json.tool deployment/status/release-history.json
python -m json.tool deployment/status/rollback-history.json
```

Validate every file in the directory:

```bash
python - <<‘PY’
import json
from pathlib import Path

directory = Path(“deployment/status”)
files = sorted(directory.glob(“*.json”))

if not files:
    raise SystemExit(“No JSON files found.”)

failed = []

for file_path in files:
    try:
        with file_path.open(“r”, encoding=“utf-8”) as file:
            json.load(file)
        print(f”PASS: {file_path}”)
    except (OSError, json.JSONDecodeError) as error:
        failed.append((file_path, str(error)))
        print(f”FAIL: {file_path}: {error}”)

if failed:
    raise SystemExit(f”{len(failed)} JSON file(s) failed validation.”)

print(f”\nValidated {len(files)} JSON file(s).”)
PY
```

Syntax validation does not validate business rules, required fields, identifier uniqueness, or consistency between registries.

### JSON Schema

For strict validation, maintain separate schema files, for example:

```text
deployment/
└── schemas/
    ├── deployment-status.schema.json
    ├── health-report.schema.json
    ├── incident-log.schema.json
    ├── release-history.schema.json
    └── rollback-history.schema.json
```

A data file should reference its corresponding schema using `$schema` only when that reference is genuinely a JSON Schema document.

—

## 13. Maintenance Policy

### After every deployment

- Update deployment status.
- Create or update the release record.
- Record build and test results.
- Run post-deployment health checks.
- Record deployment verification.
- Update incident records if problems occur.

### After every incident

- Assign a unique incident ID.
- Record the severity and affected services.
- Maintain the investigation timeline.
- Document mitigation and recovery.
- Record the root cause.
- Add corrective and preventive actions.

### After every rollback

- Record source and target release IDs.
- Record approval and execution details.
- Document database recovery decisions.
- Run post-rollback verification.
- Link the associated incident.
- Complete a post-incident review where required.

### Periodic review

Review:

- Registry consistency.
- Open incidents.
- Failed deployments.
- Rollback outcomes.
- Health-check coverage.
- Backup and recovery evidence.
- Access permissions.
- Record retention and privacy.

—

## 14. Operational Ownership

Recommended ownership:

| Responsibility | Owner |
|—|—|
| Deployment records | DevOps / Release Engineering |
| Health monitoring | Operations / Platform Engineering |
| Incident management | Incident Commander |
| Security incidents | Security Team |
| Release approvals | Authorized Release Manager |
| Rollback execution | Authorized DevOps Engineer |
| Database recovery | Database Administrator |
| Registry maintenance | Platform Engineering |

Actual owners must be assigned by the organization.

—

## 15. Implementation Status

The presence of a registry file does not prove that its corresponding automation exists.

Use these implementation states in project documentation:

| State | Meaning |
|—|—|
| `proposed` | Planned but not implemented. |
| `configured` | Configuration exists. |
| `implemented` | Code or integration exists. |
| `verified` | Tested with evidence. |
| `not_configured` | No configuration is available. |
| `not_assessed` | Implementation status has not been evaluated. |

Do not mark monitoring, automated rollback, deployment synchronization, or incident creation as implemented without evidence.

—

## 16. Completion Checklist

- [ ] All five registry files exist.
- [ ] All JSON files pass syntax validation.
- [ ] JSON Schema files are maintained separately.
- [ ] Unique ID generation is implemented.
- [ ] Timestamp handling uses UTC.
- [ ] Deployment pipeline integration is verified.
- [ ] Health monitoring integration is verified.
- [ ] Incident-management integration is verified.
- [ ] Release records are generated from verified pipeline data.
- [ ] Rollback operations require authorization.
- [ ] Database recovery has separate safety controls.
- [ ] Access controls are configured.
- [ ] Sensitive information is redacted.
- [ ] Audit history is preserved.
- [ ] Backup and recovery procedures are tested.

—

## 17. Definition of Done

The deployment-status registry is considered operational when:

1. All registry files are valid and schema-validated.
2. Deployment data is populated from trusted sources.
3. Health reports contain verified check results.
4. Incident records maintain a complete audit trail.
5. Release records accurately represent deployed versions.
6. Rollback records capture execution and verification.
7. Access control and sensitive-data protection are enforced.
8. Monitoring and reporting workflows are tested.
9. Recovery procedures have been validated.

—

**Document Owner:** MedOrbits Global — Platform Engineering  
**Review Frequency:** Quarterly and after major deployment-process changes  
**Classification:** Internal Operational Documentation  
**Status:** Initial documentation
