# MedOrbits Global — CodeQL Query Review Checklist

**File:** `.github/codeql/queries/customs/shared/documentation/query-review-checklist.md`  
**Version:** 1.0.0  
**Policy:** MO-CODEQL-REVIEW-001  
**Project version:** 3.2.3  
**Classification:** Application Security  
**Owner:** MedOrbits Global Security Engineering  
**Status:** Maintained

—

## 01. Purpose

This document establishes the mandatory review checklist for custom CodeQL queries maintained by MedOrbits Global.

It defines review requirements for:

- Query architecture.
- Language compatibility.
- Query metadata.
- Vulnerability detection logic.
- Source and sink modeling.
- Data-flow analysis.
- Sanitizer recognition.
- False-positive and false-negative assessment.
- Regression testing.
- Performance.
- Security impact.
- SARIF output.
- Documentation.
- Release approval.

The objective is to ensure that custom queries are technically correct, maintainable, reproducible and suitable for security analysis.

This document defines review requirements. It does not certify that any query has passed review or validation.

—

## 02. Scope

This checklist applies to custom CodeQL query packs maintained under:

```text
.github/codeql/queries/customs/
```

Supported query languages include:

| Language | CodeQL identifier | Review focus |
|—|—|—|
| JavaScript / TypeScript | `javascript` | Application and web security |
| Python | `python` | Backend and application security |
| GitHub Actions | `actions` | Workflow and automation security |

JavaScript or TypeScript source code implementing custom GitHub Actions must be reviewed as JavaScript/TypeScript.

GitHub Actions workflow YAML must be reviewed using the Actions CodeQL language.

—

## 03. Review Status Definitions

Use the following statuses consistently.

| Status | Meaning |
|—|—|
| NOT_STARTED | Review has not started |
| IN_PROGRESS | Review is underway |
| PASS | Requirement is satisfied with evidence |
| FAIL | Requirement is not satisfied |
| BLOCKED | Review cannot proceed |
| NOT_APPLICABLE | Requirement does not apply, with justification |
| PENDING_APPROVAL | Technical review is complete but approval is outstanding |

A reviewer must not mark an item PASS without supporting evidence.

NOT_APPLICABLE must include a short explanation.

A failed mandatory gate must prevent query approval until resolved or handled through an authorized exception.

—

## 04. Review Record

Complete this information for each query review.

```yaml
review:
  review_id: “CODEQL-REVIEW-YYYYMMDD-001”
  query_id: “”
  query_name: “”
  query_file: “”
  language: “”
  query_pack: “”
  pack_version: “”
  project_version: “3.2.3”
  source_commit: “”
  reviewer: “”
  secondary_reviewer: “”
  review_date: “”
  codeql_cli_version: “”
  status: “NOT_STARTED”
  approval_status: “PENDING_APPROVAL”
```

Use a unique review ID for every review cycle.

Do not reuse an earlier review ID for a different review.

—

## 05. Architecture Review

### 5.1 Query placement

- [ ] Query is located in the correct language-specific pack.
- [ ] Query filename is descriptive.
- [ ] Query has one clearly defined detection responsibility.
- [ ] Query does not unnecessarily duplicate another custom query.
- [ ] Existing standard CodeQL coverage has been reviewed.
- [ ] Query dependencies are declared correctly.
- [ ] Query suite inclusion is appropriate.
- [ ] Documentation is available where required.

### 5.2 Pack architecture

- [ ] Pack manifest is valid.
- [ ] Pack name is unique.
- [ ] Pack version follows the project’s versioning policy.
- [ ] Dependencies are compatible with the actual CodeQL toolchain.
- [ ] Dependency lock file is consistent where used.
- [ ] Default query suite is valid where configured.
- [ ] No unsupported manifest fields are present.

### 5.3 Separation of languages

- [ ] JavaScript queries use JavaScript CodeQL libraries.
- [ ] Python queries use Python CodeQL libraries.
- [ ] Actions workflow queries use Actions CodeQL libraries.
- [ ] Actions workflow YAML is not analyzed through JavaScript AST abstractions.
- [ ] Custom action implementation code is treated separately from workflow YAML.

—

## 06. Query Metadata Review

### 6.1 Identity

- [ ] Query has a unique `@id`.
- [ ] Query ID follows naming conventions.
- [ ] Query ID is stable.
- [ ] Query name is meaningful.
- [ ] Query description accurately describes detection behavior.

### 6.2 Classification

- [ ] `@kind` matches the query result structure.
- [ ] `@problem.severity` is appropriate.
- [ ] `@security-severity` is justified where applicable.
- [ ] `@precision` is defensible.
- [ ] CWE references are relevant.
- [ ] Tags are supported.
- [ ] No unsupported metadata annotations are used.

### 6.3 Metadata consistency

- [ ] Metadata matches actual query behavior.
- [ ] Description does not claim unsupported coverage.
- [ ] Severity is not confused with precision.
- [ ] Query ID does not conflict with another query.
- [ ] Metadata changes are documented.

—

## 07. Detection Logic Review

### 7.1 Security condition

- [ ] Security condition is clearly defined.
- [ ] Vulnerability class is identified.
- [ ] Relevant application behavior is understood.
- [ ] Detection assumptions are documented.
- [ ] Query does not depend exclusively on superficial naming patterns.
- [ ] Query logic has a clear security rationale.

### 7.2 AST and semantic analysis

- [ ] Appropriate language-specific AST abstractions are used.
- [ ] Semantic behavior is considered where necessary.
- [ ] Control-flow assumptions are valid.
- [ ] Function and method behavior is modeled appropriately.
- [ ] Relevant framework abstractions are considered.
- [ ] Unsupported APIs are not referenced.

### 7.3 Source analysis

Where source modeling applies:

- [ ] User-controlled inputs are identified.
- [ ] External data sources are considered.
- [ ] Request parameters are modeled where relevant.
- [ ] Request bodies are modeled where relevant.
- [ ] Headers and cookies are considered where relevant.
- [ ] File uploads are considered where relevant.
- [ ] Environment and command-line inputs are considered where relevant.
- [ ] Source assumptions are documented.

### 7.4 Sink analysis

Where sink modeling applies:

- [ ] Security-sensitive operations are identified.
- [ ] Relevant database operations are considered.
- [ ] Command execution operations are considered.
- [ ] Filesystem operations are considered.
- [ ] Dynamic code execution is considered.
- [ ] Rendering operations are considered.
- [ ] Network operations are considered.
- [ ] Sink assumptions are documented.

### 7.5 Data-flow analysis

Where data-flow analysis applies:

- [ ] Correct data-flow library is imported.
- [ ] Appropriate source abstractions are used.
- [ ] Appropriate sink abstractions are used.
- [ ] Flow propagation is justified.
- [ ] Interprocedural behavior is considered where needed.
- [ ] Taint tracking is used only when appropriate.
- [ ] Sanitizer handling is justified.
- [ ] Path-query result structure is valid when required.

—

## 08. Sanitizer and Trust-Boundary Review

### 8.1 Sanitizers

- [ ] Sanitizers are identified by actual security behavior.
- [ ] Context-specific encoding is distinguished from generic escaping.
- [ ] Parameterized database queries are treated appropriately.
- [ ] Validation is not automatically treated as sanitization.
- [ ] Partial sanitization is not treated as universally safe.
- [ ] Sanitizer assumptions are documented.
- [ ] Regression tests cover sanitized and unsanitized cases.

### 8.2 Trust boundaries

- [ ] Untrusted input boundaries are identified.
- [ ] External system boundaries are considered.
- [ ] Stored user-controlled data is considered where relevant.
- [ ] Authentication context is not assumed without evidence.
- [ ] Authorization assumptions are documented.
- [ ] Trust-boundary transitions are modeled appropriately.

—

## 09. GitHub Actions-Specific Review

For queries in the Actions pack:

### 9.1 Workflow structure

- [ ] Workflow event triggers are analyzed correctly.
- [ ] Workflow-level configuration is considered.
- [ ] Job-level configuration is considered.
- [ ] Step-level configuration is considered.
- [ ] Relevant workflow relationships are modeled.

### 9.2 Expression handling

- [ ] Untrusted event data is identified where relevant.
- [ ] Expression interpolation is reviewed.
- [ ] Shell execution contexts are considered.
- [ ] Unsafe interpolation is distinguished from safe handling.
- [ ] Detection logic uses supported Actions abstractions.

### 9.3 Permissions

- [ ] Workflow-level permissions are reviewed.
- [ ] Job-level permission overrides are considered.
- [ ] Least-privilege assumptions are documented.
- [ ] Excessive permissions are identified using defensible criteria.

### 9.4 Third-party actions

- [ ] Action references are identified correctly.
- [ ] Pinning rules are appropriate.
- [ ] Version tags are distinguished from immutable commit references.
- [ ] Local action references are treated appropriately.
- [ ] Reusable workflow references are considered where applicable.

### 9.5 Pull request workflows

- [ ] Pull request event behavior is modeled correctly.
- [ ] Privileged workflow contexts are considered.
- [ ] Untrusted contribution boundaries are evaluated.
- [ ] Secret exposure assumptions are documented.
- [ ] Deployment and write permissions are considered.

—

## 10. False-Positive Review

- [ ] Expected false-positive scenarios are documented.
- [ ] Safe API usage is evaluated.
- [ ] Correct sanitizer behavior is recognized.
- [ ] Framework-specific safe behavior is considered.
- [ ] Duplicate findings are reviewed.
- [ ] Heuristic detections are identified as such.
- [ ] Finding locations are useful.
- [ ] Query precision classification is supported by evidence.

A query must not be classified as high precision merely because it produces few results.

—

## 11. False-Negative Review

- [ ] Relevant vulnerable examples are tested.
- [ ] Indirect data-flow paths are considered.
- [ ] Function boundaries are considered where relevant.
- [ ] Alternative API forms are reviewed.
- [ ] Framework variants are considered.
- [ ] Stored and external input scenarios are considered where applicable.
- [ ] Relevant execution contexts are considered.
- [ ] Known coverage gaps are documented.

A low false-positive rate does not establish sufficient detection coverage.

—

## 12. Regression Test Review

### 12.1 Positive tests

- [ ] Positive test fixtures exist.
- [ ] Vulnerable behavior is represented.
- [ ] Expected findings are documented.
- [ ] Relevant finding locations are checked.

### 12.2 Negative tests

- [ ] Safe behavior is represented.
- [ ] Expected absence of findings is checked.
- [ ] Safe API usage is tested.
- [ ] Relevant sanitizers are tested.

### 12.3 Boundary tests

- [ ] Direct input is tested.
- [ ] Indirect input is tested where relevant.
- [ ] Cross-function flow is tested where relevant.
- [ ] Framework-specific behavior is tested where relevant.
- [ ] Relevant trust-boundary scenarios are tested.

### 12.4 Regression execution

Run from the repository root:

```bash
codeql test run \
  .github/codeql/queries/customs/javascript

codeql test run \
  .github/codeql/queries/customs/python

codeql test run \
  .github/codeql/queries/customs/actions
```

- [ ] Relevant tests execute successfully.
- [ ] Expected results match actual results.
- [ ] Failures are documented.
- [ ] Test evidence is preserved.

—

## 13. Compilation and Dependency Review

### 13.1 Pack validation

```bash
codeql pack check \
  .github/codeql/queries/customs/javascript

codeql pack check \
  .github/codeql/queries/customs/python

codeql pack check \
  .github/codeql/queries/customs/actions
```

### 13.2 Compilation

```bash
codeql pack compile \
  .github/codeql/queries/customs/javascript

codeql pack compile \
  .github/codeql/queries/customs/python

codeql pack compile \
  .github/codeql/queries/customs/actions
```

Review:

- [ ] Pack validation succeeds.
- [ ] Query compilation succeeds.
- [ ] Dependencies resolve.
- [ ] Dependency versions are compatible.
- [ ] No unsupported library APIs are used.
- [ ] Compiler warnings are reviewed.
- [ ] Toolchain version is recorded.

Compilation alone does not prove query correctness.

—

## 14. Performance Review

- [ ] Query execution time is acceptable.
- [ ] Memory consumption is reasonable.
- [ ] Candidate selection is appropriately scoped.
- [ ] Data-flow analysis is not unnecessarily broad.
- [ ] Expensive predicates are reviewed.
- [ ] Duplicate computation is minimized.
- [ ] Performance regressions are documented.
- [ ] Representative database behavior is considered.

Do not sacrifice meaningful security coverage solely to improve performance.

—

## 15. SARIF and Reporting Review

- [ ] SARIF output is generated where required.
- [ ] SARIF output is valid.
- [ ] Rule ID matches the query ID.
- [ ] Rule name is meaningful.
- [ ] Description is accurate.
- [ ] Severity mapping is appropriate.
- [ ] CWE tags are represented correctly where applicable.
- [ ] Finding locations are useful.
- [ ] Path information is present where expected.
- [ ] Duplicate reporting is reviewed.
- [ ] Downstream finding identity is preserved.

Do not assume successful compilation proves valid SARIF output.

—

## 16. Remediation Guidance Review

- [ ] Remediation advice addresses the actual vulnerability.
- [ ] Guidance is technically correct.
- [ ] Recommended APIs or controls are appropriate.
- [ ] Context-specific security requirements are considered.
- [ ] Recommendations do not create new vulnerabilities.
- [ ] Guidance is understandable to application developers.
- [ ] Limitations are documented where necessary.

Examples:

| Vulnerability | Expected remediation direction |
|—|—|
| SQL injection | Parameterized queries |
| Command injection | Avoid shell interpretation and validate arguments |
| XSS | Context-aware output encoding |
| SSRF | Destination validation and network restrictions |
| Path traversal | Canonical path containment |
| Unsafe deserialization | Safe serialization and trusted input handling |
| Hardcoded credentials | Managed secrets and credential rotation |
| Workflow expression injection | Safe handling of untrusted workflow data |

—

## 17. Security and Supply-Chain Review

- [ ] Query source is reviewed.
- [ ] Query dependencies are reviewed.
- [ ] Dependency provenance is understood.
- [ ] Pack manifests are reviewed.
- [ ] Lock files are reviewed where used.
- [ ] No embedded credentials exist.
- [ ] No sensitive production data is included in test fixtures.
- [ ] External dependencies are justified.
- [ ] Toolchain compatibility is recorded.
- [ ] Changes are traceable to a source commit.

—

## 18. Documentation Review

- [ ] Query purpose is documented.
- [ ] Vulnerability class is documented.
- [ ] Detection assumptions are documented.
- [ ] Source and sink behavior is documented where relevant.
- [ ] Sanitizer assumptions are documented.
- [ ] Known limitations are documented.
- [ ] Remediation guidance is available.
- [ ] Metadata is consistent with documentation.
- [ ] Test expectations are documented.
- [ ] Related policy references are accurate.

—

## 19. Release Readiness Review

- [ ] Architecture review completed.
- [ ] Metadata review completed.
- [ ] Detection logic review completed.
- [ ] Regression testing completed.
- [ ] Compilation completed.
- [ ] Dependency review completed.
- [ ] Performance review completed.
- [ ] False-positive review completed.
- [ ] False-negative review completed.
- [ ] SARIF review completed where applicable.
- [ ] Documentation review completed.
- [ ] Security approval recorded.
- [ ] Release evidence preserved.

A query must not be approved for release while a mandatory review gate remains failed or unresolved.

—

## 20. Review Findings Register

Use the following format to document review findings.

| Field | Required information |
|—|—|
| Finding ID | Unique review finding identifier |
| Query ID | Affected query |
| Category | Architecture, metadata, logic, testing, security or performance |
| Description | Detailed issue |
| Severity | Organizational classification |
| Evidence | Test, code or analysis reference |
| Remediation | Required corrective action |
| Owner | Responsible person |
| Due date | Target completion date |
| Status | Open, in progress, resolved or accepted |
| Reviewer | Reviewing person |

### 20.1 Finding closure

A finding may be closed only when:

- Corrective action is completed.
- Relevant tests are rerun.
- Evidence is preserved.
- Reviewer verifies the correction.

### 20.2 Risk acceptance

Risk acceptance must be explicit, documented, time-limited where appropriate and approved by an authorized reviewer.

Acceptance does not convert an unresolved technical defect into a passing test result.

—

## 21. Final Review Decision

Record the final review outcome.

```yaml
final_review:
  review_id: “CODEQL-REVIEW-YYYYMMDD-001”
  query_id: “”
  decision: “PENDING_APPROVAL”
  mandatory_checks_passed: false
  unresolved_critical_findings: 0
  unresolved_high_findings: 0
  unresolved_other_findings: 0
  exceptions:
    approved: false
    references: []
  reviewer: “”
  approver: “”
  approval_date: “”
  source_commit: “”
  evidence_location: “”
  notes: “”
```

Use the following decisions:

- `APPROVED`
- `APPROVED_WITH_EXCEPTION`
- `REJECTED`
- `PENDING_APPROVAL`

Only authorized reviewers may approve a query.

—

## 22. Review Evidence Requirements

Maintain the following evidence where applicable:

```text
evidence/
└── codeql/
    └── query-reviews/
        └── REVIEW-ID/
            ├── review-record.yml
            ├── metadata-validation.log
            ├── compilation.log
            ├── regression-test.log
            ├── sarif-validation.log
            ├── findings-register.csv
            └── approval-record.yml
```

This is a recommended evidence structure. It does not establish that these directories or files currently exist.

Evidence must be:

- Traceable.
- Reproducible.
- Associated with a source revision.
- Protected from unauthorized modification.
- Free from secrets and unnecessary sensitive data.

—

## 23. Review Maintenance

Review this checklist when:

- CodeQL CLI versions change.
- Query libraries change.
- New language packs are introduced.
- Query metadata standards change.
- Security requirements change.
- New vulnerability classes are introduced.
- Material false-positive or false-negative issues are discovered.
- SARIF integration changes.
- Query architecture changes.

Updates must preserve historical review records.

—

## 24. References

Use official documentation as the technical authority.

- CodeQL documentation: https://codeql.github.com/docs/
- Writing CodeQL queries: https://codeql.github.com/docs/writing-codeql-queries/
- Query metadata: https://codeql.github.com/docs/writing-codeql-queries/metadata-for-codeql-queries/
- Data-flow analysis: https://codeql.github.com/docs/writing-codeql-queries/about-data-flow-analysis/
- JavaScript and TypeScript: https://codeql.github.com/docs/codeql-language-guides/codeql-for-javascript/
- Python: https://codeql.github.com/docs/codeql-language-guides/codeql-for-python/
- GitHub Actions: https://codeql.github.com/docs/codeql-language-guides/codeql-for-github-actions/
- CodeQL CLI: https://docs.github.com/en/code-security/codeql-cli

Verify all language-specific APIs and commands against the installed CodeQL toolchain.

—

## 25. Governance

**Owner:** MedOrbits Global Security Engineering  
**Policy:** MO-CODEQL-REVIEW-001  
**Version:** 1.0.0  
**Classification:** Application Security  
**Status:** Maintained

All custom CodeQL queries must undergo the applicable technical review before release.

Review decisions must be evidence-based, reproducible and traceable.

No query may be described as approved, validated or production-ready solely because a review checklist has been created.

—

**MEDORBITS GLOBAL SECURITY ENGINEERING**

*Review rigorously. Validate reproducibly. Release responsibly.*
