# MedOrbits Global — Study in India

**Directory:** `/education/study-in-india/`  
**Section:** Study in India  
**Version:** 1.0.0  
**Platform:** MedOrbits Global

—

## 1. Overview

The Study in India section provides a connected education-guidance experience for students exploring higher education opportunities in India.

It covers admission pathways, academic programmes, institutions, fees, scholarships, application preparation, education destinations, and international student guidance.

This package expands the supplied `index.html` reference into a linked, multi-page section with shared styling, JavaScript functionality, and editable starter datasets.

—

## 2. Directory Structure

```text
study-in-india/
│
├── index.html
├── admissions.html
├── courses.html
├── institutions.html
├── fees-and-costs.html
├── scholarships.html
├── application-checklist.html
├── states-and-destinations.html
├── international-students.html
├── official-resources.html
├── faq.html
│
├── assets/
│   ├── css/
│   │   └── study-in-india.css
│   │
│   ├── js/
│   │   └── study-in-india.js
│   │
│   └── data/
│       ├── pathways.json
│       ├── official-links.json
│       └── application-checklist.json
│
└── README.md
```

—

## 3. Page Inventory

| File | Responsibility |
|—|—|
| `index.html` | Main Study in India landing page |
| `admissions.html` | Admission routes and application workflow |
| `courses.html` | Academic pathways and course comparison |
| `institutions.html` | Institution recognition and due diligence |
| `fees-and-costs.html` | Education budgeting and fee verification |
| `scholarships.html` | Scholarship discovery and funding preparation |
| `application-checklist.html` | Application document preparation |
| `states-and-destinations.html` | State and destination comparison |
| `international-students.html` | Guidance for international applicants |
| `official-resources.html` | Official education and regulatory resources |
| `faq.html` | Frequently asked questions |

### 3.1 Landing page

`index.html` is the main entry point for the section.

It retains the supplied design reference and includes corrected page metadata and an admission-guide call to action.

The landing page should provide navigation to all supporting pages.

### 3.2 Admissions

`admissions.html` explains admission routes and the general application workflow.

Content should distinguish between:

- National-level admissions.
- State-level admissions.
- Institution-level admissions.
- Centralized counselling.
- Entrance examination-based admissions.
- Merit-based admissions.
- International applicant admission procedures.

Admission procedures must be verified for the relevant course, institution, state, and academic session.

### 3.3 Courses

`courses.html` organizes academic pathways and comparison criteria.

Recommended categories include:

- Medical and healthcare.
- Engineering and technology.
- Management and business.
- Science and research.
- Arts and humanities.
- Law.
- Commerce and economics.
- Agriculture.
- Paramedical and allied health sciences.
- Other professional programmes.

### 3.4 Institutions

`institutions.html` provides institution research and due-diligence guidance.

Students should verify:

- Legal institutional status.
- Recognition and approval.
- Accreditation, where applicable.
- University affiliation.
- Course-specific approval.
- Campus and facilities.
- Admission procedures.
- Official fee schedules.
- Student support services.

### 3.5 Fees and costs

`fees-and-costs.html` supports education budget planning.

Recommended cost categories:

- Tuition fees.
- Admission and registration charges.
- Examination fees.
- Hostel accommodation.
- Food and living expenses.
- Transportation.
- Books and learning materials.
- Insurance, where applicable.
- Other mandatory institutional charges.

Clearly distinguish official fees from estimates.

### 3.6 Scholarships

`scholarships.html` supports scholarship discovery and funding preparation.

Recommended information:

- Scholarship name.
- Provider.
- Eligibility.
- Academic requirements.
- Benefits.
- Application period.
- Required documents.
- Official application link.
- Verification date.

Include fraud-awareness guidance. Students should avoid unofficial payment requests and verify scholarship providers through their official websites.

### 3.7 Application checklist

`application-checklist.html` helps applicants prepare documents.

Possible document categories:

- Identity documents.
- Academic certificates.
- Marksheets.
- Entrance examination results.
- Transfer or migration certificates, where required.
- Category certificates, where applicable.
- Domicile documents, where applicable.
- Passport and visa documents for international applicants.
- Institution-specific forms.
- Photographs and signatures.

The exact requirements must be checked against the relevant admission notification.

### 3.8 States and destinations

`states-and-destinations.html` supports comparison of Indian education destinations.

Potential comparison criteria:

- Available programmes.
- Recognized institutions.
- Education costs.
- Accommodation.
- Transportation.
- Language considerations.
- Climate.
- Student support.
- Connectivity.
- Local living expenses.

Avoid unsupported rankings or claims about the quality of a destination.

### 3.9 International students

`international-students.html` provides planning information for applicants who are not Indian domestic applicants.

Relevant topics include:

- Admission eligibility.
- Institution-specific international admission procedures.
- Passport requirements.
- Student visa requirements.
- Foreign qualification equivalence.
- Document authentication.
- Tuition and living costs.
- Insurance.
- Arrival and accommodation planning.

Visa and immigration requirements must be verified using current official Government of India information.

### 3.10 Official resources

`official-resources.html` provides access to authoritative education information.

Links should be checked periodically for availability, ownership, and accuracy.

### 3.11 FAQ

`faq.html` answers common questions about:

- Admission procedures.
- Course selection.
- Institution verification.
- Eligibility.
- Entrance examinations.
- Fees.
- Scholarships.
- Required documents.
- International student applications.

Answers should be reviewed when official admission rules change.

—

## 4. Shared Assets

### 4.1 Stylesheet

**File:** `assets/css/study-in-india.css`

The shared stylesheet provides the responsive design system for the new sibling pages.

Design direction:

- Dark sapphire visual foundation.
- Champagne-inspired accent styling.
- Consistent typography.
- Responsive layouts.
- Shared navigation and footer patterns.
- Reusable cards, content sections, and page components.
- Mobile-friendly navigation.
- Accessible focus and interaction states.

The supplied `index.html` retains its original inline design system and site-wide asset paths.

### 4.2 JavaScript

**File:** `assets/js/study-in-india.js`

The shared JavaScript file provides:

- Mobile navigation interactions.
- Automatic current-year display.
- Optional client-side list filtering.

Client-side filtering should only be enabled on pages containing the corresponding filter controls and supported data attributes.

JavaScript must not be treated as a substitute for server-side validation or access control.

### 4.3 Starter datasets

**Directory:** `assets/data/`

| File | Purpose |
|—|—|
| `pathways.json` | Starter academic pathway information |
| `official-links.json` | Official education resource links |
| `application-checklist.json` | Starter application document checklist |

These JSON files are editable starter datasets. They are not a live database and do not automatically refresh when official rules change.

—

## 5. Deployment

Copy the complete `study-in-india/` directory into:

```text
education/study-in-india/
```

The shared stylesheet and JavaScript use absolute paths from the domain root.

Expected stylesheet URL:

```text
/education/study-in-india/assets/css/study-in-india.css
```

Expected JavaScript URL:

```text
/education/study-in-india/assets/js/study-in-india.js
```

### 5.1 Shared asset integration

New sibling pages should reference the shared assets using:

```html
<link
  rel=“stylesheet”
  href=“/education/study-in-india/assets/css/study-in-india.css”
/>

<script
  src=“/education/study-in-india/assets/js/study-in-india.js”
  defer
></script>
```

The supplied `index.html` continues to use its original inline design system and existing site-wide asset paths.

Do not remove its existing design references without reviewing the original implementation.

### 5.2 Deployment verification

After copying the directory:

- [ ] Confirm all HTML pages are present.
- [ ] Confirm the CSS file is accessible.
- [ ] Confirm the JavaScript file is accessible.
- [ ] Confirm all JSON files load successfully.
- [ ] Check internal navigation.
- [ ] Check asset paths on every page.
- [ ] Test mobile navigation.
- [ ] Test optional filtering.
- [ ] Check the landing-page admission-guide CTA.
- [ ] Check for missing images and broken links.
- [ ] Verify the production deployment configuration.

—

## 6. Navigation and Internal Linking

All pages should provide consistent navigation to the principal section resources.

Recommended navigation:

```text
Study in India
│
├── Home
├── Admissions
├── Courses
├── Institutions
├── Fees and Costs
├── Scholarships
├── Application Checklist
├── States and Destinations
├── International Students
├── Official Resources
└── FAQ
```

Use descriptive link labels and maintain consistent navigation across all sibling pages.

The main landing page should provide clear access to the admission guide and other supporting resources.

—

## 7. Data Accuracy and Official Verification

Education information can change between academic sessions.

The following information must be checked against current official notices:

- Regulatory recognition.
- Institution approval.
- Admission eligibility.
- Entrance examination requirements.
- Counselling procedures.
- Seat availability.
- Fee schedules.
- Scholarship eligibility.
- Application deadlines.
- International student requirements.
- Visa and immigration procedures.

### Recommended verification metadata

Where appropriate, maintain:

```json
{
  “sourceName”: “Official authority”,
  “sourceUrl”: “https://example.gov.in/“,
  “academicSession”: “2026-27”,
  “lastVerified”: null,
  “verificationStatus”: “pending”
}
```

This is an illustrative metadata structure. Replace example values with verified source information before publication.

Do not publish fabricated official links, notification numbers, deadlines, or eligibility rules.

—

## 8. Regulatory and Official Resources

Use relevant official authorities according to the subject matter.

Examples include:

- National Medical Commission (NMC).
- National Testing Agency (NTA).
- University Grants Commission (UGC).
- All India Council for Technical Education (AICTE).
- Pharmacy Council of India (PCI).
- National Council for Teacher Education (NCTE).
- Bar Council of India (BCI).
- Relevant state counselling authorities.
- Official university and institution websites.
- Government of India education and immigration portals.

Not every authority applies to every programme. Confirm the appropriate regulator for the particular course and institution.

—

## 9. Security and Privacy

The Study in India section may direct visitors to enquiry and application workflows.

Follow these requirements:

- Do not expose API credentials in frontend files.
- Validate form submissions on the server.
- Use HTTPS in production.
- Protect uploaded academic documents.
- Restrict access to private application records.
- Do not expose personal applicant data in public JSON files.
- Avoid collecting unnecessary personal information.
- Provide appropriate privacy notices and consent mechanisms.
- Review external links before publication.

—

## 10. SEO and Accessibility

### SEO

Each page should include:

- Unique page title.
- Relevant meta description.
- Canonical URL.
- Logical heading hierarchy.
- Descriptive internal links.
- Appropriate social sharing metadata.
- Structured data where justified.
- Accurate and useful page content.

Avoid duplicating metadata across all sibling pages.

### Accessibility

Pages should follow accessible web-development practices, targeting WCAG 2.2 AA where applicable.

Requirements include:

- Semantic HTML.
- Keyboard-accessible navigation.
- Visible focus indicators.
- Descriptive link labels.
- Accessible form labels.
- Appropriate image alternative text.
- Sufficient text contrast.
- Responsive tables and layouts.
- Clear error and validation messages.

—

## 11. Maintenance Guidelines

1. Preserve the supplied `index.html` reference unless a reviewed redesign is approved.
2. Keep the shared stylesheet and JavaScript consistent across sibling pages.
3. Update starter datasets only after checking their official sources.
4. Review official links periodically.
5. Update academic-session references when new notices are published.
6. Clearly label estimates and unverified information.
7. Remove obsolete information only after checking its references.
8. Test navigation and asset paths after structural changes.
9. Keep application guidance separate from official institutional decisions.
10. Document significant changes in the repository.

—

## 12. Important Implementation Limitations

The following distinctions must be maintained:

| Component | Current documented status |
|—|—|
| `index.html` | Supplied design reference retained |
| Sibling HTML pages | Listed as package contents |
| Shared CSS | Shared design system specified |
| Shared JavaScript | Navigation, year display, optional filtering specified |
| JSON datasets | Editable starter content |
| Live database | Not established by this package description |
| Automatic official updates | Not provided by starter JSON files |
| Admission decisions | Made by the applicable official authority |
| Fee verification | Requires current official sources |
| Scholarship verification | Requires current official sources |
| Visa verification | Requires current official immigration information |

Do not describe starter data as live, automatically synchronized, or officially verified.

—

## 13. Final Quality Checklist

### Package

- [ ] All 11 HTML pages are present.
- [ ] README is included.
- [ ] Shared CSS is present.
- [ ] Shared JavaScript is present.
- [ ] All three starter JSON datasets are present.

### Design

- [ ] Supplied landing-page reference is preserved.
- [ ] Sibling pages use the shared stylesheet.
- [ ] Responsive layouts work.
- [ ] Navigation is consistent.
- [ ] Mobile interactions work.

### Functionality

- [ ] Internal links resolve correctly.
- [ ] Admission-guide CTA works.
- [ ] Mobile navigation works.
- [ ] Current-year display works.
- [ ] Optional filtering works where enabled.
- [ ] JSON datasets load successfully.

### Content

- [ ] Admission information is verified.
- [ ] Regulatory information is verified.
- [ ] Fees are correctly labelled.
- [ ] Scholarship information is checked.
- [ ] International applicant guidance is current.
- [ ] Official links are reviewed.

—

**MedOrbits Global**  
*Study in India • Admissions • Courses • Institutions • Scholarships • Student Guidance*
