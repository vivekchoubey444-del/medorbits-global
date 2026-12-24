# MEDORBITS RESOURCE TEMPLATES
## Centralized Template Architecture and Governance Standard

**Application:** MedOrbits  
**Directory:** `python/resources/templates/`  
**Document Version:** 3.0.0  
**Classification:** Reusable Application Resources  
**Status:** Active Governance Specification

—

## 1. PURPOSE

The `python/resources/templates/` directory maintains centralized, reusable templates consumed by MedOrbits application modules, document-generation services, notification systems, reporting components, and other supported application workflows.

Templates provide standardized structures for generating consistent application outputs without duplicating presentation content or document layouts throughout the source codebase.

Primary objectives:

- Centralize reusable application templates.
- Standardize generated documents and communications.
- Maintain consistent branding and presentation.
- Separate template content from application business logic.
- Support controlled template versioning.
- Enable reusable and maintainable rendering workflows.
- Improve document-generation reliability.
- Support multilingual and localized template resources.
- Maintain traceability of template changes.

—

## 2. DIRECTORY SCOPE

This directory is reserved for reusable template resources.

Supported template formats may include:

- HTML templates.
- Jinja2 templates.
- Plain-text templates.
- Markdown templates.
- Email templates.
- Document-generation templates.
- Report templates.
- Notification templates.
- Structured template definitions.
- Reusable template components and partials.

Executable application logic, rendering engines, and business workflows must remain in their designated Python source directories.

—

## 3. RECOMMENDED DIRECTORY STRUCTURE

```text
python/resources/templates/
├── README.md
├── index.json
├── metadata/
│   └── README.md
├── base/
│   └── README.md
├── layouts/
│   └── README.md
├── documents/
│   └── README.md
├── emails/
│   └── README.md
├── notifications/
│   └── README.md
├── reports/
│   └── README.md
├── applications/
│   └── README.md
├── admissions/
│   └── README.md
├── certificates/
│   └── README.md
├── forms/
│   └── README.md
├── components/
│   └── README.md
├── partials/
│   └── README.md
├── translations/
│   └── README.md
├── error-pages/
│   └── README.md
├── print/
│   └── README.md
└── validation/
    └── README.md
```

Create domain-specific directories when the corresponding template resources are introduced. Do not populate the repository with fabricated templates or unsupported institutional documents.

—

## 4. TEMPLATE DOMAIN RESPONSIBILITIES

### 4.1 Metadata

Maintains descriptive information about registered templates.

Recommended metadata:

- Template identifier.
- Template name.
- Template category.
- Description.
- Template format.
- Version.
- Language.
- Status.
- Owner or responsible module.
- Creation date.
- Last modification date.

### 4.2 Base

Maintains foundational templates used by other templates.

Examples:

- Common HTML document structure.
- Standard email foundations.
- Shared document structures.
- Global branding elements.
- Common rendering definitions.

Base templates should avoid domain-specific business assumptions.

### 4.3 Layouts

Maintains reusable presentation and document layouts.

Examples:

- Standard page layouts.
- Document layouts.
- Header and footer arrangements.
- Multi-section layouts.
- Print-oriented layouts.

Layouts should support consistent rendering across application components.

### 4.4 Documents

Maintains reusable document-generation templates.

Examples:

- Application summaries.
- Acknowledgement documents.
- Official correspondence drafts.
- Document checklists.
- Administrative reports.

Official documents must be reviewed against their applicable authority and purpose before production use.

### 4.5 Emails

Maintains reusable email templates.

Examples:

- Application acknowledgement.
- Registration confirmation.
- Document submission reminders.
- Application status notifications.
- Support communications.
- Administrative correspondence.

Email templates must support safe variable substitution and appropriate recipient handling.

### 4.6 Notifications

Maintains notification content templates.

Examples:

- Application updates.
- Document verification alerts.
- Payment notifications.
- Deadline reminders.
- Service announcements.
- Administrative alerts.

Notification delivery logic must remain outside the template resource itself.

### 4.7 Reports

Maintains reusable report presentation templates.

Examples:

- Application reports.
- Operational summaries.
- Administrative reports.
- Performance summaries.
- Data export reports.

Templates must not independently determine authoritative business calculations.

### 4.8 Applications

Maintains application-specific template structures.

Examples:

- Application summaries.
- Submission acknowledgements.
- Application review layouts.
- Application status communications.

Application-specific values must be supplied by validated application services.

### 4.9 Admissions

Maintains reusable admission-related templates.

Examples:

- Admission guidance documents.
- Counselling process summaries.
- Admission document checklists.
- Admission communication templates.
- Admission workflow summaries.

Official admission dates, eligibility rules, quotas, fees, and regulatory information must come from verified authoritative resources.

### 4.10 Certificates

Maintains approved certificate-generation layouts.

Examples:

- Participation certificate layouts.
- Completion certificate layouts.
- Internal acknowledgement certificates.
- Administrative certificate formats.

Certificates must not imply official accreditation, institutional authorization, or regulatory recognition without appropriate approval.

### 4.11 Forms

Maintains reusable form presentation templates.

Examples:

- Application form layouts.
- Registration forms.
- Enquiry forms.
- Document submission forms.
- Administrative forms.

Form validation and submission processing must remain in the application layer.

### 4.12 Components

Maintains reusable template components.

Examples:

- Headers.
- Footers.
- Navigation elements.
- Tables.
- Information panels.
- Reusable content sections.

Components should be independently maintainable and consistently rendered.

### 4.13 Partials

Maintains smaller reusable template fragments.

Examples:

- Address blocks.
- Signature sections.
- Contact information.
- Reusable notices.
- Document metadata sections.

### 4.14 Translations

Maintains localized template content.

Supported language resources should follow the project’s approved language configuration.

Examples include:

- English.
- Hindi.
- Bengali.
- Assamese.
- Nepali.
- Other approved application languages.

Translation resources must preserve meaning, terminology, placeholders, and document structure.

### 4.15 Error Pages

Maintains reusable error presentation templates.

Examples:

- Not found.
- Access denied.
- Service unavailable.
- Internal server error.
- Invalid request.

Error templates must not disclose stack traces, secrets, internal file paths, or sensitive system information.

### 4.16 Print

Maintains print-specific document layouts.

Examples:

- A4 document layouts.
- Print headers and footers.
- Page-break definitions.
- Signature and approval sections.
- Print-friendly tables.

Print templates must be tested for page dimensions, margins, pagination, and text overflow.

### 4.17 Validation

Maintains template validation specifications and reusable validation resources.

Examples:

- Required variable definitions.
- Template metadata validation.
- Placeholder validation.
- Rendering compatibility requirements.
- Template structure checks.

Validation implementation belongs in the application source code.

—

## 5. TEMPLATE NAMING CONVENTIONS

Template names should be descriptive, predictable, and domain-specific.

Recommended format:

`<domain>_<purpose>_<format>`

Examples:

- `application_acknowledgement.html`
- `admission_guidance.html`
- `document_checklist.html`
- `application_status_email.html`
- `service_unavailable.html`
- `monthly_operations_report.html`

Naming requirements:

- Use lowercase characters.
- Separate words with underscores or hyphens consistently.
- Avoid ambiguous names.
- Avoid unnecessary abbreviations.
- Maintain stable template identifiers.
- Distinguish templates from their generated outputs.

—

## 6. TEMPLATE METADATA STANDARD

Each registered template should have descriptive metadata.

Recommended fields:

- `template_id`
- `template_name`
- `description`
- `category`
- `format`
- `version`
- `language`
- `status`
- `source`
- `owner`
- `created_at`
- `updated_at`
- `effective_from`
- `effective_until`

Metadata must reflect the actual template and its operational status.

Do not mark draft or unreviewed templates as approved or production-ready.

—

## 7. VARIABLE AND PLACEHOLDER GOVERNANCE

Templates may contain variables supplied by authorized application services.

Examples:

- Applicant name.
- Application reference.
- Course name.
- Institution name.
- Submission date.
- Application status.
- Contact information.

Requirements:

1. Document all required variables.
2. Define expected data types.
3. Validate required values before rendering.
4. Handle missing optional values safely.
5. Escape untrusted content appropriately.
6. Prevent template variable injection.
7. Avoid exposing sensitive information unnecessarily.
8. Maintain consistent placeholder names.
9. Prevent accidental disclosure of internal application data.

Templates must not independently retrieve confidential records or access databases.

—

## 8. RENDERING STANDARDS

All template rendering must follow controlled application rendering policies.

Requirements:

- Use approved rendering engines.
- Separate rendering logic from business logic.
- Validate template variables.
- Escape user-controlled content.
- Handle rendering failures safely.
- Support deterministic output where applicable.
- Define encoding explicitly.
- Prevent unauthorized template execution.
- Avoid unsafe dynamic template compilation.
- Maintain consistent rendering behavior across environments.

HTML templates must apply appropriate output escaping.

Document templates must preserve formatting, page dimensions, and content integrity.

—

## 9. BRANDING AND PRESENTATION GOVERNANCE

MedOrbits templates must maintain consistent branding and presentation.

Requirements:

- Use approved MedOrbits branding assets.
- Maintain consistent typography.
- Follow approved color and contrast standards.
- Use consistent header and footer structures.
- Maintain readable document hierarchy.
- Preserve professional spacing and alignment.
- Support responsive layouts where applicable.
- Maintain print compatibility for printable documents.
- Avoid unauthorized third-party logos or institutional branding.

Branding changes must follow the applicable design approval process.

—

## 10. MULTILINGUAL TEMPLATE GOVERNANCE

Templates intended for multiple languages must follow centralized localization rules.

Requirements:

- Maintain language identifiers consistently.
- Preserve equivalent placeholder names.
- Avoid embedding translated text directly into unrelated business logic.
- Validate translated content.
- Preserve date, number, and currency localization.
- Maintain appropriate text direction for supported right-to-left languages.
- Avoid truncated or broken translated content.
- Review important admission and legal terminology.

Translations must not change the meaning of official or regulatory content.

—

## 11. VERSION CONTROL

Templates must be maintained under version control.

Versioning should distinguish:

- Major changes: Breaking template structure or variable compatibility.
- Minor changes: New supported content or compatible template additions.
- Patch changes: Corrections and non-breaking presentation improvements.

Material changes should record:

- Template identifier.
- Previous version.
- New version.
- Change description.
- Reason for modification.
- Affected application components.
- Review or approval reference.
- Effective date where applicable.

Previous versions should remain traceable when required for audit or historical document reproduction.

—

## 12. VALIDATION REQUIREMENTS

Templates must be validated before production use.

Validation should include:

- File format validation.
- Template syntax validation.
- Metadata validation.
- Placeholder validation.
- Required variable checks.
- Missing variable detection.
- Rendering compatibility.
- HTML structure validation where applicable.
- Output encoding validation.
- Localization checks.
- Security and escaping checks.
- Print layout checks where applicable.

Invalid templates must not silently enter production rendering workflows.

—

## 13. SECURITY AND DATA PROTECTION

Template resources must follow MedOrbits security requirements.

- Never embed passwords or API credentials.
- Do not include private access tokens.
- Avoid hardcoded personal information.
- Escape untrusted dynamic content.
- Prevent server-side template injection.
- Prevent unauthorized template modification.
- Restrict access to sensitive document templates.
- Avoid exposing internal application details.
- Review externally supplied template files.
- Prevent unauthorized template execution.
- Protect generated documents according to their data classification.

Templates containing confidential business or personal information must receive appropriate access restrictions.

—

## 14. DOCUMENT INTEGRITY AND AUTHORIZATION

Templates that generate formal documents must follow document authorization requirements.

- Identify the document purpose.
- Maintain the approved document version.
- Verify required source data.
- Preserve document metadata.
- Apply authorized signatures and seals only through approved workflows.
- Do not fabricate institutional approvals.
- Do not imply official regulatory recognition without authorization.
- Maintain traceability of generated document versions.
- Distinguish drafts from approved documents.

A template alone does not establish the legal validity or official status of a generated document.

—

## 15. TESTING REQUIREMENTS

Template changes should include appropriate automated tests.

Recommended test coverage:

- Template loading.
- Syntax validation.
- Variable substitution.
- Missing variable handling.
- Escaping and injection protection.
- Localization.
- Rendering output.
- HTML structure.
- Document pagination.
- Print layout.
- Backward compatibility.
- Regression testing.

Important document templates should be reviewed using representative input data before release.

—

## 16. CHANGE MANAGEMENT

Template updates must follow a controlled lifecycle:

1. Identify the template requirement.
2. Select the appropriate template domain.
3. Define metadata and required variables.
4. Prepare the template.
5. Validate syntax and structure.
6. Test rendering with representative data.
7. Review security and privacy implications.
8. Check dependent application components.
9. Obtain required approval.
10. Release the approved template.
11. Maintain version and change history.

Production template changes must not bypass validation and approval requirements.

—

## 17. OPERATIONAL RESTRICTIONS

The following are prohibited:

- Unreviewed templates in production workflows.
- Hardcoded credentials or private tokens.
- Unescaped user-controlled content.
- Unsupported template variables.
- Unauthorized official branding.
- Fabricated institutional signatures or seals.
- Uncontrolled modification of approved documents.
- Business calculations embedded in presentation templates.
- Direct database access from template resources.
- Silent fallback to unrelated templates.
- Exposure of confidential application data.

—

## 18. MAINTENANCE

The template directory must be reviewed periodically.

Maintenance responsibilities include:

- Reviewing outdated templates.
- Removing obsolete references through controlled change management.
- Checking template compatibility.
- Updating metadata.
- Reviewing localization completeness.
- Validating branding consistency.
- Monitoring rendering failures.
- Reviewing placeholder definitions.
- Maintaining document reproducibility.
- Updating relevant documentation.

—

## 19. DEFINITION OF DONE

A template is considered ready for controlled application use when:

- Its purpose and domain are documented.
- Its metadata is complete.
- Its variables are defined.
- Its syntax is valid.
- Its output is tested.
- Security requirements are satisfied.
- Localization requirements are reviewed where applicable.
- Dependent application modules are compatible.
- Version information is maintained.
- Required approvals are completed.

—

## 20. GOVERNANCE OWNERSHIP

**Application:** MedOrbits  
**Resource Domain:** Centralized Template Resources  
**Directory:** `python/resources/templates/`  
**Classification:** Reusable Application Resources  
**Persistence:** Version-controlled  
**Rendering:** Controlled application services  
**Validation:** Required before production use  
**Change Management:** Controlled  
**Security:** Restricted modification access  

**Document Version:** 3.0.0  
**Status:** Active Governance Specification
