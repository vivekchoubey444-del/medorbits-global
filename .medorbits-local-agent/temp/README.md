MedOrbits Local Agent — Temporary Workspace

Directory: .medorbits-local-agent/temp/
Policy: MO-LOCAL-TEMP-001
Document version: 1.0.0
Classification: Internal

1. Purpose

This directory is a controlled temporary workspace for the MedOrbits Local Agent. It holds short-lived files required during uploads, downloads, imports, exports, transformations, and other intermediate operations.

Temporary files are not authoritative application records. They must be disposable, access-controlled, and removed when their operation completes or their retention period expires.

2. Directory structure

temp/
├── README.md
├── .gitignore
├── uploads/
│   └── .gitkeep
├── downloads/
│   └── .gitkeep
├── processing/
│   └── .gitkeep
├── exports/
│   └── .gitkeep
├── imports/
│   └── .gitkeep
├── staging/
│   └── .gitkeep
├── locks/
│   └── .gitkeep
└── quarantine/
    └── .gitkeep

|Directory    |Responsibility                                                           |
|-————|-————————————————————————|
|`uploads/`   |Short-lived incoming files awaiting validation or processing.            |
|`downloads/` |Temporary downloaded resources.                                          |
|`processing/`|Intermediate files created during parsing, conversion, or transformation.|
|`exports/`   |Temporary export artifacts awaiting delivery or transfer.                |
|`imports/`   |Files being validated and prepared for import.                           |
|`staging/`   |Intermediate output used for atomic writes and controlled hand-offs.     |
|`locks/`     |Temporary lock and coordination files for active operations.             |
|`quarantine/`|Isolated files that failed validation or require manual inspection.      |

3. Core operating principles

1. Treat all content in this directory as temporary and disposable.
2. Do not use this directory as permanent storage or as a source of record.
3. Generate unique operation-specific names; do not overwrite another active operation’s files.
4. Validate file type, size, content, and destination before processing.
5. Resolve paths against the configured temporary root and reject traversal outside it.
6. Use atomic staging and rename operations where supported.
7. Apply restrictive filesystem permissions and least-privilege access.
8. Remove temporary artifacts after successful completion, failure handling, or expiry.
9. Do not rely on temporary files surviving an agent restart or machine reboot.
10. Keep secrets and sensitive personal data out of temporary storage wherever possible.

4. Data handling and security

The following must not be stored here unless a separately approved, documented workflow requires it and applies appropriate safeguards:

• Passwords, API keys, access tokens, refresh tokens, and private keys.
• Authentication cookies, session credentials, or authorization headers.
• Payment-card data or payment authentication material.
• Health records or other sensitive personal information.
• Unredacted production database dumps.
• Private identity documents or confidential application records.

If a workflow must temporarily process sensitive documents, it must use explicit authorization, encryption where appropriate, strict access controls, short retention, secure cleanup, and audit logging. Do not copy such data into logs or diagnostic reports.

Treat uploaded and downloaded files as untrusted input. Scan or validate them according to the application’s security policy before use. Do not execute uploaded content.

5. File naming and isolation

Use names that identify the operation without exposing personal information. A recommended pattern is:

<operation>-<random-id>-<purpose>.<extension>

Requirements:

• Use a cryptographically secure random identifier where available.
• Avoid names containing a person’s name, email address, phone number, or document number.
• Normalize and validate extensions; do not trust a filename extension as proof of file type.
• Keep each operation’s files isolated in its own subdirectory when practical.
• Prevent symlink-based escapes and reject paths outside the configured root.

6. Lifecycle and cleanup

Temporary artifacts should have an explicit owner, creation time, purpose, and expiry where the application supports metadata tracking.

Recommended default retention targets (implementation must enforce them):

|Area         |Suggested maximum age                                                       |
|-————|—————————————————————————:|
|`uploads/`   |24 hours                                                                    |
|`downloads/` |24 hours                                                                    |
|`processing/`|6 hours                                                                     |
|`exports/`   |24 hours                                                                    |
|`imports/`   |24 hours                                                                    |
|`staging/`   |1 hour                                                                      |
|`locks/`     |Only while the owning operation is active; stale locks require safe recovery|
|`quarantine/`|7 days, then reviewed deletion or approved retention                        |

These are operational defaults, not evidence that cleanup is configured or running. Do not delete a file solely because it appears old if an active process still owns it. Lock recovery must verify process ownership or lease expiry before removing a lock.

Cleanup should:

1. Identify expired artifacts using trusted metadata and safe filesystem checks.
2. Exclude files held by active operations.
3. Remove files without following symlinks outside the temporary root.
4. Record cleanup outcomes without logging file contents or sensitive names.
5. Report failures for operator review.
6. Avoid silently deleting quarantine items that are subject to investigation.

7. Capacity and resource limits

The application should enforce configurable limits for:

• Total temporary directory size.
• Maximum individual file size.
• Maximum file count per operation.
• Concurrent uploads, downloads, and processing jobs.
• Processing time and decompression expansion.
• Allowed file types and archive entry counts.

Reject operations that exceed limits. Protect against archive bombs, path traversal inside archives, oversized payloads, and resource-exhaustion attacks.

8. Git and repository policy

The adjacent .gitignore excludes runtime contents and preserves only approved directory placeholders.

Expected tracked content:

• README.md
• .gitignore
• .gitkeep placeholders in the designated subdirectories

Do not commit temporary uploads, downloads, exports, imports, processing output, lock files, quarantine contents, archives, logs, credentials, or generated artifacts.

Before committing, inspect git status —short and verify that no runtime data is staged. A .gitignore rule does not remove files that are already tracked; previously tracked temporary files must be removed from the Git index separately and handled according to repository policy.

9. Failure handling and recovery

• On a failed operation, clean up partial files when safe.
• Move suspicious or invalid input to quarantine/ only when retention is required for investigation and access is restricted.
• Do not retry indefinitely; use bounded retries and backoff.
• Ensure interrupted staging writes cannot be mistaken for completed output.
• On startup, reconcile stale temporary files and locks before accepting new work.
• If the temporary workspace is unavailable or full, fail the dependent operation safely; do not silently redirect files to an uncontrolled location.

10. Monitoring and audit

Where supported, record metadata for:

• Temporary file creation and deletion.
• Upload, download, import, and export outcomes.
• Validation failures and quarantine actions.
• Cleanup failures and stale-lock recovery.
• Capacity threshold breaches.

Logs should contain operation identifiers and outcome metadata, not file contents, credentials, or unnecessary personal data. Restrict access to audit records.

11. Implementation responsibilities

This README documents policy and intended structure. It does not itself implement cleanup, encryption, scanning, locking, filesystem permissions, or audit events.

The local-agent runtime must implement and test these controls. Configuration values should be centralized, validated at startup, and documented. If a control is unsupported, report it as unavailable rather than claiming it is active.

12. Operational checklist

☐ Temporary root is resolved to an approved absolute path at runtime.
☐ Directory permissions follow least privilege.
☐ File-size, count, and concurrency limits are enforced.
☐ Uploads and archives are validated before processing.
☐ Path traversal and symlink escapes are blocked.
☐ Temporary filenames do not expose personal information.
☐ Active operations are protected from cleanup.
☐ Expired artifacts are cleaned safely.
☐ Quarantine access and retention are controlled.
☐ Runtime files are excluded from Git.
☐ Logs contain no secrets or file contents.
☐ Cleanup and recovery behavior is covered by tests.

────────

Maintainer: MedOrbits Global
Status: Policy documentation; runtime enforcement must be verified independently.