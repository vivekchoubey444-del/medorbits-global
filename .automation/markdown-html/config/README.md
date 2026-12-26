# Configuration Management

**Directory:** `config/`

Contains runtime configuration and JSON Schema contracts.

## Responsibilities

- Define input and output directories.
- Control Markdown extensions.
- Set file-size restrictions.
- Configure HTML rendering.
- Configure reporting and logging.
- Validate configuration before execution.

## Policy

Configuration must not contain credentials or private user data.
Every configuration change must remain compatible with its JSON Schema.