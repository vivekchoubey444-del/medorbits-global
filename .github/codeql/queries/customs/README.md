
# MedOrbits Global | Custom CodeQL Queries

**Version:** 1.0.0  
**Purpose:** Repository-specific security and vulnerability detection.

## Directory Structure

```text
customs/
├── README.md
├── javascript/
├── python/
├── actions/
└── shared/
```

## Query Policy

- Write targeted, reproducible security queries.
- Follow CodeQL query metadata requirements.
- Avoid duplicate standard CodeQL checks.
- Include test cases for custom queries.
- Document severity and remediation guidance.
- Never suppress genuine security findings.

## Validation

```bash
codeql pack install .github/codeql/queries/customs/javascript
codeql pack install .github/codeql/queries/customs/python
```

Run queries through the repository’s CodeQL analysis workflow.

## Governance

Every custom query must have:
- Unique query identifier.
- Security category and severity.
- Clear vulnerability description.
- Remediation recommendation.
- Positive and negative test cases.

**Owner:** MedOrbits Global  
**Classification:** Internal Security  
**Status:** Active
