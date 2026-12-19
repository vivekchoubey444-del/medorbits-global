# MEDORBITS GLOBAL — EDUCATION

**Directory:** `/education/`  
**Documentation:** `README.md`  
**Version:** 2.0.0  
**Platform:** MedOrbits Global  
**Purpose:** Education information, academic guidance, admissions, counselling, scholarships, fees, and study-abroad resources.

—

## 1. Overview

The `education/` directory contains the education-facing pages and supporting content directories of MedOrbits Global.

It is intended to organize information for students, parents, and applicants researching:

- Educational institutions and universities.
- Courses and academic qualifications.
- Entrance examinations.
- Admissions and application procedures.
- Eligibility and counselling.
- Fees and fee comparisons.
- Scholarships.
- Official documents and requirements.
- Study opportunities in India.
- Study-abroad opportunities.
- Application and admission status.

The directory contains HTML pages, Markdown documentation, configuration files, and subject-specific content folders.

**Implementation note:** This README documents the directory entries visible in the supplied screenshots. It does not certify the implementation status, content accuracy, or functionality of individual pages.

—

## 2. Directory Structure

The following structure is based on the visible directory inventory.

```text
education/
│
├── Status/
│
├── admissions/
│
├── courses/
│
├── enterence-exams/
│
├── india/
│
├── medical/
│
├── resources/
│
├── study-abroad/
│
├── study-in-india/
│
├── study-india/
│
├── .gitignore
│
├── admissions.html
├── application-status.html
├── application.html
├── apply.html
├── colleges.htm
├── colleges.html
├── compare.html
├── counselling.html
├── courses.html
├── eligibility.html
├── enquiry.html
├── entrance-exams.html
├── fee-comparison.html
├── fees.html
├── forms.html
├── index.html
├── official-documents.html
├── qualification.html
├── README.md
├── scholarship.html
├── scholarships.html
├── study-in-india.html
├── submit-application.html
├── universities.html
└── universiity.html
```

The structure above is a consolidated inventory from the screenshots, not a verified filesystem export. File extensions and spelling are preserved as displayed.

—

## 3. Content Directories

| Directory | Visible inventory | Intended responsibility |
|—|—:|—|
| `Status/` | Folder | Status-related resources |
| `admissions/` | 7 files | Admission information and resources |
| `courses/` | 14 files | Course information and academic pathways |
| `enterence-exams/` | 1 file | Entrance examination resources |
| `india/` | 10 files | India-specific education resources |
| `medical/` | 1 file | Medical education resources |
| `resources/` | 1 file | Shared education resources |
| `study-abroad/` | 11 files | International education resources |
| `study-in-india/` | 21 files and 1 directory | Study-in-India information and resources |
| `study-india/` | 10 files | Additional India study resources |

The responsibilities above are organizational descriptions inferred from directory names. Inspect each directory before documenting its individual files or functionality.

### Directory organization guidelines

- Keep admission-related content inside `admissions/`.
- Keep course-specific resources inside `courses/`.
- Keep country-specific content inside the appropriate country directory.
- Keep medical education resources grouped under `medical/`.
- Keep international education content under `study-abroad/`.
- Keep India-focused admission and education resources under `study-in-india/` or the appropriate existing India directory.
- Avoid creating duplicate resources in multiple directories without a documented reason.

—

## 4. HTML Page Inventory

### 4.1 Main education pages

| File | Intended responsibility |
|—|—|
| `index.html` | Education landing page |
| `admissions.html` | Admission information |
| `application-status.html` | Application status interface |
| `application.html` | Application information or workflow |
| `apply.html` | Application entry page |
| `colleges.html` | College directory |
| `compare.html` | Education comparison page |
| `counselling.html` | Counselling information |
| `courses.html` | Course directory |
| `eligibility.html` | Eligibility requirements |
| `enquiry.html` | Education enquiry page |
| `entrance-exams.html` | Entrance examination information |

### 4.2 Fees and documentation

| File | Intended responsibility |
|—|—|
| `fee-comparison.html` | Fee comparison |
| `fees.html` | Fee information |
| `forms.html` | Education-related forms |
| `official-documents.html` | Official document requirements |
| `qualification.html` | Academic qualifications |

### 4.3 Scholarships and study destinations

| File | Intended responsibility |
|—|—|
| `scholarship.html` | Scholarship information or detail page |
| `scholarships.html` | Scholarship directory |
| `study-in-india.html` | Study-in-India information |
| `submit-application.html` | Application submission interface |
| `universities.html` | University directory |

### 4.4 Additional visible filenames

The screenshots also show:

```text
colleges.htm
universiity.html
```

These filenames are preserved exactly as displayed. Their intended purpose and relationship to `colleges.html` and `universities.html` must be verified before renaming or deleting them.

—

## 5. Page Responsibility Guidelines

### Education landing page

`index.html` should serve as the main entry point to the education section.

Recommended navigation categories:

- Explore colleges.
- Explore universities.
- Browse courses.
- Entrance examinations.
- Admission guidance.
- Eligibility requirements.
- Counselling.
- Fee comparison.
- Scholarships.
- Study in India.
- Study abroad.
- Application assistance.

### College and university pages

College and university pages should present verified institution information.

Recommended data fields:

- Institution name.
- Institution type.
- Location.
- State and country.
- Affiliation.
- Recognition and accreditation.
- Available courses.
- Admission process.
- Fee information.
- Official website.
- Official contact information.

Do not publish unverified affiliations, recognition claims, seat availability, or admission guarantees.

### Course pages

Course information should distinguish:

- Course name.
- Qualification level.
- Duration.
- Eligibility.
- Entrance examination.
- Admission process.
- Institution options.
- Approximate fees.
- Career opportunities.

### Admission and application pages

Admission-related pages should clearly distinguish:

- Registration.
- Application submission.
- Document verification.
- Eligibility assessment.
- Counselling.
- Seat allotment.
- Admission confirmation.
- Application status.

Do not imply that submitting an enquiry automatically creates an official institutional application.

### Fee pages

Fee information should identify:

- Academic session.
- Institution.
- Course.
- Fee category.
- Tuition fee.
- Other mandatory charges.
- Hostel charges, where applicable.
- Refund conditions.
- Official fee source.
- Last verification date.

Clearly label estimates and historical fee information.

### Scholarship pages

Scholarship information should identify:

- Scholarship name.
- Eligibility.
- Benefits.
- Application period.
- Required documents.
- Selection criteria.
- Official application link.
- Verification date.

—

## 6. Data Management

Education pages should use structured data where practical.

Recommended data domains include:

```text
education/
│
├── admissions/
├── courses/
├── enterence-exams/
├── india/
├── medical/
├── resources/
├── study-abroad/
├── study-in-india/
└── study-india/
```

Potential structured data categories:

| Data category | Suggested content |
|—|—|
| Colleges | Institution profiles |
| Universities | University profiles |
| Courses | Course catalogue |
| Entrance exams | Examination information |
| Admissions | Admission procedures |
| Eligibility | Qualification requirements |
| Fees | Fee structures |
| Scholarships | Scholarship programmes |
| Documents | Document checklists |
| Countries | Study destination information |
| Applications | Application workflow information |

Before introducing JSON files or database tables, inspect the existing repository data architecture and reuse established schemas.

—

## 7. Data Accuracy and Verification

Education and admission information can change between academic sessions.

Every time-sensitive record should ideally include:

- Academic session.
- Source authority.
- Official notification reference.
- Publication date.
- Last verified date.
- Applicable course.
- Applicable institution or jurisdiction.
- Current status.

### Preferred sources

Use authoritative sources where applicable:

- National Medical Commission (NMC).
- National Testing Agency (NTA).
- University Grants Commission (UGC).
- Medical counselling authorities.
- State counselling authorities.
- Official university websites.
- Official college websites.
- Government education departments.
- Official scholarship portals.

Do not present third-party estimates as official notifications.

—

## 8. User Experience and Design Standards

Education pages should follow the MedOrbits Global design system.

### Brand palette

| Token | Color |
|—|—|
| Forest green | `#162D25` |
| Deep green | `#203B30` |
| Champagne gold | `#D6B779` |
| Warm cream | `#F5EBD8` |
| Warm sand | `#E8DDC9` |

Additional muted tones may include sage, lavender, peach, warm grey, and soft blue-grey.

### Interface requirements

- Avoid pure-white and transparent section backgrounds.
- Use softly tinted backgrounds with readable contrast.
- Maintain responsive layouts across mobile, tablet, and desktop.
- Prevent horizontal overflow.
- Avoid broken words and overflowing navigation.
- Keep tables readable on small screens.
- Use consistent typography and spacing.
- Provide accessible labels and keyboard navigation.
- Use clear loading, empty, success, and error states.
- Ensure buttons and links have meaningful actions.

—

## 9. Accessibility and SEO

### Accessibility

Education pages should aim for WCAG 2.2 AA practices.

Recommended requirements:

- Semantic HTML.
- Descriptive page titles.
- Correct heading hierarchy.
- Keyboard-accessible navigation.
- Visible focus states.
- Form labels and validation messages.
- Meaningful image alternative text.
- Sufficient text contrast.
- Accessible tables and interactive components.

### SEO

Each public education page should have:

- Unique title.
- Meta description.
- Canonical URL.
- Appropriate heading structure.
- Descriptive internal links.
- Relevant structured data where applicable.
- Search-friendly content.
- Social sharing metadata.

Avoid duplicate titles and descriptions across similar pages.

—

## 10. Security and Privacy

Education and application workflows may process personal information.

Follow these principles:

- Collect only necessary personal information.
- Validate all submitted data on the server.
- Never expose API secrets in frontend HTML or JavaScript.
- Protect uploaded documents.
- Restrict access to application records.
- Apply authorization checks to private resources.
- Avoid exposing student documents through public URLs.
- Use HTTPS for production traffic.
- Apply retention and deletion policies.
- Record security-relevant administrative actions.

Do not place personal student information in public education datasets.

—

## 11. Naming and Repository Consistency

The screenshots show several filenames that require a naming review.

| Existing filename | Suggested canonical name |
|—|—|
| `colleges.htm` | `colleges.html` |
| `universiity.html` | `universities.html` |
| `enterence-exams/` | `entrance-exams/` |

These are recommendations only.

Before renaming:

1. Inspect file contents.
2. Check all HTML links.
3. Search JavaScript imports and references.
4. Check routing and rewrite rules.
5. Check sitemap entries.
6. Check deployment configuration.
7. Preserve redirects if URLs are already public.

Do not delete potentially duplicated files until their contents and references have been compared.

—

## 12. Quality Assurance Checklist

### Directory and files

- [ ] Confirm all education pages exist.
- [ ] Review duplicate and misspelled filenames.
- [ ] Verify directory naming.
- [ ] Check relative asset paths.
- [ ] Check internal links.
- [ ] Check navigation consistency.

### Content

- [ ] Verify academic session.
- [ ] Verify eligibility criteria.
- [ ] Verify admission procedures.
- [ ] Verify fee information.
- [ ] Verify official source links.
- [ ] Verify scholarship deadlines.
- [ ] Review outdated content.

### Technical

- [ ] Validate HTML.
- [ ] Test responsive layouts.
- [ ] Check JavaScript errors.
- [ ] Check API integration.
- [ ] Validate structured data.
- [ ] Test form validation.
- [ ] Test error and empty states.
- [ ] Review accessibility.
- [ ] Check SEO metadata.

### Security

- [ ] Validate server-side input.
- [ ] Verify access control.
- [ ] Protect uploaded documents.
- [ ] Check for exposed secrets.
- [ ] Review personal-data handling.
- [ ] Verify HTTPS configuration.

—

## 13. Maintenance Policy

The education section should be maintained as a structured information system rather than a collection of unrelated HTML pages.

Recommended maintenance practices:

1. Keep shared navigation and layout consistent.
2. Reuse common components instead of duplicating page markup.
3. Separate content data from presentation where practical.
4. Track academic-session changes.
5. Verify official notifications before publishing updates.
6. Keep deprecated pages documented until references are removed.
7. Test all public-facing application workflows after changes.
8. Maintain a record of important content revisions.

—

## 14. Implementation Status

This document is an organizational baseline derived from the supplied directory screenshots.

The following have not been independently verified:

- Actual contents of individual HTML pages.
- Whether all listed files are active.
- Whether similarly named files are duplicates.
- Whether folder contents match their names.
- Whether the pages use a shared component system.
- Whether all forms and application workflows are functional.
- Whether structured data or API integrations are implemented.

Update this README after inspecting the actual repository.

—

**MedOrbits Global**  
*Education • Admissions • Counselling • Scholarships • Career Guidance*
