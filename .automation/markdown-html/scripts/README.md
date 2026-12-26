# Automation Scripts

**Directory:** `scripts/`

Contains operational entry points for Markdown processing.

## Responsibilities

- Individual document conversion.
- Source validation.
- Batch processing.
- CLI argument handling.

## Policy

Scripts must use the shared core processing package.
Do not duplicate path-security or HTML-sanitization logic.
Return meaningful process exit codes.