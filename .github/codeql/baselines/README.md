# MedOrbits Global | CodeQL Baselines

**Version:** 1.0.0  
**Purpose:** Manage CodeQL security-analysis baselines and accepted findings.

## 01. Purpose

This directory stores baseline references used to monitor CodeQL security findings across the MedOrbits repository.

Baselines help identify:
- Existing security alerts.
- Newly introduced vulnerabilities.
- Changes in accepted findings.
- Security-analysis regressions.

## 02. Directory Structure

```text
.github/codeql/baselines/
├── README.md
└── baseline.json
```

`baseline.json` is optional and must follow the repository’s approved baseline format.

## 03. Security Policy

- Never suppress genuine vulnerabilities merely to achieve a clean scan.
- Document every accepted finding with justification.
- Assign an owner and review date to exceptions.
- Never store credentials, tokens, or sensitive production data.
- Keep baseline changes version-controlled and auditable.

## 04. Maintenance

1. Run CodeQL analysis.
2. Review newly detected alerts.
3. Investigate existing findings.
4. Update approved baseline records.
5. Validate changes before committing.
6. Review baseline changes periodically.

## 05. Validation

```bash
git diff —check
git status —short
```

CodeQL analysis should run through the repository’s configured GitHub Actions workflow.

## 06. Governance

Baseline updates require security review and must not replace vulnerability remediation.

**Owner:** MedOrbits Global  
**Classification:** Internal Security Documentation  
**Status:** Maintained
