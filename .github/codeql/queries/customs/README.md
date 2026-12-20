# MedOrbits Global | Custom CodeQL Security Queries

**Version:** 2.0.0  
**Purpose:** Repository-specific security analysis, vulnerability detection and custom static analysis.  
**Engine:** GitHub CodeQL  
**Classification:** Internal Security  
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
├── javascript/
│   ├── qlpack.yml
│   ├── queries/
│   └── tests/
│
├── python/
│   ├── qlpack.yml
│   ├── queries/
│   └── tests/
│
├── actions/
│   ├── qlpack.yml
│   ├── codeql-pack.lock.yml
│   ├── README.md
│   └── queries/
│       ├── README.md
│       ├── workflow-permissions.ql
│       ├── expression-injection.ql
│       ├── unsafe-shell-interpolation.ql
│       ├── hardcoded-credentials.ql
│       ├── unpinned-actions.ql
│       └── insecure-pull-request-workflow.ql
│
└── shared/
    ├── README.md
    ├── libraries/
    ├── models/
    └── utilities/
```

—

## 03. Query Pack Responsibilities

| Directory | Responsibility |
|—|—|
| javascript/ | JavaScript and Node.js security analysis |
| python/ | Python security analysis |
| actions/ | GitHub Actions workflow security |
| shared/ | Reusable query resources and security models |

Each language-specific directory must contain its own valid CodeQL query pack configuration.

Shared resources must use compatible CodeQL libraries and documented dependencies.

—

## 04. Query Development Policy

Every custom query must follow these requirements:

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

| Severity | Classification |
|—|—|
| Error | Significant security vulnerability |
| Warning | Potential security weakness |
| Recommendation | Security hardening opportunity |
| Note | Informational security observation |

Use supported CodeQL query metadata severity values when implementing individual queries.

—

## 05. Query Pack Configuration

Every independent query pack must include a `qlpack.yml`.

Example:

```yaml
name: medorbits/custom-javascript-security
version: 1.0.0
library: false

dependencies:
  codeql/javascript-all: “*”
```

Python example:

```yaml
name: medorbits/custom-python-security
version: 1.0.0
library: false

dependencies:
  codeql/python-all: “*”
```

Actions example:

```yaml
name: medorbits/custom-actions-security
version: 2.0.0
library: false

dependencies:
  codeql/actions-all: “*”
```

Dependency versions must be resolved and locked through the CodeQL CLI.

—

## 06. Validation

Run validation commands from the repository root.

### 6.1 JavaScript query pack

```bash
codeql pack install .github/codeql/queries/customs/javascript

codeql pack check .github/codeql/queries/customs/javascript
```

### 6.2 Python query pack

```bash
codeql pack install .github/codeql/queries/customs/python

codeql pack check .github/codeql/queries/customs/python
```

### 6.3 GitHub Actions query pack

```bash
codeql pack install .github/codeql/queries/customs/actions

codeql pack check .github/codeql/queries/customs/actions
```

### 6.4 Compile individual queries

```bash
codeql query compile \
  .github/codeql/queries/customs/actions/queries
```

### 6.5 Run query tests

```bash
codeql test run \
  .github/codeql/queries/customs/actions
```

Use a supported test-directory structure and valid CodeQL test fixtures.

### 6.6 Run repository analysis

Execute the custom packs through the repository’s CodeQL analysis workflow.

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
- Vulnerable application code patterns.

### Negative test cases

Verify that safe examples do not generate inappropriate findings.

Examples:

- Properly isolated environment variables.
- GitHub encrypted secret references.
- Verified immutable action references.
- Least-privilege permissions.
- Safe pull-request isolation.
- Correctly validated application input.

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

Recommended execution sequence:

```text
Repository Checkout
        |
        v
CodeQL Dependency Installation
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
CodeQL Database Analysis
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

—

## 12. Ownership and Classification

**Owner:** MedOrbits Global  
**Classification:** Internal Security  
**Engine:** CodeQL  
**Scope:** Repository-specific security analysis  
**Status:** Maintained

**Security principle:**

> Detect vulnerabilities early, preserve reproducible findings, enforce least privilege and maintain verifiable security controls throughout the software development lifecycle.
