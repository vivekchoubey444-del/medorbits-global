# MEDORBITS GLOBAL
# OFFICIAL DOCUMENTS

**Package:** `medorbits-official-documents`  
**Version:** `3.2.2`  
**Module:** Official Documents  
**Document ID:** `MO-DOC-README-001`  
**Status:** Development  
**Classification:** Internal Project Documentation

—

## 1. Overview

The Official Documents module is a public-facing information and resource section of the MedOrbits Global platform.

It provides centralized access to educational documents, admission information, counselling resources, eligibility guidance, application requirements, and verified external resources.

The module is designed to make important educational information easier to discover, understand, and access.

It combines static HTML pages with a shared resource dataset and progressive-enhancement JavaScript.

**Core principle:** Existing HTML and CSS remain the source of truth for page structure and visual presentation.

—

## 2. Objectives

The module aims to:

- Organize official educational resources.
- Provide admission and counselling information.
- Improve resource discoverability.
- Support search and category filtering.
- Provide responsive document navigation.
- Maintain accessible resource cards and controls.
- Connect multiple pages to a shared JSON dataset.
- Preserve functionality when JavaScript or network requests fail.
- Reduce duplicate content.
- Maintain verified source links.
- Provide consistent documentation and page inventory management.

—

## 3. Technology Stack

| Technology | Responsibility |
|—|—|
| HTML5 | Page structure and static content |
| CSS3 | Layout, visual design, and responsive behavior |
| JavaScript ES Modules | Shared page enhancement |
| JSON | Resource dataset |
| Node.js | Validation and maintenance scripts |
| npm | Package and script management |
| Git | Version control |

### Runtime requirements

- Node.js: `^22.19.0 || ^24.0.0 || >=26.0.0`
- npm: `>=10.9.0`
- Package manager: `npm@10.9.0`
- Module system: ES Modules

The module does not currently require a frontend framework or additional runtime dependencies.

—

## 4. Directory Structure

Recommended structure:

```text
official-documents/
│
├── index.html
│
├── INTEGRATION.md
├── ADDED-PAGES-INVENTORY.md
├── README.md
├── manifest.json
├── package.json
├── .gitignore
│
├── scripts/
│   └── validate-resources.js
│
└── tests/
    ├── official-documents.test.js
    └── resources.test.js
```

Shared application assets:

```text
assets/
│
├── data/
│   └── official-document-resources.json
│
├── images/
│   └── documents/
│
└── js/
    └── official-documents.js
```

Existing page-specific HTML and CSS files must retain their current locations.

The directory tree is a recommended structure. Confirm actual repository files before assuming every listed file exists.

—

## 5. Main Integration Files

| File | Responsibility |
|—|—|
| `index.html` | Official Documents landing page |
| `INTEGRATION.md` | Integration requirements |
| `ADDED-PAGES-INVENTORY.md` | Page register |
| `manifest.json` | Module metadata and contracts |
| `package.json` | Package metadata and scripts |
| `.gitignore` | Local artifact exclusions |
| `assets/js/official-documents.js` | Shared page behavior |
| `assets/data/official-document-resources.json` | Resource dataset |
| `assets/images/documents/` | Resource imagery |

### Shared JavaScript responsibilities

The shared script may provide:

- Resource search.
- Category filtering.
- Search reset.
- Resource-card enhancement.
- Resource deduplication.
- Horizontal resource rails.
- Mobile navigation.
- Dynamic copyright year.
- Accessible result announcements.
- Optional checklist and progress interactions.

Each feature must initialize independently so that missing optional controls do not prevent other features from working.

—

## 6. Page Categories

The Official Documents section may contain the following page groups.

### 6.1 Education resources

- Educational records.
- Academic documents.
- Entrance examination information.
- University information.
- College information.
- Course information.

### 6.2 Admission resources

- MBBS admission information.
- BDS admission information.
- BAMS admission information.
- BUMS admission information.
- NEET UG information.
- Counselling guidance.
- Eligibility criteria.
- Admission procedures.
- Fee structures.
- Seat matrix information.

### 6.3 Student documentation

- Identity document guidance.
- Academic certificates.
- Application documents.
- Migration and transfer documents.
- Verification requirements.
- Scholarship documentation.

These categories describe the intended information scope. Individual pages must be registered in `ADDED-PAGES-INVENTORY.md`.

—

## 7. Shared Resource Dataset

Dataset location:

```text
assets/data/official-document-resources.json
```

The JSON document must use a top-level `resources` array.

Example:

```json
{
  “resources”: [
    {
      “id”: “example-resource”,
      “title”: “Official resource”,
      “category”: “education”,
      “categoryLabel”: “Education records”,
      “description”: “A short explanation of this resource.”,
      “url”: “https://example.gov/“,
      “linkLabel”: “Open official resource”,
      “image”: “/assets/images/documents/example.jpg”,
      “imageAlt”: “Description of the image”,
      “keywords”: [
        “education”,
        “records”
      ]
    }
  ]
}
```

The example is illustrative. It is not a verified production resource.

### Required fields

| Field | Description |
|—|—|
| `id` | Stable unique identifier |
| `title` | Resource title |
| `category` | Machine-readable category |
| `description` | Resource explanation |
| `url` | Destination URL |

### Optional fields

| Field | Description |
|—|—|
| `categoryLabel` | Human-readable category |
| `linkLabel` | Link text |
| `image` | Resource image |
| `imageAlt` | Image alternative text |
| `icon` | Approved icon identifier |
| `keywords` | Search terms |
| `rail` | Resource rail identifier |
| `railLabel` | Rail display label |

### Data quality requirements

- IDs must be unique.
- Required fields must be validated.
- Category keys must match the page’s existing filters.
- Resource URLs must be validated.
- Official sources must be editorially verified.
- Malformed records must not break the dataset.
- Optional fields must be handled safely.
- Public JSON must not contain confidential information.

—

## 8. Progressive Enhancement

Static HTML cards must remain available as the baseline.

JavaScript may enhance the page by:

- Loading additional curated resources.
- Applying search and category filtering.
- Improving resource navigation.
- Updating accessible result messages.
- Supporting optional rails and checklists.

If the JSON request fails, existing static content must remain visible.

The shared script must not replace the complete page, navigation, footer, or existing resource grid.

### Resource deduplication

Use stable identifiers:

```html
<article
  class=“resource-card”
  data-category=“education”
  data-resource-id=“example-resource”
>
```

The HTML `data-resource-id` must match the JSON `id`.

A fetched record must not create a second card for an existing resource.

—

## 9. Accessibility Standards

The module should follow semantic HTML and accessible interaction practices.

Requirements:

- Semantic page landmarks.
- Logical heading hierarchy.
- Proper form labels.
- Keyboard-operable controls.
- Visible focus indicators.
- Accessible mobile navigation.
- Synchronized `aria-expanded` state.
- Accessible status announcements.
- Descriptive resource links.
- Appropriate image alternative text.
- Responsive text and card layouts.
- Reduced-motion support.
- No keyboard focus traps.

Accessibility must be tested on both desktop and mobile devices.

—

## 10. Security and Data Integrity

The resource dataset is public-facing.

Never include:

- API keys.
- Passwords.
- Private tokens.
- Confidential student records.
- Personal identity documents.
- Private application details.
- Internal administrative data.

### URL security

Only allow explicitly permitted HTTP(S) destinations.

Reject unsafe schemes such as:

```text
javascript:
data:
file:
blob:
vbscript:
```

### Safe rendering

Use `textContent` or text nodes for resource information.

Never insert untrusted resource values directly through `innerHTML`.

### External links

When opening an external resource in a new tab, use:

```html
rel=“noopener noreferrer”
```

A valid URL does not establish that its destination is an official government source.

—

## 11. Official Resource Verification

Before publication, verify each resource against its responsible authority.

Check:

1. Destination ownership.
2. Relevance to the resource description.
3. Current availability.
4. Unexpected redirects.
5. Applicable academic session.
6. Publication or notification date.
7. Whether the resource has been superseded.

For time-sensitive information, recheck:

- Admission dates.
- NEET requirements.
- Eligibility.
- Counselling schedules.
- Seat matrices.
- Fees.
- Reservation rules.
- Required documents.
- Refund policies.

Where practical, maintain an editorial record containing the source URL, authority, date checked, and responsible reviewer.

Do not present illustrative or unverified URLs as official sources.

—

## 12. Installation and Development

From the project directory:

```bash
cd official-documents
npm install
```

If a lockfile is maintained:

```bash
npm ci
```

The package is private and does not currently require additional runtime dependencies.

### Available commands

```bash
npm run check
npm run check:json
npm run check:syntax
npm run check:package
npm run validate
npm test
npm run audit
```

Run only commands whose corresponding scripts and files have been implemented.

—

## 13. Testing Requirements

### HTML integration

- [ ] Existing HTML structure preserved.
- [ ] Existing CSS preserved.
- [ ] Correct JSON path configured.
- [ ] Correct JavaScript path configured.
- [ ] Shared script loaded only once.
- [ ] Optional elements handled safely.
- [ ] IDs unique.

### Resource dataset

- [ ] Valid UTF-8 JSON.
- [ ] Top-level resources array exists.
- [ ] Required fields validated.
- [ ] Unique IDs.
- [ ] Category values match filter options.
- [ ] URLs verified.
- [ ] Images verified.
- [ ] Malformed records handled safely.

### Functional behavior

- [ ] Search works.
- [ ] Category filtering works.
- [ ] Search and filtering combine correctly.
- [ ] Reset works.
- [ ] Static cards remain visible.
- [ ] Duplicate resources are prevented.
- [ ] Rails work independently.
- [ ] Mobile navigation works.
- [ ] Status messages are accessible.

### Security and accessibility

- [ ] Unsafe URL schemes rejected.
- [ ] Untrusted HTML not executed.
- [ ] Sensitive information excluded.
- [ ] Keyboard navigation tested.
- [ ] Screen-reader announcements tested.
- [ ] Focus indicators visible.
- [ ] Reduced-motion behavior checked.
- [ ] Responsive layouts checked.

—

## 14. Design Preservation Policy

The Official Documents section must follow the established MedOrbits design system.

- Preserve existing page-specific layouts.
- Preserve existing typography.
- Preserve existing navigation and footer structures.
- Preserve established CSS classes and design tokens.
- Avoid pure-white and transparent content sections.
- Use approved premium light-tinted backgrounds.
- Maintain sufficient text contrast.
- Prevent horizontal overflow.
- Keep cards and controls responsive.

Do not introduce a new design system within this module without approval.

—

## 15. Deployment

Before deployment:

1. Verify the actual page routes.
2. Verify the JSON dataset path.
3. Verify the shared JavaScript path.
4. Confirm JSON response headers.
5. Confirm UTF-8 encoding.
6. Confirm asset paths work under the deployment base path.
7. Check CSP compatibility.
8. Verify official resource destinations.
9. Test JSON failure behavior.
10. Test every page using the shared JavaScript.
11. Check browser console and network errors.

A successful HTML response alone does not establish that the module is fully operational.

—

## 16. Version Management

Current module version:

```text
3.2.2
```

Keep the following version references aligned:

- `package.json`
- `manifest.json`
- Root MedOrbits project version

Document structural changes and breaking changes in the module’s change history.

—

## 17. Related Documentation

| Document | Purpose |
|—|—|
| `INTEGRATION.md` | Shared resource integration contract |
| `ADDED-PAGES-INVENTORY.md` | Added page register |
| `manifest.json` | Module metadata |
| `package.json` | Package configuration |
| `.gitignore` | Git exclusion rules |
| `docs/ARCHITECTURE.md` | Platform architecture |
| `docs/ACCESSIBILITY.md` | Accessibility requirements |
| `docs/SECURITY.md` | Security policies |
| `docs/DESIGN-SYSTEM.md` | Visual design standards |

Confirm referenced files exist before relying on them as implemented documentation.

—

## 18. Development Status

| Component | Status |
|—|—|
| Module documentation | Defined |
| Package configuration | Defined |
| Module manifest | Defined |
| Page inventory | Defined |
| Integration contract | Defined |
| Shared JavaScript | Requires implementation verification |
| Resource JSON | Requires implementation verification |
| Resource validation script | Requires implementation verification |
| Automated tests | Requires execution |
| Accessibility testing | Required |
| Security review | Required |
| Production deployment | Not approved |

—

## 19. Maintenance Policy

1. Keep this README synchronized with the actual repository.
2. Register every new page in the page inventory.
3. Verify official sources before publication.
4. Preserve existing page designs.
5. Validate dataset changes.
6. Review shared JavaScript changes against all affected pages.
7. Document breaking changes.
8. Test before deployment.
9. Keep package and manifest versions aligned.
10. Do not mark unverified features as production-ready.

—

## 20. Official Project Statement

The MedOrbits Official Documents module is intended to provide a reliable, accessible, and maintainable information layer for educational documents and admission resources.

Its HTML pages remain useful independently, while shared JavaScript and structured JSON provide optional enhancements.

All published information must be accurate, appropriately sourced, accessible, and maintained against the latest applicable official documentation.

—

**Project:** MedOrbits Global  
**Package:** `medorbits-official-documents`  
**Version:** `3.2.2`  
**Document ID:** `MO-DOC-README-001`  
**Document Status:** Active  
**Production Readiness:** Pending verification
