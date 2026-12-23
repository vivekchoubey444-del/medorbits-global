# MedOrbits Global — CodeQL Query Metadata Standard

**File:** `.github/codeql/queries/customs/shared/documentation/query-metadata.md`  
**Version:** 1.0.0  
**Policy:** MO-CODEQL-METADATA-001  
**Project version:** 3.2.3  
**Classification:** Application Security  
**Owner:** MedOrbits Global Security Engineering  
**Status:** Maintained

—

## 01. Purpose

This document defines the metadata requirements for all custom CodeQL security queries maintained by MedOrbits Global.

It establishes a consistent standard for:

- Query identification.
- Query naming.
- Query descriptions.
- Query classification.
- Problem severity.
- Security severity.
- Precision.
- Query kind.
- Tags and CWE references.
- Security category mapping.
- SARIF compatibility.
- Metadata validation.
- Query lifecycle management.

The objective is to ensure that every custom query is identifiable, technically accurate, consistently classified and suitable for integration into security analysis workflows.

This standard defines metadata governance. It does not claim that any particular query has been compiled, tested or deployed.

—

## 02. Scope

This policy applies to all custom CodeQL query packs maintained by MedOrbits Global.

| Query language | CodeQL language identifier | Metadata scope |
|—|—|—|
| JavaScript / TypeScript | `javascript` | Application and web security |
| Python | `python` | Backend and application security |
| GitHub Actions | `actions` | Workflow and automation security |

Each query must follow the metadata conventions supported by its CodeQL language and installed query libraries.

Metadata standards are shared across languages, but query implementations and language-specific APIs must remain separate.

—

## 03. Metadata Design Principles

All query metadata must satisfy the following principles:

1. Accuracy: metadata must describe actual query behavior.
2. Consistency: equivalent security conditions must use consistent classifications.
3. Uniqueness: every query must have a unique stable identifier.
4. Traceability: query metadata must support audit and release tracking.
5. Precision: confidence classifications must reflect actual detection reliability.
6. Actionability: descriptions must explain the security condition clearly.
7. Compatibility: metadata must comply with supported CodeQL conventions.
8. Maintainability: metadata must remain synchronized with query implementation.
9. Transparency: assumptions and limitations must not be concealed.
10. Reproducibility: metadata validation must be repeatable.

Do not use metadata to claim functionality that the query does not implement.

—

## 04. Standard Metadata Structure

A typical custom CodeQL query should contain a metadata block similar to the following:

```ql
/**
 * @name Unsafe dynamic SQL construction
 * @description Detects untrusted input reaching an unsafe SQL execution operation.
 * @kind path-problem
 * @problem.severity error
 * @security-severity 8.0
 * @precision high
 * @id medorbits/javascript-sql-injection
 * @tags security
 *       external/cwe/cwe-089
 */
```

This is an illustrative example, not a declaration that the corresponding query exists or that its metadata values are appropriate without implementation review.

The query kind and result structure must match.

For example, a path query must implement the required path-query result structure.

—

## 05. Required Metadata Fields

### 5.1 `@name`

Defines the human-readable query name.

Requirements:

- Identify the detected security condition.
- Use clear and unambiguous terminology.
- Avoid promotional language.
- Avoid unsupported severity claims.
- Avoid overly broad descriptions.

Example:

```ql
/**
 * @name Potential command injection
 */
```

### 5.2 `@description`

Explains what the query detects.

Requirements:

- Describe the relevant security behavior.
- Identify the important unsafe operation.
- Avoid claiming detection beyond the actual implementation.
- Prefer concise, actionable wording.

Example:

```ql
/**
 * @description Detects untrusted input reaching an unsafe command execution operation.
 */
```

Do not use descriptions such as “Detects all command injection vulnerabilities” unless such comprehensive coverage can be demonstrated.

### 5.3 `@kind`

Defines the result type.

Use a supported CodeQL query kind appropriate to the query implementation.

Common examples include:

| Query kind | Purpose |
|—|—|
| `problem` | Reports a problem location |
| `path-problem` | Reports a problem with a data-flow path |
| `diagnostic` | Diagnostic output where supported |
| `metric` | Metric output where supported |

Use only kinds supported by the installed CodeQL version and query framework.

Do not label a query `path-problem` without implementing the required path-query result structure.

### 5.4 `@problem.severity`

Defines the CodeQL problem severity.

Supported values are:

- `error`
- `warning`
- `recommendation`

Selection must reflect the importance of the reported issue and the intended CodeQL reporting behavior.

Do not confuse this field with the numeric security severity score.

### 5.5 `@security-severity`

Defines the security impact score for security queries.

Use a numeric value from 0.0 through 10.0 where applicable.

The value must be justified by:

- Exploitability.
- Potential impact.
- Trust-boundary exposure.
- Required attacker privileges.
- Security control failure.
- Context of the affected operation.

Example:

```ql
/**
 * @security-severity 8.0
 */
```

The example is illustrative. It is not a default score for every query.

### 5.6 `@precision`

Describes expected detection precision.

Supported classifications include:

- `very-high`
- `high`
- `medium`
- `low`

Use a value supported by the installed CodeQL metadata specification.

Precision must be justified by query behavior and test evidence.

A query that compiles successfully must not automatically be classified as high precision.

### 5.7 `@id`

Defines the stable query identifier.

Requirements:

- Unique across the relevant query ecosystem.
- Stable across non-breaking changes.
- Descriptive.
- Suitable for SARIF reporting.
- Consistent with repository naming conventions.

Recommended format:

```text
medorbits/<language>-<security-category>
```

Examples:

```text
medorbits/javascript-sql-injection
medorbits/javascript-command-injection
medorbits/python-sql-injection
medorbits/actions-expression-injection
```

These identifiers are naming examples only.

Do not reuse an existing query ID for an unrelated detection rule.

—

## 06. Optional Metadata Fields

Optional metadata must be used only when appropriate and supported.

### 6.1 `@tags`

Tags classify a query for filtering and reporting.

Examples include:

```ql
/**
 * @tags security
 *       external/cwe/cwe-089
 */
```

Use applicable tags from established CodeQL conventions.

Do not create arbitrary tags that imply unsupported classifications.

### 6.2 CWE references

Use a CWE identifier when the detected condition maps meaningfully to a recognized Common Weakness Enumeration category.

Examples:

| Vulnerability | Example CWE |
|—|—|
| SQL injection | CWE-89 |
| OS command injection | CWE-78 |
| Cross-site scripting | CWE-79 |
| Path traversal | CWE-22 |
| Server-side request forgery | CWE-918 |
| Hardcoded credentials | CWE-798 |
| Unrestricted upload of dangerous file types | CWE-434 |

CWE references must be reviewed against the actual query behavior.

Do not assign multiple CWE identifiers simply to broaden apparent coverage.

### 6.3 Other metadata

Additional supported metadata may include:

- Related documentation.
- Query suite references.
- Query help content.
- Supported language information.
- Query-specific organizational classification.

Use only metadata fields recognized by the applicable CodeQL toolchain.

Do not invent custom metadata annotations and assume CodeQL will interpret them.

—

## 07. Query Identifier Governance

### 7.1 Uniqueness

Every query must have a unique identifier.

Before adding a query:

1. Search existing query IDs.
2. Confirm the proposed identifier is unused.
3. Confirm the security category.
4. Confirm the language namespace.
5. Record the identifier in the query inventory.

### 7.2 Stability

Query IDs are part of the finding identity and downstream reporting contract.

Avoid changing IDs because of:

- Formatting changes.
- Comment corrections.
- Minor implementation improvements.
- Performance optimization.
- Documentation updates.

### 7.3 Breaking changes

A query ID change must be reviewed when:

- The original detection is retired.
- The query is replaced by a materially different detection.
- Existing finding identity is no longer meaningful.
- A deliberate migration requires a new identifier.

Document the relationship between old and new identifiers.

### 7.4 Retired queries

Retired query IDs must not be silently reused.

Maintain a record of:

- Previous ID.
- Retirement date.
- Reason.
- Replacement query, if any.
- Migration implications.

—

## 08. Severity Classification

MedOrbits organizational severity and CodeQL metadata must remain distinguishable.

### 8.1 Organizational severity

Use the following internal classification for risk communication:

| Level | Meaning | General response |
|—|—|—|
| Critical | Severe security exposure with major potential impact | Immediate escalation |
| High | Significant security weakness | Priority remediation |
| Medium | Meaningful security risk | Scheduled remediation |
| Low | Limited or context-dependent risk | Planned remediation |
| Informational | Security improvement or advisory | Review and assess |

This is an organizational classification, not a replacement for CodeQL metadata values.

### 8.2 CodeQL problem severity mapping

A recommended internal mapping is:

| Organizational classification | Suggested CodeQL problem severity |
|—|—|
| Critical | `error` |
| High | `error` |
| Medium | `warning` |
| Low | `recommendation` |
| Informational | `recommendation` |

This mapping is a governance recommendation, not an automatic CodeQL rule.

Actual values must be determined by the query’s purpose and reporting requirements.

### 8.3 Numeric security severity

Where `@security-severity` is used, select and justify a numeric score from 0.0 to 10.0.

Do not derive it mechanically from the organizational classification.

Document the rationale for unusual or high-impact scores.

### 8.4 Severity review

Review severity when:

- Query behavior changes.
- A new vulnerability variant is detected.
- Exploitability assumptions change.
- Security impact changes.
- False-positive analysis reveals a material change in finding context.

—

## 09. Precision Classification

Precision is a measure of expected correctness, not impact.

### 9.1 Very high

Use only where query behavior strongly establishes the reported security condition and regression evidence supports the classification.

### 9.2 High

Use where the query has strong detection logic and limited expected false positives.

### 9.3 Medium

Use where the query identifies a meaningful risk but requires additional contextual review.

### 9.4 Low

Use where the query is heuristic, broad or substantially dependent on context.

### 9.5 Precision governance

Do not use precision to describe:

- Severity.
- Business impact.
- Exploitability.
- Remediation priority.
- Test execution success.

Precision and severity must be assessed independently.

—

## 10. Metadata and Query Kind Compatibility

Metadata must accurately represent query implementation.

### 10.1 Problem queries

Problem queries must report a meaningful problem location.

### 10.2 Path-problem queries

Path queries must provide the expected source-to-sink or other supported path structure.

Use appropriate path-query libraries and result formatting.

### 10.3 Diagnostic and metric queries

Use diagnostic or metric kinds only where the intended output and CodeQL integration support them.

### 10.4 Result structure validation

A metadata block cannot make an invalid query result structure valid.

Compilation and query testing are required.

—

## 11. Language-Specific Metadata

The same metadata principles apply across all supported query packs.

### 11.1 JavaScript / TypeScript

Use identifiers with the JavaScript namespace:

```text
medorbits/javascript-<category>
```

Examples:

```text
medorbits/javascript-sql-injection
medorbits/javascript-xss
medorbits/javascript-command-injection
```

### 11.2 Python

Use identifiers with the Python namespace:

```text
medorbits/python-<category>
```

Examples:

```text
medorbits/python-sql-injection
medorbits/python-command-injection
medorbits/python-path-traversal
```

### 11.3 GitHub Actions

Use identifiers with the Actions namespace:

```text
medorbits/actions-<category>
```

Examples:

```text
medorbits/actions-expression-injection
medorbits/actions-unpinned-dependencies
medorbits/actions-excessive-permissions
```

These are naming examples only.

### 11.4 Separate implementation languages

JavaScript or TypeScript code implementing a custom GitHub Action must use the JavaScript query pack.

GitHub Actions workflow YAML must use the Actions query pack.

Do not mix language-specific metadata assumptions with incompatible query implementations.

—

## 12. Metadata Validation

Every query must undergo metadata validation.

### 12.1 Required checks

Validate:

- Metadata block syntax.
- Query ID presence.
- Query ID uniqueness.
- Query name.
- Query description.
- Query kind.
- Problem severity.
- Security severity format and range.
- Precision classification.
- Applicable tags.
- CWE references.
- Query/result-kind compatibility.

### 12.2 CodeQL pack validation

Run from the repository root:

```bash
codeql pack check \
  .github/codeql/queries/customs/javascript

codeql pack check \
  .github/codeql/queries/customs/python

codeql pack check \
  .github/codeql/queries/customs/actions
```

### 12.3 Compilation validation

```bash
codeql pack compile \
  .github/codeql/queries/customs/javascript

codeql pack compile \
  .github/codeql/queries/customs/python

codeql pack compile \
  .github/codeql/queries/customs/actions
```

### 12.4 Regression validation

```bash
codeql test run \
  .github/codeql/queries/customs/javascript

codeql test run \
  .github/codeql/queries/customs/python

codeql test run \
  .github/codeql/queries/customs/actions
```

### 12.5 Validation limitations

Pack validation and compilation do not independently prove:

- Detection accuracy.
- High precision.
- Complete vulnerability coverage.
- Correct remediation guidance.
- Production readiness.

These require appropriate testing and review.

—

## 13. SARIF Compatibility

Query metadata must support consistent SARIF reporting.

### 13.1 Query identity

The query ID must remain stable and unique.

### 13.2 Rule information

Where emitted, review:

- Rule ID.
- Rule name.
- Short description.
- Full description.
- Help URI.
- Security severity.
- Tags.
- Default configuration.

### 13.3 Finding consistency

Metadata changes must not unintentionally break downstream finding correlation.

### 13.4 SARIF validation

Validate generated SARIF using a compatible validator and the actual output from the installed CodeQL CLI.

Do not assume that successful query compilation proves SARIF output is valid.

### 13.5 GitHub Code Scanning

When integrating with GitHub Code Scanning, verify that:

- Query IDs remain stable.
- Rule metadata is meaningful.
- Severity mapping is appropriate.
- Results are associated with the correct analysis.
- SARIF output meets the integration requirements.

—

## 14. Metadata Change Management

Every metadata modification must be reviewed.

### 14.1 Changes requiring review

- Query ID changes.
- Query kind changes.
- Severity changes.
- Security-severity changes.
- Precision changes.
- CWE classification changes.
- Query description changes.
- Tags changes.

### 14.2 Review requirements

The reviewer must confirm:

1. The metadata matches actual query behavior.
2. The change is technically justified.
3. Existing findings remain traceable where possible.
4. Query suites and reports remain compatible.
5. Regression tests cover affected behavior.

### 14.3 Audit trail

Record:

- Previous value.
- New value.
- Reason for change.
- Related commit.
- Reviewer.
- Validation result.
- Approval date.

—

## 15. Metadata Inventory

Maintain a query metadata inventory as part of the query-pack governance process.

Recommended fields:

| Field | Description |
|—|—|
| Query ID | Stable query identifier |
| Query name | Human-readable name |
| Language | CodeQL language |
| Security category | Vulnerability classification |
| Query kind | Result type |
| Problem severity | CodeQL severity |
| Security severity | Numeric score, if applicable |
| Precision | Detection precision |
| CWE | Applicable weakness identifier |
| Pack version | Owning query-pack version |
| Status | Active, deprecated or retired |
| Last reviewed | Review date |
| Source revision | Commit identifier |

Do not populate inventory entries with unverified query details.

—

## 16. Metadata Quality Checklist

### Identity

- [ ] Query ID exists.
- [ ] Query ID is unique.
- [ ] Query ID follows naming conventions.
- [ ] Query ID is stable.
- [ ] Query name is descriptive.

### Description

- [ ] Description reflects actual detection logic.
- [ ] Description avoids exaggerated coverage claims.
- [ ] Description identifies the relevant unsafe behavior.
- [ ] Remediation guidance is consistent with the query.

### Classification

- [ ] Query kind matches result structure.
- [ ] Problem severity is justified.
- [ ] Security severity is justified.
- [ ] Precision is defensible.
- [ ] CWE references are relevant.
- [ ] Tags are supported.

### Compatibility

- [ ] Metadata is accepted by the CodeQL toolchain.
- [ ] Language-specific pack is correct.
- [ ] Query compiles.
- [ ] Query tests pass.
- [ ] SARIF output is reviewed.

### Governance

- [ ] Changes are documented.
- [ ] Reviewer approval is recorded.
- [ ] Inventory is updated.
- [ ] Release traceability is maintained.

—

## 17. Failure Handling

If metadata validation fails:

1. Identify the affected query.
2. Record the validation error.
3. Check metadata syntax.
4. Check supported metadata fields.
5. Check query kind and result compatibility.
6. Verify severity and precision values.
7. Verify identifier uniqueness.
8. Review tags and CWE references.
9. Correct the metadata.
10. Re-run pack validation.
11. Recompile the query.
12. Run regression tests.
13. Preserve the resulting evidence.

Do not suppress metadata errors without an approved technical justification.

—

## 18. References

Use official documentation as the technical authority.

- CodeQL documentation: https://codeql.github.com/docs/
- Query metadata: https://codeql.github.com/docs/writing-codeql-queries/metadata-for-codeql-queries/
- Writing CodeQL queries: https://codeql.github.com/docs/writing-codeql-queries/
- Query suites: https://codeql.github.com/docs/codeql-cli/creating-codeql-query-suites/
- CodeQL query packs: https://docs.github.com/en/code-security/codeql-cli/using-the-advanced-functionality-of-the-codeql-cli/creating-and-working-with-codeql-packs
- SARIF specification: https://docs.oasis-open.org/sarif/sarif/v2.1.0/sarif-v2.1.0.html
- CWE: https://cwe.mitre.org/

Verify supported metadata values and integration behavior against the installed CodeQL toolchain.

—

## 19. Governance

**Owner:** MedOrbits Global Security Engineering  
**Policy:** MO-CODEQL-METADATA-001  
**Version:** 1.0.0  
**Classification:** Application Security  
**Status:** Maintained

All custom CodeQL queries must comply with this metadata standard.

Metadata must remain accurate, stable, technically justified and compatible with the applicable CodeQL language and reporting environment.

No query may be marked validated solely because its metadata block exists.

—

**MEDORBITS GLOBAL SECURITY ENGINEERING**

*Consistent metadata. Reliable findings. Traceable security.*
