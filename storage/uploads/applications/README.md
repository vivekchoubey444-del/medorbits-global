# MedOrbits Global — Application Upload Storage

**Version:** 1.0.0  
**Policy ID:** MO-STORAGE-APPLICATIONS-001  
**Directory:** `/storage/uploads/applications/`  
**Classification:** Restricted / Confidential  
**Storage Model:** Private Encrypted Filesystem  
**Status:** Production Architecture Specification

—

## 1. Purpose

This directory stores application-related uploads submitted through MedOrbits Global admission, education, recruitment, scholarship, internship and consultancy workflows.

It provides controlled storage for application attachments and supporting records.

## 2. Application Categories

| Category | Document examples |
|—|—|
| Admission | Student admission applications |
| Education | Course and college applications |
| Scholarship | Scholarship applications and supporting records |
| Employment | Recruitment and job applications |
| Internship | Internship applications |
| Counselling | Counselling application attachments |
| Supporting | Additional application documents |
| Other | Approved application records |

Each application must be associated with an authorized user and relevant workflow.

## 3. Storage Structure

```text id=“a2b8qx”
applications/
├── README.md
├── .gitkeep
├── application-upload.config.json
├── application-storage.config.json
├── application-security.config.json
└── application-document.schema.json
```

Runtime application files must remain outside source control.

## 4. Storage Rules

- Store files outside the public web root.
- Disable public access and directory listing.
- Generate random server-side filenames.
- Preserve original filenames only in protected metadata.
- Use private storage keys.
- Encrypt stored files using managed encryption keys.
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

All access requires authentication and server-side authorization.

| Role | Permitted access |
|—|—|
| Applicant | Create and manage own authorized applications |
| Application officer | Review assigned applications |
| Admission officer | Access authorized admission applications |
| Recruitment officer | Access authorized job applications |
| Institution admin | Access authorized institutional applications |
| Compliance officer | Review audit and retention records |
| System admin | Manage security configuration |

Enforce:

- Applicant ownership verification.
- Role-based and attribute-based access.
- Application-level authorization.
- Institution and workflow access boundaries.
- Least-privilege permissions.
- Server-side authorization for every download.

Never trust client-supplied user or application identifiers as proof of access.

## 6. Upload Lifecycle

1. Authenticate the user.
2. Verify application ownership and upload permissions.
3. Validate request fields and upload limits.
4. Validate extension, MIME type and file signature.
5. Store temporarily in private temporary storage.
6. Calculate SHA-256 checksum.
7. Scan for malware.
8. Encrypt the document.
9. Commit to permanent private storage.
10. Verify stored file integrity.
11. Persist validated metadata.
12. Record the audit event.
13. Mark the document available.

Any scanning, encryption, integrity or storage failure must prevent document availability.

## 7. Application Metadata

Maintain:

- Application ID and application type.
- Applicant or candidate reference.
- Course, institution or employer reference where applicable.
- Original and generated filenames.
- Private storage key.
- MIME type, extension and file size.
- SHA-256 checksum.
- Upload timestamp and uploader ID.
- Application and document statuses.
- Encryption and malware scan results.
- Document version and replacement reference.
- Retention policy and audit history.

Avoid storing unnecessary sensitive information in metadata.

## 8. Application Status

Suggested application workflow statuses:

- `draft`
- `submitted`
- `under_review`
- `correction_required`
- `approved`
- `rejected`
- `withdrawn`
- `closed`

Document verification status must remain separate from the overall application status.

## 9. Download and Access

- Authenticate every request.
- Recheck authorization for every application and attachment.
- Verify applicant, institution and workflow scope.
- Use controlled download endpoints.
- Use short-lived access links where applicable.
- Prevent public caching.
- Audit document views and downloads.
- Never expose physical filesystem paths.

## 10. Retention and Deletion

Retention must follow the central MedOrbits retention policy and applicable institutional and legal requirements.

Support:

- Retention expiry.
- Legal holds.
- Authorized deletion.
- Secure deletion workflows.
- Application withdrawal handling.
- Deletion audit records.
- Backup lifecycle management.

Do not automatically delete application records without checking retention and legal-hold requirements.

## 11. Backup and Recovery

- Encrypt backups.
- Restrict backup access.
- Store backup credentials separately.
- Verify backup integrity.
- Test restoration periodically.
- Apply equivalent access controls to restored records.

## 12. Git Protection

Never commit:

- Application forms containing personal information.
- Academic or identity attachments.
- Scholarship and employment application records.
- Uploaded files or temporary files.
- Encryption keys, credentials or access tokens.

Only approved source files, documentation and placeholders belong in Git.

## 13. Implementation Requirements

The backend must implement:

- Authentication and RBAC/ABAC.
- Applicant and application ownership checks.
- Institution and workflow access isolation.
- Secure multipart upload handling.
- File signature and content validation.
- Malware scanning and quarantine.
- KMS-backed encryption.
- SHA-256 integrity verification.
- Secure document downloads.
- Application and document status management.
- Audit logging.
- Central retention enforcement.
- Encrypted backup and recovery.

Configuration files describe required controls; they do not enforce them without backend and infrastructure implementation.

## 14. Production Checklist

- [ ] Private storage configured.
- [ ] Public access disabled.
- [ ] Filesystem permissions restricted.
- [ ] Upload limits enforced.
- [ ] File signatures validated.
- [ ] Malware scanner integrated.
- [ ] Encryption and key management integrated.
- [ ] SHA-256 verification enabled.
- [ ] Applicant access isolation tested.
- [ ] Application-level authorization tested.
- [ ] Institution access boundaries tested.
- [ ] Document and application statuses separated.
- [ ] Secure download endpoint implemented.
- [ ] Audit logging enabled.
- [ ] Retention and legal-hold workflows integrated.
- [ ] Backup restoration tested.
- [ ] Git ignore rules verified.

—

**MedOrbits Global**  
Private Application Upload Storage  
**Policy:** MO-STORAGE-APPLICATIONS-001  
**Classification:** Restricted / Confidential
