# MEDORBITS GLOBAL — COURSES

**Directory:** `/education/courses/`  
**Documentation:** `README.md`  
**Version:** 2.0.0  
**Platform:** MedOrbits Global  
**Purpose:** Course discovery, academic pathways, qualification guidance, and career-oriented education information.

—

## 1. Overview

The `courses/` directory contains course-specific HTML pages and supporting education resources.

Its purpose is to help students and parents explore academic programmes across different disciplines, qualification levels, and professional pathways.

The visible directory inventory includes:

- Medical and healthcare courses.
- Engineering programmes.
- Computer science and information technology.
- Law.
- Ayurveda and homeopathy.
- Paramedical programmes.
- Undergraduate programmes.
- Postgraduate programmes.
- Other academic and professional courses.

This directory should serve as the course information layer of the MedOrbits Global education platform.

**Documentation scope:** This README is based on the supplied directory screenshot. Individual page contents, functionality, and data integrations have not been independently inspected.

—

## 2. Directory Structure

The following structure reflects the files visible in the screenshot.

```text
education/
└── courses/
    │
    ├── ayurvedic-and-homeo.html
    ├── computer-science-it.html
    ├── engineering-careers.html
    ├── law.html
    ├── more-courses.html
    ├── paramedical.html
    ├── pg-engineering.html
    ├── pg-general.html
    ├── pg-medical.html
    ├── pg-others.html
    ├── README.md
    ├── ug-engineering.html
    ├── ug-medical.html
    └── ug-others.html
```

The screenshot shows 13 HTML files and one Markdown documentation file.

—

## 3. Page Inventory

| File | Intended responsibility |
|—|—|
| `ayurvedic-and-homeo.html` | Ayurveda and homeopathy course information |
| `computer-science-it.html` | Computer science and information technology courses |
| `engineering-careers.html` | Engineering career pathways |
| `law.html` | Law and legal education programmes |
| `more-courses.html` | Additional course categories |
| `paramedical.html` | Paramedical and allied healthcare programmes |
| `pg-engineering.html` | Postgraduate engineering programmes |
| `pg-general.html` | General postgraduate programmes |
| `pg-medical.html` | Postgraduate medical programmes |
| `pg-others.html` | Other postgraduate programmes |
| `ug-engineering.html` | Undergraduate engineering programmes |
| `ug-medical.html` | Undergraduate medical programmes |
| `ug-others.html` | Other undergraduate programmes |

These responsibilities are inferred from filenames and should be verified against the actual page content.

—

## 4. Course Classification

The course catalogue should support consistent classification across disciplines and qualification levels.

### 4.1 Medical and healthcare

Relevant areas include:

- MBBS.
- BDS.
- BAMS.
- BHMS.
- BUMS.
- BSMS.
- BPT.
- BOT.
- B.Sc. Nursing.
- Paramedical programmes.
- Allied health sciences.
- MD.
- MS.
- MDS.
- Medical super-specialty programmes.

Programme availability and eligibility must be verified against the applicable regulatory authority and institution.

### 4.2 Engineering and technology

Relevant areas include:

- Computer Science Engineering.
- Information Technology.
- Electronics and Communication Engineering.
- Mechanical Engineering.
- Civil Engineering.
- Electrical Engineering.
- Artificial Intelligence and Machine Learning.
- Data Science.
- Cybersecurity.
- Other recognized engineering disciplines.

### 4.3 Law

Relevant programme categories include:

- BA LL.B.
- BBA LL.B.
- B.Com LL.B.
- LL.B.
- LL.M.
- Other recognized legal education programmes.

### 4.4 Ayurveda and homeopathy

Relevant categories include:

- Bachelor of Ayurvedic Medicine and Surgery.
- Bachelor of Homeopathic Medicine and Surgery.
- Postgraduate programmes.
- Recognized diploma and certificate programmes.

### 4.5 General and other courses

Additional academic categories may include:

- Science.
- Commerce.
- Arts and humanities.
- Management.
- Economics.
- Computer applications.
- Hospitality.
- Design.
- Agriculture.
- Education.
- Vocational and professional programmes.

Do not treat this illustrative classification as confirmation that every programme is currently listed on the website.

—

## 5. Undergraduate and Postgraduate Classification

Course pages should distinguish undergraduate and postgraduate programmes clearly.

| Classification | Typical qualification |
|—|—|
| Undergraduate | Bachelor’s degree |
| Postgraduate | Master’s degree |
| Doctoral | Ph.D. and equivalent doctoral programmes |
| Diploma | Recognized diploma qualification |
| Certificate | Certificate programme |
| Professional | Profession-specific qualification |

### Undergraduate pages

`ug-engineering.html`, `ug-medical.html`, and `ug-others.html` should organize undergraduate programmes.

Recommended information:

- Course title.
- Qualification awarded.
- Duration.
- Eligibility.
- Required subjects.
- Entrance examination.
- Admission process.
- Institution options.
- Fee information.
- Career opportunities.

### Postgraduate pages

`pg-engineering.html`, `pg-medical.html`, and `pg-others.html` should organize postgraduate programmes.

Recommended information:

- Course title.
- Previous qualification required.
- Minimum marks or grade requirements.
- Entrance examination.
- Duration.
- Specializations.
- Admission procedure.
- Institution options.
- Fee information.
- Career pathways.

### General postgraduate page

`pg-general.html` should cover postgraduate programmes outside the dedicated engineering and medical categories, subject to the actual content and catalogue design.

—

## 6. Recommended Course Information Schema

Course information should be maintained consistently.

Suggested conceptual record:

```json
{
  “courseId”: “COURSE-001”,
  “slug”: “sample-course”,
  “name”: “Sample Course”,
  “discipline”: “Engineering”,
  “level”: “Undergraduate”,
  “qualification”: “Bachelor’s Degree”,
  “duration”: {
    “value”: null,
    “unit”: “years”
  },
  “eligibility”: {
    “qualification”: [],
    “subjects”: [],
    “minimumMarks”: null
  },
  “entranceExams”: [],
  “specializations”: [],
  “careerOptions”: [],
  “academicSession”: null,
  “source”: [],
  “lastVerified”: null,
  “status”: “draft”
}
```

This is a proposed data structure, not a declaration that an existing JSON schema uses these fields.

### Data management rules

- Use stable course identifiers.
- Use lowercase, hyphen-separated slugs.
- Separate course information from HTML presentation where practical.
- Avoid duplicating the same course record across multiple pages.
- Track academic-session changes.
- Preserve source references.
- Distinguish verified data from estimates.
- Do not invent eligibility requirements or programme duration.

—

## 7. Course Eligibility and Entrance Examinations

Eligibility information must be specific to the programme, institution, and academic session.

Where relevant, include:

- Minimum educational qualification.
- Required subjects.
- Minimum aggregate marks.
- Age requirements.
- Entrance examination.
- Category-specific criteria.
- Domicile requirements.
- Additional institutional requirements.

Examples of examination categories include:

- NEET UG.
- NEET PG.
- JEE Main.
- JEE Advanced.
- CUET UG.
- CUET PG.
- CLAT.
- GATE.
- Other recognized entrance examinations.

Do not imply that an examination is mandatory for every institution offering a particular course. Verify the applicable admission route.

—

## 8. Course Fees and Admission Guidance

Course pages should link to the relevant education resources where available.

Recommended internal connections:

- `/education/admissions.html`
- `/education/eligibility.html`
- `/education/entrance-exams.html`
- `/education/counselling.html`
- `/education/fees.html`
- `/education/fee-comparison.html`
- `/education/colleges.html`
- `/education/universities.html`
- `/education/scholarships.html`
- `/education/official-documents.html`

Confirm that these routes exist and resolve correctly before publishing links.

### Fee information standards

Where fees are displayed, identify:

- Institution.
- Course.
- Academic session.
- Fee category.
- Tuition fee.
- Additional mandatory charges.
- Hostel and accommodation charges, if applicable.
- Refund policy.
- Official source.
- Last verification date.

—

## 9. Career Guidance

Course information should help students understand possible academic and professional pathways.

Relevant content may include:

- Career opportunities.
- Higher education options.
- Professional licensing requirements.
- Internship pathways.
- Skill requirements.
- Industry opportunities.
- Employment sectors.
- Further specialization.

MedOrbits Global may connect course discovery with its career guidance, job assistance, recruitment, and student support services.

Do not guarantee employment, salary, admission, or professional licensing outcomes.

—

## 10. Design and User Experience

All course pages should follow the MedOrbits Global design system.

### Brand palette

| Token | Color |
|—|—|
| Forest green | `#162D25` |
| Deep green | `#203B30` |
| Champagne gold | `#D6B779` |
| Warm cream | `#F5EBD8` |
| Warm sand | `#E8DDC9` |

Additional colors may include sage, lavender, peach, warm grey, and soft blue-grey.

### Interface requirements

- Avoid pure-white and transparent section backgrounds.
- Use warm-tinted backgrounds with strong text contrast.
- Maintain consistent page headers and navigation.
- Provide clear course categories and filters.
- Support mobile, tablet, and desktop layouts.
- Prevent horizontal overflow.
- Keep long course titles readable.
- Use accessible forms and controls.
- Provide clear empty, loading, and error states.
- Ensure every visible action performs its advertised function.

—

## 11. SEO and Accessibility

### SEO requirements

Each course page should have:

- Unique page title.
- Relevant meta description.
- Canonical URL.
- Descriptive headings.
- Relevant internal links.
- Structured data where appropriate.
- Clear course-specific content.
- Accurate academic-session information.

### Accessibility requirements

- Semantic HTML.
- Logical heading hierarchy.
- Keyboard-accessible navigation.
- Visible focus states.
- Descriptive link labels.
- Accessible form labels.
- Sufficient color contrast.
- Meaningful alternative text for images.
- Responsive tables and comparison layouts.

—

## 12. Security and Content Governance

Course pages may link to application and enquiry workflows.

Follow these requirements:

- Validate form submissions on the server.
- Do not expose API keys in frontend code.
- Protect student application information.
- Use HTTPS.
- Restrict access to private documents.
- Avoid publishing personal student information.
- Keep official source links current.
- Review externally supplied content before publication.

—

## 13. Naming and Maintenance

The currently visible filenames are descriptive and mostly follow lowercase kebab-case.

Maintain these conventions for future pages:

```text
course-name.html
qualification-level-category.html
discipline-specialization.html
```

Examples:

```text
ug-engineering.html
pg-engineering.html
computer-science-it.html
ayurvedic-and-homeo.html
```

Before renaming existing files:

1. Check their contents.
2. Search all internal links.
3. Search JavaScript references.
4. Check sitemap entries.
5. Check deployment rewrites.
6. Add redirects where necessary.
7. Update documentation.

Do not create multiple pages for the same course category without a clear content or routing reason.

—

## 14. Quality Assurance Checklist

### Content

- [ ] Course names are accurate.
- [ ] Qualification levels are correct.
- [ ] Eligibility is verified.
- [ ] Duration is verified.
- [ ] Entrance examinations are applicable.
- [ ] Fee information identifies its academic session.
- [ ] Career information is not misleading.
- [ ] Official references are provided where appropriate.

### Technical

- [ ] All HTML pages load correctly.
- [ ] Internal links work.
- [ ] Navigation is consistent.
- [ ] Mobile layouts are responsive.
- [ ] No horizontal overflow.
- [ ] Images have appropriate alternative text.
- [ ] Forms validate correctly.
- [ ] No browser-console errors.
- [ ] SEO metadata is present.

### Maintenance

- [ ] Academic-session information is reviewed.
- [ ] Outdated content is updated.
- [ ] Duplicate pages are reviewed.
- [ ] Source references are maintained.
- [ ] Changes are documented.

—

## 15. Implementation Status

This README describes the visible course directory and a recommended content-management standard.

The following remain unverified:

- Actual HTML page contents.
- Course catalogue completeness.
- Existing JSON data connections.
- Backend API integration.
- Search and filtering functionality.
- Eligibility calculation logic.
- Application workflow integration.
- Live admission and fee data.

Update this documentation after inspecting the individual pages and their supporting data files.

—

**MedOrbits Global**  
*Course Discovery • Academic Pathways • Admissions • Career Guidance*
