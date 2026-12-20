# MedOrbits Global — CodeQL Security Framework

**Version:** 2.0.0  
**Policy:** MO-CODEQL-001  
**Classification:** Application Security  
**Framework:** GitHub CodeQL  
**Owner:** MedOrbits Global Security Engineering

—

## 1. Purpose

The MedOrbits Global CodeQL Security Framework provides centralized Static Application Security Testing (SAST) across the repository.

It combines standard CodeQL security queries with project-specific security queries to identify vulnerabilities in application code, backend services, APIs, integrations, and automation workflows.

The framework establishes a consistent structure for:

- Query-pack management.
- Security query compilation and validation.
- Dependency management and lockfile generation.
- Vulnerability detection.
- SARIF reporting.
- Security baseline management.
- CI/CD security enforcement.
- Security findings governance.

## 2. Supported Languages

| Language | Central query pack | Custom query pack |
|—|—|—|
| JavaScript / TypeScript | `packs/javascript/` | `queries/customs/javascript/` |
| Python | `packs/python/` | `queries/customs/python/` |
| GitHub Actions | `queries/customs/actions/` | `queries/customs/actions/` |

JavaScript and TypeScript are analyzed through the CodeQL JavaScript extractor.

Python is analyzed through the CodeQL Python extractor.

GitHub Actions analysis uses the supported CodeQL Actions extractor and query libraries.

## 3. Security Coverage

The framework is designed to cover the following security categories:

### 3.1 Injection vulnerabilities

- OS command injection.
- SQL injection.
- Unsafe dynamic code execution.
- Untrusted shell interpolation.
- Expression injection in GitHub Actions.

### 3.2 Credential and information exposure

- Hardcoded credentials.
- Exposed API tokens.
- Embedded private keys.
- Sensitive configuration values.
- Insecure credential handling.

### 3.3 Application security

- Insecure deserialization.
- Path traversal.
- Prototype pollution.
- Unsafe redirects.
- Cross-site scripting (XSS).
- Regular expression denial of service (ReDoS).
- Security misconfiguration.
- Unsafe filesystem operations.

### 3.4 GitHub Actions security

- Unpinned third-party actions.
- Insecure pull-request workflows.
- Unsafe shell interpolation.
- Workflow permission weaknesses.
- Hardcoded credentials in workflow scripts.
- Expression injection.

**Coverage limitation:** These are intended detection categories, not a guarantee that every vulnerability is detected. Actual coverage depends on query implementation, data-flow models, framework support, and successful query compilation.

## 4. Directory Structure

Expected framework structure:

```text
.github/
└── codeql/
    ├── README.md
    ├── codeql-config.yml
    │
    ├── baselines/
    │   ├── README.md
    │   └── baseline.json
    │
    ├── packs/
    │   ├── javascript/
    │   │   ├── qlpack.yml
    │   │   ├── codeql-pack.lock.yml
    │   │   ├── README.md
    │   │   └── suites/
    │   │       └── security.qls
    │   │
    │   └── python/
    │       ├── qlpack.yml
    │       ├── codeql-pack.lock.yml
    │       ├── suites/
    │       │   └── security.qls
    │       └── README.md
    │
    ├── policies/
    │   ├── languages.yml
    │   ├── paths-ignore.yml
    │   └── security-severity.yml
    │
    └── queries/
        └── customs/
            ├── README.md
            │
            ├── actions/
            │   ├── qlpack.yml
            │   ├── README.md
            │   └── queries/
            │
            ├── javascript/
            │   ├── qlpack.yml
            │   ├── README.md
            │   └── queries/
            │
            ├── python/
            │   ├── qlpack.yml
            │   ├── README.md
            │   └── queries/
            │
            └── shared/
                └── README.md
```

The central query packs and custom query packs must have unique pack names.

## 5. Query Pack Inventory

### 5.1 JavaScript / TypeScript

Central pack:

```text
.github/codeql/packs/javascript/
```

Pack identifier:

```text
medorbits/javascript-security
```

Custom query pack:

```text
.github/codeql/queries/customs/javascript/
```

Pack identifier:

```text
medorbits/custom-javascript-security
```

### 5.2 Python

Central pack:

```text
.github/codeql/packs/python/
```

Pack identifier:

```text
medorbits/python-security-queries
```

Custom query pack:

```text
.github/codeql/queries/customs/python/
```

Pack identifier:

```text
medorbits/python-security
```

### 5.3 GitHub Actions

Custom query pack:

```text
.github/codeql/queries/customs/actions/
```

Pack identifier:

```text
medorbits/custom-actions-security
```

## 6. Installation and Dependency Management

Check the installed CodeQL CLI:

```bash
codeql version
```

Install central JavaScript and Python pack dependencies:

```bash
codeql pack install .github/codeql/packs/javascript

codeql pack install .github/codeql/packs/python
```

Install custom query-pack dependencies:

```bash
codeql pack install .github/codeql/queries/customs/javascript

codeql pack install .github/codeql/queries/customs/python

codeql pack install .github/codeql/queries/customs/actions
```

Generated lockfiles should be committed:

```text
codeql-pack.lock.yml
```

Lockfiles must be generated by CodeQL CLI dependency resolution. Do not fabricate dependency hashes or manually invent resolved package versions.

## 7. Query Validation and Compilation

Validate the central packs:

```bash
codeql pack check .github/codeql/packs/javascript

codeql pack check .github/codeql/packs/python
```

Validate the custom packs:

```bash
codeql pack check .github/codeql/queries/customs/javascript

codeql pack check .github/codeql/queries/customs/python

codeql pack check .github/codeql/queries/customs/actions
```

Compile custom JavaScript queries:

```bash
codeql query compile \
  .github/codeql/queries/customs/javascript/queries/
```

Compile custom Python queries:

```bash
codeql query compile \
  .github/codeql/queries/customs/python/queries/
```

Compile custom Actions queries:

```bash
codeql query compile \
  .github/codeql/queries/customs/actions/queries/
```

Resolve central security suites:

```bash
codeql resolve queries \
  .github/codeql/packs/javascript/suites/security.qls

codeql resolve queries \
  .github/codeql/packs/python/suites/security.qls
```

Compilation and suite resolution must succeed before the relevant packs are approved for production analysis.

## 8. CodeQL Database Creation

### JavaScript and TypeScript

```bash
codeql database create codeql-db/javascript \
  —language=javascript \
  —source-root=.
```

### Python

```bash
codeql database create codeql-db/python \
  —language=python \
  —source-root=.
```

Database creation must use the correct language extractor and repository source root.

## 9. Security Analysis and SARIF Reporting

Create the reporting directory:

```bash
mkdir -p codeql-results
```

Run JavaScript analysis:

```bash
codeql database analyze codeql-db/javascript \
  .github/codeql/packs/javascript/suites/security.qls \
  —format=sarif-latest \
  —output=codeql-results/javascript.sarif
```

Run Python analysis:

```bash
codeql database analyze codeql-db/python \
  .github/codeql/packs/python/suites/security.qls \
  —format=sarif-latest \
  —output=codeql-results/python.sarif
```

The generated SARIF reports can be retained as CI artifacts or uploaded to GitHub Code Scanning using the appropriate workflow permissions and supported upload action.

## 10. CI/CD Integration

The repository’s CodeQL workflow should implement the following stages:

1. Checkout repository source code.
2. Set up a compatible CodeQL CLI.
3. Initialize language-specific databases.
4. Install query-pack dependencies.
5. Validate query-pack manifests.
6. Compile custom security queries.
7. Resolve query suites.
8. Execute standard and custom security queries.
9. Generate SARIF reports.
10. Upload supported SARIF reports.
11. Compare findings against approved baselines.
12. Apply configured severity and release policies.
13. Retain analysis artifacts and execution logs.

Workflow permissions and branch-protection requirements must be configured in GitHub repository settings.

## 11. Security Policies

| Policy file | Responsibility |
|—|—|
| `policies/languages.yml` | Language and query-pack configuration |
| `policies/paths-ignore.yml` | Repository analysis exclusion policy |
| `policies/security-severity.yml` | Severity classification and enforcement policy |
| `baselines/baseline.json` | Security baseline and finding records |

These files include MedOrbits-specific policy definitions.

They are not automatically interpreted by CodeQL merely because they exist in the repository. A workflow or policy-validation script must explicitly load and enforce their contents.

The native CodeQL configuration remains:

```text
.github/codeql/codeql-config.yml
```

Keep native CodeQL configuration separate from custom MedOrbits governance schemas.

## 12. Security Baseline Management

The baseline system is intended to support:

- Existing finding inventory.
- New finding detection.
- Finding fingerprint tracking.
- Severity tracking.
- Approved exceptions.
- Exception expiration.
- Historical analysis records.
- Release-gate decisions.

Baseline records must not be used to silently suppress newly introduced vulnerabilities.

Every exception should have:

- A documented justification.
- An accountable owner.
- An approval record.
- A review or expiration date.

## 13. Query Development Standards

Every custom query should follow these requirements:

1. Use compatible CodeQL libraries.
2. Prefer standard CodeQL data-flow libraries where appropriate.
3. Use accurate query metadata.
4. Define meaningful source and sink models.
5. Include positive test cases.
6. Include negative test cases.
7. Avoid overly broad matching.
8. Document known false positives.
9. Provide remediation guidance.
10. Compile successfully against the supported dependency versions.

Path-problem queries must use valid source, sink, path graph, and flow definitions for their actual CodeQL library version.

Regex-based or syntax-only heuristics must not be described as comprehensive taint analysis.

## 14. Dependency and Lockfile Policy

All CodeQL packs should maintain reproducible dependency resolution.

Requirements:

- Version-control generated lockfiles.
- Review dependency upgrades.
- Resolve dependencies after intentional manifest changes.
- Validate pack manifests after updates.
- Compile queries after dependency upgrades.
- Avoid conflicting pack identifiers.
- Keep dependency constraints compatible with the installed CodeQL CLI.

Use:

```bash
codeql pack install <pack-directory>
```

to regenerate or update dependency lockfiles.

## 15. Security Exclusions

Repository exclusions should be deliberate and limited.

Avoid excluding:

- Authentication and authorization modules.
- API routes and controllers.
- Database repositories.
- Payment and transaction logic.
- File upload and document processing.
- Security middleware.
- Application configuration.
- Business-critical backend services.

Exclusions should be documented and reviewed before adoption.

## 16. Reporting and Enforcement

The framework supports a staged enforcement model:

| Stage | Expected result |
|—|—|
| Dependency installation | Required packs resolve |
| Manifest validation | Pack configurations are valid |
| Query compilation | Custom queries compile |
| Database creation | Language extraction succeeds |
| Security analysis | Query execution completes |
| SARIF generation | Reports are generated |
| Baseline comparison | New findings are identified |
| Policy enforcement | Configured release decisions are applied |

A policy declaration is not equivalent to enforcement. Each stage must be implemented and executed by the CI/CD workflow.

## 17. Maintenance

Regular maintenance should include:

- CodeQL CLI compatibility review.
- Dependency and lockfile updates.
- Custom query regression testing.
- Query metadata review.
- Security baseline reconciliation.
- Exclusion policy review.
- False-positive analysis.
- SARIF upload verification.
- Workflow permission review.
- Release-policy verification.

## 18. Framework Status

**Framework structure:** Defined.

**Custom query implementation:** Documented in language-specific query packs.

**Dependency resolution:** Requires successful CLI installation and lockfile generation.

**Query compilation:** Requires validation against the installed CodeQL libraries.

**CI enforcement:** Requires successful workflow integration and execution.

**Security baseline:** Requires actual repository analysis findings.

No query pack should be considered production-validated solely because its manifest or documentation exists.

—

## 19. Ownership and Governance

**Owner:** MedOrbits Global Security Engineering  
**Policy:** MO-CODEQL-001  
**Classification:** Application Security  
**Framework:** MedOrbits Global CodeQL Security Framework

All material changes to query packs, dependency versions, security policies, baseline records, and enforcement workflows should be reviewed under repository security governance.

—

**MedOrbits Global — Secure Code. Reliable Systems.**
