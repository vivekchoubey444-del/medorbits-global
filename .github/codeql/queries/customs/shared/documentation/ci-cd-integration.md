# MedOrbits Global — CodeQL CI/CD Integration Standard

**File:** `.github/codeql/queries/customs/shared/documentation/ci-cd-integration.md`  
**Version:** 1.0.0  
**Policy:** MO-CODEQL-CICD-001  
**Classification:** Application Security  
**Owner:** MedOrbits Global Security Engineering  
**Project version:** 3.2.3  
**Status:** Maintained

—

## 01. Purpose

This document establishes the CI/CD integration standard for MedOrbits custom CodeQL security analysis.

It defines how CodeQL analysis must be integrated into automated repository workflows to provide consistent security validation across:

- JavaScript and TypeScript application code.
- Python application and backend code.
- GitHub Actions workflow configurations.

The objectives are to:

1. Automate security analysis.
2. Validate custom query packs.
3. Detect security weaknesses early.
4. Execute regression tests.
5. Generate SARIF security reports.
6. Integrate results with GitHub Code Scanning.
7. Enforce documented security gates.
8. Preserve reproducible execution evidence.
9. Maintain traceability between source revisions and security results.

This document defines the integration requirements. It does not establish that any workflow has been executed successfully or that any security finding has been resolved.

—

## 02. Scope

This standard applies to the following CodeQL language families.

| Language | CodeQL identifier | Analysis responsibility |
|—|—|—|
| JavaScript / TypeScript | `javascript` | Application and web security |
| Python | `python` | Backend and application security |
| GitHub Actions | `actions` | Workflow and automation security |

### 2.1 Executable query packs

The custom query packs are located at:

```text
.github/codeql/queries/customs/
├── javascript/
├── python/
├── actions/
└── shared/
    ├── README.md
    └── documentation/
```

The executable query packs must maintain separate:

- Pack manifests.
- Dependencies.
- Query implementations.
- Test fixtures.
- Query suites.
- Compilation requirements.
- Regression-test results.

The shared directory contains governance and documentation. It is not an executable query pack.

### 2.2 Analysis boundaries

GitHub Actions workflow YAML must be analyzed using the CodeQL Actions language.

JavaScript or TypeScript source code implementing a custom GitHub Action must be analyzed separately using the JavaScript / TypeScript language.

Do not use JavaScript query libraries to analyze GitHub Actions workflow YAML.

—

## 03. CI/CD Architecture

The CodeQL integration should follow this logical pipeline:

```text
Repository Event
      |
      v
Workflow Trigger
      |
      v
Checkout Source
      |
      v
Initialize CodeQL CLI
      |
      v
Identify Supported Languages
      |
      +—————————+
      |             |            |
      v             v            v
 JavaScript       Python       Actions
      |             |            |
      v             v            v
 Create Database / Initialize Language Analysis
      |             |            |
      +-————+————+
                    |
                    v
          Install Custom Packs
                    |
                    v
          Validate Pack Manifests
                    |
                    v
            Compile Queries
                    |
                    v
          Execute Regression Tests
                    |
                    v
           Run Security Queries
                    |
                    v
             Generate SARIF
                    |
                    v
          Upload Code Scanning
                    |
                    v
          Evaluate Security Gates
                    |
                    v
          Preserve CI Evidence
```

This represents the required logical sequence. Actual job dependencies and parallel execution must be defined in the repository’s workflow implementation.

—

## 04. Workflow Trigger Requirements

CodeQL analysis should execute on relevant repository events.

Recommended triggers include:

- Pull requests targeting protected branches.
- Pushes to protected branches.
- Scheduled security scans.
- Approved manual workflow dispatches.
- Security maintenance branches, where applicable.

### 4.1 Pull request analysis

Pull request analysis should identify security weaknesses introduced by proposed changes.

The workflow must:

- Analyze the intended source revision.
- Use appropriate pull request checkout configuration.
- Preserve the correct commit association.
- Upload results through supported GitHub Code Scanning integration.
- Avoid exposing credentials to untrusted pull request code.

### 4.2 Scheduled analysis

Scheduled analysis should detect security weaknesses that may become relevant after:

- Dependency updates.
- Code changes.
- Query-pack updates.
- CodeQL library updates.
- Security policy changes.

Scheduled scans should use a documented cadence and preserve their execution evidence.

### 4.3 Manual execution

Manual workflow dispatch should be restricted to authorized repository users.

Inputs must not allow arbitrary shell execution or uncontrolled modification of security policy.

—

## 05. Workflow Permissions

Apply least-privilege GitHub Actions permissions.

A typical analysis workflow may require permissions similar to:

```yaml
permissions:
  contents: read
  security-events: write
```

Additional permissions must be justified by actual workflow operations.

### 5.1 Permission requirements

- Grant `contents: read` only where repository checkout is required.
- Grant `security-events: write` where SARIF upload requires it.
- Avoid unnecessary write permissions.
- Avoid unrestricted repository administration permissions.
- Do not expose deployment credentials to analysis jobs.
- Restrict secrets to trusted execution contexts.
- Review permissions after workflow modifications.

### 5.2 Pull request security

Workflows processing untrusted pull request content must not execute untrusted code in a privileged context with access to repository secrets.

Particular care is required when using `pull_request_target`.

Do not combine privileged workflow permissions with untrusted checkout or execution without a reviewed security design.

—

## 06. CodeQL Toolchain Initialization

Use supported GitHub CodeQL Actions or the CodeQL CLI.

The selected integration must maintain compatibility among:

- CodeQL CLI.
- CodeQL Action versions.
- Language extractors.
- Query libraries.
- Custom query packs.
- Workflow configuration.

### 6.1 Version management

The repository must document its selected CodeQL toolchain versions.

Do not assume that an arbitrary CLI version supports every query-pack dependency.

Toolchain updates must be reviewed and tested before adoption.

### 6.2 GitHub CodeQL Actions

A GitHub Actions implementation may use the supported CodeQL workflow actions:

- `github/codeql-action/init`
- `github/codeql-action/autobuild`, where appropriate.
- `github/codeql-action/analyze`

Use compatible, reviewed action references and follow the official configuration for the selected action release.

Pin third-party actions to verified full commit SHAs according to repository policy.

Do not invent or assume action versions.

—

## 07. Language Configuration

Each language must be initialized using the appropriate CodeQL identifier.

### 7.1 JavaScript / TypeScript

```yaml
languages: javascript
```

JavaScript analysis covers supported JavaScript and TypeScript source files through the JavaScript CodeQL language.

Use the supported build configuration for the repository and CodeQL Action version.

### 7.2 Python

```yaml
languages: python
```

Python analysis must use the Python extractor and compatible Python query libraries.

### 7.3 GitHub Actions

```yaml
languages: actions
```

GitHub Actions workflow analysis uses the Actions language.

Where the selected GitHub CodeQL Action configuration requires a build mode, use the supported Actions configuration:

```yaml
build-mode: none
```

Do not configure Actions workflow YAML as JavaScript source.

### 7.4 Separate language databases

Each language must be analyzed against its corresponding CodeQL database.

Never run a JavaScript query pack against a Python or Actions database.

Never assume that one language database contains all source representations required by another language’s query pack.

—

## 08. Custom Query-Pack Integration

The central workflow must explicitly include the intended custom query packs.

Expected pack locations:

```text
.github/codeql/queries/customs/javascript
.github/codeql/queries/customs/python
.github/codeql/queries/customs/actions
```

### 8.1 Dependency installation

Install each pack’s declared dependencies using supported CodeQL tooling.

Example:

```bash
codeql pack install \
  .github/codeql/queries/customs/javascript

codeql pack install \
  .github/codeql/queries/customs/python

codeql pack install \
  .github/codeql/queries/customs/actions
```

Dependency installation must use the actual pack manifests.

Do not fabricate dependency versions or lock-file contents.

### 8.2 Pack validation

Validate every executable pack:

```bash
codeql pack check \
  .github/codeql/queries/customs/javascript

codeql pack check \
  .github/codeql/queries/customs/python

codeql pack check \
  .github/codeql/queries/customs/actions
```

### 8.3 Query compilation

Compile the packs independently:

```bash
codeql pack compile \
  .github/codeql/queries/customs/javascript

codeql pack compile \
  .github/codeql/queries/customs/python

codeql pack compile \
  .github/codeql/queries/customs/actions
```

A compilation failure must fail the corresponding validation stage.

### 8.4 Query execution configuration

The central workflow must explicitly configure custom query packs through supported CodeQL query-pack configuration.

Merely placing a query pack in the repository does not guarantee that it will execute.

Verify that:

- The intended pack is included.
- The pack language matches the database language.
- Required dependencies resolve.
- Query suites reference valid queries.
- The resulting SARIF includes the intended custom rules.

### 8.5 Pack separation

The following separation is mandatory:

| Pack | Required library family |
|—|—|
| JavaScript | JavaScript CodeQL libraries |
| Python | Python CodeQL libraries |
| Actions | Actions CodeQL libraries |

Shared documentation must not be included as an executable query pack.

—

## 09. Regression Testing

All custom query packs must maintain reproducible regression tests.

### 9.1 Test commands

```bash
codeql test run \
  .github/codeql/queries/customs/javascript

codeql test run \
  .github/codeql/queries/customs/python

codeql test run \
  .github/codeql/queries/customs/actions
```

### 9.2 Positive test cases

Positive fixtures must demonstrate that the intended vulnerable condition is detected.

### 9.3 Negative test cases

Negative fixtures must demonstrate that safe implementations do not generate inappropriate findings.

### 9.4 Required validation

The regression process must evaluate:

- Expected findings.
- Unexpected findings.
- Missing findings.
- Source and sink identification.
- Sanitizer behavior.
- Query metadata.
- Query execution failures.
- Performance regressions.

### 9.5 Test enforcement

Mandatory regression-test failures must block the query-pack validation stage.

Do not mark a query pack as validated when its required tests have not run.

—

## 10. SARIF Generation

CodeQL analysis must generate supported SARIF output.

Example JavaScript analysis:

```bash
codeql database analyze <JAVASCRIPT_DATABASE_PATH> \
  .github/codeql/queries/customs/javascript \
  —format=sarif-latest \
  —output=javascript-results.sarif
```

Example Python analysis:

```bash
codeql database analyze <PYTHON_DATABASE_PATH> \
  .github/codeql/queries/customs/python \
  —format=sarif-latest \
  —output=python-results.sarif
```

Example Actions analysis:

```bash
codeql database analyze <ACTIONS_DATABASE_PATH> \
  .github/codeql/queries/customs/actions \
  —format=sarif-latest \
  —output=actions-results.sarif
```

Replace placeholders with actual database paths.

### 10.1 SARIF requirements

SARIF output must:

- Identify the query rule.
- Preserve the query identifier.
- Include relevant source locations.
- Include severity metadata where supported.
- Include useful remediation information.
- Avoid sensitive credential values.
- Be associated with the correct source revision.
- Be retained according to repository policy.

### 10.2 SARIF integrity

Do not modify SARIF results in ways that misrepresent:

- Finding severity.
- Rule identity.
- Source location.
- Result count.
- Detection status.

Any result transformation must preserve traceability and document its purpose.

—

## 11. GitHub Code Scanning Integration

Where GitHub Code Scanning is enabled and available for the repository, upload SARIF results through the supported CodeQL Action integration.

The workflow must:

- Associate results with the correct repository.
- Associate results with the correct commit.
- Preserve language and analysis category information.
- Use supported SARIF upload mechanisms.
- Avoid uploading unrelated or incorrectly associated reports.
- Handle upload failures explicitly.

### 11.1 Upload permissions

The workflow must have the required `security-events: write` permission.

Repository and organization settings must permit the intended Code Scanning integration.

### 11.2 Upload failure handling

A SARIF upload failure must be recorded.

Do not report successful security-result publication when the upload operation failed.

Retain the generated SARIF artifact where policy and repository configuration permit.

—

## 12. Security Gate Policy

The central CodeQL workflow must apply documented security gates.

| Condition | Required outcome |
|—|—|
| Invalid query-pack manifest | Fail validation |
| Dependency installation failure | Fail validation |
| Query compilation failure | Fail validation |
| Mandatory regression-test failure | Fail validation |
| Missing required analysis database | Fail analysis |
| Missing required SARIF output | Fail analysis |
| SARIF upload failure | Report publication failure |
| Confirmed Critical finding | Block release |
| Confirmed High finding | Block release unless formally waived |
| Medium finding | Require remediation tracking |
| Low finding | Review and document |
| Informational finding | Monitor |

### 12.1 Finding confidence

Security gates must distinguish:

- Confirmed vulnerabilities.
- Potential vulnerabilities.
- Heuristic observations.
- False positives.
- Accepted risks.

Do not treat every unreviewed query result as a confirmed exploitable vulnerability.

### 12.2 Risk exceptions

A security exception must include:

- Finding identifier.
- Technical justification.
- Business justification.
- Risk owner.
- Approval authority.
- Compensating controls.
- Expiration or review date.

An exception does not mean that the vulnerability has been fixed.

### 12.3 Branch protection

Repository branch protection and required status checks must be configured separately.

A workflow failure does not automatically establish that repository branch protection is enforcing the failure.

Verify the actual branch protection configuration.

—

## 13. Artifact and Evidence Retention

Preserve relevant CI/CD evidence for each security-analysis execution.

Recommended evidence includes:

```text
.github/reports/production-build/evidence/security/BUILD-ID/
├── security-summary.json
├── static-analysis-summary.json
├── dependency-audit.json
├── secret-scan-summary.json
└── sarif/
    ├── javascript-results.sarif
    ├── python-results.sarif
    └── actions-results.sarif
```

The SARIF subdirectory above is a recommended evidence organization. Create and configure it explicitly before relying on it.

### 13.1 Required evidence metadata

Record:

- Build or scan identifier.
- Repository identity.
- Source commit.
- Branch or pull request reference.
- CodeQL CLI version.
- CodeQL Action version, if applicable.
- Language identifiers.
- Query-pack names.
- Query-pack versions.
- Dependency versions.
- Execution timestamps.
- Compilation results.
- Regression-test results.
- Analysis results.
- SARIF artifact references.
- Upload status.
- Security-gate decision.

### 13.2 Sensitive information

Never store:

- Raw credentials.
- Private keys.
- Authentication tokens.
- Unredacted secrets.
- Sensitive production data.

Evidence access must follow the repository’s security and retention policies.

—

## 14. Failure Handling

The workflow must report failures clearly and preserve useful diagnostics.

### 14.1 Required failure categories

- Toolchain initialization failure.
- Dependency installation failure.
- Invalid pack manifest.
- Query compilation failure.
- Regression-test failure.
- Database creation failure.
- Query execution failure.
- SARIF generation failure.
- SARIF upload failure.
- Security-gate failure.
- Evidence publication failure.

### 14.2 Failure requirements

For each failure:

1. Identify the failed stage.
2. Preserve the relevant command output.
3. Record the execution status.
4. Avoid publishing incomplete results as successful.
5. Preserve generated artifacts where possible.
6. Prevent release approval when mandatory checks fail.
7. Document remediation.

### 14.3 Independent execution

Independent language validation may continue when another language fails, provided that:

- Each language’s result is recorded separately.
- The final workflow status reflects mandatory failures.
- No failed stage is silently converted to success.
- Required release gates remain enforced.

—

## 15. Security and Supply-Chain Requirements

The CodeQL workflow must follow repository supply-chain security standards.

Mandatory practices include:

- Use reviewed workflow actions.
- Pin third-party actions to verified full commit SHAs where required.
- Apply least-privilege permissions.
- Avoid unnecessary workflow secrets.
- Restrict privileged execution.
- Review CodeQL dependency changes.
- Preserve source and dependency traceability.
- Protect security artifacts.
- Avoid untrusted shell interpolation.
- Avoid unsafe use of pull request metadata.
- Review workflow changes before merging.

### 15.1 Workflow expression safety

Do not interpolate untrusted GitHub context values directly into shell scripts.

Prefer environment-variable transfer and appropriate validation.

### 15.2 Third-party actions

Review action ownership, repository identity, release history and permissions.

An action version tag alone does not establish immutable supply-chain integrity.

—

## 16. Performance and Reliability

Monitor CodeQL workflow performance.

Relevant measurements include:

- Database creation duration.
- Dependency installation duration.
- Query compilation duration.
- Regression-test duration.
- Analysis duration.
- SARIF upload duration.
- Total workflow duration.
- Resource consumption.
- Failure frequency.

### 16.1 Optimization requirements

Optimization must not compromise security coverage.

Acceptable improvements may include:

- Independent language jobs.
- Controlled dependency caching.
- Reuse of valid build artifacts.
- Appropriate query-suite selection.
- Removal of redundant query execution.

Do not reuse incompatible databases or stale query results.

—

## 17. Validation Checklist

Before approving the CodeQL CI/CD integration, verify the following.

### Workflow configuration

- [ ] Workflow triggers are documented.
- [ ] Permissions follow least privilege.
- [ ] Untrusted pull request execution is safely handled.
- [ ] CodeQL toolchain versions are controlled.
- [ ] Supported languages are configured correctly.
- [ ] Actions uses the Actions language.

### Query-pack integration

- [ ] JavaScript pack manifest is valid.
- [ ] Python pack manifest is valid.
- [ ] Actions pack manifest is valid.
- [ ] Dependencies resolve successfully.
- [ ] Lock files are generated and reviewed.
- [ ] Custom query packs are explicitly included.
- [ ] Queries compile successfully.

### Testing

- [ ] JavaScript regression tests pass.
- [ ] Python regression tests pass.
- [ ] Actions regression tests pass.
- [ ] Positive fixtures are validated.
- [ ] Negative fixtures are validated.

### Analysis and reporting

- [ ] Required language databases are available.
- [ ] Analysis completes successfully.
- [ ] SARIF reports are generated.
- [ ] Rule identifiers are preserved.
- [ ] Results are associated with the correct revision.
- [ ] SARIF uploads are successful where configured.

### Governance

- [ ] Security gates are enforced.
- [ ] Exceptions are documented.
- [ ] Evidence is retained.
- [ ] Sensitive information is excluded.
- [ ] Failure handling is verified.
- [ ] Branch protection is independently verified.

A checked item must be supported by actual implementation or execution evidence.

—

## 18. Release Acceptance Criteria

The CodeQL CI/CD integration may be marked validated only when:

1. Required workflow configuration is present.
2. All mandatory query packs pass manifest validation.
3. Dependencies resolve successfully.
4. Required queries compile successfully.
5. Mandatory regression tests pass.
6. Required language analysis completes.
7. SARIF generation succeeds.
8. Required SARIF publication succeeds.
9. Security-gate behavior is verified.
10. Evidence is retained.
11. Outstanding critical and high findings are addressed or formally waived.
12. An authorized reviewer approves the integration.

A documented workflow is not equivalent to a validated workflow.

A successful workflow run does not constitute proof that every vulnerability has been detected.

—

## 19. Maintenance and Change Control

Changes to the CodeQL CI/CD integration must be reviewed when modifying:

- Workflow triggers.
- Workflow permissions.
- CodeQL Action versions.
- CodeQL CLI versions.
- Language configuration.
- Query-pack references.
- Dependency versions.
- Regression-test commands.
- SARIF generation.
- SARIF upload.
- Security gates.
- Evidence retention.
- Branch protection requirements.

Every material change must be assessed for:

- Security impact.
- Compatibility.
- Reproducibility.
- Regression risk.
- Evidence requirements.

—

## 20. References

Use official documentation as the technical authority for CodeQL implementation and workflow configuration.

- GitHub CodeQL documentation: https://docs.github.com/en/code-security/code-scanning
- CodeQL CLI documentation: https://docs.github.com/en/code-security/codeql-cli
- CodeQL language support: https://codeql.github.com/docs/codeql-overview/supported-languages-and-frameworks/
- CodeQL query packs: https://docs.github.com/en/code-security/codeql-cli/using-the-advanced-functionality-of-the-codeql-cli/creating-and-working-with-codeql-packs
- GitHub Actions workflow syntax: https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax

Verify current command options and supported action inputs against the installed toolchain before implementation.

—

## 21. Governance

**Owner:** MedOrbits Global Security Engineering  
**Policy:** MO-CODEQL-CICD-001  
**Version:** 1.0.0  
**Classification:** Application Security  
**Status:** Maintained

This document defines the expected CI/CD integration standard for MedOrbits custom CodeQL analysis.

Implementation, compilation, regression testing, SARIF publication and security-gate enforcement must be independently verified.

—

**MEDORBITS GLOBAL SECURITY ENGINEERING**

*Automate security analysis. Validate every result. Enforce measurable release standards.*
