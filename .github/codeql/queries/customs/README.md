# MedOrbits Global | Custom CodeQL Security Queries

**Directory:** `.github/codeql/queries/customs/`  
**Version:** 2.2.0  
**Project version:** 3.2.3  
**Purpose:** Repository-specific security analysis, vulnerability detection and custom static analysis.  
**Engine:** GitHub CodeQL  
**Policy:** MO-CODEQL-CUSTOMS-001  
**Classification:** Internal Security  
**Owner:** MedOrbits Global Security Engineering  
**Status:** Maintained

—

## 01. Purpose

The MedOrbits Custom CodeQL Queries directory contains project-specific security rules designed to identify vulnerabilities, insecure coding patterns, configuration weaknesses and violations of internal security policies.

Custom queries complement standard CodeQL security suites and must not unnecessarily duplicate existing built-in detections.

### Security objectives

- Identify application-level security vulnerabilities.
- Detect insecure GitHub Actions configurations.
- Detect unsafe JavaScript and Python coding patterns.
- Identify potentially exposed credentials.
- Enforce secure development practices.
- Improve security coverage through automated static analysis.
- Maintain reproducible security findings.

—

## 02. Directory Structure

```text
customs/
├── README.md
├── .gitkeep
│
├── actions/
│   ├── qlpack.yml
│   ├── codeql-pack.lock.yml
│   ├── README.md
│   ├── queries/
│   │   ├── README.md
│   │   ├── workflow-permissions.ql
│   │   ├── expression-injection.ql
│   │   ├── unsafe-shell-interpolation.ql
│   │   ├── hardcoded-credentials.ql
│   │   ├── unpinned-actions.ql
│   │   └── insecure-pull-request-workflow.ql
│   └── tests/
│
├── javascript/
│   ├── qlpack.yml
│   ├── codeql-pack.lock.yml
│   ├── README.md
│   ├── queries/
│   │   ├── README.md
│   │   ├── command-injection.ql
│   │   ├── hardcoded-secrets.ql
│   │   ├── insecure-deserialization.ql
│   │   ├── path-traversal.ql
│   │   ├── prototype-pollution.ql
│   │   ├── unsafe-eval.ql
│   │   ├── unsafe-redirect.ql
│   │   ├── unsafe-regex.ql
│   │   └── xss.ql
│   └── tests/
│
├── python/
│   ├── qlpack.yml
│   ├── codeql-pack.lock.yml
│   ├── README.md
│   ├── queries/
│   │   ├── README.md
│   │   ├── python-injection.ql
│   │   └── python-security-misconfiguration.ql
│   └── tests/
│
└── shared/
    ├── README.md
    ├── libraries/
    ├── models/
    └── utilities/
```

**Structure note:** This is the target architecture. Create missing files and directories before treating them as implemented. Lock-file names must match the conventions supported by the selected CodeQL CLI version.

—

## 03. Query Pack Responsibilities

| Directory | Language | Responsibility |
|—|—|—|
| `javascript/` | JavaScript / TypeScript | JavaScript and Node.js security analysis |
| `python/` | Python | Python application security analysis |
| `actions/` | GitHub Actions | Workflow security and CI/CD misconfiguration |
| `shared/` | Shared resources | Reusable query resources, libraries and security models |

Each language-specific directory must contain its own valid CodeQL query-pack configuration.

Shared resources must use compatible CodeQL libraries and documented dependencies.

### Language separation

- JavaScript queries use the JavaScript CodeQL extractor and libraries.
- Python queries use the Python CodeQL extractor and libraries.
- GitHub Actions workflow queries use the Actions extractor and Actions libraries.
- JavaScript or TypeScript implementations of custom GitHub Actions must be analyzed separately using the JavaScript pack.

Do not mix query-language imports or abstractions between these packs.

—

## 04. Query Development Policy

Every custom query must:

1. Use a unique and stable query identifier.
2. Include valid CodeQL metadata.
3. Specify the correct query language.
4. Define an appropriate security severity.
5. Assign a defensible precision classification.
6. Provide a clear vulnerability description.
7. Include actionable remediation guidance.
8. Avoid duplicating standard CodeQL checks.
9. Include positive and negative regression fixtures.
10. Compile against the repository’s supported CodeQL version.
11. Document known limitations.
12. Avoid unnecessary false positives.

### Security severity classification

| CodeQL severity | Classification |
|—|—|
| Error | Significant security vulnerability |
| Warning | Potential security weakness |
| Recommendation | Not a standard CodeQL problem severity; use an approved reporting mechanism |
| Note | Not a standard CodeQL problem severity; use an approved reporting mechanism |

Use supported CodeQL metadata values for individual queries. Internal remediation priority may be recorded separately.

—

## 05. Query Pack Configuration

Every independent query pack must include a valid `qlpack.yml`.

### JavaScript

```yaml
name: medorbits/custom-javascript-security
version: 2.1.0
library: false
extractor: javascript

dependencies:
  codeql/javascript-all: ^2.6.0
```

### Python

```yaml
name: medorbits/python-security
version: 1.0.0
library: false
extractor: python

dependencies:
  codeql/python-all: ^6.0.0
```

### GitHub Actions

```yaml
name: medorbits/custom-actions-security
version: 1.0.0
library: false
extractor: actions

dependencies:
  codeql/actions-all: <verified-compatible-version>
```

The example dependency constraints must be checked against the approved CodeQL CLI and library releases before use. The Actions dependency placeholder must be replaced with an actual compatible version.

### Dependency policy

- Avoid wildcard dependency versions in production.
- Resolve dependencies using the CodeQL CLI.
- Maintain the appropriate lock file.
- Review dependency changes.
- Verify compatibility before upgrading.
- Do not assume that a lock file exists merely because it is documented.

—

## 06. Validation

Run validation commands from the repository root.

### 6.1 JavaScript query pack

```bash
codeql pack install \
  .github/codeql/queries/customs/javascript

codeql pack check \
  .github/codeql/queries/customs/javascript

codeql pack compile \
  .github/codeql/queries/customs/javascript
```

### 6.2 Python query pack

```bash
codeql pack install \
  .github/codeql/queries/customs/python

codeql pack check \
  .github/codeql/queries/customs/python

codeql pack compile \
  .github/codeql/queries/customs/python
```

### 6.3 GitHub Actions query pack

```bash
codeql pack install \
  .github/codeql/queries/customs/actions

codeql pack check \
  .github/codeql/queries/customs/actions

codeql pack compile \
  .github/codeql/queries/customs/actions
```

### 6.4 Run query tests

```bash
codeql test run \
  .github/codeql/queries/customs/javascript/tests

codeql test run \
  .github/codeql/queries/customs/python/tests

codeql test run \
  .github/codeql/queries/customs/actions/tests
```

Use valid CodeQL test fixtures and the supported test-directory structure.

### 6.5 Run repository analysis

Execute custom packs through the repository’s centralized CodeQL analysis workflow.

Generate SARIF output for security reporting and automated result processing.

—

## 07. Security Testing Requirements

Every query must have reproducible test coverage.

### Positive test cases

Verify detection of intentionally vulnerable examples.

Examples:

- Unsafe expression interpolation.
- Hardcoded credential-like values.
- Mutable third-party action references.
- Excessive workflow permissions.
- Insecure pull-request execution.
- Untrusted data reaching command execution.
- Unsafe filesystem path construction.
- Insecure deserialization.
- Unsafe dynamic evaluation.
- Potential XSS flows.

### Negative test cases

Verify that safe examples do not generate inappropriate findings.

Examples:

- Properly isolated environment variables.
- GitHub encrypted secret references.
- Verified immutable action references.
- Least-privilege permissions.
- Safe pull-request isolation.
- Parameterized SQL.
- Safe subprocess argument arrays.
- Properly validated filesystem paths.
- Safe YAML loading.
- Context-appropriate HTML sanitization.

Never use actual credentials in fixtures.

—

## 08. Security Governance

The following requirements apply to all custom query packs:

- Never suppress confirmed vulnerabilities to improve scan results.
- Never weaken detection solely to reduce finding counts.
- Prefer standard CodeQL queries when they provide equivalent coverage.
- Review custom query changes before merging.
- Maintain regression tests for every detection enhancement.
- Document false-positive considerations.
- Keep dependencies reproducible.
- Review query compatibility after CodeQL upgrades.
- Maintain an auditable history of security-rule modifications.
- Review security baselines before accepting exceptions.

### Suppression policy

Suppressions must be:

- Explicitly justified.
- Limited to the affected finding.
- Reviewed by an authorized maintainer.
- Documented with an appropriate expiration or review condition.

Confirmed vulnerabilities must remain visible until properly remediated.

—

## 09. CI/CD Integration

Custom query packs should be integrated into the repository’s automated security pipeline.

### Recommended execution sequence

```text
Repository Checkout
        |
        v
CodeQL Toolchain Initialization
        |
        v
Language Database Creation
        |
        v
Dependency Installation
        |
        v
Query Pack Validation
        |
        v
Query Compilation
        |
        v
Regression Testing
        |
        v
Custom Query Analysis
        |
        v
SARIF Generation
        |
        v
Security Finding Evaluation
        |
        v
CI Security Enforcement
```

### CI requirements

- Fail on invalid query-pack configuration.
- Fail on compilation errors.
- Fail on failed mandatory regression tests.
- Preserve SARIF artifacts.
- Report actionable security findings.
- Avoid treating unverified heuristic matches as confirmed vulnerabilities.
- Apply enforcement thresholds through documented security policy.

### Workflow integration

The centralized workflow must explicitly reference each custom query pack or its query suite.

Merely placing query files in the repository does not execute them.

Use the appropriate CodeQL language configuration for each pack.

—

## 10. Versioning Policy

Follow semantic versioning for custom query packs.

| Change | Version |
|—|—|
| Documentation correction | Patch |
| Detection enhancement | Minor |
| New query | Minor |
| Breaking query interface change | Major |
| Breaking dependency compatibility | Major |

Every release should document:

- Query additions and removals.
- Detection changes.
- Severity changes.
- Dependency updates.
- Regression test results.
- Compatibility information.
- Known limitations.

Maintain pack versions independently from the documentation version.

—

## 11. Maintenance Responsibilities

The security-maintenance process includes:

1. Review CodeQL library updates.
2. Review custom query performance.
3. Maintain test fixtures.
4. Investigate false positives and false negatives.
5. Review new vulnerability patterns.
6. Validate dependency compatibility.
7. Update documentation.
8. Approve security-rule changes.
9. Maintain release history.
10. Review overlap with standard CodeQL suites.

—

## 12. Ownership and Classification

**Owner:** MedOrbits Global Security Engineering  
**Classification:** Internal Security  
**Engine:** GitHub CodeQL  
**Scope:** Repository-specific security analysis  
**Policy:** MO-CODEQL-CUSTOMS-001  
**Version:** 2.2.0  
**Status:** Maintained

### Security principle

> Detect vulnerabilities early, preserve reproducible findings, enforce least privilege and maintain verifiable security controls throughout the software development lifecycle.
