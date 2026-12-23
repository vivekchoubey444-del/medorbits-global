# MedOrbits Global — Upload Storage

**Version:** 1.0.0  
**Policy:** MO-UPLOAD-STORAGE-001  
**Classification:** Internal — Storage Architecture

## 1. Purpose

This directory is the application-managed upload storage root.

It is intended for files submitted through authenticated MedOrbits workflows, including:

- Student and applicant documents.
- Academic certificates and mark sheets.
- Identity and address documents.
- Admission and counselling attachments.
- Scholarship and eligibility documents.
- Other approved supporting files.

## 2. Directory Structure

```text
uploads/
├── temporary/
├── quarantine/
└── documents/
```

- `temporary/`: Short-lived uploads awaiting validation or processing.
- `quarantine/`: Files awaiting security review or rejected by automated checks.
- `documents/`: Validated files managed by the document-storage service.

## 3. Upload Requirements

Every upload must be processed through the backend upload service.

The service must:

1. Authenticate the requesting user.
2. Authorize access to the relevant application or resource.
3. Enforce file-size limits.
4. Validate file extensions and detected MIME types.
5. Inspect file signatures where supported.
6. Generate an opaque server-side storage name.
7. Calculate a SHA-256 checksum.
8. Scan files for malware where scanning is available.
9. Reject or quarantine unsafe files.
10. Store document metadata in the configured database.

## 4. Storage Security

- Do not trust filenames supplied by clients.
- Prevent path traversal and arbitrary filesystem writes.
- Do not execute uploaded files.
- Do not expose filesystem paths in API responses.
- Do not make private uploads publicly accessible.
- Enforce authorization on every download and preview.
- Apply appropriate filesystem permissions.
- Encrypt sensitive documents at rest where supported.
- Use TLS for upload and download transport.

## 5. Data Protection

Uploaded documents may contain personal and sensitive information.

Access must be restricted to authorized users and approved application workflows. Document retention, deletion, backup and recovery must follow the applicable data-retention policy.

## 6. Git Policy

Uploaded documents must not be committed to Git.

Only directory markers and non-sensitive documentation should be version-controlled.

## 7. Operational Requirements

The production application must configure:

- Upload size limits.
- Allowed file types.
- Temporary-file cleanup.
- Malware scanning and quarantine handling.
- Storage capacity monitoring.
- Backup and recovery procedures.
- Audit logging for upload, access, replacement and deletion.

## 8. Important

This directory structure and documentation do not independently implement upload security. The backend, storage service, database, filesystem permissions and deployment configuration must enforce these controls.
