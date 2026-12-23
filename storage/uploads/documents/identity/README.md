# MedOrbits Global — Identity Document Storage

**Version:** 1.0.0  
**Policy ID:** MO-STORAGE-IDENTITY-001  
**Directory:** `/storage/uploads/documents/identity/`  
**Classification:** Highly Restricted / Confidential  
**Storage Model:** Private Encrypted Filesystem  
**Status:** Production Architecture Specification

—

## 1. Purpose

This directory stores identity documents required for applicant registration, admission verification, recruitment, onboarding and authorized account verification.

Identity documents contain sensitive personal information and require strict access, encryption and retention controls.

## 2. Document Categories

| Category | Document examples |
|—|—|
| Government identity | Government-issued identity documents |
| Aadhaar | Aadhaar-related documents |
| Tax identity | PAN and tax identity documents |
| Passport | Passport and visa documents |
| Voter identity | Voter identity card |
| Driving licence | Driving licence |
| Birth records | Birth and identity certificates |
| Nationality | Nationality and citizenship documents |
| Other | Approved identity verification records |

Only collect documents necessary for the relevant service and lawful purpose.

## 3. Storage Structure

```text
identity/
├── README.md
├── .gitkeep
├── identity-document-types.json
├── identity-document.schema.json
├── identity-security.config.json
├── identity-storage.config.json
└── identity-upload.config.json
```

Runtime documents must remain outside source control.

## 4. Storage Rules

- Store files outside the public web root.
- Disable public access and directory listing.
- Generate random server-side filenames.
- Preserve original filenames only in protected metadata.
- Use private storage keys.
- Encrypt documents at rest using managed keys.
- Calculate and verify SHA-256 checksums.
- Validate actual file signatures.
- Use atomic writes and prevent partial availability.
- Isolate temporary and quarantined files.

**Default upload limits:**

| Setting | Value |
|—|—|
| Maximum file size | 10 MB |
| Allowed formats | PDF, JPG, JPEG, PNG |
| Malware scanning | Required |
| Encryption | AES-256-GCM |
| Checksum | SHA-256 |

## 5. Security and Access Control

Identity documents require strict authentication and authorization.

| Role | Permitted access |
|—|—|
| Applicant | Manage own authorized documents |
| Verification officer | Review assigned identity records |
| Admission officer | Access authorized admission records |
| Recruitment officer | Access authorized candidate records |
| Compliance officer | Review audit and retention records |
| System admin | Manage security configuration |

Enforce:

- Applicant ownership verification.
- Role-based and attribute-based access.
- Application and service-level authorization.
- Least-privilege permissions.
- Access restrictions between unrelated applicants.
- Additional approval for sensitive administrative operations.

Never rely only on client-supplied applicant IDs.

## 6. Upload Lifecycle

1. Authenticate the user.
2. Verify identity document upload permissions.
3. Validate request fields and upload limits.
4. Validate extension, MIME type and file signature.
5. Store temporarily in private storage.
6. Calculate SHA-256 checksum.
7. Scan for malware.
8. Encrypt the document.
9. Commit to permanent private storage.
10. Persist validated metadata.
11. Record an audit event.
12. Mark the document available.

Any scanning, encryption, integrity or storage failure must prevent document availability.

## 7. Document Metadata

Maintain:

- Document ID and document type.
- Applicant and application references.
- Original and generated filenames.
- Private storage key.
- MIME type, extension and file size.
- SHA-256 checksum.
- Upload timestamp and uploader ID.
- Verification and processing status.
- Encryption and malware scan results.
- Document version and replacement reference.
- Retention policy and audit history.

Avoid placing full identity numbers or unnecessary personal details in metadata.

## 8. Verification Status

Supported statuses:

- `not_reviewed`
- `under_review`
- `verified`
- `rejected`
- `correction_required`

Record the reviewer, verification timestamp and reason where applicable.

A successful file upload does not establish that the identity document is authentic.

## 9. Privacy and Data Protection

- Collect only necessary identity information.
- Obtain appropriate consent where required.
- Mask sensitive identity numbers in user interfaces and logs.
- Do not expose identity document contents through public APIs.
- Restrict previews and downloads to authorized users.
- Never log document contents, passwords or full identity numbers.
- Apply applicable Indian privacy and data protection requirements.
- Maintain documented access and deletion procedures.

## 10. Download and Access

- Authenticate every request.
- Recheck authorization for every document.
- Verify applicant and application scope.
- Use controlled download endpoints.
- Use short-lived access links where applicable.
- Prevent public caching.
- Audit every view and download.
- Never expose physical filesystem paths.

## 11. Retention and Deletion

Retention must follow the central MedOrbits retention policy and applicable legal requirements.

Support:

- Retention expiry.
- Legal holds.
- Authorized deletion.
- Secure deletion workflows.
- Deletion audit records.
- Backup lifecycle management.

Do not automatically delete identity records without checking retention and legal-hold requirements.

## 12. Backup and Recovery

- Encrypt backups.
- Restrict backup access.
- Store backup credentials separately.
- Verify backup integrity.
- Test restoration periodically.
- Apply the same privacy and access restrictions to restored data.

## 13. Git Protection

Never commit:

- Identity document scans.
- Aadhaar, PAN or passport copies.
- Identity numbers or sensitive personal information.
- Uploaded files and temporary files.
- Encryption keys, credentials or access tokens.

Only approved configuration files and placeholders belong in Git.

## 14. Implementation Requirements

The backend must implement:

- Authentication and RBAC/ABAC.
- Applicant ownership verification.
- Secure multipart upload handling.
- File signature and content validation.
- Malware scanning and quarantine.
- KMS-backed encryption.
- SHA-256 integrity verification.
- Secure document preview and download.
- Sensitive data masking.
- Audit logging.
- Central retention enforcement.
- Encrypted backup and recovery.

Configuration files describe required controls; they do not enforce them without backend and infrastructure implementation.

## 15. Production Checklist

- [ ] Private storage configured.
- [ ] Public access disabled.
- [ ] Filesystem permissions restricted.
- [ ] Upload limits enforced.
- [ ] File signatures validated.
- [ ] Malware scanner integrated.
- [ ] Encryption and key management integrated.
- [ ] SHA-256 verification enabled.
- [ ] Applicant access isolation tested.
- [ ] Sensitive data masking implemented.
- [ ] Secure download endpoint implemented.
- [ ] Audit logging enabled.
- [ ] Retention and legal-hold workflows integrated.
- [ ] Backup restoration tested.
- [ ] Git ignore rules verified.

—

**MedOrbits Global**  
Private Identity Document Storage  
**Policy:** MO-STORAGE-IDENTITY-001  
**Classification:** Highly Restricted / Confidential
