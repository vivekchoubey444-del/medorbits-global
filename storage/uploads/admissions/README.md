# MedOrbits Global — Admission Upload Storage

**Version:** 1.0.0  
**Policy ID:** MO-STORAGE-ADMISSIONS-001  
**Directory:** `/storage/uploads/admissions/`  
**Classification:** Restricted / Confidential  
**Storage Model:** Private Encrypted Filesystem  
**Status:** Production Architecture Specification

—

## 1. Purpose

This directory stores admission-related uploads for student applications, college admissions, course selection, document verification, counselling and admission processing.

It provides a controlled upload area for admission workflows. Permanent document storage and temporary processing storage must follow their respective storage policies.

## 2. Document Categories

| Category | Document examples |
|—|—|
| Application | Admission application forms |
| Academic | Marksheets and certificates |
| Entrance | Entrance admit cards and scorecards |
| Identity | Approved identity documents |
| Domicile | Residence and domicile certificates |
| Eligibility | Eligibility and qualification evidence |
| Reservation | Category, EWS and other applicable certificates |
| Allotment | Seat allotment and admission offer letters |
| Payment | Fee receipts and payment evidence |
| Correspondence | Official admission communications |
| Supporting | Additional admission supporting records |

Requirements depend on the course, institution, admission authority and applicable admission year.

## 3. Storage Structure

```text
admissions/
├── README.md
├── .gitkeep
├── admission-upload.config.json
├── admission-storage.config.json
└── admission-security.config.json
```

Additional document catalogues and schemas should remain in the central document storage architecture where applicable.

Runtime uploads must never be committed to Git.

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
| Student / Applicant | Manage own authorized admission uploads |
| Admission officer | Review assigned applications |
| Counselling officer | Access authorized counselling records |
| Institution admin | Access authorized institutional records |
| Compliance officer | Review audit and retention records |
| System admin | Manage security configuration |

Enforce:

- Applicant ownership verification.
- Role-based and attribute-based access.
- Application and institution-level authorization.
- Least-privilege permissions.
- Server-side authorization for every download.

Never trust client-supplied applicant or application identifiers as proof of access.

## 6. Upload Lifecycle

1. Authenticate the user.
2. Verify applicant and application ownership.
3. Validate request fields and upload limits.
4. Validate extension, MIME type and file signature.
5. Store temporarily in private temporary storage.
6. Calculate SHA-256 checksum.
7. Scan for malware.
8. Encrypt the document.
9. Commit to permanent private storage.
10. Verify stored file integrity.
11. Persist validated document metadata.
12. Record the audit event.
13. Mark the document available.

Any scanning, encryption, integrity or storage failure must prevent document availability.

## 7. Document Metadata

Maintain:

- Document ID and document type.
- Applicant and application references.
- Course, institution and admission-year references.
- Original and generated filenames.
- Private storage key.
- MIME type, extension and file size.
- SHA-256 checksum.
- Upload timestamp and uploader ID.
- Processing and verification statuses.
- Encryption and malware scan results.
- Document version and replacement reference.
- Retention policy and audit history.

Avoid storing unnecessary personal information in metadata.

## 8. Verification Status

Supported statuses:

- `not_reviewed`
- `under_review`
- `verified`
- `rejected`
- `correction_required`

Verification records must include reviewer ID, timestamp and reason where applicable.

A successful upload does not establish document authenticity or admission eligibility.

## 9. Download and Access

- Authenticate every request.
- Recheck authorization for every document.
- Verify applicant and application access scope.
- Use controlled download endpoints.
- Use short-lived access links where applicable.
- Prevent public caching.
- Audit document views and downloads.
- Never expose physical filesystem paths.

## 10. Retention and Deletion

Retention must follow the central MedOrbits retention policy and applicable admission authority requirements.

Support:

- Retention expiry.
- Legal holds.
- Authorized deletion.
- Secure deletion workflows.
- Deletion audit records.
- Backup lifecycle management.

Do not automatically delete admission records without checking applicable retention and legal-hold requirements.

## 11. Backup and Recovery

- Encrypt backups.
- Restrict backup access.
- Store backup credentials separately.
- Verify backup integrity.
- Test restoration periodically.
- Apply equivalent access controls to restored documents.

## 12. Git Protection

Never commit:

- Admission application documents.
- Academic and identity records.
- Entrance examination records.
- Allotment letters and fee receipts.
- Uploaded files or temporary files.
- Encryption keys, credentials or access tokens.

Only approved source files, documentation and placeholders belong in Git.

## 13. Implementation Requirements

The backend must implement:

- Authentication and RBAC/ABAC.
- Applicant and application ownership checks.
- Institution-level access isolation.
- Secure multipart upload handling.
- File signature and content validation.
- Malware scanning and quarantine.
- KMS-backed encryption.
- SHA-256 integrity verification.
- Secure document downloads.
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
- [ ] Application authorization tested.
- [ ] Institution access boundaries tested.
- [ ] Secure download endpoint implemented.
- [ ] Audit logging enabled.
- [ ] Retention and legal-hold workflows integrated.
- [ ] Backup restoration tested.
- [ ] Git ignore rules verified.

—

**MedOrbits Global**  
Private Admission Upload Storage  
**Policy:** MO-STORAGE-ADMISSIONS-001  
**Classification:** Restricted / Confidential
