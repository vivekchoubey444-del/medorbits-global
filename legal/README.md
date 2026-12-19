# Legal & Policies — MedOrbits

**Directory:** `legal/`  
**Project:** MedOrbits Global  
**Document type:** Implementation guide  
**Status:** Draft — subject to operational and legal review

—

## 1. Overview

The `legal/` directory contains public-facing legal, privacy, payment, service, accessibility, transparency, and governance information for the MedOrbits website and its education and career services.

These pages must clearly explain applicable policies, user choices, service limitations, third-party involvement, and how users can contact the appropriate team.

This README is an implementation guide, not legal advice or confirmation that any policy has been legally reviewed.

Final policy wording must reflect MedOrbits’ actual operations, applicable jurisdictions, vendor relationships, data-processing activities, payment arrangements, and legal obligations. Obtain qualified legal review before publishing policy commitments.

### Core principles

- Accuracy over marketing claims.
- Transparency about services, charges, and limitations.
- Clear explanations of personal-data practices.
- Consistent payment, cancellation, and refund rules.
- Accessible legal information across supported devices.
- Verified contact details and operational complaint procedures.
- No unsupported guarantees about admission, employment, visas, scholarships, or financial outcomes.

—

## 2. Directory Structure

```text
legal/
├── README.md
├── index.html
│
├── accessibility-statement.html
├── ai-use-transparency.html
├── complaint-handling-policy.html
├── consent-preferences.html
├── cookie-policy.html
├── data-deletion.html
├── disclaimer.html
├── document-verification-policy.html
├── education-agent-disclosure.html
├── editorial-corrections-policy.html
├── employer-terms.html
├── financial-aid-disclaimer.html
├── grievance-redressal.html
├── information-security.html
├── job-service-terms.html
├── payment-terms.html
├── privacy-policy.html
├── refund-policy.html
├── terms.html
└── third-party-service-disclosure.html
```

**Total planned HTML pages:** 20, including the legal index.

—

## 3. Page Responsibilities

### Core legal pages

| File | Responsibility |
|—|—|
| `index.html` | Legal information hub linking to all policy and terms pages. |
| `privacy-policy.html` | Explain personal-data collection, purposes, applicable lawful bases, sharing, retention, security, user rights, and contact routes. |
| `terms.html` | Define general website terms, permitted use, intellectual-property rules, account responsibilities, limitations, and dispute provisions. |
| `refund-policy.html` | Explain refund eligibility, exclusions, cancellation procedures, timelines, and assessment criteria according to actual services and payment arrangements. |
| `disclaimer.html` | Clarify the scope and limitations of educational, admission, career, recruitment, and informational content without unsupported guarantees. |
| `cookie-policy.html` | Describe cookies and similar technologies, their purposes, relevant categories, and available management options. |
| `accessibility-statement.html` | State accessibility goals, verified limitations, feedback channels, and procedures for requesting assistance or accommodations. |
| `data-deletion.html` | Explain deletion requests, identity-verification procedures, applicable exceptions, and request handling. |
| `consent-preferences.html` | Explain and provide controls for optional cookies or consent-based processing where applicable, including updating or withdrawing choices. |
| `grievance-redressal.html` | Publish the approved complaint and escalation process, response expectations, and verified grievance contact details. |

### Education, employment, and payment terms

| File | Responsibility |
|—|—|
| `job-service-terms.html` | Define terms for job seekers using career support, job listings, resume assistance, internships, and related services. |
| `employer-terms.html` | Define employer account rules, job-posting requirements, candidate-data responsibilities, prohibited listings, and account enforcement. |
| `payment-terms.html` | Explain accepted payment methods, billing, subscriptions where applicable, failed payments, cancellations, receipts, applicable taxes, and payment disputes. |

### Expanded transparency and governance pages

| File | Responsibility |
|—|—|
| `ai-use-transparency.html` | Explain where AI-assisted features are used, their limitations, human oversight, and how users can report errors. |
| `information-security.html` | Describe security practices at an appropriate level without exposing sensitive technical details or making unverified certification claims. |
| `document-verification-policy.html` | Explain document submission, authenticity checks, verification limitations, retention, and rejection or escalation procedures. |
| `education-agent-disclosure.html` | Disclose the nature of education consultancy services, institutional relationships where applicable, commissions or referral arrangements where relevant, and limitations on authority. |
| `complaint-handling-policy.html` | Explain complaint submission, acknowledgement, investigation, escalation, recordkeeping, and closure procedures. |
| `financial-aid-disclaimer.html` | Clarify that scholarships, financial aid, grants, and funding decisions are subject to the relevant provider’s eligibility and approval process. |
| `editorial-corrections-policy.html` | Explain content review, correction requests, factual corrections, and editorial update practices. |
| `third-party-service-disclosure.html` | Identify relevant third-party services and explain their independent terms, privacy practices, and operational responsibilities. |

—

## 4. Navigation and Page Structure

Every legal page should:

- Include a prominent link to `legal/index.html`.
- Provide consistent navigation to related legal documents.
- Display a meaningful page title.
- Display an effective date or last-reviewed date only when verified.
- Include the appropriate contact or escalation route.
- Use semantic HTML and logical heading levels.
- Provide readable content width and comfortable line spacing.
- Link related policies contextually.
- Include a route back to the main MedOrbits website.
- Work without requiring JavaScript to access essential policy content.

### Recommended contextual links

| Page | Related pages |
|—|—|
| Privacy Policy | Cookie Policy, Consent Preferences, Data Deletion, Third-Party Service Disclosure |
| Terms | Disclaimer, Payment Terms, Refund Policy |
| Refund Policy | Payment Terms, Terms, Complaint Handling Policy |
| Payment Terms | Refund Policy, Privacy Policy, Terms |
| Job Service Terms | Privacy Policy, Disclaimer, Payment Terms |
| Employer Terms | Privacy Policy, Terms, Information Security |
| Consent Preferences | Cookie Policy, Privacy Policy |
| Data Deletion | Privacy Policy, Consent Preferences |
| AI Use Transparency | Privacy Policy, Disclaimer, Third-Party Service Disclosure |
| Document Verification | Privacy Policy, Information Security |
| Grievance Redressal | Complaint Handling Policy, Privacy Policy |
| Financial Aid Disclaimer | Disclaimer, Terms |

—

## 5. Design Guidelines

### 5.1 Visual direction

Follow the MedOrbits premium design system.

Recommended palette:

| Token | Color | Purpose |
|—|—|—|
| Forest Green | `#162D25` | Primary dark background |
| Deep Green | `#203B30` | Secondary surfaces |
| Champagne Gold | `#D6B779` | Restrained accents |
| Warm Cream | `#F5EBD8` | Light tinted surfaces |
| Warm Sand | `#E8DDC9` | Secondary light surfaces |
| Sage | Project token | Supporting surfaces |

Requirements:

- Avoid pure-white sections where they conflict with the established design system.
- Maintain strong text-to-background contrast.
- Use consistent typography and spacing.
- Prioritize readability over decorative effects.
- Use responsive layouts for mobile, tablet, and desktop.
- Provide visible keyboard focus indicators.
- Respect `prefers-reduced-motion`.
- Avoid excessive animation and visual distractions.

### 5.2 Dual-tone visual treatment

An additive dual-tone visual layer may be used across legal pages.

It must:

- Preserve the readability of policy text.
- Maintain consistent background and foreground contrast.
- Avoid hiding, moving, or obscuring essential content.
- Avoid flashing or distracting visual effects.
- Respect reduced-motion preferences.
- Remain decorative rather than functional.

### 5.3 Three-slide carousel

A three-slide carousel may be used for introductory or informational highlights.

It must not be used to hide essential legal provisions or make policy content available only through interaction.

Requirements:

- Provide accessible previous and next controls.
- Provide clear slide labels and accessible names.
- Support keyboard navigation.
- Avoid automatic rotation by default.
- Pause automatic movement if implemented.
- Respect reduced-motion preferences.
- Keep essential policy text outside the carousel.
- Ensure all important content remains accessible without JavaScript.

—

## 6. Privacy, Consent, and Data Requests

Privacy-related content must match the actual website implementation.

### 6.1 Data collection

- Collect only information necessary for stated purposes.
- Explain the purposes of collection.
- Describe relevant data categories.
- Identify third-party processors and sharing practices accurately.
- Explain applicable retention periods or criteria.
- Protect personal information using appropriate technical and organizational controls.

### 6.2 User requests

Establish documented procedures for:

- Access requests.
- Correction requests.
- Deletion requests.
- Consent withdrawal.
- Other applicable privacy requests.
- Identity and authority verification.
- Request tracking and response records.

### 6.3 Retention exceptions

Describe exceptions only where they genuinely apply, such as:

- Legally required record retention.
- Accounting and tax obligations.
- Legitimate security requirements.
- Contractual obligations.
- Dispute resolution.
- Fraud prevention.

### 6.4 Consent controls

- Present only choices that users can genuinely exercise.
- Distinguish essential technologies from optional technologies where applicable.
- Record consent choices where required.
- Provide a practical way to change or withdraw choices.
- Do not claim optional tracking is disabled if it remains active.
- Ensure consent controls reflect actual scripts, tags, and integrations.

—

## 7. Education and Career Service Disclosures

MedOrbits provides or may provide education, admission, career, recruitment, and related consultancy services.

Legal pages must distinguish consultancy assistance from decisions made by independent institutions and authorities.

### 7.1 Education and admissions

Clearly explain that:

- Admission eligibility depends on applicable rules.
- Seat availability is controlled by the relevant institution or counselling authority.
- Cutoffs, fees, schedules, and eligibility requirements may change.
- Final admission decisions are made by authorized institutions or authorities.
- Consultancy assistance does not itself guarantee admission.

### 7.2 Career and recruitment

Clearly explain that:

- Job listings may originate from third-party employers.
- Employers control recruitment and selection decisions.
- Resume and interview assistance does not guarantee employment.
- Internship and placement availability may change.
- Employers remain responsible for their own recruitment practices and candidate-data handling, subject to applicable obligations.

### 7.3 Scholarships and financial aid

Clearly explain that:

- Eligibility is determined by the relevant funding provider.
- Funding amounts and application deadlines may change.
- Approval and disbursement are controlled by the responsible authority.
- Consultancy assistance does not guarantee financial aid.

### 7.4 Education agent disclosures

Disclose any relevant institutional relationships, authorized representation, commissions, referral arrangements, or conflicts of interest where applicable.

Do not imply official authorization, partnership, or representation without documentary evidence.

—

## 8. Payment, Subscription, and Refund Governance

Payment-related policy pages must be consistent with the live checkout and actual service arrangements.

### Payment terms should explain

- Accepted payment methods.
- Currency and displayed prices.
- Applicable taxes and charges.
- Billing and payment confirmation.
- Subscription arrangements, if offered.
- Renewal and cancellation procedures, if applicable.
- Failed and duplicate payments.
- Receipts and transaction records.
- Payment disputes and support routes.

### Refund policy should explain

- Which services are refundable.
- Eligibility criteria.
- Non-refundable charges, where lawful and applicable.
- Cancellation procedures.
- Required supporting information.
- Refund assessment procedures.
- Approved refund timelines.
- Payment-provider processing delays.
- Escalation routes for disputed decisions.

Never publish a refund promise or deadline that has not been approved and operationally verified.

—

## 9. Security and Document Verification

The information-security and document-verification pages should describe real practices, not aspirational controls as if they were already implemented.

### Information security

Explain relevant safeguards at a suitable level, such as:

- Access controls.
- Secure transmission.
- Account protection.
- Data-handling procedures.
- Incident reporting routes.
- Security responsibilities of relevant service providers.

Do not publish credentials, internal security configurations, sensitive infrastructure details, or unsupported certification claims.

### Document verification

Explain:

- Which document categories may be requested.
- Why documents are required.
- How documents are submitted.
- How authenticity checks are performed.
- Whether verification is manual, automated, or third-party assisted.
- What happens when a document cannot be verified.
- Applicable retention and deletion procedures.
- How users can request correction of an incorrect verification result.

Do not claim that a document is officially certified or authenticated unless an authorized process supports that statement.

—

## 10. AI and Third-Party Service Transparency

### AI use transparency

Where AI-assisted functionality is used, explain:

- The purpose of the functionality.
- The categories of information processed.
- Whether human review is available or required.
- Known limitations and potential inaccuracies.
- Whether outputs require independent verification.
- How users can report incorrect or harmful outputs.

Do not present AI-generated educational, admission, financial, or career information as an official institutional decision.

### Third-party service disclosure

Identify relevant third-party providers where appropriate.

Explain:

- The service they provide.
- Their role in the relevant user journey.
- Whether information is shared with them.
- Where users can find their independent policies.
- Which responsibilities remain with the third party.

Do not claim that third-party providers follow MedOrbits policies unless an applicable agreement or verified arrangement supports that statement.

—

## 11. Legal Accuracy and Governance

The following requirements apply to every legal page.

### 11.1 Prohibited unsupported claims

Do not invent or publish:

- Registered business addresses.
- Legal entity names or registration numbers.
- Grievance officer names or contact details.
- Email addresses or telephone numbers.
- Response deadlines.
- Certifications or audit results.
- Institutional partnerships.
- Government approvals or affiliations.
- Guaranteed admissions, employment, visas, scholarships, or refunds.

Publish only verified and approved details.

### 11.2 Dates and revisions

- Use accurate effective dates.
- Use accurate last-reviewed dates.
- Do not display a date that does not represent a real review.
- Keep a revision history where appropriate.
- Ensure related pages are updated together.

### 11.3 Legal review

Before publication:

1. Confirm the operating legal entity and applicable jurisdictions.
2. Verify actual services and contractual arrangements.
3. Confirm payment, cancellation, and refund procedures.
4. Review privacy and data-processing practices.
5. Verify third-party relationships.
6. Confirm complaint and grievance procedures.
7. Obtain qualified legal review.
8. Approve the final wording through the responsible business owner.

—

## 12. Recommended Implementation Order

1. `index.html` — Legal policy hub and navigation.
2. `privacy-policy.html`, `terms.html`, and `disclaimer.html`.
3. `payment-terms.html` and `refund-policy.html`.
4. `cookie-policy.html`, `consent-preferences.html`, and `data-deletion.html`.
5. `job-service-terms.html` and `employer-terms.html`.
6. `accessibility-statement.html` and `grievance-redressal.html`.
7. `complaint-handling-policy.html` and `information-security.html`.
8. `ai-use-transparency.html` and `third-party-service-disclosure.html`.
9. `document-verification-policy.html` and `education-agent-disclosure.html`.
10. `financial-aid-disclaimer.html` and `editorial-corrections-policy.html`.
11. Review cross-links, dates, contact details, accessibility, and policy consistency.

—

## 13. Testing Checklist

### Page and navigation checks

- [ ] Every listed HTML page exists.
- [ ] Every page loads successfully.
- [ ] Legal index links point to the correct files.
- [ ] Shared legal navigation works.
- [ ] Footer links point to `legal/index.html`.
- [ ] Related policy links are correct.
- [ ] No broken internal links remain.

### Accessibility and design checks

- [ ] Pages work on mobile, tablet, and desktop.
- [ ] Keyboard users can navigate all links and controls.
- [ ] Focus indicators are visible.
- [ ] Document titles are meaningful.
- [ ] Heading hierarchy is logical.
- [ ] Language metadata is correct.
- [ ] Text contrast is sufficient.
- [ ] Reduced-motion preferences are respected.
- [ ] Carousel content is not required to access legal information.
- [ ] Essential content remains available without JavaScript.

### Accuracy and governance checks

- [ ] Effective and last-reviewed dates are accurate.
- [ ] No placeholder legal contacts remain.
- [ ] No fabricated compliance claims remain.
- [ ] No unsupported guarantees remain.
- [ ] Privacy wording matches actual data flows.
- [ ] Cookie wording matches actual tracking technologies.
- [ ] Consent controls reflect actual user choices.
- [ ] Deletion procedures are operational.
- [ ] Refund terms match live service arrangements.
- [ ] Payment terms match the live checkout.
- [ ] Grievance contacts are verified and monitored.
- [ ] Third-party disclosures are accurate.
- [ ] AI disclosures match actual functionality.
- [ ] Document-verification statements match actual procedures.
- [ ] Qualified legal review is completed before publishing policy commitments.

—

## 14. Maintenance and Ownership

Assign a responsible owner to review legal pages whenever any of the following changes:

- Business model or legal entity.
- Education or career services.
- Admission consultancy arrangements.
- Employer or recruitment services.
- Payment flows or subscription rules.
- Cancellation or refund procedures.
- Personal-data collection or processing.
- Cookies, analytics, or advertising technologies.
- AI-assisted functionality.
- Document-verification procedures.
- Third-party providers.
- Applicable legal or regulatory requirements.

Maintain a record of approved revisions and update related pages together.

### Suggested revision record

| Field | Description |
|—|—|
| Policy file | Exact HTML filename |
| Previous version | Previously approved version |
| New version | Newly approved version |
| Change summary | Description of the change |
| Review date | Actual review date |
| Approval owner | Authorized reviewer |
| Publication date | Actual publication date |

Do not treat a draft, generated page, or technical deployment as legal approval.

—

## 15. Implementation Notes

- This README describes the intended scope and structure of the legal pages.
- It does not confirm that any specific policy, consent mechanism, deletion workflow, grievance process, or security control has been implemented.
- General policy drafts must be checked against actual operations.
- Do not duplicate policy content inconsistently across multiple pages.
- Prefer contextual links to the authoritative policy page.
- Keep essential legal content in normal document flow.
- Use shared CSS and JavaScript where practical.
- Avoid introducing a separate visual system that conflicts with the main MedOrbits design system.
- Keep legal content readable, accessible, and available without decorative interactions.

**Publication rule:** No legal policy should be treated as final or published as an approved business commitment until its factual accuracy, operational readiness, and required legal review have been confirmed.

—

**End of README**
