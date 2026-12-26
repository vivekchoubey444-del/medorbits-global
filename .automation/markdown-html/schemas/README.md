# Automation Schemas

**Directory:** `schemas/`

Contains JSON contracts for generated automation records.

## Responsibilities

- Define report structure.
- Validate required properties.
- Restrict unsupported values.
- Maintain version compatibility.

## Policy

Schema modifications must be accompanied by corresponding tests.
Existing report consumers must be considered before breaking changes.