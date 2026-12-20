# MedOrbits Global — Shared CodeQL Security Standards

**Directory:** `.github/codeql/queries/customs/shared/`  
**Version:** 2.0.0  
**Policy:** MO-CODEQL-SHARED-001  
**Classification:** Application Security  
**Owner:** MedOrbits Global Security Engineering  
**Status:** Maintained

—

## 01. Purpose

The shared directory establishes centralized security-analysis standards for all MedOrbits custom CodeQL query packs.

It defines common requirements for:

- Vulnerability classification.
- Security severity and precision.
- Query metadata and identifiers.
- Source-to-sink data-flow analysis.
- Security remediation recommendations.
- Regression testing.
- Dependency management.
- CI/CD integration.
- Security finding governance.

The objective is consistent, reproducible and maintainable static security analysis across the MedOrbits software ecosystem.

—

## 02. Supported Query Packs

| Query pack | Language | Responsibility |
|—|—|—|
| `javascript` | JavaScript / TypeScript | Application and web security |
| `python` | Python | Backend and application security |
| `actions` | GitHub Actions | Workflow and automation security |

Each query pack must maintain its own dependencies, metadata, tests and language-specific detection logic.

Shared standards must not introduce incompatible language dependencies.

—

## 03. Shared Security Categories

All custom queries must use an appropriate security classification.

### 3.1 Application vulnerabilities

- SQL injection.
- Command injection.
- Cross-site scripting (XSS).
- Server-side request forgery (SSRF).
- Path traversal.
- Unsafe deserialization.
- Prototype pollution.
- Dynamic code execution.
- Open redirects.
- Regular expression denial of service (ReDoS).
- Authentication weaknesses.
- Authorization bypass.
- Insecure file handling.
- Sensitive information exposure.
- Security misconfiguration.

### 3.2 Credential and infrastructure security

- Hardcoded credentials.
- API key exposure.
- Private key exposure.
- Insecure environment configuration.
- Unsafe dependency references.
- Insecure CI/CD configuration.
- Excessive workflow permissions.
- Unsafe deployment operations.

—

## 04. Severity Classification

Use the following organizational severity framework.

| Severity | Meaning | Recommended action |
|—|—|—|
| Critical | Direct, high-impact exploitation | Block release |
| High | Significant security exposure | Block release unless explicitly waived |
| Medium | Exploitable under specific conditions | Require remediation tracking |
| Low | Limited security impact | Review and document |
| Informational | Security observation without confirmed vulnerability | Monitor |

### CodeQL metadata requirements

Use supported CodeQL metadata values.

For problem queries:

```ql
/**
 * @kind problem
 * @problem.severity error
 * @security-severity 9.0
 * @precision high
 * @id medorbits/javascript-example
 */
```

For recommendation-level queries, use an appropriate supported warning or recommendation classification.

**Important:** Organizational severity labels must not be confused with CodeQL’s supported `@problem.severity` values.

Security scores must reflect the actual vulnerability impact rather than being assigned automatically from the organizational label.

—

## 05. Query Development Standards

Every custom query must:

1. Have a unique and stable query ID.
2. Include a meaningful name.
3. Include an accurate vulnerability description.
4. Declare the correct query kind.
5. Specify supported severity metadata.
6. Declare appropriate precision.
7. Use supported CodeQL libraries and APIs.
8. Prefer source-to-sink data-flow analysis for injection vulnerabilities.
9. Avoid relying exclusively on regular expressions or source-text matching.
10. Document false-positive conditions.
11. Include positive and negative test cases.
12. Provide actionable remediation guidance.
13. Compile against pinned query-pack dependencies.
14. Maintain regression coverage.
15. Avoid duplicating equivalent standard CodeQL queries.

### Query design principles

- Prefer semantic analysis over textual pattern matching.
- Use language-specific libraries.
- Model sources, sinks and sanitizers explicitly.
- Keep predicates small and reusable.
- Avoid unnecessarily expensive global predicates.
- Maintain stable query identifiers across non-breaking releases.
- Never classify a potential match as a confirmed vulnerability without sufficient evidence.

—

## 06. Data-Flow Standards

Where applicable, security queries should use source-to-sink analysis.

### 6.1 Sources

Potentially untrusted sources include:

- HTTP request parameters.
- Request bodies.
- HTTP headers.
- Uploaded files.
- Environment variables.
- Command-line arguments.
- External API responses.
- Database content originating from untrusted users.
- Message queues.
- Webhook payloads.
- User-controlled workflow inputs.

### 6.2 Sinks

Potentially dangerous sinks include:

- Database query execution.
- Shell command execution.
- Dynamic code execution.
- Filesystem operations.
- HTML rendering.
- HTTP redirects.
- Deserialization operations.
- Template rendering.
- Process creation.
- Network requests.

### 6.3 Sanitizers

Recognize only contextually appropriate sanitization.

Examples include:

- Parameterized database queries.
- Context-aware HTML encoding.
- Strict allowlist validation.
- Safe filesystem path resolution.
- Approved command argument APIs.
- Framework-provided output encoding.

Do not assume that generic string replacement, escaping or validation automatically makes data safe for every execution context.

### 6.4 Trust-boundary requirements

Do not classify all dynamic values as attacker-controlled without supporting data-flow evidence.

Document assumptions about:

- Input origin.
- Trust boundaries.
- Validation.
- Sanitization.
- Data transformations.
- Execution context.

—

## 07. Secrets Management

The following rules are mandatory:

- Never commit real API keys.
- Never commit passwords or private keys.
- Use environment variables and managed secret stores.
- Prefer GitHub encrypted secrets for workflow credentials.
- Rotate confirmed exposed credentials.
- Keep test fixtures synthetic.
- Never print credential values in CI logs.
- Avoid embedding secrets in SARIF messages.
- Avoid passing sensitive values through process arguments.
- Apply least-privilege access to secret stores.

### Credential exposure response

When a credential is confirmed exposed:

1. Revoke or rotate the credential.
2. Identify affected systems and repositories.
3. Review available access and audit logs.
4. Remove exposed material where appropriate.
5. Investigate potential unauthorized use.
6. Document the incident.
7. Add regression coverage to prevent recurrence.

Deleting a credential from the current file does not invalidate an already exposed credential.

—

## 08. CodeQL Pack Architecture

Recommended structure:

```text
customs/
├── README.md
│
├── javascript/
│   ├── qlpack.yml
│   ├── codeql-pack.lock.yml
│   ├── queries/
│   └── tests/
│
├── python/
│   ├── qlpack.yml
│   ├── codeql-pack.lock.yml
│   ├── queries/
│   └── tests/
│
├── actions/
│   ├── qlpack.yml
│   ├── codeql-pack.lock.yml
│   ├── README.md
│   └── queries/
│
└── shared/
    ├── README.md
    ├── standards/
    ├── documentation/
    └── test-guidelines/
```

Shared documentation and policies must remain independent of language-specific query execution.

If reusable CodeQL libraries are introduced, maintain them in a properly configured library pack rather than treating documentation directories as executable query packs.

—

## 09. CI/CD Integration

The central CodeQL workflow should perform the following operations:

1. Check out the repository.
2. Configure supported runtimes.
3. Initialize appropriate CodeQL language databases.
4. Install custom query-pack dependencies.
5. Validate query-pack manifests.
6. Compile custom queries.
7. Execute regression tests.
8. Run configured query suites.
9. Generate SARIF reports.
10. Upload supported SARIF reports to GitHub Code Scanning.
11. Evaluate security findings.
12. Apply the repository’s documented security-gate policy.
13. Preserve security artifacts and execution results.

### CI enforcement requirements

- Fail on invalid query-pack configuration.
- Fail on query compilation errors.
- Fail on mandatory regression-test failures.
- Preserve SARIF artifacts.
- Report actionable security findings.
- Avoid treating unverified heuristic matches as confirmed vulnerabilities.
- Record suppressed findings and approved exceptions.
- Maintain reproducible dependency resolution.

—

## 10. Validation Commands

Run commands from the repository root.

### 10.1 Install query dependencies

```bash
codeql pack install \
  .github/codeql/queries/customs/javascript

codeql pack install \
  .github/codeql/queries/customs/python
```

### 10.2 Validate query packs

```bash
codeql pack check \
  .github/codeql/queries/customs/javascript

codeql pack check \
  .github/codeql/queries/customs/python
```

### 10.3 Compile custom queries

```bash
codeql query compile \
  .github/codeql/queries/customs/javascript

codeql query compile \
  .github/codeql/queries/customs/python
```

### 10.4 Execute regression tests

```bash
codeql test run \
  .github/codeql/queries/customs/javascript

codeql test run \
  .github/codeql/queries/customs/python
```

### 10.5 Analyze JavaScript database

```bash
codeql database analyze <DATABASE_PATH> \
  .github/codeql/queries/customs/javascript \
  —format=sarif-latest \
  —output=javascript-results.sarif
```

### 10.6 Analyze Python database

```bash
codeql database analyze <DATABASE_PATH> \
  .github/codeql/queries/customs/python \
  —format=sarif-latest \
  —output=python-results.sarif
```

Replace `<DATABASE_PATH>` with the corresponding language database.

Use standard ASCII hyphens in all CLI options.

—

## 11. Testing and Quality Assurance

Every query must have reproducible test coverage.

### Positive tests

Demonstrate that the query detects the intended vulnerability.

### Negative tests

Demonstrate that safe implementations do not generate inappropriate findings.

### Regression tests

Protect existing detection behavior against accidental changes.

### Required test review

- Detection correctness.
- Source identification.
- Sink identification.
- Sanitizer recognition.
- False-positive rate.
- False-negative scenarios.
- Query execution performance.
- Metadata validity.
- SARIF result quality.

A successful compilation does not establish detection accuracy.

—

## 12. Finding Management and Suppression

Security findings must remain traceable throughout their lifecycle.

Recommended finding states:

- New.
- Confirmed.
- In remediation.
- Remediated.
- Accepted risk.
- False positive.
- Closed.

### Suppression requirements

Suppressions must:

- Be explicit.
- Include a documented justification.
- Be restricted to the affected finding.
- Be reviewed by an authorized maintainer.
- Include an expiration or review date.
- Preserve auditability.

Never suppress a confirmed vulnerability simply to improve scan results.

—

## 13. Dependency Management

All custom query packs must:

- Declare their CodeQL library dependencies.
- Resolve dependencies using supported CodeQL tooling.
- Maintain generated lock files.
- Review dependency changes.
- Validate compatibility before upgrades.
- Avoid unnecessary wildcard dependency updates in controlled production environments.
- Keep the CodeQL CLI and query libraries compatible.

After dependency upgrades, recompile and rerun all relevant tests.

—

## 14. Maintenance Policy

The security engineering team must:

1. Review CodeQL library updates.
2. Review new vulnerability patterns.
3. Maintain positive and negative test fixtures.
4. Investigate false positives and false negatives.
5. Monitor query execution performance.
6. Review query-pack dependencies.
7. Update security documentation.
8. Validate compatibility.
9. Review security exceptions.
10. Maintain a traceable release history.

—

## 15. Current Query Inventory

| Language | Query directory | Planned count |
|—|—|—:|
| JavaScript / TypeScript | `javascript/queries/` | 9 |
| Python | `python/queries/` | 2 |
| GitHub Actions | `actions/queries/` | 6 |
| Shared | Standards and documentation | 0 |

**Implementation status:** Inventory defined. Individual query compilation, regression testing and security validation remain mandatory.

The planned counts are inventory targets, not claims of successful compilation or completed implementation.

—

## 16. Versioning Policy

Follow semantic versioning for custom query packs.

| Change | Version impact |
|—|—|
| Documentation correction | Patch |
| Detection enhancement | Minor |
| New query | Minor |
| Breaking query interface change | Major |
| Breaking dependency compatibility | Major |

Every release must document:

- Added or removed queries.
- Detection improvements.
- Severity modifications.
- Dependency changes.
- Regression-test results.
- Compatibility requirements.
- Known limitations.

—

## 17. Security Governance

**Owner:** MedOrbits Global Security Engineering  
**Policy:** MO-CODEQL-SHARED-001  
**Version:** 2.0.0  
**Classification:** Application Security  
**Status:** Maintained

### Governing principles

1. Security findings must be reproducible.
2. Query logic must be technically defensible.
3. Detection must respect actual trust boundaries.
4. Remediation must be actionable.
5. Dependencies must be controlled.
6. Security exceptions must be auditable.
7. Regression testing must protect detection quality.
8. Confirmed vulnerabilities must not be concealed.

—

**MEDORBITS GLOBAL SECURITY ENGINEERING**

*Detect early. Validate thoroughly. Remediate systematically. Maintain security continuously.*
