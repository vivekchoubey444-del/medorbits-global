# MedOrbits Global — Mobile Architecture
**Project:** MedOrbits Global
**Version:** 3.2.2
**Architecture:** Modular Hybrid Mobile Application
**Framework:** Capacitor 7
**Platforms:** Android and iOS
**Status:** Architecture specification
—
## 1. Overview
The MedOrbits Global mobile application provides a unified mobile experience for medical education, admissions, student services and career development.
The application follows a modular architecture that separates:
- User interface.
- Application logic.
- API communication.
- Authentication.
- Business services.
- State management.
- Platform-specific integrations.
- Backend services.
- Data persistence.
The mobile application communicates with the MedOrbits backend through secure HTTPS APIs.
The backend remains the authoritative source for business rules, student records, application status, document permissions and transactions.
## 2. Architecture Objectives
The architecture is designed to provide:
1. Reusable application modules.
2. Consistent Android and iOS behavior.
3. Centralized API communication.
4. Secure authentication.
5. Modular admission workflows.
6. Protected document management.
7. Reliable error handling.
8. Accessible user interfaces.
9. Maintainable code.
10. Scalable integration with backend services.
## 3. High-Level Architecture
```text
┌──────────────────────────────────────────────┐
│              MOBILE APPLICATION             │
│                                              │
│  ┌────────────────────────────────────────┐  │
│  │              PRESENTATION              │  │
│  │                                        │  │
│  │  Home | Admissions | Courses | Profile │  │
│  │  Applications | Documents | Careers     │  │
│  └────────────────────────────────────────┘  │
│                      │                       │
│                      ▼                       │
│  ┌────────────────────────────────────────┐  │
│  │           APPLICATION LAYER             │  │
│  │                                        │  │
│  │  State | Hooks | Navigation | Models   │  │
│  └────────────────────────────────────────┘  │
│                      │                       │
│                      ▼                       │
│  ┌────────────────────────────────────────┐  │
│  │             SERVICE LAYER               │  │
│  │                                        │  │
│  │ Auth | Admissions | Documents | Careers│  │
│  │ Courses | Notifications | Payments     │  │
│  └────────────────────────────────────────┘  │
│                      │                       │
│                      ▼                       │
│  ┌────────────────────────────────────────┐  │
│  │           INFRASTRUCTURE                │  │
│  │                                        │  │
│  │ API Client | Config | Network | Bridge │  │
│  └────────────────────────────────────────┘  │
└──────────────────────┬───────────────────────┘
                       │
                       │ HTTPS / JSON
                       ▼
┌──────────────────────────────────────────────┐
│               MEDORBITS BACKEND              │
│                                              │
│ Authentication | Authorization | API Routes │
│ Controllers | Services | Repositories        │
│                                              │
│ PostgreSQL / MySQL | File Storage | Jobs     │
└──────────────────────────────────────────────┘
                       │
                       ▼
┌──────────────────────────────────────────────┐
│              NATIVE PLATFORMS                 │
│                                              │
│       Android              iOS                │
│       Kotlin               Swift              │
│       Gradle               Xcode              │
└──────────────────────────────────────────────┘
```
The diagram represents the intended logical architecture, not a claim that every component is implemented.
## 4. Technology Stack
| Layer | Technology |
|—|—|
| Mobile runtime | Capacitor 7 |
| Application language | JavaScript / TypeScript |
| Web assets | HTML, CSS, JavaScript |
| Android | Native Android |
| iOS | Native iOS |
| API communication | Fetch / centralized API client |
| Backend | MedOrbits API |
| API format | JSON |
| Authentication | Backend-issued tokens |
| Secure credentials | Native secure storage |
| Testing | Node.js test runner |
| Static analysis | ESLint |
| Type checking | TypeScript |
The actual frontend framework and build system must be selected and configured separately if the application moves beyond the current static web entry point.
## 5. Project Structure
Recommended architecture:
```text
mobile/
│
├── android/
├── ios/
│
├── architecture/
│   └── README.md
│
├── api-contracts/
│   └── admissions.md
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
│   ├── api/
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
This is the target structure. Create modules as implementation requires; empty folders do not represent completed functionality.
## 6. Architectural Layers
### 6.1 Presentation Layer
Responsible for displaying application screens and collecting user input.
Recommended modules:
- Home.
- Login and registration.
- Student dashboard.
- Course discovery.
- College discovery.
- University discovery.
- Admission guidance.
- Application forms.
- Document management.
- Counselling assistance.
- Career guidance.
- Internship listings.
- Recruitment services.
- Notifications.
- Profile and settings.
Presentation components must not directly access databases or implement authorization rules.
### 6.2 Application Layer
Coordinates user workflows and application state.
Responsibilities:
- Navigation.
- Form state.
- Input validation.
- Loading states.
- Error states.
- Session-aware UI.
- Application workflow coordination.
- Response mapping.
### 6.3 Service Layer
Encapsulates domain-specific operations.
Recommended services:
| Service | Responsibility |
|—|—|
| Auth | Login, logout and session workflows |
| Admissions | Admission enquiries and applications |
| Courses | Course discovery |
| Colleges | College discovery |
| Universities | University discovery |
| Eligibility | Preliminary eligibility requests |
| Documents | Document upload and retrieval |
| Counselling | Counselling information and assistance |
| Careers | Career guidance |
| Internships | Internship discovery |
| Recruitment | Recruitment workflows |
| Notifications | In-app notification operations |
| Payments | Payment integration when implemented |
| Support | Student assistance requests |
Services should call the centralized API client rather than implementing separate networking mechanisms.
### 6.4 Infrastructure Layer
Contains reusable technical functionality.
Existing source modules include:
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
- API requests.
- Environment configuration.
- Network detection.
- Platform identification.
- Native bridge operations.
- External URL validation.
- Common error handling.
These modules must be reconciled with the actual application imports and tests before release.
## 7. API Architecture
Production API base URL:
```text
https://medorbits.in/api
```
The centralized API client is:
```text
src/api-client.js
```
Recommended request flow:
```text
UI Component
     │
     ▼
Application Workflow
     │
     ▼
Domain Service
     │
     ▼
API Client
     │
     ▼
HTTPS Request
     │
     ▼
Backend Route
     │
     ▼
Controller
     │
     ▼
Service
     │
     ▼
Repository
     │
     ▼
Database / Storage
```
### API rules
- Use HTTPS in production.
- Normalize backend responses.
- Apply request timeouts.
- Handle authentication failures.
- Validate user input.
- Respect backend authorization.
- Handle pagination.
- Avoid exposing internal errors.
- Do not assume undocumented endpoints exist.
The admissions API proposal is documented in:
```text
api-contracts/admissions.md
```
All proposed routes must be reconciled with actual backend route definitions.
## 8. Authentication Architecture
Authentication must be managed through the backend.
Recommended lifecycle:
```text
Application Launch
       │
       ▼
Check Secure Session
       │
       ├── Valid Session
       │       │
       │       ▼
       │   Load Dashboard
       │
       └── No Valid Session
               │
               ▼
           Login Screen
               │
               ▼
         Backend Authentication
               │
               ▼
         Store Credentials Securely
```
Security requirements:
- Never hardcode credentials.
- Never store tokens in plain local storage.
- Use platform-secure storage.
- Verify token expiration.
- Support logout and session revocation.
- Enforce authorization on the backend.
- Clear sensitive local state on logout.
Secure native storage integration remains a separate implementation requirement.
## 9. Admissions Architecture
The admissions module should support:
```text
Admissions
│
├── Programme Discovery
├── Programme Details
├── Eligibility Assessment
├── Admission Enquiries
├── Application Creation
├── Application Updates
├── Application Submission
├── Application Tracking
├── Document Requirements
├── Document Upload
├── Counselling Information
└── Counselling Assistance
```
The backend must make final eligibility and application decisions.
The mobile client must not independently:
- Approve eligibility.
- Verify documents.
- Change application status.
- Confirm admission.
- Override counselling rules.
## 10. Document Management Architecture
Document workflows should use protected backend storage.
Recommended flow:
```text
Student Selects File
        │
        ▼
Client-Side Validation
        │
        ▼
Authenticated Upload
        │
        ▼
Backend Validation
        │
        ▼
Malware Scanning
        │
        ▼
Protected Storage
        │
        ▼
Document Metadata
        │
        ▼
Verification Workflow
```
Requirements:
- Validate file size.
- Validate file content.
- Restrict allowed formats.
- Verify application ownership.
- Scan uploads.
- Use private storage.
- Use authorized downloads.
- Audit sensitive document operations.
Never expose private storage paths or unrestricted document URLs.
## 11. State Management
Application state should be divided into logical categories.
| State category | Examples |
|—|—|
| Authentication | Current session |
| User | Student profile |
| Admissions | Enquiries and applications |
| Courses | Course listings |
| Documents | Upload and verification status |
| Notifications | Unread notifications |
| Network | Online/offline status |
| UI | Loading, errors and navigation |
Recommended principles:
- Keep state changes predictable.
- Avoid duplicating server state.
- Separate temporary form state from persisted data.
- Clear user-specific state after logout.
- Handle stale data.
- Prevent race conditions.
- Avoid storing sensitive data unnecessarily.
A dedicated state management library is not assumed to be installed.
## 12. Navigation Architecture
Recommended primary navigation:
```text
Home
├── Courses
├── Colleges
├── Universities
├── Admissions
├── Applications
├── Documents
├── Counselling
├── Careers
├── Internships
├── Recruitment
├── Notifications
└── Profile
```
Navigation requirements:
- Support Android back navigation.
- Support iOS navigation conventions.
- Handle deep links securely.
- Validate external URLs.
- Preserve appropriate form state.
- Protect authenticated routes.
- Avoid exposing private records through URL parameters.
## 13. Native Platform Architecture
### Android
Platform directory:
```text
android/
```
Responsibilities:
- Native application lifecycle.
- Android permissions.
- Native navigation behavior.
- Status bar integration.
- Secure storage.
- Push notifications when implemented.
- File selection and document access.
- Build signing and distribution.
### iOS
Platform directory:
```text
ios/
```
Responsibilities:
- App lifecycle.
- iOS permissions.
- Keychain integration.
- Native navigation.
- Status bar appearance.
- Push notifications when implemented.
- File access.
- Signing and distribution.
Capacitor provides the bridge between web application code and native platform capabilities.
Do not assume a plugin is installed merely because a feature is described in architecture documentation.
## 14. Network Architecture
The network layer should provide:
- Connectivity detection.
- Request timeout handling.
- Consistent API errors.
- Safe retry policies.
- Request cancellation.
- Upload progress where supported.
- Offline state awareness.
Current connectivity support is represented by:
```text
src/network.js
```
Network availability does not guarantee backend availability.
An offline indicator must not be treated as proof that an API request can succeed.
## 15. Offline Architecture
Offline functionality should be introduced only after a defined synchronization strategy is implemented.
Potential offline capabilities:
- Public course information caching.
- Public college information caching.
- Temporary form drafts.
- Non-sensitive content access.
Sensitive data should not be cached unless encryption, access control, expiration and deletion policies are implemented.
Application submissions and document uploads must not be queued without reliable synchronization and idempotency controls.
**Current design decision:** Offline mode remains disabled.
## 16. Security Architecture
Security must be enforced across the complete request lifecycle.
### Mobile security
- Secure credential storage.
- HTTPS-only production communication.
- Input validation.
- Safe external navigation.
- Sensitive-data redaction.
- Minimal local storage.
- Protected document access.
- Secure session handling.
### Backend security
- Authentication.
- Authorization.
- Resource ownership checks.
- Input validation.
- Rate limiting.
- Audit logging.
- Secure file storage.
- Malware scanning.
- Data retention and deletion.
The mobile application is not a trusted authorization boundary.
## 17. Privacy Architecture
MedOrbits may process personal and academic information.
Privacy requirements include:
- Collect only necessary information.
- Explain data collection.
- Obtain appropriate consent.
- Protect student documents.
- Restrict staff access.
- Define retention periods.
- Support applicable deletion rights.
- Avoid unnecessary analytics.
- Redact personal information from logs.
Privacy and legal compliance must be independently reviewed before production release.
## 18. Error Handling
The application should normalize errors into consistent categories.
Recommended categories:
```text
NETWORK_ERROR
REQUEST_TIMEOUT
REQUEST_ABORTED
AUTHENTICATION_REQUIRED
ACCESS_DENIED
VALIDATION_ERROR
RESOURCE_NOT_FOUND
RESOURCE_CONFLICT
UPLOAD_FAILED
SERVER_ERROR
UNKNOWN_ERROR
```
The user interface should show actionable messages without exposing:
- Database queries.
- Stack traces.
- Internal server paths.
- Access tokens.
- Private student information.
## 19. Testing Architecture
### Unit tests
Test:
- Utility functions.
- Configuration validation.
- API response handling.
- Platform detection.
- Navigation validation.
- Form validators.
### Integration tests
Test:
- Authentication workflows.
- Admission enquiries.
- Application creation.
- Application submission.
- Document uploads.
- Notification retrieval.
- Backend authorization.
### Native tests
Test:
- Android lifecycle.
- iOS lifecycle.
- File access.
- Secure storage.
- Push notification integration.
- Deep links.
- Device compatibility.
### Commands
Run from `/mobile`:
```bash
npm run lint:check
npm run typecheck
npm test
npm run check
```
These commands depend on the relevant source modules, test files and dependencies being aligned.
## 20. Build and Release Architecture
Recommended release flow:
```text
Source Changes
      │
      ▼
Dependency Installation
      │
      ▼
Static Analysis
      │
      ▼
Type Checking
      │
      ▼
Automated Tests
      │
      ▼
Web Asset Preparation
      │
      ▼
Capacitor Synchronization
      │
      ├── Android Build
      │
      └── iOS Build
             │
             ▼
       Device Testing
             │
             ▼
       Release Approval
             │
             ▼
       Store Distribution
```
### Capacitor commands
```bash
npx cap sync
npx cap sync android
npx cap sync ios
npx cap doctor
```
Native builds must be performed using the appropriate Android and Apple development environments.
## 21. Performance Guidelines
- Minimize unnecessary API calls.
- Paginate large lists.
- Optimize images.
- Lazy-load nonessential content.
- Avoid large JavaScript bundles.
- Cache public content appropriately.
- Cancel obsolete requests.
- Avoid blocking the UI thread.
- Monitor startup time.
- Monitor memory consumption.
- Optimize document uploads.
## 22. Accessibility Guidelines
The mobile application should support:
- Screen readers.
- Accessible labels.
- Keyboard navigation where applicable.
- Sufficient contrast.
- Scalable text.
- Clear focus indicators.
- Accessible form errors.
- Touch-friendly controls.
- Reduced motion preferences.
Accessibility should be tested on both Android and iOS.
## 23. Architectural Decision Records
Significant architectural decisions should be recorded.
Recommended location:
```text
architecture/decisions/
```
Suggested records:
```text
0001-capacitor-hybrid-architecture.md
0002-centralized-api-client.md
0003-backend-authoritative-authorization.md
0004-secure-document-storage.md
0005-mobile-configuration-strategy.md
0006-offline-mode-disabled-initially.md
```
Each decision record should contain:
- Context.
- Decision.
- Alternatives.
- Consequences.
- Security implications.
- Implementation status.
## 24. Architecture Status
| Component | Status |
|—|—|
| Capacitor project structure | Defined |
| Application configuration | Example defined |
| API client | Source module defined |
| Platform detection | Source module defined |
| Network helper | Source module defined |
| External navigation | Source module defined |
| Mobile bridge | Source module defined |
| Admissions API contract | Proposed |
| Authentication integration | Requires verification |
| Domain service modules | Requires implementation |
| State management | Requires implementation |
| Secure storage | Requires native integration |
| Document workflows | Requires backend integration |
| Push notifications | Pending |
| Payments | Pending |
| Offline synchronization | Disabled |
| Automated release pipeline | Requires verification |
## 25. Architecture Governance
All new mobile modules should follow these principles:
1. Keep responsibilities clearly separated.
2. Reuse centralized infrastructure.
3. Keep business rules on the backend.
4. Validate all external data.
5. Protect personal and academic information.
6. Avoid unnecessary dependencies.
7. Maintain Android and iOS compatibility.
8. Document architectural changes.
9. Add tests for important workflows.
10. Verify implementation before marking a capability complete.
—
**Document Owner:** MedOrbits Global Engineering
**Document:** Mobile Architecture
**Version:** 3.2.2
**Runtime:** Capacitor 7
**Platforms:** Android and iOS
**Status:** Architecture specification