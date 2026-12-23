# MedOrbits Global — CodeQL Test Automation

**Version:** 1.0.0  
**Policy:** MO-CODEQL-TEST-AUTOMATION-001  
**Project version:** 3.2.3  
**Classification:** Application Security  
**Status:** Maintained

## 1. Purpose

Define standards for automating custom CodeQL query validation across development and CI/CD environments.

## 2. Automation Scope

Automated validation should cover:

- Query-pack manifest validation.
- Dependency resolution.
- Query compilation.
- Positive and negative test execution.
- Regression testing.
- Language-specific validation.
- Test-result collection.
- Failure reporting.

## 3. Supported Languages

| Language | CodeQL identifier | Automation scope |
|—|—|—|
| JavaScript / TypeScript | `javascript` | Application security queries |
| Python | `python` | Backend security queries |
| GitHub Actions | `actions` | Workflow security queries |

Custom action implementation code must be analyzed separately using the JavaScript/TypeScript pack.

## 4. Local Validation

Run commands from the repository root.

```bash
codeql version

codeql pack check \
  .github/codeql/queries/customs/javascript

codeql pack check \
  .github/codeql/queries/customs/python

codeql pack check \
  .github/codeql/queries/customs/actions
```

## 5. Compilation

```bash
codeql pack compile \
  .github/codeql/queries/customs/javascript

codeql pack compile \
  .github/codeql/queries/customs/python

codeql pack compile \
  .github/codeql/queries/customs/actions
```

## 6. Automated Test Execution

```bash
set -euo pipefail

PACKS=(
  “.github/codeql/queries/customs/javascript”
  “.github/codeql/queries/customs/python”
  “.github/codeql/queries/customs/actions”
)

for pack in “${PACKS[@]}”; do
  echo “Testing ${pack}”
  codeql test run “${pack}”
done
```

The commands must be verified against the actual pack layout and installed CodeQL CLI.

## 7. CI/CD Requirements

Automated workflows should:

- Run when relevant query files or dependencies change.
- Use a supported, controlled CodeQL CLI version.
- Resolve dependencies reproducibly.
- Validate and compile applicable packs.
- Execute required query tests.
- Preserve execution logs.
- Propagate mandatory failures.
- Prevent release promotion when required checks fail.

Custom query packs must be explicitly included in the intended workflow. Repository presence alone does not execute them.

## 8. Failure Handling

- Stop release progression when mandatory validation fails.
- Preserve diagnostic output and exit status.
- Identify the affected query pack.
- Record the source revision.
- Correct the underlying issue.
- Re-run affected and regression tests.
- Document approved exceptions.

Do not convert failed or skipped tests into successful results.

## 9. Security Requirements

- Apply least-privilege workflow permissions.
- Never expose credentials in logs.
- Avoid production data in test fixtures.
- Pin third-party actions to verified immutable references where practical.
- Review dependency changes.
- Protect test evidence from unauthorized modification.

## 10. Evidence and Reporting

Record:

- Workflow run identifier.
- Source commit SHA.
- CodeQL CLI version.
- Query-pack identity.
- Validation commands.
- Test results.
- Execution status.
- Failure diagnostics.
- Evidence references.

Recommended evidence location:

```text
.github/reports/production-build/evidence/codeql/tests/BUILD-ID/
```

## 11. Release Acceptance

- [ ] Pack validation completed.
- [ ] Query compilation completed.
- [ ] Required tests passed.
- [ ] Regression tests reviewed.
- [ ] Failures resolved or formally accepted.
- [ ] Evidence preserved.
- [ ] Security review completed.
- [ ] Release approval recorded.

## 12. Related Documents

- `README.md`
- `test-strategy.md`
- `test-fixtures.md`
- `test-coverage.md`
- `test-evidence.md`
- `test-review-checklist.md`
- `../documentation/ci-cd-integration.md`
- `../documentation/compatibility-policy.md`

## 13. References

- https://codeql.github.com/docs/
- https://codeql.github.com/docs/codeql-cli/testing-custom-queries/
- https://docs.github.com/en/code-security/codeql-cli

—

**MEDORBIT GLOBAL SECURITY ENGINEERING**

*Automate validation. Preserve evidence. Enforce release quality.*
