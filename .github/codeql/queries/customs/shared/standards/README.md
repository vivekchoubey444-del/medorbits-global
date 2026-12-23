# MedOrbits Global — CodeQL Security Standards

**Version:** 1.0.0  
**Policy:** MO-CODEQL-STANDARDS-001  
**Project version:** 3.2.3  
**Classification:** Application Security  
**Status:** Maintained

## 1. Purpose

This directory defines common security, quality and governance standards for MedOrbits Global custom CodeQL query packs.

These standards promote consistent query development, reliable security detection and maintainable analysis.

## 2. Scope

Standards apply to:

- JavaScript / TypeScript queries.
- Python queries.
- GitHub Actions workflow queries.
- Query metadata and severity.
- Secure query implementation.
- Compatibility and maintenance.

## 3. Directory Structure

```text
standards/
├── README.md
├── secure-coding-standards.md
├── query-quality-standards.md
├── metadata-standards.md
└── compatibility-standards.md
```

## 4. Standards Overview

| Document | Responsibility |
|—|—|
| `secure-coding-standards.md` | Security principles and safe coding requirements |
| `query-quality-standards.md` | Query accuracy, precision and maintainability |
| `metadata-standards.md` | Query metadata and classification requirements |
| `compatibility-standards.md` | CodeQL language, CLI and dependency compatibility |

## 5. General Requirements

All custom queries must:

- Follow the appropriate language-specific CodeQL APIs.
- Use accurate and unique query identifiers.
- Apply justified severity and precision classifications.
- Avoid unnecessary false positives.
- Consider relevant false-negative risks.
- Include appropriate test coverage.
- Maintain compatible dependencies.
- Document known limitations.
- Undergo technical review before release.

## 6. Language Separation

| Language | CodeQL identifier |
|—|—|
| JavaScript / TypeScript | `javascript` |
| Python | `python` |
| GitHub Actions | `actions` |

GitHub Actions workflow YAML and JavaScript custom action implementations must remain in their respective language-specific analysis packs.

## 7. Compliance and Review

Standards must be reviewed when CodeQL versions, language libraries, security requirements or query-pack architecture change.

Deviations require documented justification and appropriate approval.

## 8. References

- https://codeql.github.com/docs/
- https://codeql.github.com/docs/codeql-language-guides/
- https://docs.github.com/en/code-security/codeql-cli

—

**MEDORBIT GLOBAL SECURITY ENGINEERING**

*Consistent standards. Reliable analysis. Defensible security decisions.*
