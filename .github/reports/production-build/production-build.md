# MEDORBITS GLOBAL
# PRODUCTION BUILD AND RELEASE VERIFICATION REPORT

**Report ID:** MO-PBR-001  
**Document Version:** 2.0.0  
**Project Version:** 3.2.3  
**Classification:** Internal Engineering  
**Policy:** MO-PBR-001  
**Document Status:** Pending CI/CD Verification  
**Release Status:** NOT VERIFIED  
**Owner:** MedOrbits Global Engineering  
**Review Frequency:** Every production release

—

## 1. Executive Summary

This document defines the production build, quality assurance, security verification, artifact integrity, and deployment-readiness requirements for MedOrbits Global.

The objective is to establish a repeatable and auditable release process that ensures:

- Reproducible dependency installation.
- Controlled runtime and package versions.
- Successful backend and frontend compilation.
- Validated application configuration.
- Automated unit and integration testing.
- Database migration readiness.
- Security and dependency vulnerability assessment.
- Verified container image generation.
- Traceable release artifacts.
- Production deployment and rollback readiness.

A successful local build does not independently establish production readiness.

Production approval requires evidence from the applicable CI/CD execution and deployment verification.

**Current assessment:** NOT VERIFIED until the required GitHub Actions evidence is available.

—

## 2. Project and Runtime Requirements

### 2.1 Runtime specification

| Component | Requirement |
|—|—|
| Project | MedOrbits Global |
| Project version | 3.2.3 |
| Runtime | Node.js |
| Node.js | ^22.19.0, ^24.0.0 or >=26.0.0 |
| npm | >=10.9.0 |
| Package manager | npm |
| Package manager version | npm@10.9.0 |
| Python | >=3.12 when applicable |
| Backend | Node.js / Express 4 |
| Frontend | React 19 / Vite |
| Frontend routing | React Router 7 |
| Database | PostgreSQL |
| Containerization | Docker |
| Container registry | GitHub Container Registry |
| CI/CD | GitHub Actions |
| Source control | Git / GitHub |

The actual runtime requirements must remain aligned with the root `package.json`, workspace manifests, Dockerfile, and deployment environment.

### 2.2 Project architecture

| Component | Location |
|—|—|
| Root application | `/server.js` |
| Application core | `/src/` |
| Frontend workspace | `/apps/web/` |
| Configuration | `/config/` |
| Database | `/database/` |
| Automated tests | `/tests/` |
| Source tests | `/src/tests/` |
| CI/CD workflows | `/.github/workflows/` |
| Build reports | `/.github/reports/` |
| Docker configuration | `/Dockerfile` |
| Container composition | `/docker-compose.yml` or supported Compose equivalent |

The architecture table identifies expected project areas. Actual repository contents remain authoritative.

—

## 3. Production Build Validation

### 3.1 Dependency validation

- [ ] Root package manifest exists and is valid.
- [ ] Frontend package manifest exists when frontend is enabled.
- [ ] Package lockfiles are present.
- [ ] Root dependency installation succeeds.
- [ ] Workspace dependency installation succeeds.
- [ ] Lockfile consistency is verified.
- [ ] Unsupported dependency overrides are reviewed.
- [ ] Runtime dependencies are distinguished from development dependencies.
- [ ] Dependency installation does not expose secrets.
- [ ] Installed package versions are recorded.

### 3.2 Runtime validation

- [ ] Node.js runtime setup succeeds.
- [ ] npm runtime setup succeeds.
- [ ] Python runtime setup succeeds when applicable.
- [ ] Runtime versions match supported project requirements.
- [ ] Runtime setup failures are recorded.
- [ ] Environment configuration is validated.
- [ ] Required environment variables are documented.
- [ ] No production credentials are embedded in build artifacts.

### 3.3 Source validation

- [ ] JavaScript syntax validation succeeds.
- [ ] TypeScript validation succeeds where configured.
- [ ] Python syntax validation succeeds where applicable.
- [ ] JSON syntax validation succeeds.
- [ ] YAML syntax validation succeeds.
- [ ] HTML validation succeeds where configured.
- [ ] ESLint checks succeed where configured.
- [ ] Formatting checks succeed where configured.
- [ ] Configuration schema validation succeeds where configured.
- [ ] Git patch integrity validation succeeds.

### 3.4 Application testing

- [ ] Unit tests pass.
- [ ] API tests pass.
- [ ] Authentication tests pass.
- [ ] Authorization tests pass.
- [ ] Integration tests pass.
- [ ] Frontend tests pass where configured.
- [ ] Accessibility tests pass where configured.
- [ ] Security tests pass.
- [ ] Payment tests pass in the designated test environment.
- [ ] Test results and exit codes are recorded.
- [ ] Skipped required tests are treated as failures.

### 3.5 Production compilation

- [ ] Backend production build succeeds.
- [ ] Frontend production build succeeds.
- [ ] Production assets are generated.
- [ ] Build output paths are verified.
- [ ] Required static assets are present.
- [ ] Build artifacts contain no unintended development files.
- [ ] Production configuration is validated.
- [ ] Build output is suitable for the actual deployment architecture.

—

## 4. Database Validation

Database provisioning and database integration testing are managed by the dedicated database CI/CD workflow.

### 4.1 Database requirements

- [ ] PostgreSQL connectivity is verified.
- [ ] Database connection configuration is validated.
- [ ] SSL requirements are evaluated for production.
- [ ] Connection pool configuration is reviewed.
- [ ] Database credentials are stored securely.
- [ ] Migration files are validated.
- [ ] Migration execution is tested against a disposable test database.
- [ ] Migration ordering is verified.
- [ ] Migration rollback strategy is documented.
- [ ] Database backup and restoration procedures are documented.
- [ ] Database access permissions follow least privilege.

### 4.2 Migration release requirements

Production database migrations must be reviewed independently of application compilation.

Destructive migrations require:

1. Documented impact assessment.
2. Backup and recovery strategy.
3. Rollback or forward-recovery procedure.
4. Compatibility assessment with the currently deployed application.
5. Explicit production approval.

**Database integration status:** Pending evidence from the database workflow.

—

## 5. Security Validation

### 5.1 Security control matrix

| Security control | Required evidence |
|—|—|
| CodeQL | Completed analysis and reviewed findings |
| Dependency audit | Recorded vulnerability report |
| Secret scanning | Completed repository scan |
| Environment validation | Required variable verification |
| Database security | Connection and privilege review |
| API security | Authentication and authorization tests |
| Payment security | Verified webhook signature tests |
| Container security | Image vulnerability assessment |
| Supply-chain security | Dependency and build provenance |
| Access control | GitHub permission review |

### 5.2 Vulnerability classification

| Severity | Release treatment |
|—|—|
| Critical | Block release unless formally remediated or explicitly risk-accepted |
| High | Block release unless formally remediated or explicitly risk-accepted |
| Moderate | Review and document remediation plan |
| Low | Record and monitor |
| Informational | Record when relevant |

Risk acceptance must include:

- Vulnerability identifier.
- Affected component.
- Business and technical impact.
- Compensating controls.
- Remediation owner.
- Target remediation date.
- Authorized approval.

An empty audit report does not establish the absence of vulnerabilities outside the scope of that scanner.

### 5.3 Secret management

- [ ] No committed production credentials.
- [ ] No exposed API keys.
- [ ] No private certificates or private keys.
- [ ] No database passwords in source code.
- [ ] No payment credentials in client-side bundles.
- [ ] CI/CD secrets are stored in GitHub Secrets or an approved secret manager.
- [ ] Credentials are not printed in workflow logs.
- [ ] Credential rotation procedures are documented.

—

## 6. Production Build Execution

### 6.1 Node.js installation

```bash
node —version
npm —version

npm ci
```

### 6.2 Code quality and tests

Run only scripts defined in the applicable package manifest.

```bash
npm run lint —if-present
npm run typecheck —if-present
npm run format:check —if-present
npm test —if-present
```

### 6.3 Production build

```bash
npm run build
npm run build:production —if-present
```

Frontend workspace, when independently configured:

```bash
npm ci —prefix apps/web
npm —prefix apps/web run build
```

For npm workspaces, use the repository’s actual workspace lockfile and installation strategy instead of independently installing conflicting dependency trees.

### 6.4 Dependency audit

```bash
npm audit —omit=dev
```

The audit exit status and vulnerability details must be recorded.

### 6.5 Python validation

When Python is detected:

```bash
python —version
python -m compileall -q .
python -m pytest -q
```

Install the required Python dependencies before running tests.

### 6.6 Container validation

```bash
docker compose config —quiet

docker build \
  —pull \
  -t medorbits:production-validation \
  .
```

Container publication must occur only after the applicable validation workflow succeeds.

—

## 7. Container Build and Publication

### 7.1 Container validation

- [ ] Dockerfile exists.
- [ ] Docker build succeeds.
- [ ] Docker Compose configuration is valid.
- [ ] Runtime command is verified.
- [ ] Required application files are included.
- [ ] Sensitive files are excluded through `.dockerignore`.
- [ ] Container runs under the intended non-root user where supported.
- [ ] Container health-check behavior is verified.
- [ ] Image metadata is generated.
- [ ] Image digest is recorded.
- [ ] Software bill of materials is generated where configured.
- [ ] Image vulnerability scanning is completed.

### 7.2 Registry publication

Registry:

`ghcr.io/vivekchoubey444-del/medorbits-global`

Expected publication strategy:

| Trigger | Expected tags |
|—|—|
| Main branch | `latest`, `main`, commit SHA |
| Version tag | Version and commit SHA |
| Pull request | Build validation only |

The actual generated image tags must be captured from the container workflow.

### 7.3 Image provenance

The following metadata must be retained:

- Registry image name.
- Published tags.
- Image digest.
- Source commit SHA.
- Workflow run identifier.
- Build timestamp.
- Project version.
- Build provenance.
- SBOM reference, where generated.

—

## 8. Build Artifact Integrity

### 8.1 Artifact requirements

- [ ] Production build artifacts exist.
- [ ] Artifact generation completed successfully.
- [ ] Artifact upload completed successfully.
- [ ] Artifact names are unique and traceable.
- [ ] Artifact checksums are generated where required.
- [ ] Artifact manifests are valid.
- [ ] Artifact provenance references the correct commit.
- [ ] No secrets are included.
- [ ] Release artifacts are retrievable.
- [ ] Artifact retention policy is configured.

### 8.2 Artifact manifest

The following is the expected metadata structure:

```json
{
  “project”: “MedOrbits Global”,
  “project_version”: “3.2.3”,
  “repository”: “vivekchoubey444-del/medorbits-global”,
  “branch”: “main”,
  “commit_sha”: “”,
  “build_id”: “”,
  “build_timestamp”: “”,
  “node_version”: “”,
  “npm_version”: “”,
  “python_version”: “”,
  “artifact_name”: “”,
  “artifact_checksum”: “”,
  “container_image”: “”,
  “container_digest”: “”,
  “workflow_run”: “”,
  “validation_status”: “PENDING”
}
```

Values must be populated by CI/CD rather than manually assumed.

### 8.3 Artifact integrity

For downloadable build artifacts, use SHA-256 verification:

```bash
sha256sum production-artifact.tar.gz
sha256sum -c production-artifact.tar.gz.sha256
```

The checksum file must be generated and retained alongside the corresponding artifact.

—

## 9. CI/CD Evidence and Reporting

### 9.1 Required workflow evidence

| Workflow | Responsibility |
|—|—|
| `automated-release.yml` | Release orchestration and validation |
| `container-publish.yml` | Container build and GHCR publication |
| `database.yml` | Database provisioning and integration tests |
| CodeQL workflow | Static application security analysis |
| Dependency review workflow | Dependency change assessment |

Only workflows actually present and executed in the repository can provide release evidence.

### 9.2 Evidence retention

Each production release should retain:

1. Workflow run URL.
2. Repository commit SHA.
3. Workflow execution status.
4. Individual validation results.
5. Test reports.
6. Dependency audit reports.
7. CodeQL findings.
8. Build artifacts.
9. Artifact checksums.
10. Container image digest.
11. Database migration verification.
12. Deployment verification.

### 9.3 Failed and skipped checks

- Failed required checks must block release readiness.
- Skipped required checks must not be treated as passed.
- Optional checks must be explicitly identified.
- Failed runtime setup must block dependent validations.
- Missing build artifacts must block publication.
- Reports must distinguish execution failure from configuration absence.

—

## 10. Deployment Readiness

Production deployment is permitted only when all applicable release-critical conditions are satisfied.

### 10.1 Pre-deployment checklist

- [ ] Required build jobs succeeded.
- [ ] Required automated tests succeeded.
- [ ] Security gates passed.
- [ ] Database migrations reviewed.
- [ ] Production environment variables configured.
- [ ] Production database connectivity verified.
- [ ] Production artifacts available.
- [ ] Container image digest recorded.
- [ ] Deployment configuration reviewed.
- [ ] Backup and recovery procedures available.
- [ ] Rollback procedure documented.
- [ ] Deployment approval obtained where required.

### 10.2 Deployment verification

After deployment:

- [ ] Application process starts successfully.
- [ ] `/health/live` responds successfully.
- [ ] `/health/ready` responds successfully.
- [ ] Critical API endpoints are verified.
- [ ] Database connectivity is confirmed.
- [ ] Authentication flows are verified.
- [ ] Payment integrations are checked using approved test procedures.
- [ ] Application logs contain no release-blocking errors.
- [ ] Monitoring and alerting are operational.

Health endpoints must be interpreted according to their implemented behavior. A successful liveness response does not independently establish database readiness.

—

## 11. Rollback and Recovery

### 11.1 Application rollback

- Preserve the previously stable application deployment.
- Record the currently deployed commit SHA.
- Record the previous deployment commit SHA.
- Maintain access to previously published container digests.
- Verify the previous image remains available.
- Restore the previous stable application version when necessary.
- Verify application health after rollback.

### 11.2 Database recovery

- Maintain verified database backups.
- Test restoration procedures.
- Preserve migration history.
- Avoid destructive schema changes without recovery planning.
- Assess application compatibility with the restored schema.
- Document forward-fix procedures when reverse migrations are unsafe.

### 11.3 Rollback record

| Field | Value |
|—|—|
| Deployment identifier | Pending |
| Failed commit | Pending |
| Previous stable commit | Pending |
| Previous container digest | Pending |
| Rollback initiated by | Pending |
| Rollback timestamp | Pending |
| Health verification | Pending |
| Recovery assessment | Pending |

—

## 12. Production Build Assessment

### 12.1 Assessment matrix

| Assessment | Status | Evidence |
|—|—|—|
| Dependency installation | Pending | CI logs |
| Lockfile consistency | Pending | npm ci |
| Runtime validation | Pending | Runtime logs |
| Code quality | Pending | Lint report |
| Type checking | Pending | TypeScript report |
| JavaScript validation | Pending | Syntax report |
| Python validation | Pending | Python report |
| JSON validation | Pending | JSON report |
| YAML validation | Pending | YAML report |
| Automated tests | Pending | Test report |
| Integration tests | Pending | Database workflow |
| Frontend production build | Pending | Build artifacts |
| Backend production build | Pending | Build artifacts |
| Database migrations | Pending | Migration report |
| CodeQL analysis | Pending | Security report |
| Dependency audit | Pending | Audit report |
| Secret scanning | Pending | Secret scanning report |
| Container build | Pending | Docker build report |
| Container publication | Pending | GHCR digest |
| Artifact integrity | Pending | SHA-256 manifest |
| Deployment verification | Pending | Deployment logs |
| Rollback readiness | Pending | Recovery evidence |

### 12.2 Status definitions

| Status | Meaning |
|—|—|
| Pending | Not yet verified |
| Running | Execution in progress |
| Passed | Required evidence confirms success |
| Failed | Validation did not succeed |
| Blocked | A prerequisite prevents execution |
| Skipped | Not executed |
| Not Applicable | Not required for this project configuration |
| Accepted Risk | Explicitly reviewed and authorized exception |

A skipped check is not automatically equivalent to a passed check.

—

## 13. Final Release Decision

### 13.1 Release criteria

The release may be classified as production-ready only when:

1. All required build checks pass.
2. All required tests pass.
3. Required security checks pass or have authorized risk acceptance.
4. Database migration requirements are satisfied.
5. Build artifacts are available and verified.
6. Container publication succeeds when required.
7. Production configuration is validated.
8. Rollback and recovery requirements are satisfied.
9. Required deployment approval is recorded.

### 13.2 Final assessment

| Assessment | Current status |
|—|—|
| Dependencies | Pending |
| Runtime | Pending |
| Code quality | Pending |
| Automated tests | Pending |
| Production compilation | Pending |
| Database validation | Pending |
| Security analysis | Pending |
| Container publication | Pending |
| Artifact integrity | Pending |
| Deployment readiness | Pending |
| Rollback readiness | Pending |

**Overall result: NOT VERIFIED**

No production build success, security clearance, artifact integrity, or deployment readiness is claimed without corresponding execution evidence.

—

## 14. Release Evidence Record

Complete this section from actual CI/CD execution results.

| Field | Recorded value |
|—|—|
| Repository | `vivekchoubey444-del/medorbits-global` |
| Branch | Pending |
| Release tag | Pending |
| Project version | `3.2.3` |
| Commit SHA | Pending |
| Build ID | Pending |
| Workflow run URL | Pending |
| Build timestamp | Pending |
| Node.js version | Pending |
| npm version | Pending |
| Python version | Pending |
| Artifact location | Pending |
| Artifact SHA-256 | Pending |
| Container image | Pending |
| Container digest | Pending |
| Database verification | Pending |
| Deployment verification | Pending |
| Final approval | Pending |

—

## 15. Document Governance

**Prepared by:** MedOrbits Global Engineering  
**Document:** Production Build and Release Verification Report  
**Report ID:** MO-PBR-001  
**Policy:** MO-PBR-001  
**Version:** 2.0.0  
**Classification:** Internal Engineering  
**Review frequency:** Every production release

### Revision history

| Version | Description |
|—|—|
| 1.0.0 | Initial production build verification requirements |
| 2.0.0 | Expanded CI/CD evidence, security, container, artifact integrity, deployment and rollback requirements |

**End of report.**
