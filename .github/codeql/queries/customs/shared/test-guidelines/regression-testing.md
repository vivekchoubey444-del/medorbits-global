# MedOrbits Global — CodeQL Regression Testing

**Version:** 1.0.0  
**Policy:** MO-CODEQL-REGRESSION-001  
**Project version:** 3.2.3  
**Classification:** Application Security  
**Status:** Maintained

## 1. Purpose

Define regression-testing requirements to ensure that changes to custom CodeQL queries do not introduce detection failures, unexpected findings or compatibility issues.

## 2. Scope

Regression testing applies to:

- Query implementation changes.
- Source and sink model updates.
- Sanitizer and data-flow changes.
- Query metadata modifications.
- Dependency and CodeQL CLI upgrades.
- Framework abstraction updates.
- Test fixture modifications.
- Query-suite and CI/CD changes.

## 3. Regression Test Requirements

Every material query change must be evaluated against:

- Previously passing positive tests.
- Previously passing negative tests.
- Corrected false-positive cases.
- Corrected false-negative cases.
- Relevant boundary and sanitizer scenarios.
- Language-specific behavior.

Existing expected results must not be modified merely to eliminate test failures.

## 4. Regression Testing Process

1. Identify affected queries and dependencies.
2. Review existing test coverage.
3. Record the source revision.
4. Execute existing query tests.
5. Compare actual and expected results.
6. Investigate unexpected changes.
7. Add regression fixtures for confirmed defects.
8. Re-run affected tests.
9. Preserve execution evidence.
10. Obtain required security review.

## 5. Language Coverage

| Language | CodeQL identifier | Regression focus |
|—|—|—|
| JavaScript / TypeScript | `javascript` | Application security and data flow |
| Python | `python` | Backend security and data flow |
| GitHub Actions | `actions` | Workflow configuration security |

Custom action implementation code must be tested separately using the JavaScript/TypeScript pack.

## 6. Execution Commands

Run from the repository root.

```bash
codeql test run \
  .github/codeql/queries/customs/javascript

codeql test run \
  .github/codeql/queries/customs/python

codeql test run \
  .github/codeql/queries/customs/actions
```

Verify commands against the installed CodeQL CLI and actual pack structure.

## 7. Regression Failure Management

For each regression:

- Identify the affected query.
- Record the unexpected behavior.
- Determine the root cause.
- Assess security impact.
- Correct the implementation or fixture.
- Add a regression test where appropriate.
- Re-run relevant tests.
- Record the final result.

Unresolved release-blocking regressions must prevent release approval.

## 8. Evidence Requirements

Record:

- Query and pack identifiers.
- Source commit SHA.
- CodeQL CLI version.
- Test execution commands.
- Expected and actual results.
- Regression findings.
- Corrective actions.
- Reviewer and approval status.

Recommended evidence location:

```text
.github/reports/production-build/evidence/codeql/tests/BUILD-ID/
```

## 9. Review Checklist

- [ ] Existing positive tests pass.
- [ ] Existing negative tests pass.
- [ ] Previous defect cases remain covered.
- [ ] Unexpected findings are investigated.
- [ ] Expected-result changes are justified.
- [ ] Relevant dependencies are validated.
- [ ] Regression evidence is preserved.
- [ ] Security review is completed.

## 10. Release Criteria

Regression testing must be completed for all affected queries before release approval.

Exceptions require documented justification, risk ownership and formal authorization.

Unexecuted tests must never be reported as passed.

## 11. Related Documents

- `README.md`
- `test-strategy.md`
- `test-fixtures.md`
- `test-coverage.md`
- `test-automation.md`
- `test-evidence.md`
- `test-review-checklist.md`
- `../documentation/compatibility-policy.md`
- `../documentation/query-development.md`

## 12. References

- https://codeql.github.com/docs/
- https://codeql.github.com/docs/codeql-cli/testing-custom-queries/
- https://docs.github.com/en/code-security/codeql-cli

—

**MEDORBIT GLOBAL SECURITY ENGINEERING**

*Every query change must preserve verified security behavior.*
