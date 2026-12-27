Automation Schemas

Organization: MedOrbits Global
Project: MedOrbits
Component: Markdown-to-HTML Automation
Directory: .automation/markdown-html/schemas/
Filename: README.md
Documentation Version: 2.0.0
Package Version: 1.1.0
Project Version: 3.2.3
Policy: MO-MARKDOWN-HTML-001
Classification: Internal
Status: MAINTAINED
Encoding: UTF-8
Line Endings: LF

⸻

1. Purpose

The schemas/ directory contains JSON Schema contracts used to validate configuration documents and generated automation records.

Schemas establish formal data structures, required properties, permitted values, data types, and compatibility requirements.

They provide a consistent validation boundary between the Markdown-to-HTML automation package, generated reports, and downstream consumers.

2. Directory Structure

schemas/
├── README.md
├── markdown-html.schema.json
└── conversion-report.schema.json

3. Responsibilities

The schemas directory is responsible for:

* Defining runtime configuration contracts.
* Defining conversion-report structures.
* Validating required properties and data types.
* Restricting unsupported values.
* Enforcing enumerations and permitted formats.
* Defining reusable schema components.
* Supporting structured validation errors.
* Maintaining schema identifiers and version compatibility.
* Preventing undocumented changes to established data contracts.
* Supporting automated validation in local development and CI.

4. Schema Inventory

4.1 Runtime Configuration Schema

File: markdown-html.schema.json

Purpose: Validates config/markdown-html.json.

Responsibilities:

* Validate application identity and version.
* Validate input and output directory settings.
* Validate supported Markdown extensions.
* Validate rendering configuration.
* Validate security requirements.
* Validate reporting and logging settings.
* Validate processing modes.
* Validate runtime validation policies.

Schema standard: JSON Schema Draft 2020-12.

4.2 Conversion Report Schema

File: conversion-report.schema.json

Purpose: Validates generated conversion reports.

Responsibilities:

* Validate application and execution identity.
* Validate report timestamps and environment.
* Validate overall execution status.
* Validate processing duration.
* Validate summary counts.
* Validate individual conversion records.
* Validate file hashes and output references.
* Validate error and validation details.
* Prevent unsupported report properties.

5. Schema Standards

All maintained schemas must:

1. Declare the JSON Schema Draft 2020-12 dialect.
2. Provide a stable $id.
3. Define an informative title and description.
4. Declare the expected root data type.
5. Specify required properties.
6. Define property types and permitted values.
7. Reject unsupported properties unless explicitly required.
8. Use $defs for reusable structures where appropriate.
9. Maintain consistent naming conventions.
10. Avoid embedding credentials or private information.

6. Validation Architecture

Schema validation is performed through the Python jsonschema dependency.

The validation process must:

1. Load the schema.
2. Verify that the schema itself is valid.
3. Load the target JSON document.
4. Validate the document against the schema.
5. Report the failing property path.
6. Reject invalid documents before processing.
7. Return a non-zero exit status on validation failure.

Use Draft202012Validator with FormatChecker when date-time and other formatted fields require actual format validation.

JSON Schema validation must be integrated into the package’s configuration loader and report generator.

7. Compatibility Policy

Schema modifications must be assessed for downstream compatibility.

Backward-compatible changes

Examples:

* Adding optional properties.
* Adding optional metadata.
* Adding reusable definitions without changing existing contracts.
* Improving descriptions and documentation.

These changes still require validation and tests.

Potentially breaking changes

Examples:

* Removing existing properties.
* Renaming properties.
* Changing property types.
* Tightening previously permitted values.
* Making optional properties mandatory.
* Changing status enumerations.
* Changing report structure or field meanings.

Breaking changes require:

1. Impact assessment.
2. Updated consumer compatibility review.
3. Appropriate schema version increment.
4. Migration or compatibility strategy.
5. Updated test fixtures.
6. Documented release notes.
7. Approval before adoption.

8. Security Requirements

Schemas must not permit sensitive information to enter generated reports unnecessarily.

Requirements:

* Never include passwords, tokens, or private keys.
* Do not expose private user information.
* Avoid embedding complete Markdown source contents.
* Avoid recording sensitive filesystem information.
* Restrict report paths to approved repository-relative paths.
* Validate file hashes before accepting integrity metadata.
* Reject unsupported or unexpected properties.
* Keep security-sensitive implementation logic in the shared-core package.

Schema validation does not replace filesystem authorization, path validation, HTML sanitization, or runtime security checks.

9. Testing Requirements

Every schema modification must be accompanied by tests.

Required test categories:

Test	Expected result
Valid configuration	Pass
Valid conversion report	Pass
Missing required property	Fail
Incorrect property type	Fail
Unknown property	Fail
Unsupported enumeration value	Fail
Invalid timestamp	Fail with FormatChecker
Invalid SHA-256 value	Fail
Unsafe path representation	Fail
Invalid success record	Fail
Invalid failure record	Fail
Invalid dry-run output	Fail

Cross-record invariants, including summary totals and record counts, must also be tested in application-level validation.

10. CI Validation

Schema validation must run before application processing and report publication.

Run from .automation/markdown-html/:

python -m json.tool schemas/markdown-html.schema.json
python -m json.tool schemas/conversion-report.schema.json
python -c “import json,jsonschema; from pathlib import Path; files=Path(‘schemas’).glob(‘*.schema.json’); [(jsonschema.Draft202012Validator.check_schema(json.load(open(p, encoding=‘utf-8’)))) for p in files]; print(‘All schemas valid’)”
npm run check:tests

CI must fail when:

* A schema is syntactically invalid.
* A schema violates Draft 2020-12.
* A runtime configuration fails validation.
* A generated report violates its contract.
* Required schema tests fail.

11. Ownership and Change Management

The Markdown-to-HTML package owns its configuration and conversion-report schemas.

The responsible engineering team must:

* Review schema changes.
* Maintain stable schema identifiers.
* Review affected report consumers.
* Update fixtures and tests.
* Maintain compatibility documentation.
* Record meaningful changes in the changelog.
* Preserve historical schema releases when migration requirements exist.

12. Repository Policy

* Schema files must be version-controlled.
* Schema tests must be maintained.
* Generated reports must not be stored in the schema directory.
* Runtime logs must not be stored in the schema directory.
* Credentials and private user data are prohibited.
* Schema modifications must be reviewed.
* Existing consumers must not be broken without an approved migration plan.

13. Change History

Version	Date	Description
1.0.0	2026-12-27	Initial schema directory documentation
2.0.0	2026-12-27	Added schema inventory, validation architecture, compatibility policy, security controls, testing and CI requirements

⸻

End of File — MedOrbits Global Automation Schemas