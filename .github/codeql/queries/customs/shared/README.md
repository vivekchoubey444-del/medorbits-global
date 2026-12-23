# MedOrbits Global — Shared CodeQL Security Standards

**Directory:** `.github/codeql/queries/customs/shared/`  
**Version:** 3.0.0  
**Policy:** MO-CODEQL-SHARED-001  
**Classification:** Application Security  
**Owner:** MedOrbits Global Security Engineering  
**Status:** Maintained  
**Project version:** 3.2.3

—

## 01. Purpose

The shared directory establishes centralized security-analysis standards for all MedOrbits custom CodeQL query packs.

It defines common requirements for:

- Vulnerability classification.
- Security severity and precision.
- Query metadata and identifiers.
- Source-to-sink data-flow analysis.
- Security remediation recommendations.
- Regression testing.
- Dependency management.
- CI/CD integration.
- Security finding governance.
- Query validation and release traceability.

The objective is consistent, reproducible, technically defensible and maintainable static security analysis across the MedOrbits software ecosystem.

These standards govern query development and review. They do not, by themselves, establish that a query is implemented, compiled, tested or effective.

—

## 02. Supported Query Packs

| Query pack | CodeQL language | Responsibility |
|—|—|—|
| `javascript` | JavaScript / TypeScript | Application and web security |
| `python` | Python | Backend and application security |
| `actions` | GitHub Actions (`actions`) | Workflow and automation security |

Each query pack must maintain its own:

- `qlpack.yml`.
- Dependency declarations.
- Generated dependency lock file, where applicable.
- Language-specific query implementation.
- Query metadata.
- Test fixtures and expected results.
- Documentation.
- Compilation and test evidence.

### 2.1 Language separation

Shared standards must not introduce incompatible language dependencies.

Use the appropriate CodeQL library for each language:

- JavaScript / TypeScript queries use the JavaScript CodeQL libraries.
- Python queries use the Python CodeQL libraries.
- GitHub Actions workflow queries use the Actions CodeQL libraries.

GitHub Actions workflow YAML analysis is distinct from JavaScript or TypeScript analysis of custom action implementation code.

Actions workflow queries must use the Actions language model and library, including the appropriate `actions` imports and workflow abstractions.

JavaScript or TypeScript code implementing a custom GitHub Action must be analyzed using a separate JavaScript / TypeScript CodeQL database and query pack.

Do not place JavaScript AST queries in an Actions-language query pack.

—

## 03. Shared Security Categories

All custom queries must use an appropriate security classification.

### 3.1 Application vulnerabilities

- SQL injection.
- Command injection.
- Cross-site scripting (XSS).
- Server-side request forgery (SSRF).
- Path traversal.
- Unsafe deserialization.
- Prototype pollution.
- Dynamic code execution.
- Open redirects.
- Regular expression denial of service (ReDoS).
- Authentication weaknesses.
- Authorization bypass.
- Insecure file handling.
- Sensitive information exposure.
- Security misconfiguration.

### 3.2 Credential and infrastructure security

- Hardcoded credentials.
- API key exposure.
- Private key exposure.
- Insecure environment configuration.
- Unsafe dependency references.
- Insecure CI/CD configuration.
- Excessive workflow permissions.
- Unsafe deployment operations.
- Untrusted workflow input handling.
- Insecure workflow expression interpolation.
- Unpinned third-party workflow actions.
- Unsafe pull-request workflow configurations.

### 3.3 Classification requirements

A query must identify the actual security condition it detects.

A query that detects a potentially unsafe configuration must not automatically describe that configuration as a confirmed exploitable vulnerability.

Document the conditions required for exploitation and any relevant limitations.

—

## 04. Severity Classification

Use the following organizational severity framework.

| Organizational severity | Meaning | Recommended action |
|—|—|—|
| Critical | Direct, high-impact exploitation with substantial consequences | Block release |
| High | Significant security exposure | Block release unless explicitly waived |
| Medium | Exploitable under specific conditions | Require remediation tracking |
| Low | Limited security impact | Review and document |
| Informational | Security observation without confirmed vulnerability | Monitor |

### 4.1 CodeQL metadata requirements

Use metadata values supported by the installed CodeQL CLI and the query language.

Example problem-query metadata:

```ql
/**
 * @name Example security query
 * @description Detects an unsafe operation under documented conditions.
 * @kind problem
 * @problem.severity error
 * @security-severity 9.0
 * @precision high
 * @id medorbits/javascript-example
 */
```

### 4.2 Metadata rules

- `@kind` must match the query’s actual result model.
- `@problem.severity` must use a supported CodeQL value.
- `@security-severity` must be a defensible security impact score where applicable.
- `@precision` must reflect observed detection reliability.
- `@id` must be unique and stable.
- Query descriptions must explain the detected condition.
- Recommendations must be actionable and technically accurate.

Organizational severity labels must not be confused with CodeQL’s supported `@problem.severity` values.

Do not assign a security score automatically from the organizational severity label.

Do not use problem-query metadata indiscriminately for queries that are designed as path queries. Query kind, result structure and metadata must be compatible.

—

## 05. Query Development Standards

Every custom query must:

1. Have a unique and stable query ID.
2. Include a meaningful name.
3. Include an accurate vulnerability description.
4. Declare the correct query kind.
5. Specify supported severity metadata.
6. Declare appropriate precision.
7. Use supported CodeQL libraries and APIs.
8. Prefer source-to-sink data-flow analysis for injection vulnerabilities.
9. Avoid relying exclusively on regular expressions or source-text matching.
10. Document false-positive conditions.
11. Include positive and negative test cases.
12. Provide actionable remediation guidance.
13. Compile against the declared query-pack dependencies.
14. Maintain regression coverage.
15. Avoid duplicating equivalent standard CodeQL queries.
16. Document known limitations.
17. Preserve stable query identifiers across non-breaking releases.
18. Include a reviewable change history.

### 5.1 Query design principles

- Prefer semantic analysis over textual pattern matching.
- Use language-specific libraries.
- Model sources, sinks and sanitizers explicitly.
- Keep predicates small and reusable.
- Avoid unnecessarily expensive global predicates.
- Avoid unsupported or undocumented library APIs.
- Avoid broad matching that produces excessive false positives.
- Never classify a potential match as a confirmed vulnerability without sufficient evidence.
- Preserve meaningful source and sink locations in query results.
- Provide remediation guidance appropriate to the affected execution context.

### 5.2 Query implementation review

Review each query for:

- Correct language imports.
- Correct AST or workflow abstractions.
- Correct source and sink models.
- Correct data-flow configuration.
- Appropriate sanitization handling.
- Valid query metadata.
- Stable query identity.
- Compilation compatibility.
- Test coverage.
- Execution performance.

A query must not be approved solely because its source code appears plausible.

—

## 06. Data-Flow Standards

Where applicable, security queries should use source-to-sink analysis.

### 6.1 Sources

Potentially untrusted sources include:

- HTTP request parameters.
- Request bodies.
- HTTP headers.
- Uploaded files.
- Environment variables.
- Command-line arguments.
- External API responses.
- Database content originating from untrusted users.
- Message queues.
- Webhook payloads.
- User-controlled workflow inputs.
- Untrusted pull-request metadata.
- External workflow dispatch inputs.

### 6.2 Sinks

Potentially dangerous sinks include:

- Database query execution.
- Shell command execution.
- Dynamic code execution.
- Filesystem operations.
- HTML rendering.
- HTTP redirects.
- Deserialization operations.
- Template rendering.
- Process creation.
- Network requests.
- Workflow expression evaluation.
- Deployment and release operations.

### 6.3 Sanitizers

Recognize only contextually appropriate sanitization.

Examples include:

- Parameterized database queries.
- Context-aware HTML encoding.
- Strict allowlist validation.
- Safe filesystem path resolution.
- Approved command argument APIs.
- Framework-provided output encoding.
- Correctly scoped workflow input validation.

Do not assume that generic string replacement, escaping or validation automatically makes data safe for every execution context.

### 6.4 Trust-boundary requirements

Do not classify all dynamic values as attacker-controlled without supporting data-flow evidence.

Document assumptions about:

- Input origin.
- Trust boundaries.
- Validation.
- Sanitization.
- Data transformations.
- Execution context.
- Attacker capabilities.
- Relevant framework behavior.

### 6.5 Language-specific modeling

JavaScript, Python and Actions queries must use their respective language models.

Do not attempt to reuse language-specific AST predicates across query packs merely because the security category is similar.

Shared documentation may define common security concepts, but executable data-flow models must remain compatible with their respective CodeQL libraries.

—

## 07. Secrets Management

The following rules are mandatory:

- Never commit real API keys.
- Never commit passwords or private keys.
- Use environment variables and managed secret stores.
- Prefer GitHub encrypted secrets for workflow credentials.
- Rotate confirmed exposed credentials.
- Keep test fixtures synthetic.
- Never print credential values in CI logs.
- Avoid embedding secrets in SARIF messages.
- Avoid passing sensitive values through process arguments.
- Apply least-privilege access to secret stores.
- Restrict access to security evidence containing sensitive metadata.
- Never place production credentials in regression fixtures.

### 7.1 Credential exposure response

When a credential is confirmed exposed:

1. Revoke or rotate the credential.
2. Identify affected systems and repositories.
3. Review available access and audit logs.
4. Remove exposed material where appropriate.
5. Investigate potential unauthorized use.
6. Document the incident.
7. Add regression coverage to prevent recurrence.
8. Verify that dependent systems use the replacement credential.
9. Record the remediation and approval evidence.

Deleting a credential from the current file does not invalidate an already exposed credential.

Credential rotation and incident response must be completed independently of query suppression or code cleanup.

—

## 08. CodeQL Pack Architecture

Recommended directory structure:

```text
customs/
├── README.md
│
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
│   ├── README.md
│   ├── suites/
│   ├── queries/
│   └── tests/
│
└── shared/
    ├── README.md
    ├── standards/
    ├── documentation/
    └── test-guidelines/
```

### 8.1 Pack independence

Each executable query pack must have:

- A valid pack manifest.
- A supported language extractor.
- Compatible CodeQL library dependencies.
- Its own query and test organization.
- A reproducible dependency-resolution process.

### 8.2 Shared directory restrictions

The shared directory is a documentation and governance location.

It must not be treated as an executable CodeQL query pack unless a separate, properly configured library or query pack is deliberately introduced.

If reusable CodeQL libraries are introduced, maintain them in a properly configured library pack with explicit dependencies and compatibility requirements.

Do not place executable queries in a documentation-only directory and assume CodeQL will discover or execute them automatically.

—

## 09. CI/CD Integration

The central CodeQL workflow should perform the following operations:

1. Check out the repository.
2. Configure the required CodeQL CLI and supported runtimes.
3. Initialize appropriate CodeQL language databases.
4. Install custom query-pack dependencies.
5. Validate query-pack manifests.
6. Compile custom queries.
7. Execute regression tests.
8. Run configured query suites.
9. Generate SARIF reports.
10. Upload supported SARIF reports to GitHub Code Scanning.
11. Evaluate security findings.
12. Apply the repository’s documented security-gate policy.
13. Preserve security artifacts and execution results.

### 9.1 Language-specific initialization

The workflow must distinguish between the following CodeQL languages:

- `javascript`
- `python`
- `actions`

For GitHub Actions workflow analysis, use the Actions language configuration and its supported build mode.

The Actions workflow language does not require JavaScript build mode. Use the supported Actions configuration, including `build-mode: none` where the selected workflow configuration requires it.

### 9.2 Query-pack execution

The central workflow must explicitly reference the custom query packs it is expected to execute.

Merely storing a query pack in the repository does not guarantee that CodeQL runs it.

Use supported CodeQL initialization and query-pack configuration for the installed GitHub CodeQL Action version.

Verify that custom query packs are included in the actual analysis configuration.

### 9.3 CI enforcement requirements

- Fail on invalid query-pack configuration.
- Fail on query compilation errors.
- Fail on mandatory regression-test failures.
- Preserve SARIF artifacts.
- Report actionable security findings.
- Avoid treating unverified heuristic matches as confirmed vulnerabilities.
- Record suppressed findings and approved exceptions.
- Maintain reproducible dependency resolution.
- Record the CodeQL CLI and library versions.
- Preserve the source revision associated with every scan.

—

## 10. Validation Commands

Run commands from the repository root.

The commands below assume that the CodeQL CLI is installed and available through `PATH`.

### 10.1 Install query dependencies

```bash
codeql pack install \
  .github/codeql/queries/customs/javascript

codeql pack install \
  .github/codeql/queries/customs/python

codeql pack install \
  .github/codeql/queries/customs/actions
```

Dependency installation must use the dependencies declared in each pack manifest.

Commit generated lock files when required by the repository’s dependency-management policy.

### 10.2 Validate query packs

```bash
codeql pack check \
  .github/codeql/queries/customs/javascript

codeql pack check \
  .github/codeql/queries/customs/python

codeql pack check \
  .github/codeql/queries/customs/actions
```

### 10.3 Compile custom query packs

Use pack compilation for complete query-pack validation:

```bash
codeql pack compile \
  .github/codeql/queries/customs/javascript

codeql pack compile \
  .github/codeql/queries/customs/python

codeql pack compile \
  .github/codeql/queries/customs/actions
```

Compilation must be performed with the dependencies resolved for the relevant pack.

### 10.4 Execute regression tests

```bash
codeql test run \
  .github/codeql/queries/customs/javascript

codeql test run \
  .github/codeql/queries/customs/python

codeql test run \
  .github/codeql/queries/customs/actions
```

Test execution must use compatible CodeQL test fixtures and language libraries.

### 10.5 Analyze JavaScript database

```bash
codeql database analyze <JAVASCRIPT_DATABASE_PATH> \
  .github/codeql/queries/customs/javascript \
  —format=sarif-latest \
  —output=javascript-results.sarif
```

### 10.6 Analyze Python database

```bash
codeql database analyze <PYTHON_DATABASE_PATH> \
  .github/codeql/queries/customs/python \
  —format=sarif-latest \
  —output=python-results.sarif
```

### 10.7 Analyze GitHub Actions database

```bash
codeql database analyze <ACTIONS_DATABASE_PATH> \
  .github/codeql/queries/customs/actions \
  —format=sarif-latest \
  —output=actions-results.sarif
```

Replace each database placeholder with the actual database path created for the corresponding CodeQL language.

### 10.8 Database language compatibility

Do not analyze a database with a query pack built for another language.

The database language, query-pack language and CodeQL library dependencies must be compatible.

### 10.9 CLI option formatting

Use standard ASCII hyphens in all command-line options.

Correct:

```text
—format=sarif-latest
—output=results.sarif
```

Incorrect:

```text
—format=sarif-latest
—output=results.sarif
```

—

## 11. Testing and Quality Assurance

Every custom query must have reproducible test coverage.

### 11.1 Positive tests

Demonstrate that the query detects the intended vulnerability.

Positive fixtures must represent the relevant security condition and provide enough context to validate the detection.

### 11.2 Negative tests

Demonstrate that safe implementations do not generate inappropriate findings.

Negative fixtures should cover:

- Safe API usage.
- Correct sanitization.
- Parameterized queries.
- Validated input.
- Proper workflow configuration.
- Correct permission restrictions.
- Safe command construction.

### 11.3 Regression tests

Protect existing detection behavior against accidental changes.

Every material change to query logic must be evaluated against the existing test suite.

### 11.4 Required test review

- Detection correctness.
- Source identification.
- Sink identification.
- Sanitizer recognition.
- False-positive rate.
- False-negative scenarios.
- Query execution performance.
- Metadata validity.
- SARIF result quality.
- Stability across supported dependency versions.

### 11.5 Evidence requirements

Record:

- Query pack identity.
- CodeQL CLI version.
- Dependency versions.
- Source commit.
- Test command.
- Execution result.
- Test fixture inventory.
- Failed test details.
- Review status.

A successful compilation does not establish detection accuracy.

A successful test run does not establish complete vulnerability coverage.

—

## 12. Finding Management and Suppression

Security findings must remain traceable throughout their lifecycle.

Recommended finding states:

- New.
- Confirmed.
- In remediation.
- Remediated.
- Accepted risk.
- False positive.
- Closed.

### 12.1 Finding requirements

Each managed finding should retain:

- Stable query ID.
- Affected repository and revision.
- Affected file and location.
- Security classification.
- Severity.
- Detection evidence.
- Triage decision.
- Remediation owner.
- Remediation status.
- Review history.

### 12.2 Suppression requirements

Suppressions must:

- Be explicit.
- Include a documented justification.
- Be restricted to the affected finding.
- Be reviewed by an authorized maintainer.
- Include an expiration or review date.
- Preserve auditability.
- Avoid concealing unrelated findings.

Never suppress a confirmed vulnerability simply to improve scan results.

### 12.3 Risk acceptance

Accepted risk must include:

- A documented business and technical justification.
- An accountable owner.
- A risk assessment.
- An approval record.
- A review or expiration date.
- Compensating controls where applicable.

Risk acceptance does not mean that the vulnerability has been remediated.

—

## 13. Dependency Management

All custom query packs must:

- Declare their CodeQL library dependencies.
- Resolve dependencies using supported CodeQL tooling.
- Maintain generated lock files where applicable.
- Review dependency changes.
- Validate compatibility before upgrades.
- Avoid unnecessary wildcard dependency updates in controlled production environments.
- Keep the CodeQL CLI and query libraries compatible.
- Record dependency versions used for validated builds.

### 13.1 Dependency upgrades

After dependency upgrades:

1. Review the release notes.
2. Verify supported language and library versions.
3. Resolve dependencies.
4. Validate pack manifests.
5. Compile all affected queries.
6. Run all relevant regression tests.
7. Review changes in query results.
8. Record the upgrade evidence.
9. Approve the dependency change.

Do not invent dependency version constraints.

Select compatible versions based on the installed CodeQL CLI and supported CodeQL pack releases.

### 13.2 Lock-file integrity

Lock files must be generated and maintained using supported CodeQL tooling.

Do not manually fabricate resolved dependency entries.

Review lock-file changes as part of the query-pack dependency update.

—

## 14. Maintenance Policy

The security engineering team must:

1. Review CodeQL library updates.
2. Review new vulnerability patterns.
3. Maintain positive and negative test fixtures.
4. Investigate false positives and false negatives.
5. Monitor query execution performance.
6. Review query-pack dependencies.
7. Update security documentation.
8. Validate compatibility.
9. Review security exceptions.
10. Maintain a traceable release history.
11. Review changes to standard CodeQL queries.
12. Remove redundant custom detections where appropriate.
13. Verify query behavior after framework changes.
14. Preserve security-analysis evidence.

—

## 15. Current Query Inventory

| Language | Query directory | Planned count |
|—|—|—:|
| JavaScript / TypeScript | `javascript/queries/` | 9 |
| Python | `python/queries/` | 2 |
| GitHub Actions | `actions/queries/` | 6 |
| Shared | Standards and documentation | 0 |

**Implementation status:** Inventory defined.

The planned counts are inventory targets, not claims of successful compilation, completed implementation or validated detection.

Individual query compilation, regression testing and security validation remain mandatory.

Inventory changes must be reflected in the relevant query-pack documentation and release records.

—

## 16. Versioning Policy

Follow semantic versioning for custom query packs and maintain an independently versioned shared policy document.

| Change | Version impact |
|—|—|
| Documentation correction | Patch |
| Detection enhancement | Minor |
| New query | Minor |
| Breaking query interface change | Major |
| Breaking dependency compatibility | Major |

### 16.1 Release documentation

Every query-pack release must document:

- Added or removed queries.
- Detection improvements.
- Severity modifications.
- Dependency changes.
- Regression-test results.
- Compatibility requirements.
- Known limitations.
- Security review outcome.

### 16.2 Version independence

The shared standards document and individual query packs have independent version lifecycles.

A shared policy version change does not automatically imply that every query pack has been released or updated.

—

## 17. Security Governance

**Owner:** MedOrbits Global Security Engineering  
**Policy:** MO-CODEQL-SHARED-001  
**Version:** 3.0.0  
**Classification:** Application Security  
**Status:** Maintained

### 17.1 Governing principles

1. Security findings must be reproducible.
2. Query logic must be technically defensible.
3. Detection must respect actual trust boundaries.
4. Remediation must be actionable.
5. Dependencies must be controlled.
6. Security exceptions must be auditable.
7. Regression testing must protect detection quality.
8. Confirmed vulnerabilities must not be concealed.
9. Language-specific analysis must use compatible CodeQL libraries.
10. Security claims must be supported by execution evidence.

### 17.2 Review responsibilities

Security reviewers must verify:

- Query correctness.
- Metadata validity.
- Language compatibility.
- Dependency integrity.
- Test coverage.
- Finding quality.
- Remediation guidance.
- CI/CD integration.
- Evidence completeness.

### 17.3 Release gate

A custom query pack must not be marked validated until its required compilation and regression tests have completed successfully.

A security-analysis release must not be described as complete solely because its documentation, manifests or directory structure exist.

—

## 18. Compliance and Evidence

For every validated query-pack release, preserve relevant evidence:

- Source commit and revision.
- Query-pack manifest.
- Dependency lock file.
- CodeQL CLI version.
- Pack validation output.
- Compilation output.
- Regression-test results.
- SARIF output.
- Security review record.
- Approved exceptions.
- Release metadata.

Evidence must not contain:

- Raw credentials.
- Private keys.
- Authentication tokens.
- Sensitive production data.
- Unredacted secret values.

Store evidence in the repository’s designated security evidence location, subject to the applicable access and retention policies.

—

## 19. Policy Change Control

Changes to this document require:

1. A documented change proposal.
2. Technical review.
3. Compatibility assessment.
4. Security impact assessment.
5. Approval by an authorized maintainer.
6. Version update.
7. Change-history entry.

Changes affecting executable query behavior must also trigger the relevant query-pack compilation and regression-test requirements.

—

## 20. Final Standard

The shared directory provides governance and engineering standards for MedOrbits custom CodeQL query packs.

It does not replace:

- Language-specific query implementation.
- CodeQL dependency management.
- Query compilation.
- Regression testing.
- Database creation.
- SARIF generation.
- Security review.
- Release approval.

All three supported language families must be evaluated independently and integrated through a controlled central security-analysis workflow.

—

**MEDORBITS GLOBAL SECURITY ENGINEERING**

*Detect early. Validate thoroughly. Remediate systematically. Maintain security continuously.*
