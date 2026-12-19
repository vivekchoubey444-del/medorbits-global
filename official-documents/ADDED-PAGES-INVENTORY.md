# MEDORBITS GLOBAL
# ADDED PAGES INVENTORY

**Document ID:** MO-DOC-WEB-001  
**Document Version:** 1.0.0  
**Project Version:** 3.2.2  
**Document Type:** Official Project Register  
**Classification:** Internal  
**Status:** Active  
**Last Updated:** 2026-12-18  
**Owner:** MedOrbits Global

—

## 1. Purpose

This document maintains the official inventory of pages added to the MedOrbits Global platform.

It provides a centralized record of:

- Newly created website pages.
- New admission and course pages.
- Student and applicant service pages.
- Career and recruitment pages.
- Administrative and operational pages.
- API-backed frontend pages.
- Legal, compliance, and policy pages.
- Supporting pages such as search, help, and error pages.

This register helps prevent duplicate pages, missing navigation entries, broken routes, incomplete integrations, and undocumented changes.

—

## 2. Inventory Management Policy

Every newly introduced page must be recorded in this document.

A page must not be marked as implemented or verified solely because its filename or route exists.

Each entry must have:

1. A unique page ID.
2. A page name.
3. A canonical route.
4. A source file path.
5. A page category.
6. An implementation status.
7. Relevant dependencies.
8. Verification evidence.
9. An assigned owner or responsible team.
10. An update date.

### Status definitions

| Status | Meaning |
|—|—|
| Proposed | Suggested but not approved |
| Approved | Approved for development |
| Planned | Included in the development plan |
| In Progress | Currently being developed |
| Implemented | Page source has been created |
| Integrated | Connected to required application services |
| Verified | Passed applicable checks |
| Published | Available in the intended deployment |
| Deprecated | Scheduled for removal |
| Removed | No longer part of the platform |

**Important:** `Implemented`, `Integrated`, `Verified`, and `Published` are separate lifecycle states.

—

## 3. Page ID Convention

Use the following ID format:

```text
MO-PAGE-[CATEGORY]-[SEQUENCE]
```

Examples:

```text
MO-PAGE-PUB-001
MO-PAGE-ADM-001
MO-PAGE-CRS-001
MO-PAGE-STD-001
MO-PAGE-CAR-001
MO-PAGE-ADMINS-001
```

### Category codes

| Code | Category |
|—|—|
| PUB | Public website |
| ADM | Admissions |
| CRS | Courses and education |
| STD | Student services |
| DOC | Documents |
| CAR | Career and recruitment |
| SCH | Scholarships |
| UNI | Universities and colleges |
| ACC | Authentication and accounts |
| DASH | Dashboards |
| ADMINS | Administration |
| LEG | Legal and compliance |
| API | API documentation |
| SYS | System and utility pages |

—

## 4. Initial Page Inventory

The following entries consolidate pages previously requested for the MedOrbits website. Their actual implementation and deployment status must be confirmed against the repository.

### 4.1 Public website pages

| Page ID | Page name | Suggested route | Source file | Recorded status |
|—|—|—|—|—|
| MO-PAGE-PUB-001 | Home | `/` | `index.html` | Requested |
| MO-PAGE-PUB-002 | About | `/about` | `pages_about.html` | Requested |
| MO-PAGE-PUB-003 | Courses | `/courses` | `courses.html` | Requested |
| MO-PAGE-PUB-004 | Contact | `/contact` | `contact.html` | Requested |
| MO-PAGE-PUB-005 | Search | `/search` | `search.html` | Requested |
| MO-PAGE-PUB-006 | Request Guidance | `/request-guidance` | `request-guidance.html` | Requested |
| MO-PAGE-PUB-007 | Help Centre | `/help-centre` | `help-centre.html` | Requested |
| MO-PAGE-PUB-008 | Sitemap | `/sitemap` | `sitemap.html` | Requested |
| MO-PAGE-PUB-009 | Brochures | `/brochures` | `brochures.html` | Requested |
| MO-PAGE-SYS-001 | Not Found | `/404` | `404.html` | Requested |
| MO-PAGE-SYS-002 | Offline | `/offline` | `offline.html` | Requested |

### 4.2 Course and admission pages

| Page ID | Page name | Suggested route | Source file | Recorded status |
|—|—|—|—|—|
| MO-PAGE-CRS-001 | MBBS Admissions | `/courses/mbbs` | To be confirmed | Requested |
| MO-PAGE-CRS-002 | BDS Admissions | `/courses/bds` | To be confirmed | Requested |
| MO-PAGE-CRS-003 | BAMS Admissions | `/courses/bams` | To be confirmed | Requested |
| MO-PAGE-CRS-004 | BUMS Admissions | `/courses/bums` | To be confirmed | Requested |
| MO-PAGE-CRS-005 | Paramedical Courses | `/courses/paramedical` | To be confirmed | Requested |
| MO-PAGE-ADM-001 | NEET UG Admission Guide | `/admissions/neet-ug` | To be confirmed | Requested |
| MO-PAGE-ADM-002 | MBBS Admission Process | `/admissions/mbbs/process` | To be confirmed | Requested |
| MO-PAGE-ADM-003 | Admission Eligibility | `/admissions/eligibility` | To be confirmed | Requested |
| MO-PAGE-ADM-004 | Admission Documents | `/admissions/documents` | To be confirmed | Requested |
| MO-PAGE-ADM-005 | Counselling Information | `/admissions/counselling` | To be confirmed | Requested |
| MO-PAGE-ADM-006 | Fee Structure | `/admissions/fees` | To be confirmed | Requested |

### 4.3 Student services pages

| Page ID | Page name | Suggested route | Source file | Recorded status |
|—|—|—|—|—|
| MO-PAGE-STD-001 | Student Support | `/student-support` | To be confirmed | Planned |
| MO-PAGE-DOC-001 | Document Assistance | `/student-services/documents` | To be confirmed | Planned |
| MO-PAGE-SCH-001 | Scholarship Assistance | `/student-services/scholarships` | To be confirmed | Planned |
| MO-PAGE-STD-002 | Accommodation Assistance | `/student-services/accommodation` | To be confirmed | Planned |
| MO-PAGE-STD-003 | Application Tracking | `/student/application-tracking` | To be confirmed | Planned |

### 4.4 Career and recruitment pages

| Page ID | Page name | Suggested route | Source file | Recorded status |
|—|—|—|—|—|
| MO-PAGE-CAR-001 | Career Guidance | `/careers/guidance` | To be confirmed | Planned |
| MO-PAGE-CAR-002 | Job Assistance | `/careers/job-assistance` | To be confirmed | Planned |
| MO-PAGE-CAR-003 | Internship Opportunities | `/careers/internships` | To be confirmed | Planned |
| MO-PAGE-CAR-004 | Recruitment Services | `/recruitment` | To be confirmed | Planned |
| MO-PAGE-CAR-005 | Employer Services | `/employers` | To be confirmed | Planned |

—

## 5. Additional Page Register

Use this section to register new pages introduced after the initial inventory.

| Page ID | Page name | Route | Source file | Category | Status | Date added |
|—|—|—|—|—|—|—|
| — | — | — | — | — | — | — |

### New page registration template

Copy this template for each new page.

```markdown
### [PAGE ID] - [PAGE NAME]

- **Page ID:**
- **Page name:**
- **Category:**
- **Route:**
- **Source file:**
- **Page type:**
- **Status:**
- **Date created:**
- **Last updated:**
- **Owner:**

#### Purpose
Describe the purpose of the page.

#### Dependencies
- Required components:
- Required APIs:
- Required JSON data:
- Required authentication:
- Required permissions:

#### Navigation
- Parent page:
- Breadcrumb:
- Footer link:
- Sitemap entry:

#### SEO
- Page title:
- Meta description:
- Canonical URL:
- Robots directive:

#### Accessibility
- Semantic HTML:
- Keyboard navigation:
- Screen-reader support:
- Responsive behavior:

#### Verification
- [ ] Source file exists.
- [ ] Route resolves.
- [ ] Navigation updated.
- [ ] Sitemap updated.
- [ ] SEO metadata checked.
- [ ] Responsive layout checked.
- [ ] Accessibility checked.
- [ ] API integration tested.
- [ ] Security reviewed.
- [ ] Production deployment verified.

#### Evidence
- Test reference:
- Pull request:
- Commit:
- Deployment reference:

#### Notes
Additional implementation details.
```

—

## 6. Required Page Standards

Every new page must follow the MedOrbits platform standards.

### 6.1 Design and interface

- Responsive layouts for mobile, tablet, and desktop.
- Consistent typography and spacing.
- No pure-white or transparent content sections.
- Use approved warm, premium, light-tinted backgrounds.
- Maintain sufficient text and interface contrast.
- Prevent horizontal overflow and broken word wrapping.
- Use reusable components rather than duplicated page-specific code.

### 6.2 Technical standards

- Use the established frontend architecture.
- Follow the configured JavaScript or TypeScript module conventions.
- Use centralized route definitions where available.
- Load structured education data from approved JSON sources.
- Avoid hardcoded admission dates, fees, cutoffs, and seat counts.
- Validate API responses and handle loading, empty, and error states.
- Avoid exposing secrets or private API credentials in frontend code.

### 6.3 Localization

New public-facing pages should support the project’s internationalization architecture where applicable.

Configured language identifiers:

```text
en, hi, bn, as, ne, mr, gu, pa, ur, or,
ps, fa, fr, de, es, zh, ar, ru, ka, kk, uz, ky
```

Use translation keys instead of embedding repeated interface text directly in components.

—

## 7. Navigation and Routing Requirements

Whenever a page is added, review the following:

| Component | Required action |
|—|—|
| Header navigation | Add the page if appropriate |
| Footer navigation | Add the relevant link |
| Breadcrumbs | Define parent-child hierarchy |
| Sitemap | Include indexable public pages |
| Search index | Include searchable pages |
| Internal links | Update relevant references |
| Route configuration | Register the canonical route |
| Redirect configuration | Add redirects if replacing an existing route |

Private dashboards, authentication pages, and restricted application pages must not automatically be included in the public sitemap.

—

## 8. Data and API Dependencies

A page that depends on external or structured data must document its data source.

Potential MedOrbits data sources include:

```text
data/
├── admissions/
├── education/
│   ├── medical/
│   │   └── ug/
│   │       └── neet-ug/
│   │           ├── 2025-26/
│   │           └── 2026-27/
├── universities/
├── colleges/
├── scholarships/
├── courses/
├── fees/
├── documents/
├── entrance-exams/
├── career-options/
├── jobs/
├── notifications/
└── faqs/
```

The paths above are architectural references. Register only the files that actually exist in the repository.

For every page with a data dependency, record:

- Data file or API endpoint.
- Data schema or response contract.
- Last updated date.
- Data owner.
- Validation method.
- Fallback behavior.

—

## 9. Verification and Acceptance Criteria

A page may be marked `Verified` only after applicable checks pass.

### Functional checks

- [ ] Page loads without runtime errors.
- [ ] Correct route and canonical URL.
- [ ] Internal links work.
- [ ] Forms validate input.
- [ ] API integrations return expected responses.
- [ ] Empty and failure states are handled.
- [ ] No duplicate route conflicts.

### Quality checks

- [ ] Mobile responsiveness.
- [ ] Tablet responsiveness.
- [ ] Desktop responsiveness.
- [ ] Accessibility review.
- [ ] SEO metadata review.
- [ ] Performance review.
- [ ] Browser compatibility.

### Security checks

- [ ] Authentication requirements reviewed.
- [ ] Authorization requirements reviewed.
- [ ] User input validated.
- [ ] Sensitive information protected.
- [ ] No exposed credentials.
- [ ] No unauthorized data disclosure.

—

## 10. Change History

| Version | Date | Change | Status |
|—|—|—|—|
| 1.0.0 | 2026-12-18 | Initial added-pages inventory established | Active |

Update this section whenever the inventory structure or registered pages change.

—

## 11. Governance

The following rules apply to all contributors:

1. Register new pages before or alongside implementation.
2. Assign unique page IDs.
3. Do not reuse retired page IDs.
4. Keep route names consistent with the routing architecture.
5. Update the sitemap and navigation where applicable.
6. Record all dependencies.
7. Verify actual implementation before changing status.
8. Record deprecated and removed pages.
9. Keep this document synchronized with the repository.
10. Review this inventory during each major release.

—

## 12. Related Documents

| Document | Purpose |
|—|—|
| `README.md` | Repository overview |
| `CHANGELOG.md` | Release history |
| `CONTRIBUTING.md` | Contribution rules |
| `docs/ARCHITECTURE.md` | System architecture |
| `docs/ROUTING.md` | Routing standards |
| `docs/DESIGN-SYSTEM.md` | UI and design standards |
| `docs/ACCESSIBILITY.md` | Accessibility standards |
| `docs/SEO.md` | SEO implementation standards |
| `docs/SECURITY.md` | Security requirements |
| `docs/DATA-DICTIONARY.md` | Data definitions |

These are reference locations; confirm their existence before treating them as available documents.

—

## 13. Official Record Statement

This document is the central inventory for newly added pages within MedOrbits Global.

It records intended and confirmed page changes separately. A recorded page does not automatically imply that the page has been implemented, tested, integrated, or deployed.

**Document owner:** MedOrbits Global  
**Document ID:** MO-DOC-WEB-001  
**Current version:** 1.0.0  
**Project version:** 3.2.2
