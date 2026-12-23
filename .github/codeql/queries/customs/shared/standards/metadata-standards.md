# MedOrbits Global — CodeQL Query Metadata Standards

**Version:** 1.0.0  
**Policy:** MO-CODEQL-METADATA-STANDARDS-001  
**Project version:** 3.2.3  
**Classification:** Application Security  
**Status:** Maintained

## 1. Purpose

Define metadata requirements for custom CodeQL queries to ensure consistent identification, classification, reporting and maintenance.

## 2. Required Metadata

Every custom query must include appropriate metadata supported by its CodeQL query type and installed CLI version.

| Metadata | Requirement |
|—|—|
| `@name` | Clear query name |
| `@description` | Accurate explanation of the detected condition |
| `@id` | Unique, stable query identifier |
| `@kind` | Supported query kind |
| `@problem.severity` | Appropriate finding severity |
| `@precision` | Justified precision classification |

Use `@security-severity` and relevant tags where applicable.

## 3. Metadata Example

Illustrative security query metadata:

```ql
/**
 * @name Potential SQL injection
 * @description Identifies potentially unsafe SQL execution involving untrusted input.
 * @kind path-problem
 * @problem.severity error
 * @security-severity 8.0
 * @precision high
 * @id medorbits/javascript/sql-injection
 * @tags security
 *       external/cwe/cwe-089
 */
```

The example is illustrative. Confirm supported metadata values and query kind against the installed CodeQL version and query implementation.

## 4. Metadata Standards

- Query IDs must be unique and stable.
- Names must accurately describe detection behavior.
- Descriptions must explain the security condition.
- Severity must reflect the potential impact.
- Security severity must follow applicable CodeQL conventions.
- Precision must reflect actual detection reliability.
- CWE references must be relevant.
- Tags must be valid and meaningful.
- Metadata must not overstate query coverage.

## 5. Severity and Precision

| Attribute | Purpose |
|—|—|
| Problem severity | Classification of finding severity |
| Security severity | Numeric security impact where applicable |
| Precision | Expected accuracy of query results |

These attributes are distinct and must not be treated as interchangeable.

## 6. Validation Requirements

- [ ] Required metadata is present.
- [ ] Query ID is unique.
- [ ] Query kind is supported.
- [ ] Severity is valid.
- [ ] Precision is valid.
- [ ] CWE references are relevant.
- [ ] Description matches query behavior.
- [ ] Query compiles successfully.
- [ ] Metadata changes are reviewed.

## 7. Change Management

Metadata changes must be reviewed when query logic, vulnerability scope, severity assessment or detection precision changes.

Do not change severity or precision merely to influence reporting or suppress findings.

## 8. Related Standards

- `README.md`
- `secure-coding-standards.md`
- `query-quality-standards.md`
- `compatibility-standards.md`
- `../documentation/query-metadata.md`
- `../documentation/severity-classification.md`

## 9. References

- https://codeql.github.com/docs/
- https://codeql.github.com/docs/writing-codeql-queries/metadata-for-codeql-queries/
- https://codeql.github.com/docs/codeql-cli/

—

**MEDORBIT GLOBAL SECURITY ENGINEERING**

*Accurate metadata enables consistent, actionable security reporting.*
