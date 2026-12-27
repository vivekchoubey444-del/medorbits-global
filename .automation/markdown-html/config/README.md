Configuration Management

Organization: MedOrbits Global
Project: MedOrbits
Component: Markdown-to-HTML Automation
Directory: .automation/markdown-html/config/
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

The config/ directory contains centralized runtime configuration for the MedOrbits Markdown-to-HTML automation package.

It defines processing behavior, input and output restrictions, Markdown rendering options, HTML security requirements, reporting, logging, and execution settings.

Configuration files describe operational behavior. They must not independently implement processing, filesystem access, or security enforcement.

2. Directory Structure

config/
├── README.md
└── markdown-html.json

The JSON Schema contract is maintained separately:

schemas/
└── markdown-html.schema.json

3. Responsibilities

The configuration directory is responsible for:

* Defining approved Markdown input directories.
* Defining HTML output directories.
* Restricting supported Markdown extensions.
* Setting maximum input file sizes.
* Controlling recursive directory processing.
* Configuring Markdown parser extensions.
* Defining HTML rendering and theme options.
* Enforcing declared sanitization policies.
* Configuring reporting and execution logs.
* Defining processing and validation behavior.
* Specifying safe overwrite and atomic-write settings.
* Providing consistent runtime configuration to package modules.

4. Primary Configuration

File: markdown-html.json

This file defines the runtime settings for the Markdown-to-HTML package.

Its major configuration sections are:

Section	Responsibility
application	Package identity, version and environment
input	Markdown sources, extensions and file restrictions
output	HTML destination and write behavior
markdown	Parser extensions and source handling
html	HTML rendering, theme and metadata
security	Path validation and sanitization policies
reporting	Conversion reports and output summaries
logging	Runtime logs and sensitive-value redaction
processing	Execution mode and processing behavior
validation	Configuration, source and output validation

5. Schema Contract

Schema: ../schemas/markdown-html.schema.json

Schema standard: JSON Schema Draft 2020-12

The runtime configuration must be validated against the corresponding schema before processing begins.

Required validation includes:

* Required-property validation.
* Property-type validation.
* Unsupported-property rejection.
* Markdown extension validation.
* Input and output path-format validation.
* File-size limit validation.
* Logging and reporting configuration validation.
* Security policy validation.
* Processing-mode validation.

Configuration changes must remain compatible with the current schema.

Schema changes must be reviewed alongside the configuration changes they support.

6. Security Requirements

Configuration files must not contain:

* Database credentials.
* API keys or access tokens.
* Private keys or certificates.
* Passwords.
* Private user information.
* Sensitive production data.

Security requirements:

1. Path validation must use the approved shared-core implementation.
2. Input paths must remain inside the configured input root.
3. Output paths must remain inside the configured output root.
4. Unapproved symbolic-link traversal must be rejected.
5. HTML sanitization must use the designated shared-core implementation.
6. Unsafe scripts, event handlers, and URL schemes must be rejected.
7. Existing files must not be overwritten without authorization.
8. Configuration or sanitization failures must stop unsafe processing.
9. Sensitive values must be redacted from logs and reports.
10. Configuration values must never be treated as authorization by themselves.

7. Configuration Loading

The configuration must be loaded through:

src/markdown_html/config.py

The configuration loader is responsible for:

* Reading the configured JSON file.
* Validating JSON syntax.
* Validating the JSON Schema.
* Checking required configuration values.
* Rejecting unsupported properties.
* Resolving paths relative to the approved package or repository root.
* Rejecting unsafe paths.
* Providing validated settings to the processing modules.

Configuration loading must fail closed when required security settings are invalid.

8. Implementation Ownership

Module	Responsibility
config.py	Configuration loading and schema validation
paths.py	Input and output path validation
validator.py	Markdown source validation
converter.py	Markdown-to-HTML conversion
cli.py	Execution orchestration
Shared core	Common security and sanitization implementation

Configuration files must not duplicate Python processing logic.

9. Change Management

Every configuration change must:

1. Identify the affected setting.
2. Update the JSON Schema when necessary.
3. Validate the updated configuration.
4. Run relevant unit and security tests.
5. Review backward compatibility.
6. Update the changelog when the change is significant.
7. Preserve unrelated configuration values.

Destructive or overwrite-related changes require explicit review.

10. Repository and Git Policy

* Track approved configuration files in Git.
* Track JSON Schema contracts in Git.
* Do not commit credentials or secrets.
* Do not commit private runtime data.
* Keep generated reports outside configuration storage.
* Keep runtime logs outside configuration storage.
* Preserve .gitkeep files where directory preservation is required.
* Do not store generated HTML inside config/.

11. Validation Commands

Run from .automation/markdown-html/:

python -m json.tool config/markdown-html.json
python -m json.tool schemas/markdown-html.schema.json
python -c “import json,jsonschema; s=json.load(open(‘schemas/markdown-html.schema.json’)); c=json.load(open(‘config/markdown-html.json’)); jsonschema.Draft202012Validator.check_schema(s); jsonschema.validate(c,s); print(‘Configuration validation successful’)”
python -m pytest -ra

12. Change History

Version	Date	Description
1.0.0	2026-12-27	Initial configuration management documentation
2.0.0	2026-12-27	Expanded security, schema, runtime validation, ownership and repository governance requirements

⸻

End of File — MedOrbits Global Configuration Management