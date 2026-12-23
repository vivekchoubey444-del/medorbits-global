# MedOrbits Global — Temporary Upload Storage

**Version:** 1.0.0  
**Policy ID:** MO-STORAGE-TEMPORARY-001  
**Directory:** `/storage/uploads/temporary/`  
**Classification:** Restricted / Confidential  
**Storage Model:** Private Temporary Filesystem  
**Status:** Production Architecture Specification

—

## 1. Purpose

This directory provides temporary storage for uploaded files during validation, malware scanning, processing, encryption and transfer to permanent MedOrbits document storage.

Files must not remain here after successful processing or expiration.

## 2. Storage Structure

```text
temporary/
├── README.md
├── .gitkeep
├── incoming/
├── processing/
├── validated/
├── quarantine/
└── failed/
```

Runtime directories and files must remain outside source control.

## 3. Storage Rules

- Keep temporary storage outside the public web root.
- Disable public access and directory listing.
- Use filesystem permissions `0700` for directories.
- Use filesystem permissions `0600` for files.
- Generate random temporary filenames.
- Never trust client-provided filenames or paths.
- Prevent path traversal and symbolic-link attacks.
- Disable execution of uploaded content.
- Enforce upload size and request limits.
- Isolate temporary files from permanent storage.

## 4. Default Upload Limits

| Setting | Value |
|—|—|
| Maximum file size | 10 MB |
| Allowed formats | PDF, JPG, JPEG, PNG |
| Malware scanning | Required |
| Checksum | SHA-256 |
| Public access | Disabled |
| Temporary retention | Maximum 24 hours by default |

Actual limits must be enforced by the upload middleware and storage service.

## 5. Processing Lifecycle

1. Authenticate the upload request.
2. Verify user permissions and ownership.
3. Enforce request and file-size limits.
4. Generate a random temporary filename.
5. Write the file to private temporary storage.
6. Validate extension, MIME type and file signature.
7. Calculate SHA-256 checksum.
8. Scan for malware.
9. Quarantine unsafe or suspicious files.
10. Encrypt validated content.
11. Transfer the file to permanent private storage.
12. Verify permanent storage integrity.
13. Persist document metadata.
14. Remove temporary files after successful processing.

Temporary files must never be marked as permanent or available documents.

## 6. Directory Lifecycle

| Directory | Purpose |
|—|—|
| `incoming/` | Newly received uploads |
| `processing/` | Files undergoing validation |
| `validated/` | Files that passed preliminary checks |
| `quarantine/` | Suspicious or infected files |
| `failed/` | Failed processing records awaiting cleanup |

Directory transitions must be controlled by backend services.

Quarantine access must be restricted to authorized security personnel and scanning services.

## 7. Security and Access Control

- Allow access only to authorized backend services.
- Do not expose temporary files through public URLs.
- Validate user authorization before accepting uploads.
- Use server-generated filenames.
- Prevent concurrent processing conflicts.
- Do not execute or render untrusted content directly.
- Restrict quarantine access.
- Never expose physical storage paths in API responses.
- Record security events without logging document contents.

## 8. Cleanup and Retention

Temporary storage must have an automated cleanup service.

Recommended defaults:

| Setting | Value |
|—|—|
| Normal temporary file TTL | 24 hours |
| Cleanup frequency | Every 1 hour |
| Failed upload cleanup | Within 24 hours |
| Quarantine retention | Separate security policy |
| Legal hold | Must be respected |

Cleanup requirements:

- Remove expired temporary files.
- Remove successfully transferred temporary files.
- Detect abandoned upload sessions.
- Prevent deletion of files currently being processed.
- Use safe file and directory handling.
- Record cleanup results.
- Alert on repeated cleanup failures.

Quarantined files must follow the security incident retention policy rather than ordinary temporary cleanup.

## 9. Error Handling

- Reject files exceeding configured limits.
- Fail closed when validation or scanning fails.
- Prevent partial files from entering permanent storage.
- Remove incomplete temporary writes.
- Preserve authorized incident evidence where required.
- Log processing failures without recording sensitive document contents.

## 10. Monitoring

Monitor:

- Temporary storage capacity.
- Active upload sessions.
- Processing failures.
- Malware detections.
- Quarantine volume.
- Expired files.
- Cleanup failures.
- Abandoned temporary uploads.

Configure capacity alerts and automated operational notifications.

## 11. Backup Policy

Temporary upload data should not be included in routine document backups.

Quarantined security evidence may require separate protected preservation under an incident response policy.

Permanent document backups must be handled by their respective storage policies.

## 12. Git Protection

Never commit:

- Temporary uploaded files.
- Processing files.
- Quarantined documents.
- Failed upload contents.
- Session data or temporary metadata.
- Credentials, encryption keys or access tokens.

Only approved documentation and placeholder files belong in Git.

## 13. Implementation Requirements

The backend must implement:

- Secure multipart upload handling.
- Private temporary filesystem access.
- File signature validation.
- Malware scanning.
- Random filename generation.
- Upload session management.
- Atomic file operations.
- Permanent storage transfer.
- Integrity verification.
- Automated cleanup.
- Quarantine management.
- Audit logging and monitoring.

Configuration and documentation alone do not enforce these controls.

## 14. Production Checklist

- [ ] Private temporary storage configured.
- [ ] Public access disabled.
- [ ] Filesystem permissions restricted.
- [ ] Upload limits enforced.
- [ ] Random filenames implemented.
- [ ] Path traversal protection enabled.
- [ ] File signatures validated.
- [ ] Malware scanner integrated.
- [ ] Quarantine isolation tested.
- [ ] Atomic storage transfer implemented.
- [ ] Cleanup service scheduled.
- [ ] Active processing files protected from cleanup.
- [ ] Cleanup failures monitored.
- [ ] Git ignore rules verified.

—

**MedOrbits Global**  
Private Temporary Upload Storage  
**Policy:** MO-STORAGE-TEMPORARY-001  
**Classification:** Restricted / Confidential
