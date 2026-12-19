MedOrbits Admission Guides

Directory: assets/documents/admission-guides/
Package: MedOrbits Admission Guides
Maintained by: MedOrbits Global
Manifest: MANIFEST.json
Manifest Version: 2.0.0
Schema Version: 2.0.0
Brand Identity: Royal Burgundy and Champagne Gold
Access Classification: Public educational resources
Default Format: PDF (application/pdf)

⸻

1. Overview

The assets/documents/admission-guides/ directory contains educational resources designed to help students and families understand education pathways and prepare for admission processes.

Guides may cover:

* MBBS and medical admissions.
* BDS and dental admissions.
* AYUSH programmes.
* Nursing and paramedical courses.
* Pharmacy programmes.
* Engineering and technology.
* Management and business education.
* Law and other professional courses.
* Postgraduate education.
* General admission and counselling preparation.

All guides must distinguish general educational guidance from official admission requirements.

MedOrbits resources must not be represented as official notifications, regulatory instructions, institutional notices, or approved announcements unless that status has been independently established.

Important: The presence of a PDF or manifest entry does not establish that a resource has been verified, approved, or published.

2. Directory Structure

The following structure represents the intended organization. A PDF must only be treated as an available resource after confirming that it exists and has passed the applicable publication checks.

admission-guides/
├── README.md
├── MANIFEST.json
├── manifest.schema.json
├── general-admission-guide.pdf
├── mbbs-admission-guide.pdf
├── bds-admission-guide.pdf
├── ayush-admission-guide.pdf
├── nursing-admission-guide.pdf
├── pharmacy-admission-guide.pdf
├── paramedical-admission-guide.pdf
├── engineering-admission-guide.pdf
├── management-admission-guide.pdf
├── law-admission-guide.pdf
└── postgraduate-admission-guide.pdf

This is a reference structure, not a claim that every listed PDF currently exists.

2.1 File Responsibilities

File	Responsibility
README.md	Documents content standards, verification, publication, and maintenance requirements.
MANIFEST.json	Catalogues admission guides and their metadata.
manifest.schema.json	Optional package-specific JSON Schema, if required.
PDF files	Contain the actual admission guidance intended for distribution.

2.2 Schema Architecture

The shared MedOrbits schema is maintained at:

assets/documents/manifest.schema.json

Use the shared schema as the default validation standard.

A package-specific manifest.schema.json should only be introduced when admission guides require additional validation rules beyond those defined by the shared schema.

For this package:

* Keep one consistent manifest structure.
* Use the documents array for admission-guide records.
* Keep resource identifiers stable.
* Validate every document record against the selected schema.
* Avoid maintaining duplicate or conflicting metadata definitions.
* Keep the manifest synchronized with actual PDF files.

The package manifest must remain consistent with the actual filenames, paths, resource identifiers, academic years, publication statuses, verification metadata, and official source references.

3. Guide Content Standards

Include the following sections when relevant to the course and admission pathway.

Section	Expected Content
Introduction	Course overview, intended audience, and scope.
Eligibility	Academic qualifications and applicable requirements.
Entrance examinations	Relevant examinations and authoritative information sources.
Admission process	Application, counselling, selection, seat allocation, and enrolment.
Important dates	Verified application, examination, and counselling deadlines.
Required documents	Document checklist and applicable formats.
Fees and expenses	Verified fees, currency, academic year, payment period, and applicable fee category.
Official resources	Links to institutions, regulators, examination bodies, and counselling authorities.
Verification information	Verification date and sources consulted for time-sensitive information.
Disclaimer	Statement explaining that official notifications and applicable regulations take precedence.

Do not include irrelevant sections merely to make every guide appear identical.

Clearly identify requirements that vary by:

* Institution.
* Programme.
* Academic year.
* State or jurisdiction.
* Admission category.
* Counselling authority.
* Applicable regulatory framework.

Avoid presenting illustrative examples, historical information, estimates, or general recommendations as current mandatory requirements.

4. Accuracy and Verification

All admission information must be reviewed before publication.

4.1 Verification Requirements

* Verify eligibility and admission requirements using relevant official sources.
* Check deadlines against current official notifications.
* Identify the academic year and admission cycle covered by each guide.
* Include source URLs and verification dates for time-sensitive claims.
* Do not invent institutions, fees, eligibility rules, seat availability, examination dates, or application deadlines.
* Distinguish historical information from current requirements.
* Identify illustrative examples and estimates clearly.
* Update, withdraw, or mark outdated guides when official requirements change.
* Avoid guarantees of admission, seat allocation, scholarships, employment, or examination success.
* Check that external links resolve to relevant and authoritative sources.
* Preserve evidence of completed reviews according to the project maintenance workflow.

4.2 Source Priority

Prefer primary sources in the following order:

1. Government departments and statutory authorities.
2. Official regulators and professional councils.
3. Examination authorities.
4. Central and state counselling authorities.
5. Recognized universities and educational institutions.
6. Official programme and admission portals.

Third-party educational resources may provide supplementary context but must not replace authoritative sources for mandatory admission requirements.

Official notifications and applicable regulations take precedence over general guidance published by MedOrbits.

4.3 Verification Integrity

Do not mark a guide as officially verified merely because it links to an official website.

Verification status must accurately reflect:

* What information was checked.
* Which sources were consulted.
* When the information was checked.
* Which claims were supported by those sources.
* Whether the required review evidence has been retained.

Do not use an official-verification label as a promotional claim without documented evidence.

5. Manifest Structure and Publication Workflow

Use MANIFEST.json as the catalogue for admission-guide resources.

The shared MedOrbits manifest architecture supports:

* Standard manifests using metadata and resources.
* Specialized package manifests using package-specific fields and document collections.

For this directory, use the specialized admission-guide manifest consistently.

Do not mix the standard resources collection and specialized documents collection within the same manifest unless the selected schema explicitly supports that structure.

5.1 Unified Document Record

Every admission guide should follow the same document record structure defined in MANIFEST.json.

Field	Responsibility
id	Stable, unique resource identifier.
filename	Exact PDF filename.
title	Human-readable document title.
category	Normalized admission category.
status	Current publication state.
version	Semantic document version.
description	Short resource description.
language	BCP 47 language identifier.
academicYear	Applicable academic year, or null.
publication	Approval, publication, and deployment metadata.
verification	Verification and review information.
file	File path, type, size, checksum, and validation metadata.
officialSources	Authoritative source references.
seo	Search and discovery metadata.
accessibility	Accessibility review information.
tags	Search and categorization keywords.
relatedDocuments	References to related guide identifiers.
notes	Additional editorial or maintenance notes.

5.2 Publication Statuses

Use only the statuses permitted by the package manifest schema.

Status	Meaning
draft	The guide is being prepared and is not ready for public distribution.
in-review	The guide is undergoing editorial, factual, source, accessibility, or technical review.
approved	Required approval has been recorded; publication or deployment checks may remain.
published	The guide has passed the required checks and is approved for public distribution.
outdated	The guide may contain superseded information and requires review.
archived	The guide is retained for historical reference and is not actively promoted.
withdrawn	The guide has been withdrawn from public distribution.

A package may define additional lifecycle statuses, but unsupported values must not be introduced.

5.3 Verification Statuses

Where supported by the selected schema, use verification states consistently.

The package manifest currently uses:

pending

for records that have not completed verification.

If the shared schema defines more detailed verification values, map them consistently to the package implementation. Recommended concepts include:

* not_verified
* content_reviewed
* official_sources_checked
* officially_verified

Do not introduce incompatible values without updating the schema and validation logic.

5.4 Publication and Verification Are Separate

Publication status and verification status must not be treated as interchangeable.

Examples:

* A guide can be content-reviewed but not approved for publication.
* A guide can be approved but still require deployment checks.
* A previously published guide can become outdated.
* A guide can contain official source links without being officially verified.

Public-download rule: Only resources with status: “published” and completed publication, content, privacy, verification, file-existence, and deployment checks may appear as active public downloads.

The website must enforce this rule in its resource-listing logic.

Manifest metadata alone does not secure a file or guarantee publication readiness.

6. File Naming Conventions

Use lowercase, descriptive, hyphen-separated filenames.

Preferred filenames:

general-admission-guide.pdf
mbbs-admission-guide.pdf
bds-admission-guide.pdf
ayush-admission-guide.pdf
nursing-admission-guide.pdf
pharmacy-admission-guide.pdf
paramedical-admission-guide.pdf
engineering-admission-guide.pdf
management-admission-guide.pdf
law-admission-guide.pdf
postgraduate-admission-guide.pdf

Avoid:

* Spaces.
* Ambiguous abbreviations.
* Duplicate filenames.
* Unnecessary version numbers.
* Inconsistent academic-year naming.

When multiple editions must be retained, use a consistent academic-year convention:

mbbs-admission-guide-2027-28.pdf

Clearly identify the applicable academic year inside the document and in its catalogue entry.

Do not overwrite a published edition without reviewing affected links and preserving historical versions where appropriate.

7. Document Format and Accessibility

Use PDF for finalized downloadable admission guides.

Every published PDF should:

* Have a meaningful document title.
* Use a clear heading hierarchy.
* Use readable typography and consistent spacing.
* Include page numbers where appropriate.
* Prefer selectable text over image-only pages.
* Provide accessible links with descriptive link text.
* Keep tables, lists, and long URLs readable.
* Remain usable on mobile devices and when printed.
* Maintain suitable text and background contrast.
* Avoid relying on colour alone to communicate important information.
* Be checked for broken links, missing content, clipping, and layout errors.
* Use accessible PDF structure and logical reading order where supported.
* Be inspected for unintended embedded files and metadata.

7.1 Brand and Typography

Apply the MedOrbits Royal Burgundy and Champagne Gold design direction consistently.

Design requirements:

* Professional academic appearance.
* Clear typographic hierarchy.
* Consistent headers and footers.
* Readable body typography.
* Accessible contrast.
* Consistent table and list formatting.
* Restrained decorative elements.
* Suitable print and digital layouts.

Brand styling must never compromise accessibility or readability.

8. Public Access and Privacy

This directory is intended exclusively for approved public educational resources.

Never place the following materials in this directory:

* Private student application records.
* Identity proofs and passports.
* Financial records.
* Private personal contact details.
* Confidential counselling files.
* Credentials, access tokens, or other secrets.
* Unredacted personal information.

Private records must be stored through secure backend infrastructure with appropriate authentication, authorization, encryption, retention, and access controls.

Treat files under public web asset directories as accessible to anyone who can reach the deployed website.

A filename, hidden link, manifest field, or frontend status flag does not make a public file private.

If an admission resource contains restricted information, it must not be served directly from a public asset directory.

9. Website Integration

When linking admission guides from MedOrbits pages:

* Use the correct deployed asset path.
* Confirm that the target file exists.
* Confirm that the document is approved for publication.
* Provide a descriptive link or download label.
* Identify the course and applicable academic year.
* Handle missing files and unavailable resources gracefully.
* Update links when documents are replaced, renamed, or withdrawn.
* Do not expose draft, outdated, archived, or withdrawn resources as active downloads.
* Do not claim that a PDF is verified solely because its manifest entry exists.

9.1 Example Public Asset Path

/assets/documents/admission-guides/mbbs-admission-guide.pdf

Use this path only when the file exists at that location and has been approved for public distribution.

If the application is deployed under a subpath, use the configured asset base path.

9.2 Example HTML Link

<a
  href=“/assets/documents/admission-guides/mbbs-admission-guide.pdf”
  target=“_blank”
  rel=“noopener noreferrer”
  aria-label=“Download the MBBS Admission Guide in PDF format”
>
  Download the MBBS Admission Guide (PDF)
</a>

This example is illustrative. Confirm the file, publication status, and deployment path before using it.

9.3 Frontend Integration Rules

The public resource listing should:

1. Read the admission-guide manifest.
2. Validate or trust only server-validated manifest data.
3. Select records with an eligible published status.
4. Check publication and verification requirements.
5. Confirm the PDF exists and is accessible.
6. Generate links using the configured asset base path.
7. Display title, description, category, and academic year.
8. Handle missing or unavailable documents gracefully.

Do not rely exclusively on frontend filtering to protect unpublished documents. Public asset files must not be exposed before publication approval.

10. Publishing Checklist

Complete the following checks before changing a guide’s status to published.

Content and Accuracy

* [ ]	PDF exists and opens successfully.
* [ ]	Content has been reviewed for accuracy and completeness.
* [ ]	Academic year and applicability are clear.
* [ ]	Eligibility requirements have been verified.
* [ ]	Entrance examinations and admission procedures have been verified.
* [ ]	Deadlines have been checked against official notifications.
* [ ]	Relevant authoritative source links are included.
* [ ]	Fees and currencies are identified where applicable.
* [ ]	Verification and review dates reflect completed work.

Technical and Accessibility

* [ ]	PDF text, links, tables, and page layout have been checked.
* [ ]	Accessibility and mobile readability have been reviewed.
* [ ]	No private or confidential information is included.
* [ ]	File type and PDF signature have been validated.
* [ ]	File size and SHA-256 checksum have been recorded.
* [ ]	Manifest metadata matches the actual file.
* [ ]	IDs, paths, and related-resource references have been validated.

Publication and Deployment

* [ ]	Required editorial and publication approvals have been recorded.
* [ ]	The deployed website link resolves correctly.
* [ ]	Outdated editions are excluded from active listings.
* [ ]	Public access has been tested.
* [ ]	The document version and manifest record are synchronized.

11. Validation and Maintenance

Run the repository’s configured validation commands:

npm run check:json
npm run check:data

These commands should only be used if they are defined in the project’s package.json.

JSON syntax checks and application-data checks do not automatically verify:

* PDF content accuracy.
* Source authority.
* External link validity.
* File accessibility.
* Publication approval.
* Actual deployed file availability.

11.1 Recommended Automated Checks

Where supported, maintain automated checks for:

* Manifest schema validation.
* Duplicate document IDs.
* Duplicate filenames.
* File existence for resources requiring an actual published file.
* Category and related-resource references.
* Publication-status compliance.
* Verification-policy compliance.
* Actual file sizes and checksums.
* Broken local paths and deployed links.
* Unintended exposure of draft or retired resources.
* Unregistered PDF files in the directory.

11.2 Resource Maintenance Workflow

Review guides whenever relevant authorities publish new:

* Admission notifications.
* Eligibility requirements.
* Fee schedules.
* Examination requirements.
* Counselling procedures.
* Seat-allocation rules.
* Regulatory instructions.

When adding, removing, or updating resources:

1. Update MANIFEST.json.
2. Confirm filenames and paths match actual files.
3. Validate the manifest against the selected schema.
4. Review source information and publication status.
5. Update affected website links and indexes.
6. Update this README if directory conventions or publishing requirements change.
7. Test affected pages and downloads before deployment.

Keep this README synchronized with the actual directory.

Distinguish implemented resources from planned resources. Do not claim that validation, verification, approval, or review has occurred unless it has actually been completed.

12. Disclaimer

MedOrbits admission guides provide general educational and planning guidance.

They do not replace:

* Official admission notifications.
* Applicable laws and regulations.
* Institutional admission instructions.
* Regulator requirements.
* Examination authority instructions.
* Counselling authority decisions.
* Qualified professional advice.

They do not guarantee admission, seat allocation, scholarship eligibility, examination success, employment, or visa approval.

Students and families must independently confirm eligibility, fees, deadlines, documentation, recognition, counselling procedures, and admission decisions with the relevant institution, regulator, examination authority, counselling authority, or government department.

MedOrbits must not represent its guides as official documents or endorsements unless that status has been specifically established.

⸻

MedOrbits Principle

Provide clear admission guidance, verify factual claims, protect private information, maintain accurate publication records, and direct students to authoritative sources for final decisions.