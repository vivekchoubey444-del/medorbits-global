
# MedOrbits — Scaffold Inventory

**Project:** MedOrbits  
**Release target:** 3.0.4  
**Platform:** Education · Admissions · Careers · Recruitment  
**Document type:** Repository scaffold inventory  
**Status:** Draft — actual repository verification required  
**Database architecture:** PostgreSQL  
**Runtime:** Node.js 22+  

—

## 1. Purpose

This document records the intended purpose and verification status of scaffold, development, testing, security, deployment, and release-support files in the MedOrbits repository.

It helps maintainers:

- Identify development and validation utilities.
- Document Git hooks and editor configuration.
- Track application architecture and deployment requirements.
- Identify duplicate or overlapping checks.
- Distinguish planned files from implemented files.
- Track files that have been verified and tested.
- Prepare a controlled release process.

**Important:** An entry in this inventory does not prove that a file exists, is committed, works correctly, or has passed testing.

All file statuses must be established through inspection of the actual repository.

### Verification status definitions

| Status | Meaning |
|—|—|
| Planned | File or feature is intended but not confirmed as created. |
| Drafted | Content has been prepared but not independently verified. |
| Present | File exists in the repository. |
| Reviewed | File contents and dependencies have been inspected. |
| Validated | Relevant automated or manual checks have passed. |
| Tested | Functional behavior has been tested. |
| Approved | Maintainer has authorized its intended use. |
| Blocked | An identified issue prevents safe use. |

Do not mark a file as tested merely because its source code has been generated.

—

## 2. Root-Level Scaffold Files

The following files are intended to support repository management, recovery, validation, security, and release operations.

| Path | Intended purpose | Verification requirement |
|—|—|—|
| `/VERSION` | Declares the intended application version. | Compare with package metadata and release tags. |
| `/RESTORE.sh` | Inspects repository state and supports controlled recovery. | Review backup integrity and recovery behavior. |
| `/VERIFY.sh` | Performs basic repository and source validation. | Confirm checks and exit codes. |
| `/TEST.sh` | Runs available project validation and test scripts. | Confirm actual package scripts. |
| `/SECURITY.sh` | Performs heuristic security checks. | Review findings and compare with dedicated tools. |
| `/SCHEMA-CHECK.sh` | Validates JSON syntax and available JSON Schema checks. | Confirm validator availability and reference behavior. |
| `/DATABASE.sh` | Performs database configuration or structural auditing. | Confirm read-only behavior and database assumptions. |
| `/CORRECT_SYNTAX_ERROR.sh` | Checks source syntax and reports potential corrections. | Verify that inspection does not modify files unexpectedly. |
| `/CHECK.sh` | Performs general project checks. | Identify overlap with VERIFY.sh and TEST.sh. |
| `/AUDIT.sh` | Performs repository audit operations. | Confirm audit scope and absence of unintended side effects. |
| `/BACKUP.sh` | Supports repository backup. | Verify destination, exclusions, and preservation of user data. |
| `/BUILD.sh` | Supports application build operations. | Confirm actual build scripts and output paths. |
| `/CLEAN.sh` | Supports cleanup of generated artifacts. | Review deletion boundaries and safeguards. |
| `/COMMIT.sh` | Supports controlled commit preparation. | Verify it never commits without explicit authorization. |
| `/DEPLOY.sh` | Supports deployment preparation or execution. | Confirm explicit deployment authorization and environment controls. |
| `/RELEASE.sh` | Supports release preparation. | Verify version consistency and release approval controls. |
| `/APPLY.sh` | Applies approved repository operations. | Verify explicit allowlist and dry-run behavior. |
| `/repair_repository.py` | Provides controlled repository repair utilities. | Review allowlist, backups, path safety, and dry-run behavior. |
| `/generate_repository.py` | Generates approved repository scaffold files. | Verify dry-run default and explicit apply behavior. |
| `/project_health.py` | Performs project health checks. | Confirm it is safe under the repair execution policy. |
| `/Generate.sh` | Provides a repository generation entry point. | Check overlap with other generation utilities. |
| `/Generate.sh` and `/generate_repository.py` | Potentially overlapping generation utilities. | Establish one authoritative generation workflow. |
| `/requirements.txt` | Declares Python utility dependencies. | Confirm dependency versions and actual imports. |
| `/pyproject.toml` | Defines Python tooling and project configuration. | Validate tool settings and Python compatibility. |
| `/ruff.toml` | Configures Ruff linting. | Confirm compatibility with installed Ruff. |
| `/pytest.ini` | Configures pytest discovery and behavior. | Confirm test paths and installed plugins. |
| `/vitest.config.js` | Configures JavaScript testing. | Confirm module format and Vitest version. |
| `/prettier.config.js` | Configures code formatting. | Confirm supported Prettier options. |
| `/.editorconfig` | Defines editor formatting conventions. | Confirm consistency with formatter configuration. |
| `/.prettierignore` | Excludes generated and unsuitable files from formatting. | Check repository paths. |
| `/.pre-commit-config.yaml` | Configures optional pre-commit checks. | Verify hooks, versions, and side effects. |
| `/.dockerignore` | Excludes unnecessary files from Docker build context. | Confirm required source and lockfiles remain available. |
| `/Dockerfile` | Defines the container build. | Verify build, runtime, user, and health-check behavior. |
| `/docker-compose.yml` | Defines local or deployment service orchestration. | Validate services, volumes, secrets, and health checks. |
| `/SETUP.md` | Documents development and deployment setup. | Verify commands against actual application configuration. |
| `/CONTRIBUTING.md` | Defines contribution requirements. | Confirm branch, review, and test policies. |
| `/CHANGELOG.md` | Records project changes and releases. | Verify release claims against actual changes. |
| `/SECURITY.md` | Defines vulnerability reporting and security handling. | Verify private reporting is operational. |
| `/SUPPORT.md` | Documents support categories and escalation guidance. | Verify official links and contact details. |
| `/README.md` | Provides the project overview and entry documentation. | Confirm setup instructions and architecture. |
| `/SCAFFOLD_INVENTORY.md` | Tracks scaffold files and readiness. | Update after repository inspection. |

### Root-file requirements

- Shell scripts must use compatible line endings.
- Executable permissions should be applied where required.
- Recovery utilities must preserve user changes.
- Security utilities must not expose detected secrets.
- Validation utilities must distinguish skipped checks from passed checks.
- File-generation utilities must use explicit write authorization.
- Destructive operations must be restricted to clearly defined targets.
- Documentation must not claim capabilities that have not been verified.

—

## 3. Application Architecture

MedOrbits is intended to provide education, admissions, career guidance, and recruitment services.

### Backend

| Component | Intended responsibility | Verification |
|—|—|—|
| `server.js` | Application bootstrap and HTTP server. | Verify startup, middleware, and route registration. |
| `routes/` | API route definitions. | Check all route handlers and authorization. |
| `controllers/` | Request handling and response orchestration. | Verify input handling and error responses. |
| `models/` | Application and database models. | Confirm database compatibility. |
| `services/` | Business logic and integrations. | Review security and error handling. |
| `middleware/` | Authentication, authorization, and request processing. | Test access controls. |
| `validators/` | Request and data validation. | Test invalid and boundary inputs. |
| `config/` | Application configuration. | Ensure secrets are environment-based. |
| `utils/` | Shared utility functions. | Review input and output safety. |

### Database

**Canonical database architecture: PostgreSQL.**

Intended database responsibilities include:

- User accounts and authentication.
- Student applications.
- Course and institution information.
- Admission records.
- Payment and subscription records.
- Document metadata.
- Administrative records.
- Audit events.

Verification requirements:

- Confirm the actual database driver and ORM.
- Confirm the database schema.
- Review migration behavior.
- Verify transaction handling.
- Check indexes and constraints.
- Verify connection pooling.
- Confirm backup and recovery procedures.

Do not assume that MySQL, MongoDB, or another database is interchangeable with PostgreSQL without reviewing application code and migrations.

### Frontend

Intended frontend areas include:

- Public landing pages.
- Registration and login.
- Student dashboards.
- Course and college catalogs.
- Admission guidance.
- Application forms.
- Payment interfaces.
- Document submission.
- Career and recruitment pages.
- Administrative dashboards.

Verification:

- Confirm actual HTML, CSS, and JavaScript files.
- Check API integration.
- Verify responsive behavior.
- Test authentication boundaries.
- Confirm private pages are protected server-side.

—

## 4. VS Code Workspace

Intended directory:

```text
.vscode/
├── README.md
├── extensions.json
├── launch.json
└── settings.json
```

| Path | Purpose | Verification |
|—|—|—|
| `.vscode/README.md` | Explains workspace setup. | Compare documentation with actual settings. |
| `.vscode/extensions.json` | Recommends development extensions. | Verify extension identifiers. |
| `.vscode/launch.json` | Provides debugging configurations. | Confirm server entry point and commands. |
| `.vscode/settings.json` | Defines editor preferences. | Check extension dependencies and compatibility. |

Compatibility:

- VS Code uses `extensions.json` for workspace extension recommendations.
- Workspace settings primarily target VS Code desktop.
- These files do not automatically configure Working Copy on iOS.
- Avoid committing machine-specific paths or personal credentials.

—

## 5. Husky Git Hooks

Intended directory:

```text
.husky/
├── README.md
├── commit-msg
├── pre-commit
└── pre-push
```

| Path | Purpose | Verification |
|—|—|—|
| `.husky/README.md` | Documents Git hook setup. | Compare with actual hook behavior. |
| `.husky/commit-msg` | Validates commit message format. | Test valid and invalid messages. |
| `.husky/pre-commit` | Runs configured staged-file checks. | Verify staged-file handling and side effects. |
| `.husky/pre-push` | Runs checks before pushing. | Confirm dependencies and execution time. |

### Hook requirements

- Confirm the installed Husky version.
- Verify the package preparation script.
- Preserve existing npm scripts.
- Confirm executable permissions.
- Test failure behavior.
- Ensure hooks do not commit, push, or deploy automatically.
- Keep essential validation in CI because local hooks can be bypassed.

—

## 6. Testing and Validation

| Utility | Validation area | Limitations |
|—|—|—|
| `VERIFY.sh` | Repository and source checks. | Not a full application test. |
| `TEST.sh` | Available project test scripts. | Depends on configured scripts. |
| `SCHEMA-CHECK.sh` | JSON syntax and available schema validation. | Reference resolution is not a complete implementation of every JSON Schema dialect. |
| `SECURITY.sh` | Heuristic security checks. | Does not replace professional security testing. |
| `DATABASE.sh` | Database-related checks. | Must not be assumed to validate live database integrity unless explicitly implemented. |
| `CHECK.sh` | General project validation. | May overlap with VERIFY.sh and TEST.sh. |
| `vitest.config.js` | JavaScript test configuration. | Requires compatible Vitest dependencies. |
| `pytest.ini` | Python test configuration. | Requires pytest and relevant test modules. |
| `.husky/pre-commit` | Early validation before commits. | Can be bypassed. |
| `.husky/pre-push` | Validation before pushing. | Does not guarantee remote CI success. |

### Validation principles

1. Prefer read-only checks before recovery or release operations.
2. Do not automatically rename schema files without checking references.
3. Do not install dependencies during verification unless explicitly authorized.
4. Distinguish skipped checks from passed checks.
5. Review failures before committing.
6. Validate the application runtime separately.
7. Keep test credentials separate from production credentials.
8. Record actual test output when marking files as validated.

—

## 7. Package and Dependency Requirements

The following files should be verified if MedOrbits uses npm.

| Path | Requirement |
|—|—|
| `package.json` | Valid package metadata, scripts, and dependencies. |
| `package-lock.json` | Consistent dependency lockfile. |
| `node_modules/` | Local generated dependencies; normally excluded from Git. |
| `.gitignore` | Excludes generated files and private data. |
| `.env.example` | Contains safe placeholders only. |
| `.npmrc` | Contains appropriate npm configuration without exposed credentials. |

### Runtime requirements

- Node.js 22 or newer.
- npm 10.8 or newer.
- Python 3.10 or newer for compatible utility scripts.
- PostgreSQL for the canonical application database.

Before release:

- Compare Node requirements in package metadata and CI.
- Confirm lockfile consistency.
- Review dependency vulnerabilities.
- Avoid automatic dependency upgrades during release verification.
- Never commit production credentials.

—

## 8. GitHub Actions and CI

Potential workflow files include:

```text
.github/
└── workflows/
    ├── ci.yml
    ├── codeql.yml
    ├── dependency-review.yml
    ├── security-audit.yml
    ├── secret-scan.yml
    ├── code-quality.yml
    ├── lint.yml
    ├── test.yml
    ├── deploy-staging.yml
    ├── deploy-production.yml
    └── release.yml
```

These are intended names, not a verified list of existing workflows.

### Workflow review checklist

- [ ] Confirm each workflow exists.
- [ ] Validate YAML syntax.
- [ ] Identify duplicate or overlapping jobs.
- [ ] Verify least-privilege permissions.
- [ ] Review third-party action versions.
- [ ] Ensure pull requests cannot access production secrets improperly.
- [ ] Confirm deployment workflows require the intended approvals.
- [ ] Confirm lockfile generation does not commit or push without authorization.
- [ ] Verify secret scanning and dependency review.
- [ ] Confirm release tags match package metadata.
- [ ] Review scheduled workflows.
- [ ] Check for duplicate deployment pipelines.
- [ ] Confirm workflow failure blocks the intended release process.

### CI principles

- Run tests against supported Node versions.
- Use deterministic dependency installation.
- Avoid exposing secrets in logs.
- Separate staging and production credentials.
- Restrict deployment permissions.
- Require review for sensitive workflow changes.

—

## 9. Deployment and Infrastructure

Intended deployment directory:

```text
deployment/
├── Dockerfile
├── docker-compose.yml
├── health-check.py
├── nginx.conf
├── render.yaml
└── README.md
```

Additional scripts may include:

```text
scripts/
├── pre-deploy.py
├── post-deploy.py
└── rollback-check.py
```

| File | Intended responsibility | Verification |
|—|—|—|
| `deployment/Dockerfile` | Container image definition. | Check runtime, dependencies, and non-root execution. |
| `deployment/docker-compose.yml` | Service orchestration. | Validate volumes, networking, and secrets. |
| `deployment/health-check.py` | Deployment health checks. | Verify endpoints and exit codes. |
| `deployment/nginx.conf` | Reverse-proxy configuration. | Review TLS, headers, and upstream routing. |
| `deployment/render.yaml` | Render service configuration. | Verify actual Render settings and environment requirements. |
| `deployment/README.md` | Deployment instructions. | Confirm commands and architecture. |
| `scripts/pre-deploy.py` | Pre-deployment checks. | Confirm read-only behavior unless explicitly approved. |
| `scripts/post-deploy.py` | Post-deployment verification. | Confirm it does not perform unapproved changes. |
| `scripts/rollback-check.py` | Evaluates rollback readiness. | Confirm it does not initiate rollback automatically. |

### Deployment safeguards

- Never deploy automatically from an unreviewed pull request.
- Keep secrets in deployment environment settings.
- Verify database compatibility before deployment.
- Require approval for production changes.
- Back up data before risky migrations.
- Do not treat a successful container build as proof of application health.
- Keep rollback operations explicit and controlled.

—

## 10. Security and Support Documentation

| Document | Responsibility |
|—|—|
| `SECURITY.md` | Vulnerability reporting and remediation guidance. |
| `SUPPORT.md` | Support categories and privacy precautions. |
| `CONTRIBUTING.md` | Contribution and review policy. |
| `README.md` | Project overview and setup entry point. |
| `SETUP.md` | Development and deployment guide. |
| `.husky/README.md` | Git hook documentation. |
| `.vscode/README.md` | Workspace configuration guidance. |
| `CHANGELOG.md` | Release history. |
| `SCAFFOLD_INVENTORY.md` | Repository scaffold tracking. |

Before publication:

- Verify all links.
- Confirm official contact details.
- Avoid inventing response-time commitments.
- Verify private vulnerability reporting is operational.
- Do not publish internal secrets or personal information.
- Keep draft policies clearly marked as drafts.

—

## 11. Data, Configuration, and Content Files

Potential data and configuration files include:

```text
config/
├── env.schema.json
└── application.json

data/
├── countries.json
├── courses.json
├── colleges.json
├── universities.json
├── scholarships.json
├── hostels.json
├── fees.json
├── admission-process.json
├── entrance-exams.json
├── documents.json
├── career-options.json
├── jobs.json
├── faqs.json
├── news.json
├── notifications.json
├── testimonials.json
└── services.json
```

These are intended examples, not a verified directory listing.

Verification requirements:

- Validate JSON syntax.
- Detect duplicate keys.
- Check schema compatibility.
- Check references between files.
- Validate required fields.
- Check for duplicate records.
- Avoid exposing private student or applicant data.
- Keep environment secrets out of JSON content files.

Do not assume every JSON file is a JSON Schema document.

—

## 12. Known Risks and Follow-Up Items

The following items require explicit verification:

- [ ] Check for misspelled filenames such as `*.shema.json`.
- [ ] Search for references before renaming files.
- [ ] Confirm scripts match the actual project directory structure.
- [ ] Review overlap between VERIFY.sh, TEST.sh, CHECK.sh, and AUDIT.sh.
- [ ] Check whether `vitest.config.js` matches the repository module format.
- [ ] Ensure the test suite does not require production credentials.
- [ ] Verify that generated reports and backups are excluded appropriately.
- [ ] Confirm GitHub Actions workflow names and behavior.
- [ ] Check for duplicate release or deployment workflows.
- [ ] Confirm VERSION, package.json, package-lock.json, and release tags agree.
- [ ] Verify PostgreSQL is consistently used by application configuration and deployment.
- [ ] Check for conflicting MongoDB or MySQL configuration.
- [ ] Review database migrations before execution.
- [ ] Confirm Docker build context contains required source files.
- [ ] Verify health-check endpoints actually exist.
- [ ] Review authentication and authorization middleware.
- [ ] Check payment verification and webhook handling.
- [ ] Verify private document storage and access control.
- [ ] Review all tracked and untracked files before recovery operations.
- [ ] Confirm generation scripts use explicit write authorization.
- [ ] Confirm repair scripts follow the repository execution allowlist.

—

## 13. Release Readiness Checklist

Use this checklist before publishing the intended MedOrbits 3.0.4 release.

### Repository integrity

- [ ] Review `git status`.
- [ ] Resolve merge conflicts manually.
- [ ] Preserve required new and modified files.
- [ ] Create a backup outside the repository before risky changes.
- [ ] Review staged changes.
- [ ] Verify repository branch and commit history.

### Validation

- [ ] Run `bash VERIFY.sh`.
- [ ] Run `bash TEST.sh`.
- [ ] Run `bash SCHEMA-CHECK.sh`.
- [ ] Run configured unit tests.
- [ ] Run configured integration tests.
- [ ] Review dependency audit results.
- [ ] Review secret-scanning results.
- [ ] Verify the application starts.
- [ ] Test critical application routes.
- [ ] Verify authentication and authorization.
- [ ] Verify database connectivity.
- [ ] Verify payment flows in test mode.
- [ ] Verify document access controls.

### Release configuration

- [ ] Confirm version metadata is consistent.
- [ ] Verify CI workflows pass.
- [ ] Confirm staging and production deployment controls.
- [ ] Verify the security reporting channel.
- [ ] Confirm official support and policy links.
- [ ] Review release notes and known limitations.
- [ ] Verify production environment variables.
- [ ] Confirm database backup and recovery readiness.

### Publication

- [ ] Obtain maintainer approval.
- [ ] Commit only reviewed changes.
- [ ] Create the release tag only after validation.
- [ ] Verify the published release.
- [ ] Verify the deployed version.
- [ ] Record deployment and validation results.

A completed checklist is evidence of performed checks only when the results have been recorded. It is not a guarantee that the application is free from defects or vulnerabilities.

—

## 14. Inventory Maintenance

Update this document whenever scaffold files are added, removed, renamed, or materially changed.

For every inventory update:

1. Inspect the actual repository tree.
2. Confirm the file exists.
3. Confirm whether it is tracked in Git.
4. Review its complete contents.
5. Verify dependencies and cross-references.
6. Run appropriate validation.
7. Record actual test results.
8. Document unresolved issues.
9. Update the verification status.
10. Do not claim unperformed checks have passed.

### Current inventory status

| Area | Status |
|—|—|
| Release target | 3.0.4 — verify metadata |
| Repository inspection | Pending |
| File existence verification | Pending |
| File content review | Pending |
| Dependency verification | Pending |
| Automated validation | Pending |
| Application testing | Pending |
| Security review | Pending |
| Deployment verification | Pending |
| Release approval | Pending |

—

**MedOrbits**

Education · Admissions · Careers · Recruitment

*Study · Work · Grow*
