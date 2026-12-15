# MedOrbits Global — Components Architecture

**Directory:** `/apps/components/`  
**Project:** MedOrbits Global  
**Document Type:** Frontend Component Architecture  
**Policy:** MO-FE-COMPONENTS-001  
**Version:** 1.0.0  
**Status:** Development Standard

—

## 1. Purpose

The `/apps/components/` directory contains reusable interface components used throughout the MedOrbits Global application.

Its purpose is to establish a consistent, maintainable, accessible, responsive and secure frontend component system.

Components should:

- Promote reuse across application routes.
- Maintain consistent visual design.
- Reduce duplicated interface logic.
- Support responsive layouts.
- Follow accessibility standards.
- Provide predictable component APIs.
- Integrate with centralized application configuration.
- Support scalable frontend development.
- Remain compatible with the application’s rendering architecture.

—

## 2. Component Architecture

Components should be organized according to their responsibilities.

Recommended directory structure:

```text
apps/
└── components/
    ├── README.md
    │
    ├── layout/
    │   ├── Header.js
    │   ├── Footer.js
    │   ├── Navbar.js
    │   ├── Sidebar.js
    │   ├── MobileMenu.js
    │   ├── Breadcrumbs.js
    │   ├── PageContainer.js
    │   └── SectionContainer.js
    │
    ├── navigation/
    │   ├── NavigationLink.js
    │   ├── DropdownMenu.js
    │   ├── MegaMenu.js
    │   ├── Pagination.js
    │   ├── TabNavigation.js
    │   └── BackToTop.js
    │
    ├── ui/
    │   ├── Button.js
    │   ├── IconButton.js
    │   ├── Badge.js
    │   ├── Card.js
    │   ├── Modal.js
    │   ├── Drawer.js
    │   ├── Tooltip.js
    │   ├── Accordion.js
    │   ├── Alert.js
    │   ├── Skeleton.js
    │   ├── Spinner.js
    │   └── Divider.js
    │
    ├── forms/
    │   ├── FormField.js
    │   ├── TextInput.js
    │   ├── EmailInput.js
    │   ├── PhoneInput.js
    │   ├── SelectInput.js
    │   ├── Textarea.js
    │   ├── Checkbox.js
    │   ├── RadioGroup.js
    │   ├── FileUpload.js
    │   ├── DatePicker.js
    │   └── FormError.js
    │
    ├── feedback/
    │   ├── Toast.js
    │   ├── ToastProvider.js
    │   ├── EmptyState.js
    │   ├── ErrorState.js
    │   ├── SuccessState.js
    │   └── LoadingState.js
    │
    ├── data-display/
    │   ├── DataTable.js
    │   ├── StatCard.js
    │   ├── StatusBadge.js
    │   ├── Timeline.js
    │   ├── ProgressBar.js
    │   └── InfoList.js
    │
    ├── education/
    │   ├── CourseCard.js
    │   ├── CollegeCard.js
    │   ├── UniversityCard.js
    │   ├── AdmissionCard.js
    │   ├── ScholarshipCard.js
    │   ├── CareerCard.js
    │   └── ExamCard.js
    │
    ├── search/
    │   ├── SearchBar.js
    │   ├── SearchFilters.js
    │   ├── SearchResults.js
    │   ├── FilterChip.js
    │   └── SearchEmptyState.js
    │
    ├── dashboard/
    │   ├── DashboardHeader.js
    │   ├── DashboardSidebar.js
    │   ├── DashboardCard.js
    │   ├── DashboardStats.js
    │   └── ActivityFeed.js
    │
    ├── seo/
    │   ├── JsonLd.js
    │   └── BreadcrumbJsonLd.js
    │
    └── providers/
        ├── ThemeProvider.js
        ├── LanguageProvider.js
        └── AppProviders.js
```

This structure is a recommended architecture. Create directories and files as the corresponding functionality is implemented.

—

## 3. Component Classification

### 3.1 Layout Components

Responsible for application-wide structure.

Examples:

- Header
- Footer
- Navbar
- Sidebar
- PageContainer
- Breadcrumbs

Layout components should avoid embedding page-specific business logic.

### 3.2 UI Components

Provide reusable visual elements.

Examples:

- Button
- Card
- Modal
- Badge
- Tooltip
- Accordion
- Alert

UI components should have consistent APIs and predictable behavior.

### 3.3 Form Components

Handle user input and form presentation.

Examples:

- TextInput
- SelectInput
- FileUpload
- DatePicker
- Checkbox
- FormField

Form components should support validation messages, labels, disabled states and accessibility attributes.

### 3.4 Education Components

Support the educational consultancy domain.

Examples:

- CollegeCard
- UniversityCard
- CourseCard
- AdmissionCard
- ScholarshipCard
- CareerCard

Education components should use structured data rather than embedding institution information directly into presentation logic.

### 3.5 Feedback Components

Communicate application states.

Examples:

- LoadingState
- ErrorState
- EmptyState
- SuccessState
- Toast

Feedback must be clear and understandable without relying only on color.

—

## 4. Naming Conventions

Follow these conventions:

| Element | Convention | Example |
|—|—|—|
| Component files | PascalCase | `CollegeCard.js` |
| Component names | PascalCase | `CollegeCard` |
| Utility files | camelCase | `formatCurrency.js` |
| Hooks | camelCase with `use` | `useCollegeSearch.js` |
| Constants | UPPER_SNAKE_CASE | `DEFAULT_PAGE_SIZE` |
| CSS classes | Tailwind utilities or approved naming | `rounded-xl` |
| Boolean props | is/has/enable prefix | `isLoading` |
| Event props | on prefix | `onSubmit` |

Use descriptive names and avoid ambiguous abbreviations.

—

## 5. Component Development Standards

Every reusable component should:

1. Have one clearly defined responsibility.
2. Accept explicit props.
3. Avoid unnecessary internal state.
4. Handle missing optional values safely.
5. Provide predictable loading and error states.
6. Support keyboard navigation where interactive.
7. Use semantic HTML.
8. Avoid direct DOM manipulation unless necessary.
9. Avoid unnecessary dependencies.
10. Be independently testable.

### Recommended component example

```jsx
export default function CollegeCard({
  name,
  location,
  category,
  href,
  description,
}) {
  if (!name || !href) {
    return null;
  }

  return (
    <article className=“rounded-2xl border border-[#e5ddd1] bg-[#f8f4ec] p-6”>
      <div className=“flex items-start justify-between gap-4”>
        <div>
          <h3 className=“text-lg font-semibold text-[#2d4037]”>
            {name}
          </h3>

          {location && (
            <p className=“mt-2 text-sm text-[#718078]”>
              {location}
            </p>
          )}
        </div>

        {category && (
          <span className=“rounded-full bg-[#e5eadd] px-3 py-1 text-xs font-medium text-[#4b6752]”>
            {category}
          </span>
        )}
      </div>

      {description && (
        <p className=“mt-4 text-sm leading-6 text-[#68766e]”>
          {description}
        </p>
      )}

      <a
        href={href}
        className=“mt-5 inline-flex font-semibold text-[#456451] hover:underline”
      >
        View details
      </a>
    </article>
  );
}
```

For internal application navigation, prefer `next/link` over a normal anchor element.

—

## 6. Design System Standards

MedOrbits components must follow the approved premium visual identity.

### 6.1 Design principles

- Premium educational consultancy aesthetic.
- Clear visual hierarchy.
- Consistent spacing and typography.
- Responsive-first layouts.
- Strong foreground/background contrast.
- Subtle borders and shadows.
- Restrained animation.
- Consistent interaction states.

### 6.2 Approved color direction

| Token | Suggested value | Usage |
|—|—|—|
| Deep Green | `#162D25` | Primary brand |
| Forest Green | `#29483A` | Primary actions |
| Champagne | `#F1ECE2` | Main backgrounds |
| Warm Sand | `#E9E3D8` | Secondary backgrounds |
| Sage | `#DFE7DC` | Supporting surfaces |
| Light Maroon | `#F0E1E0` | Accent surfaces |
| Lavender | `#EBE5F1` | Secondary accents |
| Peach | `#F6E8D9` | Highlight surfaces |
| Warm Grey | `#E8E5DE` | Neutral surfaces |
| Slate Text | `#68766E` | Secondary text |

### 6.3 Background policy

Pure white (`#FFFFFF`) and transparent backgrounds should not be used as default section backgrounds.

Prefer softly tinted surfaces with adequate contrast.

Do not use color alone to communicate status or validation.

### 6.4 Responsive behavior

Components should support:

- Small mobile screens.
- Large mobile screens.
- Tablets.
- Laptop displays.
- Large desktop displays.

Avoid fixed widths that cause horizontal overflow.

Test long institution names, long course titles and multilingual content.

—

## 7. Accessibility Requirements

Target WCAG 2.2 AA where applicable.

Requirements include:

- Semantic HTML elements.
- Accessible form labels.
- Keyboard-accessible interactions.
- Visible focus indicators.
- Meaningful alternative text.
- Accessible modal focus management.
- Appropriate ARIA attributes.
- Sufficient color contrast.
- Reduced-motion support.
- Descriptive link and button labels.

Interactive components must not depend exclusively on hover.

Use native HTML controls whenever they provide the required functionality.

—

## 8. Data Handling Standards

Components should receive data through explicit props or approved application data services.

Avoid:

- Hardcoded college databases.
- Hardcoded admission cutoffs.
- Hardcoded fee structures.
- Unverified recognition claims.
- Invented university rankings.
- Unverified seat availability.
- Embedded API credentials.
- Sensitive personal data in client-side logs.

Prefer centralized datasets and validated API responses.

Potential data sources include:

```text
apps/
├── data/
│   ├── colleges.json
│   ├── universities.json
│   ├── courses.json
│   ├── scholarships.json
│   ├── fees.json
│   ├── admission-process.json
│   └── documents.json
```

The component layer should not become the source of truth for admission information.

All admission-critical data should be verified against relevant official authorities and institutions.

—

## 9. Security Standards

Frontend components must follow application security requirements.

### Required practices

- Never expose server secrets in client components.
- Never trust client-side authorization checks.
- Validate uploaded files on the server.
- Enforce file size and content-type restrictions.
- Escape or safely render untrusted content.
- Avoid unsafe HTML injection.
- Avoid exposing sensitive API responses.
- Prevent accidental disclosure of student information.
- Avoid logging passwords, tokens or identity documents.
- Use secure authentication and session workflows.

### File upload requirements

File upload components should:

- Display accepted formats.
- Display maximum file size.
- Provide upload progress.
- Handle interrupted uploads.
- Show validation errors.
- Support retry where appropriate.
- Never treat filename extensions as proof of file type.

Server-side validation remains mandatory.

—

## 10. Client and Server Component Rules

For Next.js App Router:

### Server Components

Use Server Components by default.

Suitable for:

- Static presentation.
- Server-fetched data.
- SEO-oriented content.
- Institution and course information.
- Layout composition.

### Client Components

Use `”use client”` only when browser-side interaction is required.

Suitable for:

- Interactive forms.
- Dropdown menus.
- Modals.
- Search filters.
- Tabs with client state.
- Browser-dependent functionality.

Do not convert an entire page or component tree into Client Components without a clear requirement.

Keep server-only modules and credentials outside client import paths.

—

## 11. Performance Standards

Components should be optimized for:

- Low JavaScript overhead.
- Fast initial rendering.
- Minimal unnecessary re-renders.
- Efficient data fetching.
- Responsive image delivery.
- Good Core Web Vitals.
- Appropriate code splitting.

Recommended practices:

- Use `next/image` for optimized images.
- Use `next/link` for internal navigation.
- Avoid unnecessary client-side state.
- Avoid loading large libraries for small UI features.
- Use pagination for large datasets.
- Debounce expensive search interactions.
- Avoid duplicate network requests.

Performance should be measured rather than assumed.

—

## 12. Internationalization

MedOrbits supports multilingual experiences.

Components should avoid embedding user-facing text in ways that prevent translation.

Use the approved internationalization layer where available.

Supported language configuration should remain centralized.

Potential supported locales:

```text
en, hi, bn, as, ne, mr, gu, pa, ur, or,
ps, fa, fr, de, es, zh, ar, ru, ka, kk,
uz, ky
```

Requirements:

- Support longer translated strings.
- Avoid fixed text widths.
- Support appropriate text direction.
- Use locale-aware date and number formatting.
- Preserve accessible labels in every language.

—

## 13. Testing Requirements

Reusable components should be covered by appropriate tests.

### Unit tests

Test:

- Default rendering.
- Prop handling.
- Conditional rendering.
- Invalid or missing input.
- Loading states.
- Error states.
- User interaction.

### Accessibility tests

Test:

- Accessible names.
- Keyboard interactions.
- Focus behavior.
- Semantic structure.
- Contrast where automated checks are available.

### Integration tests

Test:

- Form submission.
- Search and filtering.
- Navigation.
- API integration.
- Error recovery.

### Visual regression tests

Where available, verify:

- Mobile layouts.
- Desktop layouts.
- Long text.
- Empty states.
- Loading states.
- Error states.

Suggested test location:

```text
apps/
└── tests/
    └── components/
        ├── layout/
        ├── ui/
        ├── forms/
        ├── education/
        ├── navigation/
        └── accessibility/
```

Use the test framework already configured in the repository.

—

## 14. Documentation Requirements

Each substantial reusable component should have documentation covering:

1. Component purpose.
2. Import path.
3. Supported props.
4. Prop types.
5. Default behavior.
6. Usage example.
7. Accessibility considerations.
8. Loading and error behavior.
9. Dependencies.
10. Testing coverage.

Example:

```jsx
import CollegeCard from “@/components/education/CollegeCard”;

<CollegeCard
  name=“Example Medical College”
  location=“India”
  category=“Medical”
  href=“/colleges/example”
  description=“Institution information and programme overview.”
/>
```

The example is illustrative, not an assertion about a real institution.

—

## 15. Component Review Checklist

Before merging a component, verify:

- [ ] Component has a single responsibility.
- [ ] Naming follows project conventions.
- [ ] Props are clearly defined.
- [ ] Semantic HTML is used.
- [ ] Keyboard interaction works.
- [ ] Accessible labels are present.
- [ ] Responsive layouts are supported.
- [ ] No unintended horizontal overflow.
- [ ] No pure-white default section background.
- [ ] Loading and error states are handled.
- [ ] Untrusted data is safely rendered.
- [ ] No secrets are exposed.
- [ ] No unnecessary dependencies are introduced.
- [ ] Unit tests are included where appropriate.
- [ ] Documentation is updated.
- [ ] Existing application routes remain compatible.

—

## 16. Contribution Guidelines

When introducing a new component:

1. Identify whether an existing component can be reused.
2. Select the appropriate component category.
3. Define the component API.
4. Implement the component.
5. Add accessibility support.
6. Add responsive styling.
7. Add tests.
8. Document its usage.
9. Run relevant quality checks.
10. Submit the change for review.

Avoid creating duplicate components with slightly different names or styling.

Breaking changes to shared components should be reviewed for their impact on every dependent route.

—

## 17. Governance

This document defines the recommended frontend component development standard for MedOrbits Global.

Changes to shared component architecture should preserve:

- Backward compatibility where practical.
- Accessibility.
- Security.
- Design consistency.
- Application performance.
- Maintainability.

The component directory must remain independent of page-specific admission decisions and sensitive backend operations.

—

## 18. Final Standard

**Policy:** MO-FE-COMPONENTS-001

**Owner:** MedOrbits Global Engineering

**Scope:** Shared frontend component architecture

**Review Cycle:** With major frontend architecture changes

**Implementation Principle:**

Build reusable, accessible, secure and responsive components that maintain a consistent MedOrbits experience across every application module.

—

**MedOrbits Global**  
*Education · Admissions · Careers · Global Opportunities*
