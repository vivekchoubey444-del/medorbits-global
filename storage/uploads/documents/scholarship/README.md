# MedOrbits Global — Scholarship Document Storage

**Version:** 1.0.0  
**Policy ID:** MO-STORAGE-SCHOLARSHIP-001  
**Directory:** `/storage/uploads/documents/scholarship/`  
**Classification:** Restricted / Confidential  
**Storage Model:** Private Encrypted Filesystem  
**Status:** Production Architecture Specification

—

## 1. Purpose

This directory stores scholarship-related documents for student applications, financial assistance, eligibility assessment, award verification, renewal and disbursement workflows.

## 2. Document Categories

| Category | Document examples |
|—|—|
| Application | Scholarship application forms |
| Academic | Marksheets and academic certificates |
| Financial | Income certificates and supporting records |
| Banking | Bank account verification documents |
| Reservation | Category and reservation certificates |
| Domicile | Domicile and residence certificates |
| Nationality | Nationality and citizenship documents |
| Disability | Disability certificates |
| Award | Scholarship approval and award letters |
| Renewal | Renewal and continuation documents |
| Payment | Fee receipts and payment evidence |
| Other | Additional approved scholarship records |

Requirements depend on the scholarship provider, scheme, institution and applicable year.

## 3. Storage Structure

```text id=“7y2q9v”
scholarship/
├── README.md
├── .gitkeep
├── scholarship-document-types.json
├── scholarship-document.schema.json
├── scholarship-security.config.json
├── scholarship-storage.config.json
└── scholarship-upload.config.json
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
| Scholarship officer | Review assigned applications |
| Institution admin | Access authorized institutional records |
| Finance officer | Access authorized payment evidence |
| Compliance officer | Review audit and retention records |
| System admin | Manage security configuration |

Enforce:

- Applicant ownership verification.
- Role-based and attribute-based access.
- Scholarship and application-level authorization.
- Institution-level access boundaries.
- Least-privilege permissions.
- Server-side authorization for every download.

Never trust client-supplied applicant or scholarship identifiers as proof of access.

## 6. Upload Lifecycle

1. Authenticate the user.
2. Verify upload permissions and applicant ownership.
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
- Applicant and scholarship application references.
- Scholarship scheme and academic year references.
- Original and generated filenames.
- Private storage key.
- MIME type, extension and file size.
- SHA-256 checksum.
- Upload timestamp and uploader ID.
- Processing and verification statuses.
- Encryption and malware scan results.
- Document version and replacement reference.
- Retention policy and audit history.

Avoid storing unnecessary bank account numbers, identity numbers or financial details in metadata.

## 8. Verification Status

Supported statuses:

- `not_reviewed`
- `under_review`
- `verified`
- `rejected`
- `correction_required`

Verification records should include reviewer ID, timestamp and reason where applicable.

Document verification does not automatically establish scholarship eligibility or guarantee an award.

## 9. Privacy and Financial Data Protection

- Collect only documents required by the scholarship scheme.
- Restrict access to financial and banking records.
- Mask sensitive bank and identity details in interfaces and logs.
- Never expose document contents through public APIs.
- Audit every view and download.
- Apply applicable privacy and financial data protection requirements.
- Do not log document contents, passwords or full account numbers.

## 10. Download and Access

- Authenticate every request.
- Recheck authorization for every document.
- Verify applicant and scholarship application scope.
- Use controlled download endpoints.
- Use short-lived access links where applicable.
- Prevent public caching.
- Audit document views and downloads.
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

Do not automatically delete scholarship records without checking applicable scheme requirements and legal holds.

## 12. Backup and Recovery

- Encrypt backups.
- Restrict backup access.
- Store backup credentials separately.
- Verify backup integrity.
- Test restoration periodically.
- Apply equivalent access controls to restored records.

## 13. Git Protection

Never commit:

- Scholarship applications.
- Income and bank documents.
- Identity or reservation certificates.
- Award and payment records.
- Uploaded files or temporary files.
- Encryption keys, credentials or access tokens.

Only approved source files and placeholders belong in Git.

## 14. Implementation Requirements

The backend must implement:

- Authentication and RBAC/ABAC.
- Applicant ownership verification.
- Scholarship and institution access isolation.
- Secure multipart upload handling.
- File signature and content validation.
- Malware scanning and quarantine.
- KMS-backed encryption.
- SHA-256 integrity verification.
- Secure document downloads.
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
- [ ] Scholarship-level authorization tested.
- [ ] Financial data masking implemented.
- [ ] Secure download endpoint implemented.
- [ ] Audit logging enabled.
- [ ] Retention and legal-hold workflows integrated.
- [ ] Backup restoration tested.
- [ ] Git ignore rules verified.

—

**MedOrbits Global**  
Private Scholarship Document Storage  
**Policy:** MO-STORAGE-SCHOLARSHIP-001  
**Classification:** Restricted / Confidential
