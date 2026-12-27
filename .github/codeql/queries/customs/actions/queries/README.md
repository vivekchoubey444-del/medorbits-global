MedOrbits Global | Custom Actions Security Queries

Version: 3.1.0
Project Version: 3.2.3
Language: GitHub Actions Workflows
Engine: GitHub CodeQL
Pack: medorbits/custom-actions-security
Classification: Internal Security
Owner: MedOrbits Global Security Engineering
Status: MAINTAINED
Verification: NOT_VERIFIED
Policy: MO-CODEQL-ACTIONS-001
Encoding: UTF-8
Line Endings: LF

⸻

01. Purpose

The MedOrbits Custom Actions Security Query Pack provides centralized static security analysis for GitHub Actions workflow YAML files and action metadata.

Its objective is to identify potentially insecure workflow configurations, untrusted expression handling, shell injection, credential exposure, dependency-integrity weaknesses, excessive GitHub token permissions, and unsafe pull-request execution.

The pack complements GitHub-maintained CodeQL security queries and repository-level security controls.

1.1 Analysis architecture

GitHub Actions is a separately supported CodeQL analysis language.

CodeQL provides a dedicated Actions extractor and library for analyzing:

* GitHub Actions workflow YAML files.
* GitHub Actions action metadata YAML files.
* Workflow triggers and events.
* Jobs, steps, and execution relationships.
* Permissions and security contexts.
* Expressions and environment variables.
* Action references and dependencies.
* Workflow-level and job-level data flow.

The Actions query pack must use:

codeql/actions-all

The standard Actions library entry point is:

import actions

JavaScript and TypeScript implementations of custom actions must be analyzed separately through:

codeql/javascript-all

Do not mix JavaScript-specific AST classes, process APIs, or JavaScript data-flow configurations into the Actions workflow query pack.

1.2 Security coverage

The intended security coverage includes:

1. Excessive workflow permissions.
2. Untrusted GitHub Actions expression interpolation.
3. Unsafe shell command interpolation.
4. Hardcoded credentials and authentication material.
5. Unpinned third-party GitHub Actions.
6. Insecure pull-request workflow configurations.
7. Privileged execution involving untrusted fork-controlled content.
8. Inadequate deployment and repository permissions.
9. Unsafe workflow trigger configurations.
10. Insecure action reference handling.
11. Potentially unsafe use of secrets and workflow contexts.
12. Unsafe artifact and cache trust boundaries.

⸻

02. Directory Structure

2.1 Expected structure

.github/
└── codeql/
    ├── codeql-config.yml
    ├── queries/
    │   └── customs/
    │       ├── actions/
    │       │   ├── qlpack.yml
    │       │   ├── codeql-pack.lock.yml
    │       │   ├── README.md
    │       │   ├── queries/
    │       │   │   ├── workflow-permissions.ql
    │       │   │   ├── expression-injection.ql
    │       │   │   ├── unsafe-shell-interpolation.ql
    │       │   │   ├── hardcoded-credentials.ql
    │       │   │   ├── unpinned-actions.ql
    │       │   │   └── insecure-pull-request-workflow.ql
    │       │   └── tests/
    │       │       ├── workflow-permissions/
    │       │       ├── expression-injection/
    │       │       ├── unsafe-shell-interpolation/
    │       │       ├── hardcoded-credentials/
    │       │       ├── unpinned-actions/
    │       │       └── insecure-pull-request-workflow/
    │       │
    │       ├── javascript/
    │       │   ├── qlpack.yml
    │       │   └── queries/
    │       │       ├── expression-injection.ql
    │       │       ├── hardcoded-credentials.ql
    │       │       └── unsafe-shell-interpolation.ql
    │       │
    │       └── python/
    │           ├── qlpack.yml
    │           └── queries/
    │
    └── policies/
        └── security-severity.yml

This represents the intended architecture, not a verified inventory of existing repository files.

2.2 Pack identity

The Actions security pack must declare:

name: medorbits/custom-actions-security

The identity must remain unique and consistent with the central CodeQL configuration.

2.3 Dependency requirements

The pack must declare:

dependencies:
  codeql/actions-all: “*”

The wildcard is a dependency-resolution request, not a permanent version pin. The generated lockfile must record the resolved dependency versions.

Never manually fabricate dependency lockfile contents.

2.4 Language ownership

Component	Responsibility
customs/actions/	Workflow YAML and action metadata
customs/javascript/	JavaScript and TypeScript action implementations
customs/python/	Python application and automation code

Existing JavaScript-based queries must be moved or reimplemented in the appropriate JavaScript pack.

A filename or directory name alone does not establish that a query analyzes the correct language.

⸻

03. Query Inventory

3.1 Actions workflow query inventory

Query	Security objective	Severity
workflow-permissions.ql	Excessive token permissions	Warning
expression-injection.ql	Untrusted expression interpolation	Error
unsafe-shell-interpolation.ql	Potential shell injection	Error
hardcoded-credentials.ql	Credential exposure	Error
unpinned-actions.ql	Mutable external dependencies	Warning
insecure-pull-request-workflow.ql	Unsafe privileged PR execution	Error

Every query must have a valid implementation, unique identifier, accurate metadata, and corresponding regression tests before being considered operational.

3.2 Workflow Permissions

Query: workflow-permissions.ql

Security objective: Identify excessive GitHub Actions token permissions at workflow and job levels.

Detection targets:

* permissions: write-all.
* Wildcard write permissions.
* Repository contents write access.
* Pull-request and issue write access.
* Deployment and package write access.
* Security-events permissions.
* OIDC token permissions.
* Excessive inherited permissions.
* Missing explicit least-privilege declarations.

Recommended configuration:

permissions: {}
jobs:
  validate:
    permissions:
      contents: read

Requirements:

* Analyze workflow-level permissions.
* Analyze job-level permission overrides.
* Account for effective permission inheritance.
* Distinguish read permissions from write permissions.
* Evaluate the security implications of id-token: write.
* Avoid automatically classifying every write permission as vulnerable.

A missing explicit permission declaration must be evaluated against the applicable GitHub default-permission policy rather than automatically treated as a vulnerability.

3.3 Expression Injection

Query: expression-injection.ql

Security objective: Detect potentially unsafe interpolation of untrusted GitHub expressions into workflow scripts.

Detection targets:

* github.event.
* github.head_ref.
* github.event_path.
* github.event.issue.title.
* github.event.issue.body.
* github.event.pull_request.title.
* github.event.pull_request.body.
* inputs.*.
* needs.*.outputs.*.
* Other externally controlled workflow context values.

Unsafe example:

steps:
  - name: Process pull request
    run: |
      echo “${{ github.event.pull_request.title }}”

Recommended mitigation:

steps:
  - name: Process pull request
    env:
      PR_TITLE: ${{ github.event.pull_request.title }}
    run: |
      printf ‘%s\n’ “$PR_TITLE”

Requirements:

* Identify untrusted expression sources.
* Identify shell-script sinks.
* Analyze expression interpolation boundaries.
* Model environment-variable indirection where possible.
* Distinguish expression injection from ordinary variable usage.
* Avoid reporting safe expression usage as automatically vulnerable.

Environment-variable separation reduces expression-to-shell-code injection risk. It does not eliminate all shell injection risks.

3.4 Unsafe Shell Interpolation

Query: unsafe-shell-interpolation.ql

Security objective: Detect untrusted data reaching shell command execution in workflow steps.

Detection targets:

* Pull-request metadata.
* Issue descriptions and titles.
* Comment bodies.
* Review content.
* Commit messages.
* Branch names.
* Workflow dispatch inputs.
* Reusable workflow outputs.
* Untrusted environment values.

Requirements:

* Model workflow expression sources.
* Model run script sinks.
* Analyze variable propagation.
* Identify unsafe command construction.
* Consider shell-specific quoting and expansion.
* Evaluate data-flow sanitization.
* Include positive and negative test cases.

Recommended mitigation:

* Separate untrusted values from shell command source.
* Prefer environment variables for expression transfer.
* Use properly quoted shell expansions.
* Avoid constructing commands from untrusted values.
* Validate inputs against their expected formats.
* Prefer safe argument handling where applicable.

Quoting alone does not make arbitrary shell command construction safe.

3.5 Hardcoded Credentials

Query: hardcoded-credentials.ql

Security objective: Detect potential credential exposure in workflow YAML and action metadata.

Detection targets:

* GitHub access tokens.
* AWS access key identifiers.
* Cloud-provider credentials.
* Stripe API credentials.
* Database connection credentials.
* Private-key material.
* Hardcoded passwords.
* Authentication tokens embedded in workflow configuration.

Recommended mitigation:

steps:
  - name: Authenticate
    env:
      API_TOKEN: ${{ secrets.API_TOKEN }}
    run: ./scripts/authenticate.sh

Requirements:

* Detect credential-like literal values.
* Distinguish placeholders and documentation examples.
* Avoid exposing detected credential contents in SARIF messages.
* Report the relevant source location.
* Avoid logging sensitive values.
* Include regression tests for known credential patterns.

A secret reference does not guarantee that the invoked application handles the secret safely.

Use a dedicated repository secret scanner alongside CodeQL.

JavaScript-specific credential detection belongs in the JavaScript query pack.

3.6 Unpinned Actions

Query: unpinned-actions.ql

Security objective: Identify third-party GitHub Actions references that are not pinned to immutable references.

Detection targets:

* Mutable release tags.
* Branch-based references.
* Floating version references.
* Short commit SHA references.
* Unversioned external actions.
* Potentially mutable container image references.

Recommended mitigation:

steps:
  - name: Checkout repository
    uses: actions/checkout@FULL_40_CHARACTER_VERIFIED_COMMIT_SHA

Replace the placeholder with a verified upstream commit SHA.

Requirements:

* Identify external action references.
* Distinguish local action references.
* Validate full commit SHA format.
* Review Docker image references separately.
* Consider approved internal action policies.
* Avoid treating every local action as an unpinned external dependency.

A syntactically valid SHA does not establish upstream authenticity.

Use an independent update process to verify and maintain pinned references.

3.7 Insecure Pull Request Workflows

Query: insecure-pull-request-workflow.ql

Security objective: Identify dangerous combinations of privileged workflow execution and untrusted pull-request-controlled content.

Detection targets:

* pull_request_target.
* Checkout of pull-request-controlled code.
* Excessive write permissions.
* Direct interpolation of untrusted metadata.
* Execution of fork-controlled scripts.
* Exposure of repository secrets to untrusted execution.
* Unsafe artifact and cache sharing.
* Privileged downstream jobs consuming untrusted outputs.

Requirements:

* Identify the workflow trigger.
* Identify checkout actions and references.
* Analyze the relationship between trigger and checkout.
* Identify execution of untrusted content.
* Evaluate available permissions and secrets.
* Consider cross-job trust boundaries.
* Avoid classifying the trigger alone as a confirmed vulnerability.

Recommended mitigation:

* Never execute untrusted fork-controlled code in a privileged workflow.
* Avoid exposing repository secrets to untrusted pull requests.
* Separate trusted automation from untrusted build execution.
* Apply least-privilege permissions.
* Review checkout references.
* Validate artifacts before passing them into privileged jobs.

A pull_request_target trigger is not automatically vulnerable. The risk depends on the workflow’s execution behavior, trust boundaries, permissions, and secret exposure.

⸻

04. Query Development Requirements

Every production query must include:

1. Valid CodeQL metadata.
2. A unique query identifier.
3. Appropriate security severity.
4. Appropriate precision classification.
5. A clear vulnerability description.
6. Actionable remediation guidance.
7. Positive regression tests.
8. Negative regression tests.
9. Compatibility with the pinned CodeQL library.
10. Documented detection limitations.
11. Correct source and sink modeling where applicable.
12. Valid result locations and SARIF compatibility.

4.1 Query implementation policy

* Import the appropriate Actions CodeQL library.
* Use workflow-aware AST and semantic models.
* Prefer structured analysis over raw YAML string matching.
* Use supported expression and data-flow abstractions.
* Avoid unsupported or invented API predicates.
* Minimize false positives without suppressing genuine findings.
* Model workflow-level and job-level relationships.
* Preserve query identifiers after production release.
* Document accepted limitations.
* Keep query ownership and maintenance responsibility clear.

4.2 Standard Actions library

Use:

import actions

The Actions library provides structured abstractions for workflow and action metadata analysis.

Additional supported modules include:

import codeql.actions.Ast
import codeql.actions.Cfg
import codeql.actions.DataFlow
import codeql.actions.TaintTracking

Use additional modules only when required by the query implementation.

Verify predicate and class names against the resolved library version.

4.3 JavaScript separation

JavaScript implementation queries must use the JavaScript security pack.

Examples:

* Dynamic eval() execution.
* JavaScript hardcoded credentials.
* Node.js command execution.
* Unsafe JavaScript deserialization.
* Filesystem path traversal.
* Insecure HTTP request handling.

Do not claim that an Actions workflow query detects JavaScript runtime vulnerabilities unless the query explicitly analyzes that code through a supported analysis model.

⸻

05. Validation and Execution

All commands must use standard ASCII command-line options.

Run commands from the repository root unless otherwise specified.

5.1 Verify CodeQL installation

codeql version
codeql resolve languages

Confirm that the installed environment supports:

* actions
* javascript-typescript
* python

5.2 Install dependencies

codeql pack install \
  .github/codeql/queries/customs/actions

5.3 Validate pack metadata

codeql pack check \
  .github/codeql/queries/customs/actions

5.4 Compile individual queries

for query in .github/codeql/queries/customs/actions/queries/*.ql
do
  echo “Compiling: $query”
  codeql query compile “$query” || exit 1
done

Compilation must succeed before the pack is approved for CI enforcement.

5.5 Create the Actions database

Create the output parent directory:

mkdir -p /tmp/medorbits-codeql

Create a new database:

codeql database create \
  /tmp/medorbits-codeql/actions-db \
  —language=actions \
  —source-root=.

The destination database must not already exist unless an explicit overwrite option is used.

5.6 Analyze the database

codeql database analyze \
  /tmp/medorbits-codeql/actions-db \
  .github/codeql/queries/customs/actions/queries/ \
  —format=sarif-latest \
  —output=/tmp/medorbits-codeql/actions-security.sarif

5.7 Validate SARIF output

test -s /tmp/medorbits-codeql/actions-security.sarif

Validate the SARIF structure using the repository’s approved SARIF validator.

A non-empty SARIF file does not necessarily indicate that findings were detected.

Inspect:

* SARIF version.
* Tool and rule metadata.
* Result locations.
* Severity information.
* Finding counts.
* Analysis errors.
* Suppression information.

5.8 Validate repository changes

git diff —check
git status —short

5.9 Database and artifact management

* Store temporary CodeQL databases outside the repository.
* Do not commit CodeQL databases.
* Do not commit temporary BQRS outputs.
* Do not commit generated SARIF unless explicitly required.
* Retain approved CI artifacts according to repository policy.
* Remove temporary databases after analysis when no longer required.

⸻

06. Testing Requirements

Maintain positive and negative regression fixtures for every production query.

6.1 Test organization

tests/
├── workflow-permissions/
│   ├── test.yml
│   ├── test.qlref
│   └── test.expected
├── expression-injection/
│   ├── test.yml
│   ├── test.qlref
│   └── test.expected
├── unsafe-shell-interpolation/
│   ├── test.yml
│   ├── test.qlref
│   └── test.expected
├── hardcoded-credentials/
│   ├── test.yml
│   ├── test.qlref
│   └── test.expected
├── unpinned-actions/
│   ├── test.yml
│   ├── test.qlref
│   └── test.expected
└── insecure-pull-request-workflow/
    ├── test.yml
    ├── test.qlref
    └── test.expected

The exact fixture organization must follow the CodeQL query testing framework.

6.2 Positive fixtures

Test configurations containing:

* Untrusted expressions interpolated into shell commands.
* Hardcoded credential-like values.
* Mutable external action references.
* Privileged pull-request checkout combinations.
* Excessive write permissions.
* Unsafe workflow token configurations.
* Untrusted artifacts crossing trust boundaries.

6.3 Negative fixtures

Test configurations containing:

* Properly isolated environment variables.
* Approved GitHub Secrets references.
* Verified full-length commit SHA references.
* Immutable container image digests.
* Explicit least-privilege permissions.
* Safe pull-request workflow isolation.
* Trusted workflow execution without unnecessary privileges.
* Correctly separated shell arguments.

6.4 Execute tests

codeql test run \
  .github/codeql/queries/customs/actions/tests/

6.5 Regression policy

For every query modification:

1. Compile the query.
2. Execute positive fixtures.
3. Execute negative fixtures.
4. Review unexpected findings.
5. Compare against the previously approved results.
6. Document material detection changes.
7. Update expected test output only after review.

Never use real production credentials in test fixtures.

Successful compilation is not proof of detection accuracy.

⸻

07. Security Architecture

The custom Actions query pack operates as one component of the MedOrbits layered security architecture.

                 MEDORBITS GLOBAL
                 GITHUB REPOSITORY
                         |
                         v
              Workflow Configuration
                         |
                         v
                 CodeQL Actions
                    Extractor
                         |
                         v
              Actions Security Database
                         |
                         v
                Custom Actions Pack
                         |
          +—————+—————+
          |              |              |
          v              v              v
      Expression     Permission     Dependency
      Analysis       Analysis       Analysis
          |              |              |
          +—————+—————+
                         |
                         v
                Security Query Results
                         |
                         v
                   SARIF Output
                         |
                         v
                Baseline Comparison
                         |
                         v
                 Security Review
                         |
                         v
                 CI Enforcement

7.1 Security responsibilities

Security layer	Responsibility
CodeQL Actions	Workflow YAML and action metadata analysis
CodeQL JavaScript	JavaScript and TypeScript implementation analysis
CodeQL Python	Python application and automation analysis
YAML validation	Syntax and configuration validation
Secret scanner	Repository-wide credential detection
Dependency review	Third-party dependency integrity
CI enforcement	Policy compliance and release decisions
Security review	Finding verification and remediation

7.2 Separation of responsibilities

The Actions pack must not become a replacement for:

* JavaScript static analysis.
* Python static analysis.
* Repository secret scanning.
* Dependency vulnerability scanning.
* Runtime application security testing.
* Manual security review.

All layers must operate under their respective ownership and validation requirements.

⸻

08. CI/CD Integration

The Actions security pack is intended for integration into the MedOrbits Global CodeQL pipeline.

8.1 Recommended pipeline stages

1. Repository checkout.
2. CodeQL CLI initialization.
3. Dependency installation.
4. Pack manifest validation.
5. Lockfile verification.
6. Query compilation.
7. Actions database creation.
8. Security query execution.
9. SARIF generation.
10. SARIF validation.
11. Finding and baseline comparison.
12. Security policy enforcement.
13. Artifact retention and reporting.

The presence of these stages in this documentation does not automatically configure CI enforcement.

8.2 GitHub Actions CodeQL integration

The CodeQL workflow must explicitly include the Actions language.

Example language configuration:

strategy:
  fail-fast: false
  matrix:
    include:
      - language: actions
        build-mode: none
      - language: javascript-typescript
        build-mode: none
      - language: python
        build-mode: none

Only include languages actually present in the repository.

The CodeQL initialization step must reference the approved central configuration or otherwise explicitly select the intended custom query pack.

The Actions query pack must be selected for Actions analysis, not assumed to execute merely because it exists in the repository.

8.3 CI execution requirements

* Use supported CodeQL CLI and GitHub Actions versions.
* Use scoped workflow permissions.
* Preserve analysis logs.
* Retain SARIF output according to repository policy.
* Avoid exposing credentials in logs.
* Fail when mandatory analysis cannot complete.
* Distinguish analysis failure from zero findings.
* Preserve failure evidence.
* Prevent untrusted pull-request code from modifying privileged security workflows.

8.4 Failure policy

Condition	Required response
Query compilation failure	Fail validation
Pack metadata failure	Fail validation
Dependency resolution failure	Fail validation
Required test failure	Fail validation
Database extraction failure	Fail analysis
SARIF validation failure	Fail analysis
Confirmed critical security finding	Apply approved enforcement policy
New warning	Review and record
Zero findings	Accept only after successful analysis

Never treat a failed or incomplete analysis as a clean security result.

⸻

09. Security Policy

The following requirements are mandatory:

1. Prefer GitHub-maintained security queries where appropriate.
2. Do not suppress confirmed vulnerabilities to improve scan results.
3. Never include real credentials in query tests.
4. Rotate credentials when exposure is confirmed.
5. Pin third-party GitHub Actions to verified commit SHAs.
6. Apply least-privilege token permissions.
7. Isolate untrusted pull-request execution.
8. Review findings before updating security baselines.
9. Maintain positive and negative regression fixtures.
10. Validate query compatibility before production deployment.
11. Record accepted-risk exceptions with approval and expiry.
12. Preserve historical security decisions.
13. Do not interpret failed analysis as a clean scan.
14. Do not automatically accept newly discovered findings into the baseline.
15. Avoid exposing sensitive source values in SARIF output.
16. Review workflow-level and job-level permissions independently.
17. Protect privileged workflow execution from untrusted modifications.

9.1 Severity alignment

The query suite must align with:

.github/codeql/policies/security-severity.yml

Baseline management must align with:

.github/codeql/baselines/baseline.json

These files must be independently validated before being treated as active policy enforcement mechanisms.

9.2 Exception management

Every accepted-risk exception must document:

* Exception identifier.
* Affected workflow.
* Affected query.
* Finding identifier.
* Business justification.
* Risk assessment.
* Approving authority.
* Approval date.
* Expiration date.
* Compensating controls.
* Review history.

Exceptions must not permanently suppress future unrelated findings.

⸻

10. Known Limitations

The Actions query pack uses the dedicated GitHub Actions CodeQL library.

The library models workflow YAML and action metadata using structured abstractions.

However, analysis coverage depends on the actual query implementation, resolved library version, and available data-flow models.

Important considerations:

* Workflow-level and job-level permissions are distinct.
* Trigger configuration must be analyzed at the workflow level.
* run commands and uses references require different analysis.
* Cross-job and cross-step security relationships require explicit modeling.
* Dynamic expressions may require source and sink modeling.
* Credential-pattern detection cannot establish credential validity.
* SHA syntax validation cannot establish upstream authenticity.
* A safe workflow configuration does not automatically make an invoked JavaScript action safe.
* JavaScript action implementation vulnerabilities require JavaScript CodeQL analysis.
* External dependencies and runtime behavior may require additional testing.
* Artifacts and caches may introduce trust-boundary issues.
* Reusable workflows can introduce inherited security assumptions.
* Workflow permissions may be affected by repository and organization defaults.

Do not claim complete security coverage solely because all custom queries compile.

10.1 Verification terminology

Use these statuses consistently:

Status	Meaning
PLANNED	Defined but not implemented
IMPLEMENTED	Source implementation exists
COMPILE_PASSED	Query compilation succeeded
TEST_PASSED	Required regression tests succeeded
VERIFIED	All required verification gates passed
NOT_VERIFIED	Verification incomplete
FAILED	A mandatory validation failed
DEPRECATED	No longer approved for use

The documentation’s MAINTAINED status describes ownership and maintenance, not successful query execution.

⸻

11. Maintenance and Versioning

Follow semantic versioning for the custom query pack.

Change	Version impact
Documentation correction	Patch
Detection enhancement	Minor
New security query	Minor
Query identifier change	Major
Breaking pack API change	Major
Breaking dependency compatibility change	Major

Every release must include:

* Query compilation results.
* Regression test results.
* Compatibility information.
* Detection changes.
* Known limitations.
* Security review approval.
* Updated dependency lockfile where required.
* Baseline impact assessment.
* Release notes.

11.1 Version history

Version	Description
1.0.0	Initial custom Actions security query documentation
2.0.0	Expanded security coverage and query inventory
3.0.0	Corrected Actions language architecture and expanded testing and CI/CD governance
3.1.0	Introduced implementation status governance, JavaScript/Actions separation, verification gates, improved CLI validation, regression requirements, and CI failure policy

⸻

12. Ownership

Organization: MedOrbits Global
Owner: MedOrbits Global Security Engineering
Classification: Internal Security
Component: Custom Actions Security Query Pack
Pack: medorbits/custom-actions-security
Version: 3.1.0
Project Version: 3.2.3
Policy: MO-CODEQL-ACTIONS-001
Review Frequency: Quarterly
Maintenance Status: MAINTAINED
Verification Status: NOT_VERIFIED

All changes must follow the repository’s security governance and release policies.

12.1 Change approval

Changes to the following components require security review:

* Query definitions.
* Query metadata.
* Dependency versions.
* Security severity classifications.
* Data-flow source and sink models.
* Baseline policies.
* CI enforcement rules.
* Workflow permission requirements.

12.2 Release approval

A release must not be marked VERIFIED until all mandatory compilation, regression, compatibility, and security review requirements have passed.

⸻

13. Security Principle

Trust boundaries must be explicit. Privileges must be minimal. Untrusted workflow data must never become executable shell input.

MedOrbits Global — Secure Code. Reliable Systems.

⸻

Official Technical References

1. GitHub CodeQL library for Actions: https://codeql.github.com/docs/codeql-language-guides/codeql-library-for-actions/
2. GitHub Actions CodeQL standard library: https://codeql.github.com/codeql-standard-libraries/actions/
3. CodeQL CLI database creation: https://docs.github.com/en/code-security/reference/code-scanning/codeql/codeql-cli-manual/database-create
4. CodeQL CLI database analysis: https://docs.github.com/en/code-security/reference/code-scanning/codeql/codeql-cli-manual/database-analyze
5. CodeQL CLI documentation: https://docs.github.com/en/code-security/concepts/code-scanning/codeql/codeql-cli

END OF DOCUMENTATION