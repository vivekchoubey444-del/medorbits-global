# MedOrbits Global — Secure Coding Standards

**Version:** 1.0.0  
**Policy:** MO-CODEQL-SECURE-CODING-001  
**Project version:** 3.2.3  
**Classification:** Application Security  
**Status:** Maintained

## 1. Purpose

Define secure coding principles for developing and maintaining custom CodeQL queries across MedOrbits Global.

## 2. Core Security Requirements

- Validate untrusted input at appropriate trust boundaries.
- Apply context-specific output encoding.
- Use parameterized database operations.
- Avoid unsafe command and dynamic code execution.
- Enforce authentication and authorization.
- Restrict filesystem and network access.
- Protect credentials and sensitive information.
- Use secure cryptographic practices.
- Apply least-privilege permissions.
- Handle errors without exposing sensitive details.

## 3. Language-Specific Standards

| Language | Security focus |
|—|—|
| JavaScript / TypeScript | Injection, XSS, SSRF, unsafe execution and access control |
| Python | Injection, deserialization, path traversal and access control |
| GitHub Actions | Workflow permissions, expression injection, secrets and action references |

GitHub Actions workflow YAML must use the `actions` CodeQL language. Custom action implementation code must be analyzed separately using JavaScript/TypeScript.

## 4. CodeQL Query Requirements

Custom queries must:

- Model relevant sources and sinks accurately.
- Apply context-sensitive sanitizer logic.
- Respect trust boundaries.
- Avoid unnecessary false positives.
- Address relevant false-negative risks.
- Use supported CodeQL libraries.
- Include positive and negative tests.
- Provide actionable finding descriptions.
- Maintain valid metadata and dependencies.

## 5. Data and Secret Protection

- Never commit real credentials or private keys.
- Do not expose secrets in logs or test evidence.
- Avoid unnecessary personal or production data in fixtures.
- Protect sensitive configuration.
- Rotate credentials if exposure is suspected.

## 6. Review and Compliance

Security-sensitive changes require:

- Technical review.
- Relevant CodeQL test execution.
- Regression validation.
- Dependency compatibility checks.
- Documented exceptions where necessary.

Unresolved critical security defects must block release approval.

## 7. Related Standards

- `README.md`
- `query-quality-standards.md`
- `metadata-standards.md`
- `compatibility-standards.md`
- `../documentation/secure-coding-guidelines.md`

## 8. References

- https://codeql.github.com/docs/
- https://owasp.org/www-project-top-ten/
- https://cwe.mitre.org/

—

**MEDORBIT GLOBAL SECURITY ENGINEERING**

*Secure implementation is a requirement at every development stage.*
