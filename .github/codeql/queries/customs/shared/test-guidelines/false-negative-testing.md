# MedOrbits Global — CodeQL False-Negative Testing

**Version:** 1.0.0  
**Policy:** MO-CODEQL-FN-TEST-001  
**Project version:** 3.2.3  
**Classification:** Application Security  
**Status:** Maintained

## 1. Purpose

Define testing requirements for identifying false negatives in custom CodeQL queries and improving security vulnerability detection coverage.

## 2. Definition

A false negative occurs when a query fails to report a security issue that meets its intended detection criteria.

False-negative testing helps identify gaps in source modeling, sink identification, data-flow propagation and security-context analysis.

## 3. Testing Requirements

Test relevant vulnerable scenarios, including:

- Direct and indirect untrusted input.
- Cross-function data propagation.
- Alternative source and sink APIs.
- Unsafe database operations.
- Command execution.
- Path traversal.
- Server-side request forgery.
- Unsafe deserialization.
- Insecure workflow configurations.
- Framework-specific vulnerability patterns.

## 4. Language Coverage

| Language | CodeQL identifier | Review focus |
|—|—|—|
| JavaScript / TypeScript | `javascript` | Application and interprocedural data flow |
| Python | `python` | Backend and framework-specific vulnerabilities |
| GitHub Actions | `actions` | Workflow configuration weaknesses |

Custom GitHub Action implementation code must be tested separately using JavaScript/TypeScript queries.

## 5. Investigation Process

1. Identify the missed vulnerability scenario.
2. Confirm that it falls within the query’s intended scope.
3. Review source and sink definitions.
4. Trace the relevant data-flow path.
5. Examine sanitizer and barrier assumptions.
6. Review framework and language abstractions.
7. Identify the detection gap.
8. Correct the query where justified.
9. Add a positive regression fixture.
10. Execute affected tests and preserve evidence.

## 6. Common Causes

- Missing source definitions.
- Missing sink definitions.
- Incomplete data-flow propagation.
- Incorrect sanitizer assumptions.
- Unsupported framework abstractions.
- Missing interprocedural modeling.
- Incorrect API handling.
- Overly restrictive query predicates.
- Incomplete language or workflow coverage.

## 7. Detection Coverage

Evaluate whether the query handles:

- Relevant alternative APIs.
- Indirect input paths.
- Nested function calls.
- Stored untrusted data.
- Framework-specific execution paths.
- Conditional flows.
- Context-dependent sanitization.
- Relevant workflow event contexts.

Do not expand query scope beyond its documented security objective without review.

## 8. Regression Requirements

Every confirmed false-negative correction should include a regression fixture demonstrating the previously missed vulnerable behavior.

Verify that the correction does not introduce unnecessary false positives or unacceptable performance degradation.

## 9. Evidence Requirements

Record:

- Query ID.
- Missed vulnerability scenario.
- Source commit.
- CodeQL CLI version.
- Original query behavior.
- Root cause.
- Corrective action.
- Regression test result.
- Reviewer decision.

Recommended evidence location:

```text id=“n4lpx1”
.github/reports/production-build/evidence/codeql/false-negatives/BUILD-ID/
```

## 10. Review Checklist

- [ ] Missed scenario investigated.
- [ ] Query scope confirmed.
- [ ] Source and sink models reviewed.
- [ ] Data-flow behavior examined.
- [ ] Sanitizer assumptions validated.
- [ ] Root cause documented.
- [ ] Query correction reviewed.
- [ ] Positive regression fixture added.
- [ ] Negative tests reviewed.
- [ ] Performance impact assessed.
- [ ] Evidence preserved.
- [ ] Security review completed.

## 11. Release Criteria

Material unresolved false-negative risks must be assessed before release approval.

Known detection limitations must be documented. Critical detection gaps require corrective action or formally approved risk acceptance.

Absence of reported findings does not establish that an application is secure.

## 12. Related Documents

- `README.md`
- `test-strategy.md`
- `test-fixtures.md`
- `test-coverage.md`
- `regression-testing.md`
- `false-positive-testing.md`
- `performance-testing.md`
- `test-evidence.md`
- `test-review-checklist.md`
- `../documentation/query-development.md`
- `../documentation/false-positive-management.md`

## 13. References

- https://codeql.github.com/docs/
- https://codeql.github.com/docs/codeql-cli/testing-custom-queries/
- https://docs.github.com/en/code-security/code-scanning

—

**MEDORBIT GLOBAL SECURITY ENGINEERING**

*Close detection gaps while preserving precision and performance.*
