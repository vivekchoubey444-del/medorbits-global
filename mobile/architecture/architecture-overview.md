# MedOrbits Global — Mobile Architecture Overview

**Document ID:** MO-MOBILE-ARCH-001  
**Project:** MedOrbits Global  
**Version:** 3.2.2  
**Architecture:** Modular Hybrid Application  
**Runtime:** Capacitor 7  
**Platforms:** Android and iOS  
**Status:** Architecture specification

—

## 1. Executive Summary

MedOrbits Global is a cross-platform mobile application designed to provide medical education, admission guidance, student services and career development capabilities.

The application uses a modular hybrid architecture based on Capacitor, allowing shared application functionality to operate across Android and iOS while retaining access to native platform capabilities.

The architecture separates presentation, application workflows, domain services, infrastructure and backend services.

The backend remains authoritative for:

- Authentication and authorization.
- Student profiles.
- Admission eligibility decisions.
- Application records and status.
- Document verification.
- Counselling workflows.
- Payments and transactions.
- Administrative operations.

The mobile application is responsible for presenting information, collecting user input, coordinating workflows and securely communicating with backend services.

## 2. Architecture Objectives

The architecture aims to provide:

1. Cross-platform Android and iOS support.
2. Modular and maintainable application code.
3. Centralized API communication.
4. Secure authentication and session handling.
5. Reliable admission workflows.
6. Protected student document management.
7. Reusable UI and application services.
8. Accessible and responsive interfaces.
9. Predictable state management.
10. Testable application modules.
11. Controlled deployment and release processes.
12. Extensibility for future services.

## 3. Architecture Principles

| Principle | Description |
|—|—|
| Separation of concerns | Each module has a defined responsibility. |
| Modularity | Features are organized into independent domains. |
| Reusability | Shared infrastructure is used across features. |
| Security by design | Security controls are considered from the beginning. |
| Backend authority | Business rules and permissions remain on the server. |
| Platform consistency | Shared workflows operate consistently on Android and iOS. |
| Accessibility | Interfaces support assistive technologies. |
| Testability | Important modules have defined testing contracts. |
| Maintainability | Changes should minimize unrelated dependencies. |
| Observability | Errors and operational events can be investigated safely. |

## 4. High-Level Architecture

```text
┌───────────────────────────────────────────────────────┐
│                MEDORBITS MOBILE APP                   │
│                                                       │
│  ┌─────────────────────────────────────────────────┐  │
│  │              PRESENTATION LAYER                  │  │
│  │                                                 │  │
│  │ Home | Admissions | Courses | Colleges           │  │
│  │ Applications | Documents | Careers | Profile     │  │
│  └────────────────────────┬────────────────────────┘  │
│                           │                           │
│                           ▼                           │
│  ┌─────────────────────────────────────────────────┐  │
│  │              APPLICATION LAYER                   │  │
│  │                                                 │  │
│  │ Navigation | State | Hooks | Form Workflows      │  │
│  └────────────────────────┬────────────────────────┘  │
│                           │                           │
│                           ▼                           │
│  ┌─────────────────────────────────────────────────┐  │
│  │                DOMAIN LAYER                      │  │
│  │                                                 │  │
│  │ Auth | Admissions | Documents | Counselling      │  │
│  │ Courses | Careers | Recruitment | Notifications │  │
│  └────────────────────────┬────────────────────────┘  │
│                           │                           │
│                           ▼                           │
│  ┌─────────────────────────────────────────────────┐  │
│  │             INFRASTRUCTURE LAYER                 │  │
│  │                                                 │  │
│  │ API Client | Config | Network | Mobile Bridge    │  │
│  │ Platform Detection | Navigation | Storage        │  │
│  └────────────────────────┬────────────────────────┘  │
└───────────────────────────┼───────────────────────────┘
                            │
                         HTTPS
                            │
                            ▼
┌───────────────────────────────────────────────────────┐
│                 MEDORBITS BACKEND                      │
│                                                       │
│ API Routes | Middleware | Controllers                  │
│ Domain Services | Validators | Repositories            │
│                                                       │
│ Authentication | Authorization | Business Rules       │
│                                                       │
│ Database | Protected File Storage | Background Jobs    │
└───────────────────────────────────────────────────────┘
                            │
                            ▼
┌───────────────────────────────────────────────────────┐
│                NATIVE PLATFORM LAYER                   │
│                                                       │
│       ANDROID                    iOS                   │
│       Kotlin                     Swift                 │
│       Android SDK                iOS SDK               │
│       Gradle                     Xcode                 │
└───────────────────────────────────────────────────────┘
```

The diagram represents the intended architecture. It does not assert that every illustrated module is currently implemented.

## 5. Technology Stack

| Layer | Technology |
|—|—|
| Mobile runtime | Capacitor 7 |
| Application language | JavaScript / TypeScript |
| Web interface | HTML, CSS, JavaScript |
| Android platform | Native Android |
| iOS platform | Native iOS |
| API communication | Fetch API / centralized API client |
| API format | JSON |
| Authentication | Backend-issued credentials |
| Secure credential storage | Native secure storage |
| Testing | Node.js test runner |
| Linting | ESLint |
| Type checking | TypeScript |
| Package management | npm |

The application framework and production frontend build pipeline must be explicitly configured if the project moves from static web assets to a framework-based frontend.

## 6. System Context

The mobile application interacts with the following systems:

| System | Responsibility |
|—|—|
| MedOrbits backend | Business logic and application data |
| Database | Persistent structured records |
| File storage | Protected student documents |
| Authentication service | Identity and session management |
| Notification service | In-app and push notifications |
| Payment provider | Payment processing when implemented |
| External admission authorities | Official admission information |
| Android platform | Native device capabilities |
| Apple platform | Native device capabilities |

External services must be integrated through approved interfaces and appropriate security controls.

## 7. Application Architecture Layers

### 7.1 Presentation Layer

Responsible for the user-facing application.

Primary modules:

- Home dashboard.
- Login and registration.
- Student profile.
- Course discovery.
- College discovery.
- University discovery.
- Admission guidance.
- Application management.
- Document management.
- Counselling assistance.
- Career guidance.
- Internship services.
- Job assistance.
- Recruitment services.
- Notifications.
- Settings.

The presentation layer must not implement backend authorization or database operations.

### 7.2 Application Layer

Coordinates user interactions and workflows.

Responsibilities:

- Navigation.
- Form management.
- State coordination.
- Loading indicators.
- Error presentation.
- Input validation.
- User session handling.
- Workflow orchestration.

### 7.3 Domain Layer

Contains feature-specific application services.

| Domain | Responsibility |
|—|—|
| Authentication | Login, logout and session workflows |
| Admissions | Admission enquiries and applications |
| Eligibility | Preliminary eligibility requests |
| Courses | Programme discovery |
| Colleges | College information |
| Universities | University information |
| Documents | Secure document workflows |
| Counselling | Counselling information and assistance |
| Careers | Career guidance |
| Internships | Internship discovery |
| Recruitment | Recruitment services |
| Notifications | Notification operations |
| Payments | Payment workflows when implemented |
| Support | Student assistance |

Domain services should not depend directly on screen-specific UI components.

### 7.4 Infrastructure Layer

Provides shared technical capabilities.

Existing source modules:

```text
src/
├── api-client.js
├── config.js
├── external-navigation.js
├── mobile-bridge.js
├── network.js
└── platform.js
```

Responsibilities:

- HTTP communication.
- Configuration access.
- Platform identification.
- Network detection.
- Native plugin access.
- External URL validation.
- Error normalization.

## 8. Recommended Project Structure

```text
mobile/
│
├── android/
├── ios/
│
├── api-contracts/
│   └── admissions.md
│
├── architecture/
│   ├── README.md
│   ├── architecture-overview.md
│   ├── accessibility.md
│   ├── security.md
│   ├── state-management.md
│   └── testing.md
│
├── config/
│   ├── README.md
│   └── mobile.example.json
│
├── docs/
│
├── scripts/
│
├── src/
│   ├── accessibility/
│   ├── api/
│   ├── components/
│   ├── config/
│   ├── constants/
│   ├── hooks/
│   ├── models/
│   ├── navigation/
│   ├── repositories/
│   ├── services/
│   ├── state/
│   ├── types/
│   ├── utils/
│   └── validators/
│
├── tests/
│
├── www/
│   ├── assets/
│   ├── icons/
│   ├── images/
│   ├── pages/
│   ├── index.html
│   └── manifest.json
│
├── capacitor.config.ts
├── eslint.config.js
├── package.json
├── tsconfig.json
└── README.md
```

This is the target architecture. Some directories are planned and should be created when implementation requires them.

## 9. Backend Integration Architecture

Production API base:

```text
https://medorbits.in/api
```

Recommended request flow:

```text
Presentation
    |
    ▼
Application Workflow
    |
    ▼
Domain Service
    |
    ▼
Centralized API Client
    |
    ▼
HTTPS Request
    |
    ▼
Backend Middleware
    |
    ▼
Route and Controller
    |
    ▼
Domain Service
    |
    ▼
Repository
    |
    ▼
Database / File Storage
```

### Integration rules

- Use the centralized API client.
- Keep API routes consistent with backend definitions.
- Validate request and response structures.
- Apply request timeouts.
- Handle authentication failures.
- Enforce backend authorization.
- Support pagination.
- Avoid leaking sensitive information.
- Use idempotency for supported state-changing operations.

The admissions API contract is documented in:

```text
api-contracts/admissions.md
```

That document describes proposed routes and must be reconciled with actual backend implementation.

## 10. Authentication and Authorization

The backend is the authority for user identity and access permissions.

Recommended authentication flow:

```text
Application Launch
       |
       ▼
Check Secure Session
       |
       ├── Valid
       │    |
       │    ▼
       │  Load User Context
       │
       └── Invalid
            |
            ▼
        Login / Registration
            |
            ▼
        Backend Verification
            |
            ▼
        Secure Credential Storage
```

Requirements:

- Secure credential storage.
- Session expiration.
- Token revocation.
- Logout cleanup.
- Backend resource ownership checks.
- Role-based authorization.
- Restricted administrative operations.

Never rely on frontend visibility or locally stored roles as authorization.

## 11. State Management Architecture

State should be divided into separate domains:

- Authentication.
- Student profile.
- Admissions.
- Applications.
- Documents.
- Notifications.
- Network connectivity.
- Preferences.
- UI and navigation.

### State management rules

- Separate server state from local UI state.
- Keep backend records authoritative.
- Avoid unnecessary persistence.
- Clear private state on logout.
- Handle stale API responses.
- Protect sensitive local data.
- Avoid duplicate submissions.

Detailed requirements are documented in:

```text
architecture/state-management.md
```

## 12. Native Platform Architecture

### Android

Directory:

```text
android/
```

Responsibilities:

- Native application lifecycle.
- Permissions.
- Native navigation.
- File selection.
- Secure storage.
- Notifications when implemented.
- Application signing.
- Distribution.

### iOS

Directory:

```text
ios/
```

Responsibilities:

- Application lifecycle.
- Permissions.
- Keychain integration.
- File selection.
- Notifications when implemented.
- Deep links.
- Signing and distribution.

Capacitor connects shared web functionality to native platform capabilities.

Do not assume that a native plugin is installed until it is declared, installed and synchronized.

## 13. Security Architecture

Security must be enforced across all layers.

### Mobile security

- Secure credential storage.
- HTTPS communication.
- Safe external navigation.
- Sensitive-data redaction.
- Input validation.
- Secure local storage.
- Restricted native permissions.

### Backend security

- Authentication.
- Authorization.
- Resource ownership.
- Rate limiting.
- Input validation.
- Audit logging.
- Protected document storage.
- Malware scanning.

Detailed requirements:

```text
architecture/security.md
```

## 14. Accessibility Architecture

Accessibility must be considered in every screen and reusable component.

Requirements:

- Semantic HTML.
- Screen reader compatibility.
- Keyboard navigation.
- Sufficient contrast.
- Scalable text.
- Accessible form validation.
- Logical focus order.
- Reduced motion support.
- Accessible notifications.
- Android TalkBack support.
- iOS VoiceOver support.

Detailed requirements:

```text
architecture/accessibility.md
```

## 15. Testing Architecture

Testing must cover the application from individual modules through complete native workflows.

Test categories:

- Static analysis.
- Unit tests.
- API integration tests.
- End-to-end tests.
- Native platform tests.
- Security tests.
- Accessibility tests.
- Performance tests.

Detailed requirements:

```text
architecture/testing.md
```

Tests must use synthetic data and isolated test environments.

## 16. Offline and Caching Strategy

Offline functionality is not enabled by default.

Potential future capabilities:

- Public course information caching.
- Public college information caching.
- Non-sensitive content caching.
- Temporary form drafts.

Sensitive student records and documents must not be cached without encryption, access controls, expiration and deletion policies.

Application submission and document upload workflows must not be queued without a reliable synchronization strategy.

## 17. Data Flow and Ownership

| Data | Authoritative owner |
|—|—|
| Authentication | Backend |
| Student profile | Backend |
| Academic records | Backend |
| Admission eligibility | Relevant authority and backend assessment |
| Applications | Backend |
| Application status | Backend |
| Documents | Protected backend storage |
| Document verification | Backend verification workflow |
| Counselling records | Backend |
| Notifications | Backend |
| Device connectivity | Native platform |
| UI preferences | Local application settings |

External admission information must be verified against the relevant official authority before being presented as current or authoritative.

## 18. Performance Architecture

Performance engineering must address:

- Application startup.
- Screen rendering.
- API latency.
- Image loading.
- Memory consumption.
- Network usage.
- Document uploads.
- Battery consumption.
- Application stability.

Recommended techniques:

- Pagination.
- Lazy loading.
- Image optimization.
- Request cancellation.
- Controlled caching.
- Efficient state updates.
- Reduced unnecessary dependencies.

Performance targets must be established through measurement.

## 19. Deployment Architecture

Recommended delivery pipeline:

```text
Source Code
    |
    ▼
Dependency Installation
    |
    ▼
Static Analysis
    |
    ▼
Type Checking
    |
    ▼
Automated Tests
    |
    ▼
Web Asset Preparation
    |
    ▼
Capacitor Synchronization
    |
    ├───────────────┐
    ▼               ▼
 Android Build    iOS Build
    │               │
    ▼               ▼
 Device Testing   Device Testing
    │               │
    └───────┬───────┘
            ▼
      Release Approval
            |
            ▼
      Store Distribution
```

The build pipeline must use protected signing credentials and environment-specific configuration.

## 20. Environment Architecture

| Environment | Purpose |
|—|—|
| Development | Feature development and debugging |
| Staging | Pre-production verification |
| Production | Public application release |

Production requirements:

- HTTPS-only API.
- Debugging disabled.
- Secure credential storage.
- Production backend.
- Restricted logging.
- Approved permissions.
- Verified privacy information.
- Audited dependencies.

Never embed private API credentials in the mobile bundle.

## 21. Observability and Monitoring

The application should provide safe operational visibility.

Monitor:

- Application crashes.
- API failure rates.
- Request timeouts.
- Authentication failures.
- Upload failures.
- Application startup.
- Native plugin failures.
- Release version adoption.

Monitoring must not collect unnecessary personal or academic information.

## 22. Architecture Decision Records

Record significant architectural decisions under:

```text
architecture/decisions/
```

Recommended records:

```text
0001-capacitor-hybrid-architecture.md
0002-centralized-api-client.md
0003-backend-authoritative-authorization.md
0004-secure-document-storage.md
0005-mobile-configuration-strategy.md
0006-offline-mode-disabled-initially.md
0007-state-management-strategy.md
```

Each record should include:

- Context.
- Decision.
- Alternatives.
- Consequences.
- Security impact.
- Implementation status.

## 23. Architecture Quality Requirements

| Quality attribute | Requirement |
|—|—|
| Security | Protect identities, applications and documents |
| Reliability | Handle failures without corrupting workflows |
| Availability | Provide clear service and connectivity states |
| Maintainability | Use modular, documented components |
| Scalability | Keep mobile services independent of backend internals |
| Accessibility | Support assistive technologies |
| Performance | Minimize startup and interaction delays |
| Compatibility | Support declared Android and iOS targets |
| Testability | Verify critical behavior independently |
| Privacy | Minimize collection and local persistence |

## 24. Implementation Status

| Component | Status |
|—|—|
| Capacitor architecture | Defined |
| Project structure | Defined |
| Web entry point | Source prepared |
| API client | Source module defined |
| Configuration module | Source module defined |
| Platform detection | Source module defined |
| Network helper | Source module defined |
| Mobile bridge | Source module defined |
| External navigation | Source module defined |
| Admissions API contract | Proposed |
| Domain services | Requires implementation |
| State management | Architecture defined |
| Secure storage | Requires native integration |
| Backend authorization | Requires verification |
| Document security | Requires backend verification |
| Accessibility testing | Pending execution |
| Native device testing | Pending execution |
| Production release pipeline | Requires verification |

This status is a documentation-level assessment, not evidence that all components have been built or tested.

## 25. Architecture Governance

All architecture changes must follow these requirements:

1. Maintain clear module boundaries.
2. Avoid duplicated infrastructure.
3. Keep business rules on the backend.
4. Protect restricted information.
5. Validate external inputs.
6. Maintain Android and iOS compatibility.
7. Add tests for critical functionality.
8. Update API contracts when backend interfaces change.
9. Record significant architectural decisions.
10. Verify implementation before marking a capability complete.

—

**Document Owner:** MedOrbits Global Engineering  
**Document:** Mobile Architecture Overview  
**Version:** 3.2.2  
**Architecture:** Modular Capacitor Application  
**Platforms:** Android and iOS  
**Status:** Architecture specification
