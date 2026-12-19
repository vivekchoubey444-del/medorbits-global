Archive Directory — MedOrbits

Project: MedOrbits Global
Directory: assets/documents/archive/
Document Type: Archived documents, superseded publications, and historical records
Version: 2.0.0
Last Updated: 2026-12-19
Maintained By: MedOrbits
Classification: Historical document management

⸻

1. Purpose

The archive/ directory provides a structured approach to managing documents that are no longer actively published but may need to be retained for historical reference, auditability, version tracking, or internal project maintenance.

It helps MedOrbits distinguish current, approved documents from older, superseded, withdrawn, or retired materials.

Archived materials may include:

* Previous versions of brochures and guides.
* Superseded application forms and templates.
* Outdated admissions and examination information.
* Retired course and service descriptions.
* Previous policy versions and notices.
* Replaced document metadata.
* Historical publication records.
* Deprecated templates and content assets.
* Records of approved document revisions.

Important: Archiving a document does not automatically make it accurate, approved for reuse, legally compliant, or suitable for public distribution.

An archive record must describe the actual document condition and retention purpose.

2. Directory Structure

The following structure represents the intended organization. Create only the directories and files required by the project.

assets/
└── documents/
    └── archive/
        ├── README.md
        ├── brochures/
        │   └── README.md
        ├── guides/
        │   └── README.md
        ├── forms/
        │   └── README.md
        ├── policies/
        │   └── README.md
        ├── official-documents/
        │   └── README.md
        ├── metadata/
        │   └── README.md
        ├── retired-assets/
        │   └── README.md
        └── manifests/
            └── README.md

This is a reference structure, not a claim that every listed directory or file currently exists.

2.1 Directory Responsibilities

Directory	Purpose
brochures/	Previous brochure editions and superseded promotional documents.
guides/	Older instructional guides and historical reference material.
forms/	Retired blank forms and replaced templates.
policies/	Superseded policy versions retained for reference.
official-documents/	Historical copies or references to official publications, where retention and reuse are permitted.
metadata/	Previous document catalogue and metadata versions.
retired-assets/	Other retired public-facing document assets.
manifests/	Inventories of archived files and their status.

2.2 File Responsibilities

File	Responsibility
README.md	Archive policies, workflows, and maintenance instructions.
MANIFEST.json	Optional archive inventory and document metadata.
manifest.schema.json	Optional package-specific schema when additional validation rules are necessary.
Archived files	Historical documents retained under the applicable retention policy.

Use the shared MedOrbits schema at:

assets/documents/manifest.schema.json

Prefer the shared schema wherever possible. Introduce a package-specific schema only when the archive requires additional validation rules.

Keep archive metadata synchronized with actual files, paths, identifiers, versions, and retention decisions.

3. What Belongs in the Archive?

A document may be considered for archiving when it is:

* Replaced by a newer approved version.
* No longer relevant to current services.
* Associated with a completed academic year or expired campaign.
* Retired following a policy or process change.
* Removed from public distribution but retained for traceability.
* Preserved as a historical reference.
* Kept to support an approved audit or revision history.

Do not archive a document merely because it is old.

Consider its purpose, accuracy, retention requirements, privacy implications, copyright restrictions, and applicable legal obligations.

3.1 Examples

Document	Potential Archive Reason
Previous-year admissions brochure	Academic year has ended or information has been replaced.
Retired application form	Current workflow uses a revised form.
Superseded policy	A newer approved policy is in effect.
Old service brochure	Described service has changed or been discontinued.
Previous metadata file	Document catalogue has been updated.
Deprecated template	Project no longer uses the template.

4. Prohibited Content

The public-facing assets/documents/archive/ directory must not be used to store confidential records.

Never place the following in a publicly served archive:

* Completed applicant forms containing personal information.
* Identity documents, passports, or certificates belonging to individuals.
* Marksheets or examination credentials linked to identifiable applicants.
* Medical records.
* CVs, résumés, or employment documents containing private information.
* Private contracts or confidential correspondence.
* Passwords, API keys, access tokens, or deployment secrets.
* Unredacted payment information.
* Documents that the project has no lawful basis or permission to retain.

Confidential records must be managed through appropriately secured, access-controlled storage with defined retention and deletion procedures.

A folder named archive/ is not inherently private. Files inside a publicly served assets directory may be accessible to anyone who knows or discovers the URL.

Restricted documents must be stored outside publicly served assets and protected through backend authorization and appropriate storage controls.

5. Archiving Workflow

Use a consistent process whenever a document is retired.

Step 1 — Identify the Document

Record:

* Title.
* Original path.
* Version.
* Category.
* Current publication status.
* Document owner, where appropriate.

Step 2 — Determine the Reason

Record why the document is being retired, replaced, withdrawn, or preserved.

Step 3 — Check Retention Requirements

Confirm that retention is appropriate and consistent with applicable legal requirements, internal policies, privacy obligations, and licence restrictions.

Step 4 — Review the Contents

Check for:

* Personal information.
* Confidential material.
* Expired links.
* Misleading claims.
* Sensitive metadata.
* Copyright and redistribution restrictions.

Step 5 — Preserve the Correct Version

Retain the appropriate approved source and publication copy where justified.

Preserve original licence notices and attribution information when required.

Step 6 — Assign Archive Metadata

Record the original path, version, archive date, reason, and replacement reference where applicable.

Step 7 — Remove Obsolete Publication Links

Update website catalogues, navigation, metadata, and download links so users are not directed to obsolete documents as current publications.

Step 8 — Verify the Replacement

If a newer document replaces the archived version, confirm that the replacement exists, is approved, and is linked correctly.

Step 9 — Test Access Controls

Ensure that public historical documents are intentionally public and confidential records are stored elsewhere.

Step 10 — Record the Change

Use version control or the project’s document-management process to preserve a traceable record.

6. Archive Naming Convention

Use descriptive, consistent, lowercase filenames.

Recommended pattern:

document-name_vVERSION_YYYY-MM-DD.ext

Examples:

mbbs-admission-guide_v1.0.0_2026-01-15.pdf
career-services-brochure_v1.2.0_2026-03-10.pdf
application-form_v1.0.0_2026-04-01.pdf
privacy-policy_v2.0.0_2026-05-20.md

These are naming examples, not records of actual archived documents.

6.1 Naming Rules

* Use lowercase letters and hyphens for descriptive names.
* Use a consistent version format.
* Include a date only when it represents a known publication, revision, or archive date.
* Preserve the original filename in metadata when needed for traceability.
* Avoid ambiguous names such as old.pdf, backup-final.pdf, or latest-old-version.pdf.
* Do not overwrite historical files without an explicit and documented reason.

A filename alone does not establish that a document was approved or published on a particular date.

7. Archive Metadata

Maintain a manifest or structured metadata file when historical documents need to be tracked.

7.1 Recommended Metadata Fields

Field	Description
archiveId	Unique identifier for the archived record.
title	Human-readable document title.
category	Document category.
originalPath	Original repository path, if known.
archivePath	Current location of the archived copy.
originalFilename	Original filename, if known.
version	Document version, if known.
publicationDate	Original publication date, if verified.
archivedDate	Date the document was archived.
archiveReason	Explanation for archiving.
status	Current archive classification.
replacementPath	Path to the replacement document, if applicable.
sourceUrl	Original authoritative source, when relevant.
retentionReview	Retention review status or reference.
checksum	Actual file checksum, where recorded.
notes	Additional context and limitations.

7.2 Illustrative JSON Record

{
  “archiveId”: “ARCHIVE-001”,
  “title”: “Example Historical Brochure”,
  “category”: “brochures”,
  “originalPath”: “assets/documents/brochures/example.pdf”,
  “archivePath”: “assets/documents/archive/brochures/example_v1.0.0.pdf”,
  “originalFilename”: “example.pdf”,
  “version”: “1.0.0”,
  “publicationDate”: null,
  “archivedDate”: null,
  “archiveReason”: “Superseded by a newer approved edition.”,
  “status”: “archived”,
  “replacementPath”: null,
  “sourceUrl”: null,
  “retentionReview”: “pending”,
  “checksum”: null,
  “notes”: [
    “Illustrative record. Replace values with verified project information.”
  ]
}

This example is a template only. It does not confirm that the referenced documents exist or that an actual archive action has occurred.

7.3 Metadata Requirements

* Use unique identifiers.
* Validate JSON syntax before deployment.
* Use consistent date formats, preferably YYYY-MM-DD.
* Use null for unknown dates rather than inventing dates.
* Keep metadata consistent with actual files.
* Avoid including confidential personal information.
* Record replacement paths only when the replacement has been verified.
* Do not describe a document as approved unless its approval status is supported by evidence.
* Calculate checksums from actual files.
* Preserve original metadata when necessary for historical traceability.

8. Archive Status Definitions

Use consistent status labels when maintaining an archive register.

Status	Meaning
archived	Retained as a historical record.
superseded	Replaced by a newer version.
withdrawn	Removed from use or publication.
expired	No longer valid for its intended time period.
retired	No longer actively maintained.
retention-review	Awaiting a decision about continued retention.
restricted	Access is limited and must not be treated as public.
pending	Archive metadata or review remains incomplete.

Use only values permitted by the selected archive manifest schema.

A status must describe the actual document condition, not merely the intention to archive it.

An archive status does not replace the original publication or verification history.

9. Public Access and Website Behaviour

Archived documents should not appear in current-document listings unless the website intentionally provides a historical archive.

For public historical resources:

* Clearly identify them as archived or superseded.
* Display the relevant version and date when verified.
* Explain when information may no longer be current.
* Provide a link to the current replacement where available.
* Avoid presenting historical fees, eligibility criteria, or deadlines as current.
* Verify all links before publication.

For restricted material:

* Do not rely on obscure filenames or unlinked URLs for protection.
* Store files outside publicly served assets.
* Enforce access controls at the storage or application layer.
* Avoid exposing restricted paths through public metadata or search indexes.

9.1 Example Historical Notice

Archived document: This file is retained for historical reference and may contain outdated information. Consult the current approved publication or relevant official source before relying on its contents.

Use this notice where appropriate and ensure the document is genuinely historical.

10. Official Documents and Historical Information

MedOrbits may retain references to historical notices or documents published by:

* Government departments.
* Examination authorities.
* Counselling bodies.
* Educational institutions.
* Healthcare regulators.
* Employers and professional organizations.

Before retaining or republishing a copy:

1. Identify the original issuing authority.
2. Record the original source URL where available.
3. Preserve publication dates and document identifiers when verified.
4. Check copyright, redistribution, and retention restrictions.
5. Avoid modifying an official document in a way that misrepresents its original content.
6. Clearly label explanatory summaries as MedOrbits summaries rather than official publications.
7. Link to the original authority when appropriate.

An old official notice may remain useful as historical evidence but must not be presented as the current rule or schedule.

Do not imply government or institutional endorsement merely because an official document is referenced.

11. Version Control and Integrity

Use version control to maintain traceability for public document changes.

Recommended practices:

* Preserve approved source files where justified.
* Record meaningful changes in commit history or a change log.
* Avoid overwriting historical versions without documentation.
* Keep document metadata synchronized with actual files.
* Verify that an archived file opens correctly.
* Preserve required copyright and licence notices.
* Use checksums when integrity verification is needed.
* Restrict access to repositories or storage locations containing sensitive material.

A checksum can help identify changes to a file, but it does not prove the document’s authenticity, accuracy, or legal validity.

12. Retention and Deletion

Archiving is not a reason to keep information indefinitely.

Before retaining a document, consider:

* Whether it is needed for historical reference.
* Whether retention is required or permitted.
* Whether the document contains personal or confidential information.
* Whether a redacted version would meet the retention purpose.
* Whether copyright or licence terms restrict retention or redistribution.
* Whether a retention period or deletion deadline applies.

Where documents are no longer needed, follow the applicable retention and deletion policy.

Do not use this public archive for personal applicant records, confidential contracts, or restricted operational records.

13. Accessibility and File Quality

Historical documents should remain usable when continued access is justified.

Where appropriate:

* Preserve readable text and logical document structure.
* Keep headings and tables understandable.
* Use accessible PDFs where feasible.
* Ensure links and references are clear.
* Avoid corrupt or incomplete files.
* Record known limitations, such as missing pages or unavailable source documents.
* Avoid altering original historical content without documenting the change.

If an archived document is converted to another format, retain a reference to the original where permitted and document the conversion.

14. Quality Assurance Checklist

Before completing an archive update, verify:

Document Identification

* [ ]	The document has been correctly identified.
* [ ]	The original path and filename are recorded where known.
* [ ]	The version and relevant dates are accurate or explicitly unknown.
* [ ]	The reason for archiving is recorded.

Retention and Privacy

* [ ]	Retention is appropriate.
* [ ]	Confidential information has not been placed in public assets.
* [ ]	Original licence and attribution requirements have been considered.
* [ ]	Retention and deletion requirements have been reviewed.

Technical Integrity

* [ ]	The archived file opens correctly.
* [ ]	Metadata matches the actual file.
* [ ]	Checksums have been calculated where required.
* [ ]	Related paths and identifiers have been validated.
* [ ]	Version-control records are consistent.

Publication and Access

* [ ]	The current replacement is verified, if applicable.
* [ ]	Public links no longer incorrectly present obsolete content as current.
* [ ]	Historical notices are clearly distinguished from current guidance.
* [ ]	Restricted materials have appropriate access controls.
* [ ]	The archive register is updated where required.

15. Troubleshooting

15.1 An Archived Document Is Still Appearing as Current

Check the document catalogue, metadata status, navigation links, search index, and cached publication data.

Correct the current listing and verify the change after deployment.

15.2 A Replacement Document Cannot Be Found

Do not invent a replacement path.

Check the repository and publication records. If no replacement is available, explain that the historical document has no verified replacement.

15.3 A Historical PDF Does Not Open

Check:

* File integrity.
* File extension.
* Export process.
* Storage path.
* File permissions.

Restore a valid retained copy where permitted or document that the source is unavailable.

15.4 The Archive Contains Personal Information

Restrict access immediately and follow applicable privacy and incident-response procedures.

Move confidential material to approved secured storage or remove it according to the relevant policy.

15.5 An Old Notice Is Being Mistaken for Current Guidance

Add a clear historical notice, update links, and provide a verified current official source where available.

15.6 Archive Metadata Is Inconsistent

Compare the manifest with actual files, correct paths and statuses, validate the data format, and record the change.

16. Related Directories

Directory	Purpose
assets/documents/	Main document directory.
assets/documents/brochures/	Current brochure publications.
assets/documents/admission-guides/	Admission and educational guides.
assets/documents/forms/	Blank forms and reusable form templates.
assets/documents/policies/	Policies and procedural documents.
assets/documents/licences/	Licence records and third-party permissions.
assets/documents/metadata/	Structured document metadata.
assets/documents/officials/	Official-document references and verification records.

Confirm actual repository paths before linking to them. Keep historical copies separate from current publications where practical.

17. Disclaimer

The archive exists to support historical reference and document management.

Inclusion in the archive does not establish that a document is current, accurate, officially endorsed, legally valid, or authorized for redistribution.

Users should verify time-sensitive information with the responsible authority and consult current approved publications before taking action.

Retention, publication, and deletion decisions must follow applicable privacy, copyright, security, and document-management requirements.

18. Final Maintenance Checklist

* [ ]	Maintain this README and the archive inventory.
* [ ]	Archive only documents with a documented retention purpose.
* [ ]	Keep public historical materials separate from confidential records.
* [ ]	Maintain accurate filenames, versions, and metadata.
* [ ]	Remove obsolete links from current publication areas.
* [ ]	Clearly label superseded or expired documents.
* [ ]	Verify official sources and licence restrictions.
* [ ]	Apply appropriate access controls to restricted records.
* [ ]	Review retention needs periodically.
* [ ]	Test archived files and links after repository or deployment changes.
* [ ]	Validate archive metadata before release.
* [ ]	Record significant archive changes in version control.

⸻

MedOrbits Archive Principle

Preserve what is necessary, document why it is retained, protect what is confidential, distinguish historical information from current guidance, and maintain a reliable record of every document lifecycle change.

End of README