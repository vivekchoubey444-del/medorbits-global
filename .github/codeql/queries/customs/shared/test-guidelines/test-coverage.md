# MedOrbits Global — CodeQL Test Coverage

**Version:** 1.0.0  
**Policy:** MO-CODEQL-TEST-COVERAGE-001  
**Project version:** 3.2.3  
**Classification:** Application Security  
**Status:** Maintained

## 1. Purpose

Define coverage requirements for testing custom CodeQL queries and verifying their security detection behavior.

## 2. Coverage Scope

Coverage must address:

- Positive detection scenarios.
- Negative and safe-code scenarios.
- Source and sink identification.
- Data-flow propagation.
- Sanitizer and barrier behavior.
- Trust-boundary handling.
- Regression scenarios.
- Language-specific behavior.
- Relevant edge cases.

## 3. Language Coverage

| Language | CodeQL identifier | Coverage focus |
|—|—|—|
| JavaScript / TypeScript | `javascript` | Frontend and backend security |
| Python | `python` | Backend application security |
| GitHub Actions | `actions` | Workflow configuration security |

JavaScript/TypeScript custom action implementations must be tested separately from GitHub Actions workflow YAML.

## 4. Coverage Requirements

Every query should include:

- At least one representative positive test.
- At least one representative negative test.
- Relevant source and sink scenarios.
- Data-flow tests where applicable.
- Sanitizer tests where applicable.
- Regression tests for previously corrected defects.
- Boundary tests appropriate to the query.

Coverage must reflect the query’s actual security objective. Test quantity alone does not establish detection quality.

## 5. Coverage Assessment

| Area | Review requirement |
|—|—|
| Positive cases | Intended vulnerabilities detected |
| Negative cases | Representative safe behavior not reported |
| Data flow | Relevant propagation paths verified |
| Sanitizers | Context-specific behavior validated |
| Boundaries | Trust transitions evaluated |
| Regression | Previously fixed behavior preserved |
| Edge cases | Relevant input variations tested |

## 6. Coverage Gaps

Document each identified gap with:

- Query ID.
- Affected security scenario.
- Missing test case.
- Potential security impact.
- Corrective action.
- Responsible reviewer.
- Resolution status.

Unresolved material coverage gaps must be considered during release approval.

## 7. Coverage Reporting

Maintain coverage records containing:

- Query and pack identifiers.
- Source commit.
- CodeQL CLI version.
- Test inventory.
- Executed test results.
- Missing scenarios.
- Known limitations.
- Review status.

Do not report unexecuted tests as covered.

## 8. Release Criteria

Before release:

- [ ] Positive coverage reviewed.
- [ ] Negative coverage reviewed.
- [ ] Relevant data-flow coverage verified.
- [ ] Sanitizer behavior tested where applicable.
- [ ] Regression coverage reviewed.
- [ ] Material gaps documented.
- [ ] Test evidence preserved.
- [ ] Security review completed.

## 9. Related Documents

- `README.md`
- `test-strategy.md`
- `test-fixtures.md`
- `test-evidence.md`
- `test-review-checklist.md`
- `../documentation/query-development.md`
- `../documentation/false-positive-management.md`

## 10. References

- https://codeql.github.com/docs/
- https://codeql.github.com/docs/codeql-cli/testing-custom-queries/
- https://docs.github.com/en/code-security/codeql-cli

—

**MEDORBIT GLOBAL SECURITY ENGINEERING**

*Measure coverage by verified security behavior, not test count.*
