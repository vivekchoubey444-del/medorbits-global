# MedOrbits Global — Security Severity Classification Standard

**File:** `.github/codeql/queries/customs/shared/documentation/severity-classification.md`  
**Version:** 1.0.0  
**Policy:** MO-CODEQL-SEVERITY-001  
**Project version:** 3.2.3  
**Classification:** Application Security  
**Owner:** MedOrbits Global Security Engineering  
**Status:** Maintained

—

## 01. Purpose

This document establishes a consistent security severity classification framework for vulnerabilities detected through CodeQL and other approved security assessment tools.

It defines:

- Vulnerability severity levels.
- Security impact assessment.
- Exploitability assessment.
- Risk scoring.
- CodeQL severity metadata.
- SARIF severity representation.
- Remediation priorities.
- Escalation requirements.
- Risk acceptance.
- Severity review and reassessment.
- Evidence and reporting requirements.

The objective is to ensure that security findings are classified consistently, prioritized according to actual risk and addressed through an auditable remediation process.

This standard defines organizational policy. It does not claim that any particular finding has been assessed or that the repository has passed a security assessment.

—

## 02. Scope

This standard applies to security findings identified through:

- Standard CodeQL queries.
- Custom JavaScript and TypeScript queries.
- Custom Python queries.
- Custom GitHub Actions queries.
- Static application security testing.
- Dependency vulnerability analysis.
- Security configuration reviews.
- Approved manual security assessments.

### 2.1 Language coverage

| Language | CodeQL identifier | Security scope |
|—|—|—|
| JavaScript / TypeScript | `javascript` | Frontend and backend application security |
| Python | `python` | Backend and supporting services |
| GitHub Actions | `actions` | CI/CD and workflow security |

JavaScript or TypeScript custom action implementation code must be classified under JavaScript/TypeScript analysis.

GitHub Actions workflow YAML findings must use Actions-specific analysis.

—

## 03. Classification Principles

Severity classification must follow these principles:

1. Assess actual security impact.
2. Consider exploitability.
3. Consider exposure and accessibility.
4. Consider authentication requirements.
5. Consider attacker privileges.
6. Consider affected data and business functions.
7. Consider existing compensating controls.
8. Avoid severity inflation.
9. Avoid severity reduction without justification.
10. Preserve consistent classification across reports.
11. Reassess findings when relevant conditions change.
12. Record the rationale for material classification decisions.

Severity must not be assigned solely from a query name or vulnerability category.

The same vulnerability class may have different severity depending on application context.

—

## 04. Classification Model

MedOrbits uses five primary organizational severity levels.

| Severity | Code | Meaning |
|—|—|—|
| Critical | CRITICAL | Severe security exposure with potentially catastrophic impact |
| High | HIGH | Significant vulnerability with substantial security consequences |
| Medium | MEDIUM | Meaningful security weakness with limited or conditional impact |
| Low | LOW | Limited security impact or restricted exploitability |
| Informational | INFO | Security observation or improvement opportunity |

Severity describes the assessed risk of a finding.

It is not equivalent to the urgency of a particular remediation task, which may also depend on operational circumstances.

—

## 05. Critical Severity

<badge-placeholder />

### 5.1 Definition

Critical findings represent severe security exposures with potentially catastrophic consequences.

### 5.2 Typical characteristics

One or more of the following may apply:

- Remote exploitation with minimal prerequisites.
- Unauthorized access to highly sensitive systems or information.
- Complete compromise of a critical application component.
- Significant privilege escalation.
- Unrestricted remote code execution in a critical environment.
- Exposure of credentials that provide broad privileged access.
- Severe compromise of production infrastructure.
- Critical CI/CD compromise capable of affecting production releases.

### 5.3 Examples

- Unauthenticated remote code execution affecting a critical production service.
- Broad administrative credential exposure with confirmed access implications.
- A critical authorization bypass exposing highly sensitive records across users.
- A workflow compromise enabling unauthorized privileged production deployment.

### 5.4 Response

- Immediate security escalation.
- Prompt containment assessment.
- Prioritized remediation.
- Review of affected credentials and access.
- Appropriate incident-response coordination.
- Verification before normal release approval.

A critical finding must not be downgraded merely because exploitation has not yet been observed.

—

## 06. High Severity

### 6.1 Definition

High findings represent significant vulnerabilities that could cause substantial confidentiality, integrity or availability impact.

### 6.2 Typical characteristics

- Significant unauthorized data access.
- Privilege escalation.
- Exploitable injection vulnerabilities.
- High-impact authentication weaknesses.
- Serious server-side request forgery.
- Sensitive credential exposure.
- Significant CI/CD privilege weaknesses.
- Unauthorized modification of critical business records.

### 6.3 Examples

- SQL injection exposing sensitive application data.
- Authorization bypass affecting confidential user documents.
- Command injection in an exposed application operation.
- Workflow configuration enabling untrusted code to access privileged credentials.

### 6.4 Response

- Priority remediation.
- Security owner notification.
- Documented impact assessment.
- Regression testing.
- Security re-analysis.
- Approval before closure.

—

## 07. Medium Severity

### 7.1 Definition

Medium findings represent meaningful security weaknesses with limited, conditional or context-dependent impact.

### 7.2 Typical characteristics

- Exploitation requires additional privileges.
- Attack conditions are constrained.
- Sensitive information exposure is limited.
- Affected operations have additional protective controls.
- The vulnerability requires a specific application state.
- Security impact is meaningful but not broad.

### 7.3 Examples

- A restricted SSRF condition with limited destination access.
- A security weakness affecting a non-critical administrative operation.
- An authorization defect with narrowly scoped impact.
- An application configuration weakness requiring an authenticated attacker.

### 7.4 Response

- Planned remediation.
- Documented ownership.
- Appropriate regression tests.
- Security review according to the release process.

—

## 08. Low Severity

### 8.1 Definition

Low findings represent limited security weaknesses with low impact or substantial exploitation constraints.

### 8.2 Typical characteristics

- Limited information disclosure.
- Restricted attack surface.
- Low-impact configuration issues.
- Exploitation requires multiple restrictive conditions.
- Existing controls significantly reduce impact.

### 8.3 Examples

- Limited disclosure of non-sensitive internal metadata.
- A minor security configuration weakness.
- An informationally useful but low-impact hardening opportunity.

### 8.4 Response

- Scheduled remediation or approved improvement.
- Appropriate documentation.
- Review when the affected component changes.

—

## 09. Informational Classification

### 9.1 Definition

Informational findings identify security improvements or observations that do not independently establish a material vulnerability.

### 9.2 Examples

- Recommended security headers.
- Defense-in-depth improvements.
- Configuration hardening suggestions.
- Secure coding recommendations.
- Potential security improvements without confirmed exploitability.

### 9.3 Response

- Review the recommendation.
- Assess relevance.
- Implement improvements where justified.
- Avoid treating advisory observations as confirmed vulnerabilities.

Informational classification must not be used to downgrade a confirmed vulnerability.

—

## 10. Risk Assessment Factors

Severity must consider the following factors.

### 10.1 Confidentiality

Assess the potential for unauthorized information disclosure.

Consider:

- Public information.
- Internal information.
- Confidential business information.
- Personal information.
- Authentication credentials.
- Restricted records.

### 10.2 Integrity

Assess the potential for unauthorized modification.

Consider:

- User records.
- Application data.
- Payment records.
- Administrative configuration.
- Deployment artifacts.
- Database schemas.

### 10.3 Availability

Assess the potential for service disruption.

Consider:

- Application availability.
- Database availability.
- Resource exhaustion.
- Denial of service.
- Critical background processes.
- Deployment availability.

### 10.4 Exploitability

Evaluate:

- Network accessibility.
- Required authentication.
- Required privileges.
- Attacker interaction.
- Complexity.
- Required application state.
- Availability of an exploitable path.

### 10.5 Exposure

Consider:

- Public internet exposure.
- Internal network exposure.
- Restricted administrative exposure.
- Development-only exposure.
- Build and deployment environment exposure.

### 10.6 Business impact

Consider:

- User impact.
- Data sensitivity.
- Financial implications.
- Operational disruption.
- Regulatory implications.
- Reputational consequences.
- Recovery complexity.

—

## 11. Organizational Risk Scoring

MedOrbits may use a documented internal risk score to support consistent prioritization.

The score is an organizational decision aid, not a replacement for a formal CVSS assessment.

### 11.1 Scoring dimensions

Assign each dimension a value from 1 to 5.

| Score | Exploitability | Impact |
|—|—|—|
| 1 | Very difficult or heavily constrained | Negligible |
| 2 | Difficult | Limited |
| 3 | Conditional | Moderate |
| 4 | Relatively feasible | Significant |
| 5 | Easily exploitable | Severe |

### 11.2 Risk score

Use the following internal formula:

\[
R = E \times I
\]

Where:

- \(R\) = organizational risk score.
- \(E\) = exploitability score.
- \(I\) = impact score.

The resulting score ranges from 1 to 25.

### 11.3 Internal classification bands

| Risk score | Suggested classification |
|—|—|
| 20–25 | Critical |
| 15–19 | High |
| 8–14 | Medium |
| 3–7 | Low |
| 1–2 | Informational or review required |

These bands are internal policy guidance.

The final classification must consider contextual factors and documented security judgment.

A score must not automatically override evidence of a critical security exposure.

### 11.4 Scoring example

An application vulnerability has:

- Exploitability: 4.
- Impact: 5.

Calculation:

\[
R = 4 \times 5 = 20
\]

Suggested classification: Critical.

This is an illustrative calculation, not an actual MedOrbits finding.

—

## 12. CodeQL Severity Metadata

CodeQL query metadata and organizational severity are separate classification systems.

### 12.1 `@problem.severity`

CodeQL supports the following problem severity values:

- `error`
- `warning`
- `recommendation`

### 12.2 `@security-severity`

Security queries may define a numeric security severity score from 0.0 through 10.0 where applicable.

The score must reflect the query’s intended security impact and conform to CodeQL metadata requirements.

### 12.3 `@precision`

Precision is independent of severity.

Supported classifications include:

- `very-high`
- `high`
- `medium`
- `low`

Do not use precision as a substitute for severity.

### 12.4 Recommended internal mapping

| Organizational severity | Suggested CodeQL problem severity |
|—|—|
| Critical | `error` |
| High | `error` |
| Medium | `warning` |
| Low | `recommendation` |
| Informational | `recommendation` |

This mapping is a recommendation, not an automatic transformation.

Actual metadata must reflect the query’s behavior and the supported CodeQL conventions.

### 12.5 Example metadata

```ql
/**
 * @name Unsafe dynamic SQL construction
 * @description Detects untrusted input reaching an unsafe SQL execution operation.
 * @kind path-problem
 * @problem.severity error
 * @security-severity 8.0
 * @precision high
 * @id medorbits/javascript-sql-injection
 * @tags security
 *       external/cwe/cwe-089
 */
```

This is an illustrative example. The query implementation, result structure and numeric score must be independently reviewed.

—

## 13. SARIF Severity Representation

SARIF reporting must preserve the distinction between:

- CodeQL problem severity.
- Numeric security severity.
- Organizational risk classification.
- Remediation priority.

### 13.1 SARIF result level

SARIF result levels commonly include:

- `error`
- `warning`
- `note`
- `none`

Map findings using the actual analysis producer’s supported reporting behavior.

### 13.2 Additional properties

Where appropriate, preserve security metadata in supported rule properties and reporting structures.

Do not invent custom SARIF fields and assume all consumers will interpret them.

### 13.3 Reporting consistency

Verify that:

- Rule IDs are stable.
- Rule descriptions are accurate.
- Severity is represented correctly.
- CWE classifications are appropriate.
- Finding locations are valid.
- Reported security scores are not fabricated.

—

## 14. Vulnerability-Specific Classification Guidance

The following examples are starting points only.

Actual severity depends on the affected system and exploitation context.

| Vulnerability | Potential severity |
|—|—|
| Remote code execution | Critical or High |
| SQL injection | Critical, High or Medium |
| Command injection | Critical, High or Medium |
| Cross-site scripting | High, Medium or Low |
| Broken access control | Critical, High or Medium |
| Authentication bypass | Critical or High |
| SSRF | High, Medium or Low |
| Path traversal | High, Medium or Low |
| Unsafe deserialization | Critical, High or Medium |
| Hardcoded credentials | Critical, High, Medium or Low |
| Workflow privilege weakness | Critical, High or Medium |
| Unpinned third-party action | Medium, Low or Informational |
| Security header omission | Low or Informational |

Do not automatically assign a fixed severity based on vulnerability name alone.

—

## 15. Remediation Priority

Severity and remediation priority must be recorded separately.

### 15.1 Priority levels

| Priority | Meaning |
|—|—|
| P0 | Immediate security escalation |
| P1 | High-priority remediation |
| P2 | Planned remediation |
| P3 | Scheduled improvement |
| P4 | Informational review |

### 15.2 Priority assignment

Consider:

- Severity.
- Exploitability.
- Production exposure.
- Active exploitation indicators.
- Business impact.
- Available mitigation.
- Release timing.
- Operational dependencies.

### 15.3 Priority escalation

A finding may require urgent remediation even if its nominal severity is Medium when active exploitation or a critical business dependency materially increases risk.

Conversely, operational constraints do not justify silently lowering a finding’s severity.

—

## 16. Severity Review and Reassessment

Reassess severity when:

- Application exposure changes.
- Authentication requirements change.
- Affected data becomes more sensitive.
- A new exploit technique is identified.
- A vulnerability becomes publicly exploitable.
- Existing compensating controls change.
- The affected component is redesigned.
- New security evidence becomes available.

Every material severity change must include:

- Previous classification.
- New classification.
- Reason for change.
- Supporting evidence.
- Reviewer.
- Review date.

—

## 17. False Positives and Severity

A false positive is a finding that does not represent the security condition claimed by the query.

Do not confuse false positives with low-severity vulnerabilities.

### 17.1 False-positive review

Confirm:

- Actual source behavior.
- Actual sink behavior.
- Data-flow validity.
- Sanitizer behavior.
- Trust-boundary assumptions.
- Relevant execution context.

### 17.2 Classification

If a finding is confirmed as a false positive, record its technical justification.

Do not downgrade it to Informational merely to remove it from a security report.

### 17.3 Uncertain findings

When evidence is insufficient, use an investigation or triage status rather than assigning an unsupported final classification.

—

## 18. Risk Acceptance

A risk may be accepted only through an authorized and documented process.

### 18.1 Required information

- Finding ID.
- Query ID.
- Severity.
- Business justification.
- Technical justification.
- Residual risk.
- Compensating controls.
- Responsible owner.
- Approval authority.
- Review date.
- Expiry or reassessment date.

### 18.2 Risk acceptance limitations

Risk acceptance does not:

- Fix the vulnerability.
- Establish that the application is secure.
- Change the underlying technical finding.
- Automatically justify suppressing future findings.

### 18.3 Expiry and review

Accepted risks must be reassessed at the approved review interval or when relevant conditions change.

—

## 19. Severity Classification Record

Use the following template for individual findings.

```yaml
finding:
  finding_id: “”
  query_id: “”
  rule_name: “”
  language: “”
  component: “”
  source_commit: “”
  detected_at: “”

classification:
  severity: “”
  priority: “”
  codeql_problem_severity: “”
  security_severity: null
  precision: “”
  cwe:
    - “”

assessment:
  exploitability_score: null
  impact_score: null
  organizational_risk_score: null
  confidentiality_impact: “”
  integrity_impact: “”
  availability_impact: “”
  exposure: “”
  authentication_required: “”
  required_privileges: “”
  business_impact: “”
  justification: “”

review:
  reviewer: “”
  review_date: “”
  previous_severity: “”
  reassessment_reason: “”
  approval_status: “PENDING”
```

Do not populate assessment fields with assumptions.

—

## 20. Classification Review Checklist

### Finding identity

- [ ] Finding ID is recorded.
- [ ] Query ID is recorded.
- [ ] Affected component is identified.
- [ ] Source revision is recorded.

### Impact assessment

- [ ] Confidentiality impact is assessed.
- [ ] Integrity impact is assessed.
- [ ] Availability impact is assessed.
- [ ] Exploitability is assessed.
- [ ] Exposure is assessed.
- [ ] Authentication requirements are considered.
- [ ] Business impact is assessed.
- [ ] Existing controls are considered.

### Classification

- [ ] Organizational severity is assigned.
- [ ] Remediation priority is assigned separately.
- [ ] CodeQL metadata is reviewed.
- [ ] Security severity is justified where applicable.
- [ ] Precision is assessed independently.
- [ ] CWE mapping is relevant.
- [ ] Classification rationale is recorded.

### Governance

- [ ] Reviewer is identified.
- [ ] Reassessment requirements are documented.
- [ ] Risk acceptance is approved where applicable.
- [ ] Evidence is preserved.
- [ ] Final status is accurate.

—

## 21. Severity Reporting and Metrics

Security reports may include:

- Findings by severity.
- Findings by language.
- Findings by vulnerability category.
- Findings by application component.
- Open findings.
- Verified remediations.
- Accepted risks.
- Overdue findings.
- Reopened findings.
- Severity changes over time.

### 21.1 Metric integrity

Do not count:

- Suppressed findings as fixed.
- Accepted risks as remediated.
- Unverified changes as verified.
- Duplicate findings as independent vulnerabilities without justification.

### 21.2 Historical comparison

Comparisons must account for:

- Source changes.
- Query changes.
- Toolchain changes.
- Analysis coverage changes.
- Severity policy changes.
- Finding identity changes.

### 21.3 Reporting status

Clearly distinguish:

- Detected.
- Triaged.
- Confirmed.
- Remediation in progress.
- Fixed pending verification.
- Verified.
- Closed.
- Accepted risk.

—

## 22. Escalation and Incident Coordination

Escalate findings when:

- Critical exposure is identified.
- Active exploitation is suspected.
- Sensitive credentials may be compromised.
- Unauthorized production access is suspected.
- Confidential information may have been disclosed.
- Production integrity may be compromised.
- CI/CD compromise could affect release integrity.

Coordinate with incident response where the finding indicates a possible security incident.

A CodeQL finding alone does not establish that an incident has occurred.

—

## 23. Evidence Requirements

Maintain supporting evidence for material severity decisions.

Recommended evidence:

- Original security finding.
- Query metadata.
- Source and sink analysis.
- Impact assessment.
- Exploitability rationale.
- Severity decision.
- SARIF report.
- Remediation record.
- Review approval.
- Risk acceptance record where applicable.

Evidence must be traceable, protected and free from unnecessary secrets or sensitive personal information.

—

## 24. Governance

**Owner:** MedOrbits Global Security Engineering  
**Policy:** MO-CODEQL-SEVERITY-001  
**Version:** 1.0.0  
**Classification:** Application Security  
**Status:** Maintained

All security findings must be classified according to this standard.

Severity decisions must be evidence-based, consistent and independently reviewable.

Organizational severity, CodeQL metadata, SARIF reporting and remediation priority must remain distinguishable.

No finding may be downgraded or marked resolved without an appropriate technical justification.

—

## 25. References

Use recognized standards and official technical documentation.

- CodeQL documentation: https://codeql.github.com/docs/
- CodeQL query metadata: https://codeql.github.com/docs/writing-codeql-queries/metadata-for-codeql-queries/
- SARIF specification 2.1.0: https://docs.oasis-open.org/sarif/sarif/v2.1.0/sarif-v2.1.0.html
- Common Vulnerability Scoring System (CVSS): https://www.first.org/cvss/
- Common Weakness Enumeration (CWE): https://cwe.mitre.org/
- OWASP Top 10: https://owasp.org/www-project-top-ten/
- NIST Secure Software Development Framework: https://csrc.nist.gov/Projects/ssdf

Use the applicable version of each external standard when conducting an assessment.

—

**MEDORBITS GLOBAL SECURITY ENGINEERING**

*Classify consistently. Prioritize intelligently. Remediate responsibly.*
