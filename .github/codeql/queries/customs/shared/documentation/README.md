# MedOrbits Global — Shared CodeQL Documentation

**Directory:** `.github/codeql/queries/customs/shared/documentation/`  
**Version:** 1.0.0  
**Policy:** MO-CODEQL-SHARED-001  
**Classification:** Application Security  
**Owner:** MedOrbits Global Security Engineering  
**Status:** Maintained  
**Project version:** 3.2.3

—

## 01. Purpose

The `documentation/` directory contains shared technical documentation for MedOrbits custom CodeQL query packs.

It provides a central location for documentation that applies across multiple CodeQL languages and query packs.

The documentation supports:

- Consistent query development.
- Security classification.
- Query metadata standards.
- Data-flow analysis guidance.
- Secure coding recommendations.
- Finding interpretation.
- Remediation guidance.
- Regression-test documentation.
- Query-pack compatibility.
- Security review and release governance.

This directory is documentation-only. It must not be treated as an executable CodeQL query pack.

—

## 02. Supported Query Packs

Shared documentation applies to the following query packs:

| Query pack | CodeQL language | Documentation scope |
|—|—|—|
| JavaScript | `javascript` | Application and web security |
| Python | `python` | Backend and application security |
| GitHub Actions | `actions` | Workflow and automation security |

Language-specific implementation details must remain in their respective query-pack directories.

### Language separation

- JavaScript and TypeScript queries must use compatible JavaScript CodeQL libraries.
- Python queries must use compatible Python CodeQL libraries.
- GitHub Actions workflow queries must use the Actions CodeQL language and libraries.
- JavaScript or TypeScript custom-action implementation code must be analyzed separately from Actions workflow YAML.

Shared documentation must not introduce incompatible executable dependencies.

—

## 03. Recommended Documentation Structure

```text
documentation/
├── README.md
├── query-development.md
├── query-metadata.md
├── data-flow-analysis.md
├── severity-classification.md
├── secure-coding-guidelines.md
├── remediation-guidelines.md
├── false-positive-management.md
├── query-review-checklist.md
├── compatibility-policy.md
├── dependency-management.md
├── sarif-reporting.md
├── ci-cd-integration.md
├── evidence-requirements.md
└── changelog.md
```

The listed files define the recommended documentation architecture.

A listed document must not be considered implemented until it exists and has been reviewed.

—

## 04. Document Responsibilities

### 4.1 `query-development.md`

Defines:

- Query design principles.
- Language-specific implementation boundaries.
- Source and sink modeling.
- Sanitizer modeling.
- Query performance.
- Standard-query duplication avoidance.
- Query review requirements.

### 4.2 `query-metadata.md`

Defines:

- Query names.
- Query descriptions.
- Query kinds.
- Problem severity.
- Security severity.
- Precision.
- Stable query identifiers.
- Metadata validation.

### 4.3 `data-flow-analysis.md`

Defines:

- Untrusted input sources.
- Dangerous execution sinks.
- Sanitization requirements.
- Trust-boundary assumptions.
- Context-sensitive data-flow analysis.
- Taint-tracking review.

### 4.4 `severity-classification.md`

Defines:

- Critical, High, Medium, Low and Informational organizational classifications.
- Security impact assessment.
- Exploitability considerations.
- Release-blocking criteria.
- Risk acceptance requirements.

### 4.5 `secure-coding-guidelines.md`

Documents secure implementation recommendations for:

- Database access.
- Command execution.
- HTML output.
- Filesystem access.
- Network requests.
- Deserialization.
- Authentication.
- Authorization.
- Secrets management.
- GitHub Actions workflows.

### 4.6 `remediation-guidelines.md`

Defines:

- Finding triage.
- Root-cause investigation.
- Remediation recommendations.
- Regression prevention.
- Verification requirements.
- Closure criteria.

### 4.7 `false-positive-management.md`

Defines:

- False-positive identification.
- Finding review.
- Evidence requirements.
- Suppression justification.
- Exception approval.
- Expiration and reassessment.

### 4.8 `query-review-checklist.md`

Provides a standard technical review checklist for new and modified queries.

### 4.9 `compatibility-policy.md`

Defines compatibility expectations for:

- CodeQL CLI versions.
- CodeQL language libraries.
- Query-pack dependencies.
- Query metadata.
- Test frameworks.
- SARIF output.

### 4.10 `dependency-management.md`

Defines:

- Dependency declarations.
- Dependency installation.
- Lock-file management.
- Upgrade review.
- Compatibility verification.
- Dependency provenance.

### 4.11 `sarif-reporting.md`

Defines:

- SARIF generation.
- Result interpretation.
- Rule identifiers.
- Severity mapping.
- Source locations.
- Artifact retention.
- Sensitive-data restrictions.

### 4.12 `ci-cd-integration.md`

Defines:

- CodeQL workflow integration.
- Language database initialization.
- Query-pack installation.
- Query compilation.
- Regression testing.
- SARIF upload.
- Security-gate enforcement.

### 4.13 `evidence-requirements.md`

Defines the minimum evidence required for query validation, security review and release approval.

### 4.14 `changelog.md`

Maintains the revision history of shared documentation.

—

## 05. Documentation Standards

Every maintained document must:

1. Use a descriptive filename.
2. Include a clear title.
3. Identify its purpose.
4. Identify applicable CodeQL languages.
5. Use technically accurate terminology.
6. Distinguish requirements from recommendations.
7. Avoid undocumented implementation assumptions.
8. Include examples where they materially improve understanding.
9. Reference supported CodeQL tooling.
10. Identify relevant limitations.
11. Avoid publishing real credentials or sensitive production information.
12. Maintain a reviewable change history.

### 5.1 Technical accuracy

Documentation must distinguish:

- CodeQL language support from programming-language support.
- Query compilation from detection accuracy.
- Query execution from security verification.
- Organizational severity from CodeQL metadata.
- Potential security weaknesses from confirmed vulnerabilities.
- Suppression from remediation.
- Documentation structure from implemented functionality.

### 5.2 Command examples

All command examples must:

- Use standard ASCII hyphens.
- Use valid CodeQL CLI syntax.
- Identify placeholder values.
- Specify the expected execution directory.
- Avoid exposing credentials.
- Avoid destructive production operations.

—

## 06. Cross-Pack Documentation Rules

Shared documentation may define common security concepts, but must not assume that every CodeQL language implements them identically.

Examples:

| Security concept | JavaScript / TypeScript | Python | GitHub Actions |
|—|—|—|—|
| Untrusted input | Application input and data-flow sources | Application input and data-flow sources | Workflow inputs and event context |
| Command execution | Runtime process APIs | Runtime process APIs | Workflow shell execution |
| Secret exposure | Source-code and runtime patterns | Source-code and runtime patterns | Workflow and action configuration |
| Permissions | Application authorization | Application authorization | Workflow and job permissions |
| Unsafe dynamic execution | Language-specific execution APIs | Language-specific execution APIs | Workflow expression and shell contexts |

A shared recommendation must not imply that the same query implementation or library API works across all three languages.

—

## 07. Security Review Requirements

Documentation changes affecting security analysis must be reviewed for:

- Technical correctness.
- Language compatibility.
- Query-pack compatibility.
- Metadata accuracy.
- Security classification.
- False-positive implications.
- Remediation accuracy.
- CI/CD compatibility.
- Evidence requirements.

Changes that affect executable query behavior must trigger the relevant query-pack compilation and regression-test process.

Documentation-only changes do not establish successful query execution.

—

## 08. Evidence and Traceability

Where applicable, documentation must identify:

- Relevant query-pack name.
- Query identifier.
- Source revision.
- CodeQL CLI compatibility.
- Dependency requirements.
- Test references.
- Security review status.
- Known limitations.

Do not include:

- Raw passwords.
- API keys.
- Authentication tokens.
- Private keys.
- Production database credentials.
- Unredacted sensitive user information.

Security evidence must be stored in the designated evidence directory under the repository’s access-control and retention policies.

—

## 09. Maintenance Policy

The security engineering team must:

1. Review documentation when query packs change.
2. Update examples when CodeQL APIs change.
3. Verify command compatibility.
4. Remove obsolete guidance.
5. Maintain cross-language consistency.
6. Review security recommendations.
7. Update compatibility requirements.
8. Preserve revision history.
9. Review documentation during query-pack releases.
10. Ensure documented functionality matches implemented functionality.

—

## 10. Validation

Run from the repository root.

### 10.1 Verify the directory and README

```bash
test -d .github/codeql/queries/customs/shared/documentation
test -s .github/codeql/queries/customs/shared/documentation/README.md
```

### 10.2 Check Markdown formatting

If `markdownlint-cli2` is installed:

```bash
npx markdownlint-cli2 \
  “.github/codeql/queries/customs/shared/documentation/**/*.md”
```

### 10.3 Verify executable query packs separately

```bash
codeql pack check \
  .github/codeql/queries/customs/javascript

codeql pack check \
  .github/codeql/queries/customs/python

codeql pack check \
  .github/codeql/queries/customs/actions
```

The shared documentation directory is not an executable CodeQL pack and must not be passed to query compilation as though it were one.

—

## 11. Governance

**Owner:** MedOrbits Global Security Engineering  
**Policy:** MO-CODEQL-SHARED-001  
**Version:** 1.0.0  
**Classification:** Application Security  
**Status:** Maintained

All documentation must support reproducible security analysis, technically defensible findings, actionable remediation and traceable governance.

Documentation must never claim that a query, security control or validation process has passed unless supported by actual implementation and execution evidence.

—

**MEDORBITS GLOBAL SECURITY ENGINEERING**

*Document consistently. Analyze accurately. Remediate systematically.*
