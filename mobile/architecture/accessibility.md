# MedOrbits Global — Mobile Accessibility Architecture

**Document ID:** MO-MOBILE-A11Y-001  
**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Runtime:** Capacitor 7  
**Platforms:** Android and iOS  
**Standard:** WCAG 2.2 AA (design target)  
**Status:** Accessibility specification

—

## 1. Purpose

This document defines accessibility requirements and implementation standards for the MedOrbits Global mobile application.

The objective is to ensure that students, applicants, educators, administrators and other users can access application features regardless of disability, assistive technology or preferred interaction method.

Accessibility must be considered throughout:

- Interface design.
- Component development.
- Navigation.
- Forms.
- Admission workflows.
- Document management.
- Notifications.
- Native integrations.
- Testing.
- Release validation.

## 2. Accessibility Principles

The application must follow four fundamental principles:

| Principle | Requirement |
|—|—|
| Perceivable | Information must be available through suitable sensory alternatives. |
| Operable | Interface controls must support different interaction methods. |
| Understandable | Content and behavior must be clear and predictable. |
| Robust | Interfaces must work with assistive technologies and supported platforms. |

These principles follow the WCAG framework.

## 3. Standards and Guidelines

Use the following standards as engineering references:

- WCAG 2.2 Level AA.
- W3C WAI accessibility guidance.
- WAI-ARIA Authoring Practices where applicable.
- Apple accessibility guidance for iOS.
- Android accessibility guidance.
- Semantic HTML standards.
- Platform-native accessibility APIs.

**Important:** WCAG conformance for a mobile application requires appropriate evaluation of the actual web content and native interfaces. Following this document alone does not establish certification or legal compliance.

## 4. Accessibility Architecture

```text
┌─────────────────────────────────────────────┐
│              ACCESSIBLE UI                   │
│                                             │
│  Semantic HTML | Native Controls | Labels   │
│                                             │
├─────────────────────────────────────────────┤
│           ACCESSIBILITY LAYER                │
│                                             │
│  Screen Readers | Focus | Contrast           │
│  Text Scaling | Keyboard | Motion            │
│                                             │
├─────────────────────────────────────────────┤
│            APPLICATION LAYER                 │
│                                             │
│  Navigation | Forms | State | Workflows      │
│                                             │
├─────────────────────────────────────────────┤
│              PLATFORM LAYER                  │
│                                             │
│  Android TalkBack | iOS VoiceOver            │
│  Keyboard | Switch Access | Voice Control    │
└─────────────────────────────────────────────┘
```

Accessibility should be implemented in reusable components rather than isolated screen-specific fixes.

## 5. Accessibility Directory Structure

Recommended structure:

```text
mobile/
├── architecture/
│   └── accessibility.md
│
├── src/
│   ├── accessibility/
│   │   ├── README.md
│   │   ├── accessibility.constants.js
│   │   ├── accessibility.helpers.js
│   │   ├── focus-management.js
│   │   ├── announcements.js
│   │   └── contrast.js
│   │
│   ├── components/
│   │   ├── buttons/
│   │   ├── forms/
│   │   ├── navigation/
│   │   ├── dialogs/
│   │   └── data-display/
│   │
│   └── styles/
│       ├── accessibility.css
│       ├── focus.css
│       └── reduced-motion.css
│
└── tests/
    └── accessibility/
```

This is a recommended organization. Add files as the corresponding functionality is implemented.

## 6. Semantic Structure

Use semantic HTML elements whenever possible.

Recommended elements:

| Element | Purpose |
|—|—|
| `header` | Page or section header |
| `nav` | Navigation |
| `main` | Primary content |
| `section` | Thematic content |
| `article` | Independent content |
| `form` | User input |
| `label` | Form control description |
| `button` | Interactive action |
| `table` | Tabular information |
| `footer` | Footer content |

Avoid using generic containers as interactive controls.

### Requirements

- Every page must have a meaningful title.
- Use a logical heading hierarchy.
- Provide descriptive link text.
- Use buttons for actions.
- Use links for navigation.
- Avoid empty interactive elements.
- Use accessible names for icon-only controls.

Example:

```html
<main>
  <h1>Admission Applications</h1>

  <section aria-labelledby=“application-heading”>
    <h2 id=“application-heading”>Your applications</h2>

    <button type=“button”>
      Start new application
    </button>
  </section>
</main>
```

## 7. Screen Reader Support

The application must support:

- Android TalkBack.
- iOS VoiceOver.
- Browser screen readers where applicable.

### Requirements

- All interactive controls need accessible names.
- Images need appropriate alternative text.
- Decorative images should not create unnecessary announcements.
- Form errors must be programmatically associated with fields.
- Status changes must be communicated.
- Dialogs must have accessible titles.
- Reading order must match the visual information hierarchy.
- Avoid redundant announcements.

### Accessible images

Meaningful image:

```html
<img
  src=“/assets/images/admission-guide.jpg”
  alt=“Student reviewing an admission application”
/>
```

Decorative image:

```html
<img
  src=“/assets/images/decorative-pattern.svg”
  alt=“”
  aria-hidden=“true”
/>
```

### Icon-only buttons

```html
<button
  type=“button”
  aria-label=“Open notifications”
>
  <svg aria-hidden=“true”>
    <!— Icon artwork —>
  </svg>
</button>
```

Do not rely on icons alone to communicate important actions.

## 8. Color and Contrast

MedOrbits brand palette:

| Token | Hex |
|—|—|
| Forest Green | `#162D25` |
| Deep Green | `#203B30` |
| Champagne Gold | `#D6B779` |
| Warm Cream | `#F5EBD8` |
| Warm Sand | `#E8DDC9` |

### Contrast requirements

For WCAG AA design targets:

| Content | Minimum contrast |
|—|—:|
| Normal text | 4.5:1 |
| Large text | 3:1 |
| Meaningful UI components and graphical objects | 3:1 |

Large text generally means at least 18pt regular or 14pt bold.

Do not assume that two brand colors meet contrast requirements when combined.

Measure every actual foreground/background combination.

### Color usage rules

- Never communicate status through color alone.
- Pair colors with text, icons or patterns.
- Maintain visible focus indicators.
- Support high-contrast user settings where possible.
- Avoid low-contrast gold text on cream backgrounds.
- Test disabled and selected states separately.

## 9. Typography and Text Scaling

The application must support readable text across different screen sizes.

Requirements:

- Use scalable units.
- Avoid fixed-height text containers.
- Support system text scaling.
- Prevent clipped text.
- Avoid forced uppercase for long content.
- Maintain readable line height.
- Allow content reflow.
- Support zoom without loss of functionality.

Recommended design considerations:

| Element | Recommendation |
|—|—|
| Body text | 16px baseline |
| Small supporting text | Avoid excessively small sizes |
| Heading | Clear visual hierarchy |
| Line height | Approximately 1.4–1.6 for body content |
| Form labels | Persistent and visible |

These are design recommendations, not universal WCAG minimum font sizes.

## 10. Keyboard and Focus Management

Users must be able to operate relevant interfaces using keyboard or alternative input methods.

Requirements:

- All interactive controls must be reachable.
- Focus order must be logical.
- Focus must remain visible.
- No keyboard traps.
- Dialogs must manage focus appropriately.
- Focus should return to the initiating control after closing a dialog.
- Navigation must not depend exclusively on pointer interaction.

Example:

```css
:focus-visible {
  outline: 3px solid #D6B779;
  outline-offset: 3px;
}
```

Verify that the focus outline has sufficient contrast against the actual background.

### Focus management

For dialogs:

1. Move focus into the dialog when opened.
2. Keep keyboard navigation within the modal while it is active.
3. Support closing through an accessible control.
4. Restore focus to the initiating control.

## 11. Forms and Validation

Admission forms must be accessible even when they contain complex fields.

Requirements:

- Every input must have a visible label.
- Required fields must be identified.
- Instructions must be available before input.
- Error messages must identify the affected field.
- Errors must explain how to correct the problem.
- Validation must not rely only on color.
- Preserve entered values after recoverable errors.
- Avoid unexpected focus changes.

Example:

```html
<div>
  <label for=“student-email”>
    Email address
  </label>

  <input
    id=“student-email”
    name=“email”
    type=“email”
    autocomplete=“email”
    aria-describedby=“email-help email-error”
    aria-invalid=“true”
    required
  />

  <p id=“email-help”>
    Enter the email address used for admission communication.
  </p>

  <p id=“email-error” role=“alert”>
    Enter a valid email address.
  </p>
</div>
```

Use `aria-invalid=“true”` only when the field is actually invalid.

## 12. Admission Workflow Accessibility

The admission process must remain understandable and operable with assistive technology.

### Required support

- Accessible programme selection.
- Clear eligibility instructions.
- Properly labelled form controls.
- Accessible document upload controls.
- Reviewable application information.
- Clear submission confirmation.
- Accessible application status.
- Understandable error messages.

### Multi-step forms

Provide:

- Step titles.
- Current progress.
- Previous and next controls.
- Validation summaries.
- Persistent field labels.
- Clear completion status.

Example:

```text
Step 2 of 5 — Academic Information
```

Do not communicate progress through color or position alone.

## 13. Document Upload Accessibility

Document workflows must provide accessible alternatives to visual feedback.

Requirements:

- File selection control has an accessible name.
- Accepted formats are explained.
- Maximum file size is communicated.
- Upload progress is announced appropriately.
- Upload errors are understandable.
- Verification status is available as text.
- Retry actions are accessible.

Example:

```html
<label for=“academic-document”>
  Upload academic marksheet
</label>

<input
  id=“academic-document”
  type=“file”
  accept=“.pdf,.jpg,.jpeg,.png”
/>

<p id=“document-help”>
  Accepted formats: PDF, JPG and PNG.
</p>

<p role=“status” aria-live=“polite”>
  Document upload completed.
</p>
```

Do not announce every percentage point of upload progress. Use meaningful progress milestones to avoid excessive screen reader announcements.

## 14. Tables and Data Presentation

Admission data, fee information and application records should remain understandable when read linearly.

Requirements:

- Use real table headers.
- Associate headers with relevant cells.
- Avoid layout tables.
- Provide descriptive captions where useful.
- Avoid relying on color to distinguish statuses.
- Support horizontal scrolling only when necessary.
- Offer an alternative layout when narrow screens make tables difficult to use.

Example:

```html
<table>
  <caption>Application status</caption>

  <thead>
    <tr>
      <th scope=“col”>Application ID</th>
      <th scope=“col”>Programme</th>
      <th scope=“col”>Status</th>
    </tr>
  </thead>

  <tbody>
    <tr>
      <td>APP-TEST-001</td>
      <td>MBBS</td>
      <td>Under review</td>
    </tr>
  </tbody>
</table>
```

## 15. Motion and Animation

Animations must not prevent users from accessing information.

Requirements:

- Respect reduced-motion preferences.
- Avoid unnecessary parallax.
- Avoid flashing content.
- Avoid rapid repeated transitions.
- Do not make essential content depend on animation.
- Provide controls for nonessential motion where appropriate.

Example:

```css
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    scroll-behavior: auto !important;
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

Review third-party components because CSS overrides may not fully control their animation behavior.

## 16. Touch Target Accessibility

Interactive elements must be comfortable to activate.

Recommended minimum target:

- WCAG 2.2 AA target size: 24 × 24 CSS pixels, subject to its exceptions and spacing rules.
- Preferred mobile design target: approximately 44 × 44 CSS pixels or larger.

Requirements:

- Avoid tightly packed controls.
- Provide sufficient spacing.
- Do not make small icons the only clickable area.
- Ensure touch targets remain usable at increased text sizes.

## 17. Navigation Accessibility

Requirements:

- Provide consistent navigation.
- Use descriptive page titles.
- Support predictable back navigation.
- Identify the current navigation destination.
- Provide skip links where appropriate.
- Avoid unexpected context changes.
- Support deep-linked pages with meaningful headings.
- Maintain accessible menus and dialogs.

The current page must be identifiable without relying exclusively on color.

## 18. Notifications and Status Messages

Dynamic information must be communicated to assistive technology.

Examples:

- Application submitted.
- Document uploaded.
- Network connection lost.
- Session expired.
- Form validation failed.
- Notification marked as read.

Use appropriate live regions.

Example:

```html
<div role=“status” aria-live=“polite”>
  Application status updated.
</div>
```

Use assertive announcements only for urgent information that requires immediate attention.

Avoid repeatedly announcing unchanged content.

## 19. Native Accessibility

### 19.1 Android

Verify:

- TalkBack navigation.
- Accessibility node labels.
- Content descriptions.
- Focus order.
- Font scaling.
- Display scaling.
- Switch Access.
- Touch target size.
- Native dialog behavior.
- Keyboard navigation.

### 19.2 iOS

Verify:

- VoiceOver navigation.
- Accessibility labels.
- Accessibility hints where necessary.
- Accessibility traits.
- Dynamic Type.
- Switch Control.
- Voice Control.
- Focus order.
- Native dialog behavior.
- Reduce Motion.

Capacitor web content must expose correct semantic information to native accessibility services.

## 20. Localization and Accessibility

The application supports multiple languages and must preserve accessibility across localized content.

Requirements:

- Set the correct document language.
- Support appropriate text direction.
- Avoid fixed-width text containers.
- Allow longer translated labels.
- Provide accessible translated error messages.
- Test screen reader pronunciation.
- Support right-to-left layouts where applicable.
- Avoid text embedded in images.

Example:

```html
<html lang=“en”>
```

For right-to-left content:

```html
<section lang=“ar” dir=“rtl”>
  <!— Localized content —>
</section>
```

Do not assume that translating visible text automatically produces correct screen reader pronunciation.

## 21. Accessibility Testing

Accessibility testing must combine automated tools and human evaluation.

### 21.1 Automated testing

Recommended tools:

- axe-core.
- Lighthouse accessibility audits.
- Accessibility Insights.
- Platform accessibility scanners.
- ESLint accessibility rules when applicable.

Automated tools cannot identify every accessibility problem.

### 21.2 Android testing

Use:

- TalkBack.
- Accessibility Scanner.
- Switch Access.
- Android font scaling.
- Display scaling.

### 21.3 iOS testing

Use:

- VoiceOver.
- Accessibility Inspector.
- Switch Control.
- Voice Control.
- Dynamic Type.
- Reduce Motion.

### 21.4 Manual testing checklist

- [ ] Navigate without touch.
- [ ] Navigate with TalkBack.
- [ ] Navigate with VoiceOver.
- [ ] Increase system text size.
- [ ] Test landscape and portrait orientations where supported.
- [ ] Verify color contrast.
- [ ] Test all forms.
- [ ] Test modal dialogs.
- [ ] Test document upload.
- [ ] Test application submission.
- [ ] Verify focus restoration.
- [ ] Verify status announcements.
- [ ] Test reduced motion.
- [ ] Test localized interfaces.

## 22. Accessibility Testing Directory

Recommended:

```text
mobile/
└── tests/
    └── accessibility/
        ├── README.md
        ├── semantic-structure.test.mjs
        ├── form-labels.test.mjs
        ├── image-alternatives.test.mjs
        ├── keyboard-navigation.test.mjs
        ├── color-contrast.test.mjs
        └── accessibility-report.md
```

These are proposed test files and must be created and integrated before their commands are used.

## 23. Accessibility Defect Severity

| Severity | Example | Release impact |
|—|—|—|
| Critical | Essential workflow completely inaccessible | Block release |
| High | Screen reader cannot operate a core workflow | Block affected release |
| Medium | Significant usability barrier with workaround | Fix before planned release |
| Low | Minor accessibility inconsistency | Track and prioritize |

Every defect should include:

- Defect ID.
- Affected platform.
- Screen or component.
- Assistive technology.
- Reproduction steps.
- Expected behavior.
- Actual behavior.
- Severity.
- Evidence.
- Resolution status.

## 24. Accessibility Release Checklist

### Design

- [ ] Color combinations measured.
- [ ] Text scaling supported.
- [ ] Touch targets reviewed.
- [ ] Motion reviewed.
- [ ] Responsive layouts verified.

### Implementation

- [ ] Semantic structure used.
- [ ] Interactive controls labelled.
- [ ] Forms labelled.
- [ ] Errors associated with fields.
- [ ] Focus indicators visible.
- [ ] Dialog focus handled.
- [ ] Status changes announced.
- [ ] Images have appropriate alternatives.

### Platform

- [ ] TalkBack tested.
- [ ] VoiceOver tested.
- [ ] Dynamic Type tested.
- [ ] Switch Access tested.
- [ ] Switch Control tested.

### Release

- [ ] Automated accessibility checks reviewed.
- [ ] Manual accessibility evaluation completed.
- [ ] Critical defects resolved.
- [ ] Accessibility findings documented.
- [ ] Release approval recorded.

## 25. Implementation Status

| Capability | Status |
|—|—|
| Accessibility architecture | Defined |
| Semantic HTML standards | Defined |
| Screen reader requirements | Defined |
| Contrast requirements | Defined |
| Text scaling requirements | Defined |
| Keyboard navigation requirements | Defined |
| Form accessibility | Defined |
| Document upload accessibility | Defined |
| Android accessibility testing | Pending execution |
| iOS accessibility testing | Pending execution |
| Automated accessibility tests | Requires implementation |
| Manual accessibility evaluation | Pending execution |
| WCAG conformance assessment | Pending evaluation |

This document defines engineering requirements. It does not certify the application as WCAG-conformant or legally compliant.

## 26. Maintenance

Review this document whenever:

- A new screen or component is introduced.
- Navigation behavior changes.
- A new native plugin is integrated.
- Forms or document workflows change.
- Localization support expands.
- Accessibility standards are updated.
- Accessibility defects are identified.

Accessibility requirements must be included in design reviews, code reviews and release approvals.

—

**Document Owner:** MedOrbits Global Engineering  
**Document:** Mobile Accessibility Architecture  
**Version:** 3.2.2  
**Standard:** WCAG 2.2 AA design target  
**Platforms:** Android and iOS  
**Status:** Accessibility specification
