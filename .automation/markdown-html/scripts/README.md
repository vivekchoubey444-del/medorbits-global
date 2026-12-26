# Automation Scripts

**Organization:** MedOrbits Global  
**Component:** Markdown-to-HTML Automation  
**Directory:** `.automation/markdown-html/scripts/`  
**Filename:** `README.md`  
**Document Version:** 1.0.0  
**Policy:** MO-MARKDOWN-HTML-001  
**Classification:** Internal — Technical Documentation  
**Encoding:** UTF-8  
**Line Endings:** LF  

—

## 1. Purpose

The `scripts/` directory contains operational entry points for the
MedOrbits Markdown-to-HTML automation system.

Scripts provide controlled command-line access to the shared
`markdown_html` processing package.

They coordinate execution but must not independently implement
core conversion, source validation, path-security, or HTML-sanitization
functionality.

## 2. Directory Responsibilities

This directory is responsible for:

- Individual Markdown document conversion.
- Markdown source validation without HTML generation.
- Configured batch conversion execution.
- Command-line argument handling at script entry points.
- Reporting meaningful execution results and process exit codes.

## 3. Operational Entry Points

| Script | Responsibility | Core Integration |
|—|—|—|
| `convert_markdown.py` | Convert one Markdown document into HTML. | `markdown_html.converter` |
| `validate_markdown.py` | Validate one Markdown source document without generating HTML. | `markdown_html.validator` |
| `run_batch_conversion.py` | Execute configured batch conversion. | `markdown_html.cli` |

The scripts must use the shared configuration and processing
interfaces provided by the `markdown_html` package.

## 4. Architecture and Processing Boundaries

The scripts directory is an execution layer, not a second
processing implementation.

The following responsibilities belong to the shared core package:

- Configuration loading and interpretation.
- Source and output path validation.
- Directory containment and traversal protection.
- File-size and extension validation.
- Markdown parsing and conversion.
- HTML sanitization.
- Template rendering.
- Output collision and overwrite handling.
- Atomic file operations.
- Batch processing and conversion reporting.

Scripts may coordinate these operations through documented
package interfaces.

They must not bypass the shared processing layer.

## 5. Configuration Policy

Scripts must use the centralized automation configuration.

Default configuration:

`config/markdown-html.json`

Operational defaults must remain consistent with the configured
input, output, extension, size, and processing policies.

Avoid duplicating configuration values across multiple scripts
when the shared configuration already provides them.

## 6. Security and File-System Policy

All source and output paths must be processed through the
approved core package interfaces.

Scripts must not:

- Implement independent path-security checks as a substitute
  for core validation.
- Bypass approved input-root restrictions.
- Write output outside the approved output directory.
- Duplicate HTML-sanitization logic.
- Modify source Markdown documents during conversion.
- Silently overwrite existing generated files.
- Introduce unrestricted filesystem operations.

Overwrite behavior must be explicitly controlled through the
shared converter interface.

## 7. Error Handling and Exit Codes

Scripts must return meaningful process exit codes.

| Exit Code | Meaning |
|—:|—|
| `0` | Operation completed successfully. |
| `1` | Source validation or processing failure. |
| `2` | Configuration failure, where applicable. |
| `3` | Unexpected execution failure, where applicable. |
| `130` | User interruption, where applicable. |

Individual scripts must preserve meaningful errors from the
shared package rather than suppressing or misreporting failures.

## 8. Dependency and Import Policy

Scripts must import the shared package using its public interfaces.

Approved integration modules include:

- `markdown_html.config`
- `markdown_html.converter`
- `markdown_html.validator`
- `markdown_html.cli`
- `markdown_html.exceptions`
- `markdown_html.paths`

Imports must remain consistent with the package’s installed
or configured source layout.

Do not introduce a second implementation of core processing
functionality within this directory.

## 9. Testing and Verification

Before release, verify:

- Each script starts successfully.
- Configuration loading works.
- Valid Markdown input is processed correctly.
- Invalid input is rejected.
- Output-root restrictions are enforced by the core package.
- Existing output is protected unless overwrite is authorized.
- Batch execution uses the configured processing workflow.
- Errors produce non-zero exit codes.
- Source files remain unchanged.

Testing must distinguish between script-level behavior and
the underlying package’s security guarantees.

## 10. Git and Repository Policy

- Keep operational scripts version-controlled.
- Do not commit generated HTML output unless explicitly required.
- Do not commit temporary files, runtime logs, or local caches.
- Do not embed credentials, access tokens, or machine-specific paths.
- Update this README when operational entry points or their
  responsibilities change.
- Keep script filenames descriptive and responsibility-specific.

## 11. Implementation Responsibility

| Component | Responsibility |
|—|—|
| `scripts/` | Operational entry points and execution coordination. |
| `markdown_html.config` | Centralized configuration management. |
| `markdown_html.paths` | Shared path validation and security. |
| `markdown_html.validator` | Markdown source validation. |
| `markdown_html.converter` | Individual document conversion. |
| `markdown_html.cli` | Configured batch processing and CLI workflow. |

## 12. Change History

| Version | Change |
|—|—|
| 1.0.0 | Established operational script responsibilities, shared-core integration, security boundaries, and execution policies. |

—

**End of File — MedOrbits Global**
