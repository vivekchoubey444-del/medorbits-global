
# MedOrbits - GitHub Automation Scripts

**Directory:** `.github/scripts/`  
**Project:** MedOrbits  
**Purpose:** Repository validation, dependency analysis, security checks, documentation validation, and CI automation.

—

## 1. Overview

The `.github/scripts/` directory contains automation utilities used to maintain the quality, consistency, security, and reliability of the MedOrbits repository.

These scripts are designed to support:

- Repository structure validation
- Dependency inventory and lockfile consistency
- JSON configuration validation
- Environment configuration checks
- Secret and credential detection
- Markdown and HTML link validation
- Conventional Commit message enforcement
- Commit validator testing
- Continuous Integration reporting

Scripts should be safe to execute locally and from GitHub Actions wherever their requirements permit.

## 2. Directory Structure

```text
.github/
└── scripts/
    ├── README.md
    │
    ├── validate-repository.py
    ├── validate-json.py
    ├── check-env-example.py
    ├── check-secrets.py
    ├── check-links.py
    │
    ├── dependency-report.js
    ├── ci-summary.js
    │
    ├── validate-commit-message.sh
    └── test-validate-commit-message.sh
```

This is the documented script inventory, not a guarantee that every file is already present in the repository.

## 3. Script Reference

### 3.1 Repository Validation

**File:** `validate-repository.py`

Purpose:
- Verify required repository files and directories.
- Validate package metadata.
- Check package-lock consistency.
- Inspect JSON configuration files.
- Validate Python script syntax.
- Identify missing repository components.
- Generate CI-friendly validation results.

Example:

```bash
python .github/scripts/validate-repository.py
```

Strict validation:

```bash
python .github/scripts/validate-repository.py —strict
```

GitHub profile:

```bash
python .github/scripts/validate-repository.py —profile github
```

### 3.2 JSON Validation

**File:** `validate-json.py`

Purpose:
- Validate JSON syntax.
- Detect duplicate JSON keys.
- Reject invalid JSON constants.
- Detect empty files and UTF-8 BOMs.
- Validate JSON files recursively.
- Identify inaccessible or unsafe file paths.
- Report validation errors for CI.

Example:

```bash
python .github/scripts/validate-json.py
```

Strict validation:

```bash
python .github/scripts/validate-json.py —strict
```

Validate a specific directory:

```bash
python .github/scripts/validate-json.py —directory data
```

### 3.3 Environment Configuration Validation

**File:** `check-env-example.py`

Purpose:
- Validate `.env.example`.
- Detect duplicate environment variable names.
- Identify potentially sensitive variable names.
- Check placeholder values.
- Validate environment variable syntax.
- Identify missing required variables.

Example:

```bash
python .github/scripts/check-env-example.py
```

Strict validation:

```bash
python .github/scripts/check-env-example.py —strict
```

Use custom required variables:

```bash
python .github/scripts/check-env-example.py \
  —require DATABASE_URL \
  —require SESSION_SECRET \
  —require NODE_ENV
```

The required variable list must reflect the actual application configuration.

### 3.4 Secret Detection

**File:** `check-secrets.py`

Purpose:
- Search for potentially exposed credentials.
- Detect common API token patterns.
- Identify private key material.
- Check for committed environment files.
- Detect potentially exposed database credentials.
- Avoid printing detected secret values.
- Support Git-tracked and working-tree scans.

Default scan:

```bash
python .github/scripts/check-secrets.py
```

Scan working-tree files:

```bash
python .github/scripts/check-secrets.py —all-files
```

Strict scan:

```bash
python .github/scripts/check-secrets.py —strict
```

Security note:

This is a pattern-based scanner. It does not replace GitHub Secret Scanning, push protection, or dedicated tools such as Gitleaks. It should not be treated as proof that a repository contains no secrets.

### 3.5 Link Validation

**File:** `check-links.py`

Purpose:
- Check Markdown and MDX links.
- Inspect supported HTML link attributes.
- Detect missing local files.
- Validate local anchor references.
- Identify malformed external URL syntax.
- Check relative and repository-root paths.
- Report incomplete scans.

Default scan:

```bash
python .github/scripts/check-links.py
```

Scan the working tree:

```bash
python .github/scripts/check-links.py —all-files
```

Strict scan:

```bash
python .github/scripts/check-links.py —strict
```

This script performs local link and URL syntax checks. It does not guarantee that external websites are reachable.

### 3.6 Dependency Report Generator

**File:** `dependency-report.js`

Purpose:
- List production dependencies.
- List development dependencies.
- Report optional and peer dependencies.
- Report bundled dependencies.
- Summarize dependency counts.
- Inspect package metadata.
- Check npm lockfile consistency.
- Generate JSON and Markdown reports.

Human-readable summary:

```bash
node .github/scripts/dependency-report.js
```

JSON report:

```bash
node .github/scripts/dependency-report.js —json
```

Markdown report:

```bash
node .github/scripts/dependency-report.js —markdown
```

Save JSON:

```bash
node .github/scripts/dependency-report.js \
  —json \
  —output reports/dependencies.json
```

Save Markdown:

```bash
node .github/scripts/dependency-report.js \
  —markdown \
  —output reports/dependencies.md
```

Strict validation:

```bash
node .github/scripts/dependency-report.js —strict
```

The report describes declared dependencies and lockfile consistency. It is not a vulnerability audit.

### 3.7 CI Summary Generator

**File:** `ci-summary.js`

Purpose:
- Aggregate CI job results.
- Normalize job status values.
- Generate Markdown summaries.
- Generate JSON summaries.
- Write to the GitHub Actions Step Summary.
- Support CI metadata and output paths.

Check available options:

```bash
node .github/scripts/ci-summary.js —help
```

Example usage should be aligned with the actual workflow job IDs and output configuration.

### 3.8 Commit Message Validation

**File:** `validate-commit-message.sh`

Purpose:
- Enforce Conventional Commit formatting.
- Validate commit types and optional scopes.
- Check subject and header lengths.
- Detect malformed commit messages.
- Reject unsuitable generic subjects.
- Support configurable length limits.

Example:

```bash
bash .github/scripts/validate-commit-message.sh .git/COMMIT_EDITMSG
```

Example valid messages:

```text
feat: add college search functionality
fix(api): correct application validation
docs: update admission guidelines
refactor(database): improve query handling
test: add authentication tests
security: strengthen session validation
```

Example invalid messages:

```text
update code
fixed issue
FEAT: add login
feat:
```

### 3.9 Commit Validator Test Suite

**File:** `test-validate-commit-message.sh`

Purpose:
- Test valid commit messages.
- Test invalid commit messages.
- Test breaking-change syntax.
- Test subject length limits.
- Test configurable validation settings.
- Test command-line error handling.
- Verify that input files are not modified.

Run:

```bash
bash .github/scripts/test-validate-commit-message.sh
```

Run this test suite whenever the commit validation script is changed.

—

## 4. Runtime Requirements

| Component | Requirement |
|—|—|
| Node.js | 20 or newer |
| Python | Python 3 |
| Shell | Bash |
| Package manager | npm |
| Repository | Git working tree |

Check installed versions:

```bash
node —version
npm —version
python —version
bash —version
git —version
```

Use the Node.js version declared in `package.json` and the CI workflow as the source of truth if the project requirements change.

## 5. Recommended Local Validation

Run the following checks before creating a pull request:

```bash
# 1. Validate repository structure
python .github/scripts/validate-repository.py

# 2. Validate JSON files
python .github/scripts/validate-json.py

# 3. Validate environment example
python .github/scripts/check-env-example.py

# 4. Scan for potential secrets
python .github/scripts/check-secrets.py

# 5. Check documentation links
python .github/scripts/check-links.py

# 6. Generate dependency report
node .github/scripts/dependency-report.js —markdown

# 7. Validate commit message
bash .github/scripts/validate-commit-message.sh .git/COMMIT_EDITMSG

# 8. Test commit validator
bash .github/scripts/test-validate-commit-message.sh
```

Run the CI summary generator from the workflow that supplies its expected job results and metadata.

## 6. Recommended CI Integration

A GitHub Actions workflow can run these scripts as separate validation jobs.

Recommended job categories:

| Job | Validation |
|—|—|
| `repository-validation` | Repository structure |
| `json-validation` | JSON configuration |
| `environment-validation` | Environment examples |
| `secret-scan` | Potential exposed credentials |
| `link-validation` | Markdown and HTML links |
| `dependency-report` | Dependency inventory |
| `commit-validation` | Commit message format |
| `commit-tests` | Commit validator tests |
| `ci-summary` | Aggregate workflow results |

Example workflow structure:

```yaml
name: Repository Validation

on:
  push:
    branches:
      - main
  pull_request:
  workflow_dispatch:

permissions:
  contents: read

jobs:
  repository-validation:
    name: Repository Validation
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Set up Python
        uses: actions/setup-python@v5
        with:
          python-version: “3.x”

      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: “20”
          cache: npm

      - name: Install dependencies
        run: npm ci

      - name: Validate repository
        run: python .github/scripts/validate-repository.py

      - name: Validate JSON
        run: python .github/scripts/validate-json.py

      - name: Validate environment example
        run: python .github/scripts/check-env-example.py

      - name: Check links
        run: python .github/scripts/check-links.py

      - name: Generate dependency report
        run: node .github/scripts/dependency-report.js —markdown —output reports/dependencies.md

      - name: Scan for potential secrets
        run: python .github/scripts/check-secrets.py —strict

      - name: Test commit validator
        run: bash .github/scripts/test-validate-commit-message.sh

      - name: Upload dependency report
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: dependency-report
          path: reports/dependencies.md
          if-no-files-found: ignore
```

**Integration notes:**
- The workflow above is an example and should be reconciled with the actual repository workflows.
- Pin third-party GitHub Actions to reviewed full commit SHAs for stronger supply-chain security.
- Add a separate commit-message workflow or local Git hook if commit validation must run on every pull request.
- A pull request workflow must not expose secrets to untrusted fork code.
- Configure branch protection or repository rulesets to require the intended CI checks.

## 7. Exit Code Convention

Scripts should use predictable exit codes so GitHub Actions can interpret their results.

| Exit code | Meaning |
|—:|—|
| `0` | Successful execution |
| `1` | Validation failure or detected issue |
| `2` | Execution, configuration, or incomplete strict scan error |

Individual scripts may have more specific behavior. Refer to each script’s header and `—help` output.

## 8. Security Guidelines

All scripts in this directory should follow these practices:

1. Never print actual secret values.
2. Never hardcode API keys, passwords, tokens, or private keys.
3. Do not execute untrusted repository content.
4. Validate paths before reading or writing files.
5. Avoid following unexpected symbolic links.
6. Keep generated reports free of credentials and personal data.
7. Use read-only GitHub Actions permissions wherever possible.
8. Do not expose deployment secrets to pull requests from forks.
9. Review third-party dependencies and GitHub Actions.
10. Keep security scanning separate from ordinary documentation checks.

If a real credential is exposed, revoke or rotate it immediately. Removing it from the latest commit alone does not remove it from Git history.

## 9. Reporting and Generated Files

Generated reports should be stored in a dedicated directory when required:

```text
reports/
├── dependencies.json
├── dependencies.md
└── ci-summary.md
```

Do not commit generated reports automatically unless the project explicitly requires version-controlled reports.

Recommended `.gitignore` entries:

```gitignore
# Generated reports
dependency-report.json
dependency-report.md
reports/

# Temporary report files
*.tmp
```

Only add these entries after confirming that the corresponding files are not intended to be tracked.

## 10. Maintenance Policy

When updating a script:

- Preserve existing CLI behavior unless a breaking change is intentional.
- Update the version in the script header.
- Update this README if commands or functionality change.
- Add or update tests where applicable.
- Verify syntax before merging.
- Review path handling and file permissions.
- Avoid logging sensitive values.
- Keep the script compatible with the supported runtime.
- Review the GitHub Actions workflow that invokes it.

## 11. Troubleshooting

### Node.js version error

Check:

```bash
node —version
```

Install or select the version supported by the project.

### Missing package-lock.json

Run:

```bash
npm install
```

Review the resulting changes and commit the lockfile if it belongs in the repository.

### Permission denied

Run shell scripts through Bash:

```bash
bash .github/scripts/validate-commit-message.sh
```

If direct execution is intended, ensure the executable bit is set:

```bash
chmod +x .github/scripts/*.sh
```

### JSON validation failure

Use a JSON-aware editor and inspect the reported file and line.

### Secret scan finding

Verify whether the finding is a real credential. Revoke exposed credentials and replace them with secure environment or deployment configuration.

### Link validation failure

Check relative paths, filename casing, URL encoding, and anchor spelling.

### Dependency lockfile mismatch

Regenerate the lockfile using the project’s intended npm version and review the resulting changes:

```bash
npm install
```

Do not blindly overwrite a lockfile in a production project without reviewing the dependency changes.

## 12. Contribution

Contributions to these scripts should follow:

- `.github/CONTRIBUTING.md`
- `.github/CODEOWNERS`
- `.github/PULL_REQUEST_TEMPLATE.md`

Every change should include a clear purpose, appropriate validation, and documentation updates when required.

## 13. Important Limitations

These utilities provide repository-level validation and automation. They do not independently guarantee:

- Absence of all security vulnerabilities.
- Complete detection of every exposed secret.
- Availability of every external website.
- Correctness of all third-party packages.
- Production readiness of application configuration.
- Compliance with every applicable legal or regulatory requirement.

Use dedicated security tools, official documentation, human review, and production monitoring alongside these scripts.

—

**Maintained by:** MedOrbits  
**Directory:** `.github/scripts/`  
**Documentation version:** 3.0.0
