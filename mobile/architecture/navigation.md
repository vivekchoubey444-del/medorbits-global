# MedOrbits Global — Mobile Navigation Architecture

**Document ID:** MO-MOBILE-ARCH-007  
**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Runtime:** Capacitor 7  
**Platforms:** Android and iOS  
**Architecture:** Modular, Role-Aware Navigation  
**Status:** Architecture specification

—

## 1. Purpose

This document defines the navigation architecture for the MedOrbits Global mobile application.

It establishes how users navigate between application screens, feature modules, protected resources and external destinations.

The navigation system must provide:

- Consistent navigation across Android and iOS.
- Role-aware application navigation.
- Authentication-aware routing.
- Protected routes.
- Deep-link integration.
- Nested navigation.
- Back-button behavior.
- Navigation state management.
- Safe external navigation.
- Accessible navigation controls.

## 2. Navigation Principles

1. Navigation must be predictable.
2. Every screen must have a defined route.
3. Protected routes must require authentication.
4. Backend authorization must remain authoritative.
5. Navigation must not expose private resources.
6. Deep links must pass URL validation.
7. Navigation state must survive appropriate lifecycle events.
8. Back navigation must follow platform conventions.
9. Unknown routes must display a safe fallback.
10. Feature modules must own their internal routes.
11. Navigation must support localization and RTL layouts.
12. Navigation controls must be accessible.

## 3. Navigation Architecture

```text
┌─────────────────────────────────────────────┐
│               APPLICATION SHELL             │
│                                             │
│  Startup | Authentication | Global State     │
└──────────────────────┬──────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────┐
│              NAVIGATION CORE                 │
│                                             │
│ Route Registry | Route Resolver              │
│ Navigation Guard | History Manager           │
│ Deep-Link Handler | Back Navigation          │
└──────────────────────┬──────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────┐
│                NAVIGATION AREAS               │
│                                             │
│ Public | Authentication | Student            │
│ Education | Admissions | Careers             │
│ Support | Administrative                    │
└──────────────────────┬──────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────┐
│                  FEATURE MODULES              │
│                                             │
│ Dashboard | Courses | Colleges | Admissions  │
│ Applications | Documents | Counselling       │
│ Careers | Recruitment | Notifications        │
└─────────────────────────────────────────────┘
```

## 4. Navigation Structure

The application uses a logical hierarchy of navigation areas.

```text
MedOrbits Global
│
├── Public
│   ├── Home
│   ├── Courses
│   ├── Colleges
│   ├── Universities
│   ├── Admissions
│   ├── Careers
│   ├── About
│   ├── Help Centre
│   └── Contact
│
├── Authentication
│   ├── Login
│   ├── Registration
│   ├── Forgot Password
│   ├── Account Verification
│   └── Reset Password
│
├── Student
│   ├── Dashboard
│   ├── Profile
│   ├── Applications
│   ├── Documents
│   ├── Notifications
│   ├── Counselling
│   └── Settings
│
├── Education
│   ├── Courses
│   ├── Colleges
│   ├── Universities
│   ├── Programmes
│   └── Search
│
├── Admissions
│   ├── Admission Overview
│   ├── Eligibility
│   ├── Important Dates
│   ├── Notifications
│   ├── Application Process
│   └── Counselling
│
├── Career Services
│   ├── Career Guidance
│   ├── Internships
│   ├── Job Assistance
│   └── Recruitment
│
└── Support
    ├── Help Centre
    ├── FAQs
    ├── Contact Support
    └── Support Requests
```

This hierarchy represents the target information architecture. Routes must be connected to implemented screens before release.

## 5. Route Naming Convention

Use lowercase, descriptive, consistent route paths.

Recommended patterns:

```text
/
 /courses
 /courses/:courseId
 /colleges
 /colleges/:collegeId
 /universities
 /admissions
 /admissions/eligibility
 /admissions/important-dates
 /login
 /register
 /dashboard
 /profile
 /applications
 /applications/:applicationId
 /documents
 /counselling
 /careers
 /internships
 /job-assistance
 /recruitment
 /notifications
 /settings
 /support
```

### Route naming rules

- Use lowercase.
- Use hyphens for compound words.
- Use plural nouns for collections.
- Use stable identifiers for resource details.
- Avoid sensitive information in paths.
- Avoid exposing internal database identifiers unnecessarily.
- Avoid changing public routes without a migration strategy.

## 6. Navigation Areas

### 6.1 Public Navigation

Accessible without authentication.

Recommended screens:

- Home.
- Course catalogue.
- Public college information.
- University information.
- Public admission guidance.
- Career information.
- About.
- Help centre.
- Contact.

Public content must not expose private student information.

### 6.2 Authentication Navigation

Handles:

- Login.
- Registration.
- Password recovery.
- Account verification.
- Password reset.

Authentication screens must not display protected student data.

### 6.3 Student Navigation

Available after successful authentication and appropriate backend authorization.

Recommended screens:

- Dashboard.
- Profile.
- Applications.
- Documents.
- Counselling.
- Notifications.
- Settings.

### 6.4 Career Navigation

Recommended screens:

- Career guidance.
- Internship listings.
- Internship details.
- Job assistance.
- Recruitment services.

Feature availability may depend on the user’s account permissions.

### 6.5 Administrative Navigation

Administrative interfaces should be treated as separately protected functionality.

Requirements:

- Backend authorization.
- Explicit administrative permissions.
- Restricted navigation registration.
- No frontend-only privilege checks.
- Audit logging for sensitive actions.

Administrative screens should not be exposed through ordinary student navigation.

## 7. Bottom Navigation

A mobile bottom navigation bar may contain the following primary destinations:

| Position | Destination | Route |
|—|—|—|
| 1 | Home | `/` |
| 2 | Courses | `/courses` |
| 3 | Admissions | `/admissions` |
| 4 | Applications | `/applications` |
| 5 | Profile | `/profile` |

The Applications and Profile destinations should adapt to authentication state.

For unauthenticated users, selecting a protected destination should initiate the login flow and preserve the validated intended destination.

### Bottom navigation requirements

- Keep primary destinations limited.
- Use consistent icons.
- Display accessible labels.
- Indicate the active destination.
- Support safe-area insets.
- Support larger text.
- Support RTL layouts.
- Avoid overlapping system navigation controls.

## 8. Route Registry

All application routes should be registered centrally or through controlled feature registration.

Recommended structure:

```text
src/
└── navigation/
    ├── index.js
    ├── route-registry.js
    ├── route-resolver.js
    ├── navigation-guards.js
    ├── navigation-history.js
    ├── navigation-service.js
    ├── back-navigation.js
    ├── deep-link-handler.js
    └── routes/
        ├── public.routes.js
        ├── auth.routes.js
        ├── student.routes.js
        ├── education.routes.js
        ├── admissions.routes.js
        ├── careers.routes.js
        └── support.routes.js
```

This is the recommended target structure, not a claim that these files already exist.

## 9. Route Definition Contract

Each route should define its identity and access requirements.

Example:

```javascript
export const PUBLIC_ROUTES = Object.freeze([
  {
    name: ‘home’,
    path: ‘/‘,
    access: ‘public’,
    feature: ‘dashboard’
  },
  {
    name: ‘courses’,
    path: ‘/courses’,
    access: ‘public’,
    feature: ‘education’
  },
  {
    name: ‘admissions’,
    path: ‘/admissions’,
    access: ‘public’,
    feature: ‘admissions’
  }
]);

export const PROTECTED_ROUTES = Object.freeze([
  {
    name: ‘student-dashboard’,
    path: ‘/dashboard’,
    access: ‘authenticated’,
    feature: ‘dashboard’
  },
  {
    name: ‘applications’,
    path: ‘/applications’,
    access: ‘authenticated’,
    feature: ‘applications’
  },
  {
    name: ‘documents’,
    path: ‘/documents’,
    access: ‘authenticated’,
    feature: ‘documents’
  },
  {
    name: ‘profile’,
    path: ‘/profile’,
    access: ‘authenticated’,
    feature: ‘profile’
  }
]);
```

The route registry controls application navigation, not backend access permissions.

## 10. Navigation Guards

Navigation guards determine whether a requested screen may be opened by the current application session.

Recommended guard categories:

| Guard | Purpose |
|—|—|
| Public guard | Allows public destinations |
| Authentication guard | Requires an authenticated session |
| Permission guard | Checks application permission state |
| Feature guard | Checks whether a feature is available |
| Guest guard | Prevents authenticated users from entering guest-only screens |
| Deep-link guard | Validates external destinations |

### Authentication flow

```text
User Requests Route
        |
        ▼
Resolve Route
        |
        ▼
Is Route Public?
        |
   ┌────┴────┐
   │         │
  Yes        No
   │         │
   ▼         ▼
Navigate   Check Session
             |
        ┌────┴────┐
        │         │
      Valid     Invalid
        │         │
        ▼         ▼
  Check Access   Login
        │         |
        ▼         ▼
    Navigate   Save Safe
               Destination
```

A client-side guard is a user-experience control. The backend must authorize every protected data request independently.

## 11. Authentication Redirect Handling

When an unauthenticated user requests a protected route:

1. Validate the requested internal route.
2. Save the destination in temporary navigation state.
3. Open the login screen.
4. Authenticate through the backend.
5. Retrieve the authorized user context.
6. Revalidate the pending destination.
7. Navigate to the destination if permitted.
8. Clear pending navigation state.

Never accept arbitrary external URLs as post-login redirect destinations.

## 12. Deep-Link Integration

Navigation must integrate with the deep-link architecture.

Document:

```text
architecture/deep-links.md
```

Supported link types:

- Android App Links.
- iOS Universal Links.
- Approved custom URL schemes.

Processing flow:

```text
Incoming URL
     |
     ▼
URL Validation
     |
     ▼
Route Resolution
     |
     ▼
Authentication Guard
     |
     ▼
Authorization Check
     |
     ▼
Navigation
```

The navigation layer must reject unsupported paths, malformed parameters and untrusted hosts.

## 13. Back Navigation

Back navigation must follow platform conventions.

### Android

- Respect system back navigation.
- Close modal screens before leaving the current navigation area.
- Return to the previous valid screen.
- Avoid unintended application exit.
- Handle keyboard visibility correctly.

### iOS

- Support standard navigation back behavior.
- Provide visible back controls where appropriate.
- Respect interactive navigation gestures when supported.
- Avoid unexpected navigation stack resets.

### Web fallback

- Use browser history where appropriate.
- Avoid broken history loops.
- Handle direct route access.
- Provide a safe fallback for unknown routes.

### Back navigation priority

Recommended priority:

1. Dismiss an active dialog.
2. Close an open drawer or modal.
3. Return from a nested detail screen.
4. Return to the parent navigation area.
5. Return to the application home screen.
6. Allow platform exit behavior.

## 14. Navigation State Management

Navigation state should include:

- Current route.
- Previous route.
- Navigation history.
- Selected tab.
- Pending authenticated destination.
- Modal state.
- Navigation parameters.

### Persistence rules

Persist only navigation state that is safe and useful.

Do not persist:

- Authentication tokens in navigation state.
- Private document URLs.
- Sensitive application form contents.
- Password reset tokens.
- Payment credentials.

On application restart, restore a protected route only after validating the current session and authorization.

## 15. Nested Navigation

Feature modules may maintain their own internal navigation hierarchy.

Example:

```text
Admissions
    |
    ├── Overview
    |
    ├── Eligibility
    |
    ├── Important Dates
    |
    ├── Notifications
    |
    └── Application Process
```

Requirements:

- Preserve the parent navigation context.
- Avoid duplicate route registrations.
- Use stable route names.
- Keep nested navigation history isolated where appropriate.
- Define predictable back behavior.

## 16. Navigation Parameters

Route parameters must be validated before use.

Example:

```text
/courses/COURSE-001
/applications/APP-001
```

Requirements:

- Validate identifier formats.
- Encode URL parameters correctly.
- Reject malformed identifiers.
- Avoid passing sensitive data through query parameters.
- Retrieve private records through authorized API requests.
- Handle deleted or unavailable resources.

A valid route parameter does not prove resource ownership.

## 17. Query Parameter Policy

Use query parameters only for non-sensitive navigation state.

Acceptable examples:

```text
/courses?category=medical
/colleges?state=assam
/admissions?session=2026-27
```

Do not include:

- Access tokens.
- Passwords.
- Identity document numbers.
- Student personal information.
- Private document URLs.
- Payment information.

All query parameters must be validated and allowlisted.

## 18. External Navigation

External links must use the approved external-navigation service.

Existing source module:

```text
src/external-navigation.js
```

Requirements:

- Validate URLs.
- Restrict trusted domains where appropriate.
- Require HTTPS for trusted web destinations.
- Reject URL credentials.
- Prevent arbitrary redirects.
- Prefer the native browser integration for external websites.
- Handle browser-opening failures safely.

Do not use unrestricted `window.open()` for untrusted destinations.

## 19. Navigation Error Handling

The navigation system must handle:

| Error | Behavior |
|—|—|
| Unknown route | Show not-found screen |
| Invalid parameter | Reject route and show safe message |
| Unauthorized route | Show access-denied screen |
| Authentication required | Redirect to login |
| Feature disabled | Show unavailable feature message |
| Deleted resource | Show unavailable resource screen |
| Invalid deep link | Reject link |
| Navigation initialization failure | Show recovery screen |

Navigation errors must not reveal internal routes or private resource information unnecessarily.

## 20. Loading and Transition Behavior

Navigation should provide clear feedback during asynchronous operations.

Requirements:

- Avoid blank screens.
- Show loading states for required data.
- Preserve navigation context.
- Prevent repeated navigation actions.
- Avoid unnecessary full-screen reloads.
- Handle interrupted requests.
- Respect reduced-motion preferences.

A route may load successfully even when optional content is unavailable. Distinguish critical data failures from non-critical content failures.

## 21. Accessibility Requirements

Navigation must support:

- Semantic navigation elements.
- Accessible link names.
- Keyboard operation.
- Screen-reader labels.
- Visible focus indicators.
- Logical focus movement.
- Appropriate active-state announcements.
- Adequate touch targets.
- Text scaling.
- RTL navigation layouts.

Use native platform conventions where appropriate.

## 22. Localization Requirements

Navigation labels must use localization keys.

Example:

```json
{
  “navigation”: {
    “home”: “Home”,
    “courses”: “Courses”,
    “admissions”: “Admissions”,
    “applications”: “Applications”,
    “profile”: “Profile”,
    “support”: “Support”
  }
}
```

Requirements:

- Avoid hardcoded navigation labels.
- Support long translations.
- Support RTL direction.
- Preserve stable route paths when the display language changes.
- Keep route identifiers independent of translated labels.

See:

```text
architecture/localization.md
```

## 23. Performance Requirements

- Load feature routes on demand where appropriate.
- Avoid unnecessary navigation reinitialization.
- Keep route registration efficient.
- Cancel obsolete route data requests.
- Avoid repeated API requests when valid cached data exists.
- Prevent navigation loops.
- Preserve scroll state only when appropriate.
- Monitor startup and screen transition performance.

## 24. Navigation Security

Security requirements:

- Enforce backend authorization.
- Validate all route parameters.
- Validate deep-link hosts.
- Prevent open redirects.
- Reject unsafe URL schemes.
- Avoid sensitive query parameters.
- Protect administrative routes.
- Revalidate pending routes after authentication.
- Clear private navigation state on logout.
- Avoid trusting client-side roles or feature flags.

## 25. Testing Strategy

### Unit tests

- Route registration.
- Route matching.
- Parameter validation.
- Authentication guards.
- Permission guards.
- Feature guards.
- Redirect validation.
- Back-navigation behavior.

### Integration tests

- Login-to-dashboard navigation.
- Protected route handling.
- Deep-link routing.
- Nested navigation.
- Application restart.
- Account switching.
- Unknown route recovery.

### Native tests

| Test | Android | iOS |
|—|—|—|
| System back behavior | Required | Platform equivalent required |
| Deep links | Required | Required |
| Navigation restoration | Required | Required |
| Modal dismissal | Required | Required |
| Keyboard interaction | Required | Required |
| Screen reader navigation | Required | Required |
| RTL navigation | Required | Required |

### Security tests

- Open redirect.
- Unauthorized route access.
- Invalid route parameters.
- Malicious deep links.
- Role manipulation.
- Private resource enumeration.
- Sensitive query parameters.

## 26. Recommended Navigation Configuration

```json
{
  “navigation”: {
    “defaultRoute”: “/“,
    “loginRoute”: “/login”,
    “notFoundRoute”: “/404”,
    “unauthorizedRoute”: “/unauthorized”,
    “enableDeepLinks”: true,
    “preserveSafeReturnRoute”: true,
    “allowExternalRedirects”: false,
    “restoreNavigationState”: true,
    “clearPrivateStateOnLogout”: true,
    “bottomNavigation”: [
      “/“,
      “/courses”,
      “/admissions”,
      “/applications”,
      “/profile”
    ]
  }
}
```

This is a proposed configuration example. It is not automatically loaded by the current application.

## 27. Implementation Roadmap

### Phase 1 — Foundation

- Define route registry.
- Define public and protected routes.
- Implement navigation service.
- Implement unknown-route handling.
- Establish navigation state.

### Phase 2 — Authentication

- Implement authentication guards.
- Implement safe return routes.
- Implement logout navigation cleanup.
- Integrate backend authorization responses.

### Phase 3 — Feature Navigation

- Register education routes.
- Register admissions routes.
- Register application routes.
- Register document routes.
- Register career and support routes.

### Phase 4 — Native Navigation

- Integrate Android back behavior.
- Integrate iOS navigation behavior.
- Implement deep-link routing.
- Test lifecycle restoration.

### Phase 5 — Quality and Security

- Complete accessibility checks.
- Test RTL layouts.
- Test route security.
- Validate performance.
- Complete device-level testing.

## 28. Navigation Checklist

### Architecture

- [ ] Route registry defined.
- [ ] Public routes identified.
- [ ] Protected routes identified.
- [ ] Feature route ownership defined.
- [ ] Navigation state model defined.

### Authentication

- [ ] Authentication guards implemented.
- [ ] Safe return navigation implemented.
- [ ] Logout cleanup implemented.
- [ ] Backend authorization verified.

### Deep Links

- [ ] Incoming URL validation implemented.
- [ ] Route resolution implemented.
- [ ] Invalid link rejection tested.
- [ ] Protected destination handling tested.

### Platform

- [ ] Android back behavior verified.
- [ ] iOS back behavior verified.
- [ ] Navigation restoration tested.
- [ ] Native lifecycle tested.

### Quality

- [ ] Accessibility verified.
- [ ] Localization verified.
- [ ] RTL behavior verified.
- [ ] Security tests completed.
- [ ] Navigation performance measured.

## 29. Current Implementation Status

| Capability | Status |
|—|—|
| Navigation architecture | Defined |
| Route naming convention | Defined |
| Route registry | Pending |
| Navigation service | Pending |
| Authentication guards | Pending |
| Permission guards | Pending |
| Feature route registration | Pending |
| Bottom navigation | Presentational concept |
| Deep-link integration | Architecture defined |
| Android back handling | Pending |
| iOS navigation handling | Pending |
| Navigation restoration | Pending |
| RTL navigation | Architecture defined |
| Navigation security tests | Pending |

## 30. Governance

All navigation changes must:

1. Follow the approved route naming convention.
2. Preserve public URL compatibility where possible.
3. Respect feature module boundaries.
4. Enforce authentication and authorization.
5. Validate external destinations.
6. Avoid sensitive route parameters.
7. Maintain predictable back behavior.
8. Support localization and accessibility.
9. Include navigation tests.
10. Update deep-link documentation when public routes change.

—

**Document Owner:** MedOrbits Global Engineering  
**Document:** Mobile Navigation Architecture  
**Version:** 3.2.2  
**Status:** Architecture specification  
**Security Classification:** Internal
