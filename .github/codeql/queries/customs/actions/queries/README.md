# MedOrbits Global | Custom Actions Security Queries

**Version:** 2.0.0  
**Language:** GitHub Actions  
**Engine:** CodeQL  
**Pack:** `medorbits/custom-actions-security`  
**Classification:** Internal Security  
**Status:** Maintained

—

## 01. Purpose

The MedOrbits Custom Actions Security Query Suite provides static security analysis for GitHub Actions workflows.

Its objective is to identify insecure workflow configurations, potentially exploitable shell execution, credential exposure, dependency integrity weaknesses and excessive GitHub token permissions.

The suite complements GitHub’s built-in CodeQL security queries and repository-level security controls.

### Security coverage

- Excessive workflow permissions.
- Untrusted GitHub Actions expression injection.
- Unsafe shell command interpolation.
- Hardcoded credentials, passwords and access tokens.
- Unpinned third-party GitHub Actions.
- Insecure pull-request workflow configurations.
- Privileged execution involving untrusted fork-controlled content.
- Inadequate deployment and repository permissions.

—

## 02. Directory Structure

```text
queries/
├── README.md
├── workflow-permissions.ql
├── expression-injection.ql
├── unsafe-shell-interpolation.ql
├── hardcoded-credentials.ql
├── unpinned-actions.ql
└── insecure-pull-request-workflow.ql
```

—

## 03. Query Inventory

| Query | Purpose | Severity |
|—|—|—|
| workflow-permissions.ql | Excessive token permissions | Warning |
| expression-injection.ql | Untrusted expression interpolation | Error |
| unsafe-shell-interpolation.ql | Potential shell injection | Error |
| hardcoded-credentials.ql | Credential exposure | Error |
| unpinned-actions.ql | Mutable external dependencies | Warning |
| insecure-pull-request-workflow.ql | Unsafe PR workflow patterns | Error |

### 3.1 Workflow Permissions

**Query:** `medorbits/actions-excessive-workflow-permissions`

Detects potentially excessive GitHub Actions permissions, including:

- `permissions: write-all`
- Wildcard write permissions.
- Repository contents write access.
- Pull-request and issue write access.
- Deployment and package write access.
- Security-events and OIDC permissions.
- Potentially missing explicit least-privilege declarations.

**Recommended mitigation:**

```yaml
permissions: {}

jobs:
  validate:
    permissions:
      contents: read
```

Grant additional permissions only when required.

### 3.2 Expression Injection

**Query:** `medorbits/actions-expression-injection`

Identifies potentially unsafe interpolation of untrusted GitHub expressions into workflow shell scripts.

Detection targets include:

- `github.event`
- `github.head_ref`
- `github.event_path`
- `inputs.*`
- `needs.*.outputs.*`

**Recommended mitigation:**

```yaml
steps:
  - name: Process pull request
    env:
      PR_TITLE: ${{ github.event.pull_request.title }}
    run: |
      printf ‘%s\n’ “$PR_TITLE”
```

Do not interpolate untrusted event data directly into shell commands.

### 3.3 Unsafe Shell Interpolation

**Query:** `medorbits/actions-unsafe-shell-interpolation`

Detects potentially dangerous shell execution involving untrusted workflow expressions.

Detection targets include:

- Pull-request metadata.
- Issue descriptions and titles.
- Comment bodies.
- Review content.
- Commit messages.
- Branch names.
- Workflow dispatch inputs.
- Reusable workflow outputs.

**Recommended mitigation:**

Use environment-variable boundaries and properly quoted shell expansions.

### 3.4 Hardcoded Credentials

**Query:** `medorbits/actions-hardcoded-credentials`

Identifies potential credential exposure, including:

- GitHub access tokens.
- AWS access key identifiers.
- Stripe API credentials.
- Cloud-provider credentials.
- Database connection credentials.
- Private key material.
- Hardcoded password and secret assignments.

**Recommended mitigation:**

```yaml
steps:
  - name: Authenticate
    env:
      API_TOKEN: ${{ secrets.API_TOKEN }}
    run: |
      ./scripts/authenticate.sh
```

Never print credentials or expose them through command-line arguments.

### 3.5 Unpinned Actions

**Query:** `medorbits/actions-unpinned-actions`

Detects third-party GitHub Actions that are not pinned to immutable references.

Detection targets include:

- Mutable release tags.
- Branch-based references.
- Floating versions.
- `latest` references.
- Short commit SHA references.
- Unversioned external actions.

**Recommended mitigation:**

```yaml
steps:
  - name: Checkout repository
    uses: actions/checkout@FULL_40_CHARACTER_VERIFIED_COMMIT_SHA
```

Replace the placeholder with an actual verified upstream commit SHA.

Document the corresponding release version in a comment.

Docker-based actions should be pinned using verified SHA-256 image digests.

### 3.6 Insecure Pull Request Workflows

**Query:** `medorbits/actions-insecure-pull-request-workflow`

Detects potentially dangerous combinations of:

- `pull_request_target`.
- Checkout of pull-request-controlled code.
- Excessive write permissions.
- Direct interpolation of untrusted metadata.
- Privileged execution involving fork-controlled content.

**Recommended mitigation:**

- Never execute untrusted fork code in privileged workflows.
- Avoid exposing repository secrets to untrusted pull requests.
- Separate trusted automation from untrusted build execution.
- Apply least-privilege token permissions.
- Review checkout references and workflow trust boundaries.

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

- Avoid unnecessary regular-expression complexity.
- Avoid misleading security classifications.
- Minimize false positives without suppressing genuine vulnerabilities.
- Ensure query results identify actionable workflow locations.
- Prefer structured workflow analysis over raw text matching where supported.
- Avoid relying on shell-script APIs to infer workflow-level YAML configuration.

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

### 5.3 Create the Actions database

```bash
codeql database create /tmp/medorbits-actions-db \
  —language=actions \
  —source-root=.
```

### 5.4 Analyze the database

```bash
codeql database analyze \
  /tmp/medorbits-actions-db \
  .github/codeql/queries/customs/actions \
  —format=sarif-latest \
  —output=/tmp/medorbits-actions-security.sarif
```

### 5.5 Validate SARIF output

```bash
test -s /tmp/medorbits-actions-security.sarif
```

**Note:** Use standard ASCII hyphens in CLI options. The database creation command requires an Actions-capable CodeQL installation and supported language extraction.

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

### Negative fixtures

Test examples containing:

- Properly isolated environment variables.
- GitHub Secrets references.
- Verified full-length commit SHA references.
- Immutable Docker digests.
- Explicit least-privilege permissions.
- Safe pull-request workflow isolation.

### Test execution

Use CodeQL’s query test framework and the test commands supported by the installed CLI and pack configuration.

Do not treat successful compilation as proof of detection accuracy.

—

## 07. Security Architecture

The query suite should operate as one component of a layered GitHub Actions security architecture.

```text
GitHub Repository
       |
       v
Workflow Configuration
       |
       v
CodeQL Actions Extraction
       |
       v
Custom Actions Security Queries
       |
       +——————————+
       |                             |
       v                             v
Expression Security             Dependency Security
       |                             |
       v                             v
Shell Injection                 Unpinned Actions
Credential Detection            Pull Request Analysis
       |                             |
       +—————+—————+
                      |
                      v
             SARIF Security Results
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
| CodeQL | Supported static workflow analysis |
| YAML parser | Workflow-level configuration validation |
| Secret scanner | Repository-wide credential detection |
| Dependency review | Third-party dependency integrity |
| CI enforcement | Policy compliance and release decisions |
| Security review | Finding verification and remediation |

—

## 08. Security Policy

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

—

## 09. Known Limitations

The custom query suite uses the GitHub Actions CodeQL library.

Not every workflow-level configuration property is exposed through individual `WorkflowStep` objects.

In particular:

- `WorkflowStep.getRun()` represents shell execution content.
- `WorkflowStep.getUses()` represents an action reference.
- Workflow-level permissions require workflow configuration analysis.
- Trigger configuration requires workflow-level analysis.
- Cross-step security relationships require additional analysis.
- Regex-based credential detection cannot establish credential validity.
- SHA syntax validation does not establish upstream authenticity.

These limitations must be considered when interpreting results.

—

## 10. Maintenance and Versioning

Follow semantic versioning for the custom query pack.

| Change | Version impact |
|—|—|
| Documentation correction | Patch |
| Detection enhancement | Minor |
| Query identifier change | Major |
| Breaking API compatibility change | Major |
| New security query | Minor |

Every release should include:

- Query compilation results.
- Regression test results.
- Compatibility information.
- Detection changes.
- Known limitations.
- Security review approval.

—

## 11. Ownership

**Owner:** MedOrbits Global  
**Classification:** Internal Security  
**Pack:** `medorbits/custom-actions-security`  
**Version:** 2.0.0  
**Status:** Maintained

**Security principle:**

> Trust boundaries must be explicit. Privileges must be minimal. Untrusted workflow data must never become executable shell input.
