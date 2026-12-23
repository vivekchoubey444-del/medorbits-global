# MedOrbits Global | Custom Actions Security Queries

**Version:** 3.0.0  
**Language:** GitHub Actions Workflows  
**Engine:** GitHub CodeQL  
**Pack:** `medorbits/custom-actions-security`  
**Classification:** Internal Security  
**Owner:** MedOrbits Global Security Engineering  
**Status:** MAINTAINED  
**Policy:** MO-CODEQL-ACTIONS-001

—

## 01. Purpose

The MedOrbits Custom Actions Security Query Pack provides static security analysis for GitHub Actions workflows and action metadata.

Its objective is to identify insecure workflow configurations, potentially exploitable expression and shell injection, credential exposure, dependency integrity weaknesses, excessive GitHub token permissions, and unsafe pull-request execution.

The pack complements GitHub’s built-in CodeQL security queries and repository-level security controls.

### Analysis architecture

GitHub Actions is a supported CodeQL analysis language.

CodeQL provides a dedicated Actions extractor and library for analyzing workflow YAML and action metadata.

This pack uses the Actions-specific CodeQL libraries rather than treating workflow YAML as JavaScript source code.

JavaScript and TypeScript implementations of custom actions require a separate JavaScript CodeQL analysis pack.

### Security coverage

- Excessive workflow permissions.
- Untrusted GitHub Actions expression injection.
- Unsafe shell command interpolation.
- Hardcoded credentials, passwords, and access tokens.
- Unpinned third-party GitHub Actions.
- Insecure pull-request workflow configurations.
- Privileged execution involving untrusted fork-controlled content.
- Inadequate deployment and repository permissions.
- Unsafe workflow trigger configurations.
- Insecure action reference handling.
- Potentially unsafe use of secrets and workflow contexts.

—

## 02. Directory Structure

Expected structure:

```text
.github/
└── codeql/
    └── queries/
        └── customs/
            └── actions/
                ├── qlpack.yml
                ├── codeql-pack.lock.yml
                ├── README.md
                ├── queries/
                │   ├── workflow-permissions.ql
                │   ├── expression-injection.ql
                │   ├── unsafe-shell-interpolation.ql
                │   ├── hardcoded-credentials.ql
                │   ├── unpinned-actions.ql
                │   └── insecure-pull-request-workflow.ql
                └── tests/
                    └── ...
```

The directory structure represents the intended organization. Verify the actual repository before assuming all listed files exist.

### Pack identity

The custom Actions security pack must declare:

`medorbits/custom-actions-security`

The pack must have a unique identity that does not conflict with the central JavaScript or Python security packs.

### Pack dependencies

The Actions query pack must depend on the Actions-specific CodeQL library:

`codeql/actions-all`

The dependency must be declared in `qlpack.yml` and resolved using the installed CodeQL CLI.

Do not use `codeql/javascript-all` as the primary library dependency for workflow YAML analysis.

—

## 03. Query Inventory

| Query | Purpose | Severity |
|—|—|—|
| `workflow-permissions.ql` | Excessive token permissions | Warning |
| `expression-injection.ql` | Untrusted expression interpolation | Error |
| `unsafe-shell-interpolation.ql` | Potential shell injection | Error |
| `hardcoded-credentials.ql` | Credential exposure | Error |
| `unpinned-actions.ql` | Mutable external dependencies | Warning |
| `insecure-pull-request-workflow.ql` | Unsafe PR workflow patterns | Error |

Query identifiers, metadata, severity, and precision must remain consistent with the actual `.ql` implementations.

### 3.1 Workflow Permissions

**Query:** `workflow-permissions.ql`

**Security objective:** Identify excessive GitHub Actions token permissions and potentially unsafe workflow-level or job-level permission configurations.

Detection targets:

- `permissions: write-all`.
- Wildcard write permissions.
- Repository contents write access.
- Pull-request and issue write access.
- Deployment and package write access.
- Security-events permissions.
- OIDC token permissions.
- Missing explicit least-privilege declarations.
- Excessive permissions inherited by jobs.

Recommended mitigation:

```yaml
permissions: {}

jobs:
  validate:
    permissions:
      contents: read
```

Grant additional permissions only when required.

Review workflow-level and job-level permissions independently.

### 3.2 Expression Injection

**Query:** `expression-injection.ql`

**Security objective:** Identify potentially unsafe interpolation of untrusted GitHub expressions into workflow shell scripts.

Detection targets:

- `github.event`.
- `github.head_ref`.
- `github.event_path`.
- `github.event.issue.title`.
- `github.event.pull_request.title`.
- `inputs.*`.
- `needs.*.outputs.*`.
- Other externally controlled workflow context values.

Example of unsafe interpolation:

```yaml
steps:
  - name: Process pull request
    run: |
      echo “${{ github.event.pull_request.title }}”
```

Recommended mitigation:

```yaml
steps:
  - name: Process pull request
    env:
      PR_TITLE: ${{ github.event.pull_request.title }}
    run: |
      printf ‘%s\n’ “$PR_TITLE”
```

Do not interpolate untrusted event data directly into shell command source.

Environment-variable separation reduces expression-to-shell-code injection risk, but shell argument handling and downstream command behavior must still be reviewed.

### 3.3 Unsafe Shell Interpolation

**Query:** `unsafe-shell-interpolation.ql`

**Security objective:** Detect potentially dangerous shell execution involving untrusted workflow expressions.

Detection targets:

- Pull-request metadata.
- Issue descriptions and titles.
- Comment bodies.
- Review content.
- Commit messages.
- Branch names.
- Workflow dispatch inputs.
- Reusable workflow outputs.
- Untrusted environment values.

Recommended mitigation:

- Use environment variables to separate untrusted data from workflow expression expansion.
- Quote shell variable expansions.
- Avoid constructing shell programs from untrusted values.
- Use safe argument handling.
- Validate inputs according to their intended format.
- Avoid unnecessary shell execution.

Quoting alone does not make arbitrary shell command construction safe.

### 3.4 Hardcoded Credentials

**Query:** `hardcoded-credentials.ql`

**Security objective:** Identify potential credential exposure in workflow and action configuration files.

Detection targets:

- GitHub access tokens.
- AWS access key identifiers.
- Stripe API credentials.
- Cloud-provider credentials.
- Database connection credentials.
- Private key material.
- Hardcoded passwords and secret assignments.
- Authentication tokens embedded in configuration.

Recommended mitigation:

```yaml
steps:
  - name: Authenticate
    env:
      API_TOKEN: ${{ secrets.API_TOKEN }}
    run: |
      ./scripts/authenticate.sh
```

Never print credentials or expose them through command-line arguments.

A secret reference does not guarantee that a secret is safely handled by the invoked application.

Use a dedicated secret scanner in addition to CodeQL.

### 3.5 Unpinned Actions

**Query:** `unpinned-actions.ql`

**Security objective:** Identify third-party GitHub Actions that are not pinned to immutable references.

Detection targets:

- Mutable release tags.
- Branch-based references.
- Floating versions.
- `latest` references.
- Short commit SHA references.
- Unversioned external actions.
- Potentially mutable container image references.

Recommended mitigation:

```yaml
steps:
  - name: Checkout repository
    uses: actions/checkout@FULL_40_CHARACTER_VERIFIED_COMMIT_SHA
```

Replace the placeholder with an actual verified upstream commit SHA.

Document the corresponding release version in a comment.

Docker-based actions should use verified immutable image digests where applicable.

A syntactically valid SHA does not independently establish that the commit belongs to the intended upstream action.

### 3.6 Insecure Pull Request Workflows

**Query:** `insecure-pull-request-workflow.ql`

**Security objective:** Identify potentially dangerous combinations of privileged workflow execution and untrusted pull-request-controlled content.

Detection targets:

- `pull_request_target`.
- Checkout of pull-request-controlled code.
- Excessive write permissions.
- Direct interpolation of untrusted metadata.
- Privileged execution involving fork-controlled content.
- Exposure of repository secrets to untrusted execution.
- Unsafe artifact or cache sharing between trusted and untrusted jobs.

Recommended mitigation:

- Never execute untrusted fork code in privileged workflows.
- Avoid exposing repository secrets to untrusted pull requests.
- Separate trusted automation from untrusted build execution.
- Apply least-privilege token permissions.
- Review checkout references and workflow trust boundaries.
- Validate artifacts before passing them into privileged jobs.

A `pull_request_target` trigger is not automatically vulnerable. The security risk depends on what the workflow executes, checks out, exposes, and authorizes.

—

## 04. Query Development Requirements

Every custom query must include:

1. Valid CodeQL metadata.
2. Unique query identifiers.
3. Appropriate security severity.
4. Appropriate precision classification.
5. Clear vulnerability descriptions.
6. Actionable remediation recommendations.
7. Positive test coverage.
8. Negative test coverage.
9. Compatibility with the repository’s pinned CodeQL version.
10. Documentation of detection limitations.

### Query quality requirements

- Import the appropriate Actions CodeQL libraries.
- Use workflow-aware AST and semantic models.
- Prefer structured workflow analysis over raw text matching.
- Avoid unnecessary regular-expression complexity.
- Avoid misleading security classifications.
- Minimize false positives without suppressing genuine vulnerabilities.
- Ensure query results identify actionable workflow locations.
- Model untrusted sources and security-sensitive sinks accurately.
- Review cross-job and cross-step relationships where applicable.
- Avoid relying on JavaScript process APIs to infer workflow-level YAML configuration.

### Actions library

Actions queries should use the Actions-specific CodeQL library.

Example import:

```ql
import actions
```

Use the supported workflow, job, step, permissions, trigger, and action-reference abstractions exposed by the installed library.

Confirm predicate and class names against the resolved CodeQL library version before implementing queries.

—

## 05. Validation and Execution

Run the following commands from the repository root.

### 5.1 Install dependencies

```bash
codeql pack install .github/codeql/queries/customs/actions
```

### 5.2 Validate the query pack

```bash
codeql pack check .github/codeql/queries/customs/actions
```

### 5.3 Compile custom queries

```bash
codeql query compile \
  .github/codeql/queries/customs/actions/queries/
```

Compilation must succeed before the pack is approved for CI enforcement.

### 5.4 Create the GitHub Actions database

```bash
mkdir -p /tmp/medorbits-codeql

codeql database create \
  /tmp/medorbits-codeql/actions-db \
  —language=actions \
  —source-root=.
```

The Actions extractor analyzes supported GitHub Actions workflow and action metadata files.

### 5.5 Analyze the database

```bash
codeql database analyze \
  /tmp/medorbits-codeql/actions-db \
  .github/codeql/queries/customs/actions/queries/ \
  —format=sarif-latest \
  —output=/tmp/medorbits-codeql/actions-security.sarif
```

### 5.6 Validate SARIF output

```bash
test -s /tmp/medorbits-codeql/actions-security.sarif
```

A non-empty SARIF file does not necessarily mean that findings were detected. Inspect the SARIF results and the analysis exit status.

### 5.7 Validate repository changes

```bash
git diff —check

git status —short
```

**Important:** Use standard ASCII hyphens in command-line options.

The database creation command requires an Actions-capable CodeQL CLI installation.

—

## 06. Testing Requirements

Maintain positive and negative fixtures for every query.

### Positive fixtures

Test examples containing:

- Untrusted expressions interpolated into shell commands.
- Hardcoded credential-like values.
- Mutable external action references.
- Privileged pull-request checkout combinations.
- Excessive write permissions.
- Unsafe workflow token configuration.

### Negative fixtures

Test examples containing:

- Properly isolated environment variables.
- GitHub Secrets references.
- Verified full-length commit SHA references.
- Immutable Docker digests.
- Explicit least-privilege permissions.
- Safe pull-request workflow isolation.
- Trusted workflow execution without unnecessary permissions.

### Test execution

Use CodeQL’s query test framework:

```bash
codeql test run \
  .github/codeql/queries/customs/actions/tests/
```

Test fixtures must include representative workflow YAML and action metadata.

Do not treat successful compilation as proof of detection accuracy.

### Regression requirements

For every query modification:

1. Compile the query.
2. Run positive fixtures.
3. Run negative fixtures.
4. Review unexpected results.
5. Compare results with the previous approved query version.
6. Document material detection changes.

Never use real production credentials in test fixtures.

—

## 07. Security Architecture

The custom query pack operates as one component of a layered GitHub Actions security architecture.

```text
GitHub Repository
       |
       v
Workflow Configuration
       |
       v
CodeQL Actions Extractor
       |
       v
Actions Security Query Pack
       |
       +—————————+
       |                          |
       v                          v
Expression Security         Permission Analysis
       |                          |
       v                          v
Shell Injection             Token Scope Review
       |                          |
       +————+-————+
                    |
                    v
             Dependency Analysis
                    |
                    v
             Credential Detection
                    |
                    v
             SARIF Security Results
                    |
                    v
             Baseline Comparison
                    |
                    v
             Security Review
                    |
                    v
             CI Enforcement
```

### Analysis responsibilities

| Security layer | Primary responsibility |
|—|—|
| CodeQL Actions | Static workflow and action metadata analysis. |
| CodeQL JavaScript | JavaScript and TypeScript action implementation analysis. |
| YAML validation | Workflow syntax and configuration validation. |
| Secret scanner | Repository-wide credential detection. |
| Dependency review | Third-party dependency integrity. |
| CI enforcement | Policy compliance and release decisions. |
| Security review | Finding verification and remediation. |

—

## 08. CI/CD Integration

The query pack is intended for integration into the MedOrbits Global CodeQL pipeline.

Recommended pipeline stages:

1. Dependency installation.
2. Pack manifest validation.
3. Lockfile verification.
4. Query compilation.
5. GitHub Actions database creation.
6. Security query execution.
7. SARIF generation.
8. Finding and baseline comparison.
9. Security policy enforcement.
10. Artifact retention and reporting.

The CI workflow must explicitly execute these stages.

Their presence in this documentation does not automatically configure enforcement.

### GitHub Actions CodeQL integration

The analysis workflow should include the Actions language in its CodeQL language configuration.

Example:

```yaml
strategy:
  fail-fast: false
  matrix:
    include:
      - language: actions
        build-mode: none
      - language: javascript-typescript
        build-mode: none
      - language: python
        build-mode: none
```

The matrix should reflect the languages actually present in the repository.

For Actions analysis, use the appropriate custom query configuration or pack reference in the CodeQL initialization step.

Do not assume that adding a query pack directory to the repository automatically causes GitHub Actions to execute it.

### CI execution requirements

- Use supported CodeQL CLI and GitHub Actions versions.
- Use scoped workflow permissions.
- Preserve analysis logs.
- Retain SARIF output according to repository policy.
- Avoid exposing sensitive information in logs.
- Fail closed when mandatory analysis cannot complete.
- Distinguish analysis failure from zero findings.
- Preserve failure evidence.

—

## 09. Security Policy

The following policies are mandatory:

1. Prefer GitHub’s built-in security queries where available.
2. Never suppress confirmed vulnerabilities to improve scan results.
3. Never include real credentials in query tests.
4. Rotate credentials when exposure is confirmed.
5. Pin third-party GitHub Actions to verified commit SHAs.
6. Apply least-privilege permissions.
7. Isolate untrusted pull-request execution.
8. Review findings before updating security baselines.
9. Maintain positive and negative regression fixtures.
10. Validate query compatibility before production deployment.
11. Record accepted-risk exceptions with approval and expiry.
12. Preserve historical security decisions.
13. Do not interpret failed analysis as a clean scan.
14. Do not automatically accept newly discovered findings into the baseline.

### Severity alignment

The query suite must align with:

`/.github/codeql/policies/security-severity.yml`

Baseline management must align with:

`/.github/codeql/baselines/baseline.json`

—

## 10. Known Limitations

The custom query pack uses the GitHub Actions CodeQL library.

The library models workflow YAML and action metadata using structured abstractions.

However, analysis coverage still depends on the query implementation, library version, and available data-flow models.

Important considerations:

- Workflow-level permissions and job-level permissions are distinct.
- Trigger configuration must be analyzed at the workflow level.
- `run` commands and `uses` references require different analysis.
- Cross-job and cross-step security relationships require explicit modeling.
- Dynamic expressions may require source and sink modeling.
- Credential-pattern detection cannot establish credential validity.
- SHA syntax validation does not establish upstream authenticity.
- A safe workflow configuration does not automatically make an invoked JavaScript action safe.
- JavaScript action implementation vulnerabilities require JavaScript CodeQL analysis.
- External dependencies and runtime behavior may require additional security testing.

Do not claim complete security coverage solely because all custom queries compile.

—

## 11. Maintenance and Versioning

Follow semantic versioning for the custom query pack.

| Change | Version impact |
|—|—|
| Documentation correction | Patch |
| Detection enhancement | Minor |
| New security query | Minor |
| Query identifier change | Major |
| Breaking pack API change | Major |
| Breaking dependency compatibility change | Major |

Every release should include:

- Query compilation results.
- Regression test results.
- Compatibility information.
- Detection changes.
- Known limitations.
- Security review approval.
- Updated dependency lockfile where required.

### Version history

| Version | Description |
|—|—|
| 1.0.0 | Initial custom Actions security query documentation. |
| 2.0.0 | Expanded security coverage and query inventory. |
| 3.0.0 | Corrected Actions language architecture, added Actions-specific library requirements, and expanded testing, validation, and CI/CD governance. |

—

## 12. Ownership

**Owner:** MedOrbits Global Security Engineering  
**Classification:** Internal Security  
**Pack:** `medorbits/custom-actions-security`  
**Version:** 3.0.0  
**Policy:** MO-CODEQL-ACTIONS-001  
**Review Frequency:** Quarterly  
**Status:** MAINTAINED  
**Verification:** NOT_VERIFIED

All changes must be reviewed according to the repository’s security governance and release policies.

—

## 13. Security Principle

> Trust boundaries must be explicit. Privileges must be minimal. Untrusted workflow data must never become executable shell input.

—

**MedOrbits Global — Secure Code. Reliable Systems.**
