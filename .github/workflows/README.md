
# MedOrbits — GitHub Actions Workflows

**Repository:** MedOrbits  
**Directory:** `.github/workflows/`  
**Documentation Version:** 1.0.0  
**Status:** Active  
**Platform:** GitHub Actions  
**Runtime:** Node.js 22  

—

## 1. Overview

This directory contains the automated CI/CD, validation, security, release-management, and repository-maintenance workflows for MedOrbits.

The workflows are designed to provide:

- Continuous integration and validation.
- JavaScript and Python quality checks.
- JSON and configuration validation.
- Dependency and vulnerability monitoring.
- Code security analysis.
- Documentation validation.
- Release readiness verification.
- Official release candidate synchronization.
- Controlled deployment automation.
- Repository labeling and maintenance.
- Package publication safeguards.

The workflow architecture follows the principle of least privilege.

Each workflow receives only the GitHub permissions required to perform its assigned task.

—

## 2. Directory Structure

```text
.github/
│
├── workflows/
│   ├── README.md
│   │
│   ├── ci.yml
│   ├── codeql.yml
│   ├── validate-json.yml
│   ├── validate-config.yml
│   ├── validate-documents.yml
│   │
│   ├── dependency-review.yml
│   ├── generate-lockfile.yml
│   │
│   ├── release.yml
│   ├── publish-package.yml
│   ├── deploy.yml
│   ├── sync-official-releases.yml
│   │
│   └── labeler.yml
│
└── labeler.yml
```

This is the intended workflow inventory. Remove or rename entries if the corresponding workflow has not been created.

—

## 3. Workflow Registry

| Workflow | Primary responsibility |
|—|—|
| `ci.yml` | Continuous integration |
| `codeql.yml` | Static security analysis |
| `validate-json.yml` | JSON syntax and structure |
| `validate-config.yml` | Application configuration validation |
| `validate-documents.yml` | Documentation quality |
| `dependency-review.yml` | Dependency risk review |
| `generate-lockfile.yml` | Dependency lockfile maintenance |
| `release.yml` | Release readiness validation |
| `publish-package.yml` | npm package publishing |
| `deploy.yml` | Deployment automation |
| `sync-official-releases.yml` | Official release candidate synchronization |
| `labeler.yml` | Automatic pull request labeling |

—

## 4. Continuous Integration

### File

`ci.yml`

### Purpose

Performs automated checks against the MedOrbits repository.

### Responsibilities

- Repository structure validation.
- Node.js compatibility checks.
- JavaScript syntax validation.
- Python syntax validation.
- Configuration auditing.
- Security checks.
- Test execution.
- CI result reporting.

### Recommended triggers

- Push to `main`.
- Push to `develop`.
- Pull requests.
- Manual execution.
- Scheduled maintenance checks.

### Expected outcome

A successful CI run indicates that the configured validation stages have passed.

—

## 5. Code Security Analysis

### File

`codeql.yml`

### Purpose

Runs GitHub CodeQL security analysis.

### Languages

- JavaScript.
- TypeScript.
- Python.

### Responsibilities

- Static application security testing.
- Vulnerability pattern detection.
- Security query execution.
- Code scanning result publication.

### Permissions

The workflow requires appropriate permissions for:

- Repository contents.
- Actions metadata.
- Security event publication.

### Security recommendation

Keep CodeQL analysis enabled on the primary development branches.

Avoid running duplicate CodeQL configurations if GitHub’s default CodeQL setup already manages the same languages.

—

## 6. JSON Validation

### File

`validate-json.yml`

### Purpose

Validates JSON files throughout the repository.

### Responsibilities

- JSON parsing.
- UTF-8 validation.
- BOM detection.
- Configuration JSON checks.
- Package manifest validation.
- JSON inventory and reporting.

### Important files

```text
config/
├── development.json
├── production.json
├── test.json
├── staging.json
├── env.schema.json
└── env.schema.js
```

The actual configuration inventory may differ.

### Validation standard

JSON files should:

- Use valid JSON syntax.
- Avoid trailing commas.
- Use double-quoted property names.
- Avoid comments.
- Use UTF-8 encoding.
- Contain no embedded credentials or secrets.

—

## 7. Configuration Validation

### File

`validate-config.yml`

### Purpose

Checks the integrity and security of MedOrbits application configuration.

### Responsibilities

- Required configuration file checks.
- Environment structure validation.
- Production configuration security checks.
- Environment schema validation.
- Environment variable auditing.
- Secret hygiene checks.

### Environments

| Environment | Purpose |
|—|—|
| Development | Local development |
| Test | Automated testing |
| Staging | Pre-production verification |
| Production | Live application |

### Production security expectations

The production configuration should explicitly address:

- Server binding.
- Reverse proxy trust.
- CORS restrictions.
- Session security.
- Database connection limits.
- Secure cookie configuration.
- Production logging.
- External service configuration.

### Important

Never commit actual API keys, passwords, private keys, database credentials, or session secrets.

Use GitHub Secrets or the deployment platform’s environment-variable management.

—

## 8. Documentation Validation

### File

`validate-documents.yml`

### Purpose

Maintains documentation quality and consistency.

### Responsibilities

- Markdown validation.
- Internal documentation link checking.
- UTF-8 validation.
- Empty document detection.
- Trailing whitespace checks.
- Documentation inventory generation.

### Recommended documentation files

```text
README.md
LICENSE
NOTICE
CHANGELOG.md
CONTRIBUTING.md
SECURITY.md
CODE_OF_CONDUCT.md
```

Ensure the required-document list in the workflow matches the files actually maintained by the repository.

—

## 9. Dependency Review

### File

`dependency-review.yml`

### Purpose

Reviews dependency changes introduced through pull requests.

### Responsibilities

- Vulnerability detection.
- Dependency risk evaluation.
- License policy checks.
- Pull request dependency summaries.

### Recommended policy

Review high and critical vulnerabilities before merging.

Do not automatically approve dependency changes solely because the workflow passes.

—

## 10. Lockfile Generation

### File

`generate-lockfile.yml`

### Purpose

Maintains npm dependency lockfiles.

### Responsibilities

- Package manifest discovery.
- Lockfile generation.
- Lockfile validation.
- Dependency tree verification.
- Automated pull request creation.

### Expected files

```text
package.json
package-lock.json
```

Additional lockfiles may exist for independently managed packages.

### Important

Lockfile updates can change transitive dependency versions.

Review generated pull requests before merging.

If the repository uses npm workspaces, maintain the workspace lockfile at the appropriate root rather than generating unnecessary independent lockfiles.

—

## 11. Release Validation

### File

`release.yml`

### Purpose

Validates whether the repository is ready for a release.

### Responsibilities

- Package metadata validation.
- Semantic version validation.
- Package lockfile validation.
- Release script inventory.
- JavaScript syntax validation.
- Git tag and package version comparison.

### Release version convention

Use semantic versioning:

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

Git release tags should follow:

```text
v1.0.0
v1.1.0
v2.0.0
```

### Important

This workflow performs validation only.

It does not:

- Publish npm packages.
- Create GitHub releases.
- Deploy the application.
- Modify production data.

—

## 12. npm Package Publishing

### File

`publish-package.yml`

### Purpose

Controls npm package publication.

### Responsibilities

- Package metadata verification.
- Version and release tag validation.
- Dependency installation.
- Test execution.
- Package archive verification.
- npm publication.
- Provenance generation where configured.

### Security requirements

Use npm Trusted Publishing with GitHub Actions OIDC where supported.

Configure the trusted publisher in npm with the correct:

- GitHub organization or account.
- Repository.
- Workflow filename.
- GitHub environment, if used.

### Publication restrictions

Before enabling publication, verify:

1. The intended package is public.
2. Its name and version are correct.
3. The license is appropriate.
4. The package does not contain secrets.
5. The release tag matches the package version.
6. Tests and package validation pass.

**Warning:** A nested package with `”private”: true` must not be treated as publishable without an intentional package configuration change.

—

## 13. Deployment Automation

### File

`deploy.yml`

### Purpose

Automates deployment requests to configured environments.

### Supported environments

- Staging.
- Production.

### Deployment provider

Render, when configured with the appropriate deployment hooks.

### Required secrets

```text
RENDER_DEPLOY_HOOK
RENDER_STAGING_DEPLOY_HOOK
```

Store these in the appropriate GitHub environment or repository secrets.

Never place deployment hooks directly in workflow YAML.

### Deployment safety

- Validate source changes before deployment.
- Use separate staging and production environments.
- Restrict production deployment permissions.
- Configure environment approval rules where appropriate.
- Verify application health after deployment.

A successful deployment-hook request does not by itself prove that the application is healthy.

—

## 14. Official Release Candidate Synchronization

### File

`sync-official-releases.yml`

### Purpose

Discovers and synchronizes validated official release candidate information into MedOrbits news data.

### Schedule

```text
17 */6 * * *
```

Runs every six hours at minute 17.

### Source and destination

```text
Source:
  Verified official release sources

Destination:
  assets/data/news.json
```

### Required npm script

```json
{
  “scripts”: {
    “releases:sync”: “node scripts/sync-official-releases.js”
  }
}
```

Adjust the script path to match the actual repository.

### Processing stages

1. Checkout `main`.
2. Record source commit.
3. Verify required files.
4. Install locked dependencies.
5. Discover release candidates.
6. Validate generated JSON.
7. Check modified file scope.
8. Upload validated artifact.
9. Verify source commit again.
10. Verify artifact checksum.
11. Commit and push approved changes.

### Security requirements

The synchronization script must:

- Use verified official sources.
- Validate source identity.
- Reject malformed release records.
- Validate external URLs.
- Avoid duplicate release entries.
- Preserve manually curated content.
- Avoid executing downloaded release content.

The workflow must never force-push to `main`.

—

## 15. Automatic Pull Request Labeling

### File

`labeler.yml`

### Configuration

```text
.github/labeler.yml
```

### Purpose

Automatically assigns labels to pull requests based on changed files.

### Suggested label categories

- frontend
- backend
- api
- database
- configuration
- security
- tests
- documentation
- infrastructure
- dependencies
- release
- assets

Ensure these labels exist in the GitHub repository.

—

## 16. Workflow Permission Policy

Use the minimum permissions required.

| Permission | Typical use |
|—|—|
| `contents: read` | Repository checkout and inspection |
| `contents: write` | Controlled repository updates |
| `pull-requests: write` | Pull request labeling or comments |
| `security-events: write` | Code scanning result publication |
| `actions: read` | Workflow metadata access |
| `id-token: write` | OIDC-based publishing |

Do not grant write permissions globally unless necessary.

Prefer job-level permissions.

—

## 17. GitHub Secrets and Environment Variables

Sensitive configuration must not be committed.

Examples:

```text
DATABASE_URL
SESSION_SECRET
JWT_SECRET
JWT_REFRESH_SECRET
AI_API_KEY
PAYMENT_SECRET_KEY
PAYMENT_WEBHOOK_SECRET
RENDER_DEPLOY_HOOK
RENDER_STAGING_DEPLOY_HOOK
```

The names above are examples of possible environment variables. Only configure those actually used by the application.

### Recommended storage

| Secret type | Storage |
|—|—|
| Production database credentials | Render environment |
| Application session secrets | Render environment |
| AI provider keys | Render environment |
| Deployment hooks | GitHub Secrets or Environments |
| npm publication credentials | Trusted Publishing / OIDC |

Never print secret values in workflow logs.

—

## 18. Branch Strategy

Recommended repository branches:

```text
main
develop
feature/*
fix/*
hotfix/*
release/*
```

### Branch responsibilities

| Branch | Purpose |
|—|—|
| `main` | Production-ready code |
| `develop` | Integration and development |
| `feature/*` | New functionality |
| `fix/*` | Bug fixes |
| `hotfix/*` | Urgent production fixes |
| `release/*` | Release preparation |

### Recommended protection

Protect `main` with:

- Required pull requests.
- Required CI checks.
- Required code review.
- No force pushes.
- No branch deletion.
- Restricted administrative bypass.

If a workflow commits directly to `main`, ensure branch protection explicitly permits that operation or convert the workflow to create a pull request.

—

## 19. Workflow Execution

### Manual execution

1. Open the MedOrbits GitHub repository.
2. Select **Actions**.
3. Select the required workflow.
4. Click **Run workflow**.
5. Select the appropriate branch.
6. Confirm the execution.

### Monitoring

Check:

- Workflow status.
- Individual job results.
- Failed steps.
- Artifact uploads.
- Deployment summaries.
- Security alerts.

Use GitHub Actions logs to diagnose failures.

—

## 20. Workflow Maintenance Standards

All workflows should follow these standards:

### YAML

- Use valid YAML syntax.
- Use consistent indentation.
- Quote ambiguous strings.
- Use explicit permissions.
- Define reasonable timeouts.
- Use concurrency controls where appropriate.

### Security

- Avoid exposing credentials.
- Avoid unnecessary write permissions.
- Do not execute untrusted pull request code in privileged workflows.
- Prefer immutable action references where supply-chain assurance requires them.
- Review third-party actions before adoption.

### Reliability

- Fail on missing required files.
- Validate generated artifacts.
- Avoid force pushes.
- Keep jobs independent where practical.
- Report failures clearly.
- Avoid silently skipping critical checks.

### Maintenance

- Review workflow dependencies periodically.
- Update action versions deliberately.
- Remove obsolete workflows.
- Keep documentation synchronized with actual workflow behavior.
- Test manual execution after significant changes.

—

## 21. Troubleshooting

| Problem | Recommended action |
|—|—|
| Workflow does not trigger | Check branch and path filters |
| Permission denied | Review workflow and job permissions |
| npm ci fails | Check package-lock consistency |
| JSON validation fails | Inspect malformed JSON |
| CodeQL fails | Check Code Security configuration |
| Deployment fails | Verify Render deployment configuration |
| npm publish fails | Verify npm Trusted Publishing |
| Push rejected | Review branch protection |
| Artifact not found | Check upload and download artifact names |
| Workflow skipped | Inspect job-level `if` conditions |

—

## 22. Important Operational Rules

1. CI validation must pass before production deployment.
2. Release validation must not publish packages.
3. Package publishing must require explicit release authorization.
4. Production deployment must use protected credentials.
5. Release synchronization must only consume verified sources.
6. No workflow may commit secrets or credentials.
7. Automated changes must be restricted to approved paths.
8. No automated workflow should force-push to protected branches.
9. Production deployment success must be verified independently.
10. Documentation must reflect the actual workflow implementation.

—

## 23. Workflow Inventory Maintenance

Whenever a workflow is added, modified, renamed, or removed:

1. Update this README.
2. Update the workflow registry.
3. Verify the trigger conditions.
4. Verify permissions.
5. Verify required secrets.
6. Run the workflow manually where appropriate.
7. Review the resulting logs.
8. Confirm that no obsolete workflow remains active.

—

## 24. Final Policy

The MedOrbits GitHub Actions infrastructure is intended to provide a secure, traceable, and maintainable automation environment.

All automation must prioritize:

- Security.
- Reliability.
- Reproducibility.
- Least privilege.
- Controlled releases.
- Protected production environments.
- Transparent execution results.

**End of Document — MedOrbits GitHub Actions**
