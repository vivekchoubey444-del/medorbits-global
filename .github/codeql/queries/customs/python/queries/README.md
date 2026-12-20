# MedOrbits Global — Python Security Queries

**Directory:** `.github/codeql/queries/customs/python/queries/`  
**Version:** 2.0.0  
**Language:** Python  
**Query pack:** `medorbits/python-security`  
**Policy:** MO-CODEQL-PYTHON-001  
**Classification:** Application Security  
**Owner:** MedOrbits Global Security Engineering  
**Status:** Maintained

—

## 01. Purpose

This directory contains the core custom CodeQL security checks for the MedOrbits Python codebase.

The objective is to identify exploitable application vulnerabilities, unsafe API usage, insecure cryptographic configurations and potentially dangerous data flows.

The query suite complements standard CodeQL Python security queries while minimizing duplicate findings and unnecessary CI execution overhead.

### Security objectives

- Detect command and SQL injection.
- Identify unsafe dynamic code execution.
- Detect insecure deserialization.
- Identify TLS certificate verification bypasses.
- Detect weak cryptographic algorithms.
- Identify security-sensitive API misconfigurations.
- Maintain actionable and reproducible findings.

—

## 02. Core Query Inventory

| File | Security coverage | Priority |
|—|—|—|
| `python-injection.ql` | Command injection, SQL injection and dynamic code injection | Critical |
| `python-security-misconfiguration.ql` | Unsafe deserialization, TLS verification bypasses and weak hashing | High |

**Current query count:** 2

Priority represents internal remediation urgency, not a guaranteed CodeQL severity classification.

—

## 03. Detection Coverage

### 3.1 python-injection.ql

**Query ID:** `medorbits/python-injection`

**Query kind:** Problem

**Severity:** Error

**Precision:** High

Detects potentially dangerous flows involving untrusted data and sensitive execution operations.

#### Primary detection areas

- Operating-system command injection.
- SQL injection.
- Dynamic code execution.
- Unsafe `eval()` usage.
- Unsafe `exec()` usage.
- Potentially attacker-controlled command arguments.
- Unsafe SQL statement construction.
- External input reaching sensitive execution sinks.

#### Security requirements

- Prefer `subprocess.run()` with argument arrays.
- Keep `shell=False`.
- Use parameterized SQL queries.
- Avoid dynamic execution of untrusted input.
- Validate external input against strict allowlists.
- Apply context-appropriate sanitization.

#### Recommended implementation

```python
import subprocess

def execute_command(user_argument: str) -> None:
    subprocess.run(
        [“example-command”, user_argument],
        shell=False,
        check=True,
        capture_output=True,
        text=True,
    )
```

For database operations:

```python
cursor.execute(
    “SELECT * FROM users WHERE id = %s”,
    (user_id,)
)
```

Adapt parameter placeholders to the database driver being used.

—

### 3.2 python-security-misconfiguration.ql

**Query ID:** `medorbits/python-security-misconfiguration`

**Query kind:** Problem

**Severity:** Warning

**Precision:** Medium

Detects potentially unsafe Python security-sensitive API configurations.

#### Primary detection areas

- Unsafe pickle deserialization.
- Unsafe YAML deserialization.
- Unverified SSL context construction.
- Disabled HTTP certificate verification.
- MD5 hashing.
- SHA-1 hashing.
- Insecure SSL configuration.
- Potentially unsafe deserialization APIs.

#### Security requirements

- Never deserialize untrusted pickle data.
- Prefer `yaml.safe_load()` for untrusted YAML.
- Require certificate verification.
- Require hostname verification.
- Avoid insecure TLS configurations.
- Use modern cryptographic algorithms.
- Review weak hashing according to its security context.

#### Recommended implementation

```python
import hashlib
import ssl
import yaml

# Safe YAML deserialization
data = yaml.safe_load(untrusted_yaml)

# Modern cryptographic hashing
digest = hashlib.sha256(payload).hexdigest()

# Verified TLS context
context = ssl.create_default_context()
context.check_hostname = True
context.verify_mode = ssl.CERT_REQUIRED
```

—

## 04. Security Engineering Standards

Every Python security query must follow these standards.

### Query architecture

1. Prefer standard CodeQL security libraries.
2. Use source-to-sink analysis for injection vulnerabilities.
3. Identify attacker-controlled sources.
4. Identify security-sensitive sinks.
5. Model approved sanitizers.
6. Avoid relying exclusively on regular expressions.
7. Resolve API ownership where possible.
8. Document assumptions and trust boundaries.
9. Avoid duplicate standard CodeQL findings.
10. Maintain query execution performance.

### Data-flow sources

Potentially untrusted sources include:

- HTTP request parameters.
- Request bodies.
- Uploaded files.
- Environment variables.
- Command-line arguments.
- External API responses.
- Database values originating from untrusted input.
- Message queues.
- Webhook payloads.

### Security-sensitive sinks

Potential sinks include:

- Shell execution.
- SQL execution.
- Dynamic Python evaluation.
- File operations.
- Deserialization.
- HTTP response rendering.
- Network request construction.

### Sanitization requirements

Sanitization must be appropriate for the target execution context.

Generic escaping must not be considered universally safe.

—

## 05. Query Metadata Requirements

Every query must contain valid metadata.

Example:

```ql
/**
 * @name Potential Python security vulnerability
 * @description Detects a potentially dangerous data flow.
 * @kind problem
 * @problem.severity error
 * @security-severity 9.0
 * @precision high
 * @id medorbits/python-example
 */
```

Requirements:

- Unique query identifier.
- Accurate query description.
- Supported query kind.
- Appropriate severity.
- Defensible precision.
- Security category where applicable.
- Actionable remediation message.

Use `@kind path-problem` only when the query implements the required path graph and path-result structure.

—

## 06. Testing Requirements

Each query must have positive and negative test coverage.

### Positive tests

For `python-injection.ql`:

- Untrusted data reaching shell execution.
- Untrusted data reaching SQL execution.
- External input reaching dynamic code execution.

For `python-security-misconfiguration.ql`:

- Unsafe pickle loading.
- Unsafe YAML loading.
- Disabled TLS verification.
- Unverified SSL context construction.
- Weak cryptographic hash usage.

### Negative tests

- Parameterized SQL.
- Safe subprocess argument arrays.
- Proper input validation.
- Safe YAML loading.
- Verified TLS contexts.
- Modern cryptographic hashing.

### Regression requirements

- Preserve existing detection behavior.
- Test newly introduced detection patterns.
- Validate sanitizer recognition.
- Review false positives and false negatives.
- Never include real credentials in fixtures.

—

## 07. Validation

Execute commands from the repository root.

### 7.1 Install dependencies

```bash
codeql pack install \
  .github/codeql/queries/customs/python
```

### 7.2 Validate the query pack

```bash
codeql pack check \
  .github/codeql/queries/customs/python
```

### 7.3 Compile injection query

```bash
codeql query compile \
  .github/codeql/queries/customs/python/queries/python-injection.ql \
  —check-only
```

### 7.4 Compile misconfiguration query

```bash
codeql query compile \
  .github/codeql/queries/customs/python/queries/python-security-misconfiguration.ql \
  —check-only
```

### 7.5 Execute regression tests

```bash
codeql test run \
  .github/codeql/queries/customs/python
```

Successful compilation must not be treated as proof of detection accuracy.

—

## 08. CI/CD Integration

The Python query pack must be integrated into the MedOrbits centralized CodeQL security workflow.

### Required execution sequence

1. Check out the repository.
2. Initialize the Python CodeQL database.
3. Install query-pack dependencies.
4. Validate the query-pack configuration.
5. Compile both custom queries.
6. Execute mandatory regression tests.
7. Analyze the Python database.
8. Generate SARIF output.
9. Upload results to GitHub Code Scanning.
10. Evaluate findings using the repository security policy.

### Security enforcement

- Compilation failures must fail the relevant CI job.
- Mandatory regression failures must fail validation.
- Critical and high-priority findings require security review.
- Medium-priority findings require remediation tracking.
- False-positive decisions must be documented.
- SARIF artifacts must be preserved.

—

## 09. Performance and Reliability

Custom queries must:

- Avoid unnecessarily expensive global predicates.
- Use appropriate data-flow configurations.
- Avoid redundant flow calculations.
- Minimize duplicate alerts.
- Remain compatible with supported CodeQL libraries.
- Produce deterministic findings.
- Avoid leaking sensitive values into result messages.

Review performance whenever dependencies or query logic change.

—

## 10. Maintenance Policy

- Keep this directory limited to the two core query files.
- Extend existing queries when adding closely related detection rules.
- Introduce separate files for independent vulnerability classes when doing so improves precision, testing or maintainability.
- Review compatibility after CodeQL dependency upgrades.
- Maintain positive and negative regression fixtures.
- Review security severity changes.
- Document known limitations.
- Never suppress genuine security vulnerabilities.
- Maintain dependency lock files.

—

## 11. Known Limitations

The current query suite requires further implementation validation.

Specifically:

- API-name matching can produce false positives.
- Function names alone do not prove module ownership.
- Weak hashing is not automatically exploitable.
- TLS configuration requires contextual analysis.
- Safe deserialization depends on library and loader behavior.
- Injection detection depends on the accuracy of source and sink models.
- Query compilation does not establish complete security coverage.

These limitations must be considered during security review.

—

## 12. Current Implementation Status

| Component | Status |
|—|—|
| Query pack documentation | Defined |
| Python injection query | Implemented; compilation pending |
| Python misconfiguration query | Implemented; compilation pending |
| Positive test fixtures | Required |
| Negative test fixtures | Required |
| Regression validation | Pending |
| CI integration | Pending |
| Production enforcement | Pending |

—

## 13. Ownership and Governance

**Owner:** MedOrbits Global Security Engineering  
**Policy:** MO-CODEQL-PYTHON-001  
**Version:** 2.0.0  
**Language:** Python  
**Query pack:** `medorbits/python-security`  
**Classification:** Application Security  
**Status:** Maintained

### Security principle

> Detect dangerous data flows, validate trust boundaries, use secure APIs and maintain reproducible vulnerability detection throughout the Python software development lifecycle.
