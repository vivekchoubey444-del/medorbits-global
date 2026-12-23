# MedOrbits Global — CodeQL Compatibility Standards

**Version:** 1.0.0  
**Policy:** MO-CODEQL-COMPATIBILITY-001  
**Project version:** 3.2.3  
**Classification:** Application Security  
**Status:** Maintained

## 1. Purpose

Define compatibility requirements for custom CodeQL query packs, dependencies, language extractors and CI/CD environments.

## 2. Supported Languages

| Language | CodeQL identifier | Compatibility scope |
|—|—|—|
| JavaScript / TypeScript | `javascript` | Application source analysis |
| Python | `python` | Backend source analysis |
| GitHub Actions | `actions` | Workflow YAML analysis |

Custom action implementation code must be analyzed separately using JavaScript/TypeScript.

## 3. CLI Compatibility

- Use an approved CodeQL CLI version.
- Record the exact CLI version in validation evidence.
- Verify supported language extractors.
- Validate query compilation after CLI upgrades.
- Review deprecated or changed APIs.
- Maintain reproducible CI/CD toolchain configuration.

## 4. Dependency Management

- Declare required CodeQL library packs explicitly.
- Use compatible dependency constraints.
- Maintain lock files where applicable.
- Review dependency changes.
- Validate dependency resolution.
- Avoid unverified or unnecessary dependencies.

## 5. Query Compatibility

Custom queries must:

- Use language-appropriate CodeQL libraries.
- Follow supported query metadata conventions.
- Compile with the intended toolchain.
- Use compatible data-flow abstractions.
- Maintain valid query-suite references.
- Pass relevant regression tests.

## 6. Validation Commands

Run from the repository root.

```bash id=“n7p1kx”
codeql version

codeql pack check \
  .github/codeql/queries/customs/javascript

codeql pack check \
  .github/codeql/queries/customs/python

codeql pack check \
  .github/codeql/queries/customs/actions
```

Compile the packs:

```bash id=“c4z9qh”
codeql pack compile \
  .github/codeql/queries/customs/javascript

codeql pack compile \
  .github/codeql/queries/customs/python

codeql pack compile \
  .github/codeql/queries/customs/actions
```

## 7. Upgrade Requirements

Before upgrading CodeQL or dependencies:

1. Review official compatibility information.
2. Record the existing toolchain.
3. Update dependency constraints where required.
4. Validate pack manifests.
5. Compile affected queries.
6. Execute regression tests.
7. Review changed findings.
8. Preserve validation evidence.

## 8. Review Checklist

- [ ] CLI version recorded.
- [ ] Language identifiers correct.
- [ ] Library dependencies compatible.
- [ ] Pack manifests valid.
- [ ] Query compilation successful.
- [ ] Metadata supported.
- [ ] Query suites validated.
- [ ] Regression tests completed.
- [ ] CI/CD compatibility reviewed.
- [ ] Evidence preserved.

## 9. Related Standards

- `README.md`
- `secure-coding-standards.md`
- `query-quality-standards.md`
- `metadata-standards.md`
- `../documentation/compatibility-policy.md`
- `../documentation/dependency-management.md`
- `../test-guidelines/regression-testing.md`

## 10. References

- https://codeql.github.com/docs/
- https://codeql.github.com/docs/codeql-cli/
- https://docs.github.com/en/code-security/codeql-cli

—

**MEDORBIT GLOBAL SECURITY ENGINEERING**

*Maintain compatibility through controlled dependencies and verified upgrades.*
