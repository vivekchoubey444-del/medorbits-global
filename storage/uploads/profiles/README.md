# MedOrbits Global — Profile Upload Storage

**Version:** 1.0.0  
**Policy ID:** MO-STORAGE-PROFILES-001  
**Directory:** `/storage/uploads/profiles/`  
**Classification:** Restricted / Confidential  
**Storage Model:** Private Encrypted Filesystem  
**Status:** Production Architecture Specification

—

## 1. Purpose

This directory stores profile-related uploads for MedOrbits Global applicants, students, candidates, employees, recruiters and institutional users.

It supports profile photographs, professional portfolios, qualifications and approved profile verification attachments.

## 2. Upload Categories

| Category | File examples |
|—|—|
| Photograph | Profile photographs and avatars |
| Portfolio | Professional portfolios and work samples |
| Academic | Academic profile attachments |
| Professional | Experience and career records |
| Qualification | Skill and qualification certificates |
| Verification | Approved profile verification documents |
| Supporting | Additional profile attachments |
| Other | Other approved profile files |

## 3. Storage Structure

```text id=“p8x2km”
profiles/
├── README.md
├── .gitkeep
├── profile-upload.config.json
├── profile-storage.config.json
├── profile-security.config.json
└── profile-document.schema.json
```

Runtime profile uploads must remain outside source control.

## 4. Storage Rules

- Store files outside the public web root.
- Disable direct filesystem access.
- Generate random server-side filenames.
- Preserve original filenames only in protected metadata.
- Use private storage keys.
- Encrypt stored documents using managed encryption keys.
- Calculate and verify SHA-256 checksums.
- Validate actual file signatures.
- Use atomic writes and prevent partial availability.
- Isolate temporary and quarantined files.
- Apply separate image-processing controls to profile photographs.

**Default upload limits:**

| Setting | Value |
|—|—|
| Maximum file size | 10 MB |
| Allowed formats | PDF, JPG, JPEG, PNG |
| Malware scanning | Required |
| Encryption | AES-256-GCM |
| Checksum | SHA-256 |

Actual profile image limits and dimensions should be configured separately.

## 5. Security and Access Control

All access requires authentication and server-side authorization.

| Role | Permitted access |
|—|—|
| Profile owner | Manage own authorized profile uploads |
| Recruiter | Access permitted candidate profile records |
| Institution admin | Access authorized institutional profiles |
| Verification officer | Review assigned profile documents |
| Compliance officer | Review audit and retention records |
| System admin | Manage security configuration |

Enforce:

- Profile ownership verification.
- Role-based and attribute-based access.
- User and institution-level access boundaries.
- Least-privilege permissions.
- Server-side authorization for every download.
- Restricted access to sensitive attachments.

Never trust client-supplied user IDs as proof of profile ownership.

## 6. Upload Lifecycle

1. Authenticate the user.
2. Verify profile ownership and upload permissions.
3. Validate request fields and upload limits.
4. Validate extension, MIME type and file signature.
5. Store temporarily in private temporary storage.
6. Calculate SHA-256 checksum.
7. Scan for malware.
8. Validate and process images where applicable.
9. Encrypt the original file.
10. Commit to permanent private storage.
11. Verify stored file integrity.
12. Persist validated metadata.
13. Record the audit event.
14. Mark the upload available.

Any scanning, processing, encryption, integrity or storage failure must prevent availability.

## 7. Profile Metadata

Maintain:

- File ID and profile owner ID.
- Upload category and document type.
- Original and generated filenames.
- Private storage key.
- MIME type, extension and file size.
- SHA-256 checksum.
- Upload timestamp and uploader ID.
- Processing and verification status.
- Encryption and malware scan results.
- File version and replacement reference.
- Retention policy and audit history.

Avoid storing unnecessary personal information in file metadata.

## 8. Profile Image Processing

Profile photographs require additional validation:

- Validate actual image format.
- Reject malformed or unsupported image files.
- Apply configured image dimension and size limits.
- Strip unnecessary metadata, including location metadata.
- Generate approved thumbnail and display variants.
- Prevent uploaded files from being interpreted as executable content.
- Keep original images private.
- Serve approved display variants through controlled access.

Do not treat image extensions as proof of image content.

## 9. Download and Access

- Authenticate every request.
- Recheck profile ownership and access permissions.
- Use controlled download endpoints.
- Use short-lived access links where applicable.
- Prevent public caching of private attachments.
- Audit document views and downloads.
- Never expose physical filesystem paths.

Public profile photographs, if supported, must use a separate explicitly authorized publishing mechanism. Private profile attachments must never become public automatically.

## 10. Retention and Deletion

Retention must follow the central MedOrbits retention policy and applicable legal requirements.

Support:

- Profile updates and file replacement.
- Retention expiry.
- Account closure workflows.
- Legal holds.
- Authorized deletion.
- Secure deletion workflows.
- Deletion audit records.
- Backup lifecycle management.

Do not automatically delete records without checking retention and legal-hold requirements.

## 11. Backup and Recovery

- Encrypt backups.
- Restrict backup access.
- Store backup credentials separately.
- Verify backup integrity.
- Test restoration periodically.
- Apply equivalent access controls to restored profile files.

## 12. Git Protection

Never commit:

- Profile photographs.
- Personal documents and certificates.
- Professional portfolios containing private information.
- Verification attachments.
- Uploaded files or temporary files.
- Encryption keys, credentials or access tokens.

Only approved source files, documentation and placeholders belong in Git.

## 13. Implementation Requirements

The backend must implement:

- Authentication and RBAC/ABAC.
- Profile ownership checks.
- User and institution access isolation.
- Secure multipart upload handling.
- File signature and content validation.
- Malware scanning and quarantine.
- Image processing and metadata removal.
- KMS-backed encryption.
- SHA-256 integrity verification.
- Secure download and image delivery.
- Audit logging.
- Central retention enforcement.
- Encrypted backup and recovery.

Configuration files describe required controls; they do not enforce them without backend and infrastructure implementation.

## 14. Production Checklist

- [ ] Private storage configured.
- [ ] Public access disabled for private attachments.
- [ ] Filesystem permissions restricted.
- [ ] Upload limits enforced.
- [ ] File signatures validated.
- [ ] Malware scanner integrated.
- [ ] Image processing secured.
- [ ] Image metadata removal enabled.
- [ ] Encryption and key management integrated.
- [ ] SHA-256 verification enabled.
- [ ] Profile ownership isolation tested.
- [ ] Secure download endpoint implemented.
- [ ] Public image publishing separately controlled.
- [ ] Audit logging enabled.
- [ ] Retention and deletion workflows integrated.
- [ ] Backup restoration tested.
- [ ] Git ignore rules verified.

—

**MedOrbits Global**  
Private Profile Upload Storage  
**Policy:** MO-STORAGE-PROFILES-001  
**Classification:** Restricted / Confidential
