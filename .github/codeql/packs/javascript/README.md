# MedOrbits Global — JavaScript CodeQL Pack

**Version:** 2.0.0  
**Policy:** MO-CODEQL-JAVASCRIPT-001  
**Languages:** JavaScript / TypeScript  
**Pack:** `medorbits/javascript-security`  
**Runtime:** CodeQL JavaScript and TypeScript extractor

—

## 1. Purpose

The MedOrbits Global JavaScript CodeQL Pack provides centralized security analysis for JavaScript and TypeScript applications.

It maintains the query-suite configuration, integrates supported CodeQL security queries, and provides a controlled entry point for application security analysis.

The pack is intended to support repeatable security analysis in local development, CI pipelines, and repository release workflows.

## 2. Security Coverage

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

**Coverage qualification:** Query presence does not guarantee complete vulnerability detection. Actual coverage depends on the installed CodeQL libraries, query implementations, supported frameworks, and data-flow models.

## 3. Repository Structure

Expected structure:

```text
.github/
└── codeql/
    ├── codeql-config.yml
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

The central pack and custom query pack must have unique CodeQL pack names.

Recommended identifiers:

- Central suite pack: `medorbits/javascript-security`
- Custom query pack: `medorbits/custom-javascript-security`

The central pack should reference custom queries through a valid query-suite configuration rather than duplicating their implementations.

## 4. Installation

Install the dependencies for the central pack:

```bash
codeql pack install .github/codeql/packs/javascript
```

Install the custom query pack separately:

```bash
codeql pack install .github/codeql/queries/customs/javascript
```

Commit the generated lockfiles so dependency resolution remains reproducible.

## 5. Query Compilation

Compile the custom JavaScript query pack:

```bash
codeql query compile .github/codeql/queries/customs/javascript/queries/
```

Resolve the central security suite:

```bash
codeql resolve queries .github/codeql/packs/javascript/suites/security.qls
```

Compilation and suite resolution must succeed before the pack is approved for CI enforcement.

## 6. Validation

Run pack checks:

```bash
codeql pack check .github/codeql/packs/javascript
codeql pack check .github/codeql/queries/customs/javascript
```

Run repository whitespace and patch validation:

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

## 7. Analysis Execution

Create a JavaScript database:

```bash
codeql database create codeql-db/javascript \
  —language=javascript \
  —source-root=.
```

Analyze using the central suite:

```bash
codeql database analyze codeql-db/javascript \
  .github/codeql/packs/javascript/suites/security.qls \
  —format=sarif-latest \
  —output=codeql-results/javascript.sarif
```

Ensure the output directory exists before running the analysis.

The JavaScript extractor supports both JavaScript and TypeScript analysis. Actual extraction coverage depends on the repository’s source files and CodeQL extractor configuration.

## 8. Dependency Management

Dependency management requirements:

1. Pin dependency resolution through the generated lockfile.
2. Review CodeQL library upgrades before adoption.
3. Avoid manually fabricating lockfile contents.
4. Run pack installation after intentional dependency changes.
5. Compile custom queries after dependency upgrades.
6. Review breaking changes before merging updates.

The version constraints in `qlpack.yml` define acceptable dependency ranges. The generated lockfile records the resolved dependency graph.

## 9. Security Governance

All security queries must follow these requirements:

- Use accurate query metadata.
- Provide meaningful descriptions and remediation guidance.
- Avoid unnecessary duplicate findings.
- Include regression tests for custom queries.
- Review false positives before suppression.
- Document approved exceptions.
- Preserve query history and ownership.
- Review security findings before release approval.

Do not suppress a finding solely because it causes a CI failure.

## 10. CI/CD Integration

The pack is intended for integration into the MedOrbits Global CodeQL pipeline.

Recommended pipeline stages:

1. Dependency installation.
2. Pack manifest validation.
3. Query compilation.
4. Database creation.
5. Security query execution.
6. SARIF generation.
7. Finding and baseline comparison.
8. Security policy enforcement.
9. Artifact retention and reporting.

The CI workflow must explicitly execute these stages. Their presence in this documentation does not automatically configure enforcement.

## 11. Release Requirements

A release must not be considered validated until:

- The pack manifest passes validation.
- Dependencies resolve successfully.
- The lockfile is current.
- The security suite resolves.
- Custom queries compile.
- Representative query tests pass.
- SARIF output is generated successfully.
- Findings are reviewed under the repository security policy.

## 12. Maintenance

Maintain this pack through controlled updates:

- Keep dependencies version-controlled.
- Compile and test every custom query.
- Review security findings before suppression.
- Update the lockfile after intentional dependency changes.
- Review query compatibility after CodeQL CLI upgrades.
- Keep documentation aligned with actual query coverage.
- Record material changes in version history.

## 13. Ownership

**Owner:** MedOrbits Global Security Engineering  
**Policy:** MO-CODEQL-JAVASCRIPT-001  
**Pack:** `medorbits/javascript-security`

All changes must be reviewed according to the repository’s security governance and release policies.

—

**MedOrbits Global — Secure Code. Reliable Systems.**
