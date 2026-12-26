# HTML Templates

**Directory:** `templates/`

Contains the document-level HTML templates and reusable fragments.

## Responsibilities

- Maintain HTML5 document structure.
- Provide consistent MedOrbits branding.
- Support accessible content presentation.
- Maintain responsive layouts.
- Keep template placeholders explicit.

## Security

- Escape template metadata.
- Insert only sanitized rendered HTML into the body.
- Do not introduce executable scripts or untrusted template content.
- Review changes before production use.