
# MedOrbits Global — Automation Scripts

**Directory:** `.github/scripts/`  
**Project:** MedOrbits Global  
**Purpose:** Repository validation, security auditing, code quality, dependency analysis, and CI automation.

—

## 1. Overview

This directory contains automated scripts used to validate, secure, maintain, and monitor the MedOrbits repository.

The scripts are designed to:

- Validate repository structure and configuration.
- Detect invalid JSON and malformed data files.
- Detect exposed secrets and credentials.
- Validate internal Markdown and HTML links.
- Validate commit messages.
- Generate dependency reports.
- Generate GitHub Actions CI summaries.
- Execute automated regression tests.
- Prevent unsafe repository configurations from reaching production.

**Runtime requirements:**

| Component | Requirement |
|—|—|
| Node.js | >= 20 |
| Python | >= 3.10 |
| Bash | Bash 4+ for shell utilities |
| Git | Required for tracked-file scanning |
| npm | Required for dependency-related checks |

—

## 2. Directory Structure

Expected directory structure:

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
    ├── test-validate-commit-message.sh
    │
    └── tests/
        ├── test-validate-json.py
        ├── test-check-secrets.py
        ├── test-check-links.py
        └── test-ci-summary.js
```

This is the target structure. Add only the test files that actually exist in the repository.

—

## 3. Script Responsibilities

### 3.1 Repository Validation

**File:** `validate-repository.py`

Purpose:

- Validate the expected repository structure.
- Detect missing mandatory directories and files.
- Identify unexpected repository layout changes.
- Check required project configuration files.
- Report repository validation errors.

Execution:

```bash
python .github/scripts/validate-repository.py
```

### 3.2 JSON Validation

**File:** `validate-json.py`

Purpose:

- Validate JSON syntax.
- Detect duplicate object keys.
- Reject invalid JSON constants such as NaN and Infinity.
- Validate UTF-8 encoding.
- Detect UTF-8 BOM.
- Apply file-size limits.
- Support recursive repository scanning.
- Support Git-tracked-only scanning.

Execution:

```bash
python .github/scripts/validate-json.py —recursive
```

Tracked files only:

```bash
python .github/scripts/validate-json.py —recursive —tracked-only
```

Strict mode:

```bash
python .github/scripts/validate-json.py —recursive —strict
```

### 3.3 Environment Example Validation

**File:** `check-env-example.py`

Purpose:

- Validate environment example files.
- Detect missing required configuration keys.
- Identify duplicate environment variables.
- Check placeholder configuration values.
- Help prevent accidental exposure of production credentials.

Execution:

```bash
python .github/scripts/check-env-example.py
```

Never commit actual production secrets in `.env.example`.

### 3.4 Secret Detection

**File:** `check-secrets.py`

Purpose:

- Scan repository files for potential exposed credentials.
- Detect common API keys and access tokens.
- Detect sensitive environment assignments.
- Identify suspicious secret values in configuration files.
- Support tracked-file and complete working-tree scanning.

Execution:

```bash
python .github/scripts/check-secrets.py
```

Scan all eligible working-tree files:

```bash
python .github/scripts/check-secrets.py —all-files
```

Strict mode:

```bash
python .github/scripts/check-secrets.py —strict
```

**Security note:** A working-tree secret scan does not automatically inspect the complete Git history. Use a dedicated history scanner such as Gitleaks for historical credential exposure.

### 3.5 Link Validation

**File:** `check-links.py`

Purpose:

- Validate Markdown links.
- Validate HTML links.
- Detect broken internal references.
- Check local file targets.
- Check document anchors where supported.
- Support tracked-file scanning and strict mode.

Execution:

```bash
python .github/scripts/check-links.py
```

Strict mode:

```bash
python .github/scripts/check-links.py —strict
```

### 3.6 Dependency Report

**File:** `dependency-report.js`

Purpose:

- Inspect package metadata.
- Analyze dependency categories.
- Review package and lockfile consistency.
- Generate dependency reports.
- Identify dependency configuration problems.
- Support machine-readable and human-readable reporting.

Execution:

```bash
node .github/scripts/dependency-report.js
```

The exact supported options depend on the installed script version.

Check available options:

```bash
node .github/scripts/dependency-report.js —help
```

Run the package manager’s security audit separately:

```bash
npm audit
```

### 3.7 CI Summary Generator

**File:** `ci-summary.js`

**Current version:** 3.0.0

Purpose:

- Generate GitHub Actions workflow summaries.
- Report repository and workflow metadata.
- Display Node.js and Python versions.
- Collect validation results.
- Distinguish required and optional checks.
- Export CI metrics through `GITHUB_OUTPUT`.
- Fail when required checks do not report success.

Execution:

```bash
node .github/scripts/ci-summary.js
```

Required environment variables:

```text
REPOSITORY_RESULT
NODE_RESULT
PYTHON_RESULT
SECURITY_RESULT
```

Optional environment variables:

```text
API_RESULT
JSON_RESULT
CONFIG_RESULT
DEPENDENCY_RESULT
CODE_QUALITY_RESULT
```

Supported result values:

```text
success
failure
cancelled
skipped
neutral
timed_out
action_required
```

Missing results are reported as `not_reported`.

Output variables include:

```text
ci_status
ci_total
ci_passed
ci_failed
ci_skipped
ci_cancelled
ci_neutral
ci_not_reported
ci_invalid
ci_required_total
ci_optional_total
ci_required_failed
ci_optional_failed
```

### 3.8 Commit Message Validation

**File:** `validate-commit-message.sh`

Purpose:

- Validate Conventional Commit message format.
- Validate commit type.
- Validate optional scope.
- Validate subject length.
- Validate breaking-change markers.
- Reject malformed or unsafe commit message input.

Execution:

```bash
bash .github/scripts/validate-commit-message.sh
```

When using a commit message file:

```bash
bash .github/scripts/validate-commit-message.sh .git/COMMIT_EDITMSG
```

Example accepted messages:

```text
feat(auth): add secure registration
fix(api): correct token validation
docs(readme): update installation guide
test(ci): add validation tests
refactor(database): improve connection handling
chore(deps): update dependencies
```

### 3.9 Commit Validator Tests

**File:** `test-validate-commit-message.sh`

Purpose:

- Test valid commit messages.
- Test invalid commit messages.
- Test malformed headers.
- Test oversized messages.
- Test unsafe input files.
- Test configuration behaviour.
- Check that validation does not modify source input.

Execution:

```bash
bash .github/scripts/test-validate-commit-message.sh
```

—

## 4. Recommended Validation Sequence

Run the validation scripts in this order:

```bash
set -e

echo “1. Repository validation”
python .github/scripts/validate-repository.py

echo “2. JSON validation”
python .github/scripts/validate-json.py —recursive

echo “3. Environment configuration validation”
python .github/scripts/check-env-example.py

echo “4. Secret detection”
python .github/scripts/check-secrets.py

echo “5. Link validation”
python .github/scripts/check-links.py

echo “6. Commit message validator tests”
bash .github/scripts/test-validate-commit-message.sh

echo “7. Dependency report”
node .github/scripts/dependency-report.js

echo “8. CI summary generator syntax validation”
node —check .github/scripts/ci-summary.js

echo “All configured script checks completed.”
```

This sequence assumes each script and its referenced dependencies exist. Configure optional script arguments according to the installed version.

—

## 5. GitHub Actions Integration

The automation scripts should be executed through GitHub Actions rather than relying only on manual execution.

Example workflow steps:

```yaml
- name: Validate Repository
  run: python .github/scripts/validate-repository.py

- name: Validate JSON
  run: python .github/scripts/validate-json.py —recursive

- name: Validate Environment Example
  run: python .github/scripts/check-env-example.py

- name: Scan for Secrets
  run: python .github/scripts/check-secrets.py

- name: Validate Links
  run: python .github/scripts/check-links.py

- name: Test Commit Validator
  run: bash .github/scripts/test-validate-commit-message.sh

- name: Generate Dependency Report
  run: node .github/scripts/dependency-report.js

- name: Generate CI Summary
  if: always()
  run: node .github/scripts/ci-summary.js
```

For a summary job that consumes other jobs’ results, configure the appropriate `needs` dependencies and pass their result values as environment variables.

Example:

```yaml
env:
  REPOSITORY_RESULT: ${{ needs.repository-validation.result }}
  NODE_RESULT: ${{ needs.node-validation.result }}
  PYTHON_RESULT: ${{ needs.python-validation.result }}
  SECURITY_RESULT: ${{ needs.security-audit.result }}
```

The job IDs above are illustrative. They must match the actual workflow job IDs.

—

## 6. Exit Code Policy

Use consistent exit-code handling across automation scripts.

| Exit code | Meaning |
|—|—|
| `0` | Validation successful |
| `1` | Validation failed |
| `2` | Invalid arguments, configuration, or execution error |

Individual scripts may define additional behaviour. Consult each script’s CLI help and implementation before relying on a specific exit code.

GitHub Actions should treat non-zero exit codes from mandatory checks as failures.

—

## 7. Security Requirements

All scripts must follow these rules:

1. Never hardcode production credentials.
2. Never print secret values in CI logs.
3. Never commit `.env` files containing real credentials.
4. Use GitHub Actions Secrets for deployment credentials.
5. Validate file paths before writing reports.
6. Reject unsafe symbolic-link targets where appropriate.
7. Apply file-size limits to repository scanning.
8. Avoid executing untrusted repository content.
9. Keep dependencies updated.
10. Review security audit results before production deployment.

Recommended repository exclusions:

```gitignore
.env
.env.*
!.env.example

node_modules/
__pycache__/
.pytest_cache/

coverage/
dist/
build/

*.log
*.tmp

secrets/
private/
```

Ensure the ignore rules match the actual application and deployment requirements.

—

## 8. Maintenance Policy

When adding or modifying an automation script:

1. Use a descriptive filename.
2. Include a version number in the script header.
3. Document the runtime requirements.
4. Validate all command-line arguments.
5. Handle missing files and permissions.
6. Avoid unsafe path handling.
7. Add regression tests.
8. Update this README.
9. Run the script locally.
10. Verify the GitHub Actions workflow.

Do not silently change exit-code semantics or required-check definitions.

—

## 9. Local Development Setup

Check installed runtimes:

```bash
node —version
npm —version
python —version
git —version
bash —version
```

Install project dependencies from the repository root:

```bash
npm ci
```

Run the validation suite:

```bash
bash .github/scripts/test-validate-commit-message.sh
python .github/scripts/validate-json.py —recursive
python .github/scripts/check-secrets.py
python .github/scripts/check-links.py
node —check .github/scripts/ci-summary.js
```

Run additional scripts when their configuration and dependencies are available.

—

## 10. Contribution Guidelines

Contributions to `.github/scripts/` must:

- Preserve existing CLI compatibility unless a change is intentional.
- Include meaningful error messages.
- Avoid exposing credentials or sensitive environment data.
- Use deterministic validation where possible.
- Include tests for new functionality.
- Avoid introducing unnecessary external dependencies.
- Maintain Node.js and Python runtime compatibility.
- Update documentation whenever behaviour changes.

—

## 11. Production Readiness Checklist

Before merging changes:

- [ ] Repository structure validation passes.
- [ ] JSON validation passes.
- [ ] Environment example validation passes.
- [ ] Secret scanning passes.
- [ ] Link validation passes.
- [ ] Commit validator tests pass.
- [ ] Node.js scripts pass syntax validation.
- [ ] Dependency report generates successfully.
- [ ] Required CI results are correctly mapped.
- [ ] GitHub Actions summary is generated.
- [ ] No production secrets are committed.
- [ ] All required checks pass.

—

## 12. Ownership

**Project:** MedOrbits Global  
**Directory:** `.github/scripts/`  
**Purpose:** Automated repository governance and CI validation.

These scripts form part of the repository’s quality-control and security workflow. Changes should be reviewed and tested before being merged into protected branches.

—

*Maintained as part of the MedOrbits Global repository automation system.*
```

**Important:** The README describes the intended script ecosystem. Keep its directory tree and test filenames synchronized with the files actually present in your repository; documentation alone does not create those scripts.