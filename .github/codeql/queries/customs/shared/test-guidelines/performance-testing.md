# MedOrbits Global — CodeQL Performance Testing

**Version:** 1.0.0  
**Policy:** MO-CODEQL-PERFORMANCE-001  
**Project version:** 3.2.3  
**Classification:** Application Security  
**Status:** Maintained

## 1. Purpose

Define performance-testing requirements for custom CodeQL queries to ensure efficient, predictable and scalable security analysis.

## 2. Scope

Performance testing applies to:

- Query execution time.
- Memory consumption.
- Database size and complexity.
- Data-flow analysis.
- Predicate efficiency.
- Query-pack compilation.
- Dependency resolution.
- Regression performance.

## 3. Performance Metrics

| Metric | Measurement objective |
|—|—|
| Execution time | Query completion duration |
| Memory usage | Peak memory consumption |
| Database scale | Size and complexity of analyzed database |
| Compilation time | Query compilation duration |
| Resource utilization | CPU and memory behavior |
| Regression | Performance change between revisions |

## 4. Testing Requirements

- Use representative CodeQL databases.
- Record the CodeQL CLI version.
- Keep test environments consistent where practical.
- Measure query execution time.
- Investigate unexpected resource consumption.
- Compare results against previous measurements.
- Preserve relevant execution logs.
- Document known performance limitations.

## 5. Query Optimization

Review queries for:

- Unnecessary global data-flow analysis.
- Expensive joins and predicates.
- Repeated computations.
- Excessive candidate generation.
- Unbounded recursion.
- Redundant library operations.
- Inefficient source and sink modeling.

Optimization must not weaken security detection without documented review and approval.

## 6. Language-Specific Considerations

| Language | Performance considerations |
|—|—|
| JavaScript / TypeScript | Interprocedural flow, framework abstractions and large application databases |
| Python | Function propagation, framework models and complex data-flow paths |
| GitHub Actions | Workflow structure, expression analysis and configuration relationships |

## 7. Performance Regression Testing

Repeat performance measurements after:

- Query logic changes.
- Data-flow model changes.
- Dependency upgrades.
- CodeQL CLI upgrades.
- Major fixture or query-suite changes.

Investigate material performance degradation before release approval.

## 8. Execution and Evidence

Record:

- Query and pack identifiers.
- Source commit SHA.
- CodeQL CLI version.
- Database characteristics.
- Execution environment.
- Execution duration.
- Memory usage where available.
- Comparison with previous results.
- Performance findings and corrective actions.

Recommended evidence location:

```text
.github/reports/production-build/evidence/codeql/performance/BUILD-ID/
```

## 9. Review Checklist

- [ ] Representative database selected.
- [ ] Environment documented.
- [ ] Execution time recorded.
- [ ] Memory usage reviewed where available.
- [ ] Performance regressions investigated.
- [ ] Optimization opportunities evaluated.
- [ ] Security coverage preserved.
- [ ] Evidence retained.
- [ ] Reviewer approval recorded.

## 10. Acceptance Criteria

A query is performance-ready when its resource usage is understood, material regressions are addressed, and execution is acceptable for the intended analysis environment.

Performance thresholds must be based on measured project requirements rather than arbitrary universal limits.

## 11. Related Documents

- `README.md`
- `test-strategy.md`
- `test-coverage.md`
- `regression-testing.md`
- `test-automation.md`
- `test-evidence.md`
- `test-review-checklist.md`
- `../documentation/query-development.md`
- `../documentation/compatibility-policy.md`

## 12. References

- https://codeql.github.com/docs/
- https://codeql.github.com/docs/codeql-cli/
- https://codeql.github.com/docs/codeql-language-guides/

—

**MEDORBIT GLOBAL SECURITY ENGINEERING**

*Efficient analysis must preserve detection quality.*
