Version Control Policy

Policy ID: MO-POL-VERSION-001
Version: 1.0.0
Owner: MedOrbits
Status: Draft
Classification: Internal
Review Cycle: Risk-based

⸻

1. Purpose

Establish consistent requirements for managing, tracking, reviewing, approving, and preserving changes to MedOrbits documents, source code, configurations, datasets, and other controlled resources.

2. Scope

This policy applies to:

* Website and application source code.
* Backend services and APIs.
* Configuration and deployment files.
* Database schemas and migration scripts.
* JSON datasets and content catalogues.
* Policies, procedures, and documentation.
* Templates, reports, and downloadable resources.
* Infrastructure and automation scripts.

3. Version Control Principles

All controlled resources should follow these principles:

* Maintain a reliable history of changes.
* Identify the current authoritative version.
* Attribute changes to authorized contributors.
* Review significant changes before release.
* Preserve approved versions where required.
* Prevent unauthorized modification or deletion.
* Support traceability and recovery.

4. Version Numbering

Use Semantic Versioning (MAJOR.MINOR.PATCH) for applicable software and controlled resources.

Component	Meaning
MAJOR	Incompatible or substantial changes
MINOR	Backward-compatible additions
PATCH	Backward-compatible corrections and fixes

Document-specific versioning may be adapted where necessary, but must remain consistent within the relevant document category.

5. Source Code Management

Source code should be maintained in an authorized version control repository.

* Use approved repositories and access permissions.
* Commit related changes with meaningful descriptions.
* Avoid committing secrets, passwords, tokens, or private keys.
* Protect important branches.
* Review significant changes before merging.
* Preserve relevant tags and release references.
* Use appropriate branch protection and authentication controls.

6. Branch and Change Management

Development workflows should define appropriate branches for:

* Main production-ready code.
* Development and integration work.
* Feature development.
* Bug fixes.
* Emergency corrections.
* Release preparation.

Branch naming and merging practices must be documented by the responsible technical team.

7. Review and Approval

Changes must undergo review proportionate to their risk.

Review should consider:

* Functional correctness.
* Security and privacy implications.
* Compatibility and dependencies.
* Data integrity.
* Testing evidence.
* Documentation updates.
* Deployment and rollback requirements.

High-risk production changes require appropriate authorization.

8. Release Management

Each controlled release should record:

* Release identifier or version.
* Release date.
* Summary of changes.
* Relevant commit or revision references.
* Testing and approval status.
* Known limitations.
* Deployment or rollback information.

Do not label a release as approved or deployed unless the relevant process has been completed.

9. Document and Dataset Versioning

Documents and datasets should include appropriate metadata, such as:

* Resource ID.
* Version.
* Status.
* Owner.
* Last updated date.
* Change summary.
* Source or verification status, where relevant.

Historical versions should remain distinguishable from current versions.

10. Access and Security

* Restrict write and administrative permissions.
* Use individual accounts.
* Protect repository credentials.
* Review access periodically.
* Enable audit history where supported.
* Restrict deletion of protected branches and releases.
* Remove access when no longer required.

11. Backup and Recovery

Important repositories and controlled resources should have appropriate backup and recovery arrangements.

Recovery procedures should be tested periodically and should preserve required history and integrity.

12. Responsibilities

* Contributor: Creates and documents changes.
* Reviewer: Evaluates changes before approval.
* Repository Administrator: Manages repository permissions and settings.
* Release Owner: Coordinates release preparation and records.
* Document Owner: Maintains controlled document versions.
* Management: Oversees governance and exceptions.

13. Non-Compliance

Unauthorized changes, unreviewed releases, or loss of required version history must be reported and investigated. Corrective measures should address the underlying risk.

14. Review and Maintenance

Review this policy periodically and whenever repository architecture, development practices, security requirements, or operational processes change.

⸻

Disclaimer: This policy establishes MedOrbits’ version control requirements. It does not confirm that every repository, branch protection rule, backup process, or release workflow is currently configured or operational.