# Automated Testing

**Directory:** `tests/`

Contains automated tests for the Markdown-to-HTML automation module.

## Test Coverage

- Markdown conversion.
- Configuration validation.
- Path traversal protection.
- Output collision handling.
- HTML sanitization.
- Report generation.
- Error handling.

## Execution

python -m pytest tests -v

## Policy

Every significant processing or security change must include appropriate tests.
Tests must use temporary directories and must not modify production documents.