# MedOrbits Global — Data Flow Architecture

**File:** `docs/architecture/data-flow.md`  
**Project:** MedOrbits Global  
**Document type:** Technical Architecture  
**Status:** Initial architecture reference — implementation verification required  
**Audience:** Developers, architects, technical reviewers, and maintainers

—

## 1. Purpose

This document describes the intended data flow across the MedOrbits Global platform.

It establishes a common architectural reference for how information moves between:

- Web frontend applications.
- API endpoints and route handlers.
- Authentication and authorization middleware.
- Controllers and application services.
- Repositories and persistence layers.
- Databases and file storage.
- External service providers.
- Background jobs and asynchronous workers.

The objective is to maintain consistent data handling, clear separation of responsibilities, secure processing, and traceable application workflows.

**Architecture principle:** All client-originated data must pass through server-side validation and authorization before being used in application operations or persisted.

This document describes the intended architecture. Actual implementation details must be verified against the current repository and deployment configuration.

## 2. Scope

The documented data flows cover the following MedOrbits functional areas:

| Domain | Data handled |
|—|—|
| Admissions | Applications, course preferences, admission enquiries |
| Education | Courses, colleges, universities, entrance examinations |
| Student services | Student profiles, counselling requests, documents |
| Career services | Internships, jobs, recruitment and career guidance |
| Accounts | User identity, sessions, permissions and preferences |
| Payments | Payment requests, provider references, transaction status |
| Subscriptions | Plans, renewals, entitlements and billing records |
| Notifications | Email, SMS and in-app notification events |
| Administration | Verification, approvals, reports and operational records |
| Analytics | Aggregated usage, application and service metrics |

Not every domain is necessarily implemented or connected to a production database.

## 3. High-Level Architecture

The platform follows a layered application architecture.

```mermaid
flowchart TB
    U[“Users”]
    FE[“Web Frontend”]
    API[“API Gateway / HTTP Entry”]
    AUTH[“Authentication and Authorization”]
    ROUTES[“Routes and Middleware”]
    CTRL[“Controllers”]
    SVC[“Application Services”]
    VAL[“Validation and Business Rules”]
    REPO[“Repositories”]
    DB[(“Application Database”)]
    FILES[(“Private File Storage”)]
    JOBS[“Background Jobs and Workers”]
    EXT[“External Providers”]
    LOG[“Audit and Application Logs”]

    U —> FE
    FE —> API
    API —> AUTH
    AUTH —> ROUTES
    ROUTES —> CTRL
    CTRL —> SVC
    SVC —> VAL
    VAL —> REPO
    REPO —> DB
    SVC —> FILES
    SVC —> JOBS
    JOBS —> EXT
    SVC —> EXT
    CTRL —> LOG
    SVC —> LOG
    JOBS —> LOG
```

### 3.1 Architectural responsibilities

| Layer | Responsibility |
|—|—|
| Frontend | User interaction, presentation and client-side validation |
| API entry | HTTP request handling, routing and request limits |
| Authentication | Identity verification and session/token validation |
| Authorization | Role, permission and resource ownership checks |
| Routes | Map HTTP methods and paths to controllers |
| Controllers | Coordinate request handling and response generation |
| Services | Execute business workflows and application rules |
| Validators | Validate input structures and domain constraints |
| Repositories | Encapsulate database queries and persistence |
| Database | Persist structured application data |
| File storage | Store private documents and uploaded assets |
| Workers | Execute asynchronous and scheduled operations |
| External providers | Provide payment, messaging and other integrations |
| Logs and audit | Support operational diagnostics and traceability |

## 4. Request Lifecycle

The standard request lifecycle is:

1. A user performs an action in the frontend.
2. The frontend constructs an HTTP request.
3. The API entry point receives the request.
4. Request metadata and applicable security controls are applied.
5. Authentication identifies the requesting principal, where required.
6. Authorization checks access to the requested operation and resource.
7. The router selects the appropriate handler.
8. The controller validates request handling requirements.
9. The application service executes the business workflow.
10. Repositories read or update persistent data when necessary.
11. The service returns a result to the controller.
12. The controller generates the documented HTTP response.
13. The frontend updates its interface.

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant UI as Frontend
    participant API as API Layer
    participant Auth as Security Middleware
    participant Controller
    participant Service
    participant Repository
    participant DB as Database

    User->>UI: Submit application request
    UI->>API: HTTP request
    API->>Auth: Validate identity and access
    Auth—>>API: Authorized principal
    API->>Controller: Dispatch request
    Controller->>Service: Execute application workflow
    Service->>Service: Validate business rules
    Service->>Repository: Persist application
    Repository->>DB: Database operation
    DB—>>Repository: Persistence result
    Repository—>>Service: Application record
    Service—>>Controller: Workflow result
    Controller—>>UI: HTTP response
    UI—>>User: Display result
```

The sequence is illustrative. Actual route and middleware ordering must be confirmed in the application bootstrap and route definitions.

## 5. Frontend Data Flow

The frontend is responsible for presenting information and collecting user input.

Typical frontend responsibilities include:

- Rendering education and course information.
- Displaying colleges, universities and admission guidance.
- Collecting application and enquiry details.
- Displaying student dashboards.
- Presenting application and payment status.
- Managing user-facing filters and search.
- Showing validation errors and operation results.

### 5.1 Frontend validation

Client-side validation improves usability but must never be treated as a security boundary.

The backend must independently validate:

- Required fields.
- Data types and formats.
- Maximum lengths.
- Allowed values.
- User permissions.
- Resource ownership.
- Business constraints.

### 5.2 Frontend API communication

Frontend applications should:

- Use centralized API configuration.
- Use HTTPS in production.
- Avoid embedding secret API credentials.
- Handle network failures and non-success HTTP responses.
- Avoid storing sensitive authentication data in insecure browser storage.
- Apply CSRF protection when cookie-based authentication is used.
- Avoid logging private applicant information.
- Use request identifiers where supported.

## 6. API and Backend Data Flow

The backend is the trusted execution environment for business operations.

The recommended separation of responsibilities is:

```text
HTTP Request
    |
    v
Route
    |
    v
Middleware
    |
    v
Controller
    |
    v
Validator
    |
    v
Application Service
    |
    v
Repository
    |
    v
Database
```

### 6.1 Routes

Routes define:

- URL paths.
- HTTP methods.
- Middleware assignments.
- Controller handler mappings.

Routes should not contain substantial business logic.

### 6.2 Middleware

Middleware handles cross-cutting concerns such as:

- Authentication.
- Authorization.
- Request identifiers.
- Rate limiting.
- CORS.
- Request size restrictions.
- Security headers.
- CSRF validation where applicable.
- Request logging.

### 6.3 Controllers

Controllers should:

- Read the validated request context.
- Call the appropriate application service.
- Translate service outcomes into HTTP responses.
- Use consistent error handling.
- Avoid direct database access where repository abstractions exist.

### 6.4 Application services

Services implement business workflows.

Examples include:

- Creating an admission application.
- Updating an application status.
- Verifying a submitted document.
- Processing a subscription renewal.
- Recording a payment result.
- Publishing a notification request.
- Matching students with internship opportunities.

Services should enforce domain rules independently of frontend behavior.

### 6.5 Repositories

Repositories encapsulate persistence operations.

They should:

- Use parameterized database queries.
- Restrict returned fields where appropriate.
- Enforce transactional consistency.
- Avoid exposing database implementation details to controllers.
- Support predictable pagination and filtering.
- Avoid unauthorized mass assignment.

## 7. Data Persistence Flow

Structured application data should be stored in the configured application database.

The database provider, schema, connection configuration and transaction strategy must be confirmed against the deployed implementation.

### 7.1 Example data domains

| Domain | Example records |
|—|—|
| Users | Accounts, profiles and preferences |
| Admissions | Applications and admission enquiries |
| Education | Courses, institutions and academic reference data |
| Documents | Document metadata and verification records |
| Payments | Payment attempts and transaction references |
| Subscriptions | Plans, subscription status and renewals |
| Careers | Jobs, internships and applications |
| Notifications | Delivery requests and notification status |
| Administration | Approvals, moderation and audit events |

These are conceptual domains, not confirmation that corresponding database tables already exist.

### 7.2 Database write flow

```mermaid
flowchart TD
    A[“Incoming Request”] —> B[“Authenticate and Authorize”]
    B —> C[“Validate Input”]
    C —> D{“Business Rules Pass?”}
    D — No —> E[“Return Validation or Business Error”]
    D — Yes —> F[“Begin Transaction”]
    F —> G[“Repository Operations”]
    G —> H{“Database Operation Successful?”}
    H — No —> I[“Rollback Transaction”]
    I —> J[“Return Safe Error”]
    H — Yes —> K[“Commit Transaction”]
    K —> L[“Return Result”]
```

Use database transactions when multiple operations must succeed or fail together.

Examples include:

- Creating an application and its initial status record.
- Recording a verified payment and updating subscription entitlements.
- Creating related records that must remain consistent.
- Processing state transitions that require multiple database changes.

Do not perform irreversible external actions inside a database transaction unless the integration has been specifically designed to support that behavior.

## 8. Document and File Data Flow

MedOrbits may process student documents, academic certificates, identity records and other private files.

File handling must use a separate secure storage workflow.

```mermaid
flowchart TD
    A[“Applicant Selects File”] —> B[“Frontend Upload”]
    B —> C[“Authenticated Upload Endpoint”]
    C —> D[“Validate File Size and Type”]
    D —> E[“Inspect File Content”]
    E —> F[“Malware Scanning”]
    F —> G{“File Accepted?”}
    G — No —> H[“Reject Upload”]
    G — Yes —> I[“Store in Private Storage”]
    I —> J[“Save File Metadata”]
    J —> K[“Associate with Authorized Resource”]
    K —> L[“Return Upload Status”]
```

### 8.1 File storage rules

- Keep private applicant documents outside public web directories.
- Generate server-controlled storage identifiers.
- Do not trust original filenames as storage paths.
- Validate file extensions, MIME types and file signatures.
- Enforce upload size limits.
- Scan uploaded content where supported.
- Store file metadata separately from file contents.
- Apply access controls to every download.
- Use expiring download links where appropriate.
- Record document verification events.
- Avoid exposing storage paths or internal object identifiers.

### 8.2 Document metadata

A document metadata record may contain:

- Document identifier.
- Owner or associated account identifier.
- Related application identifier.
- Document category.
- Storage reference.
- MIME type.
- File size.
- Upload timestamp.
- Verification status.
- Verification timestamp.
- Retention classification.

The actual fields must match the implemented document model.

## 9. Authentication and Authorization Flow

Authentication establishes the identity of a requesting user.

Authorization determines whether that user may perform a specific action on a specific resource.

```mermaid
flowchart TD
    A[“Incoming Request”] —> B{“Authentication Required?”}
    B — No —> C[“Continue as Public Request”]
    B — Yes —> D[“Validate Session or Token”]
    D —> E{“Identity Valid?”}
    E — No —> F[“401 Unauthorized”]
    E — Yes —> G[“Load Principal and Permissions”]
    G —> H{“Operation Authorized?”}
    H — No —> I[“403 Forbidden”]
    H — Yes —> J[“Check Resource Ownership”]
    J —> K{“Resource Access Allowed?”}
    K — No —> L[“Deny Resource Access”]
    K — Yes —> M[“Continue to Controller”]
```

### 9.1 Security principles

- Enforce authorization on the server.
- Check ownership for user-specific resources.
- Do not trust user-submitted role or account identifiers.
- Apply least-privilege permissions.
- Prevent horizontal and vertical privilege escalation.
- Invalidate sessions according to the implemented logout and expiration policy.
- Protect cookie-authenticated state-changing requests against CSRF.
- Avoid revealing whether private resources belong to another user.

A valid login does not automatically grant permission to access every application, document, payment or administrative record.

## 10. Payment and Subscription Data Flow

Payment processing must use a trusted payment provider integration.

The browser must never determine the final payable amount or independently confirm a successful transaction.

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant UI as Frontend
    participant API as Backend
    participant DB as Database
    participant PG as Payment Provider
    participant WH as Webhook Handler

    User->>UI: Select subscription plan
    UI->>API: Request payment initiation
    API->>DB: Load plan and calculate amount
    DB—>>API: Plan information
    API->>PG: Create payment request
    PG—>>API: Provider payment reference
    API->>DB: Store pending payment
    API—>>UI: Payment initiation result
    UI->>PG: Complete provider checkout
    PG—>>WH: Payment event
    WH->>WH: Verify provider signature
    WH->>DB: Record verified payment event
    WH->>DB: Update transaction and entitlement
    WH—>>PG: Acknowledge event
    UI->>API: Request payment status
    API->>DB: Read verified transaction status
    DB—>>API: Current payment status
    API—>>UI: Return authoritative status
```

### 10.1 Payment security requirements

- Calculate amounts server-side.
- Verify provider signatures using the required raw request body.
- Validate provider event identifiers.
- Implement idempotent webhook processing.
- Prevent duplicate payment processing.
- Maintain transaction references.
- Use database transactions for related financial state changes.
- Do not trust browser redirect parameters as proof of payment.
- Keep provider secrets in secure environment configuration.
- Record payment state transitions.
- Reconcile provider transactions where supported.

### 10.2 Subscription entitlements

Subscription access must be derived from trusted server-side records.

A client-side subscription indicator must not independently grant access to protected services.

The backend should verify:

- Subscription ownership.
- Plan status.
- Start and expiration dates.
- Payment status.
- Renewal status.
- Applicable service permissions.

## 11. External Integrations

External integrations may support:

- Payment processing.
- Email delivery.
- SMS and messaging.
- Identity verification.
- Document processing.
- Analytics.
- Maps and location services.
- Recruitment and job distribution.

Each integration must have a defined service boundary.

### 11.1 Integration flow

1. The application service determines that an external operation is required.
2. The integration adapter prepares the provider request.
3. Credentials are loaded from secure configuration.
4. The request is sent with appropriate timeouts.
5. The response is validated.
6. The result is normalized into an internal application format.
7. The service records the result or schedules a retry.
8. Sensitive provider information is excluded from ordinary logs.

### 11.2 Integration resilience

Where appropriate, implement:

- Connection and response timeouts.
- Bounded retries.
- Exponential backoff.
- Idempotency.
- Circuit breakers.
- Dead-letter handling.
- Provider error normalization.
- Operational monitoring.

Do not retry non-idempotent operations blindly.

## 12. Background Jobs and Asynchronous Processing

Long-running or non-interactive tasks should be considered for background processing.

Potential workloads include:

- Email and SMS delivery.
- Document processing.
- Scheduled reminders.
- Subscription renewal checks.
- Application status notifications.
- Data synchronization.
- Report generation.
- Analytics aggregation.

```mermaid
flowchart TD
    A[“Application Service”] —> B[“Create Job or Event”]
    B —> C[“Queue or Job Store”]
    C —> D[“Background Worker”]
    D —> E[“Validate Job”]
    E —> F[“Execute Operation”]
    F —> G{“Successful?”}
    G — Yes —> H[“Record Completion”]
    G — No —> I[“Apply Retry Policy”]
    I —> J{“Retry Available?”}
    J — Yes —> C
    J — No —> K[“Dead-Letter or Failure Record”]
```

Background processing infrastructure must be selected and configured according to the actual deployment.

Do not assume a queue provider or worker framework is present merely because the architecture includes asynchronous processing.

## 13. Notifications and Event Flow

Notifications should be triggered by verified application events.

Examples include:

| Event | Potential notification |
|—|—|
| Application submitted | Application acknowledgement |
| Document uploaded | Upload confirmation |
| Document verified | Verification result |
| Admission status changed | Status notification |
| Payment verified | Payment confirmation |
| Subscription expiring | Renewal reminder |
| Internship application updated | Application status update |
| Support request received | Support acknowledgement |

### 13.1 Notification safeguards

- Generate notifications from trusted backend events.
- Avoid exposing private data in message previews.
- Respect user communication preferences.
- Apply delivery rate limits.
- Track delivery status where supported.
- Avoid duplicate notifications.
- Do not include authentication credentials or sensitive documents in notification content.

## 14. Logging, Auditing and Observability

Logging and auditing serve different purposes.

### 14.1 Application logs

Application logs support operational monitoring and troubleshooting.

They may include:

- Timestamp.
- Severity.
- Request identifier.
- Service or module.
- Operation name.
- Safe error code.
- Processing duration.
- Provider response category.

### 14.2 Audit records

Audit records capture security-sensitive or business-critical events.

Examples include:

- Account permission changes.
- Application status changes.
- Document verification decisions.
- Payment state transitions.
- Administrative approvals.
- Sensitive document access.
- Subscription entitlement changes.

### 14.3 Logging safeguards

Never log:

- Passwords.
- Authentication tokens.
- Session cookies.
- API secrets.
- Full payment credentials.
- Unnecessary government identification numbers.
- Private document contents.
- Complete sensitive request bodies.

Use request correlation identifiers to connect related operations without exposing private data.

Audit records should be protected against unauthorized modification and access.

## 15. Error Handling and Response Flow

Errors should be translated into predictable API responses.

The implementation should distinguish:

| HTTP status | Meaning |
|—|—|
| 400 | Invalid request |
| 401 | Authentication required or invalid |
| 403 | Access denied |
| 404 | Resource not found |
| 409 | State or resource conflict |
| 413 | Request payload too large |
| 415 | Unsupported media type |
| 422 | Semantically invalid input, if adopted |
| 429 | Rate limit exceeded |
| 500 | Unexpected internal error |
| 502 | Upstream service failure |
| 503 | Service temporarily unavailable |
| 504 | Upstream timeout |

Use only status codes and response formats actually supported by the API implementation.

Error responses should:

- Be predictable.
- Use stable error codes where implemented.
- Avoid internal stack traces.
- Avoid database and infrastructure details.
- Include request identifiers where supported.
- Provide actionable but safe client-facing messages.

## 16. Data Integrity and Consistency

The application must preserve consistency across related records.

Recommended controls include:

- Database transactions.
- Foreign-key constraints where supported.
- Unique constraints.
- Idempotency keys for applicable operations.
- Optimistic or pessimistic concurrency controls where appropriate.
- Explicit application status transitions.
- Validation of state changes.
- Reconciliation for external financial operations.

For workflows involving both database changes and external services, consider an outbox or equivalent reliable event-delivery pattern.

Do not assume that a successful external request and a successful database transaction are automatically atomic.

## 17. Data Retention and Privacy

Data collection and retention should follow applicable legal, contractual and operational requirements.

The platform should define retention rules for:

- Applicant profiles.
- Admission applications.
- Academic records.
- Identity documents.
- Payment records.
- Subscription records.
- Support requests.
- Notification history.
- Audit logs.

Apply:

- Data minimization.
- Purpose limitation.
- Appropriate access restrictions.
- Secure storage.
- Controlled deletion.
- Retention schedules.
- Documented backup and recovery procedures.

Retention periods must be established by policy and applicable legal requirements rather than assumed by the application.

## 18. Environment and Deployment Boundaries

Separate configuration and data according to environment.

| Environment | Purpose |
|—|—|
| Local | Developer testing |
| Development | Shared integration testing |
| Staging | Pre-production verification |
| Production | Live user operations |

Each environment should have independently managed:

- Database configuration.
- Authentication secrets.
- Provider credentials.
- Storage configuration.
- API base URLs.
- Logging configuration.
- CORS allowlists.
- Rate-limit settings.

Never copy production secrets into source control or ordinary development fixtures.

## 19. Testing and Verification

Data-flow changes should be tested at the appropriate architectural layer.

### 19.1 Unit tests

Verify:

- Validation rules.
- Service business logic.
- Permission decisions.
- Data transformations.
- Error mapping.

### 19.2 Integration tests

Verify:

- Route mounting.
- Middleware execution.
- Controller-service integration.
- Repository behavior.
- Database transactions.
- External provider adapters.

### 19.3 Contract tests

Verify:

- HTTP methods and paths.
- Request schemas.
- Response schemas.
- Status codes.
- Authentication declarations.
- Error response behavior.

### 19.4 Security tests

Verify:

- Authentication bypass resistance.
- Role and ownership enforcement.
- Unauthorized document access prevention.
- Mass-assignment protection.
- Input validation.
- Rate limiting.
- CSRF protection where applicable.
- Payment webhook signature verification.
- Sensitive information exposure.

## 20. Architecture Verification Checklist

- [ ] Frontend API configuration is centralized.
- [ ] All documented routes are registered and mounted.
- [ ] Authentication is enforced where required.
- [ ] Authorization and ownership checks are server-side.
- [ ] Controllers delegate business logic to services where appropriate.
- [ ] Request validation is performed on the backend.
- [ ] Repositories use safe database access patterns.
- [ ] Transactions protect related database operations.
- [ ] Private files are stored outside public web directories.
- [ ] File downloads enforce authorization.
- [ ] Payment events are verified and processed idempotently.
- [ ] External integrations use secure configuration.
- [ ] Background jobs have retry and failure handling.
- [ ] Notifications are generated from trusted events.
- [ ] Logs exclude secrets and unnecessary personal data.
- [ ] Audit events are protected.
- [ ] Error responses are sanitized.
- [ ] Data retention policies are documented.
- [ ] Environment boundaries are maintained.
- [ ] Relevant unit, integration and contract tests pass.

## 21. Related Architecture Documents

This document should remain consistent with the following project references as they are created and verified:

| Document | Responsibility |
|—|—|
| `docs/api/README.md` | API documentation standards |
| `docs/api/openapi.yaml` | HTTP API contract |
| `docs/architecture/system-overview.md` | Overall platform architecture |
| `docs/architecture/database-schema.md` | Database entities and relationships |
| `docs/architecture/security.md` | Security architecture and controls |
| `docs/architecture/deployment.md` | Deployment topology and environments |
| `docs/architecture/integrations.md` | External provider integrations |

The related paths are recommended documentation targets, not confirmation that those files already exist.

## 22. Definition of Done

A data-flow architecture change is complete when:

1. The affected data path is documented.
2. The responsible application layers are identified.
3. Validation and authorization requirements are defined.
4. Persistence and external side effects are accounted for.
5. Failure and retry behavior is documented where applicable.
6. Sensitive data handling is reviewed.
7. Relevant automated tests are updated.
8. The documentation matches the verified implementation or explicitly identifies remaining gaps.

—

**Maintenance principle:** MedOrbits data flows must be secure, traceable, validated, consistent, and aligned with the actual application implementation.
