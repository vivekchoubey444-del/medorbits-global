# MedOrbits Global — Python Security Queries

**Directory:** `.github/codeql/queries/customs/python/queries/`  
**Version:** 2.1.0  
**Project version:** 3.2.3  
**Language:** Python  
**Query pack:** `medorbits/python-security`  
**Policy:** MO-CODEQL-PYTHON-001  
**Classification:** Application Security  
**Owner:** MedOrbits Global Security Engineering  
**Status:** Maintained

—

## 01. Purpose

This directory contains custom CodeQL queries for identifying security weaknesses in Python applications.

The queries complement standard CodeQL Python security analysis by targeting selected injection and security-misconfiguration patterns.

The objectives are to:

- Detect potentially exploitable injection vulnerabilities.
- Identify insecure security-sensitive API configurations.
- Maintain actionable and reproducible findings.
- Minimize duplicate alerts.
- Support automated security validation through CI/CD.

—

## 02. Core Query Inventory

| File | Security coverage | Internal priority |
|—|—|—|
| `python-injection.ql` | Command, SQL and dynamic code injection | Critical |
| `python-security-misconfiguration.ql` | TLS verification bypass, Flask debug mode, unsafe YAML loader and unverified SSL context creation | High |

**Current query count:** 2

Priority represents internal remediation urgency. It does not automatically determine CodeQL severity or exploitability.

—

## 03. Detection Coverage

### 3.1 `python-injection.ql`

**Query ID:** `medorbits/python-injection`  
**Query kind:** Problem  
**Severity:** Error  
**Precision:** High

The query uses CodeQL Python security data-flow libraries to identify potentially dangerous flows involving:

- Operating-system command injection.
- SQL injection.
- Dynamic code injection.

The query should be evaluated against positive and negative fixtures to verify its source, sink and flow behavior.

#### Security requirements

- Use parameterized SQL statements.
- Avoid dynamically executing untrusted input.
- Prefer subprocess argument arrays.
- Keep `shell=False` unless shell execution is explicitly required and safely controlled.
- Validate external input using strict allowlists.
- Apply context-specific sanitization.

Example:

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

Parameterized SQL example:

```python
cursor.execute(
    “SELECT * FROM users WHERE id = %s”,
    (user_id,),
)
```

Adapt placeholders to the database driver.

### 3.2 `python-security-misconfiguration.ql`

**Query ID:** `medorbits/python-security-misconfiguration`  
**Query kind:** Problem  
**Severity:** Warning  
**Precision:** Medium

The current implementation checks selected API-call patterns.

#### Implemented detection patterns

- Disabled `verify` argument in selected Requests and HTTPX calls.
- Flask-style `app.run(debug=True)` calls.
- `yaml.load()` calls using `yaml.Loader` or `yaml.UnsafeLoader`.
- Calls to `ssl._create_unverified_context()`.

#### Not yet implemented in this query

The following are recommended future detection areas, not confirmed current detections:

- Unsafe pickle deserialization.
- MD5 and SHA-1 usage.
- Additional weak cryptographic algorithms.
- Other insecure SSL context configurations.
- Missing hostname verification.
- Additional unsafe deserialization APIs.
- Broader framework-specific debug configurations.

#### Security requirements

- Require TLS certificate verification.
- Avoid unverified SSL contexts.
- Use `yaml.safe_load()` for untrusted YAML.
- Never deserialize untrusted pickle data.
- Avoid exposing debug interfaces in production.
- Prefer modern cryptographic algorithms appropriate to the use case.

Example:

```python
import hashlib
import ssl
import yaml

data = yaml.safe_load(untrusted_yaml)

digest = hashlib.sha256(payload).hexdigest()

context = ssl.create_default_context()
context.check_hostname = True
context.verify_mode = ssl.CERT_REQUIRED
```

—

## 04. Query Architecture Standards

Every custom Python query must:

1. Prefer supported CodeQL security libraries.
2. Use source-to-sink analysis for injection vulnerabilities.
3. Identify attacker-controlled sources and sensitive sinks.
4. Model sanitizers according to their actual security context.
5. Avoid relying exclusively on string matching.
6. Resolve API ownership where practical.
7. Document assumptions and trust boundaries.
8. Minimize duplicate standard CodeQL findings.
9. Maintain positive and negative regression tests.
10. Remain compatible with the supported CodeQL toolchain.

### Potential untrusted sources

- HTTP request parameters and bodies.
- Uploaded files.
- Environment variables.
- Command-line arguments.
- External API responses.
- Database values originating from untrusted input.
- Message queues.
- Webhook payloads.

### Potential security-sensitive sinks

- Shell execution.
- SQL execution.
- Dynamic Python evaluation.
- File operations.
- Deserialization.
- HTTP response rendering.
- Network request construction.

Sanitization must be appropriate for the destination context. Generic escaping must not be treated as universally safe.

—

## 05. Query Metadata Requirements

Every query must contain valid and unique metadata.

Example:

```ql
/**
 * @name Potential Python security vulnerability
 * @description Detects a potentially dangerous security pattern.
 * @kind problem
 * @problem.severity warning
 * @precision medium
 * @id medorbits/python-example
 * @tags security
 */
```

Requirements:

- Unique query identifier.
- Accurate description.
- Supported query kind.
- Defensible severity and precision.
- Appropriate security classification.
- Actionable result message.

Use `@kind path-problem` only when the query implements the required path graph and path-result structure.

—

## 06. Testing Requirements

Each query must have positive and negative test coverage.

### Injection query

Positive cases:

- Untrusted data reaching command execution.
- Untrusted data reaching SQL execution.
- External input reaching dynamic code execution.

Negative cases:

- Parameterized SQL.
- Safe subprocess argument arrays.
- Properly validated input.
- Safe dynamic execution alternatives.

### Misconfiguration query

Positive cases:

- Disabled TLS verification.
- Flask debug mode enabled.
- Unsafe YAML loader configuration.
- Unverified SSL context construction.

Negative cases:

- Verified HTTP requests.
- Flask debug mode disabled.
- `yaml.safe_load()`.
- Verified SSL contexts.

### Regression requirements

- Preserve existing detection behavior.
- Test newly introduced patterns.
- Review false positives and false negatives.
- Verify sanitizer recognition.
- Never include real credentials in fixtures.

—

## 07. Validation

Execute commands from the repository root.

### Install dependencies

```bash
codeql pack install \
  .github/codeql/queries/customs/python
```

### Validate the query pack

```bash
codeql pack check \
  .github/codeql/queries/customs/python
```

### Compile the injection query

```bash
codeql query compile \
  .github/codeql/queries/customs/python/queries/python-injection.ql \
  —check-only
```

### Compile the misconfiguration query

```bash
codeql query compile \
  .github/codeql/queries/customs/python/queries/python-security-misconfiguration.ql \
  —check-only
```

### Execute regression tests

```bash
codeql test run \
  .github/codeql/queries/customs/python
```

Compilation confirms query validity against the selected toolchain. It does not establish detection accuracy or complete security coverage.

—

## 08. CI/CD Integration

The Python query pack should be integrated into the centralized MedOrbits CodeQL workflow.

Required execution sequence:

1. Check out the repository.
2. Initialize the Python CodeQL database.
3. Install query-pack dependencies.
4. Validate the query-pack configuration.
5. Compile custom queries.
6. Execute regression tests.
7. Analyze the Python database.
8. Generate SARIF output.
9. Upload results to GitHub Code Scanning.
10. Evaluate findings against repository security policy.

### Enforcement requirements

- Compilation failures must fail the relevant CI job.
- Mandatory regression failures must fail validation.
- Critical and high-priority findings require security review.
- Medium-priority findings require remediation tracking.
- False-positive decisions must be documented.
- SARIF evidence should be retained according to repository policy.

The presence of query files does not itself activate them. The centralized workflow must explicitly reference the custom query pack or its suite.

—

## 09. Performance and Reliability

Custom queries must:

- Avoid unnecessarily expensive global predicates.
- Use appropriate data-flow configurations.
- Minimize redundant flow calculations.
- Avoid duplicate alerts.
- Remain compatible with supported CodeQL libraries.
- Produce reproducible findings.
- Avoid exposing sensitive values in result messages.

Review performance after changes to query logic or dependencies.

—

## 10. Maintenance Policy

- Keep this directory focused on core Python security queries.
- Extend existing queries for closely related detection patterns.
- Create separate query files when independent vulnerability classes need different severity, precision or testing.
- Review compatibility after CodeQL dependency upgrades.
- Maintain positive and negative regression fixtures.
- Document known limitations.
- Never suppress genuine vulnerabilities without an approved and documented security decision.
- Maintain required dependency lock files.

—

## 11. Known Limitations

The query suite requires compilation and detection validation.

Important limitations include:

- API-name matching may produce false positives.
- Function names alone do not establish module ownership.
- Dynamic imports and aliases may evade simple syntax matching.
- Weak hashing is not automatically exploitable.
- TLS security depends on broader application context.
- Deserialization safety depends on the loader and data trust boundary.
- Injection detection depends on source and sink model accuracy.
- Custom queries do not replace the standard CodeQL Python security suite.

Treat findings as security-review inputs, not automatic proof of exploitability.

—

## 12. Implementation Status

| Component | Status |
|—|—|
| Query documentation | Maintained |
| Python injection query | Implemented; compilation pending |
| Python misconfiguration query | Implemented; compilation pending |
| Positive test fixtures | Required |
| Negative test fixtures | Required |
| Regression validation | Pending |
| CI integration | Pending |
| Production enforcement | Pending |

These statuses must be updated only after the corresponding work is completed and supported by evidence.

—

## 13. Ownership and Governance

**Owner:** MedOrbits Global Security Engineering  
**Policy:** MO-CODEQL-PYTHON-001  
**Version:** 2.1.0  
**Language:** Python  
**Query pack:** `medorbits/python-security`  
**Classification:** Application Security  
**Status:** Maintained

### Security principle

> Detect dangerous data flows, validate trust boundaries, use secure APIs and maintain reproducible vulnerability detection throughout the Python software development lifecycle.
