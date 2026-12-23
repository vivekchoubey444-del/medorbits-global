# MEDORBITS GLOBAL
# Production Build Validation Matrix

**File:** `.github/reports/production-build/validation-matrix.md`  
**Document Version:** 1.0.0  
**Project Version:** 3.2.3  
**Status:** Validation Specification  
**Classification:** Internal Engineering Documentation  
**Last Updated:** 2026-12-22

—

## 1. Purpose

This document defines the validation matrix for building, testing, securing, packaging, and preparing MedOrbits Global for production deployment.

It establishes:

- Required validation categories.
- Validation commands and expected outcomes.
- Execution conditions.
- Failure severity.
- Evidence and reporting requirements.
- Release-blocking conditions.
- Ownership and remediation expectations.

This document is a validation specification. Listing a check does not mean that the check has been executed or passed.

## 2. Project Runtime and Architecture

| Component | Requirement |
|—|—|
| Runtime | Node.js `^22.19.0 || ^24.0.0 || >=26.0.0` |
| Package manager | npm `>=10.9.0` |
| Package manager version | npm `10.9.0` |
| JavaScript modules | ESM |
| Backend | Express 4 |
| Frontend | React 19 |
| Frontend build tool | Vite |
| Frontend routing | React Router 7 |
| Database | PostgreSQL |
| Python | Python 3.12+ when applicable |
| Backend entry point | `server.js` |
| Frontend workspace | `apps/web` |
| Core source directory | `src` |
| CI platform | GitHub Actions |
| Container registry | GitHub Container Registry (GHCR) |

Version requirements must be reconciled with the actual root and workspace manifests before release.

## 3. Validation Status Definitions

| Status | Meaning |
|—|—|
| NOT RUN | Validation has not been executed. |
| RUNNING | Validation is currently executing. |
| PASS | Validation completed successfully. |
| FAIL | Validation completed with an error. |
| BLOCKED | Validation could not execute because a prerequisite failed or was unavailable. |
| SKIPPED | Validation was intentionally not applicable. |
| WARNING | Validation completed but reported a non-blocking issue. |
| NOT VERIFIED | No reliable execution evidence is available. |

A validation must never be marked PASS based solely on its configuration or documentation.

## 4. Severity Classification

| Severity | Description | Release impact |
|—|—|—|
| CRITICAL | Exploitable security issue, exposed secret, destructive data issue, or release integrity failure | Block |
| HIGH | Major functional, security, authentication, or data integrity failure | Block |
| MEDIUM | Significant defect with a documented workaround | Review |
| LOW | Minor defect or maintainability issue | Track |
| INFO | Informational observation | No automatic block |

A security issue may be release-blocking regardless of its scanner-assigned severity when its practical impact warrants escalation.

—

## 5. Repository and Configuration Validation

| ID | Validation | Method | Expected result | Severity |
|—|—|—|—|—|
| REP-001 | Repository checkout | GitHub Actions checkout | Correct commit checked out | HIGH |
| REP-002 | Git working tree | `git status —short` | No unexplained modifications | MEDIUM |
| REP-003 | Branch and tag metadata | Git inspection | Correct release reference | HIGH |
| REP-004 | Required project files | File existence checks | Required files available | HIGH |
| REP-005 | Package manifest | `npm pkg get name version` | Valid package metadata | HIGH |
| REP-006 | Workspace configuration | `npm pkg get workspaces` | Workspace configuration valid | HIGH |
| REP-007 | Lockfile consistency | `npm ci` | Installation succeeds without lockfile mutation | HIGH |
| REP-008 | Environment template | Configuration inspection | Required variables documented | MEDIUM |
| REP-009 | Git ignore policy | Git ignore inspection | Secrets and generated files excluded | HIGH |
| REP-010 | Workflow syntax | YAML validation | Workflow files parse successfully | HIGH |

### Validation commands

```bash
git status —short
git branch —show-current
git log -1 —oneline

node —version
npm —version

npm pkg get name version
npm pkg get workspaces

npm ci
```

Run commands from the repository root unless otherwise specified.

—

## 6. Runtime and Dependency Validation

| ID | Validation | Method | Expected result | Severity |
|—|—|—|—|—|
| RT-001 | Node.js runtime | `node —version` | Supported runtime | HIGH |
| RT-002 | npm runtime | `npm —version` | Version meets project requirement | HIGH |
| RT-003 | ESM configuration | Package inspection | Correct module configuration | HIGH |
| RT-004 | Dependency installation | `npm ci` | Successful deterministic installation | HIGH |
| RT-005 | Dependency resolution | `npm ls` | No unexplained invalid dependencies | HIGH |
| RT-006 | Workspace resolution | npm workspace inspection | Workspace packages resolve | HIGH |
| RT-007 | Lockfile integrity | `npm ci` | Lockfile remains consistent | HIGH |
| RT-008 | Optional Python runtime | Python version check | Python 3.12+ where required | MEDIUM |

### Validation commands

```bash
node —version
npm —version

npm ci
npm ls —depth=0

npm pkg get type
npm pkg get packageManager
```

Do not use `npm install` as a replacement for `npm ci` in a reproducible release validation unless the workflow intentionally updates dependency metadata.

—

## 7. Source Code and Static Validation

| ID | Validation | Method | Expected result | Severity |
|—|—|—|—|—|
| SRC-001 | JavaScript syntax | `node —check` or project validator | No syntax errors | HIGH |
| SRC-002 | TypeScript validation | Project typecheck script | No type errors | HIGH |
| SRC-003 | ESLint | Project lint script | No release-blocking lint errors | MEDIUM |
| SRC-004 | JSON syntax | JSON validation script | All checked JSON files parse | HIGH |
| SRC-005 | YAML syntax | YAML validator | Valid workflow/configuration YAML | HIGH |
| SRC-006 | HTML validation | HTML validator | No critical structural errors | MEDIUM |
| SRC-007 | Python syntax | `compileall` when applicable | No Python syntax errors | HIGH |
| SRC-008 | Import/export validation | Module and build checks | Required exports resolve | HIGH |
| SRC-009 | Configuration validation | Project configuration validator | Valid configuration | HIGH |
| SRC-010 | Source formatting | Formatter check when configured | Formatting policy satisfied | LOW |

### Suggested commands

```bash
npm run —if-present lint
npm run —if-present typecheck
npm run —if-present check:syntax
npm run —if-present check:data
```

For the frontend workspace:

```bash
npm —workspace apps/web run typecheck
npm —workspace apps/web run build
```

Run these workspace commands only when the corresponding scripts exist in `apps/web/package.json`.

For Python projects:

```bash
python —version
python -m compileall -q .
```

The Python command is applicable only when Python source files are part of the repository.

### Important

Syntax validation does not establish:

- Runtime correctness.
- API correctness.
- Database compatibility.
- Authentication correctness.
- Business-rule correctness.
- Accessibility compliance.
- Production readiness.

—

## 8. Backend Validation

| ID | Validation | Method | Expected result | Severity |
|—|—|—|—|—|
| API-001 | Backend entry point | Import/startup check | Backend loads successfully | HIGH |
| API-002 | Express application initialization | Application startup | No initialization errors | HIGH |
| API-003 | Route registration | Startup logs and route tests | Required routes mount | HIGH |
| API-004 | Middleware ordering | Integration tests/code review | Middleware order is correct | HIGH |
| API-005 | Error handling | Negative API tests | Errors handled consistently | HIGH |
| API-006 | Request validation | Invalid-input tests | Invalid input rejected | HIGH |
| API-007 | Authentication | Auth integration tests | Protected endpoints enforce authentication | CRITICAL |
| API-008 | Authorization | Role/permission tests | Unauthorized access denied | CRITICAL |
| API-009 | Rate limiting | API tests | Configured limits enforced | HIGH |
| API-010 | CORS policy | Origin tests | Only approved origins accepted | HIGH |
| API-011 | Health endpoints | HTTP checks | Health routes return expected responses | HIGH |
| API-012 | Webhook handling | Signature tests | Signatures verified before processing | CRITICAL |

### Health endpoints

The root application currently defines these health endpoints:

```text
/health/live
/health/ready
/health
```

Expected behavior:

- `/health/live`: process liveness.
- `/health/ready`: application readiness, including required dependencies.
- `/health`: general health response.

The readiness endpoint must not report success when a mandatory production dependency is unavailable.

### Backend validation commands

```bash
node —check server.js
npm run —if-present test:node
npm run —if-present test
```

The actual test coverage and test runner compatibility must be confirmed before treating these commands as comprehensive backend validation.

—

## 9. Frontend Validation

| ID | Validation | Method | Expected result | Severity |
|—|—|—|—|—|
| WEB-001 | Workspace installation | npm workspace installation | Dependencies resolve | HIGH |
| WEB-002 | React compilation | Vite build | Production build succeeds | HIGH |
| WEB-003 | TypeScript | Workspace typecheck | No type errors | HIGH |
| WEB-004 | Routing | Browser/integration tests | Required routes resolve | HIGH |
| WEB-005 | Asset references | Build and browser checks | Assets load successfully | MEDIUM |
| WEB-006 | Responsive layout | Viewport testing | Layout works across supported screens | MEDIUM |
| WEB-007 | Accessibility | Automated and manual checks | No unresolved critical barriers | HIGH |
| WEB-008 | Form validation | UI tests | Invalid data rejected | HIGH |
| WEB-009 | API integration | Integration tests | Frontend communicates with backend | HIGH |
| WEB-010 | Production configuration | Build inspection | No development-only configuration leaks | HIGH |

### Frontend commands

```bash
npm —workspace apps/web run typecheck
npm —workspace apps/web run build
```

If the workspace scripts are absent, inspect the workspace manifest and use its actual scripts. Do not silently substitute a different build command.

### Browser verification

Verify:

- Home page.
- Admission and course pages.
- College and university information.
- Student account workflows.
- Application forms.
- Document workflows.
- Payment workflows.
- Career and job assistance pages.
- Support and contact pages.
- Error and offline pages where implemented.

Confirm that visible navigation does not lead to broken or unimplemented destinations.

—

## 10. Database Validation

| ID | Validation | Method | Expected result | Severity |
|—|—|—|—|—|
| DB-001 | PostgreSQL connectivity | Database connection test | Connection succeeds | CRITICAL |
| DB-002 | Schema initialization | Migration process | Required schema available | CRITICAL |
| DB-003 | Migration consistency | Migration status check | No unexplained pending migrations | HIGH |
| DB-004 | Constraints | Database tests | Required constraints enforced | HIGH |
| DB-005 | Transactions | Integration tests | Commit and rollback behave correctly | HIGH |
| DB-006 | Connection pooling | Load/integration tests | Pool operates within configured limits | HIGH |
| DB-007 | Backup process | Backup verification | Backup is readable and restorable | CRITICAL |
| DB-008 | Restore process | Isolated restore test | Recovery succeeds | CRITICAL |
| DB-009 | Data retention | Policy and job validation | Retention policy applied correctly | HIGH |
| DB-010 | Database security | Role and permission review | Least-privilege access | CRITICAL |

### Database validation commands

```bash
npm run —if-present test:db
```

Database validation requires an explicitly configured test database.

Do not run destructive migration, reset, seed, or cleanup operations against production as part of ordinary CI validation.

### Database acceptance criteria

- Production credentials are stored in approved secret storage.
- Database access is restricted to authorized services.
- Migration execution is controlled and recorded.
- Backup integrity is verified.
- Recovery procedures are tested.
- Sensitive data is not exposed in logs or reports.

—

## 11. Automated Test Validation

| ID | Validation | Method | Expected result | Severity |
|—|—|—|—|—|
| TST-001 | Node test suite | `npm run test:node` | All required tests pass | HIGH |
| TST-002 | Central CI test runner | `npm test` | Configured CI suite passes | HIGH |
| TST-003 | Vitest suite | `npm run test:vitest:ci` | All configured Vitest tests pass | HIGH |
| TST-004 | Coverage | `npm run test:coverage` | Coverage report generated | MEDIUM |
| TST-005 | Database tests | `npm run test:db` | Database tests pass | HIGH |
| TST-006 | End-to-end tests | `npm run test:e2e` | Critical user journeys pass | HIGH |
| TST-007 | Regression tests | Relevant test suites | Previously fixed defects remain fixed | HIGH |
| TST-008 | Failure-path tests | Negative test cases | Expected errors are handled | HIGH |

### Suggested execution

```bash
npm test
npm run test:node
npm run test:vitest:ci
npm run test:coverage
npm run test:db
npm run test:e2e
```

Run each command only when its dependencies and prerequisites are available.

### Test acceptance criteria

- No unexplained failed tests.
- No silently ignored test failures.
- Test results identify the executed suite.
- Skipped tests have a documented reason.
- Critical business workflows have meaningful test coverage.
- Database tests use isolated test resources.
- Test reports are retained as CI artifacts where configured.

A successful test command is not proof of complete test coverage.

—

## 12. Security Validation

| ID | Validation | Method | Expected result | Severity |
|—|—|—|—|—|
| SEC-001 | npm dependency audit | `npm audit` | No unresolved release-blocking vulnerabilities | HIGH |
| SEC-002 | Secret detection | Configured secret scanner | No exposed credentials | CRITICAL |
| SEC-003 | Static application analysis | CodeQL or equivalent | No unresolved critical findings | HIGH |
| SEC-004 | Dependency review | Dependency Review action | No prohibited dependency changes | HIGH |
| SEC-005 | Authentication security | Security tests | Authentication controls enforced | CRITICAL |
| SEC-006 | Authorization security | Access-control tests | Privilege boundaries enforced | CRITICAL |
| SEC-007 | Session security | Configuration and integration tests | Secure session settings | HIGH |
| SEC-008 | HTTP security headers | Response inspection | Required headers configured | HIGH |
| SEC-009 | CORS configuration | Origin tests | Approved origins only | HIGH |
| SEC-010 | Input sanitization | Security tests | Injection risks addressed | CRITICAL |
| SEC-011 | File upload security | Upload tests | Type, size, and access restrictions enforced | HIGH |
| SEC-012 | Container image scan | Image scanner | No unresolved critical vulnerabilities | HIGH |
| SEC-013 | Environment secrets | Configuration review | No hardcoded production secrets | CRITICAL |
| SEC-014 | Logging security | Log inspection | No credentials or sensitive personal data exposed | HIGH |

### Security commands

```bash
npm audit
npm audit —omit=dev
```

The second command evaluates the production dependency tree where supported by the lockfile and npm configuration.

For Python dependencies, if applicable:

```bash
python -m pip_audit
```

### Security policy

- Do not disable security checks merely to obtain a green build.
- Do not expose secrets in workflow output.
- Do not commit production `.env` files.
- Do not bypass authentication or authorization controls.
- Do not automatically apply potentially breaking dependency upgrades in production without review.
- Record accepted risks with an owner, rationale, and expiry date.

—

## 13. Container and Artifact Validation

| ID | Validation | Method | Expected result | Severity |
|—|—|—|—|—|
| CNT-001 | Dockerfile inspection | Static checks | Dockerfile is valid | HIGH |
| CNT-002 | Container build | Docker Buildx | Image builds successfully | HIGH |
| CNT-003 | Image metadata | Metadata inspection | Correct name and version | HIGH |
| CNT-004 | Image startup | Container smoke test | Container starts successfully | HIGH |
| CNT-005 | Health check | Container health inspection | Health check behaves correctly | HIGH |
| CNT-006 | Image vulnerability scan | Container scanner | No unresolved critical issues | HIGH |
| CNT-007 | SBOM generation | BuildKit or SBOM tool | SBOM generated | MEDIUM |
| CNT-008 | Provenance | BuildKit provenance | Build provenance available | HIGH |
| CNT-009 | Registry authentication | GHCR login | Authorized push succeeds | HIGH |
| CNT-010 | Image publication | GHCR push | Expected image tag published | HIGH |
| CNT-011 | Image digest | Registry inspection | Immutable digest recorded | HIGH |
| CNT-012 | Artifact retention | CI artifact inspection | Required artifacts retained | MEDIUM |

### Container acceptance criteria

- Images are built from the intended commit.
- Release tags are traceable to source revisions.
- Image metadata is accurate.
- Image digest is recorded.
- SBOM and provenance are retained when configured.
- Registry credentials are not printed or committed.
- Pull and startup tests succeed in an isolated environment.

A successful Docker build alone does not establish production readiness.

—

## 14. CI/CD Workflow Validation

| ID | Validation | Method | Expected result | Severity |
|—|—|—|—|—|
| CICD-001 | Workflow YAML | YAML parser | Valid workflow syntax | HIGH |
| CICD-002 | Workflow triggers | Event inspection | Intended events configured | HIGH |
| CICD-003 | Job dependencies | Workflow inspection | Correct dependency graph | HIGH |
| CICD-004 | Permission scope | Workflow inspection | Minimum required permissions | CRITICAL |
| CICD-005 | Secret handling | Workflow inspection | Secrets passed securely | CRITICAL |
| CICD-006 | Independent checks | Failure simulation | Independent checks still execute | MEDIUM |
| CICD-007 | Failure propagation | Workflow execution | Required failures block release | HIGH |
| CICD-008 | Artifact upload | Actions artifact inspection | Required artifacts uploaded | MEDIUM |
| CICD-009 | Release metadata | Manifest inspection | Metadata matches source commit | HIGH |
| CICD-010 | Automated commit | Git history inspection | Only intended generated files committed | HIGH |
| CICD-011 | Release publication | GitHub Release inspection | Correct version and assets published | HIGH |
| CICD-012 | Container publication | GHCR inspection | Correct image and digest published | HIGH |

### Workflow security requirements

GitHub Actions permissions must be scoped per job.

Write permissions should only be granted to jobs that need to:

- Publish release assets.
- Push container images.
- Commit approved generated metadata.
- Update pull-request automation state.

Branch protection, required reviews, environment approvals, and repository access controls remain authoritative.

—

## 15. Production Configuration Validation

| ID | Validation | Method | Expected result | Severity |
|—|—|—|—|—|
| CFG-001 | Required environment variables | Startup validation | Required values available | CRITICAL |
| CFG-002 | Environment separation | Configuration review | Development and production separated | HIGH |
| CFG-003 | Database configuration | Startup test | Correct database selected | CRITICAL |
| CFG-004 | CORS origins | Configuration review | Approved production origins only | HIGH |
| CFG-005 | Payment gateway | Sandbox integration test | Payment flow works as expected | CRITICAL |
| CFG-006 | Email provider | Provider integration test | Configured email delivery works | HIGH |
| CFG-007 | File storage | Storage integration test | Authorized file operations work | HIGH |
| CFG-008 | Logging | Runtime inspection | Structured and safe logs | MEDIUM |
| CFG-009 | Error reporting | Failure simulation | Errors reported without secret leakage | MEDIUM |
| CFG-010 | Time and timezone | Runtime inspection | Consistent timestamp handling | MEDIUM |
| CFG-011 | External services | Connectivity tests | Required integrations available | HIGH |

Payment, email, storage, and other external integrations must be tested using approved sandbox or staging environments before production activation.

—

## 16. Operational and Recovery Validation

| ID | Validation | Method | Expected result | Severity |
|—|—|—|—|—|
| OPS-001 | Liveness monitoring | Health endpoint | Service liveness monitored | HIGH |
| OPS-002 | Readiness monitoring | Health endpoint | Dependency readiness monitored | HIGH |
| OPS-003 | Application logging | Log inspection | Operational events recorded | MEDIUM |
| OPS-004 | Error monitoring | Controlled failure | Errors observable | HIGH |
| OPS-005 | Backup schedule | Backup configuration | Backup process scheduled | CRITICAL |
| OPS-006 | Restore rehearsal | Isolated recovery test | Recovery procedure works | CRITICAL |
| OPS-007 | Rollback procedure | Deployment rehearsal | Previous release can be restored | CRITICAL |
| OPS-008 | Deployment verification | Post-deployment smoke tests | Critical workflows operate | HIGH |
| OPS-009 | Capacity validation | Load testing | System meets defined capacity targets | HIGH |
| OPS-010 | Incident procedure | Runbook review | Escalation and recovery documented | MEDIUM |

Do not claim recovery readiness without a successful restore or rollback exercise.

—

## 17. Release-Gating Matrix

| Validation category | Required before production release | Blocking condition |
|—|—|—|
| Repository integrity | Yes | Incorrect source or release reference |
| Runtime and dependencies | Yes | Unsupported runtime or failed installation |
| Static validation | Yes | Critical syntax/configuration failure |
| Backend | Yes | Startup, routing, or security failure |
| Frontend | Yes | Production build failure |
| Database | Yes | Required database unavailable or migration unsafe |
| Automated tests | Yes | Required tests fail |
| Security | Yes | Critical unresolved vulnerability or exposed secret |
| Containers | If container deployment is used | Image build or startup failure |
| CI/CD | Yes | Required workflow failure or unsafe permissions |
| Production configuration | Yes | Missing or invalid required configuration |
| Operations and recovery | Yes | No viable backup/rollback plan |

### Mandatory release blockers

A production release must not proceed when any of the following conditions exists:

1. A required build or test stage has failed.
2. A critical authentication or authorization defect remains unresolved.
3. A production secret has been exposed.
4. Required database migrations are unsafe or unverified.
5. The production image cannot start or pass its health checks.
6. Required environment variables are missing.
7. The release artifact cannot be traced to its source commit.
8. No viable recovery procedure exists for a release involving material data or infrastructure changes.
9. Required approvals or repository protections have not been satisfied.

—

## 18. Validation Execution Record

Complete this section for every release candidate.

| Field | Recorded value |
|—|—|
| Project | MedOrbits Global |
| Project version | 3.2.3 |
| Release version | Pending |
| Git branch | Pending |
| Git commit SHA | Pending |
| CI run ID | Pending |
| CI run URL | Pending |
| Execution date | Pending |
| Executed by | Pending |
| Node.js version | Pending |
| npm version | Pending |
| Database environment | Pending |
| Build result | NOT VERIFIED |
| Test result | NOT VERIFIED |
| Security result | NOT VERIFIED |
| Container result | NOT VERIFIED |
| Release decision | NOT VERIFIED |

### Category results

| Category | Status | Evidence reference | Notes |
|—|—|—|—|
| Repository | NOT RUN | Pending | |
| Runtime | NOT RUN | Pending | |
| Dependencies | NOT RUN | Pending | |
| Static analysis | NOT RUN | Pending | |
| Backend | NOT RUN | Pending | |
| Frontend | NOT RUN | Pending | |
| Database | NOT RUN | Pending | |
| Automated tests | NOT RUN | Pending | |
| Security | NOT RUN | Pending | |
| Container | NOT RUN | Pending | |
| CI/CD | NOT RUN | Pending | |
| Production configuration | NOT RUN | Pending | |
| Recovery | NOT RUN | Pending | |

—

## 19. Evidence Requirements

Store validation evidence under:

```text
.github/reports/production-build/evidence/
```

Recommended evidence structure:

```text
evidence/
├── README.md
├── release/
│   ├── release-metadata.json
│   └── source-commit.txt
├── build/
│   ├── backend-build.log
│   └── frontend-build.log
├── tests/
│   ├── test-summary.json
│   └── coverage-summary.json
├── security/
│   ├── dependency-audit.json
│   └── security-summary.json
├── containers/
│   ├── image-metadata.json
│   ├── image-digest.txt
│   └── sbom.json
└── deployment/
    ├── deployment-summary.json
    └── smoke-test-summary.json
```

This is a recommended structure. Create only the evidence files actually produced by the relevant validation processes.

### Evidence rules

- Record the source commit SHA.
- Record the workflow run ID.
- Record execution timestamps.
- Preserve original tool exit codes.
- Keep logs free of credentials and sensitive personal information.
- Do not fabricate evidence or manually mark failed checks as passed.
- Prefer GitHub Actions artifacts for large or temporary outputs.
- Apply appropriate retention and access controls.

—

## 20. Remediation Tracking

| Field | Description |
|—|—|
| Issue ID | Unique validation issue |
| Validation ID | Related matrix check |
| Severity | Critical, High, Medium, Low, Info |
| Description | Reproducible issue summary |
| Owner | Responsible person or team |
| Created date | Date identified |
| Target date | Planned remediation |
| Status | Open, In Progress, Resolved, Accepted Risk |
| Evidence | Issue, commit, or workflow reference |
| Verification | Retest result |

Accepted risks must include documented justification, approval, compensating controls where applicable, and an expiry or review date.

—

## 21. Final Release Assessment

A release can be classified as:

### READY

All mandatory release gates passed, evidence is available, and required approvals are complete.

### READY WITH APPROVED EXCEPTIONS

All mandatory release gates passed, and remaining non-blocking issues have documented approvals and owners.

### NOT READY

One or more mandatory release gates failed, remain blocked, or lack required evidence.

### NOT VERIFIED

The required validation process has not been executed or its evidence is unavailable.

### Current document status

**NOT VERIFIED**

This document defines the validation requirements. It does not assert that MedOrbits Global has passed production build, security, database, container, or deployment validation.

—

## 22. Maintenance

Review this matrix whenever:

- Runtime or package versions change.
- Backend or frontend architecture changes.
- Database schema or migration strategy changes.
- CI/CD workflows change.
- New payment, authentication, or storage integrations are introduced.
- Production infrastructure changes.
- Security policies or compliance requirements change.
- A production incident identifies a missing validation check.

The matrix should remain aligned with the actual repository, package scripts, workflow files, and deployment architecture.

—

**Document Owner:** MedOrbits Global Engineering  
**Document Version:** 1.0.0  
**Project Version:** 3.2.3  
**Status:** Validation Specification  
**Production Approval:** Pending execution evidence
