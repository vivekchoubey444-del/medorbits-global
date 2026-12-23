# MedOrbits Global — JavaScript CodeQL Pack

**Version:** 3.0.0  
**Policy:** MO-CODEQL-JAVASCRIPT-001  
**Classification:** Internal Security Documentation  
**Languages:** JavaScript / TypeScript  
**Pack:** `medorbits/javascript-security`  
**Runtime:** CodeQL JavaScript and TypeScript extractor  
**Status:** NOT_VERIFIED  
**Owner:** MedOrbits Global Security Engineering

—

## 1. Purpose

The MedOrbits Global JavaScript CodeQL Pack provides centralized security analysis for JavaScript and TypeScript applications.

It maintains query-suite configuration, integrates supported CodeQL security queries, and provides a controlled entry point for application security analysis.

The pack is intended to support repeatable security analysis in:

- Local development.
- Pull-request validation.
- Continuous integration.
- Main-branch security analysis.
- Repository release workflows.

The pack combines GitHub-maintained CodeQL security queries with MedOrbits custom security queries.

It must not be treated as a substitute for application security testing, manual review, penetration testing, or vulnerability remediation.

## 2. Pack Identity and Configuration

| Property | Value |
|—|—|
| Pack name | `medorbits/javascript-security` |
| Pack version | `3.0.0` |
| Pack type | Executable query pack |
| Extractor | `javascript` |
| Default suite | `suites/security.qls` |
| Dependency management | CodeQL pack lockfile |
| Custom query integration | Query-suite reference |
| Verification | NOT_VERIFIED |

The pack identity must remain consistent with references in other CodeQL configuration files.

The pack must remain compatible with:

- `.github/codeql/packs/javascript/suites/security.qls`
- `.github/codeql/queries/customs/javascript/qlpack.yml`
- `.github/codeql/baselines/baseline.json`
- `.github/codeql/policies/security-severity.yml`

## 3. Security Coverage

The security analysis is designed to cover the following vulnerability categories:

| Security category | Analysis objective |
|—|—|
| Command injection | Identify unsafe data flows into operating-system command execution. |
| Hardcoded secrets | Detect exposed credentials, tokens, and sensitive literals. |
| Insecure deserialization | Identify potentially unsafe deserialization operations. |
| Path traversal | Detect untrusted input reaching filesystem paths. |
| Prototype pollution | Identify unsafe modification of JavaScript object prototypes. |
| Unsafe dynamic execution | Detect dangerous dynamic code execution patterns. |
| Open redirects | Identify redirects controlled by untrusted input. |
| ReDoS | Identify potentially vulnerable regular-expression patterns. |
| Cross-site scripting | Detect untrusted data reaching browser execution or HTML sinks. |

### Coverage qualification

Query presence does not guarantee complete vulnerability detection.

Actual coverage depends on:

- Installed CodeQL libraries.
- Selected query implementations.
- Supported application frameworks.
- Data-flow models.
- Source and sink definitions.
- Extractor completeness.
- Query precision and limitations.

Authentication, authorization, payment security, and business-logic vulnerabilities may require additional custom queries and independent security testing.

## 4. Repository Structure

Expected structure:

```text
.github/
└── codeql/
    ├── codeql-config.yml
    │
    ├── baselines/
    │   ├── README.md
    │   └── baseline.json
    │
    ├── policies/
    │   └── security-severity.yml
    │
    ├── packs/
    │   └── javascript/
    │       ├── qlpack.yml
    │       ├── codeql-pack.lock.yml
    │       ├── README.md
    │       └── suites/
    │           └── security.qls
    │
    └── queries/
        └── customs/
            └── javascript/
                ├── qlpack.yml
                ├── codeql-pack.lock.yml
                ├── queries/
                │   ├── command-injection.ql
                │   ├── hardcoded-secrets.ql
                │   ├── insecure-deserialization.ql
                │   ├── path-traversal.ql
                │   ├── prototype-pollution.ql
                │   ├── unsafe-eval.ql
                │   ├── unsafe-redirect.ql
                │   ├── unsafe-regex.ql
                │   └── xss.ql
                └── README.md
```

This is the expected architecture. Confirm that every listed file exists before treating the structure as complete.

### Pack identifiers

The central and custom query packs must have different identities.

**Central suite pack:**

`medorbits/javascript-security`

**Custom query pack:**

`medorbits/custom-javascript-security`

The central pack references custom queries through its query-suite configuration rather than duplicating their implementations.

### Important identity requirement

The central pack’s `qlpack.yml` must retain:

```yaml
name: medorbits/javascript-security
```

The custom pack must use:

```yaml
name: medorbits/custom-javascript-security
```

Do not assign the same pack name to both directories.

## 5. Installation

Install dependencies for the central pack:

```bash
codeql pack install .github/codeql/packs/javascript
```

Install dependencies for the custom query pack:

```bash
codeql pack install .github/codeql/queries/customs/javascript
```

Dependency resolution should be performed after intentional changes to pack manifests or dependency constraints.

Commit the generated lockfiles to preserve reproducible dependency resolution.

Do not manually fabricate lockfile contents.

## 6. Query Suite Configuration

The central suite is:

`/.github/codeql/packs/javascript/suites/security.qls`

It integrates:

1. GitHub-maintained JavaScript security-extended queries.
2. MedOrbits custom JavaScript security queries.

### GitHub-maintained suite

The central suite imports:

```yaml
- import: codeql-suites/javascript-security-extended.qls
  from: codeql/javascript-queries
```

This provides GitHub-maintained security-extended coverage.

### MedOrbits custom queries

The central suite references the custom pack using:

```yaml
- queries: queries
  from: medorbits/custom-javascript-security
  version: ^2.0.0
```

The custom pack version constraint must match the actual version declared by its `qlpack.yml`.

**Compatibility requirement:** If the custom pack uses a different name or version, update the central suite reference accordingly.

The central pack must not import itself as its own custom query dependency.

## 7. Query Compilation

Compile the custom JavaScript query pack:

```bash
codeql query compile \
  .github/codeql/queries/customs/javascript/queries/
```

Resolve the central security suite:

```bash
codeql resolve queries \
  .github/codeql/packs/javascript/suites/security.qls
```

Compile the central security suite:

```bash
codeql query compile \
  .github/codeql/packs/javascript/suites/security.qls
```

Compilation and suite resolution must succeed before the pack is approved for CI enforcement.

### Query validation requirements

Verify:

- Valid CodeQL query syntax.
- Valid query metadata.
- Compatible library imports.
- Correct pack references.
- No unresolved dependencies.
- No invalid query-suite references.
- No unintended query exclusions.
- No duplicate or unnecessary query implementations.

## 8. Pack Validation

Run pack checks:

```bash
codeql pack check \
  .github/codeql/packs/javascript
```

```bash
codeql pack check \
  .github/codeql/queries/customs/javascript
```

Resolve pack information:

```bash
codeql resolve packs
```

Validate repository whitespace:

```bash
git diff —check
```

Validation should confirm:

- Valid YAML manifests.
- Unique pack identifiers.
- Compatible dependency versions.
- Correct query-suite references.
- Successful query compilation.
- No unresolved imports.
- No invalid query metadata.
- No unintended query exclusions.

## 9. Analysis Execution

### 9.1 Prepare output directory

```bash
mkdir -p codeql-db
mkdir -p codeql-results
```

### 9.2 Create JavaScript database

```bash
codeql database create codeql-db/javascript \
  —language=javascript \
  —source-root=.
```

### 9.3 Analyze using the central suite

```bash
codeql database analyze codeql-db/javascript \
  .github/codeql/packs/javascript/suites/security.qls \
  —format=sarif-latest \
  —output=codeql-results/javascript.sarif
```

### 9.4 Verify SARIF output

Confirm that the analysis command completed successfully and the SARIF file exists.

```bash
test -s codeql-results/javascript.sarif
```

The JavaScript extractor supports JavaScript and TypeScript analysis.

Actual extraction coverage depends on repository source files, build configuration, and CodeQL extractor behavior.

A successful database creation does not by itself establish complete source coverage.

## 10. Custom Query Development

Custom security queries must follow CodeQL query-authoring conventions.

### 10.1 Query metadata

Each custom query must contain appropriate metadata, including:

- Query identifier.
- Query name.
- Description.
- Severity.
- Security category.
- Query tags.
- Supported language context.

### 10.2 Query implementation

Custom queries should:

- Use appropriate CodeQL libraries.
- Model relevant sources and sinks.
- Implement data-flow analysis where applicable.
- Avoid unnecessary duplicate findings.
- Minimize false positives.
- Provide useful result locations.
- Document security implications.
- Include meaningful remediation guidance.

### 10.3 Regression testing

Every material custom query should have representative tests.

Test cases should include:

- Vulnerable examples.
- Safe examples.
- Boundary cases.
- Framework-specific cases where applicable.
- Expected positive results.
- Expected negative results.

Do not consider a custom query production-ready solely because it compiles.

## 11. Dependency Management

Dependency management requirements:

1. Pin dependency resolution through generated lockfiles.
2. Review CodeQL library upgrades before adoption.
3. Avoid manually fabricating lockfile contents.
4. Run pack installation after intentional dependency changes.
5. Compile custom queries after dependency upgrades.
6. Review breaking changes before merging updates.
7. Verify the resolved dependency graph.
8. Preserve dependency provenance.

The version constraints in `qlpack.yml` define acceptable dependency ranges.

The generated lockfile records the resolved dependency graph.

### Dependency verification

```bash
codeql pack install .github/codeql/packs/javascript
```

```bash
git status —short .github/codeql/packs/javascript
```

Review generated lockfile changes before committing them.

## 12. Security Governance

All security queries must follow these requirements:

- Use accurate query metadata.
- Provide meaningful descriptions and remediation guidance.
- Avoid unnecessary duplicate findings.
- Include regression tests for custom queries.
- Review false positives before suppression.
- Document approved exceptions.
- Preserve query history and ownership.
- Review security findings before release approval.
- Preserve unresolved findings.
- Avoid weakening query coverage to obtain a clean scan.

Do not suppress a finding solely because it causes a CI failure.

### Severity policy

Finding severity must be reconciled with:

`/.github/codeql/policies/security-severity.yml`

Baseline management must be reconciled with:

`/.github/codeql/baselines/baseline.json`

The query pack must not independently override repository-level security enforcement.

## 13. Baseline Integration

The central query suite provides analysis results that can be reviewed against the approved security baseline.

Expected process:

1. Execute CodeQL analysis.
2. Generate SARIF results.
3. Verify successful analysis.
4. Identify existing findings.
5. Identify newly introduced findings.
6. Identify remediated findings.
7. Identify reopened findings.
8. Review accepted-risk exceptions.
9. Verify exception expiration.
10. Update the approved baseline.
11. Preserve audit history.

Do not automatically accept new findings into the baseline.

A missing or failed SARIF generation must not be interpreted as a clean security result.

## 14. CI/CD Integration

The pack is intended for integration into the MedOrbits Global CodeQL pipeline.

Recommended pipeline stages:

1. Dependency installation.
2. Pack manifest validation.
3. Lockfile verification.
4. Query compilation.
5. Database creation.
6. Security query execution.
7. SARIF generation.
8. Finding and baseline comparison.
9. Security policy enforcement.
10. Artifact retention and reporting.

The CI workflow must explicitly execute these stages.

Their presence in this documentation does not automatically configure enforcement.

### CI execution requirements

- Use supported CodeQL CLI and GitHub Actions versions.
- Use scoped workflow permissions.
- Preserve analysis logs.
- Retain SARIF output according to repository policy.
- Avoid exposing sensitive information in logs.
- Fail closed when mandatory analysis cannot complete.
- Distinguish analysis failure from zero findings.
- Preserve failure evidence.

## 15. Release Requirements

A release must not be considered security-validated until:

- The pack manifest passes validation.
- Dependencies resolve successfully.
- The lockfile is current.
- The security suite resolves.
- Custom queries compile.
- Representative query tests pass.
- SARIF output is generated successfully.
- Findings are reviewed under the repository security policy.
- Critical and high findings satisfy release-blocking requirements.
- Accepted-risk exceptions have valid approvals and expiration dates.
- Required evidence is preserved.

A successful query compilation does not independently establish that the application is secure.

## 16. Troubleshooting

### Pack dependency resolution failure

Check:

- Pack name.
- Version constraints.
- Network access to configured package registries.
- CodeQL CLI compatibility.
- Lockfile consistency.

Run:

```bash
codeql pack install .github/codeql/packs/javascript
```

### Unresolved custom query pack

Verify:

- The custom pack directory exists.
- Its `qlpack.yml` declares the expected pack name.
- Its version satisfies the suite constraint.
- Its query directory exists.
- Dependencies are installed.

### Query compilation failure

Inspect:

- Query syntax.
- Library imports.
- Query metadata.
- CodeQL library compatibility.
- Type and predicate references.

### Empty SARIF results

An empty results array does not automatically indicate a successful security assessment.

Verify:

- Analysis exit status.
- Database extraction.
- Query resolution.
- Query execution.
- Source coverage.
- SARIF generation.
- Query selection.

## 17. Maintenance

Maintain this pack through controlled updates:

- Keep dependencies version-controlled.
- Compile and test every custom query.
- Review security findings before suppression.
- Update the lockfile after intentional dependency changes.
- Review query compatibility after CodeQL CLI upgrades.
- Keep documentation aligned with actual query coverage.
- Record material changes in version history.
- Preserve historical security findings.
- Review baseline compatibility after query changes.

### Version history

| Version | Description |
|—|—|
| 2.0.0 | Initial centralized JavaScript and TypeScript security pack documentation. |
| 3.0.0 | Expanded pack governance, custom query integration, validation, baseline handling, CI/CD, and release requirements. |

## 18. Ownership

**Owner:** MedOrbits Global Security Engineering  
**Policy:** MO-CODEQL-JAVASCRIPT-001  
**Pack:** `medorbits/javascript-security`  
**Classification:** Internal Security Documentation  
**Review Frequency:** Quarterly  
**Verification Status:** NOT_VERIFIED

All changes must be reviewed according to repository security governance and release policies.

—

**MedOrbits Global — Secure Code. Reliable Systems.**
