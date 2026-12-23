# MedOrbits Global — CodeQL Query Development Standard

**File:** `.github/codeql/queries/customs/shared/documentation/query-development.md`  
**Version:** 1.0.0  
**Policy:** MO-CODEQL-DEV-001  
**Classification:** Application Security  
**Owner:** MedOrbits Global Security Engineering  
**Project version:** 3.2.3  
**Status:** Maintained

—

## 01. Purpose

This document establishes the engineering standards for developing, reviewing, testing and maintaining MedOrbits custom CodeQL security queries.

It defines requirements for:

- Query architecture.
- Language-specific implementation.
- Vulnerability detection.
- Query metadata.
- Source and sink modeling.
- Data-flow and taint analysis.
- Sanitizer recognition.
- Query precision.
- Regression testing.
- Performance.
- Security review.
- Release management.

The objective is to produce technically defensible, reproducible and maintainable security queries that detect meaningful vulnerabilities without generating unnecessary findings.

This standard governs query development. It does not establish that any particular query has been implemented, compiled or validated.

—

## 02. Scope

This standard applies to the following custom query packs:

| Query pack | CodeQL language | Security responsibility |
|—|—|—|
| JavaScript / TypeScript | `javascript` | Application and web security |
| Python | `python` | Backend and application security |
| GitHub Actions | `actions` | Workflow and automation security |

Each query pack must use its own language-specific CodeQL libraries.

Shared development standards do not authorize cross-language reuse of incompatible executable predicates or library APIs.

### 2.1 JavaScript / TypeScript

Analyze supported JavaScript and TypeScript application code using the JavaScript CodeQL language.

### 2.2 Python

Analyze Python application and backend code using the Python CodeQL language.

### 2.3 GitHub Actions

Analyze GitHub Actions workflow YAML using the Actions CodeQL language and workflow abstractions.

Do not implement Actions workflow queries using JavaScript AST libraries.

### 2.4 Custom GitHub Action implementation

JavaScript or TypeScript implementation code for custom GitHub Actions must be analyzed separately using the JavaScript / TypeScript query pack.

—

## 03. Query Development Principles

All custom queries must follow these principles:

1. Detect a clearly defined security condition.
2. Use supported CodeQL libraries.
3. Prefer semantic analysis over text matching.
4. Model relevant trust boundaries.
5. Use source-to-sink analysis where appropriate.
6. Recognize only contextually valid sanitizers.
7. Avoid unnecessary duplicate detections.
8. Provide actionable remediation guidance.
9. Maintain positive and negative regression tests.
10. Preserve stable query identifiers.
11. Document assumptions and limitations.
12. Maintain reasonable query performance.
13. Avoid unsupported CodeQL APIs.
14. Preserve traceable development and review evidence.

### 3.1 Detection correctness

A query must detect the condition described by its metadata.

A query must not report a security vulnerability solely because a suspicious API, variable name or string literal appears in source code.

### 3.2 Technical defensibility

Query logic must have a documented technical rationale.

Reviewers must be able to understand:

- What the query detects.
- Why the condition is security-relevant.
- Which inputs influence the operation.
- What assumptions are made.
- What safe behavior is recognized.
- What limitations remain.

—

## 04. Query Architecture

Recommended query-pack architecture:

```text
customs/
├── javascript/
│   ├── qlpack.yml
│   ├── codeql-pack.lock.yml
│   ├── suites/
│   │   └── security.qls
│   ├── queries/
│   │   ├── sql-injection.ql
│   │   ├── command-injection.ql
│   │   └── ...
│   └── tests/
│
├── python/
│   ├── qlpack.yml
│   ├── codeql-pack.lock.yml
│   ├── suites/
│   │   └── security.qls
│   ├── queries/
│   │   ├── sql-injection.ql
│   │   └── ...
│   └── tests/
│
├── actions/
│   ├── qlpack.yml
│   ├── codeql-pack.lock.yml
│   ├── README.md
│   ├── suites/
│   │   └── security.qls
│   ├── queries/
│   │   ├── expression-injection.ql
│   │   └── ...
│   └── tests/
│
└── shared/
    ├── README.md
    └── documentation/
```

This is a recommended architecture. Actual files must be validated before being treated as implemented.

### 4.1 Query organization

Queries should be grouped by language and security responsibility.

Use descriptive filenames that reflect the detected security condition.

### 4.2 Query independence

Each query should have a clearly defined detection responsibility.

Avoid combining unrelated vulnerability classes into one query.

### 4.3 Reusable logic

Reusable executable predicates should be maintained in a properly configured CodeQL library pack when appropriate.

Do not place executable shared libraries in a documentation-only directory.

—

## 05. Query Naming and Identification

Every custom query must have a unique and stable identifier.

### 5.1 Query ID convention

Recommended convention:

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

These are naming examples, not claims that corresponding queries exist.

### 5.2 Naming requirements

Query names must:

- Identify the security condition.
- Avoid ambiguous terminology.
- Avoid unsupported severity claims.
- Remain stable across non-breaking changes.

### 5.3 Identifier stability

Do not change a query ID merely because its implementation has been improved.

A new identifier should be introduced only when a distinct detection rule or documented breaking change requires it.

Never reuse a retired query ID for an unrelated vulnerability.

—

## 06. Query Metadata Standards

All custom queries must provide valid metadata.

Example:

```ql
/**
 * @name Unsafe dynamic SQL construction
 * @description Detects untrusted input reaching an unsafe SQL execution operation.
 * @kind problem
 * @problem.severity error
 * @security-severity 8.0
 * @precision high
 * @id medorbits/javascript-sql-injection
 */
```

The example illustrates metadata structure only. Actual values must be justified by the query’s detection behavior.

### 6.1 Required metadata

Where applicable, define:

- `@name`
- `@description`
- `@kind`
- `@problem.severity`
- `@security-severity`
- `@precision`
- `@id`

### 6.2 Query kind

Use a query kind supported by the installed CodeQL libraries and appropriate to the result structure.

Common distinctions include:

- Problem queries.
- Path queries.
- Other supported query kinds.

A path query must provide the required path-query result structure.

Do not use problem-query metadata indiscriminately for a query that reports data-flow paths.

### 6.3 Severity

Use supported CodeQL problem-severity values.

Organizational severity classifications must remain separate from CodeQL metadata.

### 6.4 Security severity

Security severity must reflect the actual security impact.

Do not assign security scores automatically from organizational severity labels.

### 6.5 Precision

Precision must reflect the reliability of the detection.

Do not declare high precision without sufficient evidence from query design and regression testing.

—

## 07. Vulnerability Classification

Custom queries should cover relevant MedOrbits application and infrastructure security risks.

### 7.1 Injection vulnerabilities

- SQL injection.
- Command injection.
- Cross-site scripting.
- Dynamic code execution.
- Template injection.
- Workflow expression injection.

### 7.2 Application security

- Server-side request forgery.
- Path traversal.
- Unsafe deserialization.
- Open redirects.
- Prototype pollution.
- Regular expression denial of service.
- Insecure file handling.
- Sensitive information exposure.

### 7.3 Authentication and authorization

Where technically supported, analyze:

- Insecure authentication logic.
- Missing authorization checks.
- Unsafe access-control decisions.
- Improper trust of user-controlled identity data.

Do not claim that a query detects general authorization bypass unless its analysis models the relevant application behavior.

### 7.4 Infrastructure and automation

- Hardcoded credentials.
- Unsafe workflow configuration.
- Excessive workflow permissions.
- Unpinned third-party actions.
- Unsafe deployment configuration.
- Insecure workflow input handling.

Some configuration checks are structural or semantic analyses rather than conventional source-to-sink taint queries.

Use the appropriate query model for each detection.

—

## 08. Source and Sink Modeling

Queries that detect injection or unsafe data propagation must identify relevant sources and sinks.

### 8.1 Source requirements

Potential sources include:

- HTTP request parameters.
- Request bodies.
- Headers.
- Cookies.
- Uploaded files.
- Environment variables.
- Command-line arguments.
- External API responses.
- Database content originating from users.
- Message queues.
- Webhook payloads.
- Workflow event data.

Sources must be defined according to actual program behavior.

Do not treat every dynamic value as attacker-controlled.

### 8.2 Sink requirements

Potential sinks include:

- Database execution.
- Shell command execution.
- Dynamic code execution.
- Filesystem operations.
- HTML rendering.
- HTTP redirects.
- Deserialization.
- Template rendering.
- Process creation.
- Network requests.
- Workflow execution contexts.

A sink must represent a meaningful security-sensitive operation.

### 8.3 Source-to-sink analysis

Prefer source-to-sink analysis when the vulnerability depends on untrusted data reaching a dangerous operation.

Model relevant propagation through:

- Variable assignments.
- Function calls.
- Function returns.
- String concatenation.
- Object properties.
- Collections.
- Framework abstractions.

### 8.4 Sanitizer handling

Recognize only contextually appropriate sanitizers.

Examples include:

- Parameterized SQL queries.
- Context-aware HTML encoding.
- Safe process argument handling.
- Strict allowlist validation.
- Safe filesystem containment.
- Approved URL destination validation.

Generic escaping or validation must not automatically be considered universally safe.

—

## 09. Language-Specific Implementation

### 9.1 JavaScript / TypeScript

Use the supported JavaScript CodeQL libraries.

Relevant analysis areas include:

- HTTP request handling.
- Database access.
- Process execution.
- Dynamic evaluation.
- Filesystem operations.
- DOM manipulation.
- HTML rendering.
- Network requests.
- Template rendering.

Implementation requirements:

- Use supported JavaScript AST abstractions.
- Use appropriate data-flow APIs.
- Model framework behavior where necessary.
- Avoid relying solely on method names.
- Document framework-specific assumptions.

### 9.2 Python

Use the supported Python CodeQL libraries.

Relevant analysis areas include:

- Web request handling.
- Database operations.
- Process execution.
- File operations.
- Deserialization.
- Template rendering.
- Network requests.
- Environment configuration.

Implementation requirements:

- Use supported Python AST abstractions.
- Use appropriate Python data-flow APIs.
- Model framework-specific behavior where necessary.
- Avoid assuming every dynamic value is untrusted.
- Document relevant library assumptions.

### 9.3 GitHub Actions

Use the Actions CodeQL language and workflow libraries.

Relevant analysis areas include:

- Workflow inputs.
- Event metadata.
- Pull request context.
- Expression interpolation.
- Shell execution.
- Workflow permissions.
- Action references.
- Deployment configuration.

Implementation requirements:

- Use `import actions` and supported Actions abstractions where applicable.
- Model workflow and job configuration accurately.
- Distinguish workflow-level and job-level permissions.
- Review untrusted expression interpolation.
- Avoid JavaScript AST imports for workflow YAML analysis.

### 9.4 Separate implementation targets

Custom action JavaScript implementation code must be analyzed through the JavaScript query pack.

Do not confuse a workflow configuration query with an implementation-code query.

—

## 10. Query Design and Implementation

### 10.1 Prefer semantic analysis

Use AST, control-flow, data-flow and language-specific semantic models where appropriate.

Avoid queries based exclusively on:

- Regular expressions.
- Filename matching.
- Variable-name matching.
- Literal-string matching.
- Text searches.

Text-based checks may be useful for narrowly defined configuration conditions, but they must not claim to prove semantic exploitability without sufficient evidence.

### 10.2 Predicate design

Predicates should be:

- Small.
- Clearly named.
- Focused.
- Reusable where appropriate.
- Easy to review.
- Compatible with supported libraries.

### 10.3 Query scope

Avoid unnecessarily broad global predicates.

Restrict analysis to relevant sources, sinks and execution contexts.

### 10.4 API correctness

Use documented and supported CodeQL APIs.

Do not copy query code between language packs without verifying the relevant library definitions.

### 10.5 Comments

Comments should explain:

- Non-obvious query logic.
- Security assumptions.
- Source and sink decisions.
- Sanitizer limitations.
- Known false-positive conditions.

Do not use comments to conceal unsupported assumptions.

—

## 11. Query Precision and Accuracy

Every query must be reviewed for detection quality.

### 11.1 Precision

Precision reflects the proportion of reported findings that are relevant to the defined detection condition.

A query must not be marked high precision solely because it compiles.

### 11.2 Recall

Recall reflects the proportion of relevant vulnerabilities detected by the query.

A query with low false-positive volume may still have significant blind spots.

### 11.3 Required evaluation

Review:

- Correct source identification.
- Correct sink identification.
- Relevant flow propagation.
- Sanitizer recognition.
- Trust-boundary assumptions.
- False positives.
- False negatives.
- Framework coverage.
- Query execution performance.

### 11.4 Detection limitations

Document:

- Unsupported frameworks.
- Unmodeled APIs.
- Known propagation gaps.
- Context limitations.
- Assumptions about application behavior.

—

## 12. Query Testing

Every custom query must have reproducible regression coverage.

### 12.1 Positive tests

Positive tests must demonstrate that the intended vulnerability is detected.

### 12.2 Negative tests

Negative tests must demonstrate that safe implementations are not incorrectly reported.

### 12.3 Sanitizer tests

Where sanitization is relevant, test both:

- Correctly sanitized input.
- Incorrectly or incompletely sanitized input.

### 12.4 Boundary tests

Test relevant trust-boundary scenarios, including:

- Direct user input.
- Indirect user input.
- Stored user input.
- External service responses.
- Workflow event data.

### 12.5 Regression tests

Every meaningful query modification must be tested against existing fixtures.

### 12.6 Test command

Run from the repository root:

```bash
codeql test run \
  .github/codeql/queries/customs/javascript

codeql test run \
  .github/codeql/queries/customs/python

codeql test run \
  .github/codeql/queries/customs/actions
```

### 12.7 Test evidence

Preserve:

- Query ID.
- Test fixture.
- Expected results.
- Actual results.
- Execution status.
- Toolchain version.
- Source revision.

A successful compilation does not establish query correctness.

—

## 13. Query Compilation and Pack Validation

All executable query packs must validate independently.

### 13.1 Manifest validation

```bash
codeql pack check \
  .github/codeql/queries/customs/javascript

codeql pack check \
  .github/codeql/queries/customs/python

codeql pack check \
  .github/codeql/queries/customs/actions
```

### 13.2 Query compilation

```bash
codeql pack compile \
  .github/codeql/queries/customs/javascript

codeql pack compile \
  .github/codeql/queries/customs/python

codeql pack compile \
  .github/codeql/queries/customs/actions
```

### 13.3 Dependency validation

Dependencies must resolve using the actual pack manifests and supported CodeQL tooling.

Do not invent resolved dependency versions.

### 13.4 Compilation failures

Compilation failures must be investigated and corrected before the affected query pack is approved.

—

## 14. Query Performance

Query performance must be considered throughout development.

Review:

- Database size.
- Number of source candidates.
- Number of sink candidates.
- Data-flow scope.
- Interprocedural analysis.
- Predicate complexity.
- Recursive relationships.
- Execution time.
- Memory consumption.

### 14.1 Optimization

Use supported CodeQL abstractions and narrow analysis scope where appropriate.

Avoid unnecessary repeated computation.

Do not remove meaningful source or sink coverage solely to reduce execution time.

### 14.2 Performance regression

Material performance regressions must be documented and reviewed.

Where possible, compare query execution using representative databases and controlled toolchain versions.

—

## 15. Standard Query Duplication

Before creating a custom query, review existing standard CodeQL coverage.

### 15.1 Duplicate detection

Determine whether an existing standard query already detects the same security condition.

### 15.2 Custom query justification

A custom query may be justified when:

- MedOrbits-specific framework behavior is not modeled.
- A relevant application-specific sink is missing.
- A distinct configuration rule is required.
- The standard query does not meet a documented detection requirement.

### 15.3 Duplicate reporting

Avoid unnecessary duplicate findings.

When a custom query intentionally supplements standard coverage, document the distinction.

—

## 16. Remediation Guidance

Every security query must provide actionable remediation guidance.

Recommendations must identify the relevant security control.

Examples:

| Vulnerability | Remediation direction |
|—|—|
| SQL injection | Use parameterized queries |
| Command injection | Avoid shell interpretation and validate arguments |
| XSS | Apply context-aware output encoding |
| SSRF | Restrict and validate destination addresses |
| Path traversal | Enforce canonical path containment |
| Unsafe deserialization | Use safe serialization formats and trusted input handling |
| Hardcoded credentials | Use managed secret storage and rotate exposed credentials |
| Workflow expression injection | Avoid direct interpolation of untrusted values into executable shell contexts |
| Excessive workflow permissions | Apply least-privilege workflow and job permissions |

Do not provide generic recommendations that fail to address the actual vulnerable operation.

—

## 17. Query Review Checklist

Before approving a query, verify:

### Architecture

- [ ] Query belongs to the correct language pack.
- [ ] Language-specific libraries are used.
- [ ] Query responsibility is clearly defined.
- [ ] Duplicate standard coverage has been reviewed.

### Metadata

- [ ] Query name is meaningful.
- [ ] Description is accurate.
- [ ] Query kind is appropriate.
- [ ] Severity is supported.
- [ ] Security severity is justified where applicable.
- [ ] Precision is defensible.
- [ ] Query ID is unique and stable.

### Detection logic

- [ ] Source identification is justified.
- [ ] Sink identification is justified.
- [ ] Data-flow modeling is appropriate.
- [ ] Sanitizer behavior is reviewed.
- [ ] Trust boundaries are documented.
- [ ] False-positive conditions are documented.
- [ ] Known detection limitations are documented.

### Testing

- [ ] Positive tests exist.
- [ ] Negative tests exist.
- [ ] Regression tests pass.
- [ ] Relevant sanitizer tests pass.
- [ ] Performance has been reviewed.

### Release

- [ ] Query compiles.
- [ ] Dependencies resolve.
- [ ] Query suite includes the intended query.
- [ ] SARIF output is valid.
- [ ] Remediation guidance is actionable.
- [ ] Security review is complete.

—

## 18. Query Release and Versioning

Custom query packs must follow semantic versioning.

| Change | Version impact |
|—|—|
| Documentation correction | Patch |
| Query performance improvement without breaking behavior | Patch or Minor, according to impact |
| Detection enhancement | Minor |
| New query | Minor |
| Breaking query interface or compatibility change | Major |
| Breaking dependency compatibility | Major |

### 18.1 Release record

Each release must document:

- Query-pack version.
- Added queries.
- Removed queries.
- Modified query IDs.
- Severity changes.
- Precision changes.
- Dependency changes.
- Regression-test results.
- Known limitations.
- Compatibility requirements.
- Approval record.

### 18.2 Query ID stability

Query IDs must remain stable across non-breaking releases.

Any change affecting downstream finding identity must be documented.

—

## 19. Evidence and Traceability

Preserve evidence for each validated query-pack release.

Recommended evidence includes:

- Source commit.
- Query-pack manifest.
- Dependency lock file.
- CodeQL CLI version.
- Query ID inventory.
- Compilation results.
- Regression-test results.
- SARIF output.
- Security review.
- Approved exceptions.
- Release metadata.

Evidence must not contain:

- API keys.
- Passwords.
- Private keys.
- Authentication tokens.
- Sensitive production data.

Store evidence in the repository’s designated security evidence location.

—

## 20. Failure Handling

When query development or validation fails:

1. Identify the affected query.
2. Record the error.
3. Capture the relevant toolchain version.
4. Inspect query metadata.
5. Inspect dependencies.
6. Review language-specific API usage.
7. Correct the implementation.
8. Recompile the affected pack.
9. Rerun regression tests.
10. Review changed detection behavior.
11. Preserve validation evidence.

Do not convert a failed compilation or regression test into a successful validation status.

—

## 21. Maintenance Policy

The security engineering team must:

1. Review CodeQL library updates.
2. Maintain language compatibility.
3. Review new vulnerability patterns.
4. Maintain regression fixtures.
5. Investigate false positives.
6. Investigate false negatives.
7. Monitor query performance.
8. Review standard CodeQL query coverage.
9. Maintain query documentation.
10. Review dependency changes.
11. Preserve release history.
12. Revalidate affected queries after framework changes.

—

## 22. References

Use official documentation as the technical authority.

- CodeQL documentation: https://codeql.github.com/docs/
- Writing CodeQL queries: https://codeql.github.com/docs/writing-codeql-queries/
- CodeQL query metadata: https://codeql.github.com/docs/writing-codeql-queries/metadata-for-codeql-queries/
- CodeQL data-flow analysis: https://codeql.github.com/docs/writing-codeql-queries/about-data-flow-analysis/
- JavaScript and TypeScript: https://codeql.github.com/docs/codeql-language-guides/codeql-for-javascript/
- Python: https://codeql.github.com/docs/codeql-language-guides/codeql-for-python/
- GitHub Actions: https://codeql.github.com/docs/codeql-language-guides/codeql-for-github-actions/
- CodeQL query packs: https://docs.github.com/en/code-security/codeql-cli/using-the-advanced-functionality-of-the-codeql-cli/creating-and-working-with-codeql-packs

Verify current API names and library behavior against the installed CodeQL toolchain before implementation.

—

## 23. Governance

**Owner:** MedOrbits Global Security Engineering  
**Policy:** MO-CODEQL-DEV-001  
**Version:** 1.0.0  
**Classification:** Application Security  
**Status:** Maintained

All MedOrbits custom CodeQL queries must follow this development standard.

Query implementations must be technically defensible, language-compatible, reproducibly tested and supported by appropriate security evidence.

A query must not be described as production-validated solely because its source file exists.

—

**MEDORBITS GLOBAL SECURITY ENGINEERING**

*Design precisely. Detect accurately. Validate continuously.*
