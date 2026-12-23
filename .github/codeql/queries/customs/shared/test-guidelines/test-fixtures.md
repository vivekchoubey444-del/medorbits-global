# MedOrbits Global — CodeQL Test Fixtures Guidelines

**File:** `.github/codeql/queries/customs/shared/test-guidelines/test-fixtures.md`  
**Version:** 1.0.0  
**Policy:** MO-CODEQL-TEST-FIXTURES-001  
**Project version:** 3.2.3  
**Classification:** Application Security  
**Owner:** MedOrbits Global Security Engineering  
**Status:** Maintained

—

## 01. Purpose

This document defines standards for creating, organizing, executing, reviewing and maintaining test fixtures for custom CodeQL queries.

Test fixtures provide controlled source-code and configuration examples used to verify that CodeQL queries identify intended security conditions and avoid reporting representative safe behavior.

The requirements apply to:

- JavaScript and TypeScript fixtures.
- Python fixtures.
- GitHub Actions workflow YAML fixtures.
- Positive security test cases.
- Negative security test cases.
- Boundary and edge-case scenarios.
- Data-flow test cases.
- Regression fixtures.
- Query metadata and result-location expectations.

This document defines fixture requirements. It does not establish that any particular fixture or query has already been implemented or tested.

—

## 02. Scope and Language Separation

Fixtures must remain compatible with the CodeQL language pack that executes them.

| Language | CodeQL identifier | Fixture format |
|—|—|—|
| JavaScript / TypeScript | `javascript` | JavaScript or TypeScript source |
| Python | `python` | Python source |
| GitHub Actions | `actions` | Workflow YAML |
| Custom action implementation | `javascript` | JavaScript or TypeScript source |

### 2.1 JavaScript and TypeScript

Use JavaScript/TypeScript fixtures for application source-code security behavior.

Examples:

- SQL injection.
- Command injection.
- Cross-site scripting.
- Path traversal.
- Server-side request forgery.
- Unsafe dynamic execution.
- Insecure authentication patterns.

### 2.2 Python

Use Python fixtures for Python application security behavior.

Examples:

- SQL injection.
- Command injection.
- Unsafe deserialization.
- Path traversal.
- SSRF.
- Insecure cryptographic patterns.
- Unsafe file handling.

### 2.3 GitHub Actions

Use workflow YAML fixtures for GitHub Actions configuration behavior.

Examples:

- Excessive workflow permissions.
- Unpinned action references.
- Unsafe expression interpolation.
- Dangerous event-trigger combinations.
- Insecure secret handling.
- Unsafe workflow execution contexts.

Workflow YAML must be tested using the Actions CodeQL language and its supported abstractions.

Do not implement workflow configuration tests using JavaScript AST abstractions.

### 2.4 Custom action implementation

JavaScript or TypeScript source code implementing a custom GitHub Action must be tested separately using the JavaScript/TypeScript query pack.

—

## 03. Fixture Design Principles

Every fixture must follow these principles:

1. **Deterministic:** The same test environment should produce the same expected result.
2. **Minimal:** Include only code or configuration necessary to demonstrate the scenario.
3. **Isolated:** Avoid unrelated behavior that complicates query interpretation.
4. **Representative:** Reflect realistic security-relevant patterns.
5. **Traceable:** Link the fixture to its query and test objective.
6. **Safe:** Never contain real secrets or production personal information.
7. **Readable:** Use clear names and comments where appropriate.
8. **Maintainable:** Avoid unnecessary duplication.
9. **Language-compatible:** Use syntax supported by the selected extractor.
10. **Reviewable:** Expected results must be understandable and justified.

Fixtures must demonstrate the security behavior being tested rather than merely contain suspicious-looking strings.

—

## 04. Recommended Directory Structure

The following is a recommended structure for language-specific query packs.

```text
.github/codeql/queries/customs/
├── javascript/
│   ├── qlpack.yml
│   ├── queries/
│   │   ├── sql-injection.ql
│   │   └── command-injection.ql
│   └── tests/
│       ├── sql-injection/
│       │   ├── test.js
│       │   └── test.expected
│       └── command-injection/
│           ├── test.js
│           └── test.expected
│
├── python/
│   ├── qlpack.yml
│   ├── queries/
│   └── tests/
│       ├── sql-injection/
│       │   ├── test.py
│       │   └── test.expected
│       └── path-traversal/
│           ├── test.py
│           └── test.expected
│
├── actions/
│   ├── qlpack.yml
│   ├── queries/
│   └── tests/
│       ├── workflow-permissions/
│       │   ├── test.yml
│       │   └── test.expected
│       └── unsafe-expression/
│           ├── test.yml
│           └── test.expected
│
└── shared/
    └── test-guidelines/
        ├── README.md
        └── test-fixtures.md
```

This is an illustrative structure, not a verified inventory of existing repository files.

The actual fixture directory and test layout must follow the conventions supported by the installed CodeQL CLI and the corresponding query pack.

—

## 05. Fixture Categories

### 5.1 Positive fixtures

Positive fixtures demonstrate vulnerable behavior that should produce a finding.

Examples:

- Untrusted input reaches an unsafe SQL execution operation.
- User-controlled data reaches a command execution sink.
- Untrusted data reaches a browser rendering context without suitable encoding.
- An attacker-controlled path reaches a sensitive filesystem operation.
- An untrusted URL reaches a server-side request operation.
- Workflow input is interpolated into an unsafe execution context.

Expected behavior: the intended query reports the relevant security issue.

### 5.2 Negative fixtures

Negative fixtures demonstrate representative safe behavior.

Examples:

- Parameterized SQL queries.
- Properly constrained file access.
- Safe process execution using separate arguments.
- Contextually correct output encoding.
- Restricted workflow permissions.
- Safely handled workflow inputs.

Expected behavior: the intended query does not report the safe scenario.

### 5.3 Boundary fixtures

Boundary fixtures validate security behavior around trust transitions.

Examples:

- Input validated before use.
- Input partially validated.
- Data stored and later retrieved.
- Input passed through multiple functions.
- Data received from an external service.
- Data passed through an approved sanitizer.
- Workflow values passed through environment variables.

Expected behavior: the query follows the documented security model.

### 5.4 Regression fixtures

Regression fixtures preserve previously corrected behavior.

Create a regression fixture when:

- A false positive is fixed.
- A false negative is fixed.
- A source or sink model changes.
- Sanitizer behavior changes.
- A framework abstraction is introduced.
- A dependency upgrade changes query behavior.

Regression fixtures must remain part of the relevant test suite.

### 5.5 Edge-case fixtures

Edge-case fixtures should cover relevant variations such as:

- Empty input.
- Null values.
- Multiple arguments.
- Nested expressions.
- Conditional execution.
- Indirect assignments.
- Alternative API forms.
- Framework-specific wrappers.

Only include edge cases that are relevant to the query’s intended security objective.

—

## 06. Fixture Naming Standards

Use descriptive, stable and query-specific names.

Recommended convention:

```text
<query-id>_<scenario>_<expected-result>
```

Examples:

```text
sql-injection_direct-input_alert
sql-injection_parameterized-query_no-alert
command-injection_user-input_alert
path-traversal_constrained-path_no-alert
workflow-permissions_excessive-write-alert
workflow-permissions_restricted-permissions_no-alert
```

Naming requirements:

- Use lowercase characters.
- Separate words using hyphens or underscores consistently.
- Include the relevant query identifier.
- Identify the scenario.
- Indicate expected behavior where practical.
- Avoid temporary or ambiguous names.

Do not rename fixtures unnecessarily after they have become part of regression evidence.

—

## 07. Fixture Content Standards

### 7.1 Minimal source

A fixture must contain the smallest useful example that demonstrates the security behavior.

Avoid:

- Unrelated application logic.
- Large dependency trees.
- Unnecessary configuration.
- Real service credentials.
- Production database records.
- Unrelated vulnerabilities.

### 7.2 Realistic behavior

Examples must model actual source-code or workflow behavior.

Do not rely exclusively on comments, variable names or suspicious strings to demonstrate a vulnerability.

The query must identify the relevant semantic or data-flow behavior.

### 7.3 Comments

Comments may explain a scenario, but comments must not substitute for executable or extractable test behavior.

### 7.4 External dependencies

Prefer fixtures that can be analyzed without requiring live external services.

If a fixture requires a framework or library abstraction, document the dependency and verify that the CodeQL extractor can analyze the relevant behavior.

### 7.5 Syntax compatibility

Fixtures must use syntax supported by the selected language extractor and the intended test environment.

Avoid mixing unsupported syntax into a fixture intended to test unrelated query behavior.

—

## 08. Positive Fixture Examples

The following examples illustrate fixture concepts. They are not verified against any existing MedOrbits query implementation.

### 8.1 JavaScript SQL injection scenario

```javascript
function executeUnsafeQuery(db, userInput) {
  const sql = “SELECT * FROM users WHERE name = ‘” + userInput + “’”;
  return db.query(sql);
}
```

Testing objective:

- Verify whether untrusted input reaches an unsafe SQL execution operation.
- Confirm that the intended query reports the relevant flow.
- Verify the reported location.

### 8.2 JavaScript command execution scenario

```javascript
import { exec } from “node:child_process”;

function runUnsafeCommand(userInput) {
  exec(“tool —input “ + userInput);
}
```

Testing objective:

- Verify whether user-controlled data reaches command execution.
- Review the relevant command argument modeling.
- Confirm expected finding behavior.

### 8.3 Python path traversal scenario

```python
def read_user_file(user_input):
    with open(“/srv/data/“ + user_input, “r”, encoding=“utf-8”) as handle:
        return handle.read()
```

Testing objective:

- Verify whether untrusted path data reaches a sensitive file operation.
- Confirm whether the query recognizes the relevant flow.

### 8.4 GitHub Actions unsafe expression scenario

```yaml
name: Example Workflow

on:
  pull_request_target:

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Process input
        run: echo “${{ github.event.pull_request.title }}”
```

Testing objective:

- Verify that the Actions query correctly models workflow expression interpolation.
- Review the event context and execution sink.
- Confirm that the intended query identifies the risky configuration.

The example is intentionally unsafe and must not be copied into a production workflow.

—

## 09. Negative Fixture Examples

Negative fixtures must demonstrate safe behavior appropriate to the query’s security objective.

### 9.1 JavaScript parameterized query

```javascript
function executeSafeQuery(db, userInput) {
  return db.query(
    “SELECT * FROM users WHERE name = $1”,
    [userInput]
  );
}
```

Testing objective:

- Verify that parameterized data is not incorrectly reported as unsafe SQL concatenation.
- Confirm that the query models the actual API semantics.

### 9.2 JavaScript process execution

```javascript
import { spawn } from “node:child_process”;

function runSafeCommand(userInput) {
  return spawn(“tool”, [“—input”, userInput], {
    shell: false
  });
}
```

Testing objective:

- Verify that separated process arguments are not automatically treated as shell interpolation.
- Confirm that the query distinguishes process invocation modes.

### 9.3 Python constrained path

```python
from pathlib import Path

BASE_DIRECTORY = Path(“/srv/data”).resolve()

def read_safe_file(user_input):
    target = (BASE_DIRECTORY / user_input).resolve()

    if not target.is_relative_to(BASE_DIRECTORY):
        raise ValueError(“Invalid file path”)

    return target.read_text(encoding=“utf-8”)
```

Testing objective:

- Verify that the query correctly evaluates path constraints.
- Avoid assuming that any validation function automatically guarantees safety.

### 9.4 GitHub Actions restricted permissions

```yaml
name: Restricted Workflow

on:
  pull_request:

permissions:
  contents: read

jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - name: Validation
        run: echo “Validation started”
```

Testing objective:

- Verify that a workflow with explicitly restricted permissions is not incorrectly reported for excessive workflow permissions.

A negative fixture must be safe with respect to the specific issue being tested. It does not establish that the entire example is free of every possible security weakness.

—

## 10. Expected Result Files

CodeQL query tests commonly use expected-result files associated with the fixture.

Use the expected-result format supported by the installed CodeQL CLI.

Illustrative fixture layout:

```text
tests/
└── sql-injection/
    ├── test.js
    └── test.expected
```

Expected-result files must:

- Match the actual query test output format.
- Identify expected findings.
- Reference accurate source locations.
- Avoid undocumented assumptions.
- Be updated only after reviewing changed query behavior.

Do not invent expected-result syntax or manually declare a test successful without executing it.

Use the installed CLI’s test output and documentation to establish the correct expected-result format.

—

## 11. Query-to-Fixture Traceability

Every fixture must be traceable to its query.

Recommended traceability information:

| Field | Description |
|—|—|
| Query ID | Stable CodeQL query identifier |
| Query pack | Owning query pack |
| Language | CodeQL language identifier |
| Fixture name | Stable fixture identifier |
| Scenario | Security behavior being tested |
| Expected result | Alert or no alert |
| Test purpose | Reason for fixture inclusion |
| Related issue | Optional issue or pull request |
| Regression reference | Previous defect or behavior |
| Reviewer | Responsible reviewer |

A fixture must not silently become associated with an unrelated query.

—

## 12. Fixture Coverage Requirements

Each query must have coverage appropriate to its intended behavior.

### 12.1 Minimum review expectations

- [ ] At least one representative positive scenario.
- [ ] At least one representative negative scenario.
- [ ] Relevant source and sink behavior.
- [ ] Relevant data-flow propagation.
- [ ] Sanitizer behavior where applicable.
- [ ] Trust-boundary behavior where applicable.
- [ ] Regression cases for corrected defects.
- [ ] Expected finding locations reviewed.
- [ ] Language-specific behavior considered.

These are baseline review expectations. Additional scenarios are required when the query’s complexity or security objective demands them.

### 12.2 Coverage limitations

Fixture count alone does not establish query quality.

A query with many similar fixtures may still have important detection gaps.

Review coverage by security behavior, not merely by number of test files.

—

## 13. Fixture Execution

Execute tests using the appropriate language-specific query pack.

Run from the repository root.

### JavaScript / TypeScript

```bash
codeql test run \
  .github/codeql/queries/customs/javascript
```

### Python

```bash
codeql test run \
  .github/codeql/queries/customs/python
```

### GitHub Actions

```bash
codeql test run \
  .github/codeql/queries/customs/actions
```

### Combined execution

```bash
set -euo pipefail

for pack in \
  .github/codeql/queries/customs/javascript \
  .github/codeql/queries/customs/python \
  .github/codeql/queries/customs/actions
do
  echo “Testing ${pack}”
  codeql test run “${pack}”
done
```

The actual pack paths and command behavior must be verified against the repository and installed CodeQL CLI.

A fixture is not validated merely because its source file exists.

—

## 14. Fixture Security Requirements

Fixtures must never contain:

- Real passwords.
- API keys.
- Private keys.
- Access tokens.
- Production database credentials.
- Real customer records.
- Unnecessary personally identifiable information.
- Confidential production configuration.
- Live service authentication material.

Use clearly artificial values.

Example:

```javascript
const EXAMPLE_API_TOKEN = “TEST_ONLY_NOT_A_REAL_TOKEN”;
```

A placeholder resembling a secret must not be used in a way that causes real credentials to be committed.

Security-sensitive fixture examples must remain isolated from production execution.

Do not run intentionally vulnerable fixtures as production application code.

—

## 15. Fixture Maintenance

Review fixtures when:

- Query logic changes.
- Source or sink definitions change.
- Sanitizer models change.
- CodeQL libraries are upgraded.
- CodeQL CLI compatibility changes.
- Framework abstractions change.
- A false positive is corrected.
- A false negative is corrected.
- Test expectations change.

### 15.1 Modification requirements

Every fixture modification must:

1. Explain the reason for the change.
2. Preserve relevant test coverage.
3. Update expected results when justified.
4. Execute affected tests.
5. Review regression impact.
6. Preserve evidence where required.

### 15.2 Removal requirements

A fixture may be removed only when:

- Its purpose is obsolete.
- Equivalent coverage remains.
- Removal is reviewed.
- Related regression requirements are satisfied.

Do not remove a failing fixture simply to make a test suite pass.

—

## 16. Fixture Review Checklist

### Structure

- [ ] Fixture is in the correct language pack.
- [ ] Fixture follows the supported test layout.
- [ ] Fixture has a descriptive name.
- [ ] Fixture is minimal and focused.
- [ ] Fixture is traceable to its query.

### Security behavior

- [ ] Intended vulnerable behavior is represented.
- [ ] Relevant safe behavior is represented.
- [ ] Source and sink semantics are correct.
- [ ] Data-flow behavior is understood.
- [ ] Sanitizer assumptions are justified.
- [ ] Trust boundaries are considered.

### Quality

- [ ] Fixture is deterministic.
- [ ] Syntax is supported.
- [ ] Expected results are accurate.
- [ ] No unrelated vulnerabilities obscure the scenario.
- [ ] Regression coverage is preserved.

### Security and privacy

- [ ] No real secrets are present.
- [ ] No production personal information is present.
- [ ] No production configuration is exposed.
- [ ] Intentionally vulnerable examples are isolated.

### Execution

- [ ] Fixture is discovered by the intended test suite.
- [ ] Test execution completed.
- [ ] Expected results match actual results.
- [ ] Failures are documented.
- [ ] Evidence is retained where required.

—

## 17. Fixture Review Record

Use the following template when reviewing a fixture.

```yaml
review:
  review_id: “FIXTURE-REVIEW-ID”
  fixture_id: “FIXTURE-ID”
  query_id: “QUERY-ID”
  query_pack: “PACK-NAME”
  language: “javascript”
  source_commit: “COMMIT-SHA”
  codeql_version: “VERSION”

  scenario:
    category: “security-category”
    expected_result: “alert”
    purpose: “Describe the intended security behavior.”

  validation:
    syntax: “NOT_RUN”
    discovery: “NOT_RUN”
    execution: “NOT_RUN”
    expected_results: “NOT_RUN”
    regression: “NOT_RUN”

  findings: []

  reviewer:
    name: “PENDING”
    date: “PENDING”
    decision: “PENDING”
```

The YAML is an illustrative review template. It is not an executable CodeQL test-result format.

Do not change a status to `PASSED` without execution evidence.

—

## 18. Evidence Requirements

Recommended evidence directory:

```text
.github/reports/production-build/evidence/
└── codeql/
    └── fixtures/
        └── BUILD-ID/
            ├── fixture-inventory.json
            ├── fixture-review.json
            ├── fixture-test-results.json
            ├── fixture-test.log
            └── source-revision.txt
```

Evidence should record:

- Fixture identity.
- Query identity.
- Query-pack version.
- CodeQL CLI version.
- Source revision.
- Execution command.
- Expected behavior.
- Actual behavior.
- Execution status.
- Reviewer information.
- Relevant diagnostic output.

Do not store raw secrets or unnecessary sensitive data in evidence.

The recommended evidence structure does not imply that these files have been generated or verified.

—

## 19. Common Fixture Defects

| Defect | Risk | Required action |
|—|—|—|
| Wrong language pack | Test does not validate intended query | Move fixture to correct pack |
| Invalid source syntax | Extractor cannot analyze fixture | Correct syntax |
| Missing expected result | Test expectation is incomplete | Add reviewed expected result |
| Incorrect location | Result comparison may be misleading | Verify location |
| Unrealistic source or sink | False confidence in detection | Improve scenario |
| Overly broad fixture | Unrelated behavior obscures results | Reduce fixture scope |
| Real credential included | Secret exposure | Remove and assess exposure |
| Unreviewed expected-result update | Regression may be hidden | Review behavior change |
| Duplicate fixtures | Maintenance overhead | Consolidate where appropriate |
| Missing regression case | Previously fixed defect may return | Add regression fixture |

—

## 20. Acceptance Criteria

A fixture is acceptable when:

- Its language and pack are correct.
- Its scenario is relevant to the query.
- Its source and sink behavior is technically justified.
- Its expected result is documented.
- Its syntax is supported.
- It contains no real secrets or unnecessary sensitive information.
- It can be executed in the intended test environment.
- Its behavior is reviewed.
- Any relevant regression requirement is satisfied.

A fixture is not accepted solely because it compiles or exists.

A query is not release-ready solely because its fixture files pass structural checks.

—

## 21. Related Documentation

- `README.md` — Test-guidelines directory overview.
- `test-strategy.md` — Overall query testing strategy.
- `test-review-checklist.md` — Formal test review checklist.
- `test-coverage.md` — Coverage objectives and measurement.
- `regression-testing.md` — Regression testing requirements.
- `false-positive-testing.md` — False-positive evaluation.
- `false-negative-testing.md` — False-negative evaluation.
- `performance-testing.md` — Query performance requirements.
- `test-automation.md` — Automated test execution.
- `test-evidence.md` — Evidence collection and retention.
- `../documentation/query-development.md` — Query development policy.
- `../documentation/query-metadata.md` — Query metadata requirements.
- `../documentation/compatibility-policy.md` — CodeQL compatibility policy.

Verify that referenced documents exist before treating them as implemented repository requirements.

—

## 22. References

- CodeQL documentation: https://codeql.github.com/docs/
- CodeQL CLI testing: https://codeql.github.com/docs/codeql-cli/testing-custom-queries/
- CodeQL query packs: https://docs.github.com/en/code-security/codeql-cli/using-the-advanced-functionality-of-the-codeql-cli/creating-and-working-with-codeql-packs
- JavaScript CodeQL: https://codeql.github.com/docs/codeql-language-guides/codeql-for-javascript/
- Python CodeQL: https://codeql.github.com/docs/codeql-language-guides/codeql-for-python/
- GitHub Actions CodeQL: https://codeql.github.com/docs/codeql-language-guides/codeql-for-github-actions/

Verify current CLI behavior and fixture conventions against the installed CodeQL version.

—

**MEDORBITS GLOBAL SECURITY ENGINEERING**

*Every fixture must prove a defined security behavior, not merely increase test count.*
