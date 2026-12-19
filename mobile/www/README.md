# MedOrbits Global — Mobile Web Application

**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Directory:** `/mobile/www/`  
**Platform:** Android / Capacitor  
**Application:** Medical Education, Admissions, Student Services and Career Guidance

—

## 1. Overview

The `www` directory contains the frontend assets delivered to the Capacitor Android application.

It serves as the web application layer inside the native Android shell.

The mobile frontend provides access to:

- Medical education programmes.
- Admission information and counselling.
- College and university discovery.
- Student applications.
- Document management.
- Scholarships and financial assistance.
- Student support services.
- Career guidance.
- Internships and job opportunities.
- Recruitment services.
- Notifications and account management.

The frontend communicates with the MedOrbits backend through configured HTTPS API endpoints.

## 2. Architecture

```text
MedOrbits Global
│
├── Backend
│   ├── REST API
│   ├── Authentication
│   ├── Admissions
│   ├── Applications
│   ├── Documents
│   ├── Student Services
│   └── Career Services
│
├── Mobile Application
│   │
│   ├── Capacitor
│   │
│   └── Android Native Layer
│
└── Mobile Web Frontend
    │
    └── www/
        ├── index.html
        ├── assets/
        ├── css/
        ├── js/
        ├── images/
        ├── icons/
        ├── fonts/
        └── data/
```

## 3. Directory Structure

Recommended structure:

```text
www/
│
├── index.html
├── 404.html
├── offline.html
├── manifest.json
├── robots.txt
├── README.md
│
├── assets/
│   ├── css/
│   │   ├── base.css
│   │   ├── variables.css
│   │   ├── layout.css
│   │   ├── components.css
│   │   ├── responsive.css
│   │   └── themes.css
│   │
│   ├── js/
│   │   ├── app.js
│   │   ├── config.js
│   │   ├── api.js
│   │   ├── auth.js
│   │   ├── navigation.js
│   │   ├── search.js
│   │   ├── notifications.js
│   │   ├── storage.js
│   │   └── utils.js
│   │
│   ├── images/
│   │   ├── branding/
│   │   ├── courses/
│   │   ├── illustrations/
│   │   └── banners/
│   │
│   ├── icons/
│   │   ├── app/
│   │   ├── navigation/
│   │   └── services/
│   │
│   └── fonts/
│
├── pages/
│   ├── login.html
│   ├── register.html
│   ├── profile.html
│   ├── dashboard.html
│   │
│   ├── admissions/
│   │   ├── index.html
│   │   ├── mbbs.html
│   │   ├── bds.html
│   │   └── counselling.html
│   │
│   ├── courses/
│   │   ├── index.html
│   │   ├── mbbs.html
│   │   ├── bds.html
│   │   ├── bams.html
│   │   └── paramedical.html
│   │
│   ├── colleges/
│   │   └── index.html
│   │
│   ├── applications/
│   │   └── index.html
│   │
│   ├── documents/
│   │   └── index.html
│   │
│   ├── scholarships/
│   │   └── index.html
│   │
│   ├── careers/
│   │   ├── index.html
│   │   ├── jobs.html
│   │   └── internships.html
│   │
│   └── support/
│       ├── index.html
│       ├── help-centre.html
│       └── request-guidance.html
│
├── data/
│   ├── courses.json
│   ├── colleges.json
│   ├── universities.json
│   ├── scholarships.json
│   └── faqs.json
│
└── locales/
    ├── en.json
    ├── hi.json
    ├── bn.json
    ├── as.json
    └── README.md
```

This is the recommended target structure. Only create directories and files when their features are implemented.

## 4. Entry Point

Primary file:

`index.html`

Responsibilities:

- Render the mobile application homepage.
- Display MedOrbits branding.
- Provide primary navigation.
- Present course categories.
- Display student services.
- Provide search functionality.
- Link to admissions and career services.
- Initialize the frontend application.

The entry point must remain lightweight and responsive.

## 5. Design System

The mobile frontend follows the MedOrbits premium visual identity.

### Brand colors

| Name | Hex |
|—|—|
| Forest Green | `#162D25` |
| Deep Green | `#203B30` |
| Champagne Gold | `#D6B779` |
| Warm Cream | `#F5EBD8` |
| Warm Sand | `#E8DDC9` |

### Design requirements

- Do not use pure white section backgrounds.
- Use warm, tinted backgrounds.
- Maintain strong text contrast.
- Use consistent spacing and border radii.
- Keep navigation touch-friendly.
- Avoid horizontal overflow.
- Support small-screen Android devices.
- Respect device safe areas.
- Support keyboard navigation and screen readers.
- Respect reduced-motion preferences.

## 6. Frontend Modules

| Module | Responsibility |
|—|—|
| `config.js` | Application configuration |
| `api.js` | Backend API communication |
| `auth.js` | Authentication and sessions |
| `navigation.js` | Mobile navigation |
| `search.js` | Course and institution search |
| `notifications.js` | Notification presentation |
| `storage.js` | Local application storage |
| `utils.js` | Shared utilities |
| `app.js` | Application initialization |

Keep application logic separate from presentation.

Avoid placing large application modules inside `index.html`.

## 7. API Integration

The mobile application communicates with the MedOrbits backend.

Recommended API base URL configuration:

```javascript
export const API_CONFIG = Object.freeze({
  baseUrl: “/api”,
  timeout: 15000,
  credentials: “include”,
  headers: {
    Accept: “application/json”
  }
});
```

The relative API URL is appropriate only when the frontend and backend are served through the same origin or a configured reverse proxy.

For a separately hosted API, configure the HTTPS API origin through the application environment.

### API integration requirements

- Use HTTPS in production.
- Handle network errors.
- Validate server responses.
- Implement request timeouts.
- Handle expired authentication sessions.
- Avoid exposing private credentials.
- Avoid logging sensitive student information.
- Validate uploaded documents on the server.
- Enforce authorization on every protected endpoint.

## 8. Authentication

Authentication should be managed by the backend.

Recommended capabilities:

- Student registration.
- Login and logout.
- Session management.
- Password reset.
- Email or phone verification.
- Role-based authorization.
- Profile management.

Never rely exclusively on frontend authorization checks.

Sensitive authentication tokens should not be stored in ordinary local storage.

Use a secure native storage implementation where token-based authentication is required.

## 9. Capacitor Integration

The `www` directory is the web asset source for Capacitor.

The Capacitor configuration should point to:

```javascript
const config = {
  appId: “com.medorbits.global”,
  appName: “MedOrbits Global”,
  webDir: “www”
};

export default config;
```

The actual project configuration may contain additional plugin and server settings.

Do not replace existing production settings with this minimal example.

### Synchronize Android

Run from the directory containing the Capacitor project configuration:

```bash
npx cap sync android
```

### Open Android Studio

```bash
npx cap open android
```

Whenever frontend assets or native plugins change, synchronize the Android project before building.

## 10. Offline Support

The mobile application should provide graceful handling of network interruptions.

Recommended functionality:

- Display network status.
- Preserve non-sensitive temporary form data.
- Display previously cached public information.
- Provide retry controls.
- Show an offline page where appropriate.
- Avoid submitting incomplete or duplicate applications.

Do not cache sensitive student documents or authentication data without an appropriate security design.

An offline page does not automatically make the application offline-capable. Service worker registration, caching policies, and synchronization logic must be implemented separately.

## 11. Search

The search interface should support:

- Courses.
- Colleges.
- Universities.
- Admissions.
- Scholarships.
- Entrance examinations.
- Jobs.
- Internships.
- Student services.

Search results must be validated and safely rendered.

Avoid inserting untrusted search results using unrestricted `innerHTML`.

## 12. Internationalization

The mobile application should support the MedOrbits language architecture.

Initial language targets include:

- English.
- Hindi.
- Bengali.
- Assamese.
- Nepali.
- Marathi.
- Gujarati.
- Punjabi.
- Urdu.
- Odia.
- Pashto.
- Persian.
- French.
- German.
- Spanish.
- Chinese.
- Arabic.
- Russian.
- Kannada.
- Kazakh.
- Uzbek.
- Kyrgyz.

Use translation files instead of hardcoding interface text throughout application modules.

Ensure correct right-to-left layout for supported languages.

## 13. Performance

Frontend performance requirements:

- Minimize JavaScript bundle size.
- Optimize image formats.
- Use responsive images.
- Lazy-load noncritical images.
- Avoid unnecessary API requests.
- Avoid blocking application startup.
- Use efficient event listeners.
- Remove unused dependencies.
- Minimize layout shifts.
- Keep mobile navigation responsive.

Test performance on lower-memory Android devices and slower network connections.

## 14. Accessibility

The mobile frontend should follow WCAG accessibility principles.

Requirements:

- Semantic HTML.
- Accessible form labels.
- Keyboard navigation.
- Visible focus indicators.
- Appropriate contrast.
- Screen-reader descriptions.
- Accessible error messages.
- Touch-friendly interactive controls.
- Reduced-motion support.

## 15. Security

### Frontend security requirements

- Never embed database credentials.
- Never expose backend administrative tokens.
- Never store private API secrets.
- Avoid unsafe dynamic HTML rendering.
- Validate form data.
- Use secure HTTPS endpoints.
- Configure a restrictive Content Security Policy appropriate to the deployed application.
- Protect authentication workflows.
- Avoid collecting unnecessary personal information.

### Document handling

Student documents may contain sensitive personal information.

Therefore:

- Enforce server-side file validation.
- Restrict file types and sizes.
- Use authenticated upload endpoints.
- Enforce per-user access control.
- Avoid public document URLs.
- Use secure document delivery.
- Maintain appropriate audit logs.

## 16. Development Workflow

### Step 1: Install dependencies

From the mobile project root:

```bash
npm install
```

### Step 2: Update frontend files

Modify files inside:

```text
mobile/www/
```

### Step 3: Synchronize Capacitor

```bash
npx cap sync android
```

### Step 4: Open Android Studio

```bash
npx cap open android
```

### Step 5: Build Android debug APK

```bash
cd android

./gradlew :app:assembleDebug
```

### Step 6: Test on device

Verify:

- Application startup.
- Navigation.
- Authentication.
- API connectivity.
- Search.
- Document workflows.
- Notifications.
- Offline handling.
- Screen responsiveness.

## 17. Quality Assurance Checklist

### Frontend

- [ ] Homepage renders correctly.
- [ ] No horizontal overflow.
- [ ] No broken navigation links.
- [ ] Search works correctly.
- [ ] All images load.
- [ ] Forms have accessible labels.
- [ ] Error states are handled.
- [ ] No unnecessary console errors.

### Android

- [ ] Capacitor synchronization succeeds.
- [ ] Android application launches.
- [ ] Status and navigation bars render correctly.
- [ ] Safe-area spacing is correct.
- [ ] Back navigation works.
- [ ] Keyboard behavior is correct.
- [ ] Network handling works.
- [ ] Release build is verified.

### Security

- [ ] HTTPS enforced.
- [ ] No embedded secrets.
- [ ] Authentication protected.
- [ ] Document endpoints authorized.
- [ ] API errors do not expose sensitive details.
- [ ] Production Content Security Policy reviewed.

## 18. Important Architecture Rules

1. Keep the mobile frontend separate from the native Android source.
2. Keep backend business logic outside the `www` directory.
3. Do not duplicate database operations in the frontend.
4. Keep API communication inside reusable modules.
5. Use shared configuration rather than hardcoded environment values.
6. Keep public content separate from authenticated student data.
7. Validate all sensitive operations on the backend.
8. Preserve the MedOrbits design system.
9. Maintain accessibility and responsive behavior.
10. Synchronize Capacitor after relevant changes.

## 19. Current Implementation Status

The initial `index.html` provides:

- MedOrbits branding.
- Responsive homepage.
- Mobile bottom navigation.
- Quick-access service cards.
- Course discovery cards.
- Search filtering.
- Guidance links.
- Career and recruitment shortcuts.
- Loading screen.
- Toast notifications.
- Basic API health-check integration.

The following capabilities require separate implementation:

- Authentication.
- Student dashboard.
- Application submission.
- Document uploads.
- Live college and course data.
- Notifications.
- Payment integration.
- Offline data synchronization.
- Full multilingual support.
- Native secure storage.

A visible navigation link does not imply that its backend workflow is operational.

## 20. Version History

| Version | Description |
|—|—|
| 3.2.2 | Initial mobile frontend documentation |

—

**MedOrbits Global**

Medical Education · Admissions · Student Services · Career Guidance · Recruitment Services

Website: https://medorbits.in

**Document status:** Development documentation.
