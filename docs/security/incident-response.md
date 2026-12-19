# MedOrbits Global — Security Incident Response Plan

**Document:** `docs/security/incident-response.md`  
**Project:** MedOrbits Global  
**Version:** 1.0.0  
**Classification:** Internal — Confidential  
**Status:** Proposed operational policy  
**Owner:** Security / Platform Operations Team

—

## 1. Purpose

This document defines the procedures for identifying, reporting, investigating, containing, and recovering from security incidents affecting MedOrbits Global.

The objectives are to:

- Protect user accounts and personal information.
- Prevent unauthorized access to application systems.
- Minimize disruption to business operations.
- Protect admission applications and uploaded documents.
- Preserve evidence for investigation.
- Establish clear incident ownership and escalation.
- Restore affected services securely.
- Prevent recurrence through corrective actions.

This plan applies to production systems and any development, staging, or administrative environment that handles production credentials, sensitive information, or connected production services.

**Implementation status:** This document defines the proposed response process. Actual monitoring, alerting, security tooling, and incident contacts must be configured and verified separately.

## 2. Scope

Security incidents may involve:

| Area | Examples |
|—|—|
| Authentication | Account compromise, session theft, credential exposure |
| Authorization | Privilege escalation, unauthorized administrative access |
| Database | Data exposure, unauthorized modification, destructive queries |
| File storage | Private document exposure, malicious uploads |
| API | Injection, abuse, unauthorized access, excessive requests |
| Infrastructure | Server compromise, exposed services, cloud account compromise |
| Source code | Leaked secrets, malicious commits, compromised dependencies |
| Payments | Suspicious transactions, webhook manipulation, credential compromise |
| Email and notifications | Phishing, account takeover, message abuse |
| Third-party integrations | Provider compromise, exposed integration credentials |
| Availability | Denial of service, ransomware, destructive attacks |

## 3. Security Incident Definition

A security incident is an event that compromises, or may compromise:

- Confidentiality.
- Integrity.
- Availability.
- Authentication.
- Authorization.
- Accountability.
- Privacy of user information.

Examples include:

- Unauthorized access to applicant records.
- Exposure of identity or academic documents.
- Compromised administrator credentials.
- Database manipulation.
- Malicious code execution.
- Ransomware.
- Exposed API keys.
- Unauthorized changes to payment records.
- Unauthorized access to private storage.
- Suspicious deployment or repository activity.

A security alert is not automatically a confirmed incident. Alerts must be assessed and classified.

## 4. Incident Response Principles

All incident handling must follow these principles:

1. Protect people and sensitive information first.
2. Contain the incident before attempting routine recovery.
3. Preserve evidence whenever practical.
4. Restrict access using least privilege.
5. Avoid unnecessary exposure of personal data.
6. Use verified communication channels.
7. Record decisions and response actions.
8. Restore services only after security validation.
9. Follow applicable legal and regulatory obligations.
10. Review incidents to improve controls.

Do not delete logs, overwrite evidence, or publicly disclose unverified incident details.

## 5. Incident Severity Classification

Every confirmed or suspected incident must receive a severity classification.

| Severity | Classification | Example |
|—|—|—|
| SEV-1 | Critical | Confirmed large-scale sensitive-data exposure, active ransomware, production administrator compromise |
| SEV-2 | High | Unauthorized access to private records, database compromise, exposed privileged credentials |
| SEV-3 | Medium | Limited account compromise, suspicious API activity, isolated security-control failure |
| SEV-4 | Low | Blocked attack attempt, minor configuration weakness, non-sensitive policy violation |

Severity must consider:

- Number of affected users.
- Sensitivity of exposed information.
- Whether unauthorized access is confirmed.
- Whether the incident is ongoing.
- Business and service impact.
- Risk of further compromise.
- Legal and regulatory implications.

An incident may be reclassified as new evidence becomes available.

## 6. Incident Response Lifecycle

The incident response lifecycle consists of six phases:

1. Preparation.
2. Detection and reporting.
3. Assessment and classification.
4. Containment and investigation.
5. Eradication and recovery.
6. Post-incident review.

```mermaid
flowchart TD
    A[“Preparation”] —> B[“Detection and Reporting”]
    B —> C[“Assessment and Classification”]
    C —> D[“Containment”]
    D —> E[“Investigation”]
    E —> F[“Eradication”]
    F —> G[“Recovery and Validation”]
    G —> H[“Post-Incident Review”]
    H —> I[“Corrective Actions”]
```

## 7. Phase 1 — Preparation

Preparation must be completed before an incident occurs.

### 7.1 Required Preparations

- Maintain an inventory of production systems.
- Maintain an inventory of privileged accounts.
- Document critical application dependencies.
- Establish secure administrator access.
- Configure application and infrastructure logging.
- Enable appropriate authentication controls.
- Maintain tested backup and recovery procedures.
- Establish an incident reporting channel.
- Maintain emergency contact information.
- Document third-party provider escalation procedures.
- Conduct periodic incident response exercises.

### 7.2 Important Security Assets

Prioritize protection of:

- Database credentials.
- Administrator accounts.
- Session and signing secrets.
- API keys.
- Payment integration credentials.
- Private document storage.
- Encryption keys.
- Source code repositories.
- Deployment credentials.
- Backup storage.

### 7.3 Incident Response Team

Assign the following responsibilities:

| Role | Responsibility |
|—|—|
| Incident Commander | Coordinates response and decisions |
| Security Lead | Directs investigation and containment |
| Platform Administrator | Handles infrastructure and access |
| Database Administrator | Investigates database impact |
| Application Lead | Reviews application and API security |
| Communications Lead | Coordinates approved communications |
| Legal / Compliance Contact | Evaluates notification obligations |
| Business Owner | Approves business-impact decisions |

One person may perform multiple roles in a small organization. Critical actions should receive independent review wherever practical.

## 8. Phase 2 — Detection and Reporting

### 8.1 Detection Sources

Security incidents may be identified through:

- Application logs.
- Authentication logs.
- API monitoring.
- Database activity monitoring.
- Cloud provider alerts.
- Hosting provider notifications.
- Repository security alerts.
- Dependency vulnerability scanning.
- User reports.
- Employee reports.
- Payment provider alerts.
- Malware detection systems.
- External security researchers.

### 8.2 Reporting Requirements

Anyone identifying a suspected incident should report it immediately through an approved internal channel.

The report should include:

- Date and time detected.
- Affected service or system.
- Description of observed activity.
- Relevant error or event identifiers.
- Suspected impact.
- Whether the activity is ongoing.
- Actions already taken.
- Available evidence references.

Do not include passwords, API secrets, full identity documents, or unnecessary personal information in incident reports.

### 8.3 Initial Detection Checklist

- [ ] Identify the affected service.
- [ ] Record detection time.
- [ ] Preserve relevant alert references.
- [ ] Identify suspicious accounts or operations.
- [ ] Check whether activity is ongoing.
- [ ] Notify the incident owner.
- [ ] Avoid unapproved system modifications.

## 9. Phase 3 — Assessment and Classification

The incident owner must establish the initial facts.

### 9.1 Assessment Questions

1. What system or resource is affected?
2. Is the incident confirmed or suspected?
3. Is unauthorized access ongoing?
4. What information may be affected?
5. Are credentials or encryption keys compromised?
6. Are production services available?
7. Are backups and recovery systems affected?
8. Are external providers involved?
9. Is there a potential legal notification obligation?
10. What immediate containment actions are required?

### 9.2 Incident Record

Every confirmed incident should receive a unique identifier.

Recommended record structure:

```json
{
  “incidentId”: “SEC-YYYY-NNNN”,
  “title”: “Incident summary”,
  “severity”: “SEV-3”,
  “status”: “investigating”,
  “detectedAt”: null,
  “reportedAt”: null,
  “incidentOwner”: null,
  “affectedSystems”: [],
  “suspectedImpact”: null,
  “confirmedImpact”: null,
  “containmentActions”: [],
  “evidenceReferences”: [],
  “notificationAssessment”: “pending”,
  “recoveryStatus”: “not_started”,
  “closedAt”: null
}
```

This is a documentation example, not a production database schema. Incident records must be stored in an access-controlled system.

## 10. Phase 4 — Containment

Containment aims to stop the incident from spreading or causing additional damage.

Containment decisions must consider evidence preservation and service availability.

### 10.1 Account Compromise

Potential actions:

- Disable or suspend compromised accounts.
- Revoke active sessions and refresh tokens.
- Rotate affected credentials.
- Require secure reauthentication.
- Review recent account activity.
- Check for privilege escalation.
- Review account recovery settings.

### 10.2 Exposed Credentials

Potential actions:

- Revoke exposed API keys.
- Rotate database credentials.
- Rotate deployment credentials.
- Replace compromised session secrets.
- Review access logs for misuse.
- Check whether the exposed credential was reused elsewhere.

Do not merely remove a secret from the latest source-code revision. Review repository history and revoke the compromised credential.

### 10.3 Database Compromise

Potential actions:

- Restrict affected database accounts.
- Disable suspicious access paths.
- Preserve database and application logs.
- Stop unsafe automated jobs.
- Identify unauthorized queries and modifications.
- Protect verified recovery copies.
- Coordinate restoration with the database administrator.

Avoid destructive recovery operations before evidence and recovery requirements have been assessed.

### 10.4 Document Exposure

Potential actions:

- Disable affected public access paths.
- Revoke exposed download links or tokens.
- Restrict affected storage permissions.
- Identify affected document records.
- Review download and access logs.
- Preserve relevant evidence.
- Assess the scope of possible personal-data exposure.

### 10.5 Malicious or Compromised Deployment

Potential actions:

- Pause deployments.
- Restrict deployment credentials.
- Isolate affected services.
- Preserve release and repository history.
- Identify unauthorized changes.
- Verify trusted source-code revisions.
- Restore only from trusted artifacts.

### 10.6 Denial of Service

Potential actions:

- Activate approved rate limits.
- Apply provider-supported traffic protection.
- Restrict abusive traffic patterns.
- Protect critical API endpoints.
- Monitor infrastructure capacity.
- Coordinate with the hosting provider.

Do not introduce broad access restrictions without considering legitimate user workflows.

## 11. Phase 5 — Investigation and Evidence Preservation

Investigation must establish what happened, how it happened, and what was affected.

### 11.1 Evidence Sources

Relevant evidence may include:

- Authentication records.
- Application logs.
- API request logs.
- Database audit logs.
- Storage access logs.
- Repository history.
- Deployment logs.
- Cloud provider audit records.
- Network security events.
- User reports.
- Malware detection results.

### 11.2 Evidence Handling

- Preserve original evidence where practical.
- Record collection time and source.
- Restrict access to evidence.
- Use checksums to detect unintended modification.
- Maintain an evidence access log.
- Preserve relevant timestamps and time zones.
- Avoid collecting unrelated personal information.
- Document evidence transfers.

### 11.3 Investigation Record

Maintain:

| Field | Description |
|—|—|
| Evidence ID | Unique evidence identifier |
| Incident ID | Associated incident |
| Source | Originating system |
| Collected at | Collection timestamp |
| Collected by | Authorized person |
| Integrity value | Checksum, where applicable |
| Storage reference | Restricted evidence location |
| Access history | Evidence access record |
| Notes | Relevant observations |

Never place secrets or sensitive document contents directly in ordinary investigation notes.

## 12. Phase 6 — Eradication and Recovery

Eradication removes the cause of the incident.

Potential actions include:

- Remove malicious files or processes.
- Correct vulnerable application code.
- Patch affected dependencies.
- Rebuild compromised systems from trusted artifacts.
- Rotate compromised credentials.
- Correct authorization weaknesses.
- Remove unauthorized accounts.
- Restore verified data.
- Re-establish secure network and storage policies.

### 12.1 Recovery Requirements

Before restoring normal operations:

- Confirm the threat has been contained.
- Verify the recovery source.
- Validate backup integrity.
- Review restored configuration.
- Rotate affected secrets.
- Confirm access permissions.
- Validate database consistency.
- Test document access controls.
- Run application health checks.
- Monitor for repeated suspicious activity.

### 12.2 Recovery Approval

Production recovery should be approved by the incident commander and relevant technical owner.

For SEV-1 and SEV-2 incidents, require an additional security review before reopening affected sensitive workflows wherever practical.

## 13. Communication and Escalation

Incident communication must be accurate, timely, and controlled.

### 13.1 Internal Communication

Notify the appropriate incident response roles based on severity.

| Severity | Internal escalation |
|—|—|
| SEV-1 | Immediate incident command and management escalation |
| SEV-2 | Immediate security and technical leadership escalation |
| SEV-3 | Assigned security and application owner |
| SEV-4 | Relevant technical owner through normal reporting |

These are proposed internal escalation levels. Actual response-time commitments must be approved and operationalized.

### 13.2 External Communication

External communication may involve:

- Affected users.
- Hosting providers.
- Database or storage providers.
- Payment providers.
- Relevant authorities.
- Legal representatives.
- Other affected organizations.

Only authorized personnel may issue formal incident notifications.

Communications must:

- Use verified facts.
- Avoid unsupported claims.
- Explain relevant user actions where necessary.
- Avoid exposing other users’ information.
- Follow applicable legal and contractual obligations.

### 13.3 Regulatory and Privacy Assessment

Where personal data may have been compromised, assess applicable Indian legal and regulatory requirements, including relevant provisions of the Digital Personal Data Protection Act, 2023, rules and commencement notifications in force, and other applicable sector-specific obligations.

The assessment must establish:

- Whether personal data was involved.
- Whether unauthorized access or disclosure occurred.
- The categories of affected information.
- The number and categories of affected individuals, where ascertainable.
- Applicable notification requirements and deadlines.
- Required communications and records.
- Whether law enforcement or another authority should be contacted.

Do not assume that every security alert automatically creates a statutory notification obligation. Obtain qualified legal advice where required.

## 14. Incident-Specific Response Playbooks

### 14.1 User Account Takeover

1. Confirm suspicious account activity.
2. Suspend affected sessions.
3. Secure the account.
4. Reset credentials through a verified process.
5. Review profile and application changes.
6. Identify affected personal information.
7. Notify the user where appropriate.
8. Monitor for repeated access attempts.

### 14.2 Applicant Document Exposure

1. Restrict the affected document access path.
2. Identify exposed document references.
3. Determine whether access was public or unauthorized.
4. Review storage and download logs.
5. Identify affected applicants.
6. Preserve evidence.
7. Restore appropriate access restrictions.
8. Complete the privacy notification assessment.

### 14.3 Payment Security Incident

1. Contact the payment provider through a verified channel.
2. Identify affected transactions and credentials.
3. Preserve transaction and webhook records.
4. Disable compromised integration credentials.
5. Validate webhook signatures and event processing.
6. Reconcile transaction records.
7. Investigate unauthorized payment modifications.
8. Restore the integration after validation.

### 14.4 Repository Secret Exposure

1. Identify the exposed secret.
2. Revoke or rotate it immediately.
3. Review repository access history.
4. Inspect affected commits and branches.
5. Review build and deployment logs.
6. Identify downstream systems using the secret.
7. Replace affected credentials.
8. Remove the secret from repository history where appropriate.
9. Add preventive secret-scanning controls.

### 14.5 Dependency or Supply-Chain Compromise

1. Identify the affected package and version.
2. Determine which application releases use it.
3. Assess exploitability and exposure.
4. Restrict affected functionality if necessary.
5. Replace or patch the dependency.
6. Rebuild from trusted sources.
7. Review release artifacts.
8. Validate application behavior before deployment.

## 15. Incident Response Metrics

Track the following metrics:

| Metric | Purpose |
|—|—|
| Mean Time to Detect (MTTD) | Measures detection effectiveness |
| Mean Time to Acknowledge (MTTA) | Measures response acknowledgement |
| Mean Time to Contain (MTTC) | Measures containment speed |
| Mean Time to Recover (MTTR) | Measures recovery performance |
| Incident recurrence rate | Measures corrective-action effectiveness |
| Backup restoration success rate | Measures recovery readiness |
| Open corrective actions | Measures remediation backlog |
| Security alert false-positive rate | Measures detection quality |

Metrics must be interpreted alongside incident severity and business impact.

## 16. Post-Incident Review

Every SEV-1 and SEV-2 incident requires a formal post-incident review.

SEV-3 incidents should receive a review proportionate to their impact.

### 16.1 Review Questions

- What happened?
- When was the incident detected?
- What was the root cause?
- Which security controls failed or were missing?
- What information or systems were affected?
- How effective was containment?
- Was recovery completed within the approved objectives?
- Were notification obligations assessed?
- What should be improved?
- Which corrective actions remain open?

### 16.2 Corrective Action Register

| Field | Description |
|—|—|
| Action ID | Unique corrective-action identifier |
| Incident ID | Related incident |
| Finding | Identified weakness |
| Action | Required remediation |
| Owner | Responsible person |
| Priority | Critical, high, medium, or low |
| Due date | Approved completion date |
| Status | Open, in progress, blocked, completed |
| Verification | Evidence that remediation works |

Corrective actions must have owners and be tracked until closure.

## 17. Incident Closure

An incident may be closed when:

- The incident is contained.
- The root cause is understood sufficiently for the incident classification.
- Required recovery has been completed.
- Affected services have been validated.
- Relevant stakeholders have been informed.
- Legal and privacy assessments have been recorded.
- Evidence has been secured.
- Corrective actions have been assigned.
- The incident commander approves closure.

Closing an incident does not mean all long-term corrective actions are complete. Those actions must remain tracked separately.

## 18. Incident Response Checklist

### Detection

- [ ] Alert or report received.
- [ ] Incident identifier assigned.
- [ ] Detection time recorded.
- [ ] Affected systems identified.
- [ ] Incident owner assigned.

### Assessment

- [ ] Severity classified.
- [ ] Business impact assessed.
- [ ] Personal-data impact assessed.
- [ ] Ongoing threat assessed.
- [ ] Escalation completed.

### Containment

- [ ] Compromised accounts restricted.
- [ ] Exposed credentials rotated.
- [ ] Affected services isolated where necessary.
- [ ] Unauthorized access paths blocked.
- [ ] Evidence preserved.

### Recovery

- [ ] Root cause addressed.
- [ ] Trusted recovery source verified.
- [ ] Services restored.
- [ ] Access permissions validated.
- [ ] Monitoring enabled.
- [ ] Recovery approved.

### Closure

- [ ] Incident report completed.
- [ ] Notification assessment recorded.
- [ ] Post-incident review completed where required.
- [ ] Corrective actions assigned.
- [ ] Closure approved.

## 19. Training and Testing

The incident response process must be tested through periodic exercises.

Recommended exercises:

- Compromised administrator account.
- Exposed API credential.
- Unauthorized applicant document access.
- Database corruption.
- Malicious deployment.
- Ransomware recovery.
- Payment integration compromise.
- Third-party service compromise.

Exercises should be conducted in controlled environments and must not expose production user data.

Record:

- Exercise date.
- Scenario.
- Participants.
- Expected response.
- Observed response.
- Identified weaknesses.
- Corrective actions.

## 20. Related Documentation

| Document | Purpose |
|—|—|
| `docs/security/backup-recovery.md` | Backup and disaster recovery |
| `docs/architecture/overview.md` | System architecture |
| `docs/architecture/data-flow.md` | Data-flow documentation |
| `docs/architecture/folder-structure.md` | Repository organization |
| `docs/api/README.md` | API documentation standards |
| `docs/api/openapi.yaml` | API contract |
| `docs/architecture/README.md` | Architecture documentation index |

## 21. Policy Review

Review this document:

- At least annually.
- After every SEV-1 or SEV-2 incident.
- After significant infrastructure changes.
- After major authentication or authorization changes.
- After changes to applicable privacy requirements.
- After disaster-recovery exercises reveal weaknesses.

All revisions must be version-controlled and approved by the responsible owner.

## 22. Definition of Done

The incident response plan is operational only when:

1. Incident response roles are assigned.
2. Reporting channels are available.
3. Severity classifications are approved.
4. Monitoring and alerting are configured.
5. Evidence preservation procedures exist.
6. Credential revocation procedures are tested.
7. Recovery procedures are documented.
8. External escalation contacts are available.
9. Privacy and legal escalation procedures are defined.
10. Incident exercises have been completed.
11. Corrective actions are tracked.
12. The plan is reviewed periodically.

—

**Security principle:** Every security incident must be handled through a documented, accountable, evidence-preserving process. Protect users, contain the threat, restore services securely, and address the underlying weakness before closing the incident.
