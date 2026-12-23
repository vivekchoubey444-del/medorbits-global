# MedOrbits Global — CodeQL Dependency Management Standard

**File:** `.github/codeql/queries/customs/shared/documentation/dependency-management.md`  
**Version:** 1.0.0  
**Policy:** MO-CODEQL-DEPS-001  
**Classification:** Application Security  
**Owner:** MedOrbits Global Security Engineering  
**Project version:** 3.2.3  
**Status:** Maintained

—

## 01. Purpose

This document establishes dependency-management requirements for MedOrbits custom CodeQL query packs.

It defines how CodeQL libraries, query-pack dependencies, lock files and toolchain versions must be declared, resolved, validated, upgraded and maintained.

The objectives are to:

1. Maintain compatible CodeQL dependencies.
2. Prevent incompatible language-library combinations.
3. Ensure reproducible query compilation.
4. Control dependency upgrades.
5. Reduce supply-chain risks.
6. Maintain dependency traceability.
7. Detect invalid or vulnerable dependency configurations.
8. Support consistent CI/CD execution.
9. Preserve dependency-validation evidence.

This document defines dependency-management policy. It does not establish that any dependency has been installed, scanned or validated.

—

## 02. Scope

This policy applies to:

- CodeQL CLI.
- CodeQL standard query libraries.
- Custom CodeQL query packs.
- Reusable CodeQL library packs.
- Query suites.
- Dependency manifests.
- Generated dependency lock files.
- GitHub CodeQL Actions.
- CI/CD toolchain dependencies.
- Dependency-validation evidence.

It applies to the following MedOrbits query packs:

| Query pack | CodeQL language |
|—|—|
| JavaScript / TypeScript | `javascript` |
| Python | `python` |
| GitHub Actions | `actions` |

—

## 03. Dependency Architecture

Expected query-pack organization:

```text
.github/codeql/queries/customs/
├── javascript/
│   ├── qlpack.yml
│   ├── codeql-pack.lock.yml
│   ├── suites/
│   ├── queries/
│   └── tests/
│
├── python/
│   ├── qlpack.yml
│   ├── codeql-pack.lock.yml
│   ├── suites/
│   ├── queries/
│   └── tests/
│
├── actions/
│   ├── qlpack.yml
│   ├── codeql-pack.lock.yml
│   ├── suites/
│   ├── queries/
│   └── tests/
│
└── shared/
    ├── README.md
    └── documentation/
```

The directory structure is a recommended architecture.

The actual pack manifests and generated lock files must be validated before the structure is considered implemented.

### 3.1 Executable query packs

Every executable query pack must maintain its own dependency declarations.

### 3.2 Shared documentation

The shared documentation directory is not an executable query pack.

It must not contain fabricated dependency lock files or language-specific executable dependencies.

### 3.3 Reusable libraries

If common executable CodeQL library functionality is introduced, maintain it in a properly configured library pack.

Do not treat shared documentation as a substitute for a library pack.

—

## 04. Dependency Classification

Dependencies must be classified according to their purpose.

| Dependency category | Purpose |
|—|—|
| CodeQL CLI | Query-pack management, compilation and analysis |
| Language libraries | Language-specific AST and data-flow abstractions |
| Standard query libraries | Standard CodeQL query functionality |
| Custom library packs | Reusable MedOrbits query logic |
| GitHub CodeQL Actions | CI/CD integration |
| Test infrastructure | Query regression testing |
| External tooling | Supporting validation and reporting |

### 4.1 Direct dependencies

Direct dependencies must be explicitly declared when required by the query pack.

### 4.2 Transitive dependencies

Transitive dependencies must be resolved through supported CodeQL tooling.

Do not manually fabricate transitive dependency entries.

### 4.3 Unnecessary dependencies

Remove dependencies that are no longer required.

Unnecessary dependencies increase maintenance complexity and may introduce avoidable compatibility or supply-chain risks.

—

## 05. Language-Specific Dependency Requirements

Each pack must use the correct language libraries.

| Pack | Language | Dependency family |
|—|—|—|
| JavaScript | `javascript` | JavaScript CodeQL libraries |
| Python | `python` | Python CodeQL libraries |
| Actions | `actions` | GitHub Actions CodeQL libraries |

### 5.1 JavaScript / TypeScript

The JavaScript query pack must declare compatible JavaScript libraries.

It may use the relevant standard JavaScript query libraries when its implementation requires them.

### 5.2 Python

The Python query pack must declare compatible Python libraries.

It may use the relevant standard Python query libraries when its implementation requires them.

### 5.3 GitHub Actions

The Actions query pack must declare compatible Actions libraries.

It must not use JavaScript libraries as a substitute for workflow YAML analysis.

### 5.4 Custom action implementation

JavaScript or TypeScript source code implementing a custom GitHub Action must be analyzed separately using the JavaScript query pack and compatible JavaScript dependencies.

Do not combine Actions workflow dependencies with JavaScript implementation dependencies without a documented technical requirement.

—

## 06. Query-Pack Manifest Requirements

Each executable pack must maintain a valid `qlpack.yml`.

Expected locations:

```text
.github/codeql/queries/customs/javascript/qlpack.yml
.github/codeql/queries/customs/python/qlpack.yml
.github/codeql/queries/customs/actions/qlpack.yml
```

### 6.1 Manifest requirements

A query-pack manifest must define the supported pack identity and required dependencies using the schema supported by the selected CodeQL tooling.

Where applicable, it must identify:

- Pack name.
- Pack version.
- Pack dependencies.
- Query-pack or library-pack configuration.
- Language extractor.
- Suite configuration.
- Other supported pack metadata.

Do not add unsupported manifest properties.

### 6.2 Pack identity

Pack names must be unique and stable.

Use the MedOrbits namespace for organization-owned packs.

Example naming convention:

```text
medorbits/javascript-security
medorbits/python-security
medorbits/actions-security
```

These names are naming conventions. Confirm that actual manifests use the intended names before referencing them in workflow configuration.

### 6.3 Versioning

Use semantic versioning for custom query packs.

Document dependency changes that affect compatibility.

### 6.4 Language compatibility

The pack language and declared library dependencies must be compatible.

Do not rely on naming conventions alone to establish language compatibility.

—

## 07. Dependency Version Constraints

Dependencies must use supported version constraints.

### 7.1 Version selection

Select dependency constraints using:

- Official CodeQL release information.
- Supported CLI compatibility.
- Language library compatibility.
- Query-pack requirements.
- Regression-test results.

Do not invent dependency versions or assume that the newest published library release is compatible with every installed CLI.

### 7.2 Controlled constraints

Avoid unnecessary wildcard dependency updates in controlled environments.

Use constraints that provide an appropriate balance between:

- Compatibility.
- Security maintenance.
- Reproducibility.
- Upgrade flexibility.

### 7.3 Version changes

A dependency constraint change must be reviewed.

The review must consider:

- Breaking API changes.
- Deprecated library APIs.
- Changed query behavior.
- Performance changes.
- Regression-test impact.
- Toolchain compatibility.

—

## 08. Dependency Installation

Use supported CodeQL tooling to resolve and install query-pack dependencies.

Run commands from the repository root.

### 8.1 Install JavaScript dependencies

```bash
codeql pack install \
  .github/codeql/queries/customs/javascript
```

### 8.2 Install Python dependencies

```bash
codeql pack install \
  .github/codeql/queries/customs/python
```

### 8.3 Install Actions dependencies

```bash
codeql pack install \
  .github/codeql/queries/customs/actions
```

### 8.4 Installation requirements

Dependency installation must:

- Use the actual pack manifest.
- Resolve declared dependencies.
- Use supported CodeQL tooling.
- Report dependency-resolution errors.
- Avoid silently accepting incompatible dependencies.
- Preserve generated lock files where required.

### 8.5 Network restrictions

Where CI/CD environments restrict external network access, use an approved dependency-resolution strategy.

Do not bypass repository or organization network-security policies.

—

## 09. Dependency Lock Files

Generated dependency lock files provide reproducibility for resolved CodeQL dependencies.

Expected filename:

```text
codeql-pack.lock.yml
```

### 9.1 Lock-file requirements

- Generate lock files using supported CodeQL tooling.
- Do not manually fabricate resolved dependency entries.
- Review dependency changes.
- Keep lock files synchronized with manifests.
- Preserve lock files in version control where required by repository policy.
- Validate dependency resolution after changes.
- Record the lock-file revision used for security analysis.

### 9.2 Lock-file updates

After changing a dependency declaration:

1. Review the proposed constraint.
2. Resolve dependencies.
3. Regenerate the lock file.
4. Review the resulting dependency changes.
5. Validate the query pack.
6. Compile the query pack.
7. Run regression tests.
8. Record the upgrade evidence.

### 9.3 Lock-file integrity

A lock file must not be treated as proof that dependencies are secure.

It establishes resolved dependency information, not vulnerability-free status or publisher authenticity.

—

## 10. Dependency Validation

All executable query packs must pass dependency validation.

### 10.1 Pack validation

```bash
codeql pack check \
  .github/codeql/queries/customs/javascript

codeql pack check \
  .github/codeql/queries/customs/python

codeql pack check \
  .github/codeql/queries/customs/actions
```

### 10.2 Compilation

```bash
codeql pack compile \
  .github/codeql/queries/customs/javascript

codeql pack compile \
  .github/codeql/queries/customs/python

codeql pack compile \
  .github/codeql/queries/customs/actions
```

### 10.3 Regression testing

```bash
codeql test run \
  .github/codeql/queries/customs/javascript

codeql test run \
  .github/codeql/queries/customs/python

codeql test run \
  .github/codeql/queries/customs/actions
```

### 10.4 Validation requirements

Verify:

- Manifest validity.
- Dependency resolution.
- Language compatibility.
- Lock-file consistency.
- Query compilation.
- Regression-test execution.
- Query suite compatibility.

A successful dependency installation does not prove query compilation or detection correctness.

—

## 11. CodeQL CLI Management

The CodeQL CLI is a foundational toolchain dependency.

### 11.1 Version recording

Record the actual CLI version:

```bash
codeql version
```

### 11.2 Compatibility

The selected CLI must support:

- The configured language extractors.
- The required query-pack format.
- Declared library dependencies.
- Query compilation.
- Regression testing.
- Database analysis.
- Required SARIF output.

### 11.3 CLI upgrades

Before adopting a new CLI version:

1. Review the official release notes.
2. Check library compatibility.
3. Validate all query-pack manifests.
4. Resolve dependencies.
5. Compile all packs.
6. Run all required tests.
7. Execute representative analyses.
8. Validate SARIF generation.
9. Record the result.

Do not upgrade the CLI without reviewing its compatibility with the query libraries.

—

## 12. GitHub CodeQL Actions Management

GitHub CodeQL Actions are part of the CI/CD security toolchain.

### 12.1 Action references

Review:

- Action repository identity.
- Maintainer ownership.
- Release history.
- Action version.
- Required permissions.
- Supported inputs.
- Security advisories.

### 12.2 Immutable references

Where repository policy requires immutable references, pin actions to verified full commit SHAs.

Do not invent commit hashes.

### 12.3 Version consistency

Maintain compatible CodeQL Action and CLI configurations.

Do not assume that a manually installed CLI version automatically matches the version used by a GitHub CodeQL Action workflow.

Record the actual execution configuration.

—

## 13. Dependency Security

All CodeQL dependencies must be reviewed for supply-chain risk.

### 13.1 Security review

Review:

- Dependency publisher.
- Repository identity.
- Package provenance where available.
- Release history.
- Known security advisories.
- Dependency maintenance status.
- Unexpected dependency changes.
- Dependency integrity.

### 13.2 Untrusted dependencies

Do not introduce an unverified dependency into a production security-analysis pipeline.

### 13.3 Dependency substitution

Investigate unexpected changes to:

- Package identity.
- Dependency source.
- Version resolution.
- Repository location.
- Maintainer ownership.

### 13.4 Vulnerability assessment

Where applicable, review published security advisories and available vulnerability information for dependencies.

A dependency with no known published vulnerability must not automatically be considered secure.

—

## 14. Dependency Upgrade Procedure

All planned dependency upgrades must follow a controlled process.

### Step 1 — Identify the dependency

Record:

- Current dependency.
- Current constraint.
- Resolved version.
- Proposed version or constraint.
- Affected query packs.

### Step 2 — Review compatibility

Check:

- CodeQL CLI compatibility.
- Language library compatibility.
- API changes.
- Deprecated APIs.
- Query-pack manifest compatibility.

### Step 3 — Update declarations

Update only the required manifest entries.

Avoid unrelated dependency modifications.

### Step 4 — Regenerate lock files

Use supported CodeQL tooling.

### Step 5 — Validate packs

Run `codeql pack check` for affected packs.

### Step 6 — Compile queries

Run `codeql pack compile` for affected packs.

### Step 7 — Run regression tests

Run all relevant CodeQL regression tests.

### Step 8 — Review query behavior

Investigate unexpected result changes.

### Step 9 — Review CI/CD compatibility

Verify that the central workflow can resolve and execute the updated packs.

### Step 10 — Record approval

Document the change, validation evidence and reviewer approval.

—

## 15. Dependency Change Classification

| Change | Review level |
|—|—|
| Patch dependency update | Compatibility and regression review |
| Minor dependency update | Full affected-pack validation |
| Major dependency update | Breaking-change assessment and full validation |
| CLI upgrade | Cross-pack compatibility validation |
| Library replacement | Architecture and detection review |
| New dependency | Security and necessity review |
| Dependency removal | Compilation and regression review |
| Lock-file-only change | Dependency resolution review |

Classification must reflect the actual impact, not merely the version number.

—

## 16. CI/CD Enforcement

The central CodeQL workflow must enforce dependency-management requirements.

### 16.1 Required stages

1. Initialize the CodeQL toolchain.
2. Identify the supported languages.
3. Install dependencies for the relevant query packs.
4. Validate pack manifests.
5. Check lock-file consistency.
6. Compile custom queries.
7. Run regression tests.
8. Execute security analysis.
9. Generate SARIF reports.
10. Preserve dependency and execution evidence.

### 16.2 Failure conditions

The affected validation stage must fail when:

- A required manifest is invalid.
- Dependency resolution fails.
- Required dependencies are unavailable.
- A required lock file is invalid.
- Query compilation fails.
- Mandatory regression tests fail.
- The database language is incompatible.

### 16.3 Partial failures

Record dependency and validation outcomes separately for JavaScript, Python and Actions.

Do not represent a failed language pack as successfully validated because another pack passed.

### 16.4 Supply-chain permissions

CI/CD dependency operations must follow least-privilege permissions.

Avoid unnecessary write permissions and do not expose deployment secrets to dependency-installation jobs.

—

## 17. Dependency Caching

Caching may be used to improve CI/CD performance.

### 17.1 Cache requirements

Cache keys should account for relevant dependency state, including:

- Operating system.
- CodeQL toolchain identity.
- Query-pack manifest.
- Dependency lock-file revision.
- Relevant toolchain configuration.

### 17.2 Cache invalidation

Invalidate or replace caches when:

- Dependency manifests change.
- Lock files change.
- CodeQL CLI changes.
- Relevant runtime configuration changes.
- Cached dependencies become incompatible.

### 17.3 Cache integrity

Do not treat a cache as the authoritative dependency manifest.

Do not trust unverified cache contents.

A successful cache restore does not replace dependency compatibility validation.

—

## 18. Dependency Failure Handling

When dependency installation or validation fails:

1. Identify the affected pack.
2. Record the CLI version.
3. Capture the dependency error.
4. Inspect the manifest.
5. Inspect the lock file.
6. Verify package availability.
7. Check library compatibility.
8. Determine whether the issue is a network, configuration or compatibility failure.
9. Apply a reviewed correction.
10. Reinstall dependencies.
11. Recompile affected queries.
12. Rerun regression tests.
13. Preserve the final evidence.

Do not automatically force-upgrade dependencies to resolve compatibility problems.

Do not delete lock files as a substitute for understanding a dependency failure.

—

## 19. Dependency Evidence Requirements

For each validated query-pack release, preserve:

- Query-pack name.
- Query-pack version.
- Manifest revision.
- Lock-file revision.
- CodeQL CLI version.
- Resolved dependency versions.
- Dependency installation result.
- Pack validation result.
- Compilation result.
- Regression-test result.
- Source commit.
- Review decision.

Recommended evidence organization:

```text
.github/reports/production-build/evidence/security/BUILD-ID/
├── dependency-audit.json
├── security-summary.json
└── dependency-resolution/
    ├── javascript-dependencies.txt
    ├── python-dependencies.txt
    └── actions-dependencies.txt
```

This is a recommended structure, not a claim that the files already exist.

Evidence must not contain:

- API keys.
- Passwords.
- Private keys.
- Authentication tokens.
- Production credentials.
- Sensitive user data.

—

## 20. Compatibility and Release Acceptance

A dependency update may be approved only when:

1. Dependency identity is verified.
2. Version constraints are reviewed.
3. The selected CLI is compatible.
4. Language libraries are compatible.
5. Lock files are synchronized.
6. Pack manifests validate.
7. Queries compile.
8. Required regression tests pass.
9. CI/CD integration is validated.
10. Required evidence is preserved.
11. An authorized reviewer approves the change.

A dependency installation success alone does not establish production compatibility.

—

## 21. Maintenance Policy

The security engineering team must:

1. Review CodeQL library updates.
2. Monitor relevant security advisories.
3. Review dependency publisher changes.
4. Maintain dependency constraints.
5. Validate lock files.
6. Review CLI upgrades.
7. Review GitHub CodeQL Action upgrades.
8. Remove unnecessary dependencies.
9. Maintain compatibility evidence.
10. Document material dependency changes.
11. Review deprecated libraries and APIs.
12. Preserve reproducible query-pack builds.

—

## 22. References

Use official documentation as the technical authority.

- CodeQL documentation: https://codeql.github.com/docs/
- CodeQL CLI documentation: https://docs.github.com/en/code-security/codeql-cli
- CodeQL CLI manual: https://docs.github.com/en/code-security/codeql-cli/codeql-cli-manual
- CodeQL query packs: https://docs.github.com/en/code-security/codeql-cli/using-the-advanced-functionality-of-the-codeql-cli/creating-and-working-with-codeql-packs
- CodeQL supported languages: https://codeql.github.com/docs/codeql-overview/supported-languages-and-frameworks/
- GitHub Actions security hardening: https://docs.github.com/en/actions/security-for-github-actions/security-guides/security-hardening-for-github-actions

Verify current command syntax, dependency constraints and compatibility requirements against the installed CodeQL toolchain.

—

## 23. Governance

**Owner:** MedOrbits Global Security Engineering  
**Policy:** MO-CODEQL-DEPS-001  
**Version:** 1.0.0  
**Classification:** Application Security  
**Status:** Maintained

All MedOrbits custom CodeQL query packs must follow this dependency-management standard.

Dependencies must be declared, resolved, reviewed and validated through supported tooling.

Unverified dependency combinations must not be represented as production-compatible.

—

**MEDORBITS GLOBAL SECURITY ENGINEERING**

*Control dependencies. Verify integrity. Maintain reproducibility.*
