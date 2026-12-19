# MedOrbits Global — Mobile Application Architecture

**Document ID:** MO-MOBILE-ARCH-001  
**Application:** MedOrbits Global  
**Version:** 3.2.2  
**Framework:** Capacitor 7  
**Platforms:** Android, iOS and Web  
**Architecture:** Modular, service-oriented, cross-platform  
**Status:** Engineering Architecture Reference

—

## 1. Overview

MedOrbits Global Mobile is a cross-platform application for medical education, admissions, student services, career guidance and recruitment.

The application uses a web-based frontend packaged into native Android and iOS applications through Capacitor.

The architecture separates:

- User interface.
- Application state.
- Domain services.
- API communication.
- Native platform integration.
- Backend business logic.
- Data persistence.
- Security and access control.
- Testing and deployment.

The architecture is designed to support future expansion without coupling application screens directly to backend infrastructure.

### 1.1 Architectural objectives

1. Maintain a modular and maintainable codebase.
2. Share application functionality across Android and iOS.
3. Centralize API communication.
4. Keep sensitive business logic on the backend.
5. Protect student information and uploaded documents.
6. Support scalable admissions and education workflows.
7. Provide consistent application behavior across platforms.
8. Enable independent testing of application modules.
9. Support secure native capabilities through Capacitor.
10. Maintain a clear separation between source code and generated build assets.

—

## 2. Technology Stack

| Layer | Technology |
|—|—|
| Application runtime | JavaScript / TypeScript |
| Module system | ECMAScript Modules |
| Frontend | HTML, CSS, JavaScript |
| Type system | TypeScript 5.7+ |
| Native bridge | Capacitor 7 |
| Android | Kotlin / Java |
| iOS | Swift |
| Package manager | npm 10.9.0 |
| Runtime | Node.js 22.19+ |
| API communication | Fetch API |
| Backend | MedOrbits REST API |
| API protocol | HTTPS |
| Testing | Node.js test runner |
| Linting | ESLint 9 |
| Type checking | TypeScript |
| Android build | Gradle |
| iOS build | Xcode |
| Version control | Git |

### 2.1 Framework dependencies

Core Capacitor dependencies:

```text
@capacitor/core
@capacitor/android
@capacitor/ios
@capacitor/cli
```

Native plugin dependencies:

```text
@capacitor/app
@capacitor/browser
@capacitor/network
@capacitor/splash-screen
@capacitor/status-bar
@capacitor/keyboard
```

The root `/mobile/package.json` is the authoritative dependency configuration.

—

## 3. High-Level Architecture

```text
┌──────────────────────────────────────────────┐
│             MEDORBITS MOBILE                 │
│                                              │
│       Android        iOS         Web         │
│          │            │           │          │
└──────────┼────────────┼───────────┼──────────┘
           │            │           │
           ▼            ▼           ▼
┌──────────────────────────────────────────────┐
│              PRESENTATION LAYER               │
│                                              │
│  Screens / Components / Forms / Navigation   │
│  Dashboard / Admissions / Courses / Careers  │
└──────────────────────┬───────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────┐
│              APPLICATION LAYER                │
│                                              │
│  State / Hooks / Workflow / Validation       │
│  Session Management / UI Coordination        │
└──────────────────────┬───────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────┐
│                DOMAIN LAYER                   │
│                                              │
│  Authentication / Admissions / Courses      │
│  Colleges / Applications / Documents        │
│  Careers / Internships / Recruitment        │
└──────────────────────┬───────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────┐
│             INFRASTRUCTURE LAYER              │
│                                              │
│  API Client / Network / Platform Bridge      │
│  Secure Storage / External Navigation       │
│  Logging / Error Handling                    │
└──────────────────────┬───────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────┐
│              BACKEND API                     │
│                                              │
│  Authentication / Authorization              │
│  Controllers / Validators / Services         │
│  Repositories / Database / File Storage      │
└──────────────────────────────────────────────┘
```

The diagram describes logical responsibilities, not a claim that every layer or module has already been implemented.

—

## 4. Repository Structure

Recommended mobile directory organization:

```text
mobile/
│
├── android/
│   ├── app/
│   ├── gradle/
│   └── README.md
│
├── ios/
│   ├── App/
│   ├── config/
│   ├── docs/
│   ├── scripts/
│   └── README.md
│
├── src/
│   ├── api/
│   ├── config/
│   ├── constants/
│   ├── components/
│   ├── screens/
│   ├── navigation/
│   ├── hooks/
│   ├── services/
│   ├── state/
│   ├── types/
│   ├── utils/
│   ├── validators/
│   ├── platform.js
│   ├── network.js
│   ├── mobile-bridge.js
│   ├── api-client.js
│   ├── config.js
│   ├── external-navigation.js
│   └── README.md
│
├── www/
│   ├── assets/
│   ├── pages/
│   ├── data/
│   ├── locales/
│   ├── index.html
│   └── README.md
│
├── scripts/
│   ├── doctor.mjs
│   ├── check-config.mjs
│   ├── check-stage.mjs
│   └── stage-web.mjs
│
├── tests/
│   ├── api-client.test.mjs
│   ├── config.test.mjs
│   ├── mobile-bridge.test.mjs
│   └── README.md
│
├── docs/
│   ├── architecture.md
│   ├── api-integration.md
│   ├── security.md
│   ├── deployment.md
│   ├── development.md
│   └── release-process.md
│
├── .env.example
├── .gitignore
├── app.json
├── capacitor.config.ts
├── eslint.config.js
├── manifest.json
├── package.json
├── package-lock.json
└── tsconfig.json
```

This is the target organization. Directories and files must be created and maintained separately; this architecture document does not generate them.

—

## 5. Application Layers

### 5.1 Presentation layer

Responsible for:

- Screens and page layouts.
- Reusable UI components.
- Form rendering.
- Navigation.
- User feedback.
- Loading and error states.
- Accessibility.
- Responsive behavior.

Presentation components must not directly access the database or contain backend business rules.

### 5.2 Application layer

Responsible for:

- Coordinating user workflows.
- Managing application state.
- Handling form submissions.
- Coordinating authentication state.
- Calling domain services.
- Managing loading and error states.
- Coordinating navigation and lifecycle events.

### 5.3 Domain layer

Contains business-oriented service modules.

Recommended service structure:

```text
src/services/
├── auth.service.js
├── user.service.js
├── course.service.js
├── college.service.js
├── university.service.js
├── admission.service.js
├── application.service.js
├── document.service.js
├── career.service.js
├── internship.service.js
├── recruitment.service.js
├── notification.service.js
└── support.service.js
```

Each service should:

1. Expose domain-specific operations.
2. Use the centralized API client.
3. Validate required input.
4. Normalize domain-level results.
5. Avoid direct database access.
6. Avoid duplicating authentication logic.

These files represent the recommended service organization; implementation and backend route compatibility must be verified independently.

### 5.4 Infrastructure layer

Responsible for technical integrations:

```text
src/
├── api-client.js
├── config.js
├── network.js
├── platform.js
├── mobile-bridge.js
└── external-navigation.js
```

Responsibilities include:

- HTTP communication.
- Configuration management.
- Network monitoring.
- Platform detection.
- Capacitor plugin integration.
- External navigation.
- Error normalization.
- Request cancellation.

—

## 6. Frontend and Web Asset Architecture

The application separates maintainable source code from Capacitor deployment assets.

### Source directory

```text
src/
```

Contains maintainable application modules.

### Web directory

```text
www/
```

Contains the web assets packaged by Capacitor.

### Build relationship

```text
Source Modules
      │
      ▼
Frontend Build Process
      │
      ▼
www/
      │
      ▼
Capacitor Sync
      │
      ├──────────────► Android
      │
      └──────────────► iOS
```

Important:

- Capacitor uses `webDir: “www”`.
- `src` is not automatically compiled or copied by Capacitor.
- A frontend build process must be configured if source modules need compilation or bundling.
- Static assets must be available in the final `www` directory.
- The staging script copies assets; it is not a replacement for a frontend build system.

—

## 7. Navigation Architecture

The navigation system should be centralized rather than implemented independently in each screen.

Recommended logical navigation groups:

| Group | Screens |
|—|—|
| Authentication | Login, registration, password recovery |
| Home | Dashboard, notifications |
| Education | Courses, colleges, universities |
| Admissions | Admission guide, eligibility, applications |
| Student | Profile, documents, application tracking |
| Career | Jobs, internships, career guidance |
| Services | Support, recruitment, guidance |
| Settings | Preferences, security, account management |

Navigation requirements:

- Protect authenticated routes.
- Handle expired sessions.
- Preserve intended navigation after login where appropriate.
- Support Android back navigation.
- Support iOS navigation behavior.
- Validate deep links before enabling them.
- Avoid exposing restricted screens through direct URL navigation.

—

## 8. State Management

Application state should be separated by responsibility.

Recommended state domains:

```text
src/state/
├── auth.state.js
├── user.state.js
├── application.state.js
├── notification.state.js
├── network.state.js
└── ui.state.js
```

### State categories

| Category | Examples |
|—|—|
| Authentication | Current session, login status |
| User | Profile and preferences |
| Application | Admission application progress |
| Network | Connectivity state |
| Notifications | Unread notification state |
| UI | Dialogs, menus, temporary form state |

Security rules:

- Never persist passwords.
- Avoid persistent storage of access tokens in ordinary browser storage.
- Do not store sensitive student documents in general application state.
- Clear user-specific state after logout.
- Revalidate sensitive data against the backend.

—

## 9. Backend Integration Architecture

Backend base URL:

```text
https://medorbits.in/api
```

All production communication must use HTTPS.

Primary API client:

```text
src/api-client.js
```

Recommended integration path:

```text
Screen
  │
  ▼
Application Workflow
  │
  ▼
Domain Service
  │
  ▼
Central API Client
  │
  ▼
HTTPS Backend
  │
  ▼
Backend Middleware
  │
  ▼
Controller
  │
  ▼
Validator
  │
  ▼
Service
  │
  ▼
Repository
  │
  ▼
Database / File Storage
```

The backend is responsible for:

- Authentication.
- Authorization.
- Input validation.
- Business logic.
- Database transactions.
- Document access control.
- Payment processing.
- Audit logging.
- Rate limiting.

The mobile application must not bypass these controls.

For endpoint contracts, see:

`docs/api-integration.md`

—

## 10. Native Platform Architecture

### 10.1 Capacitor

Capacitor provides the native runtime and plugin integration layer.

Configuration:

```text
capacitor.config.ts
```

Application identity:

```text
com.medorbits.global
```

Application name:

```text
MedOrbits
```

Web directory:

```text
www
```

### 10.2 Android

Android implementation responsibilities:

- Native application lifecycle.
- Activity management.
- Back button behavior.
- Status bar integration.
- Keyboard behavior.
- Network plugin integration.
- Secure credential storage.
- Android permissions.
- Native release signing.

Target native project:

```text
android/
```

### 10.3 iOS

iOS implementation responsibilities:

- AppDelegate lifecycle.
- URL handling.
- Universal links when enabled.
- Keychain integration.
- Status bar behavior.
- Keyboard behavior.
- Privacy manifest.
- Native permissions.
- App Store signing.

Target native project:

```text
ios/
```

### 10.4 Plugin integration

Plugin dependencies declared in `package.json` must be imported and registered through the supported Capacitor plugin APIs.

A dependency declaration alone does not enable a feature.

—

## 11. Authentication Architecture

Recommended flow:

```text
User Login
    │
    ▼
Login Form
    │
    ▼
Authentication Service
    │
    ▼
Central API Client
    │
    ▼
Backend Credential Verification
    │
    ▼
Session Issued
    │
    ▼
Secure Native Storage
    │
    ▼
Authenticated Application
```

Security requirements:

- Short-lived access tokens.
- Protected refresh-token handling.
- Session expiration.
- Server-side revocation.
- Secure logout.
- Role-based access control.
- No credentials in logs.
- No authentication secrets in source code.

Native secure storage should use platform-supported protection such as Keychain and Android Keystore-backed storage.

A secure-storage plugin or implementation must be selected and integrated before claiming this capability is available.

—

## 12. Document Management Architecture

The application may manage:

- Academic certificates.
- Identity documents.
- Admission records.
- Application attachments.
- Other authorized student documents.

Recommended flow:

```text
User Selects Document
       │
       ▼
Client-Side File Validation
       │
       ▼
Authenticated Upload Request
       │
       ▼
Backend Authorization
       │
       ▼
Server-Side Validation
       │
       ▼
Malware Scanning
       │
       ▼
Protected File Storage
       │
       ▼
Document Metadata Response
```

Mandatory controls:

- File type validation.
- File size limits.
- MIME verification.
- Content signature checks where practical.
- Malware scanning.
- Ownership verification.
- Restricted downloads.
- Audit logging.
- Retention and deletion policies.

Document access must be authorized by the backend on every protected operation.

—

## 13. Network and Offline Architecture

Network helper:

```text
src/network.js
```

Responsibilities:

- Detect connectivity.
- Monitor network changes.
- Check API availability.
- Handle timeouts.
- Support request cancellation.
- Provide network state to the application.

Offline behavior should initially support safe read-only experiences where data is intentionally cached.

Do not cache sensitive documents or authentication secrets without a reviewed security design.

Offline writes must not be enabled until conflict handling, idempotency and synchronization are implemented.

—

## 14. Internationalization

MedOrbits supports a multilingual product direction.

Recommended architecture:

```text
www/locales/
├── en/
├── hi/
├── bn/
├── as/
├── ne/
├── mr/
├── gu/
├── pa/
├── ur/
├── or/
└── ...
```

Requirements:

- Centralized translation resources.
- Language selection.
- Locale-aware date formatting.
- Locale-aware number formatting.
- Right-to-left layout support where required.
- Unicode-compatible typography.
- Accessible language switching.
- Fallback language.

English should be the initial fallback language unless product configuration specifies otherwise.

Translation files must not contain authentication credentials or private user information.

—

## 15. Security Architecture

Security must be applied across every application layer.

### 15.1 Security boundaries

| Area | Security responsibility |
|—|—|
| UI | Avoid exposing sensitive data |
| Application | Validate workflows and state transitions |
| API client | HTTPS, request handling, safe errors |
| Native storage | Protect credentials |
| Backend | Authentication and authorization |
| Database | Access control and data integrity |
| File storage | Private document access |
| Operations | Audit logging and monitoring |

### 15.2 Mandatory rules

1. No backend secrets in frontend bundles.
2. HTTPS required in production.
3. No direct database connections from the mobile app.
4. Backend authorization is mandatory.
5. Sensitive documents require ownership checks.
6. Tokens must use secure storage.
7. Sensitive data must not be written to ordinary debug logs.
8. Application permissions must follow least privilege.
9. External URLs must be validated.
10. Account deletion and data retention must follow approved policies.

See `docs/security.md` for detailed security requirements.

—

## 16. Error Handling and Logging

The application should provide centralized error handling.

Error categories:

- Authentication errors.
- Authorization errors.
- Validation errors.
- Network errors.
- Timeout errors.
- Server errors.
- File upload errors.
- Native plugin errors.

Logging should use sanitized diagnostic information.

Permitted diagnostic fields may include:

- Request ID.
- Error category.
- HTTP status.
- Endpoint category.
- Platform.
- Application version.
- Request duration.

Never log:

- Passwords.
- Tokens.
- Document contents.
- Payment credentials.
- Sensitive personal data.

Production logging must be restricted.

—

## 17. Performance Architecture

Performance requirements:

- Minimize application startup work.
- Load noncritical modules on demand.
- Paginate large datasets.
- Optimize image assets.
- Avoid repeated API calls.
- Cancel obsolete search requests.
- Cache only approved data.
- Avoid unnecessary state updates.
- Keep native plugin usage focused.
- Monitor API response times.

Recommended optimization priorities:

| Priority | Area |
|—|—|
| High | Startup performance |
| High | API latency |
| High | Document handling |
| Medium | Image optimization |
| Medium | Search performance |
| Medium | State management |
| Medium | Offline read behavior |

—

## 18. Testing Architecture

Test directory:

```text
tests/
```

Test runner:

```text
node:test
```

Recommended test layers:

### Unit tests

- API client.
- Configuration.
- Validation.
- Utility functions.
- Error normalization.

### Integration tests

- Authentication workflows.
- API services.
- Document upload.
- Application submission.
- Network behavior.

### Native tests

- Android lifecycle.
- iOS lifecycle.
- Secure storage.
- Browser integration.
- Keyboard behavior.
- Network plugin integration.

### End-to-end tests

- Login and logout.
- Course discovery.
- College discovery.
- Admission workflows.
- Document submission.
- Application tracking.

Tests must distinguish mocked behavior from real backend and native integration.

—

## 19. Build and Deployment Architecture

### 19.1 Development workflow

```text
Source Changes
     │
     ▼
Lint
     │
     ▼
Type Check
     │
     ▼
Unit Tests
     │
     ▼
Frontend Build
     │
     ▼
Web Assets in www/
     │
     ▼
Capacitor Sync
     │
     ├──────────────► Android Build
     │
     └──────────────► iOS Build
```

### 19.2 Common commands

```bash
# Install dependencies
npm ci

# Run diagnostics
npm run doctor

# Validate configuration
npm run check:config

# Run linting
npm run lint:check

# Type checking
npm run typecheck

# Run tests
npm test

# Run complete checks
npm run check

# Synchronize native projects
npx cap sync

# Open Android
npx cap open android

# Open iOS
npx cap open ios
```

A frontend build command must be added when a bundler or compiler is selected. Capacitor synchronization does not compile arbitrary source files in `src`.

### 19.3 Release artifacts

| Platform | Distribution artifact |
|—|—|
| Android | Android App Bundle (`.aab`) |
| iOS | App Store package (`.ipa`) |

Production release requires signing, privacy review, platform validation and release approval.

—

## 20. Configuration Ownership

| File | Authority |
|—|—|
| `package.json` | npm scripts and dependencies |
| `package-lock.json` | Exact dependency resolution |
| `capacitor.config.ts` | Capacitor configuration |
| `tsconfig.json` | TypeScript compiler configuration |
| `eslint.config.js` | ESLint rules |
| `manifest.json` | MedOrbits project metadata |
| `app.json` | Supplementary application metadata |
| `.env.example` | Environment template |
| `.gitignore` | Version-control exclusions |

Do not maintain conflicting versions of the same configuration in multiple files.

—

## 21. Scalability and Extensibility

The architecture should allow future additions without restructuring the entire application.

Potential future capabilities:

- Online payments.
- Push notifications.
- Biometric authentication.
- Deep links.
- Offline synchronization.
- Advanced document workflows.
- AI-powered admission guidance.
- Career recommendation services.
- Recruitment management.
- Student support chat.
- Analytics and operational reporting.

Each feature requires its own implementation, backend integration, security review and testing.

Declaring a feature in project metadata does not make it operational.

—

## 22. Architecture Decision Records

Important architectural decisions should be documented.

Recommended directory:

```text
docs/adr/
├── 0001-capacitor-framework.md
├── 0002-centralized-api-client.md
├── 0003-backend-owned-authorization.md
├── 0004-secure-token-storage.md
├── 0005-web-assets-directory.md
└── 0006-offline-data-policy.md
```

Each decision record should include:

- Context.
- Problem.
- Decision.
- Alternatives considered.
- Consequences.
- Security implications.
- Implementation status.

—

## 23. Architecture Compliance Checklist

### Structure

- [ ] Source and deployment assets are separated.
- [ ] Native projects are managed through Capacitor.
- [ ] Domain services are separated from UI components.
- [ ] API communication is centralized.
- [ ] Configuration ownership is documented.

### Security

- [ ] Backend authorization is enforced.
- [ ] HTTPS is enabled.
- [ ] Native secure storage is integrated.
- [ ] Sensitive documents are protected.
- [ ] Secrets are excluded from source code.
- [ ] Logs are sanitized.

### Quality

- [ ] Type checking is configured.
- [ ] ESLint is configured.
- [ ] Automated tests are maintained.
- [ ] API contracts are verified.
- [ ] Android build is validated.
- [ ] iOS build is validated.

### Release

- [ ] Application identity is consistent.
- [ ] Version numbers are synchronized.
- [ ] Privacy review is complete.
- [ ] Release signing is configured.
- [ ] Store requirements are reviewed.
- [ ] Release checklist is approved.

—

## 24. Final Architecture Principles

1. Keep application modules independent.
2. Keep UI components focused on presentation.
3. Keep business logic in the appropriate service layer.
4. Centralize API communication.
5. Keep database operations on the backend.
6. Enforce authorization server-side.
7. Protect sensitive student data.
8. Use native capabilities through approved Capacitor plugins.
9. Keep source code separate from generated deployment assets.
10. Test each layer independently.
11. Document architectural decisions.
12. Verify implementation before declaring production readiness.

—

**Document Owner:** MedOrbits Global Engineering  
**Document Version:** 3.2.2  
**Document Status:** Architecture Reference  
**Review Cycle:** At major architectural or platform changes

**Implementation note:** This document describes the intended architecture. It does not certify that all proposed directories, services, native integrations, security controls or workflows currently exist or have passed testing.
