# MedOrbits Global — Student Upload Storage

**Version:** 1.0.0  
**Policy ID:** MO-STORAGE-STUDENTS-001  
**Directory:** `/storage/uploads/students/`  
**Classification:** Restricted / Confidential  
**Storage Model:** Private Encrypted Filesystem  
**Status:** Production Architecture Specification

—

## 1. Purpose

This directory stores student-related uploads for academic profiles, admissions, education, course enrolment, verification, scholarships and student support services.

It provides controlled storage for student documents and supporting attachments.

## 2. Document Categories

| Category | Document examples |
|—|—|
| Profile | Student profile attachments |
| Academic | Marksheets and academic certificates |
| Qualification | Educational qualification records |
| Admission | Admission and enrolment documents |
| Identity | Approved identity and domicile records |
| Course | Course and examination documents |
| Scholarship | Scholarship supporting documents |
| Achievement | Training and achievement certificates |
| Verification | Student verification records |
| Other | Additional approved student documents |

Requirements depend on the institution, course, academic year and applicable admission rules.

## 3. Storage Structure

```text id=“7f3q1a”
students/
├── README.md
├── .gitkeep
├── student-upload.config.json
├── student-storage.config.json
├── student-security.config.json
└── student-document.schema.json
```

Runtime student uploads must remain outside source control.

## 4. Storage Rules

- Store files outside the public web root.
- Disable public access and directory listing.
- Generate random server-side filenames.
- Preserve original filenames only in protected metadata.
- Use private storage keys.
- Encrypt stored documents using managed encryption keys.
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
| Student | Manage own authorized documents |
| Academic officer | Review assigned academic records |
| Admission officer | Access authorized admission documents |
| Scholarship officer | Review assigned scholarship records |
| Institution admin | Access authorized institutional records |
| Compliance officer | Review audit and retention records |
| System admin | Manage security configuration |

Enforce:

- Student ownership verification.
- Role-based and attribute-based access.
- Institution and application-level authorization.
- Least-privilege permissions.
- Server-side authorization for every download.
- Isolation between unrelated student accounts.

Never trust client-supplied student or institution identifiers as proof of access.

## 6. Upload Lifecycle

1. Authenticate the user.
2. Verify student ownership and upload permissions.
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

## 7. Document Metadata

Maintain:

- Document ID and document type.
- Student and application references.
- Institution and course references where applicable.
- Academic year reference.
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

Verification records should include reviewer ID, timestamp and reason where applicable.

A successful upload does not establish academic qualification or admission eligibility.

## 9. Download and Access

- Authenticate every request.
- Recheck authorization for every document.
- Verify student, institution and application access scope.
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
- Student account closure handling.
- Deletion audit records.
- Backup lifecycle management.

Do not automatically delete student records without checking retention and legal-hold requirements.

## 11. Backup and Recovery

- Encrypt backups.
- Restrict backup access.
- Store backup credentials separately.
- Verify backup integrity.
- Test restoration periodically.
- Apply equivalent access controls to restored records.

## 12. Git Protection

Never commit:

- Student academic records.
- Identity and domicile documents.
- Admission and enrolment records.
- Scholarship documents.
- Student profile attachments.
- Uploaded files or temporary files.
- Encryption keys, credentials or access tokens.

Only approved source files, documentation and placeholders belong in Git.

## 13. Implementation Requirements

The backend must implement:

- Authentication and RBAC/ABAC.
- Student ownership verification.
- Institution and application access isolation.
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
- [ ] Student ownership isolation tested.
- [ ] Institution access boundaries tested.
- [ ] Application authorization tested.
- [ ] Secure download endpoint implemented.
- [ ] Audit logging enabled.
- [ ] Retention and legal-hold workflows integrated.
- [ ] Backup restoration tested.
- [ ] Git ignore rules verified.

—

**MedOrbits Global**  
Private Student Upload Storage  
**Policy:** MO-STORAGE-STUDENTS-001  
**Classification:** Restricted / Confidential
