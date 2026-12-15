
# MedOrbits Global | JavaScript Security Queries

**Version:** 1.0.0  
**Language:** JavaScript / TypeScript  
**Engine:** CodeQL  
**Pack:** `medorbits/custom-javascript-security`

## 01. Purpose

Detect application-level security vulnerabilities across MedOrbits JavaScript and TypeScript code.

## 02. Directory Structure

```text
queries/
├── README.md
├── command-injection.ql
├── hardcoded-secrets.ql
├── insecure-deserialization.ql
├── path-traversal.ql
├── prototype-pollution.ql
├── unsafe-eval.ql
├── unsafe-redirect.ql
├── unsafe-regex.ql
└── xss.ql
```

## 03. Detection Coverage

- Command and code injection.
- Hardcoded credentials and secrets.
- Insecure deserialization.
- Path traversal and filesystem exposure.
- Prototype pollution.
- Unsafe `eval()` and dynamic execution.
- Open redirects.
- Regular-expression denial of service.
- Cross-site scripting (XSS).

## 04. Query Requirements

Every query must include:

- Unique query ID.
- Valid CodeQL metadata.
- Security category and severity.
- Accurate vulnerability description.
- Remediation guidance.
- Positive and negative test cases.

## 05. Validation

```bash
codeql pack install .github/codeql/queries/customs/javascript
codeql pack check .github/codeql/queries/customs/javascript
codeql query compile .github/codeql/queries/customs/javascript/queries/
```

Run query tests:

```bash
codeql test run .github/codeql/queries/customs/javascript/tests/
```

## 06. Security Governance

- Prefer established CodeQL libraries and data-flow APIs.
- Avoid duplicating standard security queries.
- Never suppress confirmed vulnerabilities without documented justification.
- Review findings before changing security baselines.
- Validate custom queries before production deployment.

**Owner:** MedOrbits Global  
**Classification:** Internal Security  
**Status:** Maintained
