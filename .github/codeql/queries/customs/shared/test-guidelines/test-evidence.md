# MedOrbits Global — CodeQL Test Evidence

**Version:** 1.0.0  
**Policy:** MO-CODEQL-TEST-EVIDENCE-001  
**Project version:** 3.2.3  
**Classification:** Application Security  
**Status:** Maintained

## 1. Purpose

Define the evidence requirements for validating custom CodeQL queries and maintaining auditable test records.

## 2. Evidence Requirements

Each completed test run should record:

- Test run and query identifiers.
- Query-pack name and version.
- CodeQL language.
- Source commit SHA.
- CodeQL CLI version.
- Executed commands.
- Expected and actual results.
- Execution status and timestamp.
- Reviewer and approval status.

## 3. Required Evidence

| Evidence | Purpose |
|—|—|
| Test summary | Consolidated execution results |
| Test logs | Detailed CLI output |
| Compilation report | Query compilation results |
| Pack validation | Manifest and dependency validation |
| Regression results | Verification of existing behavior |
| Review record | Reviewer decision and outstanding issues |

## 4. Recommended Directory Structure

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

## 5. Evidence Integrity

- Preserve original test output.
- Associate evidence with the exact source revision.
- Record tool versions and execution timestamps.
- Use SHA-256 checksums where integrity verification is required.
- Restrict access to authorized personnel.
- Never store credentials, access tokens or private keys.
- Retain evidence according to project retention policy.

A checksum verifies file integrity, not the authenticity of its source.

## 6. Result Classification

| Status | Definition |
|—|—|
| PASSED | Required validation completed successfully |
| FAILED | Validation produced a failure |
| BLOCKED | Execution could not proceed |
| NOT RUN | No execution evidence available |
| WAIVED | Formal exception approved |

Waived or unexecuted checks must never be reported as passed.

## 7. Review and Approval

Before accepting evidence, verify:

- [ ] Evidence is complete and readable.
- [ ] Source revision is identifiable.
- [ ] CodeQL version is recorded.
- [ ] Test results match expected behavior.
- [ ] Failures and exceptions are documented.
- [ ] No sensitive information is exposed.
- [ ] Reviewer approval is recorded.

## 8. Related Documents

- `README.md`
- `test-strategy.md`
- `test-fixtures.md`
- `test-review-checklist.md`
- `../documentation/compatibility-policy.md`
- `../documentation/sarif-reporting.md`

## 9. References

- https://codeql.github.com/docs/
- https://codeql.github.com/docs/codeql-cli/testing-custom-queries/
- https://docs.github.com/en/code-security/codeql-cli

—

**MEDORBITS GLOBAL SECURITY ENGINEERING**

*Every security test result must be traceable, reproducible and reviewable.*
