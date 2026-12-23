# MedOrbits Global — CodeQL False-Positive Testing

**Version:** 1.0.0  
**Policy:** MO-CODEQL-FP-TEST-001  
**Project version:** 3.2.3  
**Classification:** Application Security  
**Status:** Maintained

## 1. Purpose

Define testing requirements for identifying and preventing false-positive findings in custom CodeQL queries.

## 2. Definition

A false positive occurs when a query reports a security issue in code or configuration that does not satisfy the query’s intended vulnerability conditions.

False-positive testing improves query precision without weakening legitimate vulnerability detection.

## 3. Testing Requirements

Test representative safe scenarios, including:

- Parameterized database operations.
- Contextually correct output encoding.
- Safe command execution.
- Properly constrained file access.
- Validated input.
- Correctly applied sanitizers.
- Restricted GitHub Actions permissions.
- Safe workflow expression handling.

## 4. Language Coverage

| Language | CodeQL identifier | Review focus |
|—|—|—|
| JavaScript / TypeScript | `javascript` | Safe APIs and application data flow |
| Python | `python` | Safe input handling and backend operations |
| GitHub Actions | `actions` | Secure workflow configuration |

Custom action implementation code must be reviewed separately using JavaScript/TypeScript queries.

## 5. Investigation Process

1. Identify the reported finding.
2. Confirm the query and source location.
3. Review the relevant execution context.
4. Validate source and sink assumptions.
5. Examine data-flow propagation.
6. Verify sanitizer and barrier behavior.
7. Determine whether the finding is genuinely a false positive.
8. Correct query logic where justified.
9. Add a regression fixture.
10. Re-run affected tests and preserve evidence.

## 6. Common Causes

- Overly broad source definitions.
- Incorrect sink modeling.
- Missing sanitizer recognition.
- Inaccurate framework assumptions.
- Incorrect trust-boundary interpretation.
- Excessive data-flow propagation.
- Incorrect API semantics.
- Incomplete context-sensitive analysis.

## 7. Suppression Policy

Suppressions must not replace proper query correction.

Every approved suppression must include:

- Finding or query identifier.
- Technical justification.
- Responsible owner.
- Approval reference.
- Review or expiry date where applicable.

False positives, accepted risks and suppressed findings must be classified separately.

## 8. Regression Requirements

Every confirmed false-positive correction should include a regression test that demonstrates the safe behavior.

Verify that the correction does not introduce false negatives or remove legitimate detection coverage.

## 9. Evidence Requirements

Record:

- Query ID and finding reference.
- Source commit.
- CodeQL CLI version.
- Original finding.
- Technical investigation.
- Root cause.
- Corrective action.
- Regression test result.
- Reviewer decision.

Recommended evidence location:

```text
.github/reports/production-build/evidence/codeql/false-positives/BUILD-ID/
```

## 10. Review Checklist

- [ ] Finding investigated.
- [ ] Security context verified.
- [ ] Source and sink assumptions reviewed.
- [ ] Data-flow behavior examined.
- [ ] Sanitizer behavior validated.
- [ ] False-positive classification justified.
- [ ] Query correction reviewed where necessary.
- [ ] Regression fixture added.
- [ ] Related tests passed.
- [ ] Evidence preserved.
- [ ] Reviewer approval recorded.

## 11. Release Criteria

Unresolved material false positives must be assessed before release.

Suppressions and risk exceptions require documented justification and appropriate authorization.

A reduction in finding count alone does not demonstrate improved query quality.

## 12. Related Documents

- `README.md`
- `test-strategy.md`
- `test-fixtures.md`
- `test-coverage.md`
- `regression-testing.md`
- `test-evidence.md`
- `test-review-checklist.md`
- `../documentation/false-positive-management.md`
- `../documentation/query-development.md`

## 13. References

- https://codeql.github.com/docs/
- https://codeql.github.com/docs/codeql-cli/testing-custom-queries/
- https://docs.github.com/en/code-security/code-scanning

—

**MEDORBIT GLOBAL SECURITY ENGINEERING**

*Improve precision without compromising vulnerability detection.*
