
# MedOrbits Global — CodeQL Security Framework

**Version:** 1.0.0  
**Policy:** MO-CODEQL-001  
**Classification:** Application Security

## 1. Purpose

Centralized static application security testing (SAST) using GitHub CodeQL to identify vulnerabilities across MedOrbits application code.

## 2. Supported Languages

| Language | Query pack |
|—|—|
| JavaScript / TypeScript | `packs/javascript/` |
| Python | `queries/customs/python/` |

## 3. Security Coverage

- Command and SQL injection
- Hardcoded credentials
- Insecure deserialization
- Path traversal
- Prototype pollution
- Unsafe dynamic execution
- Open redirects
- Regular expression denial of service
- Cross-site scripting (XSS)
- Security misconfiguration

## 4. Directory Structure

```text
.github/codeql/
├── README.md
├── baselines/
├── packs/
│   └── javascript/
│       ├── qlpack.yml
│       ├── codeql-pack.lock.yml
│       └── README.md
├── policies/
│   ├── languages.yml
│   ├── paths-ignore.yml
│   └── security-severity.yml
└── queries/
    └── customs/
        ├── actions/
        ├── javascript/
        ├── python/
        └── shared/
```

## 5. Installation and Validation

```bash
codeql version

codeql pack install .github/codeql/packs/javascript
codeql pack install .github/codeql/queries/customs/python

codeql pack check .github/codeql/packs/javascript
codeql pack check .github/codeql/queries/customs/python
```

Compile custom queries before execution:

```bash
codeql query compile \
  .github/codeql/queries/customs/javascript/queries/*.ql \
  —check-only

codeql query compile \
  .github/codeql/queries/customs/python/queries/*.ql \
  —check-only
```

## 6. CI/CD Integration

The repository’s CodeQL workflow should:

1. Initialize language-specific databases.
2. Install pinned query-pack dependencies.
3. Validate custom query manifests.
4. Compile custom queries.
5. Execute standard and custom security queries.
6. Generate SARIF reports.
7. Upload results to GitHub Code Scanning.
8. Enforce the configured severity policy.

## 7. Security Policies

| Policy | Responsibility |
|—|—|
| `languages.yml` | Supported language configuration |
| `paths-ignore.yml` | Analysis exclusions |
| `security-severity.yml` | Severity and CI enforcement |
| `baselines/` | Approved security baseline records |

Custom policy YAML files require explicit workflow enforcement.

## 8. Security Standards

- Use standard CodeQL data-flow libraries.
- Pin dependency versions.
- Maintain generated lock files.
- Test queries with positive and negative fixtures.
- Avoid broad source-code exclusions.
- Review and document security suppressions.
- Never commit real credentials or secrets.

## 9. Maintenance

Review query compatibility, dependencies, security findings, and policy thresholds regularly.

**Owner:** MedOrbits Global Security Engineering  
**Status:** Framework structure defined; compilation and CI enforcement validation required.
