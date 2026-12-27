MedOrbits Markdown-to-HTML Automation

Organization: MedOrbits Global
Component: Document Automation
Directory: .automation/markdown-html/
Documentation Version: 2.0.0
Package Version: 1.1.0
Project Version: 3.2.3
Classification: Internal
Policy: Controlled Automation — MO-MDHTML-001
Encoding: UTF-8
Line Endings: LF
Minimum Python Version: 3.11

⸻

1. Purpose

The MedOrbits Markdown-to-HTML Automation module provides a controlled, secure, and testable framework for converting Markdown documents into structured HTML5 documents.

The module supports individual document conversion, batch processing, Markdown validation, HTML rendering, template management, metadata handling, output protection, and execution reporting.

Its architecture separates configuration, processing logic, security controls, templates, schemas, execution scripts, and automated tests.

The module is designed to preserve original source documents and produce predictable, validated HTML output.

2. Scope and Responsibilities

The module is responsible for:

* Markdown source discovery.
* Supported Markdown syntax processing.
* HTML5 document generation.
* HTML template management.
* Document metadata processing.
* Input and output validation.
* Secure path resolution.
* Path traversal prevention.
* Symlink boundary enforcement.
* Batch conversion.
* Output collision protection.
* Atomic output writing.
* HTML sanitization.
* Conversion reporting.
* Operational logging.
* Automated testing.
* Configuration and schema validation.

The module does not independently publish documents to the public website, deploy generated content, or authorize external distribution.

Publication requires a separate approved workflow.

3. Architecture and Directory Responsibilities

Directory	Responsibility
config/	Runtime configuration and configuration documentation
templates/	Approved HTML document templates
src/	Core Python conversion implementation
scripts/	Command-line and automation entry points
schemas/	Configuration and report validation contracts
tests/	Unit, integration, and security tests
reports/	Generated execution reports
logs/	Operational and diagnostic logs
cache/	Temporary processing data

3.1 Core Package

The primary implementation package is:

src/markdown_html/
├── __init__.py
├── cli.py
├── config.py
├── converter.py
├── exceptions.py
├── paths.py
├── renderer.py
├── reporting.py
└── validator.py

Each module must have a clearly defined responsibility.

* config.py: Configuration loading and validation.
* converter.py: Markdown conversion orchestration.
* exceptions.py: Central package exception definitions.
* paths.py: Secure filesystem path resolution.
* renderer.py: HTML document rendering and metadata processing.
* reporting.py: Execution report generation and serialization.
* validator.py: Markdown and HTML validation.
* cli.py: Command-line interface and execution coordination.

Shared security-sensitive functionality should use approved common repository components where available rather than introducing inconsistent duplicate implementations.

4. Processing Workflow

The standard processing lifecycle is:

1. Load runtime configuration.
2. Validate configuration against its schema.
3. Resolve approved input and output roots.
4. Discover eligible Markdown documents.
5. Validate source paths and extensions.
6. Read source content without modifying it.
7. Process Markdown syntax.
8. Extract and validate document metadata.
9. Render HTML using an approved template.
10. Sanitize generated HTML.
11. Validate the resulting HTML.
12. Check output destinations and collision policies.
13. Write output atomically when execution mode permits.
14. Record conversion status and errors.
15. Generate the execution report.

A failed processing stage must not silently produce an apparently successful conversion.

5. Source and Output Integrity Policy

The following requirements are mandatory:

* Preserve all original Markdown files.
* Never modify source documents during conversion.
* Validate paths before reading or writing files.
* Reject unsupported input extensions.
* Prevent parent-directory traversal.
* Enforce approved filesystem root boundaries.
* Reject symlink escapes outside approved roots.
* Avoid overwriting existing output unless explicitly permitted.
* Use atomic output writes.
* Keep generated HTML separate from source documents.
* Record individual conversion failures.
* Prevent output filename collisions.
* Avoid exposing private files or internal configuration.

A conversion failure must not corrupt an existing valid output file.

6. Configuration Management

Runtime configuration must be maintained in:

config/
├── README.md
└── markdown-html.json

Configuration schemas are maintained in:

schemas/
├── README.md
├── markdown-html.schema.json
└── conversion-report.schema.json

The runtime configuration controls:

* Application metadata.
* Input discovery.
* Output destinations.
* Markdown extensions.
* HTML rendering.
* Sanitization.
* Filesystem security.
* Reporting.
* Logging.
* Processing mode.
* Validation requirements.

Configuration must not be duplicated as hardcoded operational settings throughout the conversion engine.

Configuration requirements

1. Validate configuration before processing.
2. Reject unsupported configuration values.
3. Use explicit defaults.
4. Keep schema and configuration versions aligned.
5. Separate development, testing, and production settings.
6. Never store credentials or private tokens in committed configuration.
7. Document breaking configuration changes.

7. HTML Generation and Rendering Policy

Generated documents must:

* Use valid HTML5 document structure.
* Declare UTF-8 character encoding.
* Include responsive viewport metadata.
* Use a valid document language.
* Support accessible heading structures.
* Preserve approved Markdown formatting.
* Preserve safe links and supported formatting.
* Escape metadata values.
* Disable raw HTML by default.
* Sanitize rendered output.
* Use approved templates.
* Avoid unsafe scripts and event-handler attributes.
* Avoid exposing internal filesystem paths.
* Maintain readable output across supported screen sizes.

7.1 HTML Security

Markdown input must be treated as untrusted content.

The renderer must not rely solely on Markdown parser settings for security. Sanitization must be enforced through the approved HTML sanitization layer.

Unsafe scripts, event handlers, unsafe URL schemes, and unauthorized embedded content must not survive into generated HTML.

8. Security and Privacy Policy

Security controls apply to source discovery, configuration loading, rendering, filesystem operations, reporting, and logging.

Mandatory controls:

* Input validation.
* Secure path resolution.
* Root containment.
* Symlink escape prevention.
* HTML sanitization.
* Metadata escaping.
* Safe output writing.
* No arbitrary script execution.
* No credential exposure.
* No unauthorized network access.
* No automatic publication.
* No sensitive content in reports or logs.

Runtime errors must provide useful diagnostic information without disclosing credentials, private environment variables, or sensitive filesystem details.

9. Reporting and Logging

Execution reports must follow the contract defined in:

schemas/conversion-report.schema.json

Reports should include:

* Execution identifier.
* Application and package version.
* Execution timestamp.
* Environment.
* Overall execution status.
* Processing duration.
* Total documents.
* Successful conversions.
* Failed conversions.
* Skipped documents.
* Validation errors.
* Per-document processing status.

Logging must:

* Use configured severity levels.
* Avoid recording credentials and sensitive document contents.
* Support controlled log rotation.
* Distinguish operational events from validation failures.
* Record meaningful errors for troubleshooting.

Report summaries must be consistent with their individual conversion records.

10. Dependencies and Runtime Requirements

The package uses Python as its primary execution runtime.

Core runtime dependencies are managed through pyproject.toml.

The dependency configuration includes:

* Markdown processing.
* HTML sanitization.
* JSON Schema validation.
* YAML configuration support.
* Pygments for configured syntax highlighting.

Development dependencies include:

* pytest.
* pytest-cov.
* Ruff.
* Python package build tooling.

Node.js and npm are used only as supplementary repository automation and verification wrappers where configured.

Dependency versions must be controlled through the project dependency declarations and installation lock or resolution process.

11. Testing and Quality Assurance

Automated tests are maintained in:

tests/
├── README.md
├── conftest.py
├── test_config.py
├── test_converter.py
├── test_paths.py
├── test_renderer.py
├── test_reporting.py
└── test_validator.py

The suite must cover:

* Markdown conversion correctness.
* Configuration validation.
* Path traversal protection.
* Symlink boundary enforcement.
* Output collision handling.
* Atomic output behavior.
* HTML5 rendering.
* Metadata escaping.
* HTML sanitization.
* Report generation.
* Report schema compliance.
* Error handling.
* Regression compatibility.

Test execution

python -m pytest tests -v

Coverage execution

python -m pytest tests \
  —cov=markdown_html \
  —cov-branch \
  —cov-report=term-missing \
  —cov-report=html

Code quality

python -m ruff check src scripts tests
python -m ruff format —check src scripts tests

Tests must use temporary directories and must not modify production documents.

A successful test run must be based on actual execution, not merely the presence of test files.

12. Git and Repository Policy

12.1 Tracked Files

The following are eligible for version control:

* Python source files.
* Runtime configuration templates.
* JSON schemas.
* HTML templates.
* Documentation.
* Automated tests.
* Dependency declarations.
* Approved package metadata.

12.2 Excluded Files

The following must normally remain untracked:

* Generated HTML.
* Runtime logs.
* Temporary cache files.
* Local environment files.
* Credentials and secret files.
* Unapproved conversion reports.
* Temporary build artifacts.
* Python bytecode and test caches.

12.3 Repository Integrity

* Keep package versions consistent.
* Do not commit generated runtime data without approval.
* Preserve source-document integrity.
* Review dependency changes.
* Validate configuration and schemas before merging.
* Include tests for significant functional or security changes.

13. Execution and Deployment Policy

The module must distinguish between:

* Development execution.
* Testing execution.
* Dry-run execution.
* Production conversion execution.

Dry-run mode must not write generated HTML files.

Production conversion must use validated configuration, approved filesystem roots, and explicit output policies.

Creating a directory, adding a configuration file, or defining an execution script does not establish that the automation has been deployed, scheduled, or successfully executed.

Implementation status must be confirmed through:

1. Executable source code.
2. Installed dependencies.
3. Validated runtime configuration.
4. Successful test execution.
5. Verified output behavior.
6. Operational review.

14. Change Management and Compatibility

Changes must preserve:

* Source-document integrity.
* Security boundaries.
* Configuration contracts.
* Report compatibility.
* Existing supported command-line behavior.
* Documented processing behavior.

Breaking changes must include:

* Updated version information.
* Updated configuration or schema contracts.
* Migration instructions where necessary.
* Updated tests.
* Documentation changes.
* A recorded change history.

Deprecated functionality must be documented before removal.

15. Version and Governance Policy

The package version and documentation version are independent.

Artifact	Version
Main README	2.0.0
Python package	1.1.0
Runtime configuration	1.1.0
Configuration schema	1.1.0
Conversion report schema	1.1.0
Project	3.2.3

All version changes must be intentional and reflected in the appropriate package metadata and documentation.

16. Change History

Version	Changes
1.0.0	Initial architecture and governance baseline
2.0.0	Expanded architecture, processing lifecycle, security policy, configuration governance, reporting, testing, dependencies, and execution controls

⸻

End of File — MedOrbits Global