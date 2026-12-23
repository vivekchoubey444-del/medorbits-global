# MedOrbits Global — CodeQL Data-Flow Analysis Standard

**File:** `.github/codeql/queries/customs/shared/documentation/data-flow-analysis.md`  
**Version:** 1.0.0  
**Policy:** MO-CODEQL-DATAFLOW-001  
**Classification:** Application Security  
**Owner:** MedOrbits Global Security Engineering  
**Project version:** 3.2.3  
**Status:** Maintained

—

## 01. Purpose

This document establishes the shared data-flow analysis standard for MedOrbits custom CodeQL security query packs.

It defines how potentially untrusted data must be traced through application and workflow code to identify unsafe operations and security weaknesses.

The standard applies to:

- JavaScript and TypeScript.
- Python.
- GitHub Actions workflows.

The objectives are to:

1. Identify untrusted data sources.
2. Identify security-sensitive sinks.
3. Track relevant data transformations.
4. Model contextually appropriate sanitizers.
5. Respect actual trust boundaries.
6. Reduce false-positive and false-negative findings.
7. Maintain technically defensible query logic.
8. Provide actionable remediation guidance.
9. Support reproducible regression testing.

This document establishes engineering requirements. It does not establish that any particular data-flow query has been implemented, compiled or validated.

—

## 02. Fundamental Concepts

Data-flow analysis examines how information moves through a program or configuration.

Security-oriented data-flow analysis identifies whether potentially untrusted information can reach an operation where it may cause a security vulnerability.

### 2.1 Core elements

| Element | Definition |
|—|—|
| Source | An origin of potentially untrusted data |
| Sink | An operation where data may create a security risk |
| Flow step | A transformation or propagation of data |
| Sanitizer | A contextually appropriate operation that makes data safe for a specific use |
| Barrier | A condition that prevents a relevant flow from being considered unsafe |
| Trust boundary | A boundary between different levels of data trust |
| Taint | Information about potentially unsafe data provenance |
| Path | A modeled sequence connecting a source to a sink |

### 2.2 Conceptual model

```text id=“x2z8cv”
Untrusted Input
      |
      v
Source Identification
      |
      v
Data Transformation
      |
      v
Validation / Sanitization
      |
      v
Application Logic
      |
      v
Security-Sensitive Sink
      |
      v
Contextual Security Assessment
      |
      +-———————+
      |                      |
      v                      v
Safe Handling          Unsafe Flow
      |                      |
      v                      v
No Finding             Security Finding
```

This model is conceptual. Actual query implementations must use supported language-specific CodeQL abstractions.

—

## 03. Supported Analysis Languages

| Language | CodeQL identifier | Analysis target |
|—|—|—|
| JavaScript / TypeScript | `javascript` | Application source code |
| Python | `python` | Backend and application source code |
| GitHub Actions | `actions` | Workflow configuration |

### 3.1 JavaScript / TypeScript

Use JavaScript CodeQL libraries to model:

- HTTP request data.
- Runtime input.
- Database operations.
- Command execution.
- Dynamic evaluation.
- Filesystem operations.
- HTML and template output.
- Network requests.

### 3.2 Python

Use Python CodeQL libraries to model:

- Request parameters.
- Request bodies.
- Headers.
- Uploaded files.
- Environment variables.
- Database operations.
- Process execution.
- Filesystem operations.
- Deserialization.
- Template rendering.

### 3.3 GitHub Actions

Use the Actions CodeQL language and workflow abstractions to model:

- Workflow dispatch inputs.
- Event context.
- Pull request metadata.
- Branch and commit metadata.
- Workflow environment variables.
- Job-level configuration.
- Step-level configuration.
- Shell command construction.
- Workflow expression evaluation.
- Deployment-related operations.

Do not treat Actions workflow YAML as JavaScript or Python source code.

### 3.4 Custom GitHub Action implementation

JavaScript or TypeScript code inside a custom action must be analyzed separately using the JavaScript / TypeScript CodeQL language.

The Actions workflow query pack must not be used as a substitute for analyzing the custom action’s implementation code.

—

## 04. Source Identification

A source is an origin of data that may be controlled by an attacker or originate outside a trusted boundary.

Sources must be identified using actual application or workflow behavior.

### 4.1 HTTP request sources

Potential sources include:

- URL parameters.
- Query strings.
- Route parameters.
- Request bodies.
- HTTP headers.
- Cookies.
- Uploaded files.
- Multipart form fields.
- Webhook payloads.

### 4.2 Runtime sources

Potential sources include:

- Environment variables.
- Command-line arguments.
- Standard input.
- External API responses.
- Message queues.
- Database records containing user-controlled information.
- File contents.
- Inter-process communication.

### 4.3 Workflow sources

Potentially untrusted GitHub Actions values include:

- Pull request titles.
- Pull request bodies.
- Branch names.
- Commit messages.
- Issue titles and descriptions.
- Workflow dispatch inputs.
- Repository dispatch payloads.
- External event payloads.
- User-controlled workflow parameters.

### 4.4 Source classification

Not every dynamic value is automatically untrusted.

For each source, document:

- Data origin.
- Attacker control assumptions.
- Authentication requirements.
- Trust boundary.
- Validation behavior.
- Relevant framework behavior.
- Context in which the value is consumed.

### 4.5 Source modeling requirements

Queries must avoid broad source definitions that classify all strings, variables or environment values as attacker-controlled without supporting evidence.

Source definitions must reflect actual application behavior.

—

## 05. Sink Identification

A sink is a security-sensitive operation where untrusted data may cause an unintended effect.

### 5.1 Database sinks

Examples include:

- Raw SQL query execution.
- Dynamic query construction.
- Database command execution.
- Unsafe query concatenation.
- ORM operations that permit unsafe raw-query construction.

The analysis must distinguish parameterized query APIs from unsafe dynamic query construction.

### 5.2 Command execution sinks

Examples include:

- Shell execution.
- Process creation.
- Dynamic command construction.
- Unsafe argument concatenation.
- Interpreter invocation.
- Shell-enabled subprocess execution.

The analysis must distinguish shell interpretation from safe argument-array execution.

### 5.3 Dynamic code execution sinks

Examples include:

- Dynamic evaluation.
- Runtime code compilation.
- Interpreter execution.
- Unsafe execution of dynamically constructed code.

### 5.4 Filesystem sinks

Examples include:

- File reads.
- File writes.
- File deletion.
- File creation.
- Directory traversal.
- Archive extraction.
- Temporary file operations.

The analysis must consider whether user-controlled paths can escape the intended storage boundary.

### 5.5 HTML and template sinks

Examples include:

- HTML rendering.
- DOM insertion.
- Unsafe template rendering.
- Unescaped output.
- Dynamic script or markup generation.

The analysis must consider the relevant output context.

### 5.6 Network sinks

Examples include:

- HTTP requests.
- URL fetching.
- Webhook delivery.
- Internal service requests.
- Redirect destinations.
- Proxy and gateway operations.

The analysis must consider whether an attacker can influence the destination or request parameters.

### 5.7 Deserialization sinks

Examples include:

- Unsafe object deserialization.
- Dynamic object reconstruction.
- Untrusted serialized data processing.
- Unsafe parser configuration.

### 5.8 Workflow sinks

Examples include:

- Shell command execution.
- Workflow expression interpolation.
- Deployment operations.
- Release operations.
- Environment variable assignment.
- Actions configuration influenced by untrusted event data.

The exact sink model must reflect GitHub Actions workflow semantics rather than assumptions derived from ordinary programming languages.

—

## 06. Source-to-Sink Analysis

Security queries should use source-to-sink analysis where the vulnerability depends on data reaching a dangerous operation.

### 6.1 Required flow properties

A defensible flow model should identify:

1. The source.
2. The data-flow path.
3. Relevant transformations.
4. Validation or sanitization.
5. The sink.
6. The security context.
7. The conditions under which exploitation is possible.

### 6.2 Direct flow

A direct flow occurs when data reaches a sink without a meaningful transformation.

Example:

```javascript
const input = request.query.command;
exec(input);
```

This is a conceptual command-injection example.

### 6.3 Indirect flow

An indirect flow occurs when data passes through intermediate variables, function calls or transformations.

Example:

```javascript
const input = request.query.command;

function prepareCommand(value) {
  return `tool ${value}`;
}

const command = prepareCommand(input);
exec(command);
```

A query must consider relevant propagation through functions and intermediate values.

### 6.4 Interprocedural flow

Where necessary, queries should consider data propagation across function boundaries.

Avoid assuming that a variable becomes safe merely because it passes through a helper function.

Helper functions must be modeled according to their actual behavior.

### 6.5 Context-sensitive analysis

The same input may be safe in one context and unsafe in another.

For example:

- HTML text output.
- HTML attribute output.
- JavaScript string construction.
- SQL query construction.
- Shell command construction.
- Filesystem path construction.

Sanitization must be evaluated against the destination context.

—

## 07. Taint Tracking

Taint tracking identifies whether data originating from an untrusted source can influence a security-sensitive sink.

### 7.1 Taint propagation

A taint model must account for relevant transformations, including:

- Variable assignments.
- String concatenation.
- Template construction.
- Function arguments.
- Function return values.
- Object properties.
- Collection elements.
- Framework-specific wrappers.
- Relevant interprocedural propagation.

### 7.2 Taint configuration

Use the supported data-flow and taint-tracking APIs for the corresponding CodeQL language.

Do not copy an API implementation from one language pack into another without verifying compatibility.

### 7.3 Flow modeling

For JavaScript and Python, use the supported language-specific data-flow abstractions.

For Actions, use the Actions workflow model and supported workflow abstractions.

### 7.4 Flow precision

Queries should avoid treating every possible relationship as a valid taint path.

Where appropriate, constrain:

- Source types.
- Sink types.
- Relevant call relationships.
- Data transformations.
- Execution contexts.
- Framework behavior.

### 7.5 Performance

Avoid unnecessarily expensive global predicates.

Use focused flow models and appropriate library abstractions.

Review query execution performance when expanding source or sink definitions.

—

## 08. Sanitization and Validation

A sanitizer is an operation that makes data safe for a specific security-sensitive context.

Sanitization is context-dependent.

### 8.1 SQL injection

Preferred protection:

- Parameterized database queries.
- Prepared statements.
- Safe ORM query parameters.

Generic string escaping must not automatically be treated as sufficient protection.

### 8.2 Command injection

Preferred protection:

- Avoid shell interpretation where possible.
- Use process APIs with separate argument arrays.
- Validate inputs against strict allowlists.
- Avoid constructing shell commands from untrusted values.

A safe argument-array API does not automatically make every executable or argument safe. The complete execution context must still be reviewed.

### 8.3 Cross-site scripting

Preferred protection:

- Context-aware output encoding.
- Framework-provided safe rendering.
- Safe DOM APIs.
- Strict handling of trusted HTML.

HTML text encoding must not automatically be treated as safe for JavaScript, CSS or URL contexts.

### 8.4 Path traversal

Preferred protection:

- Canonical path resolution.
- Strict storage-root enforcement.
- Path containment checks.
- Filename allowlists.
- Safe file-handling APIs.

A simple string-prefix check must not automatically be treated as a reliable path containment control.

### 8.5 SSRF

Preferred protection:

- Destination allowlists.
- URL scheme restrictions.
- Host validation.
- DNS and resolved-address validation where appropriate.
- Restrictions on internal and metadata network ranges.
- Redirect validation.

A URL parser alone does not establish that a destination is safe.

### 8.6 Workflow input handling

Preferred protection:

- Pass untrusted values through environment variables when appropriate.
- Validate values before use.
- Avoid direct shell interpolation.
- Use safe argument handling.
- Avoid constructing executable commands from event data.

Environment-variable transfer reduces certain interpolation risks but does not automatically make subsequent shell use safe.

—

## 09. Barriers and Sanitizer Modeling

A barrier is a condition that prevents an unsafe flow from being reported.

A barrier must only be applied when its security behavior is technically justified.

### 9.1 Barrier requirements

Before recognizing a barrier, verify:

- Its implementation.
- Its input assumptions.
- Its output behavior.
- Its execution context.
- Its validation guarantees.
- Its bypass conditions.

### 9.2 Invalid assumptions

Do not automatically recognize the following as universal sanitizers:

- Generic string replacement.
- Simple regular-expression checks.
- Unverified input validation.
- URL parsing without destination restrictions.
- HTML escaping applied to a non-HTML context.
- Environment-variable assignment.
- Logging or serialization.
- Function calls with security-related names.

### 9.3 Custom sanitizer models

Custom sanitizer models must include:

- Function identity.
- Accepted input.
- Output guarantees.
- Supported contexts.
- Known limitations.
- Regression fixtures.

### 9.4 Barrier regression testing

Every meaningful sanitizer-model change must include:

- Positive unsafe-flow tests.
- Negative safe-flow tests.
- Bypass tests.
- Context-specific tests.

—

## 10. Trust-Boundary Requirements

Trust boundaries identify where data crosses between systems or security domains.

Examples include:

- Browser to backend.
- Public API to internal service.
- User upload to server filesystem.
- External service to application.
- Webhook provider to workflow.
- Pull request contributor to privileged CI/CD workflow.
- Application to database.
- Application to payment provider.

### 10.1 Boundary documentation

For each relevant boundary, document:

- Origin.
- Destination.
- Authentication.
- Authorization.
- Validation.
- Integrity controls.
- Confidentiality requirements.
- Relevant security assumptions.

### 10.2 Authentication is not sanitization

Authentication does not automatically make input trustworthy.

Authenticated users may still submit malicious data.

### 10.3 Authorization is not input validation

Authorization determines whether an actor may perform an operation.

It does not automatically make the actor’s supplied data safe.

### 10.4 Trusted internal data

Internal data must not automatically be considered safe.

Data originally supplied by users may remain stored in databases, queues, files or logs.

Trust must be based on provenance and handling, not storage location alone.

—

## 11. JavaScript and TypeScript Implementation Requirements

JavaScript and TypeScript queries must use supported JavaScript CodeQL libraries.

### 11.1 Relevant analysis areas

- HTTP request sources.
- Request body and header handling.
- Database query execution.
- Command execution.
- Dynamic code evaluation.
- Filesystem access.
- HTML and DOM output.
- Network requests.
- Deserialization.
- Template rendering.

### 11.2 Framework modeling

Where necessary, account for supported framework abstractions.

Do not assume that every framework exposes request data or security-sensitive sinks through identical APIs.

### 11.3 Data-flow requirements

Queries must use supported JavaScript data-flow APIs and library abstractions.

Custom source and sink definitions must be documented.

Do not assume that a method name alone establishes that a function is a dangerous sink.

—

## 12. Python Implementation Requirements

Python queries must use supported Python CodeQL libraries.

### 12.1 Relevant analysis areas

- Web request parameters.
- Request bodies.
- Headers.
- File uploads.
- Environment variables.
- Database access.
- Process execution.
- Filesystem operations.
- Deserialization.
- Template rendering.
- Network access.

### 12.2 Framework modeling

Where relevant, account for framework-specific behavior.

Examples include:

- Request and response objects.
- Database abstraction layers.
- Template engines.
- Process execution APIs.
- File-handling libraries.

### 12.3 Data-flow requirements

Queries must use supported Python data-flow APIs and library abstractions.

Do not reuse JavaScript data-flow predicates in Python query implementations.

—

## 13. GitHub Actions Implementation Requirements

Actions queries must analyze workflow configuration using the Actions CodeQL language.

### 13.1 Relevant workflow sources

Potential sources include:

- `github.event` data.
- Pull request metadata.
- Issue metadata.
- Branch names.
- Commit messages.
- Dispatch inputs.
- Repository dispatch payloads.
- Workflow-level environment values.

### 13.2 Relevant workflow sinks

Potential sinks include:

- Shell command execution.
- Expression interpolation.
- Deployment steps.
- Release steps.
- Environment configuration.
- Workflow permissions.
- Actions configuration.

### 13.3 Workflow expression security

Review expressions that place untrusted event values into executable shell contexts.

The query must model the relevant workflow context and actual interpolation behavior.

### 13.4 Workflow permissions

Permission analysis is a workflow configuration assessment.

It is not ordinary source-to-sink taint tracking.

Queries must evaluate the actual workflow permission model and distinguish:

- Workflow-level permissions.
- Job-level permissions.
- Effective permissions.
- Explicitly restricted permissions.
- Unspecified or inherited behavior.

### 13.5 Actions language requirement

Use Actions-specific libraries and workflow abstractions.

Do not implement Actions YAML queries by importing JavaScript AST libraries.

—

## 14. False-Positive and False-Negative Management

Data-flow queries must be reviewed for detection quality.

### 14.1 False positives

Potential causes include:

- Incorrect source identification.
- Overly broad sink definitions.
- Missing sanitizer models.
- Incorrect framework assumptions.
- Context-insensitive analysis.
- Incorrect trust-boundary assumptions.

### 14.2 False negatives

Potential causes include:

- Missing source models.
- Missing sink models.
- Unmodeled helper functions.
- Incomplete interprocedural flow.
- Incorrect sanitizer recognition.
- Unsupported framework abstractions.
- Incomplete workflow context modeling.

### 14.3 Review requirements

For every material detection issue:

1. Reproduce the finding.
2. Identify the incorrect model assumption.
3. Determine whether the source, sink or barrier is incomplete.
4. Update the query.
5. Add a regression fixture.
6. Run the relevant test suite.
7. Document the change.

Do not suppress a finding merely because its flow is difficult to understand.

—

## 15. Query Metadata and Result Quality

Every security query must provide appropriate metadata.

Relevant metadata includes:

- Query name.
- Description.
- Query kind.
- Problem severity.
- Security severity, where applicable.
- Precision.
- Stable query identifier.

### 15.1 Result location

Results should identify meaningful source and sink locations where supported by the query kind.

### 15.2 Path presentation

Path queries should provide useful flow information to help reviewers understand how data reaches the sink.

### 15.3 Remediation guidance

Recommendations must identify the relevant security control.

Avoid generic advice that does not explain how to correct the unsafe flow.

—

## 16. Regression Testing

Every data-flow query must have reproducible test coverage.

### 16.1 Positive tests

Demonstrate that an unsafe source-to-sink flow is detected.

### 16.2 Negative tests

Demonstrate that safe implementations are not incorrectly reported.

### 16.3 Sanitizer tests

Verify that contextually appropriate sanitization is recognized.

### 16.4 Bypass tests

Verify that unsafe data cannot bypass the intended sanitizer model through relevant transformations.

### 16.5 Required test command

```bash
codeql test run \
  .github/codeql/queries/customs/javascript

codeql test run \
  .github/codeql/queries/customs/python

codeql test run \
  .github/codeql/queries/customs/actions
```

### 16.6 Regression requirements

Record:

- Query ID.
- Test fixture.
- Expected finding.
- Actual finding.
- Source and sink behavior.
- Sanitizer behavior.
- Execution status.
- Review outcome.

A successful compilation does not establish detection accuracy.

—

## 17. Compilation and Validation

Run commands from the repository root.

### 17.1 Validate pack manifests

```bash
codeql pack check \
  .github/codeql/queries/customs/javascript

codeql pack check \
  .github/codeql/queries/customs/python

codeql pack check \
  .github/codeql/queries/customs/actions
```

### 17.2 Compile query packs

```bash
codeql pack compile \
  .github/codeql/queries/customs/javascript

codeql pack compile \
  .github/codeql/queries/customs/python

codeql pack compile \
  .github/codeql/queries/customs/actions
```

### 17.3 Run regression tests

```bash
codeql test run \
  .github/codeql/queries/customs/javascript

codeql test run \
  .github/codeql/queries/customs/python

codeql test run \
  .github/codeql/queries/customs/actions
```

Each command must be executed with compatible CodeQL tooling and resolved dependencies.

Do not report a validation result without actual execution evidence.

—

## 18. Performance Requirements

Data-flow queries must be designed to avoid unnecessary analysis overhead.

Review:

- Number of sources.
- Number of sinks.
- Global flow scope.
- Interprocedural analysis requirements.
- Recursive relationships.
- Framework modeling complexity.
- Query execution time.
- Memory consumption.

### 18.1 Optimization principles

- Prefer focused source definitions.
- Prefer focused sink definitions.
- Avoid redundant predicates.
- Avoid unnecessarily broad global flow.
- Reuse supported standard library abstractions.
- Avoid duplicate analysis where standard CodeQL queries already provide equivalent coverage.

Optimization must not remove meaningful security coverage.

—

## 19. Evidence Requirements

Each validated query must have traceable evidence.

Recommended evidence includes:

- Query identifier.
- Query-pack name and version.
- Source revision.
- CodeQL CLI version.
- Dependency versions.
- Query compilation result.
- Positive test results.
- Negative test results.
- Sanitizer test results.
- Performance observations.
- SARIF output.
- Review decision.

Evidence must not contain:

- Raw credentials.
- Private keys.
- Authentication tokens.
- Production secrets.
- Sensitive production user data.

Store evidence in the repository’s designated security evidence location.

—

## 20. Release Acceptance Criteria

A data-flow query may be approved only when:

1. Its language and library dependencies are compatible.
2. Its source definitions are documented.
3. Its sink definitions are documented.
4. Its trust-boundary assumptions are documented.
5. Its sanitizer models are justified.
6. Its query metadata is valid.
7. It compiles successfully.
8. Positive regression tests pass.
9. Negative regression tests pass.
10. Known limitations are documented.
11. Remediation guidance is actionable.
12. An authorized reviewer approves the query.

A query must not be described as production-validated solely because its source code exists.

—

## 21. Maintenance and Change Control

Review data-flow models when:

- Application frameworks change.
- New input sources are introduced.
- New execution sinks are introduced.
- Database libraries change.
- Process execution APIs change.
- Template engines change.
- File-handling logic changes.
- Workflow configuration changes.
- CodeQL libraries are upgraded.
- Query-pack dependencies change.

Changes to source, sink or sanitizer models must trigger relevant regression testing.

—

## 22. References

Use official documentation as the technical authority.

- CodeQL documentation: https://codeql.github.com/docs/
- CodeQL data-flow analysis: https://codeql.github.com/docs/writing-codeql-queries/about-data-flow-analysis/
- CodeQL query help: https://codeql.github.com/docs/writing-codeql-queries/
- JavaScript and TypeScript analysis: https://codeql.github.com/docs/codeql-language-guides/codeql-for-javascript/
- Python analysis: https://codeql.github.com/docs/codeql-language-guides/codeql-for-python/
- GitHub Actions analysis: https://codeql.github.com/docs/codeql-language-guides/codeql-for-github-actions/

Verify API names and library behavior against the installed CodeQL libraries before implementing language-specific models.

—

## 23. Governance

**Owner:** MedOrbits Global Security Engineering  
**Policy:** MO-CODEQL-DATAFLOW-001  
**Version:** 1.0.0  
**Classification:** Application Security  
**Status:** Maintained

All custom data-flow queries must follow this standard.

Security conclusions must be supported by defensible source, sink and trust-boundary modeling.

Sanitization must be evaluated in context.

Detection claims must be supported by reproducible tests and execution evidence.

—

**MEDORBITS GLOBAL SECURITY ENGINEERING**

*Trace the data. Respect the boundary. Validate the sink. Prevent exploitation.*
