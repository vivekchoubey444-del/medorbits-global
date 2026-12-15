
# MedOrbits Global | Custom Actions Security Queries

**Version:** 1.0.0  
**Language:** GitHub Actions  
**Engine:** CodeQL  
**Pack:** `medorbits/custom-actions-security`

## 01. Purpose

Detect security weaknesses in GitHub Actions workflows, including:

- Excessive workflow permissions.
- Untrusted expression injection.
- Unsafe shell command construction.
- Hardcoded credentials and tokens.
- Insecure third-party action references.
- Unsafe pull-request workflow patterns.
- Inadequate deployment permissions.

## 02. Directory Structure

```text
queries/
├── README.md
├── workflow-permissions.ql
├── expression-injection.ql
├── unsafe-shell-interpolation.ql
├── hardcoded-credentials.ql
├── unpinned-actions.ql
└── insecure-pull-request-workflow.ql
```

## 03. Query Requirements

Every custom query must include:

- Valid CodeQL query metadata.
- Unique query identifiers.
- Security severity and precision.
- Clear vulnerability descriptions.
- Remediation recommendations.
- Positive and negative test coverage.

## 04. Validation

Run from the repository root:

```bash
codeql pack install .github/codeql/queries/customs/actions
codeql pack check .github/codeql/queries/customs/actions
codeql database create /tmp/medorbits-actions-db —language=actions —source-root=.
codeql database analyze /tmp/medorbits-actions-db .github/codeql/queries/customs/actions
```

## 05. Security Policy

- Prefer GitHub’s built-in security queries where available.
- Never suppress confirmed vulnerabilities to improve scan results.
- Avoid hardcoded secrets in query tests.
- Review findings before updating security baselines.
- Pin third-party GitHub Actions to verified commit SHAs.

**Owner:** MedOrbits Global  
**Classification:** Internal Security  
**Status:** Maintained
