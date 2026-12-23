# MedOrbits Global — Employment Document Storage

**Version:** 1.0.0  
**Policy ID:** MO-STORAGE-EMPLOYMENT-001  
**Directory:** `/storage/uploads/documents/employment/`  
**Classification:** Restricted / Confidential  
**Storage Model:** Private Filesystem  
**Status:** Production Architecture Specification

—

## 1. Purpose

This directory stores employment-related documents for candidate profiles, job applications, recruitment, employment verification and onboarding.

## 2. Document Categories

| Category | Document examples |
|—|—|
| Resume | CV, professional resume |
| Experience | Experience and employment certificates |
| Employment | Offer, appointment and joining letters |
| Separation | Relieving and resignation letters |
| Compensation | Salary slips and compensation statements |
| Qualification | Skill, training and professional certificates |
| Verification | Background and reference verification |
| Authorization | Work permits and authorization documents |
| Other | Additional employment records |

Document requirements depend on the employer, role, jurisdiction and recruitment workflow.

## 3. Storage Structure

```text
employment/
├── README.md
├── .gitkeep
├── employment-document-types.json
├── employment-document.schema.json
├── employment-security.config.json
├── employment-storage.config.json
└── employment-upload.config.json
```

Runtime files must be stored separately from tracked source files.

## 4. Storage Rules

- Keep storage outside the public web root.
- Disable public access and directory listing.
- Generate random server-side filenames.
- Preserve original filenames only in protected metadata.
- Store files using private storage keys.
- Use encrypted storage and managed encryption keys.
- Calculate and verify SHA-256 checksums.
- Use atomic writes and prevent partial document availability.
- Keep temporary and quarantined files isolated.

**Default upload limits:**

| Setting | Value |
|—|—|
| Maximum file size | 10 MB |
| Allowed formats | PDF, JPG, JPEG, PNG |
| Malware scanning | Required |
| Encryption | AES-256-GCM |
| Checksum | SHA-256 |

## 5. Security and Access Control

All access requires authentication and server-side authorization.

| Role | Permitted access |
|—|—|
| Candidate | Manage own authorized documents |
| Recruiter | Access assigned candidate records |
| Employer admin | Access authorized recruitment records |
| Verification officer | Review assigned documents |
| Compliance officer | Review audit and retention records |
| System admin | Manage security configuration |

Enforce applicant ownership, employer boundaries and assignment-based access. Never rely solely on client-supplied identifiers.

## 6. Upload Lifecycle

1. Authenticate the user.
2. Verify document ownership and permissions.
3. Validate upload size and request fields.
4. Validate extension, MIME type and file signature.
5. Store temporarily in private storage.
6. Calculate SHA-256 checksum.
7. Scan for malware.
8. Encrypt the document.
9. Commit to permanent private storage.
10. Persist validated metadata.
11. Record the audit event.
12. Mark the document available.

Any security or processing failure must prevent public or user-facing availability.

## 7. Document Metadata

Each document should maintain:

- Document ID and document type.
- Candidate and application references.
- Original and generated filenames.
- Private storage key.
- MIME type, extension and file size.
- SHA-256 checksum.
- Upload timestamp and uploader ID.
- Processing and verification statuses.
- Encryption and malware scan results.
- Document version and replacement reference.
- Retention policy and audit history.

## 8. Verification Status

Supported statuses:

- `not_reviewed`
- `under_review`
- `verified`
- `rejected`
- `correction_required`

Verification must record the reviewing officer, timestamp and reason where applicable.

## 9. Download and Access

- Authorize every download request.
- Verify candidate and employer access scope.
- Use controlled download endpoints.
- Use short-lived access links where applicable.
- Prevent public caching.
- Record access and download events.
- Never expose physical filesystem paths.

## 10. Retention and Deletion

Retention must follow the central MedOrbits retention policy and applicable legal requirements.

Support:

- Retention expiry.
- Legal holds.
- Authorized deletion.
- Secure deletion workflows.
- Deletion audit records.
- Backup lifecycle management.

Do not automatically delete documents solely based on this README.

## 11. Backup and Recovery

- Encrypt backups.
- Protect backup credentials separately.
- Include required document metadata.
- Verify backup integrity.
- Test restoration periodically.
- Restrict backup access to authorized services.

## 12. Git Protection

Only approved source files and placeholders belong in Git.

Never commit:

- Candidate resumes or identity documents.
- Employment contracts or salary slips.
- Background verification reports.
- Uploaded documents or temporary files.
- Encryption keys, credentials or access tokens.

## 13. Implementation Requirements

The backend must implement:

- Authentication and RBAC/ABAC.
- Candidate and employer data isolation.
- Multipart upload validation.
- Malware scanning and quarantine.
- KMS-backed encryption.
- Integrity verification.
- Secure download authorization.
- Audit logging.
- Central retention enforcement.
- Backup and recovery procedures.

Configuration files describe required controls; they do not enforce them without backend and infrastructure implementation.

## 14. Production Checklist

- [ ] Private storage configured.
- [ ] Public access disabled.
- [ ] File permissions restricted.
- [ ] Upload limits enforced.
- [ ] File signatures validated.
- [ ] Malware scanner integrated.
- [ ] Encryption and key management integrated.
- [ ] SHA-256 verification enabled.
- [ ] Candidate and employer authorization tested.
- [ ] Secure download endpoint implemented.
- [ ] Audit logging enabled.
- [ ] Retention and legal-hold workflows integrated.
- [ ] Backup and restoration tested.
- [ ] Git ignore rules verified.

—

**MedOrbits Global**  
Private Employment Document Storage  
**Policy:** MO-STORAGE-EMPLOYMENT-001  
**Classification:** Restricted / Confidential
