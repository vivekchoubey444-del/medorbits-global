
# MedOrbits Global — Shared CodeQL Security Standards

**Directory:** `.github/codeql/queries/customs/shared/`  
**Version:** 1.0.0  
**Policy:** MO-CODEQL-SHARED-001  
**Classification:** Application Security

## 1. Purpose

The shared directory defines common security-analysis standards for all MedOrbits custom CodeQL query packs.

It establishes consistent vulnerability classification, severity, precision, remediation guidance, and CI integration requirements.

## 2. Supported Query Packs

| Query pack | Language | Responsibility |
|—|—|—|
| `javascript` | JavaScript / TypeScript | Application and web security |
| `python` | Python | Backend and application security |

## 3. Shared Security Categories

- Injection vulnerabilities
- Hardcoded credentials and secrets
- Unsafe deserialization
- Path traversal
- Prototype pollution
- Dynamic code execution
- Cross-site scripting (XSS)
- Unsafe redirects
- Regular expression denial of service (ReDoS)
- Security misconfiguration

## 4. Severity Classification

| Severity | Meaning | Recommended action |
|—|—|—|
| Critical | Direct, high-impact exploitation | Block release |
| High | Significant security exposure | Block release unless explicitly waived |
| Medium | Exploitable under specific conditions | Require remediation tracking |
| Low | Limited security impact | Review and document |

Use CodeQL’s supported `@problem.severity` metadata values and `@security-severity` scores when defining individual queries.

## 5. Query Development Standards

Every custom query must:

1. Have a unique, stable query ID.
2. Include a meaningful name and description.
3. Declare its query kind correctly.
4. Use supported CodeQL libraries and APIs.
5. Prefer source-to-sink data-flow analysis for injection vulnerabilities.
6. Avoid relying exclusively on regular expressions or source-text matching.
7. Document expected false positives and limitations.
8. Include positive and negative test cases.
9. Provide actionable remediation guidance.
10. Compile successfully against the pinned query-pack dependencies.

## 6. Data-Flow Standards

Where applicable, queries should identify:

- **Sources:** HTTP requests, user input, environment variables, files, and external data.
- **Sinks:** Database operations, command execution, filesystem operations, dynamic execution, and HTML rendering.
- **Sanitizers:** Validated transformations, parameterized queries, safe encoders, and approved sanitization functions.

Do not treat all dynamic values as attacker-controlled without supporting data-flow evidence.

## 7. Secrets Management

- Never commit actual API keys, passwords, or private keys.
- Use environment variables or managed secrets.
- Rotate confirmed exposed credentials.
- Keep test fixtures synthetic.
- Avoid printing secret values in CI logs or SARIF output.

## 8. CI Integration

The central CodeQL workflow should:

1. Initialize the appropriate language databases.
2. Install custom query-pack dependencies.
3. Validate query-pack manifests.
4. Compile custom queries.
5. Execute the configured query suites.
6. Generate SARIF reports.
7. Upload results to GitHub Code Scanning.
8. Apply the repository’s security-gate policy.

## 9. Validation Commands

Run from the repository root:

```bash
codeql pack install .github/codeql/queries/customs/javascript
codeql pack install .github/codeql/queries/customs/python

codeql pack check .github/codeql/queries/customs/javascript
codeql pack check .github/codeql/queries/customs/python

codeql database analyze <DATABASE_PATH> \
  .github/codeql/queries/customs/javascript \
  —format=sarif-latest \
  —output=javascript-results.sarif

codeql database analyze <DATABASE_PATH> \
  .github/codeql/queries/customs/python \
  —format=sarif-latest \
  —output=python-results.sarif
```

Replace `<DATABASE_PATH>` with the corresponding language database.

## 10. Maintenance Policy

- Keep language-specific detection logic in its respective query pack.
- Keep shared standards centralized in this directory.
- Pin and periodically review CodeQL dependencies.
- Review findings before suppressing or dismissing alerts.
- Document approved exceptions and their expiration dates.
- Revalidate all custom queries after dependency upgrades.

## 11. Current Query Inventory

| Language | Query files | Planned count |
|—|—|—:|
| JavaScript / TypeScript | `javascript/queries/` | 9 |
| Python | `python/queries/` | 2 |
| Shared | Standards and documentation | 0 |

**Implementation status:** Query inventory defined. Individual query compilation and security-test validation remain required.

—

**Owner:** MedOrbits Global Security Engineering  
**Policy:** MO-CODEQL-SHARED-001  
**Version:** 1.0.0
