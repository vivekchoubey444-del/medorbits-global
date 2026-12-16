# MedOrbits — Illustration Assets

**Directory:** `assets/images/illustrations/`  
**Category:** Frontend Visual Assets  
**Purpose:** Centralized management of illustrations used throughout the MedOrbits website, dashboards, admission portals, student services and informational pages.

—

## 1. Directory Structure

```text
assets/
└── images/
    └── illustrations/
        ├── README.md
        ├── branding/
        │   └── .gitkeep
        ├── education/
        │   └── .gitkeep
        ├── admissions/
        │   └── .gitkeep
        ├── medical/
        │   └── .gitkeep
        ├── students/
        │   └── .gitkeep
        ├── career/
        │   └── .gitkeep
        ├── services/
        │   └── .gitkeep
        ├── dashboard/
        │   └── .gitkeep
        ├── empty-states/
        │   └── .gitkeep
        ├── errors/
        │   └── .gitkeep
        ├── onboarding/
        │   └── .gitkeep
        └── backgrounds/
            └── .gitkeep
```

## 2. Illustration Categories

| Directory | Intended use |
|—|—|
| `branding/` | Platform identity and brand illustrations |
| `education/` | Courses, learning and academic information |
| `admissions/` | Application and counselling workflows |
| `medical/` | Medical education and healthcare themes |
| `students/` | Student life and student support |
| `career/` | Career guidance, recruitment and employment |
| `services/` | Consultancy and platform services |
| `dashboard/` | Dashboard visual elements |
| `empty-states/` | No data, no results and empty screens |
| `errors/` | Error and maintenance pages |
| `onboarding/` | Registration and user onboarding |
| `backgrounds/` | Decorative backgrounds and section artwork |

## 3. Supported Formats

| Format | Recommended usage |
|—|—|
| SVG | Scalable vector illustrations |
| WebP | Optimized web illustrations |
| PNG | Transparency and detailed artwork |
| AVIF | High-compression modern image delivery |
| JPEG | Photographic illustrations without transparency |
| Lottie JSON | Lightweight vector animations, where supported |

Prefer SVG for vector artwork and WebP or AVIF for raster illustrations.

## 4. Naming Convention

Use descriptive, lowercase, hyphen-separated filenames.

Recommended pattern:

```text
{category}-{subject}-{variant}.{extension}
```

Examples:

```text
education-online-learning.svg
admissions-application-process.svg
medical-medical-student.webp
career-job-placement.svg
students-student-support.svg
services-admission-guidance.svg
dashboard-analytics-overview.svg
empty-states-no-applications.svg
errors-page-not-found.svg
onboarding-create-account.svg
backgrounds-academic-pattern.webp
```

Naming rules:

- Use lowercase filenames.
- Use hyphens instead of spaces.
- Avoid generic names such as `image1.svg`.
- Use meaningful subject descriptions.
- Add a variant suffix when multiple versions exist.
- Avoid unnecessary duplicate exports.

## 5. Visual Design Standards

All illustrations should follow the MedOrbits visual identity.

### Brand consistency

- Use approved MedOrbits brand colors.
- Maintain consistent illustration proportions.
- Prefer clean, modern and professional artwork.
- Use balanced compositions and clear visual hierarchy.
- Maintain consistent stroke weights across related SVG assets.
- Avoid excessive decorative details.

### Background and contrast

- Use coordinated light-tinted backgrounds.
- Support the platform’s champagne, sand, sage, lavender, peach, warm grey and soft blue-grey palette.
- Avoid pure-white section backgrounds in website layouts.
- Maintain sufficient contrast between artwork and surrounding content.
- Ensure illustrations remain legible on mobile screens.

### Composition

- Keep important subjects within safe visual boundaries.
- Avoid unnecessary text embedded in illustrations.
- Prefer reusable artwork that can support multiple page layouts.
- Ensure decorative artwork does not interfere with page content.

## 6. Responsive Asset Guidelines

Illustrations must work across:

- Mobile phones.
- Tablets.
- Laptops.
- Desktop monitors.
- High-density displays.

Recommended implementation:

```html
<img
  src=“/assets/images/illustrations/education/education-online-learning.svg”
  alt=“Student learning through an online education platform”
  loading=“lazy”
  decoding=“async”
>
```

Use appropriate CSS:

```css
.illustration {
  display: block;
  width: 100%;
  max-width: 520px;
  height: auto;
  object-fit: contain;
  margin-inline: auto;
}
```

For decorative illustrations:

```html
<img
  src=“/assets/images/illustrations/backgrounds/academic-pattern.webp”
  alt=“”
  aria-hidden=“true”
  loading=“lazy”
  decoding=“async”
>
```

## 7. Accessibility Requirements

- Provide meaningful alternative text for informative illustrations.
- Use empty `alt` text for decorative artwork.
- Do not communicate essential information through images alone.
- Avoid embedding important instructions or labels inside artwork.
- Maintain adequate contrast.
- Respect reduced-motion preferences for animated illustrations.
- Ensure illustrations do not obscure interactive controls.

## 8. Performance Optimization

Before production deployment:

1. Compress raster images.
2. Optimize SVG markup.
3. Remove unnecessary metadata.
4. Avoid oversized illustrations.
5. Use responsive image sizing.
6. Lazy-load below-the-fold artwork.
7. Avoid lazy-loading critical above-the-fold hero artwork.
8. Use explicit width and height where practical to reduce layout shifts.
9. Use modern image formats where browser support permits.
10. Avoid loading multiple animation libraries for simple decorative artwork.

## 9. SVG Security

SVG files must be treated as potentially active content.

- Accept SVG files only from trusted sources.
- Sanitize SVG markup before publication.
- Reject scripts and event-handler attributes.
- Remove unsafe external references.
- Avoid embedding executable content.
- Do not inject untrusted SVG markup directly into the DOM.
- Prefer serving approved SVG files as image resources.

## 10. Asset Inventory

Maintain an inventory for production illustrations.

Recommended metadata:

| Field | Description |
|—|—|
| `asset_name` | Illustration filename |
| `category` | Illustration category |
| `format` | File extension |
| `width` | Image width |
| `height` | Image height |
| `file_size` | Asset size |
| `alt_text` | Accessibility description |
| `usage` | Intended page or component |
| `status` | Draft, approved or deprecated |

## 11. Asset Lifecycle

```text
DESIGN
  |
  v
SOURCE REVIEW
  |
  v
OPTIMIZATION
  |
  v
ACCESSIBILITY REVIEW
  |
  v
SECURITY VALIDATION
  |
  v
APPROVAL
  |
  v
PRODUCTION
  |
  v
MAINTENANCE
```

Do not publish unapproved or unvalidated illustration assets.

## 12. Maintenance Rules

- Keep original editable artwork in the designated design-source location.
- Store production-ready exports in this directory.
- Do not commit temporary design files.
- Remove unused and duplicate illustrations.
- Preserve stable filenames when updating artwork.
- Update references when filenames change.
- Maintain a consistent visual language across all categories.
- Review illustrations whenever the MedOrbits design system changes.

## 13. Quality Assurance Checklist

- [ ] Correct category and filename.
- [ ] Approved MedOrbits visual style.
- [ ] Correct file format.
- [ ] Optimized file size.
- [ ] Responsive dimensions.
- [ ] Accessibility text available.
- [ ] SVG security checks completed where applicable.
- [ ] No unnecessary embedded text.
- [ ] No duplicate artwork.
- [ ] All frontend references verified.
- [ ] Mobile and desktop appearance reviewed.

—

**Project:** MedOrbits  
**Department:** Frontend Engineering and Design  
**Directory:** `assets/images/illustrations/`  
**Classification:** Internal design assets  
**Maintenance:** Update this document whenever illustration categories, standards or asset conventions change.
