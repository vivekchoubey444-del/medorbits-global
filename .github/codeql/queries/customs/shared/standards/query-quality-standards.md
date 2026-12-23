# MedOrbits Global — CodeQL Query Quality Standards

**Version:** 1.0.0  
**Policy:** MO-CODEQL-QUALITY-001  
**Project version:** 3.2.3  
**Classification:** Application Security  
**Status:** Maintained

## 1. Purpose

Establish quality requirements for custom CodeQL queries to ensure accurate, maintainable and reliable security analysis.

## 2. Quality Requirements

Every query must demonstrate:

- Accurate vulnerability detection.
- Appropriate precision and severity.
- Clear and maintainable implementation.
- Correct source and sink modeling.
- Context-aware data-flow analysis.
- Appropriate sanitizer handling.
- Valid and consistent metadata.
- Compatibility with declared dependencies.
- Reproducible test results.

## 3. Detection Quality

Queries must:

- Detect representative vulnerable patterns.
- Avoid reporting representative safe patterns.
- Consider relevant false negatives.
- Minimize duplicate findings.
- Identify meaningful source locations.
- Provide actionable remediation descriptions.

## 4. Code Quality

- Follow language-specific CodeQL conventions.
- Use supported library abstractions.
- Avoid unnecessary predicates and computations.
- Keep query logic focused.
- Document complex security assumptions.
- Avoid unsupported or deprecated APIs.
- Maintain consistent naming and formatting.

## 5. Testing Requirements

- Positive test cases.
- Negative test cases.
- Relevant boundary scenarios.
- Data-flow tests where applicable.
- Regression tests.
- Performance evaluation.

Test results must be supported by execution evidence.

## 6. Performance and Compatibility

- Evaluate execution performance on representative databases.
- Investigate material performance regressions.
- Validate pack manifests and dependencies.
- Confirm compatibility with the supported CodeQL CLI.
- Review behavior after dependency upgrades.

## 7. Review Checklist

- [ ] Query objective is clearly defined.
- [ ] Detection logic is technically justified.
- [ ] Metadata is valid.
- [ ] Sources and sinks are appropriate.
- [ ] Sanitizers are handled correctly.
- [ ] Positive and negative tests pass.
- [ ] Regression coverage is maintained.
- [ ] Performance is acceptable.
- [ ] Known limitations are documented.
- [ ] Security review is completed.

## 8. Release Requirements

Queries must satisfy applicable quality and security checks before release.

Critical defects, failed mandatory tests and unresolved material detection gaps must block approval unless a formally authorized exception exists.

## 9. Related Standards

- `README.md`
- `secure-coding-standards.md`
- `metadata-standards.md`
- `compatibility-standards.md`
- `../test-guidelines/test-strategy.md`
- `../test-guidelines/test-review-checklist.md`

## 10. References

- https://codeql.github.com/docs/
- https://codeql.github.com/docs/codeql-language-guides/
- https://codeql.github.com/docs/codeql-cli/testing-custom-queries/

—

**MEDORBIT GLOBAL SECURITY ENGINEERING**

*High-quality queries deliver reliable, precise and actionable security findings.*
