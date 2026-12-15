
# MedOrbits Global — Python Security Queries

**Directory:** `.github/codeql/queries/customs/python/queries/`  
**Version:** 1.0.0  
**Language:** Python  
**Query pack:** `medorbits/python-security`

## 1. Purpose

This directory contains the core custom CodeQL security checks for the MedOrbits Python codebase.

The objective is to identify high-impact vulnerabilities with minimal query duplication and manageable CI execution.

## 2. Core Query Files

| File | Security coverage | Priority |
|—|—|—|
| `python-injection.ql` | Command injection, unsafe dynamic execution, and SQL injection patterns | Critical |
| `python-security-misconfiguration.ql` | Hardcoded credentials, unsafe deserialization, weak cryptographic settings, and insecure TLS configuration | High |

## 3. Detection Coverage

### `python-injection.ql`

Primary checks:

- OS command execution using potentially untrusted input.
- Unsafe dynamic code execution through `eval()` and `exec()`.
- SQL queries constructed through unsafe string interpolation.
- Potential injection paths from external input to sensitive operations.

### `python-security-misconfiguration.ql`

Primary checks:

- Hardcoded passwords, API keys, and access tokens.
- Unsafe `pickle` deserialization.
- Disabled TLS certificate verification.
- Weak or insecure cryptographic configuration.
- Insecure application security settings.

## 4. Security Engineering Requirements

- Prefer CodeQL standard data-flow libraries over text-only pattern matching.
- Model untrusted sources and security-sensitive sinks explicitly.
- Minimize false positives through appropriate precision and sanitization models.
- Never embed real credentials in query files or test fixtures.
- Keep query metadata and identifiers unique.
- Test every query against positive and negative examples.

## 5. Validation

From the repository root:

```bash
codeql pack install .github/codeql/queries/customs/python

codeql pack check .github/codeql/queries/customs/python

codeql query compile \
  .github/codeql/queries/customs/python/queries/python-injection.ql \
  —check-only

codeql query compile \
  .github/codeql/queries/customs/python/queries/python-security-misconfiguration.ql \
  —check-only
```

## 6. CI Integration

The Python query pack should be included in the MedOrbits CodeQL security workflow.

CI should:

1. Install the declared CodeQL pack dependencies.
2. Compile both custom queries.
3. Execute the queries against the Python CodeQL database.
4. Publish SARIF results.
5. Fail according to the repository’s configured security severity policy.

## 7. Maintenance Policy

- Keep this directory limited to the two core query files.
- Extend existing queries when adding related detection rules.
- Avoid creating separate files for minor variations of the same vulnerability.
- Review query compatibility whenever the CodeQL dependency changes.

—

**Policy:** MO-CODEQL-PYTHON-001  
**Owner:** MedOrbits Global Security Engineering  
**Status:** Query structure defined; implementation and compilation validation pending.
