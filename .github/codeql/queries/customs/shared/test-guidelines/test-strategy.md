# MedOrbits Global — CodeQL Test Strategy

**File:** `.github/codeql/queries/customs/shared/test-guidelines/test-strategy.md`  
**Version:** 1.0.0  
**Policy:** MO-CODEQL-TEST-STRATEGY-001  
**Project version:** 3.2.3  
**Classification:** Application Security  
**Owner:** MedOrbits Global Security Engineering  
**Status:** Maintained

—

## 01. Purpose

This document defines the formal testing strategy for custom CodeQL queries maintained by MedOrbits Global.

The strategy establishes a repeatable process for validating query correctness, detection quality, language compatibility, regression resistance, performance and release readiness.

It applies to:

- New custom CodeQL queries.
- Modified query implementations.
- Updated query metadata.
- Query-pack dependency changes.
- CodeQL CLI and library upgrades.
- Query-suite changes.
- CI/CD integration changes.
- Security baseline updates.

The objective is to ensure that every released custom query is supported by reproducible test results and documented technical review.

This document defines requirements and does not represent evidence that tests have already been executed.

—

## 02. Scope

The strategy covers three CodeQL language families.

| Language | Identifier | Primary scope |
|—|—|—|
| JavaScript / TypeScript | `javascript` | Frontend, backend and custom action implementation |
| Python | `python` | Backend and supporting application code |
| GitHub Actions | `actions` | Workflow YAML and automation configuration |

### 2.1 JavaScript and TypeScript

Validate security behavior involving:

- Injection.
- Unsafe data flow.
- Authentication and authorization.
- File-system operations.
- Process execution.
- Server-side request handling.
- Unsafe browser rendering.
- Sensitive information exposure.

### 2.2 Python

Validate security behavior involving:

- SQL and command injection.
- Unsafe deserialization.
- Path traversal.
- Server-side request forgery.
- Authentication and authorization.
- Unsafe file operations.
- Insecure cryptographic usage.
- Sensitive information exposure.

### 2.3 GitHub Actions

Validate workflow configuration involving:

- Excessive workflow permissions.
- Unpinned third-party actions.
- Unsafe expression interpolation.
- Dangerous event-trigger combinations.
- Untrusted pull-request input.
- Insecure artifact handling.
- Credential exposure.
- Unsafe workflow execution contexts.

GitHub Actions workflow YAML must be analyzed using the `actions` CodeQL language and its supported abstractions.

JavaScript or TypeScript custom action implementation code must be analyzed separately using the JavaScript/TypeScript pack.

—

## 03. Testing Objectives

The testing process must establish that:

1. Queries compile using supported CodeQL libraries.
2. Queries identify intended vulnerable patterns.
3. Queries do not report representative safe patterns.
4. Source and sink models represent the intended security boundary.
5. Data-flow behavior is correct.
6. Sanitizer behavior is contextually appropriate.
7. Query metadata is valid.
8. Query results identify meaningful source locations.
9. Existing detection behavior is protected against regressions.
10. Execution performance is acceptable.
11. Findings are actionable and explainable.
12. Test results can be reproduced from recorded evidence.

—

## 04. Testing Lifecycle

Every query must follow an appropriate testing lifecycle.

```text
Query Requirement
       |
       v
Security Scenario Definition
       |
       v
Query Implementation
       |
       v
Pack Validation
       |
       v
Query Compilation
       |
       v
Positive Test Cases
       |
       v
Negative Test Cases
       |
       v
Data-flow and Boundary Tests
       |
       v
Regression Tests
       |
       v
Performance Evaluation
       |
       v
Result and Metadata Review
       |
       v
Evidence Collection
       |
       v
Security Review
       |
       v
Release Approval
```

A failed mandatory stage must prevent the query from being considered release-ready.

—

## 05. Test Levels

### 5.1 Level 1 — Structural validation

Verify the query-pack structure and metadata.

Review:

- Pack manifest.
- Query file placement.
- Query metadata.
- Dependency declarations.
- Query-suite references.
- Test fixture organization.

Expected outcome: structurally valid query-pack configuration.

### 5.2 Level 2 — Compilation validation

Compile the query using the intended CodeQL pack and dependency environment.

Review:

- Import resolution.
- Type correctness.
- Predicate compatibility.
- Library API compatibility.
- Query metadata compatibility.
- Compilation diagnostics.

Expected outcome: successful compilation without unresolved errors.

### 5.3 Level 3 — Functional query testing

Execute query tests against controlled fixtures.

Review:

- Expected positive findings.
- Expected negative findings.
- Finding locations.
- Query identifiers.
- Result counts.
- Expected test behavior.

Expected outcome: actual results match reviewed expectations.

### 5.4 Level 4 — Security logic testing

Validate the underlying security assumptions.

Review:

- Sources.
- Sinks.
- Sanitizers.
- Barriers.
- Data-flow propagation.
- Trust boundaries.
- Context-specific behavior.

Expected outcome: the query detects the intended security condition without relying on unsupported assumptions.

### 5.5 Level 5 — Regression testing

Execute previously established tests after material query changes.

Review:

- Existing positive cases.
- Existing negative cases.
- Previously corrected false positives.
- Previously corrected false negatives.
- Changed query behavior.

Expected outcome: no unexplained regression.

### 5.6 Level 6 — Performance testing

Evaluate query behavior on representative databases.

Review:

- Query execution time.
- Memory consumption.
- Database scale.
- Candidate selection.
- Expensive predicates.
- Data-flow complexity.

Expected outcome: acceptable performance under documented test conditions.

### 5.7 Level 7 — Release validation

Review all required testing and governance evidence.

Expected outcome: documented approval or an explicit release-blocking decision.

—

## 06. Test Case Design

Every custom query must have a documented testing rationale.

### 6.1 Positive cases

Positive tests must demonstrate the vulnerable behavior the query is intended to detect.

Examples:

| Security category | Positive test scenario |
|—|—|
| SQL injection | Untrusted input reaches unsafe SQL execution |
| Command injection | User-controlled data reaches an unsafe command operation |
| Path traversal | Untrusted path reaches a sensitive file operation |
| SSRF | Untrusted URL reaches a server-side request operation |
| XSS | Unsafe input reaches a browser rendering context |
| Workflow injection | Untrusted workflow expression reaches an unsafe execution context |
| Excessive permissions | Workflow grants unnecessary broad permissions |

The examples describe test scenarios, not confirmed query coverage.

### 6.2 Negative cases

Negative tests must demonstrate representative safe behavior.

Examples:

- Parameterized database access.
- Contextually correct output encoding.
- Validated and constrained file paths.
- Safe process execution with separated arguments.
- Properly restricted workflow permissions.
- Safe handling of untrusted workflow inputs.

### 6.3 Boundary cases

Include scenarios involving:

- Direct and indirect input.
- Local and external data sources.
- Cross-function propagation.
- Stored user input.
- Multiple execution contexts.
- Conditional sanitization.
- Framework-specific abstractions.

### 6.4 Test naming

Use descriptive and stable test names.

Recommended naming convention:

```text
<query-id>_<scenario>_<expected-result>
```

Examples:

```text
sql-injection_direct-input_alert
sql-injection_parameterized-query_no-alert
path-traversal_indirect-input_alert
workflow-permissions_restricted-permissions_no-alert
```

Names should identify the query, scenario and expected outcome.

—

## 07. Source, Sink and Data-flow Validation

For data-flow queries, validate the complete security path.

### 7.1 Source validation

Confirm that the modeled source represents data that is actually untrusted in the intended context.

Review:

- User-controlled parameters.
- HTTP request data.
- External service responses.
- Uploaded content.
- Environment variables.
- Workflow event inputs.
- Stored untrusted values.

### 7.2 Sink validation

Confirm that the modeled sink represents a security-sensitive operation.

Review:

- Database execution.
- Command execution.
- File-system operations.
- Browser rendering.
- Network requests.
- Dynamic code execution.
- Workflow command execution.

### 7.3 Propagation validation

Test data flow through:

- Local variables.
- Function arguments.
- Return values.
- Object properties.
- Framework abstractions.
- Relevant interprocedural paths.

### 7.4 Sanitizer validation

Test both sanitized and unsanitized flows.

A sanitizer must only block a finding when it correctly neutralizes the relevant threat for the destination context.

A general validation function must not automatically be treated as a universal sanitizer.

### 7.5 Trust-boundary validation

Evaluate whether the query correctly distinguishes:

- Trusted input.
- Untrusted input.
- Validated input.
- Contextually sanitized input.
- Partially controlled input.

—

## 08. Language-specific Test Strategy

### 8.1 JavaScript / TypeScript

Use JavaScript CodeQL test fixtures and supported library abstractions.

Test:

- Source and sink identification.
- Interprocedural data flow.
- Framework-specific behavior.
- Asynchronous execution patterns where relevant.
- Browser and server-side contexts.
- TypeScript-specific syntax and semantics.

Do not assume that JavaScript and TypeScript have identical coverage for every framework or language feature without verifying extractor behavior.

### 8.2 Python

Use Python CodeQL test fixtures and supported Python library abstractions.

Test:

- Source and sink identification.
- Function and method calls.
- Interprocedural data flow.
- Framework-specific request handling.
- File and process operations.
- Safe and unsafe deserialization.
- Contextual sanitization.

### 8.3 GitHub Actions

Use the Actions CodeQL language and supported workflow abstractions.

Test:

- Workflow trigger configuration.
- Permission declarations.
- Action references.
- Expression usage.
- Job and step configuration.
- Environment and secret handling.
- Untrusted event data.
- Reusable workflow configuration where supported.

Do not implement workflow YAML tests using JavaScript AST abstractions.

### 8.4 Custom action implementation

Test JavaScript or TypeScript custom action source separately.

Review:

- Input validation.
- Command execution.
- Token handling.
- Environment variable use.
- File access.
- Network requests.
- Error handling.

—

## 09. Test Automation Strategy

Automate repeatable validation wherever possible.

### 9.1 Local validation

Run from the repository root.

```bash
codeql version

codeql pack check \
  .github/codeql/queries/customs/javascript

codeql pack check \
  .github/codeql/queries/customs/python

codeql pack check \
  .github/codeql/queries/customs/actions
```

### 9.2 Compilation

```bash
codeql pack compile \
  .github/codeql/queries/customs/javascript

codeql pack compile \
  .github/codeql/queries/customs/python

codeql pack compile \
  .github/codeql/queries/customs/actions
```

### 9.3 Test execution

```bash
codeql test run \
  .github/codeql/queries/customs/javascript

codeql test run \
  .github/codeql/queries/customs/python

codeql test run \
  .github/codeql/queries/customs/actions
```

### 9.4 Combined execution

```bash
#!/usr/bin/env bash

set -Eeuo pipefail

PACKS=(
  “.github/codeql/queries/customs/javascript”
  “.github/codeql/queries/customs/python”
  “.github/codeql/queries/customs/actions”
)

codeql version

for pack in “${PACKS[@]}”; do
  echo “========================================“
  echo “Validating: ${pack}”
  echo “========================================“

  codeql pack check “${pack}”
  codeql pack compile “${pack}”
  codeql test run “${pack}”
done

echo “All configured CodeQL query-pack tests completed successfully.”
```

This script is a suggested local validation procedure. It must be adapted if the repository uses a different pack layout or test organization.

### 9.5 CI/CD requirements

CI/CD integration should:

- Run on relevant query changes.
- Use a supported CodeQL CLI version.
- Resolve dependencies reproducibly.
- Execute mandatory test stages.
- Preserve test logs.
- Return nonzero status on mandatory failure.
- Prevent release promotion when required tests fail.
- Record source commit and toolchain identity.

Do not assume that a query pack is tested merely because it exists in the repository.

—

## 10. Regression Strategy

Regression tests must be maintained for every material query behavior.

A regression test should be added when:

- A false positive is corrected.
- A false negative is corrected.
- A source model changes.
- A sink model changes.
- A sanitizer is introduced or modified.
- A framework abstraction is added.
- A query dependency changes.
- A CodeQL library upgrade changes query behavior.

### 10.1 Regression acceptance

A regression is acceptable only when:

1. The behavior change is understood.
2. Expected findings are updated intentionally.
3. Security coverage is reviewed.
4. Related tests are executed.
5. Evidence is recorded.
6. The change is approved.

Never update expected results merely to make a failing test pass without reviewing the underlying behavior.

—

## 11. False-positive and False-negative Evaluation

### 11.1 False positives

Investigate findings involving:

- Incorrect source identification.
- Incorrect sink identification.
- Safe API behavior.
- Contextually safe sanitization.
- Incorrect framework assumptions.
- Overly broad data-flow propagation.

### 11.2 False negatives

Investigate missing findings involving:

- Unmodeled sources.
- Unmodeled sinks.
- Indirect propagation.
- Framework-specific behavior.
- Missing interprocedural flow.
- Incomplete workflow abstractions.
- Incorrect sanitizer assumptions.

### 11.3 Classification

Every reviewed issue must be classified as one of:

- Confirmed vulnerability.
- False positive.
- False negative.
- Duplicate finding.
- Expected safe behavior.
- Query limitation.
- Insufficient evidence.

Suppressions and risk acceptances must be recorded separately from false-positive classifications.

—

## 12. Performance Strategy

Performance testing must use documented and repeatable conditions.

Record:

- CodeQL CLI version.
- Database language.
- Database size or representative scale.
- Query-pack version.
- Execution duration.
- Memory usage where available.
- Environment characteristics.
- Relevant execution diagnostics.

Investigate:

- Excessive candidate generation.
- Unbounded recursive logic.
- Expensive joins.
- Repeated computation.
- Unnecessary global data-flow analysis.
- Inefficient predicates.

Performance acceptance thresholds must be defined from measured repository baselines rather than invented universal limits.

—

## 13. Dependency and Compatibility Testing

Validate compatibility whenever CodeQL dependencies change.

Review:

- CodeQL CLI compatibility.
- Language extractor availability.
- Library pack dependencies.
- Query pack manifests.
- Lock files.
- Query metadata.
- Query suite references.
- Test fixture compatibility.

Do not assume that a dependency constraint is compatible simply because its version string is syntactically valid.

Resolve and test dependencies using the intended CodeQL toolchain.

—

## 14. Test Result Requirements

Every completed test run should record:

| Field | Requirement |
|—|—|
| Test run ID | Unique identifier |
| Query pack | Pack name and version |
| Language | CodeQL language identifier |
| Query ID | Stable query identifier |
| Source revision | Commit SHA |
| CodeQL version | Exact installed version |
| Test command | Executed command |
| Expected results | Reviewed expected behavior |
| Actual results | Observed behavior |
| Status | Passed, failed, blocked or not run |
| Execution time | Measured duration |
| Evidence | Log and result references |
| Reviewer | Responsible reviewer |

### 14.1 Status definitions

| Status | Meaning |
|—|—|
| PASSED | All required checks completed successfully |
| FAILED | One or more mandatory checks failed |
| BLOCKED | Execution could not proceed because of an external or prerequisite failure |
| NOT_RUN | No execution evidence exists |
| WAIVED | Formal exception approved under documented governance |

A waived test must not be represented as passed.

—

## 15. Release Acceptance Criteria

A custom query is eligible for release only when all applicable mandatory criteria are satisfied.

### Mandatory criteria

- [ ] Correct language pack.
- [ ] Valid pack manifest.
- [ ] Dependencies resolve.
- [ ] Query compiles.
- [ ] Positive tests pass.
- [ ] Negative tests pass.
- [ ] Expected result locations are reviewed.
- [ ] Relevant data-flow behavior is validated.
- [ ] Sanitizer behavior is validated where applicable.
- [ ] Regression tests pass.
- [ ] Metadata is valid.
- [ ] Performance is reviewed.
- [ ] No unresolved release-blocking defects.
- [ ] Test evidence is preserved.
- [ ] Security review is complete.
- [ ] Release approval is recorded.

### Release-blocking conditions

A release must be blocked when:

- Mandatory tests fail.
- Query compilation fails.
- Required dependencies cannot resolve.
- Security behavior is not understood.
- A critical regression remains unresolved.
- Test evidence is missing.
- An unapproved suppression hides a material finding.
- A required security review is incomplete.

Exceptions require explicit approval and documented risk ownership.

—

## 16. Evidence and Reporting

Recommended evidence structure:

```text
.github/reports/production-build/evidence/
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

Evidence must be:

- Traceable to the source revision.
- Associated with the exact CodeQL toolchain.
- Reproducible where practical.
- Protected from unauthorized modification.
- Free of raw credentials and secrets.
- Retained according to project evidence policy.

A log file alone does not establish that all required testing was performed.

—

## 17. Test Strategy Review

Review this strategy when:

- A new CodeQL language is introduced.
- A query pack is added or removed.
- CodeQL CLI compatibility changes.
- Major library dependencies change.
- CI/CD execution changes.
- Security testing requirements change.
- Significant testing gaps are discovered.

Changes must be reviewed by the responsible security engineering owner.

—

## 18. Related Documents

- `README.md` — Test-guidelines directory overview.
- `test-coverage.md` — Coverage measurement and expectations.
- `regression-testing.md` — Regression validation.
- `test-fixtures.md` — Test fixture requirements.
- `false-positive-testing.md` — False-positive evaluation.
- `false-negative-testing.md` — False-negative evaluation.
- `performance-testing.md` — Query performance testing.
- `test-automation.md` — Automated test execution.
- `test-evidence.md` — Evidence requirements.
- `test-review-checklist.md` — Review and approval checklist.
- `../documentation/query-development.md` — Query development policy.
- `../documentation/query-metadata.md` — Query metadata policy.
- `../documentation/compatibility-policy.md` — Compatibility policy.
- `../documentation/false-positive-management.md` — Finding classification and governance.

Related documents must be created and validated before being treated as implemented requirements.

—

## 19. References

- CodeQL documentation: https://codeql.github.com/docs/
- CodeQL CLI testing: https://codeql.github.com/docs/codeql-cli/testing-custom-queries/
- CodeQL query packs: https://docs.github.com/en/code-security/codeql-cli/using-the-advanced-functionality-of-the-codeql-cli/creating-and-working-with-codeql-packs
- JavaScript CodeQL: https://codeql.github.com/docs/codeql-language-guides/codeql-for-javascript/
- Python CodeQL: https://codeql.github.com/docs/codeql-language-guides/codeql-for-python/
- GitHub Actions CodeQL: https://codeql.github.com/docs/codeql-language-guides/codeql-for-github-actions/

Verify commands and compatibility against the installed CodeQL CLI version.

—

**MEDORBITS GLOBAL SECURITY ENGINEERING**

*Reliable query testing is a release requirement, not an optional development activity.*
