
# MedOrbits Global — JavaScript CodeQL Pack

**Version:** 1.0.0  
**Policy:** MO-CODEQL-JAVASCRIPT-001  
**Languages:** JavaScript / TypeScript

## Purpose

Centralized CodeQL security analysis for MedOrbits JavaScript and TypeScript applications.

## Security Coverage

- Command injection
- Hardcoded secrets
- Insecure deserialization
- Path traversal
- Prototype pollution
- Unsafe dynamic execution
- Open redirects
- ReDoS
- Cross-site scripting (XSS)

## Installation

```bash
codeql pack install .github/codeql/packs/javascript
```

## Validation

```bash
codeql pack check .github/codeql/packs/javascript
```

## Maintenance

- Keep dependencies version-controlled.
- Compile and test every custom query.
- Review security findings before suppression.
- Update the lock file after intentional dependency changes.

**Owner:** MedOrbits Global Security Engineering
