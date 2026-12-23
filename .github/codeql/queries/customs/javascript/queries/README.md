# MedOrbits Global | JavaScript Security Queries

**Directory:** `.github/codeql/queries/customs/javascript/queries/`  
**Version:** 2.1.0  
**Project version:** 3.2.3  
**Language:** JavaScript / TypeScript  
**Engine:** CodeQL  
**Pack:** `medorbits/custom-javascript-security`  
**Policy:** MO-CODEQL-JAVASCRIPT-001  
**Classification:** Internal Security  
**Owner:** MedOrbits Global Security Engineering  
**Status:** Maintained

—

## 01. Purpose

This directory contains custom CodeQL security queries for JavaScript and TypeScript applications.

The queries identify potentially vulnerable data flows, unsafe API usage, insecure configurations and security-sensitive operations.

The pack supplements standard CodeQL security suites. It does not replace dependency auditing, secret scanning, dynamic testing or application security reviews.

## 02. Directory Structure

```text
javascript/
├── qlpack.yml
├── queries/
│   ├── README.md
│   ├── command-injection.ql
│   ├── hardcoded-secrets.ql
│   ├── insecure-deserialization.ql
│   ├── path-traversal.ql
│   ├── prototype-pollution.ql
│   ├── unsafe-eval.ql
│   ├── unsafe-redirect.ql
│   ├── unsafe-regex.ql
│   └── xss.ql
└── tests/
    ├── README.md
    ├── command-injection/
    ├── hardcoded-secrets/
    ├── insecure-deserialization/
    ├── path-traversal/
    ├── prototype-pollution/
    ├── unsafe-eval/
    ├── unsafe-redirect/
    ├── unsafe-regex/
    └── xss/
```

The test directory structure is recommended. Individual test fixtures and expected results must be added and validated before the corresponding query is considered tested.

## 03. Query Inventory

| Query file | Query ID | Configured severity | Primary coverage |
|—|—|—|—|
| `command-injection.ql` | `medorbits/javascript-command-injection` | Error | Untrusted data reaching command execution |
| `hardcoded-secrets.ql` | `medorbits/javascript-hardcoded-secrets` | Error | Hardcoded credential flows |
| `insecure-deserialization.ql` | `medorbits/javascript-insecure-deserialization` | Warning | Unsafe deserialization flows |
| `path-traversal.ql` | `medorbits/javascript-path-traversal` | Error | Untrusted filesystem path flows |
| `prototype-pollution.ql` | `medorbits/javascript-prototype-pollution` | Error | Vulnerable deep-merge operations |
| `unsafe-eval.ql` | `medorbits/javascript-unsafe-eval` | Error | Dynamic code evaluation |
| `unsafe-redirect.ql` | `medorbits/javascript-unsafe-redirect` | Warning | Untrusted server-side redirect destinations |
| `unsafe-regex.ql` | `medorbits/javascript-unsafe-regex` | Error | Regular-expression injection |
| `xss.ql` | `medorbits/javascript-xss` | Error | Untrusted data reaching modeled XSS sinks |

Severity represents query metadata, not confirmed exploitability or business impact.

## 04. Detection Coverage

### 4.1 Command injection

Uses the standard CodeQL command-injection data-flow model.

Security focus:

- Untrusted command construction.
- Shell command execution.
- Unsafe process execution.
- Command argument validation.

Recommended controls:

- Prefer `execFile()` or `spawn()` with argument arrays.
- Keep shell execution disabled.
- Validate command arguments.
- Avoid concatenating untrusted input into shell commands.

### 4.2 Hardcoded secrets

Uses the standard CodeQL hardcoded-credential model.

Security focus:

- Constant values reaching credential-sensitive locations.
- Potential hardcoded credentials.
- Credential exposure through sensitive operations.

Limitations:

- Does not detect every secret format.
- Does not establish whether a credential is active.
- Does not replace repository-history scanning.

Use GitHub Secret Scanning and push protection where available. Rotate credentials confirmed to be exposed.

### 4.3 Insecure deserialization

Uses the standard CodeQL unsafe-deserialization data-flow model.

Security focus:

- Untrusted data reaching modeled deserialization operations.
- Unsafe object reconstruction.
- Potentially dangerous serialized input.

Additional library-specific deserialization APIs may require custom models.

### 4.4 Path traversal

Uses the standard CodeQL path-injection model.

Security focus:

- Untrusted filesystem paths.
- File access and path construction.
- Potential directory traversal.
- Unsafe path handling.

Resolve paths against trusted base directories and verify containment. Account for symbolic links and filesystem race conditions.

### 4.5 Prototype pollution

Uses the standard CodeQL prototype-pollution model.

Current query focus:

- Untrusted objects reaching vulnerable deep-merge operations.

Additional recommended coverage:

- Prototype-sensitive property assignment.
- Computed property keys.
- Unsafe recursive object copying.
- Custom merge utilities.

Do not assume the current query detects every prototype-pollution pattern.

### 4.6 Unsafe evaluation

Uses the standard CodeQL code-injection model.

Security focus:

- `eval()` and other modeled dynamic evaluation sinks.
- Untrusted data reaching dynamic JavaScript execution.
- Potential arbitrary code execution.

Prefer safe data parsing and explicit allowlisted operations.

### 4.7 Unsafe redirects

Uses the standard server-side URL redirect model.

Security focus:

- Untrusted redirect destinations.
- Server-side redirect operations.
- Potential external redirection.

This query does not independently cover every browser-side navigation operation.

Validate redirect destinations against explicit trusted-origin allowlists.

### 4.8 Unsafe regular expressions

Uses the standard regular-expression injection model.

Security focus:

- Untrusted input used in dynamic regular-expression construction.
- Potential modification of regular-expression behavior.

This query does not independently establish catastrophic backtracking or complete ReDoS coverage.

Enable dedicated ReDoS analysis, including the standard `js/polynomial-redos` query.

### 4.9 Cross-site scripting

Uses the standard CodeQL JavaScript XSS data-flow model.

Security focus:

- Untrusted data sources.
- Browser-side HTML and DOM injection sinks.
- Source-to-sink investigation.
- Context-sensitive output handling.

Prefer `textContent` for plain text and maintained HTML sanitization libraries when HTML rendering is necessary.

## 05. Query Engineering Standards

Every production query must include:

- Unique and stable query ID.
- Valid CodeQL metadata.
- Supported query kind.
- Defensible severity and precision.
- Accurate vulnerability description.
- Actionable remediation guidance.
- Positive and negative regression fixtures.
- Compatible CodeQL library dependencies.

### Data-flow requirements

- Prefer established CodeQL security libraries.
- Identify relevant sources and sinks.
- Model sanitizers accurately.
- Avoid unnecessary global data-flow calculations.
- Document trust boundaries.
- Avoid leaking sensitive values in findings.

### Path-query requirements

Every `path-problem` query must implement a compatible path graph, source and sink nodes, and valid path-result selection.

Successful compilation alone does not establish path accuracy.

## 06. Query Testing

Recommended test structure:

```text
tests/
├── command-injection/
│   ├── test.js
│   └── test.expected
├── hardcoded-secrets/
│   ├── test.js
│   └── test.expected
├── insecure-deserialization/
│   ├── test.js
│   └── test.expected
├── path-traversal/
│   ├── test.js
│   └── test.expected
├── prototype-pollution/
│   ├── test.js
│   └── test.expected
├── unsafe-eval/
│   ├── test.js
│   └── test.expected
├── unsafe-redirect/
│   ├── test.js
│   └── test.expected
├── unsafe-regex/
│   ├── test.js
│   └── test.expected
└── xss/
    ├── test.js
    └── test.expected
```

Each test should contain:

1. Positive vulnerability examples.
2. Negative safe-code examples.
3. Expected query results.
4. Regression cases for previously corrected false positives.
5. Relevant JavaScript and TypeScript syntax.

Use synthetic credentials and test values only.

## 07. Installation and Validation

Run commands from the repository root.

### Install dependencies

```bash
codeql pack install \
  .github/codeql/queries/customs/javascript
```

### Validate the pack

```bash
codeql pack check \
  .github/codeql/queries/customs/javascript
```

### Compile all queries

```bash
codeql pack compile \
  .github/codeql/queries/customs/javascript
```

Alternatively:

```bash
codeql query compile \
  .github/codeql/queries/customs/javascript/queries/
```

### Run regression tests

```bash
codeql test run \
  .github/codeql/queries/customs/javascript/tests/
```

### Format queries

```bash
codeql query format \
  .github/codeql/queries/customs/javascript/queries/
```

Use the repository-approved CodeQL CLI version. Confirm command compatibility against the installed CLI.

## 08. Database Analysis

Create a JavaScript database:

```bash
mkdir -p codeql-db codeql-results

codeql database create codeql-db/javascript \
  —language=javascript \
  —source-root=.
```

Analyze using the custom query directory:

```bash
codeql database analyze codeql-db/javascript \
  .github/codeql/queries/customs/javascript/queries/ \
  —format=sarif-latest \
  —output=codeql-results/javascript-security.sarif
```

Ensure the database and output directories are excluded from inappropriate source-control commits.

The workflow must explicitly reference this query pack or query directory. Merely storing the query files does not execute them.

## 09. Standard Query Complementarity

Custom queries should complement established CodeQL security coverage.

Recommended standard analyses include:

| Security area | Standard analysis |
|—|—|
| Command injection | JavaScript command injection queries |
| Secrets | GitHub Secret Scanning |
| Deserialization | Unsafe deserialization |
| Path traversal | Path injection |
| Prototype pollution | Prototype-polluting merge and assignment analyses |
| Dynamic evaluation | Code injection and unsafe dynamic method access |
| Redirects | Server-side and client-side URL redirection |
| Regular expressions | Regex injection and polynomial ReDoS |
| XSS | DOM and server-side XSS analyses where applicable |

Review overlapping findings before introducing duplicate custom alerts.

## 10. Security Governance

- Never suppress confirmed vulnerabilities without documented justification.
- Review findings before modifying security baselines.
- Keep fixtures synthetic.
- Validate queries before production enforcement.
- Review precision and false-positive rates.
- Pin and review CodeQL dependencies.
- Preserve SARIF results according to repository evidence policy.
- Record material query changes in version control.
- Rotate exposed credentials.
- Track accepted risks with owners and expiry dates.

## 11. Known Limitations

Coverage depends on:

- CodeQL library and CLI versions.
- Accuracy of source, sink and sanitizer models.
- Application-specific APIs.
- Framework behavior.
- Dynamic language semantics.
- Regression test quality.

Pattern-based detection cannot establish exploitability by itself.

Custom query results require security review before remediation classification.

## 12. Release Acceptance Criteria

A query pack release must not be considered production-ready until:

- All nine query files compile.
- Metadata validation succeeds.
- Positive and negative fixtures pass.
- Path-problem queries produce valid paths.
- Query IDs are unique.
- Dependencies install successfully.
- SARIF generation succeeds.
- Findings are reviewed for false positives.
- Standard-query duplication is assessed.
- Security governance requirements are satisfied.

## 13. Implementation Status

| Component | Status |
|—|—|
| Nine query files authored | Documented |
| Query compilation | Pending |
| Metadata validation | Pending |
| Positive regression fixtures | Required |
| Negative regression fixtures | Required |
| Path-result validation | Pending |
| SARIF validation | Pending |
| CI integration | Pending |
| Production enforcement | Pending |

Update these statuses only when supported by actual execution evidence.

## 14. Maintenance

Review the pack when:

- CodeQL libraries or CLI versions change.
- New frameworks or application APIs are introduced.
- Security vulnerabilities require additional coverage.
- Regression tests expose detection failures.
- Security policies change.
- Standard CodeQL queries introduce overlapping coverage.

—

**Owner:** MedOrbits Global Security Engineering  
**Policy:** MO-CODEQL-JAVASCRIPT-001  
**Classification:** Internal Security  
**Version:** 2.1.0  
**Status:** Maintained

**Security principle:** Identify dangerous data flows, protect trust boundaries, use secure APIs and maintain reproducible security analysis throughout the software development lifecycle.
