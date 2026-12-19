Document Templates — MedOrbits

Project: MedOrbits Global
Directory: assets/documents/templates/
Document Type: Reusable document templates
Version: 1.0.0
Last Updated: 2026-12-19
Maintained By: MedOrbits
Brand Identity: Royal Burgundy and Champagne Gold
Classification: Reusable document resources

⸻

1. Purpose

The assets/documents/templates/ directory contains standardized, reusable document templates for creating consistent MedOrbits publications, forms, educational resources, business documents, and operational materials.

Templates establish common formatting, structure, branding, and content conventions across the MedOrbits platform.

They help maintain:

* Consistent document appearance.
* Standardized branding and typography.
* Reusable layouts and content structures.
* Professional document quality.
* Accessible document formatting.
* Consistent metadata and versioning.
* Efficient document creation and maintenance.
* Compatibility across supported document formats.

Templates are starting points for creating documents. Their presence does not establish that a generated document has been reviewed, approved, published, or legally validated.

2. Directory Structure

The following structure represents the intended organization. Create only the directories and files required by the project.

assets/
└── documents/
    └── templates/
        ├── README.md
        ├── MANIFEST.json
        ├── document/
        │   └── README.md
        ├── admission/
        │   └── README.md
        ├── academic/
        │   └── README.md
        ├── business/
        │   └── README.md
        ├── forms/
        │   └── README.md
        ├── letters/
        │   └── README.md
        ├── reports/
        │   └── README.md
        ├── presentations/
        │   └── README.md
        ├── spreadsheets/
        │   └── README.md
        ├── email/
        │   └── README.md
        ├── branding/
        │   └── README.md
        └── shared/
            └── README.md

This is a reference structure, not confirmation that every directory or file currently exists.

2.1 Directory Responsibilities

Directory	Purpose
document/	General-purpose document layouts and reusable content structures.
admission/	Admission guidance, counselling, and education-related templates.
academic/	Academic reports, study materials, and educational documents.
business/	Business proposals, plans, agreements, and operational documents.
forms/	Blank forms, checklists, and reusable form layouts.
letters/	Business letters, institutional correspondence, and notices.
reports/	Analytical, research, project, and performance reports.
presentations/	Slide decks and presentation layouts.
spreadsheets/	Budgeting, tracking, reporting, and structured data templates.
email/	Email layouts and communication templates.
branding/	Brand assets, typography references, and visual design resources.
shared/	Common document components, styles, headers, footers, and reusable assets.

Use only the formats and categories required by the actual project.

3. Supported Document Formats

Templates may support the following formats where appropriate.

Format	Extension	Typical Use
PDF	.pdf	Finalized, read-only publications.
Microsoft Word	.docx	Editable documents and reports.
Microsoft Excel	.xlsx	Structured data, calculations, and tracking.
Microsoft PowerPoint	.pptx	Presentations and slide decks.
Markdown	.md	Technical documentation and structured text.
HTML	.html	Web-based document layouts.
JSON	.json	Structured document metadata and configuration.
CSV	.csv	Tabular data exchange.
Plain Text	.txt	Simple reusable text content.

Do not assume that every format is supported by every document-generation workflow.

Choose a format according to the intended audience, editing requirements, accessibility needs, and distribution method.

4. MedOrbits Design System

All branded templates should follow the MedOrbits visual identity.

4.1 Brand Direction

Primary design direction: Royal Burgundy and Champagne Gold.

Recommended visual characteristics:

* Professional academic appearance.
* Refined typography.
* Clear document hierarchy.
* Consistent margins and spacing.
* Restrained decorative elements.
* Elegant headers and footers.
* Readable tables and data layouts.
* Accessible colour contrast.

4.2 Colour Palette

The following values are proposed design tokens and should be synchronized with the project’s authoritative design system.

Token	Suggested Value	Usage
Burgundy	#641C32	Primary headings and brand elements.
Deep Burgundy	#421322	Strong headings and emphasis.
Champagne Gold	#C8A96B	Accent lines and highlights.
Pale Champagne	#F3E9D7	Subtle backgrounds.
Warm Sand	#E9DFC9	Supporting surfaces.
Warm Grey	#77736D	Secondary text.
Charcoal	#292725	Primary body text.
Soft Cream	#FAF6EF	Document background.

Colour values are design recommendations, not proof that the tokens are already implemented in the website.

4.3 Typography

Use approved project font assets where their licences permit the intended use.

Recommended hierarchy:

Element	Font Direction
Main titles	Playfair Display or another approved display serif.
Section headings	DM Sans Semibold or Bold.
Body text	DM Sans Regular.
Table headings	DM Sans Semibold.
Captions	DM Sans Regular.
Numerical data	DM Sans Medium.

Recommended font sizes should be adjusted for the document format and intended reading environment.

Avoid:

* Excessively small body text.
* Inconsistent font combinations.
* Unnecessary all-caps headings.
* Long lines that reduce readability.
* Font substitutions that change page layout unexpectedly.

Always preserve readable fallback fonts.

5. Template Categories

5.1 General Document Templates

May include:

* Standard reports.
* Project documentation.
* Internal notices.
* Reference documents.
* Meeting records.
* Executive summaries.

5.2 Admission Templates

May include:

* Admission planning guides.
* Course comparison sheets.
* Counselling preparation checklists.
* Document checklists.
* Application instructions.
* Admission process summaries.

Admission templates must distinguish general guidance from official admission requirements.

5.3 Academic Templates

May include:

* Study notes.
* Course outlines.
* Academic summaries.
* Research reports.
* Educational worksheets.
* Learning plans.

Do not present sample academic content as an official syllabus or approved curriculum without verification.

5.4 Business Templates

May include:

* Business proposals.
* Project plans.
* Service descriptions.
* Operational reports.
* Business letters.
* Internal planning documents.

Agreements and legal documents must receive appropriate review before use.

5.5 Forms and Checklists

May include:

* Blank enquiry forms.
* Admission preparation checklists.
* Document submission checklists.
* Feedback forms.
* Internal review forms.
* Process checklists.

Templates must not contain real personal information or completed applicant records.

5.6 Reports and Presentations

May include:

* Analytical reports.
* Research summaries.
* Performance reports.
* Business reviews.
* Project presentations.
* Strategic planning documents.

Ensure that charts, tables, statistics, and conclusions are supported by actual data.

5.7 Spreadsheet Templates

May include:

* Budget templates.
* Project trackers.
* Resource inventories.
* Planning worksheets.
* Operational calendars.
* Reporting dashboards.

Clearly distinguish sample values from verified operational data.

6. Template File Naming Convention

Use lowercase, descriptive, hyphen-separated filenames.

Recommended examples:

general-report-template.docx
admission-checklist-template.docx
mbbs-guide-template.docx
business-proposal-template.docx
project-report-template.docx
application-form-template.docx
official-letter-template.docx
presentation-template.pptx
budget-template.xlsx
document-manifest-template.json

Naming requirements:

* Use descriptive filenames.
* Avoid unnecessary abbreviations.
* Avoid spaces and special characters.
* Use consistent category naming.
* Avoid duplicate filenames.
* Keep filenames independent of temporary editing versions.
* Preserve important historical versions where required.

Do not overwrite a template used by active document-generation workflows without checking its dependencies.

7. Template Quality Standards

Every reusable template should meet applicable quality requirements.

7.1 Structure

* Include a meaningful document title.
* Use consistent heading levels.
* Organize content logically.
* Include placeholders where user-specific information is required.
* Provide clear instructions for completing the template.
* Avoid unnecessary sections.
* Include appropriate headers and footers where useful.

7.2 Formatting

* Maintain consistent margins.
* Use readable typography.
* Avoid broken tables and clipped text.
* Keep spacing and alignment consistent.
* Prevent unwanted page breaks.
* Avoid splitting important headings from their content.
* Ensure page numbers are correct where used.
* Test the document in its intended format.

7.3 Placeholder Conventions

Use clearly identifiable placeholders.

Examples:

{{document_title}}
{{student_name}}
{{academic_year}}
{{institution_name}}
{{application_date}}
{{reference_number}}
{{contact_email}}

Placeholder names should be consistent, descriptive, and documented.

Do not use real personal information as placeholder examples.

7.4 Sample Content

When templates contain sample data:

* Label sample content clearly.
* Use fictional examples.
* Avoid real applicant identities.
* Avoid fabricated official admission details.
* Avoid presenting sample figures as actual financial data.
* Remove sample content before final publication where required.

8. Accessibility Standards

Templates should be designed to support accessible document creation.

Where applicable:

* Use semantic heading structures.
* Provide meaningful link text.
* Maintain sufficient colour contrast.
* Avoid relying only on colour to communicate meaning.
* Use accessible table structures.
* Include alternative text for meaningful images.
* Maintain a logical reading order.
* Use selectable text in generated PDFs.
* Avoid image-only documents.
* Ensure documents remain usable on mobile devices.
* Provide readable print layouts.

Accessibility requirements must be checked in the final generated document, not assumed from the template alone.

9. Template Metadata and Manifest

Maintain MANIFEST.json when the template catalogue requires structured inventory and lifecycle management.

Use the shared MedOrbits schema at:

assets/documents/manifest.schema.json

A package-specific schema should only be introduced when templates require additional validation rules.

9.1 Recommended Template Metadata

Field	Description
id	Stable unique template identifier.
name	Human-readable template name.
filename	Exact template filename.
category	Template category.
format	File format.
version	Template version.
description	Purpose and intended use.
status	Current template lifecycle status.
language	Document language.
createdAt	Verified creation timestamp, where available.
updatedAt	Verified update timestamp, where available.
author	Responsible owner or team, where appropriate.
checksum	Actual file checksum, where maintained.
dependencies	Related assets or required components.
tags	Search and classification keywords.

Do not invent creation dates, update dates, file sizes, checksums, or ownership information.

9.2 Recommended Lifecycle Statuses

Status	Meaning
draft	Template is under development.
in-review	Template is undergoing review.
approved	Template has passed required approval.
active	Template is available for its intended workflow.
deprecated	Template should no longer be used for new documents.
archived	Template is retained for historical reference.
withdrawn	Template has been removed from use.

Use only status values permitted by the selected manifest schema.

An approved template is not automatically suitable for every document or publication.

10. Privacy and Security

Templates must not contain confidential or sensitive information.

Prohibited content includes:

* Real applicant records.
* Identity documents.
* Passwords and authentication credentials.
* API keys and access tokens.
* Private financial records.
* Confidential institutional information.
* Private contracts and correspondence.
* Unredacted personal contact information.

Templates should use placeholders instead of real personal data.

Treat files in public web asset directories as publicly accessible.

Do not rely on filenames, hidden links, or frontend visibility controls to protect confidential files.

If a template is intended only for internal use, store it outside public assets and enforce appropriate access controls.

11. Document Generation and Integration

Templates may be used by:

* Document-generation scripts.
* Backend services.
* Administrative workflows.
* Education and admission workflows.
* Internal reporting systems.
* User-facing document tools.

11.1 Integration Principles

* Keep templates separate from generated documents.
* Do not modify source templates during routine generation.
* Generate output files in designated output directories.
* Validate generated files before distribution.
* Preserve the source template version used for generation.
* Record generation errors.
* Validate placeholders before rendering.
* Prevent unintended personal information from entering public documents.
* Check the final output for layout and accessibility issues.

11.2 Recommended Separation

assets/
└── documents/
    ├── templates/
    │   └── source-template.docx
    ├── generated/
    │   └── README.md
    └── archive/
        └── README.md

This is an illustrative separation. Confirm actual project directories before integrating workflows.

Generated documents should not be placed in the template source directory.

12. Version Control and Change Management

Use version control to maintain template integrity.

Recommended practices:

* Assign a version to each maintained template.
* Record meaningful changes.
* Review dependent generation scripts before modifying template structure.
* Preserve historical versions where justified.
* Update manifest metadata when a template changes.
* Avoid committing generated temporary files.
* Preserve required third-party licence information.
* Review changes before promoting a template to active use.

12.1 Template Update Workflow

1. Identify the template requiring modification.
2. Check its existing usage and dependencies.
3. Record the reason for the change.
4. Update the source template.
5. Validate its format and placeholders.
6. Test document generation.
7. Review formatting and accessibility.
8. Update version and manifest metadata.
9. Obtain required approval.
10. Publish the revised template to its intended workflow.
11. Archive the previous version where appropriate.

13. Quality Assurance Checklist

Before marking a template active, complete the applicable checks.

Content and Structure

* [ ]	Template purpose is clearly documented.
* [ ]	Intended audience is identified.
* [ ]	Required sections are included.
* [ ]	Placeholders are consistent and documented.
* [ ]	Sample content is clearly identified.
* [ ]	No fabricated official requirements are included.

Design and Accessibility

* [ ]	MedOrbits branding is consistent.
* [ ]	Typography is readable.
* [ ]	Heading hierarchy is correct.
* [ ]	Tables and layouts are usable.
* [ ]	Colour contrast is adequate.
* [ ]	Links and images have appropriate descriptions.
* [ ]	Mobile and print layouts have been checked.

Technical Validation

* [ ]	File opens successfully.
* [ ]	File extension matches the actual format.
* [ ]	Placeholder replacement works.
* [ ]	Dependencies are documented.
* [ ]	Generated documents have been tested.
* [ ]	Manifest metadata is accurate.
* [ ]	Checksums are correct where maintained.

Security and Publication

* [ ]	No confidential information is included.
* [ ]	No credentials or secrets are included.
* [ ]	Licence requirements have been reviewed.
* [ ]	Required approval has been recorded.
* [ ]	Public and internal templates are appropriately separated.

14. Maintenance and Troubleshooting

14.1 Template Does Not Open

Check the file format, corruption, export process, and compatibility with the intended application.

14.2 Placeholders Are Not Replaced

Check placeholder spelling, naming consistency, generation configuration, and required input data.

14.3 Generated Document Has Formatting Problems

Inspect fonts, margins, table widths, page breaks, image dimensions, and format conversion settings.

14.4 Template Changes Break Existing Workflows

Review dependent scripts, services, and generation processes. Preserve backward compatibility where required or update all affected integrations.

14.5 Manifest Does Not Match Files

Compare actual files with manifest records, correct filenames and paths, validate JSON, and record the change.

14.6 Template Contains Sensitive Information

Remove the template from public distribution, restrict access where necessary, and follow the applicable security and incident-response procedures.

15. Related Directories

Directory	Purpose
assets/documents/	Main document resource directory.
assets/documents/admission-guides/	Admission and education guides.
assets/documents/archive/	Superseded and historical documents.
assets/documents/brochures/	Current promotional brochures.
assets/documents/forms/	Reusable forms and checklists.
assets/documents/generated/	Generated document outputs, where implemented.
assets/documents/metadata/	Structured document metadata.
assets/fonts/fonts/	Approved project font assets.

Confirm actual repository paths before creating dependencies or references.

16. Disclaimer

MedOrbits document templates provide reusable formatting and content structures.

A template does not establish the accuracy, legality, completeness, regulatory compliance, or publication approval of a document created from it.

Documents containing legal, financial, medical, regulatory, or official admission information must receive the appropriate review before use or distribution.

Users and administrators are responsible for ensuring that generated documents contain accurate information and meet applicable requirements.

⸻

17. Final Maintenance Checklist

* [ ]	Maintain the README and template inventory.
* [ ]	Keep templates separate from generated documents.
* [ ]	Use consistent naming and versioning.
* [ ]	Follow the shared MedOrbits schema where applicable.
* [ ]	Preserve approved source templates.
* [ ]	Validate placeholders and dependencies.
* [ ]	Apply brand and accessibility standards.
* [ ]	Protect confidential and sensitive information.
* [ ]	Review licence requirements.
* [ ]	Test document generation after changes.
* [ ]	Update metadata when templates change.
* [ ]	Archive deprecated templates appropriately.

⸻

MedOrbits Template Principle

Standardize document creation, preserve brand consistency, protect sensitive information, validate generated outputs, and maintain reliable reusable resources across the MedOrbits platform.

End of README