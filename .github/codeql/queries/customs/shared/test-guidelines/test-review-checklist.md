# MedOrbits Global — CodeQL Test Review Checklist

**File:** `.github/codeql/queries/customs/shared/test-guidelines/test-review-checklist.md`  
**Version:** 1.0.0  
**Policy:** MO-CODEQL-TEST-REVIEW-001  
**Project version:** 3.2.3  
**Classification:** Application Security  
**Owner:** MedOrbits Global Security Engineering  
**Status:** Maintained

—

## 01. Purpose

This checklist defines the mandatory review process for custom CodeQL query tests maintained by MedOrbits Global.

It is intended to verify that:

- Query tests are technically correct.
- Positive and negative cases are adequately represented.
- Security assumptions are validated.
- Query behavior is reproducible.
- False positives and false negatives are considered.
- Regression coverage is maintained.
- Test execution evidence is complete.
- Query changes meet release requirements.

The checklist applies to new queries, modified queries, dependency updates, query-suite changes, testing infrastructure changes and CodeQL toolchain upgrades.

This document defines review requirements. It does not represent completed test execution or approval.

—

## 02. Review Information

Complete this section for each formal review.

| Field | Value |
|—|—|
| Review ID | `REVIEW-ID` |
| Project | MedOrbits Global |
| Project version | `3.2.3` |
| Query pack | To be recorded |
| Query ID | To be recorded |
| Query version | To be recorded |
| CodeQL language | `javascript`, `python` or `actions` |
| Source branch | To be recorded |
| Source commit | To be recorded |
| CodeQL CLI version | To be recorded |
| Reviewer | To be recorded |
| Review date | To be recorded |
| Related issue / PR | To be recorded |
| Review status | `PENDING` |

Do not leave mandatory review information undocumented when approving a query.

—

## 03. Review Status Definitions

| Status | Meaning |
|—|—|
| PASS | Requirement verified and accepted |
| FAIL | Requirement reviewed and not satisfied |
| BLOCKED | Review cannot proceed because a prerequisite is unavailable |
| NOT RUN | Validation has not been executed |
| NOT APPLICABLE | Requirement does not apply, with documented rationale |
| WAIVED | Formal exception approved by an authorized reviewer |

A `WAIVED` item must not be treated as a successful test.

A `NOT APPLICABLE` item must include a reason.

A `NOT RUN` item must not be represented as passed.

—

## 04. Query Architecture Review

### 4.1 Language and pack selection

- [ ] Query is stored in the correct language-specific pack.
- [ ] Query uses the correct CodeQL language identifier.
- [ ] JavaScript and TypeScript queries use supported JavaScript abstractions.
- [ ] Python queries use supported Python abstractions.
- [ ] GitHub Actions workflow queries use the `actions` language.
- [ ] JavaScript custom action implementation is analyzed separately from workflow YAML.
- [ ] Query imports are compatible with the declared language.
- [ ] Query does not depend on an incompatible language library.
- [ ] Query suite references the intended query pack.

### 4.2 Pack organization

- [ ] Pack manifest is present.
- [ ] Pack name is unique and appropriate.
- [ ] Pack version is documented.
- [ ] Dependencies are explicitly declared.
- [ ] Dependency constraints are supported.
- [ ] Lock-file policy is followed where applicable.
- [ ] Query files are located in the intended directory.
- [ ] Test fixtures are organized and traceable.
- [ ] No accidental duplicate query implementations exist.

### Review notes

```text
Pack architecture findings:

Language compatibility findings:

Dependency findings:

Required corrections:
```

—

## 05. Query Metadata Review

- [ ] Query has a unique and stable `@id`.
- [ ] Query has a meaningful `@name`.
- [ ] Query description accurately explains the detected condition.
- [ ] Query `@kind` is supported by the installed CodeQL toolchain.
- [ ] Query problem severity is appropriate.
- [ ] Security severity is appropriate where applicable.
- [ ] Precision classification is valid.
- [ ] CWE tags are relevant where applicable.
- [ ] Security tags are appropriate.
- [ ] Metadata does not overstate query coverage.
- [ ] Query metadata matches the actual implementation.
- [ ] Metadata compiles successfully.

### Review notes

```text
Metadata findings:

Severity rationale:

Precision rationale:

Required corrections:
```

—

## 06. Positive Test Review

Positive tests must demonstrate that the query identifies representative vulnerable behavior.

- [ ] At least one representative positive scenario exists.
- [ ] Test scenario matches the query’s intended security objective.
- [ ] Relevant untrusted sources are represented.
- [ ] Relevant security-sensitive sinks are represented.
- [ ] Data-flow propagation is tested where applicable.
- [ ] Direct input paths are tested.
- [ ] Indirect input paths are tested where applicable.
- [ ] Cross-function behavior is tested where applicable.
- [ ] Framework-specific behavior is tested where applicable.
- [ ] Expected finding locations are correct.
- [ ] Expected query identifiers are correct.
- [ ] Test results match reviewed expectations.

### Review notes

```text
Positive test scenarios:

Expected findings:

Observed findings:

Uncovered vulnerable scenarios:
```

—

## 07. Negative Test Review

Negative tests must demonstrate that representative safe behavior is not reported.

- [ ] Safe input handling is represented.
- [ ] Parameterized database operations are tested where applicable.
- [ ] Contextually correct output encoding is tested where applicable.
- [ ] Safe process execution is tested where applicable.
- [ ] Constrained file access is tested where applicable.
- [ ] Safe workflow configurations are tested where applicable.
- [ ] Properly applied sanitizers are tested.
- [ ] Trusted and untrusted input distinctions are reviewed.
- [ ] No unexpected findings are produced.
- [ ] Negative expectations are supported by actual execution.

### Review notes

```text
Negative test scenarios:

Unexpected findings:

Potential false positives:

Required corrections:
```

—

## 08. Source and Sink Review

### 8.1 Source validation

- [ ] Sources represent relevant untrusted input.
- [ ] User-controlled input is modeled correctly.
- [ ] External service responses are considered where relevant.
- [ ] Stored untrusted values are considered where relevant.
- [ ] Workflow event input is modeled correctly where applicable.
- [ ] Source modeling is not unnecessarily broad.
- [ ] Source assumptions are documented.

### 8.2 Sink validation

- [ ] Sinks represent actual security-sensitive operations.
- [ ] Sink APIs are supported by the selected language library.
- [ ] Sink arguments are correctly identified.
- [ ] Relevant execution contexts are considered.
- [ ] Sink modeling is not unnecessarily broad.
- [ ] Sink assumptions are documented.

### 8.3 Data-flow validation

- [ ] Direct data flow is tested.
- [ ] Indirect data flow is tested where applicable.
- [ ] Interprocedural flow is reviewed.
- [ ] Relevant object and property flows are considered.
- [ ] Framework abstractions are evaluated.
- [ ] Data-flow paths are explainable.
- [ ] Unexpected flow paths are investigated.

### Review notes

```text
Source findings:

Sink findings:

Data-flow findings:

Required corrections:
```

—

## 09. Sanitizer and Barrier Review

- [ ] Relevant sanitizers are identified.
- [ ] Sanitizer behavior is tested in positive and negative scenarios.
- [ ] Sanitizers are context-specific.
- [ ] Partial validation is not treated as complete sanitization.
- [ ] Sanitizer placement is evaluated.
- [ ] Sanitizer assumptions are documented.
- [ ] Security barriers do not suppress valid vulnerable paths.
- [ ] Safe and unsafe flows are distinguished correctly.

### Review notes

```text
Sanitizer assumptions:

Barrier behavior:

Unresolved security concerns:
```

—

## 10. Language-Specific Review

### 10.1 JavaScript / TypeScript

- [ ] Relevant JavaScript APIs are modeled.
- [ ] TypeScript behavior is considered where applicable.
- [ ] Browser-side and server-side contexts are distinguished.
- [ ] Framework-specific behavior is evaluated.
- [ ] Asynchronous execution patterns are considered where relevant.
- [ ] Dynamic execution and command operations are reviewed.
- [ ] Relevant interprocedural behavior is tested.

### 10.2 Python

- [ ] Relevant Python APIs are modeled.
- [ ] Function and method behavior is evaluated.
- [ ] Framework-specific behavior is considered.
- [ ] File-system and process operations are reviewed.
- [ ] Deserialization behavior is evaluated where relevant.
- [ ] Relevant interprocedural behavior is tested.

### 10.3 GitHub Actions

- [ ] Workflow YAML is tested using the Actions language.
- [ ] Event triggers are reviewed.
- [ ] Workflow permissions are reviewed.
- [ ] Action references are reviewed.
- [ ] Expression interpolation is reviewed.
- [ ] Untrusted event data is considered.
- [ ] Secrets and environment handling are considered.
- [ ] Job and step configuration is reviewed.
- [ ] Reusable workflows are considered where supported.
- [ ] Workflow findings have accurate locations.

### 10.4 Custom GitHub Action implementation

- [ ] JavaScript/TypeScript implementation is tested separately.
- [ ] Input validation is reviewed.
- [ ] Command execution is reviewed.
- [ ] Token handling is reviewed.
- [ ] File and network access are reviewed.
- [ ] Error handling is considered.

### Review notes

```text
Language-specific findings:

Compatibility issues:

Required corrections:
```

—

## 11. False-Positive Review

- [ ] Existing false positives are reviewed.
- [ ] Safe API usage is represented.
- [ ] Correct sanitizer behavior is represented.
- [ ] Framework-specific safe behavior is considered.
- [ ] Trust-boundary assumptions are verified.
- [ ] Findings are not suppressed without justification.
- [ ] Suppressions have traceable ownership.
- [ ] Risk acceptance is documented separately.
- [ ] Regression tests exist for corrected false positives.

### Review notes

```text
False-positive findings:

Root cause:

Corrective action:

Regression test reference:
```

—

## 12. False-Negative Review

- [ ] Relevant vulnerable patterns are considered.
- [ ] Missing sources are investigated.
- [ ] Missing sinks are investigated.
- [ ] Indirect data flow is evaluated.
- [ ] Framework abstractions are reviewed.
- [ ] Alternative API patterns are considered.
- [ ] Relevant sanitizer assumptions are challenged.
- [ ] Detection limitations are documented.
- [ ] Regression tests exist for corrected false negatives.

### Review notes

```text
Potential false negatives:

Detection limitations:

Corrective action:

Regression test reference:
```

—

## 13. Regression Review

- [ ] Existing test suite is executed.
- [ ] Previously passing positive tests remain passing.
- [ ] Previously passing negative tests remain passing.
- [ ] Expected result changes are explained.
- [ ] Changed behavior is reviewed.
- [ ] Related queries are checked for regressions.
- [ ] Query dependency changes are evaluated.
- [ ] CodeQL library upgrades are evaluated.
- [ ] Regression evidence is preserved.

### Review notes

```text
Regression test execution:

Changed expectations:

Regression findings:

Approval rationale:
```

—

## 14. Compilation and Pack Validation

- [ ] CodeQL CLI version is recorded.
- [ ] Pack manifest validation completed.
- [ ] Dependencies resolve successfully.
- [ ] Query compilation completed.
- [ ] No unresolved imports remain.
- [ ] No unsupported APIs remain.
- [ ] No unresolved compilation errors remain.
- [ ] Query suite references are valid.
- [ ] Test fixtures are discoverable.

Suggested validation commands:

```bash
codeql version

codeql pack check \
  .github/codeql/queries/customs/javascript

codeql pack check \
  .github/codeql/queries/customs/python

codeql pack check \
  .github/codeql/queries/customs/actions

codeql pack compile \
  .github/codeql/queries/customs/javascript

codeql pack compile \
  .github/codeql/queries/customs/python

codeql pack compile \
  .github/codeql/queries/customs/actions
```

Record actual command output and exit status.

Compilation success alone does not establish functional correctness.

—

## 15. Test Execution Review

- [ ] Positive tests executed.
- [ ] Negative tests executed.
- [ ] Regression tests executed.
- [ ] Language-specific tests executed.
- [ ] Relevant boundary tests executed.
- [ ] Test results match expectations.
- [ ] Test failures are documented.
- [ ] Blocked tests are documented.
- [ ] Skipped tests have a reason.
- [ ] Test execution logs are retained.
- [ ] Source commit is recorded.
- [ ] CodeQL version is recorded.

Suggested execution commands:

```bash
codeql test run \
  .github/codeql/queries/customs/javascript

codeql test run \
  .github/codeql/queries/customs/python

codeql test run \
  .github/codeql/queries/customs/actions
```

Do not mark tests as passed when execution evidence is unavailable.

—

## 16. Performance Review

- [ ] Query execution time is recorded.
- [ ] Test environment is documented.
- [ ] Database scale is documented where practical.
- [ ] Memory usage is reviewed where available.
- [ ] Performance regressions are investigated.
- [ ] Expensive predicates are reviewed.
- [ ] Unnecessary data-flow expansion is investigated.
- [ ] Performance trade-offs are documented.
- [ ] Security coverage is not weakened without review.

### Review notes

```text
Execution environment:

Execution duration:

Memory observations:

Performance issues:

Required optimizations:
```

—

## 17. Evidence Review

- [ ] Test summary exists.
- [ ] Test logs are available.
- [ ] Compilation output is available.
- [ ] Pack validation output is available.
- [ ] Query identity is recorded.
- [ ] Pack version is recorded.
- [ ] Source commit is recorded.
- [ ] CodeQL version is recorded.
- [ ] Expected and actual results are recorded.
- [ ] Reviewer identity is recorded.
- [ ] Execution timestamp is recorded.
- [ ] Evidence references are valid.
- [ ] Sensitive information is excluded.
- [ ] Evidence retention requirements are followed.

Recommended evidence structure:

```text
evidence/
└── codeql/
    └── tests/
        └── BUILD-ID/
            ├── test-summary.json
            ├── javascript-test.log
            ├── python-test.log
            ├── actions-test.log
            ├── compilation.log
            ├── pack-validation.log
            ├── performance-summary.json
            └── review-record.yml
```

This is a recommended structure, not a claim that these files currently exist.

—

## 18. CI/CD Review

- [ ] Relevant query changes trigger validation.
- [ ] Required test stages execute in CI.
- [ ] CodeQL CLI version is controlled.
- [ ] Dependencies resolve reproducibly.
- [ ] Test failures propagate as failed workflow status.
- [ ] Required permissions follow least privilege.
- [ ] Logs and evidence are preserved.
- [ ] Release gates use actual test results.
- [ ] No workflow falsely reports skipped tests as passed.
- [ ] Custom query packs are explicitly included in the intended analysis workflow.

### Review notes

```text
Workflow reference:

Trigger conditions:

Execution results:

Permission findings:

Required corrections:
```

—

## 19. Security and Governance Review

- [ ] Query objective is security-relevant.
- [ ] Detection logic is technically justified.
- [ ] Security severity is appropriate.
- [ ] Precision is appropriate.
- [ ] Finding descriptions are actionable.
- [ ] Remediation guidance is accurate.
- [ ] Known limitations are documented.
- [ ] Suppressions are justified.
- [ ] Exceptions have appropriate approval.
- [ ] No credentials or secrets appear in fixtures.
- [ ] No unnecessary personal data appears in test evidence.
- [ ] Changes have been reviewed by an authorized reviewer.

—

## 20. Defect Register

Record unresolved issues identified during review.

| ID | Finding | Severity | Owner | Status | Release blocking |
|—|—|—|—|—|—|
| DEF-001 | To be recorded | To be assessed | To be assigned | OPEN | To be assessed |

Recommended statuses:

- OPEN
- INVESTIGATING
- FIXED
- VERIFIED
- ACCEPTED
- DEFERRED

A deferred defect must have documented ownership, rationale and review date.

—

## 21. Review Summary

### 21.1 Checklist results

| Review category | Status | Evidence reference |
|—|—|—|
| Query architecture | NOT RUN | Pending |
| Metadata | NOT RUN | Pending |
| Positive tests | NOT RUN | Pending |
| Negative tests | NOT RUN | Pending |
| Source and sink | NOT RUN | Pending |
| Sanitizers and barriers | NOT RUN | Pending |
| Language-specific behavior | NOT RUN | Pending |
| False positives | NOT RUN | Pending |
| False negatives | NOT RUN | Pending |
| Regression | NOT RUN | Pending |
| Compilation | NOT RUN | Pending |
| Test execution | NOT RUN | Pending |
| Performance | NOT RUN | Pending |
| Evidence | NOT RUN | Pending |
| CI/CD | NOT RUN | Pending |
| Governance | NOT RUN | Pending |

### 21.2 Final review decision

Select one:

- [ ] APPROVED
- [ ] APPROVED WITH DOCUMENTED EXCEPTIONS
- [ ] REQUIRES CORRECTIONS
- [ ] REJECTED
- [ ] BLOCKED
- [ ] PENDING

Approval must not be granted while mandatory release-blocking conditions remain unresolved.

### 21.3 Reviewer comments

```text
Review summary:

Confirmed strengths:

Outstanding concerns:

Required corrective actions:

Release recommendation:
```

—

## 22. Approval Record

| Role | Name | Decision | Date | Reference |
|—|—|—|—|—|
| Query developer | Pending | Pending | Pending | Pending |
| Security reviewer | Pending | Pending | Pending | Pending |
| Release approver | Pending | Pending | Pending | Pending |

Approval must be recorded through the repository’s authorized review and release process.

A completed checklist does not independently authorize production deployment.

—

## 23. Related Documentation

- `README.md` — Test-guidelines directory overview.
- `test-strategy.md` — Overall query testing strategy.
- `test-coverage.md` — Test coverage requirements.
- `regression-testing.md` — Regression testing requirements.
- `test-fixtures.md` — Test fixture design and organization.
- `false-positive-testing.md` — False-positive evaluation.
- `false-negative-testing.md` — False-negative evaluation.
- `performance-testing.md` — Query performance testing.
- `test-automation.md` — Automated test execution.
- `test-evidence.md` — Test evidence requirements.
- `../documentation/query-development.md` — Query development policy.
- `../documentation/query-metadata.md` — Query metadata requirements.
- `../documentation/false-positive-management.md` — Finding classification and governance.
- `../documentation/compatibility-policy.md` — CodeQL compatibility requirements.

Related documents must be verified before being treated as implemented repository requirements.

—

## 24. References

- CodeQL documentation: https://codeql.github.com/docs/
- CodeQL CLI testing: https://codeql.github.com/docs/codeql-cli/testing-custom-queries/
- CodeQL query packs: https://docs.github.com/en/code-security/codeql-cli/using-the-advanced-functionality-of-the-codeql-cli/creating-and-working-with-codeql-packs
- JavaScript CodeQL: https://codeql.github.com/docs/codeql-language-guides/codeql-for-javascript/
- Python CodeQL: https://codeql.github.com/docs/codeql-language-guides/codeql-for-python/
- GitHub Actions CodeQL: https://codeql.github.com/docs/codeql-language-guides/codeql-for-github-actions/

Verify command syntax and library compatibility against the installed CodeQL CLI.

—

**MEDORBITS GLOBAL SECURITY ENGINEERING**

*No query is release-ready without reviewed, reproducible test evidence.*
