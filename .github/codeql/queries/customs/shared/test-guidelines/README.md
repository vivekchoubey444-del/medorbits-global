# MedOrbits Global — CodeQL Test Guidelines

**File:** `.github/codeql/queries/customs/shared/test-guidelines/README.md`  
**Version:** 1.0.0  
**Policy:** MO-CODEQL-TEST-001  
**Project version:** 3.2.3  
**Classification:** Application Security  
**Owner:** MedOrbits Global Security Engineering  
**Status:** Maintained

—

## 01. Overview

The `test-guidelines/` directory defines shared testing standards for all custom CodeQL query packs maintained by MedOrbits Global.

Its purpose is to establish a consistent, reproducible and evidence-based testing process for security queries.

Testing must verify that custom queries:

- Detect the intended security conditions.
- Identify relevant vulnerable execution paths.
- Avoid reporting known-safe implementations.
- Handle supported sanitizers correctly.
- Respect trust boundaries.
- Produce accurate finding locations.
- Maintain acceptable execution performance.
- Remain compatible with supported CodeQL libraries.
- Avoid regressions when query logic changes.

These guidelines apply to query development, review, maintenance and release validation.

This directory contains testing policy and supporting guidance. Its existence does not establish that any query has been tested or passed validation.

—

## 02. Supported Query Languages

Testing requirements apply to the following CodeQL languages:

| Language | CodeQL identifier | Testing responsibility |
|—|—|—|
| JavaScript / TypeScript | `javascript` | Frontend and backend application security |
| Python | `python` | Backend and supporting application security |
| GitHub Actions | `actions` | Workflow and automation security |

### 2.1 JavaScript / TypeScript

Test JavaScript and TypeScript query behavior using supported JavaScript CodeQL libraries and fixtures.

### 2.2 Python

Test Python query behavior using supported Python CodeQL libraries and fixtures.

### 2.3 GitHub Actions

Test workflow YAML queries using the Actions CodeQL language and workflow abstractions.

Do not test GitHub Actions workflow configuration queries as JavaScript AST queries.

### 2.4 Custom Action implementation

JavaScript or TypeScript implementation code for custom GitHub Actions must be tested using the JavaScript/TypeScript query pack.

—

## 03. Recommended Directory Structure

The following structure is recommended for shared testing documentation and language-specific test fixtures.

```text
.github/codeql/queries/customs/
├── javascript/
│   ├── qlpack.yml
│   ├── queries/
│   ├── suites/
│   └── tests/
│
├── python/
│   ├── qlpack.yml
│   ├── queries/
│   ├── suites/
│   └── tests/
│
├── actions/
│   ├── qlpack.yml
│   ├── queries/
│   ├── suites/
│   └── tests/
│
└── shared/
    ├── documentation/
    └── test-guidelines/
        ├── README.md
        ├── test-strategy.md
        ├── test-coverage.md
        ├── regression-testing.md
        ├── test-fixtures.md
        ├── false-positive-testing.md
        ├── false-negative-testing.md
        ├── performance-testing.md
        ├── test-automation.md
        ├── test-evidence.md
        └── test-review-checklist.md
```

This is a recommended structure, not an inventory of verified existing files.

Language-specific executable test fixtures should remain in their corresponding query packs.

Shared documentation must not introduce cross-language executable dependencies.

—

## 04. Testing Principles

All CodeQL query testing must follow these principles:

1. Reproducibility.
2. Language compatibility.
3. Positive test coverage.
4. Negative test coverage.
5. Regression protection.
6. Explicit test expectations.
7. Accurate source and sink modeling.
8. Context-aware sanitizer testing.
9. Trust-boundary validation.
10. Performance awareness.
11. Evidence preservation.
12. Independent review.

Tests must demonstrate actual query behavior rather than merely confirming that source files exist.

—

## 05. Required Testing Categories

### 5.1 Positive testing

Positive tests must demonstrate that the query identifies the intended vulnerable behavior.

Examples include:

- Untrusted input reaching an unsafe SQL execution operation.
- User-controlled input reaching command execution.
- Unsafe data reaching browser rendering.
- Untrusted paths reaching sensitive filesystem operations.
- Unsafe workflow expression interpolation.

### 5.2 Negative testing

Negative tests must demonstrate that the query does not report known-safe behavior.

Examples include:

- Correctly parameterized database queries.
- Safe process execution with separate arguments.
- Properly encoded output.
- Validated and constrained filesystem access.
- Safe workflow input handling.

### 5.3 Regression testing

Existing test expectations must be maintained as query implementations evolve.

Every material query modification must trigger relevant regression tests.

### 5.4 Boundary testing

Test behavior around relevant security boundaries, including:

- Direct user input.
- Indirect user input.
- External service responses.
- Stored untrusted values.
- Cross-function data flow.
- Authentication boundaries.
- Workflow event boundaries.

### 5.5 Sanitizer testing

Where sanitizer behavior is relevant, test both safe and unsafe implementations.

A sanitizer must only be recognized when its behavior is appropriate for the destination context.

—

## 06. Test Fixture Standards

Test fixtures must be:

- Small and focused.
- Deterministic.
- Language-specific.
- Reproducible.
- Free of real secrets.
- Free of unnecessary personal information.
- Easy to understand.
- Traceable to the relevant query.

### 6.1 Positive fixtures

Positive fixtures must include a representative vulnerable pattern.

### 6.2 Negative fixtures

Negative fixtures must include a representative safe pattern.

### 6.3 Fixture organization

Organize fixtures by query or vulnerability category.

Avoid unrelated test scenarios in one fixture.

### 6.4 Expected results

Expected results must clearly identify:

- Expected finding.
- Expected location.
- Relevant query ID.
- Expected absence of findings where applicable.

—

## 07. CodeQL Test Execution

Run commands from the repository root.

### 7.1 JavaScript / TypeScript

```bash
codeql test run \
  .github/codeql/queries/customs/javascript
```

### 7.2 Python

```bash
codeql test run \
  .github/codeql/queries/customs/python
```

### 7.3 GitHub Actions

```bash
codeql test run \
  .github/codeql/queries/customs/actions
```

### 7.4 Complete custom query test run

```bash
set -e

codeql test run \
  .github/codeql/queries/customs/javascript

codeql test run \
  .github/codeql/queries/customs/python

codeql test run \
  .github/codeql/queries/customs/actions
```

The exact commands must be verified against the installed CodeQL CLI and actual pack structure.

—

## 08. Pack Validation and Compilation

Test execution must be supported by pack validation.

### 8.1 Pack validation

```bash
codeql pack check \
  .github/codeql/queries/customs/javascript

codeql pack check \
  .github/codeql/queries/customs/python

codeql pack check \
  .github/codeql/queries/customs/actions
```

### 8.2 Compilation

```bash
codeql pack compile \
  .github/codeql/queries/customs/javascript

codeql pack compile \
  .github/codeql/queries/customs/python

codeql pack compile \
  .github/codeql/queries/customs/actions
```

### 8.3 Validation requirements

- Query packs must be valid.
- Dependencies must resolve.
- Query implementations must compile.
- Query metadata must be supported.
- Language-specific APIs must be compatible.
- Test expectations must be reviewed.

Compilation success does not prove that a query detects the intended vulnerability.

—

## 09. False-Positive Testing

False-positive testing must identify scenarios where safe code is incorrectly reported.

Review:

- Correct sanitizer use.
- Safe API usage.
- Parameterized database access.
- Validated input.
- Framework-provided safe rendering.
- Trusted execution paths.
- Context-specific security controls.

False-positive corrections must preserve detection of genuine vulnerable behavior.

Do not weaken query logic solely to eliminate inconvenient findings.

—

## 10. False-Negative Testing

False-negative testing must identify relevant vulnerable behavior that the query fails to detect.

Review:

- Alternative source APIs.
- Alternative sink APIs.
- Indirect data flow.
- Cross-function propagation.
- Framework abstractions.
- Stored untrusted data.
- Different input formats.
- Relevant execution contexts.

A query that produces no false positives may still have inadequate detection coverage.

—

## 11. Performance Testing

Evaluate query performance using representative databases where practical.

Review:

- Execution time.
- Memory consumption.
- Database size.
- Candidate selection.
- Data-flow scope.
- Predicate complexity.
- Repeated computation.
- Regression against previous versions.

Do not sacrifice important security coverage solely to improve execution speed.

Performance expectations should be documented and assessed using reproducible conditions.

—

## 12. Test Automation

Where appropriate, integrate CodeQL tests into CI/CD.

Automation should:

- Execute relevant query tests.
- Validate pack manifests.
- Compile query packs.
- Record toolchain versions.
- Preserve test output.
- Report failures.
- Prevent unapproved releases when mandatory tests fail.

### 12.1 Workflow permissions

Use least-privilege GitHub Actions permissions.

A workflow may require permissions such as:

```yaml
permissions:
  contents: read
```

Additional permissions must be granted only when the actual workflow requires them.

### 12.2 Failure handling

A failed test must remain visible as a failed validation stage.

Do not convert failures into successful results through unconditional exit-code handling.

### 12.3 Test isolation

Use isolated test environments and fixtures.

Do not use production credentials or unnecessary production data.

—

## 13. Test Evidence

Maintain appropriate evidence for query validation.

Recommended evidence includes:

- Test command.
- CodeQL CLI version.
- Query-pack identity.
- Query ID.
- Source commit.
- Test fixture references.
- Expected results.
- Actual results.
- Execution status.
- Diagnostic output.
- Reviewer.
- Execution timestamp.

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
            └── review-record.yml
```

This is a recommended evidence structure, not a claim that these files currently exist.

Evidence must not contain passwords, private keys, access tokens or unnecessary sensitive personal information.

—

## 14. Test Review Checklist

### Architecture

- [ ] Correct language pack selected.
- [ ] Query is located in the correct pack.
- [ ] Dependencies are valid.
- [ ] Test fixtures are organized appropriately.

### Detection

- [ ] Positive tests exist.
- [ ] Negative tests exist.
- [ ] Relevant boundary tests exist.
- [ ] Sanitizer behavior is tested.
- [ ] Source and sink behavior is reviewed.

### Quality

- [ ] Expected results are accurate.
- [ ] False positives are reviewed.
- [ ] False negatives are considered.
- [ ] Performance is reviewed.
- [ ] Regression coverage is maintained.

### Execution

- [ ] Pack validation completed.
- [ ] Query compilation completed.
- [ ] Query tests completed.
- [ ] Toolchain version recorded.
- [ ] Failures documented.

### Governance

- [ ] Evidence preserved.
- [ ] Source revision recorded.
- [ ] Reviewer identified.
- [ ] Release approval recorded where required.

—

## 15. Related Documentation

The following documents are recommended for this directory:

| Document | Responsibility |
|—|—|
| `test-strategy.md` | Overall testing approach and testing lifecycle |
| `test-coverage.md` | Coverage objectives and measurement |
| `regression-testing.md` | Regression test requirements |
| `test-fixtures.md` | Fixture organization and data standards |
| `false-positive-testing.md` | False-positive evaluation |
| `false-negative-testing.md` | Detection gap evaluation |
| `performance-testing.md` | Query performance evaluation |
| `test-automation.md` | CI/CD test execution |
| `test-evidence.md` | Evidence collection and retention |
| `test-review-checklist.md` | Formal test review and approval |

These documents are recommended components. They must not be described as existing until created and reviewed.

—

## 16. Failure Management

When a query test fails:

1. Identify the affected query.
2. Capture the complete diagnostic output.
3. Verify the installed CodeQL version.
4. Review the query implementation.
5. Check pack dependencies.
6. Review the test fixture.
7. Verify expected result locations.
8. Correct the implementation or fixture.
9. Re-run affected tests.
10. Run relevant regression tests.
11. Preserve final evidence.

Do not mark a test as passing when execution failed or the expected result was not verified.

—

## 17. Governance

**Owner:** MedOrbits Global Security Engineering  
**Policy:** MO-CODEQL-TEST-001  
**Version:** 1.0.0  
**Classification:** Application Security  
**Status:** Maintained

All custom CodeQL queries must undergo appropriate testing before approval.

Testing must be reproducible, language-compatible and supported by evidence.

A test directory or test document does not establish that testing has been completed.

—

## 18. References

Use official documentation as the technical authority.

- CodeQL documentation: https://codeql.github.com/docs/
- CodeQL testing queries: https://codeql.github.com/docs/codeql-cli/testing-custom-queries/
- CodeQL query packs: https://docs.github.com/en/code-security/codeql-cli/using-the-advanced-functionality-of-the-codeql-cli/creating-and-working-with-codeql-packs
- JavaScript CodeQL: https://codeql.github.com/docs/codeql-language-guides/codeql-for-javascript/
- Python CodeQL: https://codeql.github.com/docs/codeql-language-guides/codeql-for-python/
- GitHub Actions CodeQL: https://codeql.github.com/docs/codeql-language-guides/codeql-for-github-actions/

Verify current command syntax and library compatibility against the installed CodeQL toolchain.

—

**MEDORBITS GLOBAL SECURITY ENGINEERING**

*Test every assumption. Verify every detection. Preserve every result.*
