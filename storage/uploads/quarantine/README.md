# MedOrbits Global — Security Quarantine Storage

**Version:** 1.0.0  
**Policy ID:** MO-STORAGE-QUARANTINE-001  
**Directory:** `/storage/uploads/quarantine/`  
**Classification:** Highly Restricted / Confidential  
**Storage Model:** Private Isolated Encrypted Filesystem  
**Status:** Production Architecture Specification

—

## 1. Purpose

This directory isolates suspicious, infected, malformed or untrusted files detected during MedOrbits Global upload processing.

Quarantined files must never become available to applicants, candidates, institutions or ordinary application services until an authorized security workflow explicitly approves their release.

## 2. Quarantine Reasons

| Reason | Description |
|—|—|
| Malware | Virus or malware detected |
| Signature | Suspicious file signature |
| Format | Malformed or unsupported content |
| MIME mismatch | Extension and actual content mismatch |
| Integrity | Checksum or file integrity failure |
| Policy violation | Upload violates security rules |
| Scanner error | Security scanning could not complete |
| Manual review | Security officer requested investigation |

## 3. Storage Structure

```text
quarantine/
├── README.md
├── .gitkeep
├── incoming/
├── malware/
├── suspicious/
├── scanner-errors/
├── manual-review/
└── released/
```

Runtime files must remain outside source control.

## 4. Storage Rules

- Store files outside the public web root.
- Disable public access and directory listing.
- Restrict access to authorized security services.
- Generate random server-side filenames.
- Preserve original filenames only in protected metadata.
- Encrypt stored files using managed encryption keys.
- Isolate quarantine from permanent document storage.
- Prevent execution, preview and ordinary download.
- Prevent path traversal and symbolic-link attacks.
- Preserve required evidence and scan metadata.

**Default security controls:**

| Setting | Requirement |
|—|—|
| Public access | Disabled |
| Applicant access | Denied |
| Ordinary staff access | Denied |
| Malware scanning | Required |
| Encryption | AES-256-GCM |
| Checksum | SHA-256 |
| Release | Authorized approval only |
| Retention | Dedicated security policy |

## 5. Security and Access Control

Access requires authenticated, explicitly authorized security services.

| Role | Permitted access |
|—|—|
| Malware scanner | Automated scan operations |
| Security officer | Review assigned quarantine cases |
| Security administrator | Manage authorized quarantine actions |
| Compliance officer | Review audit and retention records |
| System service | Execute approved quarantine workflows |

Enforce:

- Least-privilege access.
- Role-based and attribute-based authorization.
- Case-level access restrictions.
- Immutable security audit records.
- Separation of investigation and release permissions.
- Explicit approval before releasing quarantined files.

Applicants and ordinary application officers must not access quarantine storage.

## 6. Quarantine Lifecycle

1. Receive uploaded file in temporary storage.
2. Perform file validation and security scanning.
3. Detect suspicious, infected or unsafe content.
4. Block normal document availability.
5. Isolate the file in quarantine.
6. Generate a quarantine case reference.
7. Record scan results and detection reason.
8. Notify the authorized security workflow.
9. Perform controlled investigation or rescan.
10. Approve secure release or authorized deletion.
11. Record the final action and audit event.

A scanner failure must be treated as an unsuccessful security check, not as a clean result.

## 7. Quarantine Metadata

Maintain:

- Quarantine ID.
- Original document and upload references.
- Applicant or application reference where applicable.
- Generated quarantine filename.
- Private storage key.
- Detection reason.
- MIME type and file size.
- SHA-256 checksum.
- Malware scanner and engine version.
- Scan timestamp and result.
- Security case reference.
- Reviewer ID and decision.
- Release or deletion timestamp.
- Retention policy and audit history.

Avoid storing unnecessary sensitive information in quarantine metadata.

## 8. File Release Policy

Release is permitted only after:

- The security issue has been investigated.
- Required rescan or validation succeeds.
- File integrity has been verified.
- An authorized reviewer approves the release.
- The destination storage workflow accepts the file.
- The release event is recorded.

Released files must pass the normal document upload pipeline again.

Do not directly expose or move quarantined content into public or permanent storage without validation.

## 9. Deletion and Retention

Quarantine retention must follow a dedicated security retention policy.

Support:

- Time-based retention.
- Security investigation holds.
- Legal holds.
- Authorized deletion.
- Secure deletion workflows.
- Deletion audit records.
- Incident evidence preservation.

Do not apply ordinary temporary-upload cleanup rules to quarantine evidence.

## 10. Monitoring and Alerts

Monitor:

- Malware detection events.
- Quarantine volume.
- Scanner failures.
- Repeated malicious upload attempts.
- Unauthorized access attempts.
- Unresolved quarantine cases.
- Retention expiry.
- Cleanup failures.
- Storage capacity.

Alert authorized security personnel when critical events occur.

## 11. Backup and Recovery

- Protect quarantine backups separately.
- Encrypt backups.
- Restrict backup access.
- Preserve required incident evidence.
- Verify backup integrity.
- Test restoration periodically.
- Apply equivalent restrictions to restored files.

## 12. Git Protection

Never commit:

- Malware samples.
- Infected or suspicious uploaded files.
- Quarantine evidence.
- Temporary scan artifacts.
- Applicant documents.
- Encryption keys, credentials or access tokens.

Only approved documentation and placeholder files belong in Git.

## 13. Implementation Requirements

The backend and security infrastructure must implement:

- Malware scanning integration.
- Private quarantine isolation.
- Secure file movement.
- File signature validation.
- SHA-256 integrity verification.
- KMS-backed encryption.
- Case-level access control.
- Security investigation workflow.
- Authorized release and deletion.
- Audit logging.
- Dedicated retention enforcement.
- Monitoring and alerting.

Configuration and documentation alone do not enforce these controls.

## 14. Production Checklist

- [ ] Private quarantine storage configured.
- [ ] Public access disabled.
- [ ] Applicant access denied.
- [ ] Ordinary staff access denied.
- [ ] Security service permissions restricted.
- [ ] Malware scanner integrated.
- [ ] Scanner failure handled securely.
- [ ] Quarantine isolation tested.
- [ ] Encryption and key management integrated.
- [ ] SHA-256 verification enabled.
- [ ] Release approval workflow implemented.
- [ ] Released files revalidated.
- [ ] Security audit logging enabled.
- [ ] Dedicated retention policy configured.
- [ ] Incident evidence preservation tested.
- [ ] Monitoring and alerts enabled.
- [ ] Git ignore rules verified.

—

**MedOrbits Global**  
Private Security Quarantine Storage  
**Policy:** MO-STORAGE-QUARANTINE-001  
**Classification:** Highly Restricted / Confidential
