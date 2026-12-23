# MedOrbits Global — CodeQL Security Framework

**Directory:** `.github/codeql/`  
**Version:** 2.1.0  
**Project version:** 3.2.3  
**Policy:** MO-CODEQL-001  
**Classification:** Application Security  
**Framework:** GitHub CodeQL  
**Owner:** MedOrbits Global Security Engineering  
**Status:** Maintained

—

## 01. Purpose

The MedOrbits Global CodeQL Security Framework provides centralized Static Application Security Testing (SAST) across the repository.

It combines standard CodeQL security queries with project-specific security query packs to identify vulnerabilities in application code, backend services, APIs, integrations and automation workflows.

The framework establishes a consistent structure for:

- Query-pack management.
- Security query compilation and validation.
- Dependency management and lockfile generation.
- Vulnerability detection.
- SARIF reporting.
- Security baseline management.
- CI/CD security enforcement.
- Security findings governance.

Custom query packs supplement standard CodeQL analysis. They must not unnecessarily duplicate existing built-in detections.

## 02. Supported Languages

| Language | CodeQL extractor | Central query pack | Custom query pack |
|—|—|—|—|
| JavaScript | `javascript` | `medorbits/javascript-security` | `medorbits/custom-javascript-security` |
| TypeScript | `javascript` | `medorbits/javascript-security` | `medorbits/custom-javascript-security` |
| Python | `python` | `medorbits/python-security-queries` | `medorbits/python-security` |
| GitHub Actions | `actions` | Standard Actions queries | `medorbits/custom-actions-security` |

JavaScript and TypeScript are analyzed through the JavaScript CodeQL extractor.

Python is analyzed through the Python CodeQL extractor.

GitHub Actions workflow analysis uses the supported Actions extractor and Actions query libraries.

JavaScript or TypeScript implementations of custom GitHub Actions are analyzed separately through the JavaScript extractor.

## 03. Security Coverage

The framework is designed to cover the following security categories.

### 3.1 Injection vulnerabilities

- OS command injection.
- SQL injection.
- Unsafe dynamic code execution.
- Untrusted shell interpolation.
- Expression injection in GitHub Actions.
- Regular-expression injection.

### 3.2 Credential and information exposure

- Hardcoded credentials.
- Exposed API tokens.
- Embedded private keys.
- Sensitive configuration values.
- Insecure credential handling.

GitHub Secret Scanning should complement CodeQL for broader credential detection, including repository history.

### 3.3 Application security

- Insecure deserialization.
- Path traversal.
- Prototype pollution.
- Unsafe redirects.
- Cross-site scripting (XSS).
- Regular-expression injection.
- Potential ReDoS.
- Security misconfiguration.
- Unsafe filesystem operations.

### 3.4 GitHub Actions security

- Unpinned third-party actions.
- Insecure pull-request workflows.
- Unsafe shell interpolation.
- Workflow permission weaknesses.
- Hardcoded credentials in workflow scripts.
- Expression injection.

**Coverage limitation:** These are intended detection categories, not a guarantee that every vulnerability is detected. Actual coverage depends on query implementation, data-flow models, framework support, dependency compatibility and successful compilation.

## 04. Directory Structure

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
                └── README.md
```

This is the documented target structure. Verify actual files, directories and lockfiles before treating every listed component as implemented.

## 05. Query Pack Inventory

### 5.1 JavaScript and TypeScript

**Central pack directory:**

```text
.github/codeql/packs/javascript/
```

**Pack identifier:**

```text
medorbits/javascript-security
```

**Custom pack directory:**

```text
.github/codeql/queries/customs/javascript/
```

**Pack identifier:**

```text
medorbits/custom-javascript-security
```

Custom query inventory:

| Query | Primary coverage |
|—|—|
| `command-injection.ql` | Command injection |
| `hardcoded-secrets.ql` | Hardcoded credential flows |
| `insecure-deserialization.ql` | Unsafe deserialization |
| `path-traversal.ql` | Filesystem path injection |
| `prototype-pollution.ql` | Vulnerable deep-merge operations |
| `unsafe-eval.ql` | Dynamic code evaluation |
| `unsafe-redirect.ql` | Server-side unsafe redirects |
| `unsafe-regex.ql` | Regular-expression injection |
| `xss.ql` | Cross-site scripting |

The unsafe-regex query is not a complete ReDoS detector. Enable dedicated ReDoS analysis separately.

### 5.2 Python

**Central pack directory:**

```text
.github/codeql/packs/python/
```

**Pack identifier:**

```text
medorbits/python-security-queries
```

**Custom pack directory:**

```text
.github/codeql/queries/customs/python/
```

**Pack identifier:**

```text
medorbits/python-security
```

Custom query inventory:

| Query | Primary coverage |
|—|—|
| `python-injection.ql` | Command, SQL and dynamic code injection |
| `python-security-misconfiguration.ql` | Selected insecure security-sensitive API configurations |

The misconfiguration query’s documented detection scope must remain aligned with its actual implementation. Do not claim pickle, weak hashing or additional TLS detection until those rules are implemented and tested.

### 5.3 GitHub Actions

**Custom pack directory:**

```text
.github/codeql/queries/customs/actions/
```

**Pack identifier:**

```text
medorbits/custom-actions-security
```

Custom query inventory:

| Query | Primary coverage |
|—|—|
| `workflow-permissions.ql` | Workflow permission weaknesses |
| `expression-injection.ql` | Unsafe expression interpolation |
| `unsafe-shell-interpolation.ql` | Untrusted shell interpolation |
| `hardcoded-credentials.ql` | Credential exposure patterns |
| `unpinned-actions.ql` | Mutable third-party action references |
| `insecure-pull-request-workflow.ql` | Insecure pull-request workflow patterns |

These queries must use the Actions language and compatible Actions library abstractions. JavaScript AST queries must not be placed in the Actions-language pack.

## 06. Installation and Dependency Management

Check the installed CodeQL CLI:

```bash
codeql version
```

Install central JavaScript and Python pack dependencies:

```bash
codeql pack install \
  .github/codeql/packs/javascript

codeql pack install \
  .github/codeql/packs/python
```

Install custom query-pack dependencies:

```bash
codeql pack install \
  .github/codeql/queries/customs/javascript

codeql pack install \
  .github/codeql/queries/customs/python

codeql pack install \
  .github/codeql/queries/customs/actions
```

### Dependency policy

- Use compatible CodeQL library dependencies.
- Avoid wildcard dependency constraints in production.
- Generate lockfiles using the CodeQL CLI.
- Commit generated lockfiles where required by the pack workflow.
- Review dependency changes.
- Do not invent resolved versions or dependency hashes.
- Validate compatibility after CodeQL upgrades.

Use the lockfile name generated by the selected CodeQL CLI. Do not manually create or rename lockfiles based on assumptions.

## 07. Query Validation and Compilation

### Validate central packs

```bash
codeql pack check \
  .github/codeql/packs/javascript

codeql pack check \
  .github/codeql/packs/python
```

### Validate custom packs

```bash
codeql pack check \
  .github/codeql/queries/customs/javascript

codeql pack check \
  .github/codeql/queries/customs/python

codeql pack check \
  .github/codeql/queries/customs/actions
```

### Compile custom packs

```bash
codeql pack compile \
  .github/codeql/queries/customs/javascript

codeql pack compile \
  .github/codeql/queries/customs/python

codeql pack compile \
  .github/codeql/queries/customs/actions
```

### Run regression tests

```bash
codeql test run \
  .github/codeql/queries/customs/javascript/tests

codeql test run \
  .github/codeql/queries/customs/python/tests

codeql test run \
  .github/codeql/queries/customs/actions/tests
```

### Resolve central security suites

```bash
codeql resolve queries \
  .github/codeql/packs/javascript/suites/security.qls

codeql resolve queries \
  .github/codeql/packs/python/suites/security.qls
```

Compilation and suite resolution must succeed before the relevant packs are approved for production analysis.

A successful compilation does not prove detection accuracy. Regression testing remains mandatory.

## 08. CodeQL Configuration

The centralized native configuration is:

```text
.github/codeql/codeql-config.yml
```

It references:

- GitHub-maintained `security-extended` queries.
- The custom JavaScript pack.
- The custom Python pack.
- The custom GitHub Actions pack.

The configuration and workflow must agree on the languages being analyzed.

TypeScript is included through the JavaScript extractor. GitHub Actions workflow analysis requires the Actions language to be enabled in the workflow.

Native CodeQL configuration must remain separate from custom MedOrbits governance files.

## 09. CodeQL Database Creation

Create the reporting directories:

```bash
mkdir -p codeql-db codeql-results
```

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

### GitHub Actions

GitHub Actions workflow analysis must use a CodeQL CLI and workflow configuration that support the Actions extractor.

The Actions language must be enabled in the analysis workflow. Do not assume that JavaScript database creation also analyzes workflow YAML.

Database creation must use the correct language extractor and repository source root.

## 10. Security Analysis and SARIF Reporting

### Central JavaScript suite

```bash
codeql database analyze codeql-db/javascript \
  .github/codeql/packs/javascript/suites/security.qls \
  —format=sarif-latest \
  —output=codeql-results/javascript-standard.sarif
```

### Custom JavaScript pack

```bash
codeql database analyze codeql-db/javascript \
  .github/codeql/queries/customs/javascript \
  —format=sarif-latest \
  —output=codeql-results/javascript-custom.sarif
```

### Central Python suite

```bash
codeql database analyze codeql-db/python \
  .github/codeql/packs/python/suites/security.qls \
  —format=sarif-latest \
  —output=codeql-results/python-standard.sarif
```

### Custom Python pack

```bash
codeql database analyze codeql-db/python \
  .github/codeql/queries/customs/python \
  —format=sarif-latest \
  —output=codeql-results/python-custom.sarif
```

### GitHub Actions custom analysis

Execute the Actions pack through the supported Actions-language database analysis workflow:

```bash
codeql database analyze codeql-db/actions \
  .github/codeql/queries/customs/actions \
  —format=sarif-latest \
  —output=codeql-results/actions-custom.sarif
```

The Actions database must first be created successfully using the supported Actions extractor.

### Reporting requirements

- Preserve SARIF reports as CI artifacts.
- Validate SARIF output.
- Review duplicate results from standard and custom suites.
- Upload supported reports to GitHub Code Scanning using appropriate permissions.
- Keep security results separate from application logs containing sensitive information.

## 11. CI/CD Integration

The repository’s centralized CodeQL workflow should implement the following stages:

1. Check out repository source code.
2. Set up a compatible CodeQL CLI.
3. Initialize language-specific databases.
4. Install query-pack dependencies.
5. Validate query-pack manifests.
6. Compile custom security queries.
7. Run mandatory regression tests.
8. Resolve and execute standard security suites.
9. Execute custom query packs.
10. Generate SARIF reports.
11. Upload supported SARIF reports.
12. Compare findings against approved baselines.
13. Apply configured severity and release policies.
14. Retain analysis artifacts and execution logs.

### Workflow requirements

- Enable JavaScript, Python and Actions analysis as appropriate.
- Use least-privilege workflow permissions.
- Fail on invalid pack configuration.
- Fail on mandatory compilation and regression errors.
- Preserve SARIF evidence.
- Avoid treating heuristic matches as confirmed vulnerabilities without review.
- Apply documented security enforcement thresholds.

Workflow permissions and branch-protection requirements must also be configured in GitHub repository settings.

## 12. Security Policies

| Policy file | Responsibility |
|—|—|
| `policies/languages.yml` | Language and query-pack policy |
| `policies/paths-ignore.yml` | Repository exclusion policy |
| `policies/security-severity.yml` | Internal severity and enforcement policy |
| `baselines/baseline.json` | Security baseline and finding records |

These files contain MedOrbits-specific policy definitions.

They are not automatically interpreted by CodeQL merely because they exist in the repository. A workflow or policy-validation script must explicitly load and enforce their contents.

The native CodeQL configuration remains:

```text
.github/codeql/codeql-config.yml
```

Keep native CodeQL configuration separate from custom MedOrbits governance schemas.

## 13. Security Baseline Management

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

Baseline comparison and enforcement require an implemented workflow or validation tool.

## 14. Query Development Standards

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
10. Compile successfully against supported dependency versions.

Path-problem queries must use valid source, sink, path graph and flow definitions for their actual CodeQL library version.

Regex-based or syntax-only heuristics must not be described as comprehensive taint analysis.

## 15. Dependency and Lockfile Policy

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

to resolve dependencies and generate or update the appropriate lockfile.

## 16. Security Exclusions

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

Generated files, third-party dependencies and caches may be excluded where appropriate.

Review exclusions before release to ensure that security-sensitive source code remains analyzable.

## 17. Reporting and Enforcement

The framework supports a staged enforcement model:

| Stage | Expected result |
|—|—|
| Dependency installation | Required packs resolve |
| Manifest validation | Pack configurations are valid |
| Query compilation | Custom queries compile |
| Regression testing | Expected results are verified |
| Database creation | Language extraction succeeds |
| Security analysis | Query execution completes |
| SARIF generation | Reports are generated |
| Baseline comparison | New findings are identified |
| Policy enforcement | Configured release decisions are applied |

A policy declaration is not equivalent to enforcement. Each stage must be implemented and executed by the CI/CD workflow.

## 18. Maintenance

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
- Standard and custom query overlap review.

## 19. Framework Status

| Component | Status |
|—|—|
| Framework documentation | Defined |
| Central JavaScript pack | Existing architecture; validation required |
| Central Python pack | Existing architecture; validation required |
| Custom JavaScript pack | Authored; compilation pending |
| Custom Python pack | Authored; compilation pending |
| Custom Actions pack | Documented; Actions query validation pending |
| Native CodeQL configuration | Authored; workflow validation pending |
| Dependency lockfiles | Require CLI verification |
| Regression fixtures | Required |
| SARIF generation | Requires execution |
| Baseline enforcement | Requires implementation verification |
| Production enforcement | Pending evidence and approval |

No query pack should be considered production-validated solely because its manifest or documentation exists.

—

## 20. Ownership and Governance

**Owner:** MedOrbits Global Security Engineering  
**Policy:** MO-CODEQL-001  
**Classification:** Application Security  
**Framework:** MedOrbits Global CodeQL Security Framework  
**Version:** 2.1.0  
**Status:** Maintained

All material changes to query packs, dependency versions, security policies, baseline records and enforcement workflows should be reviewed under repository security governance.

—

**MedOrbits Global — Secure Code. Reliable Systems.**
