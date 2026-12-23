# MEDORBITS GLOBAL
# Production Rollback Record

**File:** `.github/reports/production-build/rollback-record.md`  
**Document Version:** 1.0.0  
**Project Version:** 3.2.3  
**Classification:** Internal Operations Documentation  
**Document Type:** Deployment Recovery and Rollback Record  
**Status:** NOT VERIFIED  
**Last Updated:** 2026-12-22

—

## 1. Purpose

This document defines the rollback and recovery procedures for MedOrbits Global production deployments.

It provides a structured process for:

- Identifying failed releases.
- Determining rollback eligibility.
- Restoring a previously stable application version.
- Reverting frontend and backend deployments.
- Recovering database state when necessary.
- Restoring container images.
- Verifying application health after rollback.
- Recording incidents and recovery evidence.
- Preventing repeated deployment failures.

Rollback must prioritize data integrity, service availability, security, and preservation of user transactions.

This document is an operational specification. It does not confirm that a rollback has been executed or tested.

## 2. System Context

| Component | Technology |
|—|—|
| Project | MedOrbits Global |
| Production domain | `https://medorbits.in` |
| Backend | Node.js and Express 4 |
| Backend entry point | `server.js` |
| Frontend | React 19 |
| Frontend build tool | Vite |
| Frontend workspace | `apps/web` |
| Database | PostgreSQL |
| Module system | ESM |
| Package manager | npm |
| Container registry | GitHub Container Registry |
| CI/CD | GitHub Actions |
| Repository | `vivekchoubey444-del/medorbits-global` |

The actual deployment platform, infrastructure topology, database hosting configuration, and artifact retention policy must be confirmed before executing recovery procedures.

## 3. Rollback Principles

All rollback operations must follow these principles:

1. Preserve user and transaction data.
2. Restore a known stable application version.
3. Avoid destructive database operations.
4. Maintain auditability of deployment and recovery actions.
5. Use verified release artifacts.
6. Preserve security controls during recovery.
7. Verify system health before reopening normal traffic.
8. Record every recovery action.
9. Obtain appropriate approval for production database restoration.
10. Never claim successful recovery without verification evidence.

## 4. Rollback Status Definitions

| Status | Meaning |
|—|—|
| NOT REQUIRED | No rollback is currently necessary. |
| NOT STARTED | Rollback is required but has not started. |
| IN PROGRESS | Recovery is being executed. |
| COMPLETED | Rollback and verification completed successfully. |
| FAILED | Rollback did not restore the required service state. |
| PARTIAL | Some components recovered, but others remain affected. |
| BLOCKED | A prerequisite or approval is unavailable. |
| NOT VERIFIED | No sufficient evidence exists to establish recovery. |

## 5. Rollback Triggers

Initiate a rollback assessment when one or more of the following occurs:

| ID | Trigger | Severity |
|—|—|—|
| RB-001 | Production application fails to start | CRITICAL |
| RB-002 | Health checks repeatedly fail | HIGH |
| RB-003 | Critical API endpoints become unavailable | HIGH |
| RB-004 | Authentication or authorization fails | CRITICAL |
| RB-005 | Unauthorized data exposure is detected | CRITICAL |
| RB-006 | Database migration causes application incompatibility | CRITICAL |
| RB-007 | Payment processing becomes unreliable | CRITICAL |
| RB-008 | Document upload or retrieval fails | HIGH |
| RB-009 | Frontend production build is defective | HIGH |
| RB-010 | Critical performance degradation occurs | HIGH |
| RB-011 | Container image fails startup or health checks | HIGH |
| RB-012 | Deployment introduces data corruption | CRITICAL |
| RB-013 | Critical security vulnerability is introduced | CRITICAL |
| RB-014 | Essential external integration becomes unusable | HIGH |

A security incident may require isolation or containment rather than simply restoring the previous release. Reverting vulnerable application code without rotating compromised credentials or closing the attack path is insufficient.

## 6. Pre-Rollback Assessment

Before executing rollback, establish:

- The affected release version.
- The last known stable release.
- The current production commit SHA.
- The target rollback commit SHA.
- The deployment timestamp.
- The failed workflow run.
- The affected services.
- The current database migration state.
- The current database backup status.
- Whether user data was modified after deployment.
- Whether payment or other external transactions are pending.
- Whether a security incident is involved.
- Whether rollback could cause schema incompatibility.

### Pre-rollback checklist

- [ ] Incident identified and recorded.
- [ ] Production impact assessed.
- [ ] Rollback target identified.
- [ ] Target artifact verified.
- [ ] Source commit verified.
- [ ] Current database state assessed.
- [ ] Backup availability checked.
- [ ] Required approval obtained.
- [ ] Recovery owner assigned.
- [ ] Stakeholders informed where required.

## 7. Release Traceability

Every rollback must identify the exact source and artifact versions.

| Field | Description |
|—|—|
| Failed release version | Version being rolled back |
| Failed commit SHA | Commit associated with failed deployment |
| Stable release version | Last known stable version |
| Stable commit SHA | Commit associated with stable release |
| Container image | Exact image reference |
| Container digest | Immutable image digest |
| Frontend artifact | Verified frontend build artifact |
| Deployment ID | Original deployment identifier |
| Workflow run ID | GitHub Actions run identifier |
| Rollback ID | Unique recovery identifier |

Never select a rollback artifact using an unverified mutable tag alone when an immutable digest or verified artifact identifier is available.

## 8. Application Rollback

### 8.1 General procedure

1. Confirm the rollback target.
2. Verify the target artifact and source commit.
3. Notify responsible stakeholders.
4. Pause or control new deployment activity.
5. Preserve relevant logs and incident evidence.
6. Restore the previous stable application artifact.
7. Restart or redeploy affected services using the approved deployment process.
8. Run health checks.
9. Run critical smoke tests.
10. Confirm that application and database versions are compatible.
11. Record the recovery result.

### 8.2 Git-based source rollback

Use source-control rollback only through the approved deployment process.

Inspect the current state:

```bash
git status —short
git log -10 —oneline —decorate
git tag —list
```

Inspect the intended stable commit:

```bash
git show —stat <STABLE_COMMIT_SHA>
```

For a source-level corrective change, use a reviewed revert commit:

```bash
git revert <FAILED_COMMIT_SHA>
```

For multiple commits, review the commit range and dependency order before reverting.

```bash
git log —oneline <STABLE_COMMIT_SHA>..<FAILED_COMMIT_SHA>
```

Do not use `git reset —hard` or force-push to rewrite shared production history as a routine rollback method.

A Git revert creates a new source-control change. It does not automatically restore deployed files, container images, database records, or external service state.

## 9. Container Rollback

If production runs through Docker or another container runtime, restore the previously verified image.

### 9.1 Identify the stable image

Example image format:

```text
ghcr.io/vivekchoubey444-del/medorbits-global:<verified-release-tag>
```

Prefer an immutable digest where available:

```text
ghcr.io/vivekchoubey444-del/medorbits-global@sha256:<verified-digest>
```

### 9.2 Verify image availability

```bash
docker pull ghcr.io/vivekchoubey444-del/medorbits-global:<verified-release-tag>
docker image inspect ghcr.io/vivekchoubey444-del/medorbits-global:<verified-release-tag>
```

### 9.3 Deployment

Use the actual production orchestration configuration to deploy the verified image.

Do not assume that changing a local Docker tag changes the running production service.

### 9.4 Post-deployment checks

```bash
docker ps
docker logs —tail=200 <container-name>
docker inspect <container-name>
```

Verify:

- Expected image is running.
- Container starts successfully.
- Health checks pass.
- Required environment configuration is available.
- Database connections succeed.
- No repeated startup failures occur.

## 10. Frontend Rollback

Frontend rollback must restore the last verified production frontend artifact.

Required checks:

- Verify artifact provenance.
- Confirm the artifact belongs to the target release.
- Restore the artifact using the actual hosting deployment mechanism.
- Confirm static asset availability.
- Verify application routing.
- Verify API compatibility.
- Confirm cache and CDN behavior.
- Check browser console errors.
- Test critical user journeys.

### Frontend acceptance criteria

- Homepage loads.
- Navigation works.
- Admission and course pages load.
- Account workflows function.
- Application forms operate correctly.
- Document workflows remain accessible.
- Payment interfaces communicate with the backend.
- Career and support pages work.
- No critical broken assets remain.

The backend and frontend versions must be compatible.

## 11. Backend Rollback

Restore the last known stable backend artifact or deployment revision.

Verify:

- Node.js runtime compatibility.
- Environment variable compatibility.
- Express application startup.
- Route registration.
- Middleware initialization.
- Authentication and authorization.
- PostgreSQL connectivity.
- Payment webhook compatibility.
- File and document storage access.
- Health endpoints.

### Health endpoints

The root application currently defines:

```text
/health/live
/health/ready
/health
```

Example checks:

```bash
curl -fsS https://medorbits.in/health/live
curl -fsS https://medorbits.in/health/ready
curl -fsS https://medorbits.in/health
```

Run these only when the endpoints are reachable through the production deployment.

A successful liveness response does not establish that the database or other required dependencies are ready.

## 12. Database Rollback and Recovery

Database rollback is the highest-risk recovery operation because application rollback does not reverse database writes.

### 12.1 Preferred migration strategy

Use backward-compatible database changes whenever possible.

Prefer an expand-and-contract migration strategy:

1. Add compatible schema elements.
2. Deploy application code that supports both old and new structures.
3. Migrate or backfill data.
4. Verify the new application behavior.
5. Remove obsolete schema elements in a later release.

This reduces the risk of requiring destructive database rollback.

### 12.2 Database recovery decision

| Situation | Recommended response |
|—|—|
| Application code failure, compatible schema | Roll back application only |
| Additive migration, compatible old code | Roll back application after compatibility verification |
| Destructive migration | Restore compatibility or execute a reviewed forward repair |
| Data corruption | Isolate writes and assess point-in-time recovery |
| Unauthorized database access | Contain incident, preserve evidence, rotate credentials |
| Failed migration with partial changes | Inspect transaction and migration state before remediation |
| Missing database backup | Escalate; do not claim recovery readiness |

### 12.3 Database backup verification

Before restoration:

- Identify the correct backup.
- Verify its timestamp.
- Verify its integrity.
- Confirm encryption and access controls.
- Determine the recovery point.
- Confirm whether transactions after the backup must be recovered.
- Obtain required approval.

### 12.4 Restore safety

Database restoration must occur through an approved recovery procedure using an isolated or controlled environment.

Do not run destructive commands against production without explicit authorization and a verified recovery plan.

Examples of commands that require careful operational control include:

```bash
pg_restore
psql
dropdb
createdb
```

Do not execute a database drop, overwrite, or restore merely because an application release failed.

### 12.5 Database acceptance criteria

- Database integrity is verified.
- Migration state is understood.
- Application compatibility is confirmed.
- Payment and application records remain consistent.
- Required data recovery is documented.
- No unexplained data loss remains.

## 13. Payment and Transaction Recovery

If rollback affects payment processing:

1. Temporarily restrict unsafe payment operations if necessary.
2. Preserve provider transaction references.
3. Verify payment state with the provider.
4. Identify pending and completed transactions.
5. Prevent duplicate processing.
6. Reconcile internal and provider records.
7. Verify webhook processing.
8. Record refunds or corrections through authorized procedures.

Never assume a payment was reversed because an application deployment was rolled back.

## 14. File and Document Recovery

If document storage is affected:

- Verify storage service availability.
- Verify file metadata and ownership.
- Confirm that document references remain valid.
- Restore only verified missing or corrupted files.
- Preserve document access permissions.
- Verify download authorization.
- Avoid overwriting newer valid user uploads with older backups.
- Record recovery actions.

Private application documents must remain inaccessible to unauthorized users during recovery.

## 15. Security Incident Rollback

When rollback is triggered by a security incident:

1. Contain the vulnerable service or attack path.
2. Preserve relevant logs and evidence.
3. Identify exposed accounts, credentials, or records.
4. Revoke or rotate compromised credentials.
5. Disable affected integrations if necessary.
6. Deploy a verified secure release or mitigation.
7. Verify authentication and authorization.
8. Review database and document access.
9. Assess notification obligations.
10. Record the incident and remediation.

A rollback alone does not remediate leaked credentials, stolen sessions, compromised infrastructure, or exposed data.

## 16. Post-Rollback Verification

### 16.1 Technical verification

| ID | Check | Expected result |
|—|—|—|
| POST-001 | Application startup | Successful |
| POST-002 | Liveness endpoint | Healthy |
| POST-003 | Readiness endpoint | Dependencies available |
| POST-004 | Database connection | Successful |
| POST-005 | Authentication | Valid and invalid login behavior correct |
| POST-006 | Authorization | Role restrictions enforced |
| POST-007 | API endpoints | Critical endpoints operational |
| POST-008 | Frontend | Pages and assets load |
| POST-009 | File access | Authorized document workflows work |
| POST-010 | Payment | Transaction state verified |
| POST-011 | Logging | No repeated critical errors |
| POST-012 | Security | No known exposed vulnerability remains |

### 16.2 Business verification

Confirm critical workflows:

- [ ] Student account access.
- [ ] Applicant profile access.
- [ ] Admission and course browsing.
- [ ] Application submission.
- [ ] Document upload and download.
- [ ] Payment verification.
- [ ] Career and job assistance.
- [ ] Support requests.
- [ ] Administrative operations.

Only mark a workflow complete after it has been tested.

## 17. Rollback Execution Log

Record all actions in chronological order.

| Timestamp | Action | Operator | Result | Evidence |
|—|—|—|—|—|
| Pending | Incident identified | Pending | NOT VERIFIED | Pending |
| Pending | Rollback target selected | Pending | NOT VERIFIED | Pending |
| Pending | Approval obtained | Pending | NOT VERIFIED | Pending |
| Pending | Deployment restored | Pending | NOT VERIFIED | Pending |
| Pending | Health checks executed | Pending | NOT VERIFIED | Pending |
| Pending | Smoke tests executed | Pending | NOT VERIFIED | Pending |
| Pending | Recovery verified | Pending | NOT VERIFIED | Pending |

Use timestamps with an explicit timezone.

## 18. Rollback Incident Record

Complete one record for each production rollback.

### Incident information

| Field | Value |
|—|—|
| Rollback ID | Pending |
| Incident ID | Pending |
| Detection date | Pending |
| Detection time | Pending |
| Timezone | Pending |
| Detected by | Pending |
| Incident severity | Pending |
| Affected service | Pending |
| User impact | Pending |
| Incident description | Pending |

### Release information

| Field | Value |
|—|—|
| Failed version | Pending |
| Failed commit SHA | Pending |
| Stable version | Pending |
| Stable commit SHA | Pending |
| Container image | Pending |
| Container digest | Pending |
| Deployment ID | Pending |
| Workflow run ID | Pending |

### Recovery information

| Field | Value |
|—|—|
| Rollback started | Pending |
| Rollback completed | Pending |
| Recovery operator | Pending |
| Database recovery required | Pending |
| Database recovery completed | Pending |
| Frontend recovery | Pending |
| Backend recovery | Pending |
| Payment reconciliation | Pending |
| Final health status | NOT VERIFIED |
| Final rollback status | NOT VERIFIED |

## 19. Rollback Decision Record

Document the decision before execution.

| Decision field | Recorded value |
|—|—|
| Rollback required | Pending |
| Reason | Pending |
| Target release | Pending |
| Database impact assessed | Pending |
| Backup verified | Pending |
| Recovery risk assessed | Pending |
| Approval authority | Pending |
| Approval timestamp | Pending |
| Execution owner | Pending |

### Decision outcomes

- APPROVED
- REJECTED
- DEFERRED
- BLOCKED

A rejected or deferred rollback must include the alternative mitigation plan.

## 20. Recovery Evidence

Store rollback evidence under:

```text
.github/reports/production-build/evidence/rollback/
```

Recommended structure:

```text
rollback/
├── README.md
├── incident-record.json
├── rollback-decision.json
├── release-metadata.json
├── source-commit.txt
├── image-digest.txt
├── deployment-log.txt
├── health-checks.json
├── smoke-test-results.json
├── database-recovery.json
├── payment-reconciliation.json
└── final-assessment.md
```

This structure is recommended, not a claim that these files already exist.

### Evidence requirements

- Preserve original deployment identifiers.
- Record exact source commits.
- Record immutable artifact identifiers where available.
- Preserve relevant logs.
- Record database recovery actions.
- Record payment reconciliation results where applicable.
- Redact secrets and personal information.
- Restrict evidence access to authorized personnel.
- Retain evidence according to organizational policy.

## 21. Rollback Completion Criteria

A rollback may be marked COMPLETED only when:

- The target release is verified.
- The intended application version is running.
- Required health checks pass.
- Critical API workflows pass.
- Authentication and authorization work.
- Database compatibility is verified.
- No unresolved critical data integrity issue remains.
- Payment state is reconciled where applicable.
- Critical documents remain accessible to authorized users.
- Monitoring shows no continuing critical failure.
- Required recovery evidence is recorded.
- An authorized owner confirms completion.

If only some services have recovered, record PARTIAL rather than COMPLETED.

## 22. Post-Incident Review

After recovery, conduct a review covering:

1. Root cause.
2. Detection effectiveness.
3. Deployment and validation failures.
4. User and business impact.
5. Data integrity.
6. Recovery duration.
7. Security implications.
8. Effectiveness of rollback procedures.
9. Required code and infrastructure changes.
10. Preventive actions.

### Corrective action register

| ID | Action | Owner | Priority | Due date | Status |
|—|—|—|—|—|—|
| RCA-001 | Root cause analysis | Pending | HIGH | Pending | OPEN |
| RCA-002 | Add missing validation | Pending | HIGH | Pending | OPEN |
| RCA-003 | Correct deployment issue | Pending | HIGH | Pending | OPEN |
| RCA-004 | Review recovery procedure | Pending | MEDIUM | Pending | OPEN |
| RCA-005 | Verify regression tests | Pending | HIGH | Pending | OPEN |

## 23. Rollback Readiness Assessment

| Readiness control | Status | Evidence |
|—|—|—|
| Stable release identification | NOT VERIFIED | Pending |
| Release artifact retention | NOT VERIFIED | Pending |
| Immutable artifact identification | NOT VERIFIED | Pending |
| Backend rollback procedure | NOT VERIFIED | Pending |
| Frontend rollback procedure | NOT VERIFIED | Pending |
| Database recovery procedure | NOT VERIFIED | Pending |
| Backup integrity | NOT VERIFIED | Pending |
| Restore rehearsal | NOT VERIFIED | Pending |
| Payment reconciliation procedure | NOT VERIFIED | Pending |
| Document recovery procedure | NOT VERIFIED | Pending |
| Health verification | NOT VERIFIED | Pending |
| Smoke test coverage | NOT VERIFIED | Pending |
| Incident response ownership | NOT VERIFIED | Pending |
| Rollback rehearsal | NOT VERIFIED | Pending |

## 24. Final Rollback Assessment

### READY

Rollback procedures have been tested, recovery artifacts are available, database recovery is understood, and required owners and approvals are assigned.

### READY WITH APPROVED EXCEPTIONS

The required recovery capabilities are available, with documented and approved limitations.

### NOT READY

One or more essential recovery capabilities are unavailable or unsafe.

### NOT VERIFIED

Insufficient execution evidence exists to establish rollback readiness.

### Current status

**NOT VERIFIED**

No rollback execution, successful database restoration, production recovery, or rollback rehearsal is claimed by this document.

—

## 25. Document Maintenance

Review this record whenever:

- Deployment infrastructure changes.
- Backend or frontend release processes change.
- Database migration strategy changes.
- Container publication changes.
- Backup or retention policies change.
- Payment processing changes.
- File storage architecture changes.
- A rollback incident occurs.
- A recovery exercise identifies a procedural gap.

All updates should be committed through the approved repository review process.

—

**Document Owner:** MedOrbits Global Engineering  
**Document Version:** 1.0.0  
**Project Version:** 3.2.3  
**Status:** Recovery Procedure Specification  
**Rollback Approval:** Pending operational verification
