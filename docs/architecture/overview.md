# MedOrbits Global — System Architecture Overview

**Document:** `docs/architecture/overview.md`  
**Project:** MedOrbits Global  
**Document type:** System Architecture  
**Version:** 1.0.0  
**Status:** Architecture reference — implementation verification required  
**Runtime baseline:** Node.js 20 or later, subject to the actual project configuration

—

## 1. Purpose

This document defines the high-level system architecture of MedOrbits Global.

MedOrbits is designed as an integrated education, admissions, student-services, and career-guidance platform.

The architecture establishes the major application layers, their responsibilities, communication boundaries, security requirements, and operational dependencies.

It provides a common reference for:

- Frontend application development.
- Backend API development.
- Database and persistence design.
- Authentication and authorization.
- Education and admission workflows.
- Student application management.
- Document processing.
- Payment and subscription workflows.
- Career guidance and recruitment services.
- External provider integrations.
- Deployment, testing, and maintenance.

**Architecture principle:** The actual repository implementation and deployed configuration remain the source of truth. Proposed components described here must not be treated as operational until verified.

## 2. System Objectives

The architecture is intended to support the following objectives.

### 2.1 Functional objectives

- Provide structured educational information.
- Present courses, colleges, universities, and institutions.
- Support admission guidance and counselling workflows.
- Collect and manage student enquiries.
- Support student application processes.
- Provide document submission and verification workflows.
- Support subscription and payment operations where implemented.
- Provide job, internship, and career guidance services.
- Support administrative review and resource management.
- Provide communication and notification capabilities.
- Offer reporting and operational insights.

### 2.2 Technical objectives

- Modular application organization.
- Separation of frontend and backend responsibilities.
- Secure API communication.
- Validated and controlled data access.
- Consistent request and response handling.
- Reusable business services.
- Maintainable persistence abstractions.
- Responsive frontend experiences.
- Automated quality checks.
- Observable application behavior.
- Environment-specific deployment configuration.

### 2.3 Security objectives

- Server-side authentication and authorization.
- Resource ownership enforcement.
- Protection of private applicant documents.
- Secure payment processing.
- Input validation and output sanitization.
- Secret management outside source control.
- Auditability of sensitive operations.
- Appropriate retention and access controls.

## 3. System Context

MedOrbits operates as an application platform connecting users with educational information, admission services, student support, and career opportunities.

### 3.1 Primary user groups

| User group | Typical responsibilities |
|—|—|
| Visitors | Browse public educational and service information |
| Students | Explore courses and request admission guidance |
| Applicants | Submit applications and supporting documents |
| Registered users | Manage profiles and access authorized services |
| Counsellors | Handle assigned counselling and guidance workflows |
| Employers | Participate in recruitment and opportunity workflows, where enabled |
| Administrators | Manage platform resources and operational workflows |
| System operators | Maintain deployment, monitoring, and infrastructure |

User roles and permissions must be implemented and verified in the backend. This table describes intended platform audiences.

### 3.2 External systems

Potential external dependencies include:

- Payment providers.
- Email delivery services.
- SMS and messaging providers.
- Identity and verification services.
- Document-processing services.
- Analytics platforms.
- Maps and location services.
- Recruitment and job distribution platforms.

Each external integration requires a defined interface, credential policy, error-handling strategy, and operational owner.

## 4. High-Level Architecture

The platform is organized around layered responsibilities.

```mermaid
flowchart TB
    subgraph USERS[“User Access Layer”]
        VISITOR[“Visitors”]
        STUDENT[“Students and Applicants”]
        STAFF[“Counsellors and Staff”]
        ADMIN[“Administrators”]
    end

    subgraph FRONTEND[“Frontend Layer”]
        WEB[“Public Website”]
        ACCOUNT[“Account and Dashboard”]
        EDUCATION[“Education and Admissions”]
        CAREER[“Career Services”]
        ADMINUI[“Administrative Interface”]
    end

    subgraph BACKEND[“Backend Application Layer”]
        ENTRY[“HTTP API Entry”]
        SECURITY[“Authentication and Authorization”]
        ROUTES[“Routes and Middleware”]
        CONTROLLERS[“Controllers”]
        SERVICES[“Application Services”]
        VALIDATORS[“Validators and Business Rules”]
        REPOSITORIES[“Repositories”]
    end

    subgraph DATA[“Data Layer”]
        DATABASE[(“Application Database”)]
        STORAGE[(“Private File Storage”)]
        CACHE[(“Optional Cache”)]
    end

    subgraph OPERATIONS[“Integration and Operations”]
        PROVIDERS[“External Providers”]
        WORKERS[“Optional Background Workers”]
        AUDIT[“Logs and Audit Records”]
    end

    VISITOR —> WEB
    STUDENT —> ACCOUNT
    STUDENT —> EDUCATION
    STUDENT —> CAREER
    STAFF —> ACCOUNT
    ADMIN —> ADMINUI

    WEB —> ENTRY
    ACCOUNT —> ENTRY
    EDUCATION —> ENTRY
    CAREER —> ENTRY
    ADMINUI —> ENTRY

    ENTRY —> SECURITY
    SECURITY —> ROUTES
    ROUTES —> CONTROLLERS
    CONTROLLERS —> SERVICES
    SERVICES —> VALIDATORS
    VALIDATORS —> REPOSITORIES

    REPOSITORIES —> DATABASE
    SERVICES —> STORAGE
    SERVICES —> CACHE
    SERVICES —> PROVIDERS
    SERVICES —> WORKERS
    WORKERS —> PROVIDERS

    SERVICES —> AUDIT
    CONTROLLERS —> AUDIT
```

The diagram represents the intended logical architecture. Optional components must only be included in production architecture diagrams after implementation is confirmed.

## 5. Architectural Layers

### 5.1 Presentation layer

The presentation layer provides user-facing pages and interactive workflows.

Responsibilities:

- Public website content.
- Education and course discovery.
- College and university information.
- Admission guidance interfaces.
- Applicant forms.
- Account dashboards.
- Career and internship interfaces.
- Administrative user interfaces.
- Accessible navigation and responsive layouts.

Frontend code must not contain privileged business logic or server-side secrets.

### 5.2 API layer

The API layer provides controlled communication between the frontend and backend.

Responsibilities:

- HTTP request routing.
- Request metadata handling.
- Authentication middleware.
- Authorization middleware.
- Request validation.
- Rate limiting.
- Response generation.
- Error normalization.
- Request correlation.

The API contract should be maintained in:

`docs/api/openapi.yaml`

Only verified operations should be represented as implemented API functionality.

### 5.3 Application layer

The application layer implements business workflows.

Responsibilities include:

- Admission enquiry processing.
- Application creation and updates.
- Counselling workflows.
- Document verification.
- Student service management.
- Subscription management.
- Payment processing.
- Career and internship workflows.
- Notification orchestration.
- Administrative operations.

Business rules belong in trusted backend services, not browser-side code.

### 5.4 Persistence layer

The persistence layer manages structured application records.

Responsibilities:

- User and profile records.
- Application records.
- Education reference data.
- Document metadata.
- Payment and subscription records.
- Career and recruitment records.
- Notification records.
- Audit records.

Repositories should isolate persistence logic from HTTP handlers and business workflows.

The actual database engine, schema, migration mechanism, and deployment configuration must be verified.

### 5.5 Integration layer

The integration layer communicates with external systems.

Responsibilities:

- Payment-provider communication.
- Email and SMS delivery.
- Identity verification.
- Document processing.
- Maps and location services.
- Recruitment integrations.
- External education data sources.

Provider-specific behavior should be isolated behind application interfaces rather than embedded throughout controllers.

## 6. Logical Module Architecture

The platform can be organized into the following business domains.

| Domain | Core responsibility |
|—|—|
| Website | Public pages and service discovery |
| Accounts | Identity, profiles, sessions, and access |
| Education | Courses, institutions, and academic information |
| Admissions | Enquiries, applications, and counselling |
| Student services | Documents, support, and student workflows |
| Career | Jobs, internships, recruitment, and career guidance |
| Payments | Transactions and provider communication |
| Subscriptions | Plans, renewals, and entitlements |
| Notifications | Email, SMS, and in-app communication |
| Administration | Resource management and operational review |
| Analytics | Aggregated operational and business reporting |

These domains describe logical responsibilities. They do not require a separate deployment or database for each domain.

## 7. Repository Architecture

The repository is organized according to the responsibilities documented in:

`docs/architecture/folder-structure.md`

The intended separation is:

```text
MedOrbits/
├── pages/
├── account/
├── education/
├── career/
├── admin/
├── legal/
├── assets/
├── public/
├── src/
│   ├── routes/
│   ├── controllers/
│   ├── services/
│   ├── repositories/
│   ├── middleware/
│   ├── validators/
│   ├── models/
│   ├── integrations/
│   ├── jobs/
│   ├── workers/
│   ├── events/
│   ├── config/
│   └── utils/
├── database/
├── storage/
├── scripts/
├── tests/
├── infrastructure/
└── docs/
```

This is a conceptual architecture, not a verified repository inventory.

Keep the actual directory structure aligned with the implemented application rather than introducing unused modules simply to match the diagram.

## 8. Request Processing Architecture

The standard application request flow is:

```mermaid
flowchart TD
    A[“Frontend Request”] —> B[“HTTP API Entry”]
    B —> C[“Request Metadata and Security”]
    C —> D[“Authentication”]
    D —> E{“Authentication Required?”}
    E — Yes —> F[“Validate Identity”]
    E — No —> G[“Route Resolution”]
    F —> H{“Identity Valid?”}
    H — No —> I[“401 Response”]
    H — Yes —> J[“Authorization”]
    J —> K{“Access Allowed?”}
    K — No —> L[“403 Response”]
    K — Yes —> G
    G —> M[“Controller”]
    M —> N[“Request Validation”]
    N —> O{“Valid Input?”}
    O — No —> P[“Validation Response”]
    O — Yes —> Q[“Application Service”]
    Q —> R[“Repository and Integrations”]
    R —> S[“Response Mapping”]
    S —> T[“HTTP Response”]
```

The actual middleware order must be confirmed against the application bootstrap and route definitions.

## 9. Data Architecture

Data is divided into logical categories.

### 9.1 Reference data

Examples:

- Courses.
- Colleges.
- Universities.
- Countries.
- States.
- Entrance examinations.
- Academic pathways.
- Scholarships.
- Admission guidance resources.

Reference data may be maintained through static JSON, database records, or external sources depending on the implementation.

### 9.2 Transactional data

Examples:

- Student enquiries.
- Applications.
- Counselling requests.
- Document submissions.
- Payment transactions.
- Subscription changes.
- Job applications.
- Support requests.

Transactional data must be validated, access-controlled, and persisted through trusted backend operations.

### 9.3 Sensitive data

Examples:

- Authentication information.
- Identity documents.
- Academic certificates.
- Financial records.
- Private application information.
- Administrative review records.

Sensitive information requires stricter access controls, data minimization, secure storage, and appropriate retention policies.

### 9.4 Data-flow documentation

Detailed processing flows are maintained in:

`docs/architecture/data-flow.md`

That document describes request handling, persistence, document processing, payment workflows, integrations, logging, and data integrity.

## 10. Authentication and Authorization Architecture

Authentication verifies user identity.

Authorization determines the actions and resources accessible to that identity.

The intended security model includes:

- Public access for explicitly public resources.
- Authenticated access for account-specific workflows.
- Role-based permissions where implemented.
- Resource ownership checks.
- Administrative permission boundaries.
- Server-side enforcement of sensitive operations.

```mermaid
flowchart TD
    A[“Incoming Request”] —> B{“Public Endpoint?”}
    B — Yes —> C[“Apply Public Endpoint Controls”]
    B — No —> D[“Authenticate User”]
    D —> E{“Valid Identity?”}
    E — No —> F[“401 Unauthorized”]
    E — Yes —> G[“Evaluate Permissions”]
    G —> H{“Permission Granted?”}
    H — No —> I[“403 Forbidden”]
    H — Yes —> J[“Verify Resource Ownership”]
    J —> K{“Ownership or Access Valid?”}
    K — No —> L[“Deny Access”]
    K — Yes —> M[“Execute Operation”]
    C —> M
```

Never rely on frontend visibility or user-submitted role identifiers to enforce access.

## 11. Document Management Architecture

The platform may handle:

- Academic marksheets.
- Certificates.
- Identity documents.
- Admission documents.
- Application attachments.
- Verification records.
- Other authorized student files.

Private documents should be stored separately from public frontend assets.

Required controls include:

- Server-side upload validation.
- File size restrictions.
- Content-type and file-signature verification.
- Malware scanning where supported.
- Private storage.
- Access checks on downloads.
- Controlled document retention.
- Verification audit records.

The document storage provider and processing pipeline must be confirmed before being documented as deployed functionality.

## 12. Payment and Subscription Architecture

Payment and subscription workflows must be controlled by the backend.

The intended workflow is:

1. The user selects a service or subscription plan.
2. The backend loads the authoritative plan information.
3. The backend calculates the payable amount.
4. The backend initiates a provider payment request.
5. The payment provider processes the transaction.
6. The backend verifies the provider response or webhook.
7. The backend records the transaction outcome.
8. Subscription entitlements are updated according to verified payment state.
9. The frontend retrieves the authoritative transaction status.

Security requirements:

- Verify payment-provider signatures.
- Process webhook events idempotently.
- Prevent duplicate financial operations.
- Never trust browser redirects as proof of payment.
- Calculate amounts on the server.
- Keep provider credentials outside source control.
- Record financial state transitions.

A payment integration must not be described as operational until its provider configuration and backend verification logic are confirmed.

## 13. External Integration Architecture

External integrations should be isolated behind dedicated adapters or service interfaces.

Potential integration categories include:

| Integration | Intended use |
|—|—|
| Payment gateway | Transaction processing |
| Email provider | Transactional email |
| SMS provider | OTP and notifications |
| Maps provider | Location and navigation services |
| Identity provider | Verification workflows |
| Document service | File inspection or processing |
| Analytics provider | Aggregated metrics |
| Recruitment provider | Job and employer workflows |

Each integration should define:

- Configuration and credentials.
- Request and response formats.
- Timeouts.
- Error handling.
- Retry policies.
- Rate limits.
- Logging requirements.
- Data-sharing boundaries.

Do not expose provider credentials to frontend code.

## 14. Background Processing

Asynchronous processing may be used for operations that should not block ordinary HTTP requests.

Potential workloads:

- Notification delivery.
- Document processing.
- Scheduled reminders.
- Subscription renewal checks.
- Report generation.
- Data synchronization.
- Analytics aggregation.

Where implemented, background jobs should provide:

- Validated job payloads.
- Controlled retry policies.
- Idempotent processing where necessary.
- Failure tracking.
- Dead-letter handling where supported.
- Operational monitoring.

The queue and worker technology must match the actual project configuration.

## 15. Deployment Architecture

The deployment architecture should separate public application access from private application resources.

Conceptually:

```mermaid
flowchart TD
    USER[“User Browser”] —> HTTPS[“HTTPS Entry”]
    HTTPS —> WEB[“Frontend Hosting”]
    HTTPS —> API[“Backend Application”]
    API —> DB[(“Database”)]
    API —> FILES[(“Private File Storage”)]
    API —> EXT[“External Providers”]
    API —> OBS[“Monitoring and Logging”]
```

### 15.1 Environments

| Environment | Purpose |
|—|—|
| Local | Developer workstation |
| Development | Shared development and integration |
| Staging | Pre-production validation |
| Production | Live application |

Each environment should have independently managed:

- API URLs.
- Database connections.
- Storage configuration.
- Authentication secrets.
- Provider credentials.
- CORS allowlists.
- Logging settings.
- Rate-limit settings.

### 15.2 Deployment safeguards

- Keep secrets in protected environment configuration.
- Use HTTPS in production.
- Validate configuration during startup.
- Apply database migrations through a controlled process.
- Protect private storage and backups.
- Monitor application health.
- Define backup and recovery procedures.
- Keep production access restricted.
- Avoid exposing internal source and configuration files.

The actual hosting provider, deployment topology, and runtime configuration must be verified against the repository and production environment.

## 16. Security Architecture

Security controls apply across all architectural layers.

### 16.1 Application security

- Validate all untrusted input.
- Use parameterized database queries.
- Sanitize error responses.
- Prevent unauthorized mass assignment.
- Enforce resource ownership.
- Apply appropriate rate limits.
- Protect sensitive state-changing operations.
- Keep business logic on the server.

### 16.2 Data security

- Minimize personal information collection.
- Restrict sensitive record access.
- Protect private documents.
- Apply appropriate encryption in transit and at rest.
- Define data retention and deletion procedures.
- Avoid unnecessary sensitive information in logs.

### 16.3 Operational security

- Store credentials outside source control.
- Rotate exposed credentials.
- Restrict production access.
- Review dependency vulnerabilities.
- Monitor suspicious activity.
- Protect backups and operational logs.
- Review security-sensitive changes before deployment.

## 17. Reliability and Performance

The architecture should support predictable performance and failure handling.

Recommended practices:

- Use pagination for large datasets.
- Apply database indexes based on query patterns.
- Avoid unnecessary database round trips.
- Cache only data with a defined invalidation strategy.
- Apply timeouts to external requests.
- Use bounded retries.
- Avoid duplicate background processing.
- Monitor response latency and error rates.
- Define backup and recovery objectives.
- Use database transactions for related state changes.

Performance mechanisms should be introduced according to measured application requirements rather than assumed to exist.

## 18. Observability and Auditability

Operational visibility should include:

- Structured application logs.
- Request correlation identifiers.
- Error rates.
- Response latency.
- Service availability.
- Database health.
- External integration failures.
- Background job outcomes.
- Security-sensitive audit events.

Application logs and audit records serve different purposes and should have appropriate access and retention controls.

Never log passwords, access tokens, session cookies, private keys, or unnecessary sensitive applicant information.

## 19. Testing Architecture

The testing strategy should cover individual components and complete user workflows.

| Test category | Purpose |
|—|—|
| Unit tests | Validate isolated functions and business rules |
| Integration tests | Verify interactions between application layers |
| API tests | Verify HTTP routes, request validation and responses |
| Contract tests | Compare runtime behavior with OpenAPI contracts |
| Database tests | Verify persistence and transactions |
| Security tests | Verify authentication, authorization and access boundaries |
| End-to-end tests | Verify complete user workflows |
| Accessibility tests | Check accessible frontend behavior |
| Performance tests | Identify response-time and capacity issues |

Use synthetic test data and isolated test resources.

Do not make production payment credentials or production applicant data prerequisites for ordinary CI execution.

## 20. Architecture Decision Principles

Architectural decisions should follow these principles:

1. **Separation of concerns:** Keep presentation, business logic, persistence, and integrations distinct.
2. **Single source of truth:** Avoid duplicate business records and conflicting configuration.
3. **Security by design:** Enforce access controls at trusted backend boundaries.
4. **Data integrity:** Preserve consistency across related operations.
5. **Maintainability:** Prefer clear module ownership and predictable interfaces.
6. **Scalability:** Introduce additional infrastructure when actual workload requires it.
7. **Observability:** Make failures diagnosable without exposing sensitive information.
8. **Testability:** Keep application logic independently testable.
9. **Compatibility:** Review API and data changes for existing client impact.
10. **Implementation accuracy:** Distinguish implemented capabilities from architectural proposals.

## 21. Related Architecture Documents

| Document | Responsibility |
|—|—|
| `docs/architecture/folder-structure.md` | Repository organization and module ownership |
| `docs/architecture/data-flow.md` | Request, persistence and integration data flows |
| `docs/architecture/overview.md` | High-level system architecture |
| `docs/api/README.md` | API documentation standards |
| `docs/api/openapi.yaml` | HTTP API contract |

Future architecture documents may cover:

- Database schema and entity relationships.
- Security architecture.
- Deployment architecture.
- External integrations.
- Authentication and authorization.
- Backup and disaster recovery.

Create these documents only when they provide a clear maintenance or implementation benefit.

## 22. Architecture Verification Checklist

- [ ] Frontend modules have defined responsibilities.
- [ ] Backend routes are registered and mounted.
- [ ] Controllers and services have clear boundaries.
- [ ] Request validation is enforced server-side.
- [ ] Authentication and authorization are enforced.
- [ ] Resource ownership is checked.
- [ ] Database configuration and schema are verified.
- [ ] Private documents are stored securely.
- [ ] Payment workflows verify provider events.
- [ ] External integrations use protected credentials.
- [ ] Background processing has documented failure handling where implemented.
- [ ] Logging excludes secrets and unnecessary private data.
- [ ] Deployment environments are separated.
- [ ] Relevant automated tests are maintained.
- [ ] Documentation reflects the actual implementation.

## 23. Definition of Done

An architecture change is complete when:

1. Its architectural responsibility is documented.
2. Dependencies and interfaces are identified.
3. Data-flow and security implications are reviewed.
4. Implementation and deployment configuration are consistent.
5. Relevant automated tests pass.
6. API and architecture documentation are updated.
7. Unimplemented capabilities and unresolved dependencies are clearly identified.

—

**Maintenance principle:** MedOrbits Global should remain modular, secure, maintainable, observable, and aligned with its verified implementation. Architectural documentation must distinguish current capabilities from planned functionality.
