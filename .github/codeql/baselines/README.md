# MedOrbits Global | CodeQL Security Baselines

**Version:** 2.0.0  
**Purpose:** Manage CodeQL security-analysis baselines, vulnerability findings, remediation tracking, and accepted-risk exceptions.  
**Classification:** Internal Security Documentation  
**Owner:** MedOrbits Global Security Engineering  
**Status:** Maintained  
**Policy:** MO-CODEQL-BASELINE-001

—

## 01. Purpose

This directory stores baseline references used to monitor CodeQL security findings across the MedOrbits Global repository.

The baseline provides a controlled reference for identifying:

- Existing security findings.
- Newly introduced vulnerabilities.
- Remediated security findings.
- Reopened vulnerabilities.
- Changes in accepted-risk exceptions.
- Security-analysis regressions.
- Changes in query and severity classifications.

The baseline is a security governance mechanism. It must never be used to conceal unresolved vulnerabilities or bypass security controls.

## 02. Directory Structure

```text
.github/codeql/baselines/
├── README.md
└── baseline.json
```

### baseline.json

The central baseline data file records:

- Baseline metadata and policy configuration.
- CodeQL analysis information.
- Finding inventory and severity counts.
- Accepted-risk exceptions.
- Remediation status.
- Baseline change history.
- Validation requirements.

The baseline starts with an empty finding inventory. Actual findings must be populated from reviewed CodeQL analysis results.

An empty inventory must not be interpreted as evidence that the repository has no vulnerabilities.

## 03. Baseline Management Model

The baseline uses a controlled finding lifecycle.

| Status | Description |
|—|—|
| `open` | Finding requires investigation or remediation. |
| `in_progress` | Remediation work has started. |
| `accepted_risk` | Risk has received documented approval. |
| `false_positive` | Finding has been reviewed and determined not to be valid. |
| `remediated` | Vulnerability has been fixed and verified. |
| `reopened` | Previously remediated finding has reappeared. |

Status changes must be supported by appropriate evidence and recorded in baseline history.

### Finding identity

Every finding should contain:

- Unique finding ID.
- Stable fingerprint.
- CodeQL query ID.
- Rule ID.
- Severity.
- Finding message.
- Source file location.
- First and most recent detection timestamps.
- Responsible owner.
- Commit reference.

Stable fingerprints should be preferred over source line numbers when comparing findings across different commits.

Where a stable fingerprint is unavailable, use a documented fallback identity based on the query, rule, repository path, and other available location information.

## 04. Security Policy

The following requirements apply to all baseline changes:

1. Never suppress genuine vulnerabilities merely to achieve a clean scan.
2. Document every accepted finding with a clear justification.
3. Assign an accountable owner to every tracked finding.
4. Require review dates for accepted-risk decisions.
5. Reject expired exceptions.
6. Never store credentials, tokens, private keys, or sensitive production data.
7. Preserve historical records of security decisions.
8. Keep baseline changes version-controlled and auditable.
9. Verify remediation before marking findings as remediated.
10. Do not automatically accept new findings into the baseline.

## 05. Severity Management

The baseline supports the following severity classifications:

| Severity | Management approach |
|—|—|
| `Critical` | Immediate remediation and release blocking. |
| `High` | Priority remediation and release blocking. |
| `Medium` | Security review and remediation tracking. |
| `Low` | Monitoring and risk assessment. |
| `Note` | Informational reporting. |

Severity classifications must be reconciled with:

`/.github/codeql/policies/security-severity.yml`

CodeQL query severity and CVSS risk scores are different concepts.

Do not treat a CodeQL `error` result as an automatically calculated CVSS score. Preserve the original CodeQL severity and any separately calculated CVSS score as distinct fields.

## 06. Baseline Comparison

The baseline should be compared against current CodeQL analysis results.

### Pull-request analysis

1. Run the configured CodeQL analysis.
2. Generate SARIF results.
3. Confirm that the analysis completed successfully.
4. Compare findings against the approved baseline.
5. Identify newly introduced findings.
6. Identify changes to existing findings.
7. Check approved exceptions and expiration dates.
8. Apply the configured CI enforcement policy.

### Main-branch analysis

1. Run the complete configured security analysis.
2. Reconcile current results against the baseline.
3. Identify unresolved findings.
4. Verify remediation records.
5. Update analysis metadata.
6. Preserve the resulting audit history.

A missing, incomplete, or failed security scan must not be interpreted as a clean security result.

### Comparison requirements

Comparison should account for:

- Stable finding fingerprints.
- Query and rule identifiers.
- Severity changes.
- Source location changes.
- Finding lifecycle transitions.
- Exception status and expiry.
- CodeQL query-suite changes.
- Analysis tool and configuration changes.

A query-suite change can alter the finding inventory. Record the configuration change rather than treating all resulting differences as newly introduced vulnerabilities.

## 07. Exception Governance

Exceptions are temporary, documented security decisions.

Every exception must contain:

- Unique exception ID.
- Associated finding ID.
- Reason for the exception.
- Detailed justification.
- Responsible owner.
- Approving security owner.
- Creation timestamp.
- Expiration timestamp.
- Review date.
- Current exception status.

### Permitted exception reasons

- Confirmed false positive.
- Accepted business risk.
- Documented compensating control.
- Temporary remediation exception.

### Exception requirements

- Maximum validity: 30 calendar days.
- Security-owner approval is required.
- Expired exceptions must not remain active.
- Renewal requires a new review and approval.
- Critical exceptions must not be self-approved.
- Exception decisions must be recorded in baseline history.
- Exception expiry must be evaluated during CI enforcement.
- Exceptions must reference the affected finding and supporting evidence.

An exception does not eliminate the underlying vulnerability. It records an approved treatment decision.

### Exception expiration

An exception must be treated as expired when its expiration timestamp is reached.

Expired exceptions must not be silently renewed or converted into permanent exclusions.

A renewal requires:

1. Updated risk assessment.
2. Current compensating-control review.
3. Documented justification.
4. New approval.
5. A new expiration date.
6. An audit-history entry.

## 08. Maintenance Procedure

Follow this process when updating the baseline:

1. Run the repository’s configured CodeQL workflow.
2. Confirm that the analysis completed successfully.
3. Review the generated SARIF results.
4. Identify newly detected findings.
5. Investigate existing findings and regressions.
6. Verify remediation evidence.
7. Review pending and expired exceptions.
8. Update approved finding records.
9. Recalculate summary counts from finding records.
10. Add an audit-history entry.
11. Validate JSON structure and policy consistency.
12. Submit changes for security review.

Do not manually change summary totals without reconciling the underlying finding records.

Do not update the approved baseline directly from unreviewed SARIF output.

## 09. Validation

### Validate JSON syntax

```bash
python -m json.tool \
  .github/codeql/baselines/baseline.json
```

### Validate repository changes

```bash
git diff —check
git status —short
```

### Review baseline changes

```bash
git diff — \
  .github/codeql/baselines/baseline.json \
  .github/codeql/baselines/README.md
```

### Run CodeQL analysis

CodeQL analysis must execute through the repository’s configured GitHub Actions workflow or an approved local CodeQL CLI process.

The baseline file is not itself a CodeQL query configuration.

### Validate baseline consistency

Before approval, verify:

- Finding IDs are unique.
- Finding fingerprints are not duplicated unintentionally.
- Severity values are valid.
- Finding statuses are valid.
- Every accepted-risk finding references an approved exception.
- Exception expiry dates are valid.
- Exception validity does not exceed 30 calendar days without a new approval cycle.
- Every tracked finding has an accountable owner.
- Summary counts match the finding inventory.
- Audit-history records are consistent with the changes.
- Analysis metadata identifies the source commit and analysis execution.

## 10. Audit and Change Control

Every material baseline update should be traceable to:

- The associated security analysis.
- The repository commit.
- The finding or exception affected.
- The responsible actor.
- The reason for the change.
- The approval decision where required.

Baseline history must be append-oriented. Do not silently overwrite previous security decisions.

Changes to baseline enforcement rules must also be reviewed against:

`/.github/codeql/policies/security-severity.yml`

### Required audit information

Each history entry should identify:

- Unique change ID.
- Timestamp in UTC.
- Change type.
- Affected finding or exception.
- Previous state.
- New state.
- Source commit.
- Responsible actor.
- Supporting evidence reference.
- Approval reference, where applicable.

Historical records must remain available for audit and investigation.

## 11. Security Restrictions

The following activities are prohibited:

- Automatic suppression of genuine vulnerabilities.
- Unapproved accepted-risk decisions.
- Removal of findings without verification.
- Reuse of expired exceptions.
- Fabrication of baseline findings or remediation evidence.
- Storing actual production credentials in baseline records.
- Treating missing SARIF results as a successful security scan.
- Manually lowering severity to bypass release controls.
- Automatically approving findings from a new scan.
- Replacing historical security decisions without an audit record.

## 12. Governance

**Owner:** MedOrbits Global Security Engineering  
**Policy Area:** CodeQL Security Baselines  
**Classification:** Internal Security Documentation  
**Version:** 2.0.0  
**Review Frequency:** Quarterly  
**Status:** Maintained

Baseline updates require security review and must not replace vulnerability remediation.

—

**END OF DOCUMENT**
