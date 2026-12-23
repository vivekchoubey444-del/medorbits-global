# MedOrbits Global — Private Application Storage

**Version:** 1.0.0  
**Policy ID:** MO-STORAGE-PRIVATE-001  
**Directory:** `/storage/private/`  
**Classification:** Restricted / Confidential  
**Storage Model:** Private Application Storage  
**Status:** Production Architecture Specification

—

## 1. Purpose

The `/storage/private/` directory is reserved for sensitive, non-public application data that must not be directly accessible through a public website or static file server.

It supports internal application workflows, protected business records, confidential operational data and other resources requiring controlled access.

This directory is not intended to replace dedicated database storage, encrypted document storage, temporary upload storage or quarantine storage.

## 2. Storage Principles

All resources stored here must follow these principles:

- Private by default.
- No anonymous or public access.
- Authentication and authorization required.
- Least-privilege access.
- Institution and tenant isolation where applicable.
- Encryption at rest for sensitive information.
- Secure transmission over HTTPS.
- Auditable access and modification.
- Defined retention and deletion rules.
- No sensitive data committed to Git.

## 3. Recommended Directory Structure

```text
private/
├── README.md
├── .gitkeep
├── application-data/
├── internal-records/
├── generated/
├── exports/
├── integrations/
├── audit-exports/
└── restricted/
```

These directories are logical recommendations. Create them only when their corresponding application workflows are implemented.

### Directory responsibilities

| Directory | Purpose |
|—|—|
| `application-data/` | Protected application-generated data |
| `internal-records/` | Confidential operational records |
| `generated/` | Private generated artifacts |
| `exports/` | Authorized internal data exports |
| `integrations/` | Protected integration data and exchange files |
| `audit-exports/` | Controlled audit and compliance exports |
| `restricted/` | Highly restricted application resources |

Do not store credentials, private keys or encryption master keys in these directories.

## 4. Access Control

Access must be enforced by the backend, not by directory naming conventions.

Supported application roles may include:

- Student or applicant.
- Counsellor.
- Admission officer.
- Institution administrator.
- Finance officer.
- Compliance officer.
- Authorized system administrator.
- Approved background service.

Every access request must be checked against:

1. Authenticated identity.
2. Assigned role and permissions.
3. Resource ownership.
4. Institution or tenant scope.
5. Application or workflow relationship.
6. Resource classification.
7. Applicable retention or legal restrictions.

Never trust a client-supplied file path, user ID or institution ID as authorization evidence.

## 5. Filesystem Security

Recommended production controls:

| Control | Requirement |
|—|—|
| Public web access | Disabled |
| Directory listing | Disabled |
| Directory permissions | `0700` where supported |
| File permissions | `0600` where supported |
| File naming | Random server-generated identifiers |
| Path handling | Canonicalized and validated |
| Symlink handling | Prevent unauthorized traversal |
| Encryption | Required for sensitive stored data |
| Access logging | Required for sensitive operations |

Use a dedicated service account with minimum necessary filesystem permissions.

Do not grant broad write access to the web server, deployment user or unrelated application services.

## 6. Data Classification

Classify data before storing it.

| Classification | Examples | Handling |
|—|—|—|
| Internal | Non-public operational artifacts | Authenticated access |
| Confidential | Internal business and application records | Restricted access and encryption |
| Restricted | Sensitive student, financial or identity-related records | Strict authorization, encryption and audit |
| Highly restricted | Security-critical or specially protected records | Dedicated access policy and enhanced monitoring |

Where specialized storage already exists, use it instead of duplicating sensitive records here.

## 7. Encryption and Integrity

Sensitive data must be encrypted at rest using an approved encryption implementation.

Requirements:

- Use managed encryption keys.
- Keep encryption keys separate from stored data.
- Restrict key access to authorized services.
- Support key rotation.
- Use authenticated encryption where appropriate.
- Protect backups with equivalent encryption.
- Verify file integrity using cryptographic checksums.
- Fail closed when encryption or integrity verification fails.

Do not hardcode encryption keys, passwords or secrets in source files.

## 8. File Handling

All file operations must be performed through approved backend services.

Before accepting or processing a file:

1. Authenticate the requester.
2. Authorize the requested operation.
3. Validate the resource and ownership.
4. Validate file size and content where applicable.
5. Generate a safe server-side filename.
6. Store the file in an approved private location.
7. Apply encryption and integrity checks.
8. Persist protected metadata.
9. Record the operation in the audit log.

Downloads must use controlled application endpoints. Never expose physical storage paths or unrestricted permanent file URLs.

## 9. Logging and Monitoring

Record security-relevant operations, including:

- File creation and upload.
- File access and download.
- File modification and replacement.
- File deletion.
- Authorization failures.
- Permission changes.
- Administrative access.
- Export generation.
- Retention and legal-hold actions.

Audit records should include the actor, action, resource reference, timestamp, outcome and relevant request correlation ID.

Do not place passwords, access tokens, encryption keys or unnecessary personal information in logs.

## 10. Retention and Secure Deletion

All stored resources must have an applicable retention policy.

Support:

- Defined retention periods.
- Legal holds.
- Authorized deletion.
- Secure deletion workflows.
- Backup expiration.
- Data lifecycle reviews.
- Deletion audit records.

Do not automatically delete resources subject to legal holds or mandatory retention requirements.

## 11. Backup and Recovery

- Encrypt private storage backups.
- Restrict backup access.
- Store backup credentials separately.
- Maintain documented recovery procedures.
- Verify backup integrity.
- Test restoration periodically.
- Apply retention rules to backup copies.
- Audit restoration and recovery operations.

## 12. Git and Deployment Protection

Only documentation and approved placeholder files should be tracked in this directory.

Never commit:

- Student or applicant records.
- Identity documents.
- Financial records.
- Confidential exports.
- Runtime-generated artifacts.
- Private integration payloads.
- Credentials or tokens.
- Encryption keys.
- Database dumps.
- Backup archives.

Ensure `.gitignore` rules cover runtime contents and verify that deployment processes do not publish this directory.

## 13. Application Integration

The backend should provide centralized private-storage services for:

- Authorization.
- File and resource validation.
- Secure storage operations.
- Encryption and decryption.
- Integrity verification.
- Controlled downloads.
- Audit logging.
- Retention enforcement.
- Secure deletion.

Avoid implementing separate, inconsistent storage security logic in individual route handlers.

## 14. Production Checklist

- [ ] Directory is outside the public web root.
- [ ] Public HTTP access is disabled.
- [ ] Directory listing is disabled.
- [ ] Filesystem permissions are restricted.
- [ ] Service-account permissions follow least privilege.
- [ ] Authentication is enforced.
- [ ] RBAC and ABAC authorization are implemented.
- [ ] Resource ownership and tenant isolation are verified.
- [ ] Sensitive data is encrypted at rest.
- [ ] Encryption keys are managed separately.
- [ ] File integrity verification is enabled.
- [ ] Secure download endpoints are implemented.
- [ ] Audit logging is enabled.
- [ ] Retention and legal-hold controls are implemented.
- [ ] Backups are encrypted and tested.
- [ ] Git ignore rules are verified.
- [ ] Deployment does not expose private storage.

—

## 15. Security Notice

This document defines the storage architecture and required controls. It does not independently enforce filesystem security, encryption, authorization, retention or backup protection.

Those controls must be implemented and tested in the application backend, operating system, storage infrastructure and deployment environment.

—

**MedOrbits Global**  
Private Application Storage  
**Policy:** MO-STORAGE-PRIVATE-001  
**Classification:** Restricted / Confidential
