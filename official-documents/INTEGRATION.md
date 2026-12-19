# MEDORBITS GLOBAL
# OFFICIAL DOCUMENTS — INTEGRATION GUIDE

**Document:** `official-documents/INTEGRATION.md`  
**Document ID:** `MO-DOC-INT-001`  
**Document Version:** `1.0.0`  
**Project Version:** `3.2.2`  
**Classification:** Internal Technical Documentation  
**Status:** Active  
**Last Updated:** 2026-12-18

—

## 1. Purpose

This document defines the integration standards for connecting MedOrbits Official Documents pages to the shared resource dataset and progressive-enhancement JavaScript.

The integration must:

- Preserve existing HTML page structures.
- Preserve existing CSS, typography, colors, and layouts.
- Maintain static HTML content as the baseline.
- Use a shared JSON dataset for resource enhancement.
- Support optional search and category filtering.
- Support resource rails and carousels where present.
- Support accessible mobile navigation.
- Provide safe resource rendering and URL validation.
- Avoid introducing duplicate content or JavaScript initialization.
- Maintain compatibility across official-document pages.

**Design preservation is mandatory.** This integration does not authorize redesigning existing pages or changing unrelated routes.

—

## 2. Integration Architecture

### 2.1 Shared files

Maintain the following shared assets:

| File or directory | Responsibility |
|—|—|
| `assets/js/official-documents.js` | Search, category filtering, resource enhancement, rails, mobile navigation, and supported checklist interactions |
| `assets/data/official-document-resources.json` | Curated resource records |
| `assets/images/documents/` | Locally hosted resource imagery |
| `official-documents/*.html` | Individual official-document pages |
| `official-documents/INTEGRATION.md` | Integration contract and implementation standards |

Keep existing HTML and CSS files in their current locations.

### 2.2 Recommended architecture

```text
MEDORBITS/
│
├── assets/
│   ├── data/
│   │   └── official-document-resources.json
│   │
│   ├── images/
│   │   └── documents/
│   │
│   └── js/
│       └── official-documents.js
│
└── official-documents/
    ├── index.html
    ├── INTEGRATION.md
    ├── ADDED-PAGES-INVENTORY.md
    └── [existing-page-files].html
```

The diagram describes the intended integration layout. Preserve the actual repository structure if the existing deployment uses different locations.

### 2.3 Asset path policy

Use root-relative paths when the site is deployed at the domain root:

```html
<script
  src=“/assets/js/official-documents.js”
  defer
></script>
```

If the site is deployed under a subpath, configure the correct deployment base path.

Do not assume `/` is the deployment root in every hosting environment.

—

## 3. HTML Integration

### 3.1 Resource dataset declaration

Add the dataset path to the existing `<body>` element:

```html
<body
  data-resources-json=“/assets/data/official-document-resources.json”
>
```

If the page already has attributes on `<body>`, preserve them and append `data-resources-json`.

Do not create a second `<body>` element.

Use standard straight quotation marks in HTML attributes.

### 3.2 JavaScript loading

Load the shared JavaScript with `defer`, preferably near the end of `<head>`:

```html
<script
  src=“/assets/js/official-documents.js”
  defer
></script>
```

Requirements:

- Include the shared script only once.
- Do not add a standalone script if the existing application bundle already includes it.
- Do not use inline event handlers.
- Avoid blocking page rendering.
- Do not modify unrelated script loading behavior.

### 3.3 Required optional element IDs

The shared JavaScript may locate these elements:

| ID | Purpose |
|—|—|
| `currentYear` | Dynamic copyright year |
| `menuToggle` | Mobile navigation toggle |
| `mainNav` | Main navigation container |
| `documentSearch` | Resource search input |
| `documentCategory` | Resource category filter |
| `resetDocuments` | Reset search and filters |
| `documentStatus` | Accessible results/status message |
| `documentGrid` | Main resource-card container |

These elements are optional.

A page that does not support a particular feature must not receive empty or decorative controls merely to satisfy this list.

The JavaScript must check whether an element exists before using it.

### 3.4 Accessible mobile navigation

Recommended semantic structure:

```html
<button
  id=“menuToggle”
  type=“button”
  aria-controls=“mainNav”
  aria-expanded=“false”
>
  <span class=“sr-only”>Toggle navigation</span>
</button>

<nav id=“mainNav”>
  <!— Existing navigation —>
</nav>
```

Requirements:

- Synchronize `aria-expanded` with the actual menu state.
- Keep the existing visual design.
- Support keyboard activation.
- Ensure navigation links remain accessible.
- Provide visible focus indicators.
- Avoid trapping keyboard focus.
- Handle menu state consistently after viewport changes.

### 3.5 Accessible search controls

```html
<label for=“documentSearch”>
  Search resources
</label>

<input
  id=“documentSearch”
  type=“search”
  autocomplete=“off”
>

<p
  id=“documentStatus”
  role=“status”
  aria-live=“polite”
  aria-atomic=“true”
></p>
```

Keep existing styling and layout.

The examples define semantic requirements, not a replacement page design.

—

## 4. Resource Cards

### 4.1 Static HTML baseline

Static HTML cards are the primary content baseline.

They must remain useful if:

- JavaScript is disabled.
- The JSON request fails.
- The network is unavailable.
- The shared JavaScript encounters an error.

Example:

```html
<article
  class=“resource-card”
  data-category=“education”
  data-resource-id=“example-resource”
>
  <h3>Official resource</h3>

  <p>
    A short explanation of this resource.
  </p>

  <a href=“https://example.gov/“>
    Open official resource
  </a>
</article>
```

### 4.2 Resource identification

Use:

```html
data-resource-id=“example-resource”
```

The identifier must match the corresponding JSON record’s `id`.

Rules:

- IDs must be stable.
- IDs must be unique within the dataset.
- IDs must be unique within a page.
- Do not use card titles as identifiers.
- Do not generate a second card for an existing static resource.
- Do not remove static cards during enhancement.

### 4.3 Category matching

The `data-category` value must match the JSON `category` field and the corresponding filter option.

Use machine-readable category keys.

Example:

```html
<article
  class=“resource-card”
  data-category=“admissions”
  data-resource-id=“neet-ug-information”
>
```

—

## 5. Resource Rails and Carousels

### 5.1 Required class names

| Selector | Responsibility |
|—|—|
| `.resource-rail` | Individual rail wrapper |
| `.resource-track` | Horizontally scrollable track |
| `.resource-card` | Individual resource |
| `[data-rail-prev]` | Previous control |
| `[data-rail-next]` | Next control |

Example:

```html
<section
  class=“resource-rail”
  aria-label=“Additional resources”
>
  <button
    type=“button”
    data-rail-prev
    aria-label=“Scroll to previous resources”
  >
    Previous
  </button>

  <div
    class=“resource-track”
    tabindex=“0”
  >
    <!— Existing resource cards —>
  </div>

  <button
    type=“button”
    data-rail-next
    aria-label=“Scroll to next resources”
  >
    Next
  </button>
</section>
```

### 5.2 Multiple rails

If multiple rails exist:

- Scope each button to its nearest `.resource-rail`.
- Operate only on the corresponding `.resource-track`.
- Do not use global selectors that accidentally control another rail.
- Keep native horizontal scrolling available.
- Preserve touch gestures.
- Avoid trapping keyboard focus.

### 5.3 Motion behavior

Respect the user’s reduced-motion preference.

Use smooth scrolling only when motion is permitted.

When `prefers-reduced-motion: reduce` is active, use immediate or non-animated scrolling.

—

## 6. JSON Data Contract

### 6.1 Dataset location

```text
assets/data/official-document-resources.json
```

### 6.2 Top-level structure

The dataset must be UTF-8 JSON with a top-level `resources` array.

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
      “icon”: “document”,
      “keywords”: [
        “records”,
        “education”
      ],
      “rail”: “additional”,
      “railLabel”: “Additional resources”
    }
  ]
}
```

This is an illustrative record, not a verified production resource.

### 6.3 Field reference

| Field | Required | Expected value |
|—|—|—|
| `id` | Yes | Stable unique string |
| `title` | Yes | Plain-text title |
| `category` | Yes | Stable category key |
| `categoryLabel` | Recommended | Human-readable category |
| `description` | Yes | Plain-text description |
| `url` | Yes | Validated HTTP(S) URL |
| `linkLabel` | Recommended | Descriptive link text |
| `image` | No | Validated local or HTTP(S) image path |
| `imageAlt` | Recommended with image | Meaningful alternative text |
| `icon` | No | Approved icon token or short text |
| `keywords` | No | Array of plain-text search terms |
| `rail` | No | Stable rail key |
| `railLabel` | No | Human-readable rail label |

### 6.4 Validation rules

The JavaScript must:

1. Verify that the top-level value is an object.
2. Verify that `resources` is an array.
3. Verify that every record is an object.
4. Validate required field types.
5. Validate optional field types when present.
6. Reject invalid resource URLs.
7. Reject invalid image URLs.
8. Skip malformed records individually.
9. Continue processing valid records.
10. Avoid failing the entire page because one record is invalid.

### 6.5 Dataset governance

The JSON file must not contain:

- API keys.
- Passwords.
- Private tokens.
- Personal student information.
- Confidential application records.
- Unpublished internal documents.
- Unverified admission claims.

The dataset is public-facing content and must be reviewed accordingly.

—

## 7. Category Filtering

### 7.1 Example filter

```html
<select id=“documentCategory”>
  <option value=“all”>All categories</option>
  <option value=“education”>Education records</option>
  <option value=“admissions”>Admissions and counselling</option>
  <option value=“identity”>Identity documents</option>
</select>
```

### 7.2 Category contract

The category key is a machine-readable identifier.

For example:

```text
education
admissions
identity
```

Do not use display labels as category values.

The following values must match exactly:

```text
JSON category
=
HTML data-category
=
HTML option value
```

If the existing pages already use different category keys, preserve those keys and update the dataset accordingly.

### 7.3 Filtering behavior

Filtering must:

- Work with static cards.
- Work with enhanced cards.
- Support category selection.
- Support the `all` option.
- Combine correctly with search.
- Update the accessible status region.
- Avoid removing underlying content.

—

## 8. Search Behavior

Search should be case-insensitive.

Where practical, search these fields:

- Title.
- Description.
- Category label.
- Keywords.

Search must:

- Work with existing static cards.
- Work with JSON-enhanced cards.
- Combine with category filtering.
- Handle empty search strings.
- Ignore missing optional fields safely.
- Avoid interpreting user input as HTML.
- Update the result count.

Example status messages:

```text
Showing 12 resources.
Showing 3 resources.
No matching resources found.
Resource data could not be loaded. Existing resources remain available.
```

Do not announce excessively on every minor DOM update.

—

## 9. Reset Behavior

The reset control must restore:

- Search input to its default value.
- Category filter to `all`, when available.
- All applicable resources to their default visibility.
- The results status message.

The reset function must not:

- Delete static cards.
- Delete JSON records.
- Change unrelated form fields.
- Reset unrelated page interactions.

If a page does not contain the reset control, skip reset initialization without throwing an error.

—

## 10. Progressive Enhancement and Safe Rendering

The shared script must enhance the existing page rather than replace it.

### 10.1 Static-content preservation

If fetching fails:

- Preserve all existing static cards.
- Do not clear the resource grid.
- Do not hide the entire content area.
- Display a concise status message only where a status element exists.

### 10.2 Deduplication

Compare:

```text
HTML data-resource-id
=
JSON id
```

Do not append a second card for an existing resource.

### 10.3 URL validation

Only permit explicitly approved URL schemes:

```text
https:
http:
```

For official resources, prefer HTTPS.

Reject:

```text
javascript:
data:
file:
blob:
vbscript:
```

A valid HTTP(S) URL does not prove that a destination is official.

### 10.4 Image validation

Validate images independently of resource links.

Allow only:

- Approved local document-image paths.
- Validated HTTP(S) image URLs.

Use:

```html
<img
  src=“/assets/images/documents/example.jpg”
  alt=“Description of the image”
  loading=“lazy”
  decoding=“async”
>
```

Do not render images with unsafe or malformed URLs.

### 10.5 Safe text rendering

Use:

```javascript
element.textContent = value;
```

Or create text nodes.

Never interpolate untrusted resource values into `innerHTML`.

Do not treat titles, descriptions, labels, keywords, or URLs as trusted HTML.

### 10.6 External links

When opening a link in a new tab is justified, use:

```html
<a
  href=“https://example.gov/“
  target=“_blank”
  rel=“noopener noreferrer”
>
  Open official resource
</a>
```

Do not force new tabs unnecessarily.

### 10.7 Duplicate initialization

The script must prevent repeated event listener registration.

Use a page-level initialization guard or equivalent idempotent initialization strategy.

### 10.8 Optional controls

Every optional feature must be initialized independently.

A missing search input must not prevent mobile navigation from working.

A missing rail must not prevent the resource grid from initializing.

—

## 11. Official-Source Verification

Before adding or publishing a resource, editorial verification is mandatory.

### Verification procedure

1. Open the destination URL.
2. Confirm the responsible authority or explicitly linked service provider.
3. Check that the destination is relevant to the resource description.
4. Check for unexpected redirects.
5. Prefer official authority portals and original notices.
6. Record the date checked for time-sensitive information.
7. Recheck admission-related details before publication.

### Time-sensitive information

The following must be checked against the latest applicable official notice:

- Admission schedules.
- Eligibility criteria.
- NEET-related requirements.
- Counselling schedules.
- Fee structures.
- Seat matrices.
- Document requirements.
- Reservation rules.
- Refund policies.
- Application deadlines.

A resource listing must never imply guaranteed admission, eligibility, seat allotment, approval, or financial assistance.

—

## 12. Accessibility Requirements

Test on desktop, tablet, and mobile.

### Navigation

- Keyboard-operable menu button.
- Correct `aria-expanded` state.
- Correct `aria-controls` reference.
- Visible focus indicators.
- Accessible navigation links.

### Search and filtering

- Real labels for inputs.
- Keyboard-operable controls.
- Accessible status announcements.
- Meaningful result counts.
- No excessive announcements.

### Resource cards

- Logical heading hierarchy.
- Descriptive link text.
- Appropriate image alternative text.
- No unnecessary focusable elements.

### Rails

- Touch-scrollable tracks.
- Keyboard-accessible controls.
- Correct rail association.
- No focus trapping.
- Reduced-motion support.

### Responsive layout

- No horizontal page overflow.
- Cards reflow correctly.
- Controls remain accessible at narrow widths.
- Text remains readable at increased zoom.

### Checklists

Where checklist functionality exists:

- Use native checkbox elements.
- Associate labels with controls.
- Support keyboard operation.
- Provide understandable completion states.
- Do not rely on color alone.

—

## 13. Test Plan

Complete this checklist after integration.

### HTML integration

- [ ] Existing body element retained.
- [ ] Correct JSON path configured.
- [ ] Shared JavaScript path configured.
- [ ] Script included only once.
- [ ] Script loaded with `defer`.
- [ ] IDs are unique.
- [ ] Optional controls are handled safely.

### JSON validation

- [ ] Valid UTF-8 JSON.
- [ ] Valid top-level resources array.
- [ ] Unique resource IDs.
- [ ] Required fields validated.
- [ ] Optional fields validated.
- [ ] Category values match page filters.
- [ ] Production links verified.
- [ ] Image paths verified.

### Functional behavior

- [ ] Static cards remain visible without JavaScript.
- [ ] Static cards remain visible when JSON loading fails.
- [ ] JSON records are not duplicated.
- [ ] Search works.
- [ ] Category filtering works.
- [ ] Search and filtering work together.
- [ ] Reset restores default values.
- [ ] Results status updates correctly.
- [ ] Each rail controls its own track.
- [ ] Mobile navigation works.

### Security

- [ ] Unsafe URL schemes rejected.
- [ ] Image URLs validated independently.
- [ ] Resource text rendered safely.
- [ ] No untrusted `innerHTML` insertion.
- [ ] External links use safe attributes when opening new tabs.
- [ ] No secrets in the public dataset.
- [ ] Malformed records do not break the page.

### Accessibility and deployment

- [ ] Keyboard navigation tested.
- [ ] Screen-reader status announcements tested.
- [ ] Focus indicators checked.
- [ ] Reduced-motion behavior checked.
- [ ] Responsive behavior checked.
- [ ] Browser console checked.
- [ ] Network requests checked.
- [ ] Production asset paths verified.

—

## 14. Troubleshooting

| Symptom | Possible cause | Corrective action |
|—|—|—|
| JSON resources do not appear | Incorrect path or invalid JSON | Inspect the network response and JSON syntax |
| Static cards disappear | Grid replaced during enhancement | Preserve existing static markup |
| Duplicate cards appear | Missing or inconsistent IDs | Use stable resource IDs |
| Search returns no results | Search fields or category mismatch | Verify searchable fields and category keys |
| Rail controls do not work | Incorrect control-to-track association | Scope controls to their nearest rail |
| Mobile menu is inconsistent | ARIA state not synchronized | Update state on every open/close path |
| Images fail to load | Incorrect paths or unsafe URLs | Verify image source and response status |
| Status messages repeat excessively | Excessive live-region updates | Announce meaningful state changes only |
| JavaScript runs twice | Duplicate script inclusion | Remove duplicate script or add initialization guard |
| Page breaks under JSON failure | Fetch failure is not isolated | Keep static content independent of fetch |

—

## 15. Deployment Requirements

Before deployment:

1. Commit HTML, JavaScript, JSON, CSS, and image assets together where practical.
2. Verify the deployed asset paths.
3. Serve JSON with an appropriate JSON content type.
4. Use UTF-8 encoding.
5. Verify the deployment base path.
6. Check CSP rules for the script and approved resource hosts.
7. Ensure public resources contain no confidential data.
8. Test every page that uses the shared script.
9. Verify production links.
10. Re-test after shared JavaScript changes.

### Deployment acceptance

A deployment must not be considered complete merely because the HTML page loads.

The JSON request, resource rendering, filtering, navigation, accessibility, and failure behavior must also be verified.

—

## 16. Maintenance and Change Management

When updating the integration:

- Preserve existing page-specific content.
- Preserve existing CSS and design tokens.
- Update the JSON contract before introducing incompatible fields.
- Maintain backward compatibility where practical.
- Document breaking changes.
- Test every affected page.
- Update the page inventory when new pages are introduced.
- Update the change history.

Do not modify unrelated routes, components, or shared application services as part of a routine resource-data update.

—

## 17. Related Documents

| Document | Purpose |
|—|—|
| `official-documents/ADDED-PAGES-INVENTORY.md` | Page inventory |
| `official-documents/.gitignore` | Local artifact exclusions |
| `README.md` | Repository overview |
| `docs/ARCHITECTURE.md` | Platform architecture |
| `docs/ACCESSIBILITY.md` | Accessibility standards |
| `docs/SECURITY.md` | Security standards |
| `docs/SEO.md` | Search-engine optimization |
| `docs/DESIGN-SYSTEM.md` | Visual design standards |

Confirm the existence of referenced documents before treating them as implemented project documentation.

—

## 18. Document Change History

| Version | Date | Description |
|—|—|—|
| 1.0.0 | 2026-12-18 | Initial official-documents integration guide |

—

## 19. Official Maintenance Statement

The existing HTML and CSS remain the source of truth for page structure and visual presentation.

This document defines the shared data, behavior, accessibility, security, and deployment contracts for the Official Documents section.

It does not authorize replacing established page designs, deleting static content, changing unrelated routes, or introducing unverified official resources.

**Document owner:** MedOrbits Global  
**Document ID:** MO-DOC-INT-001  
**Document version:** 1.0.0  
**Project version:** 3.2.2
