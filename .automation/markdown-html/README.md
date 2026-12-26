# MedOrbits Markdown-to-HTML Automation

**Organization:** MedOrbits Global
**Component:** Document Automation
**Directory:** `/.automation/markdown-html/`
**Version:** 1.0.0
**Classification:** Internal
**Policy:** Controlled Automation
**Encoding:** UTF-8
**Line Endings:** LF

## 1. Purpose

This module provides a controlled automation framework for converting
Markdown documents into structured HTML documents.

It supports individual conversion, batch processing, validation,
HTML templating, metadata handling and execution reporting.

## 2. Scope

The module is responsible for:

- Markdown source discovery.
- Markdown syntax processing.
- HTML generation.
- Template management.
- Document metadata extraction.
- Input and output validation.
- Safe output path management.
- Batch conversion.
- Conversion reporting.
- Automated testing.

It does not independently publish documents to the public website.

## 3. Directory Responsibilities

| Directory | Responsibility |
|—|—|
| config/ | Configuration and configuration schemas |
| templates/ | HTML document templates |
| src/ | Core conversion implementation |
| scripts/ | Automation entry points |
| schemas/ | Report validation contracts |
| tests/ | Automated testing |
| reports/ | Execution reports |
| logs/ | Operational logs |
| cache/ | Temporary processing data |

## 4. Processing Policy

- Preserve all original Markdown files.
- Never modify source documents during conversion.
- Validate paths before reading or writing files.
- Reject unsupported input extensions.
- Prevent path traversal.
- Avoid overwriting existing output unless explicitly permitted.
- Use atomic output writes.
- Record conversion failures.
- Keep generated HTML separate from source documents.
- Never expose private files or internal configuration.

## 5. Configuration Policy

Configuration must be maintained in the `config/` directory.

Runtime settings must not be hardcoded throughout the conversion engine.

Configuration changes must be validated before execution.

## 6. HTML Generation Policy

Generated HTML must:

- Use valid HTML5 document structure.
- Include UTF-8 character encoding.
- Include responsive viewport metadata.
- Support accessible heading structures.
- Preserve Markdown links and formatting.
- Escape unsafe HTML by default.
- Use approved templates.
- Avoid exposing internal file paths.

## 7. Security Policy

- Treat Markdown input as untrusted content.
- Disable raw HTML by default.
- Do not execute embedded scripts.
- Validate output destinations.
- Do not follow symbolic links outside approved roots.
- Do not expose credentials or environment variables.
- Do not publish generated files automatically.

## 8. Git Policy

Tracked:
- Python source files.
- Configuration templates.
- JSON schemas.
- HTML templates.
- Documentation.
- Automated tests.

Excluded:
- Generated HTML.
- Runtime logs.
- Temporary cache files.
- Local environment files.
- Unapproved conversion reports.

## 9. Testing and Quality Assurance

Changes must be checked for:

- Conversion correctness.
- Path safety.
- Configuration validity.
- HTML output integrity.
- Error handling.
- Report consistency.
- Regression compatibility.

## 10. Implementation Status

A directory or configuration file does not establish that
an automation has been deployed or scheduled.

Implementation status must be confirmed through executable
code, dependency installation and successful test execution.

## 11. Change Management

Changes must preserve source-document integrity,
backward compatibility where practical, and documented
configuration contracts.

## 12. Version History

| Version | Change |
|—|—|
| 1.0.0 | Initial architecture and governance baseline |
