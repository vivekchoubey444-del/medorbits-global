# MedOrbits Global — Internship Document Storage

**Version:** 1.0.0  
**Policy ID:** MO-STORAGE-INTERNSHIP-001  
**Directory:** `/storage/uploads/documents/internship/`  
**Classification:** Restricted / Confidential  
**Storage Model:** Private Encrypted Filesystem  
**Status:** Production Architecture Specification

—

## 1. Purpose

This directory stores internship-related documents for student applications, internship placements, recruitment, training, evaluation and completion.

## 2. Document Categories

| Category | Document examples |
|—|—|
| Application | Internship applications and forms |
| Resume | Student CVs and resumes |
| Academic | Marksheets and qualification records |
| Offer | Internship offer and appointment letters |
| Onboarding | Joining documents and onboarding forms |
| Agreement | Internship agreements and undertakings |
| Attendance | Attendance and progress reports |
| Evaluation | Supervisor assessments and performance reports |
| Training | Skill and training certificates |
| Completion | Internship completion certificates |
| Recommendation | Recommendation and reference letters |
| Other | Additional approved internship records |

Requirements depend on the internship provider, institution and programme.

## 3. Storage Structure

```text
internship/
├── README.md
├── .gitkeep
├── internship-document-types.json
├── internship-document.schema.json
├── internship-security.config.json
├── internship-storage.config.json
└── internship-upload.config.json
```

Runtime documents must remain outside source control.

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
| Student / Applicant | Manage own authorized documents |
| Internship coordinator | Review assigned applications |
| Recruiter | Access authorized candidate records |
| Institution admin | Access authorized institutional records |
| Internship supervisor | Review assigned internship records |
| Compliance officer | Review audit and retention records |
| System admin | Manage security configuration |

Enforce:

- Applicant and student ownership verification.
- Role-based and attribute-based access.
- Institution and internship assignment boundaries.
- Least-privilege permissions.
- Server-side authorization for every download.

Never trust client-supplied applicant or institution identifiers as proof of access.

## 6. Upload Lifecycle

1. Authenticate the user.
2. Verify upload permissions and ownership.
3. Validate request fields and upload limits.
4. Validate extension, MIME type and file signature.
5. Store temporarily in private storage.
6. Calculate SHA-256 checksum.
7. Scan for malware.
8. Encrypt the document.
9. Commit to permanent private storage.
10. Persist validated metadata.
11. Record the audit event.
12. Mark the document available.

Any scanning, encryption, integrity or storage failure must prevent document availability.

## 7. Document Metadata

Maintain:

- Document ID and document type.
- Student, applicant and internship references.
- Institution and application references where applicable.
- Original and generated filenames.
- Private storage key.
- MIME type, extension and file size.
- SHA-256 checksum.
- Upload timestamp and uploader ID.
- Verification and processing statuses.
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

## 9. Download and Access

- Authenticate every request.
- Recheck authorization for every document.
- Verify applicant and institution access scope.
- Use controlled download endpoints.
- Use short-lived access links where applicable.
- Prevent public caching.
- Audit document views and downloads.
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

Do not automatically delete documents without checking retention and legal-hold requirements.

## 11. Backup and Recovery

- Encrypt backups.
- Restrict backup access.
- Store backup credentials separately.
- Verify backup integrity.
- Test restoration periodically.
- Apply equivalent access controls to restored documents.

## 12. Git Protection

Never commit:

- Student resumes or identity documents.
- Internship agreements and offer letters.
- Attendance or evaluation records.
- Completion certificates.
- Uploaded files or temporary files.
- Encryption keys, credentials or access tokens.

Only approved source files and placeholders belong in Git.

## 13. Implementation Requirements

The backend must implement:

- Authentication and RBAC/ABAC.
- Student and applicant ownership checks.
- Institution-level access isolation.
- Secure multipart upload handling.
- File signature and content validation.
- Malware scanning and quarantine.
- KMS-backed encryption.
- SHA-256 integrity verification.
- Secure document download.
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
- [ ] Student access isolation tested.
- [ ] Institution access boundaries tested.
- [ ] Secure download endpoint implemented.
- [ ] Audit logging enabled.
- [ ] Retention and legal-hold workflows integrated.
- [ ] Backup restoration tested.
- [ ] Git ignore rules verified.

—

**MedOrbits Global**  
Private Internship Document Storage  
**Policy:** MO-STORAGE-INTERNSHIP-001  
**Classification:** Restricted / Confidential
