# MedOrbits Global | JavaScript Security Queries

**Version:** 2.0.0  
**Language:** JavaScript / TypeScript  
**Engine:** CodeQL  
**Pack:** `medorbits/custom-javascript-security`  
**Classification:** Internal Security  
**Owner:** MedOrbits Global  
**Status:** Maintained

—

## 01. Purpose

The MedOrbits JavaScript Security Query Pack provides custom static
application security testing (SAST) coverage for JavaScript and
TypeScript applications.

It identifies potentially vulnerable code patterns, unsafe API usage,
sensitive credential exposure, and untrusted data flows.

The pack supplements established CodeQL security queries. It does not
replace the standard CodeQL security suites or application-level testing.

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

The test directories are the recommended structure. Create them as
individual query tests are implemented.

## 03. Query Inventory

| Query file | Query ID | Severity | Detection scope |
|—|—|—|—|
| command-injection.ql | medorbits/javascript-command-injection | Error | Untrusted input reaching command execution |
| hardcoded-secrets.ql | medorbits/javascript-hardcoded-secrets | Error | Credential-like literals and secret formats |
| insecure-deserialization.ql | medorbits/javascript-insecure-deserialization | Error | Potentially unsafe deserialization |
| path-traversal.ql | medorbits/javascript-path-traversal | Error | Untrusted filesystem path flows |
| prototype-pollution.ql | medorbits/javascript-prototype-pollution | Error | Prototype-sensitive property writes |
| unsafe-eval.ql | medorbits/javascript-unsafe-eval | Error | Dynamic JavaScript execution |
| unsafe-redirect.ql | medorbits/javascript-unsafe-redirect | Warning | Dynamically constructed redirect destinations |
| unsafe-regex.ql | medorbits/javascript-unsafe-regex | Warning | Potential ReDoS patterns and dynamic regexes |
| xss.ql | medorbits/javascript-xss | Error | Untrusted data reaching modeled DOM XSS sinks |

Severity describes the configured query reporting level. It does not
independently establish exploitability or business impact.

## 04. Detection Coverage

### 4.1 Command injection

Detects potentially unsafe flows into command execution APIs.

Security focus:
- Shell command construction.
- Untrusted command arguments.
- Unsafe execution APIs.
- Input validation and command argument separation.

### 4.2 Hardcoded secrets

Detects potential credential exposure through:
- API keys and access tokens.
- Password and client-secret assignments.
- Cloud and payment credential patterns.
- Private-key material.
- Credential-like object properties.

Pattern matching may produce false positives and cannot prove that a
credential is active.

### 4.3 Insecure deserialization

Reviews potentially unsafe deserialization operations involving:
- Node.js serialization APIs.
- `node-serialize`-style APIs.
- YAML deserialization methods.
- Externally controlled serialized input.

Library-specific behavior and configuration must be verified.

### 4.4 Path traversal

Uses the standard CodeQL path-injection model to investigate untrusted
data reaching filesystem operations.

Security focus:
- File reads and writes.
- File deletion.
- Stream creation.
- Path normalization and containment.

### 4.5 Prototype pollution

Reviews writes to prototype-sensitive properties:
- `__proto__`
- `constructor`
- `prototype`

Dynamic property keys and attacker-controlled object merging require
additional data-flow analysis.

### 4.6 Unsafe evaluation

Detects dynamic execution patterns:
- `eval()`
- `Function()`
- `new Function()`
- String-based `setTimeout()`.
- String-based `setInterval()`.

### 4.7 Unsafe redirects

Reviews dynamically constructed redirect destinations:
- Express-style `redirect()`.
- Browser location assignments.
- `location.href`.
- `location.assign()`.
- `location.replace()`.

Redirect destinations should be validated against explicit trusted
destination allowlists.

### 4.8 Unsafe regular expressions

Reviews:
- Nested quantifiers.
- Quantified groups containing alternation.
- Potentially ambiguous repetition.
- Dynamically constructed regular expressions.

Pattern-based findings require further analysis to establish actual
catastrophic backtracking risk.

### 4.9 Cross-site scripting

Uses CodeQL’s standard DOM-based XSS data-flow model.

Security focus:
- Untrusted data sources.
- Browser DOM execution sinks.
- Source-to-sink path investigation.
- Context-aware output encoding and sanitization.

## 05. Query Requirements

Every production query must include:

- A unique and stable query ID.
- Valid CodeQL query metadata.
- Correct query kind (`problem` or `path-problem`).
- Appropriate severity and precision.
- Accurate vulnerability description.
- Actionable remediation guidance.
- Positive and negative test cases.
- Compatibility with the pinned CodeQL dependencies.

Path-problem queries must provide valid source-to-sink path information
using the appropriate library path graph.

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

Each query test should include:

1. At least one positive vulnerability example.
2. At least one negative safe-code example.
3. Expected query results.
4. Regression coverage for previously fixed false positives.
5. Relevant JavaScript and TypeScript syntax where supported.

Do not use real credentials in test fixtures. Use synthetic test values.

## 07. Installation and Validation

Run commands from the repository root.

### Install dependencies

```bash
codeql pack install \
  .github/codeql/queries/customs/javascript
```

### Check the query pack

```bash
codeql pack check \
  .github/codeql/queries/customs/javascript
```

### Compile the complete query directory

```bash
codeql query compile \
  .github/codeql/queries/customs/javascript/queries/
```

### Run query tests

```bash
codeql test run \
  .github/codeql/queries/customs/javascript/tests/
```

### Format query files

```bash
codeql query format \
  .github/codeql/queries/customs/javascript/queries/
```

Use the CodeQL CLI version and dependency versions approved for the
repository. Confirm command compatibility with that CLI release.

## 08. Database Analysis

Create a JavaScript database:

```bash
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

Ensure the output directory exists before analysis.

## 09. Security Governance

The following governance rules apply:

- Prefer established CodeQL libraries and supported data-flow APIs.
- Avoid duplicating standard CodeQL security queries without a documented reason.
- Never suppress confirmed vulnerabilities without documented justification.
- Review findings before changing security baselines.
- Keep test fixtures synthetic.
- Validate custom queries before production deployment.
- Review query precision and false-positive rates.
- Pin and review CodeQL dependencies.
- Preserve SARIF results as security-analysis artifacts.
- Record material query changes in version control.

## 10. Known Limitations

Custom query coverage is dependent on:
- CodeQL library capabilities and versions.
- Source and sink models.
- Application-specific APIs.
- Dynamic language behavior.
- Framework-specific sanitization and validation.
- Query implementation and test coverage.

Pattern-based queries are not substitutes for complete taint analysis.
A finding should be investigated before classifying it as exploitable.

## 11. Release Acceptance Criteria

A query pack release should not be considered production-ready until:

- All nine query files compile.
- Query metadata is valid.
- Positive and negative tests pass.
- Path-problem queries produce valid paths.
- No unintended duplicate query IDs exist.
- Dependencies are installed and locked.
- SARIF generation succeeds.
- Findings have been reviewed for false positives.
- Security governance requirements are satisfied.

## 12. Maintenance

Review the pack when:
- CodeQL library versions change.
- New application frameworks are introduced.
- New security vulnerabilities are identified.
- Existing query tests expose regressions.
- Security standards or repository policies change.

—

**Owner:** MedOrbits Global  
**Classification:** Internal Security  
**Version:** 2.0.0  
**Status:** Maintained
